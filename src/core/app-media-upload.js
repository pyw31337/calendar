/* Shared Firebase Storage upload watchdog. The Firebase compat UploadTask is cancellable,
 * so a stalled mobile transfer can be stopped without leaving a promise hanging forever. */

export async function retryMediaTask(task, attempts = 1, delayBaseMs = 700) {
  let lastError = null;
  for (let attempt = 0; attempt < Math.max(1, attempts); attempt += 1) {
    if (attempt > 0) await new Promise(resolve => setTimeout(resolve, Math.min(4000, delayBaseMs * (2 ** (attempt - 1)))));
    try {
      const result = await task();
      if (result) return result;
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError) throw lastError;
  return null;
}

export function getAdaptiveMediaUploadConcurrency(count, nav = {}) {
  const connection = nav.connection || nav.mozConnection || nav.webkitConnection || {};
  const type = String(connection.effectiveType || '').toLowerCase();
  const constrained = Boolean(connection.saveData) || type === 'slow-2g' || type === '2g';
  return Math.min(constrained ? 1 : ((Number(nav.hardwareConcurrency) || 8) <= 4 ? 2 : 3), Math.max(1, count));
}

export function getTokenlessStorageUrl(ref) {
  const bucket = String(ref?.bucket || '').replace(/^gs:\/\//, '');
  const objectPath = String(ref?.fullPath || '').split('/').map(encodeURIComponent).join('%2F');
  return bucket && objectPath
    ? `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${objectPath}?alt=media`
    : '';
}

export function uploadBlobWithWatchdog({
  ref,
  blob,
  contentType,
  taskKey,
  onBytes,
  timeoutMs = 45000,
  stallTimeoutMs = 20000
} = {}) {
  if (!ref || !blob) return Promise.resolve(null);
  return new Promise(resolve => {
    let settled = false;
    let task = null;
    let timeoutId = null;
    let stallTimeoutId = null;
    let hiddenSince = null;
    let pausedByLifecycle = false;
    const settle = value => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      clearTimeout(stallTimeoutId);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      }
      resolve(value);
    };
    const cancelAndFail = () => {
      try { task?.cancel(); } catch (_) {}
      settle(null);
    };
    const resetStallTimeout = () => {
      clearTimeout(stallTimeoutId);
      if (pausedByLifecycle || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
      stallTimeoutId = setTimeout(cancelAndFail, stallTimeoutMs);
    };
    // The page lifecycle is not a network failure. Mobile browsers routinely suspend timers
    // and Firebase's UploadTask while the screen is locked; counting that period against the
    // watchdog turns a recoverable pause into a failed upload.
    const pauseForLifecycle = () => {
      if (settled || !task || pausedByLifecycle) return;
      pausedByLifecycle = true;
      hiddenSince = Date.now();
      clearTimeout(timeoutId);
      clearTimeout(stallTimeoutId);
      try { task.pause(); } catch (_) {}
    };
    const resumeFromLifecycle = () => {
      if (settled || !task || !pausedByLifecycle) return;
      const pausedMs = hiddenSince ? Math.max(0, Date.now() - hiddenSince) : 0;
      pausedByLifecycle = false;
      hiddenSince = null;
      // Restart the total watchdog after the lifecycle pause; the paused interval is not
      // useful evidence that the transfer is stuck.
      timeoutId = setTimeout(cancelAndFail, timeoutMs);
      try { task.resume(); } catch (_) {}
      resetStallTimeout();
      if (onBytes && pausedMs > 0) onBytes(`${taskKey}-resume`, 0, Number(blob.size) || 0);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' || (typeof navigator !== 'undefined' && navigator.onLine === false)) pauseForLifecycle();
      else resumeFromLifecycle();
    };
    const handleOffline = () => pauseForLifecycle();
    const handleOnline = () => resumeFromLifecycle();
    timeoutId = setTimeout(cancelAndFail, timeoutMs);
    // Chat/gallery images are content-addressed by upload (a re-edit always writes a new
    // path/id, never overwrites one in place), so every asset this app ever serves is safe to
    // cache forever. Firebase Storage defaults new objects to no explicit Cache-Control, which
    // makes browsers revalidate every repeat view instead of serving straight from disk cache --
    // the single biggest lever for "여러 썸네일이 느리게 뜬다" on repeat gallery/chat visits.
    task = ref.put(blob, { contentType, cacheControl: 'private, no-store, max-age=0' });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
      if (document.visibilityState === 'hidden') pauseForLifecycle();
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
    }
    resetStallTimeout();
    task.on('state_changed', snapshot => {
      if (pausedByLifecycle || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
      resetStallTimeout();
      if (onBytes) onBytes(taskKey, snapshot.bytesTransferred, snapshot.totalBytes);
    }, () => settle(null), async () => {
      try {
        // Never mint Firebase's long-lived bearer download token. This stable tokenless URL is
        // resolved to bytes through the authenticated Storage SDK by secure-media-access.js.
        settle(getTokenlessStorageUrl(task.snapshot.ref) || null);
      } catch (_) {
        settle(null);
      }
    });
  });
}
