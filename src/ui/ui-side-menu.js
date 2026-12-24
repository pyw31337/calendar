/**
 * Side menu UI (P4-4): SharedSideMenuSettings + MainSideMenu
 */

import { COLOR_THEMES, COLOR_THEME_GROUPS } from '../core/color-themes.js';
import { signOutToAuthGate, getAccountAccess } from '../core/app-auth.js';
import { resolveCanChooseCalendars } from '../core/calendar-access-resolver.js';

/* P6 ESM classic-compat: free names that live scripts shared via global lexical scope */
function __gatherUiDeps() { return window.GATHER_UI_DEPS || {}; }
/* __fb() bridge */
function __fb() {
  const deps = __gatherUiDeps();
  if (deps && typeof deps.getDb === 'function') {
    try { const d = deps.getDb(); if (d) return d; } catch (e) {}
  }
  return (typeof window !== 'undefined' && window.__gatherFirebaseDb) || null;
}
export function AppSettingsModal({
  onClose, isDarkTheme, onToggleTheme, fontScalePercent, onDecreaseFont, onIncreaseFont,
  isNotifPermissionGranted, isMasterNotifyEnabled, onToggleMasterNotify,
  notifyChannels, onToggleNotifyChannel, helpSteps,
  calendarId = null,
  calendar = null,
  onRequestConfirm = null,
  onRequestDataRefresh = null,
  colorThemeId = '',
  onSelectColorTheme = null
}) {
  const React = window.React;
  const __deps = window.GATHER_UI_DEPS || {};
  const __comp = window.GATHER_UI_COMPONENTS || {};
  const SmallXIcon = __deps.SmallXIcon;
  const ResizableModalContainer = __comp.ResizableModalContainer || __deps.ResizableModalContainer || (({ children, ...p }) => React.createElement('div', p, children));
  const ToggleSwitch = __deps.ToggleSwitch;
  const ConfirmDialog = __comp.ConfirmDialog || __deps.ConfirmDialog;
  const MoonStarsIcon = __deps.MoonStarsIcon;
  const TextResizeIcon = __deps.TextResizeIcon;
  const BellIcon = __deps.BellIcon;
  const channels = [
    { key: 'chat', label: '채팅 알림' },
    { key: 'comment', label: '댓글 알림' },
    { key: 'memo', label: '메모 알림' },
    { key: 'poll', label: '투표 알림' },
    { key: 'schedule', label: '일정 알림' }
  ];
  const [localConfirmDialog, setLocalConfirmDialog] = React.useState(null);
  const [canChooseCalendar, setCanChooseCalendar] = React.useState(false);
  const authUser = typeof window !== 'undefined' ? window.firebase?.auth?.()?.currentUser : null;
  const authUid = String(authUser?.uid || '');
  const authDisplayName = String(authUser?.displayName || '');
  const authEmail = String(authUser?.email || '');

  React.useEffect(() => {
    let cancelled = false;
    const isAdminSessionActive = (() => {
      try {
        if (typeof window === 'undefined') return false;
        const getter = window.GATHER_UI_DEPS?.getAdminSession;
        if (typeof getter === 'function' && getter()) return true;
        const raw = window.sessionStorage?.getItem('gather_admin_session_v1');
        if (!raw) return false;
        const parsed = JSON.parse(raw);
        return Boolean(parsed?.password && parsed?.authenticatedAt && (Date.now() - parsed.authenticatedAt <= 24 * 60 * 60 * 1000));
      } catch (_) {
        return false;
      }
    })();
    const db = __fb() || (typeof window !== 'undefined' ? window.firebase?.firestore?.() : null);
    const calendarIds = (typeof window !== 'undefined' && window.GATHER_APP_CONFIG?.PUBLIC_CALENDAR_IDS) || [];
    const accountAccess = getAccountAccess();
    const calendarDocIds = accountAccess && Array.isArray(accountAccess.calendarDocIds) ? accountAccess.calendarDocIds : undefined;
    const fullAccess = accountAccess?.fullAccess === true;
    resolveCanChooseCalendars({
      user: authUser,
      db,
      calendarIds,
      isAdminSessionActive,
      calendarDocIds,
      fullAccess
    }).then(allowed => {
      if (!cancelled) setCanChooseCalendar(Boolean(allowed));
    }).catch(() => {
      if (!cancelled) setCanChooseCalendar(false);
    });
    return () => { cancelled = true; };
  }, [authUid, authDisplayName, authEmail]);

  return /*#__PURE__*/React.createElement("div", { className: "modal-overlay lds-bd", onClick: onClose, style: { zIndex: 12000 } },
    /*#__PURE__*/React.createElement(ResizableModalContainer, {
      // The V2 shell scopes the responsive modal treatment; V1 keeps this
      // component's existing presentation because its stylesheet is inert
      // outside `.renewal-shell.v2-design`.
      className: "modal-container v2-responsive-modal v2-settings-modal", onClick: e => e.stopPropagation(),
      style: { maxWidth: '520px', width: '92%', maxHeight: '90vh', display: 'flex', flexDirection: 'column', backgroundColor: 'var(--bg-card)', borderRadius: '20px', border: '1px solid var(--border-subtle)', overflow: 'hidden' }
    },
      /*#__PURE__*/React.createElement("div", { className: "modal-header", style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px', borderBottom: '1px solid var(--border-subtle)' } },
        /*#__PURE__*/React.createElement("span", { style: { fontWeight: 800, fontSize: '1.05rem', margin: 0, color: 'var(--text-main)' } }, "설정"),
        /*#__PURE__*/React.createElement("button", { type: "button", onClick: onClose, className: "modal-close-btn", "aria-label": "설정 닫기", style: { background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' } },
          SmallXIcon ? /*#__PURE__*/React.createElement(SmallXIcon, { size: 20 }) : "✕")
      ),
      /*#__PURE__*/React.createElement("div", { className: "modal-body", style: { padding: '16px', display: 'flex', flexDirection: 'column', gap: '4px', flex: '1 1 auto', minHeight: 0, overflowY: 'auto' } },
        // Themes replace the dark-mode switch: 밝은/어두운 테마 are picked like any other theme.
        // The switch only remains for a caller that has no theme picker wired.
        typeof onSelectColorTheme === 'function'
          ? /*#__PURE__*/React.createElement(ColorThemePicker, { value: colorThemeId, onSelect: onSelectColorTheme })
          : /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-setting-row", style: { padding: '10px 0' } },
            /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-setting-label" },
              /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-setting-icon" }, MoonStarsIcon && /*#__PURE__*/React.createElement(MoonStarsIcon, null)), "다크모드"),
            ToggleSwitch && /*#__PURE__*/React.createElement(ToggleSwitch, { checked: !!isDarkTheme, onChange: onToggleTheme, label: "다크모드" })
          ),
        /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-setting-row", style: { padding: '10px 0' } },
          /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-setting-label" },
            /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-setting-icon" }, TextResizeIcon && /*#__PURE__*/React.createElement(TextResizeIcon, null)), "글자크기"),
          /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-font-controls" },
            /*#__PURE__*/React.createElement("button", { type: "button", onClick: onDecreaseFont, className: "admin-side-menu-font-btn", "aria-label": "글자 크기 줄이기" }, "−"),
            /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-font-value" }, (fontScalePercent || 100) + "%"),
            /*#__PURE__*/React.createElement("button", { type: "button", onClick: onIncreaseFont, className: "admin-side-menu-font-btn", "aria-label": "글자 크기 늘리기" }, "+")
          )
        ),
        /*#__PURE__*/React.createElement("div", {
          "aria-hidden": "true",
          style: { height: '0', borderTop: '1px solid var(--border-subtle)', margin: '12px 0' }
        }),
        /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-setting-row", style: { padding: '10px 0' } },
          /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-setting-label" },
            /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-setting-icon" }, BellIcon && /*#__PURE__*/React.createElement(BellIcon, null)), "알림허용"),
          ToggleSwitch && /*#__PURE__*/React.createElement(ToggleSwitch, { checked: !!isMasterNotifyEnabled, onChange: onToggleMasterNotify, label: "알림허용" })
        ),
        /*#__PURE__*/React.createElement("div", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)', lineHeight: 1.45, padding: '0 2px 8px' } },
          isNotifPermissionGranted ? "브라우저 알림이 허용된 상태입니다. 아래에서 종류별로 켤 수 있습니다." : "스위치를 켜면 브라우저 알림 허용 요청이 표시됩니다."),
        /*#__PURE__*/React.createElement("div", {
          style: {
            marginTop: '4px', padding: '4px 10px', borderRadius: '12px',
            background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)',
            opacity: isMasterNotifyEnabled ? 1 : 0.55
          }
        },
          channels.map(ch => /*#__PURE__*/React.createElement("div", {
            key: ch.key, className: "admin-side-menu-setting-row",
            style: { padding: '10px 2px' }
          },
            /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-setting-label", style: { fontSize: 'var(--font-size-base)' } }, ch.label),
            ToggleSwitch && /*#__PURE__*/React.createElement(ToggleSwitch, {
              checked: !!(notifyChannels && notifyChannels[ch.key]),
              onChange: () => onToggleNotifyChannel && onToggleNotifyChannel(ch.key),
              label: ch.label
            })
          ))
        ),
        Array.isArray(helpSteps) && helpSteps.length > 0 && /*#__PURE__*/React.createElement("div", {
          style: { marginTop: '10px', padding: '12px', borderRadius: '12px', background: 'var(--bg-primary)', border: 'none', fontSize: 'var(--font-size-md)', color: 'var(--text-muted)', lineHeight: 1.5 }
        },
          /*#__PURE__*/React.createElement("div", { style: { fontWeight: 800, color: 'var(--text-main)', marginBottom: '6px' } }, "설정 안내"),
          /*#__PURE__*/React.createElement("ol", { style: { margin: 0, paddingLeft: '18px' } },
            helpSteps.map((step, i) => /*#__PURE__*/React.createElement("li", { key: i, style: { marginBottom: '4px' } }, step))
          )
        ),
        /*#__PURE__*/React.createElement("div", {
          "aria-hidden": "true",
          style: { height: '0', borderTop: '1px solid var(--border-subtle)', margin: '12px 0' }
        }),
        (() => {
          const accountLabel = String(authUser?.displayName || authUser?.email || '로그인 계정').trim();
          const baseUrl = (typeof window !== 'undefined' && window.GATHER_APP_UTILS?.getAppBaseUrl?.(window.location)) || '';
          const triggerLogout = () => {
            const runSignOut = () => {
              signOutToAuthGate(baseUrl).catch(() => {});
            };
            if (typeof onRequestConfirm === 'function') {
              onRequestConfirm('로그아웃', '현재 계정에서 로그아웃할까요?', runSignOut);
            } else {
              setLocalConfirmDialog({ title: '로그아웃', message: '현재 계정에서 로그아웃할까요?', onConfirm: runSignOut });
            }
          };
          return /*#__PURE__*/React.createElement("div", {
            style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '8px 4px', flexWrap: 'wrap' }
          },
            /*#__PURE__*/React.createElement("div", { style: { minWidth: 0 } },
              /*#__PURE__*/React.createElement("div", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)' } }, "로그인 계정"),
              /*#__PURE__*/React.createElement("div", { style: { fontSize: 'var(--font-size-base)', fontWeight: 700, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, accountLabel)
            ),
            /*#__PURE__*/React.createElement("div", { style: { display: 'flex', gap: '8px', flexShrink: 0 } },
              baseUrl && canChooseCalendar && /*#__PURE__*/React.createElement("button", {
                type: "button",
                className: "btn btn-secondary",
                onClick: () => {
                  if (typeof window === 'undefined') return;
                  try {
                    const next = new URL(baseUrl, window.location.href);
                    next.searchParams.set('choose', '1');
                    window.location.assign(next.toString());
                  } catch (_) {
                    window.location.assign(baseUrl);
                  }
                }
              }, "캘린더 선택"),
              /*#__PURE__*/React.createElement("button", {
                type: "button",
                className: "btn btn-secondary",
                style: { color: '#b42318' },
                onClick: triggerLogout
              }, "로그아웃")
            )
          );
        })()
      )
    ),
    localConfirmDialog && ConfirmDialog && /*#__PURE__*/React.createElement(ConfirmDialog, {
      title: localConfirmDialog.title,
      message: localConfirmDialog.message,
      onConfirm: () => { const action = localConfirmDialog.onConfirm; setLocalConfirmDialog(null); action(); },
      onCancel: () => setLocalConfirmDialog(null)
    })
  );
}

// Settings > 테마: one swatch per COLOR_THEMES entry (surface + point color), grouped into
// 밝은 테마 / 어두운 테마. Picking one sets the mode and the point color together.
function ColorThemePicker({ value, onSelect }) {
  const React = window.React;
  return /*#__PURE__*/React.createElement("div", { className: "v2-color-theme-picker", style: { padding: '6px 0 12px' } },
    /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-setting-row", style: { padding: '4px 0 10px' } },
      /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-setting-label" },
        /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-setting-icon", "aria-hidden": "true" },
          /*#__PURE__*/React.createElement("svg", { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" },
            /*#__PURE__*/React.createElement("path", { d: "M12 21a9 9 0 0 1 0 -18c4.97 0 9 3.582 9 8c0 1.06 -.474 2.078 -1.318 2.828c-.844 .75 -1.989 1.172 -3.182 1.172h-2.5a2 2 0 0 0 -1 3.75a1.3 1.3 0 0 1 -1 2.25" }),
            /*#__PURE__*/React.createElement("path", { d: "M8.5 10.5m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" }),
            /*#__PURE__*/React.createElement("path", { d: "M12.5 7.5m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" }),
            /*#__PURE__*/React.createElement("path", { d: "M16.5 10.5m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0" })
          )
        ),
        "테마"
      )
    ),
    /*#__PURE__*/React.createElement("div", { role: "radiogroup", "aria-label": "테마", style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
    COLOR_THEME_GROUPS.map(group => /*#__PURE__*/React.createElement("div", { key: group.mode, className: "v2-color-theme-group" },
    /*#__PURE__*/React.createElement("div", {
      style: { fontSize: 'var(--font-size-sm)', fontWeight: 700, color: 'var(--text-muted)', margin: '0 2px 6px' }
    }, group.label),
    /*#__PURE__*/React.createElement("div", {
      className: "v2-color-theme-grid",
      style: { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '6px' }
    },
      COLOR_THEMES.filter(theme => theme.mode === group.mode).map(theme => {
        const selected = theme.id === value;
        return /*#__PURE__*/React.createElement("button", {
          key: theme.id,
          type: "button",
          role: "radio",
          "aria-checked": selected ? "true" : "false",
          "aria-label": theme.label,
          "data-color-theme": theme.id,
          className: "v2-color-theme-option" + (selected ? " is-selected" : ""),
          onClick: () => onSelect(theme.id),
          style: {
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px',
            padding: '10px 4px 8px', borderRadius: '12px', cursor: 'pointer',
            background: 'var(--bg-primary)',
            border: selected ? '2px solid var(--text-main)' : '2px solid var(--border-subtle)',
            color: 'var(--text-main)', minWidth: 0
          }
        },
          /*#__PURE__*/React.createElement("span", {
            "aria-hidden": "true",
            style: {
              position: 'relative', width: '44px', height: '28px', borderRadius: '9px', overflow: 'hidden',
              background: theme.surface, boxShadow: 'inset 0 0 0 1px rgba(127, 127, 127, 0.35)'
            }
          },
            /*#__PURE__*/React.createElement("span", {
              style: { position: 'absolute', right: '6px', top: '6px', width: '16px', height: '16px', borderRadius: '50%', background: theme.point }
            }),
            /*#__PURE__*/React.createElement("span", {
              style: { position: 'absolute', left: '6px', top: '9px', width: '12px', height: '3px', borderRadius: '2px', background: theme.mode === 'dark' ? '#5A5A5A' : '#D4D4D8' }
            }),
            /*#__PURE__*/React.createElement("span", {
              style: { position: 'absolute', left: '6px', top: '15px', width: '8px', height: '3px', borderRadius: '2px', background: theme.mode === 'dark' ? '#5A5A5A' : '#D4D4D8' }
            })
          ),
          /*#__PURE__*/React.createElement("span", {
            style: { fontSize: 'var(--font-size-xs)', fontWeight: selected ? 800 : 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }
          }, theme.pointLabel)
        );
      })
    )))
    )
  );
}

export function NotificationOnboardingModal({ onClose, isMasterNotifyEnabled, onToggleMasterNotify, helpSteps, browserLabel }) {
  const React = window.React;
  const __deps = window.GATHER_UI_DEPS || {};
  const SmallXIcon = __deps.SmallXIcon;
  const ToggleSwitch = __deps.ToggleSwitch;
  const BellIcon = __deps.BellIcon;
  return /*#__PURE__*/React.createElement("div", { className: "modal-overlay lds-bd", style: { zIndex: 13000 } },
    /*#__PURE__*/React.createElement((window.GATHER_UI_COMPONENTS && window.GATHER_UI_COMPONENTS.ResizableModalContainer) || "div", {
      className: "modal-container", onClick: e => e.stopPropagation(),
      style: { maxWidth: '520px', width: '92%', maxHeight: '90vh', display: 'flex', flexDirection: 'column', backgroundColor: 'var(--bg-card)', borderRadius: '20px', border: '1px solid var(--border-subtle)', overflow: 'hidden' }
    },
      /*#__PURE__*/React.createElement("div", { className: "modal-header", style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px', borderBottom: '1px solid var(--border-subtle)' } },
        /*#__PURE__*/React.createElement("span", { style: { fontWeight: 800, fontSize: '1.05rem', margin: 0, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' } },
          BellIcon && /*#__PURE__*/React.createElement(BellIcon, null), "알림 허용 안내"),
        /*#__PURE__*/React.createElement("button", { type: "button", onClick: onClose, style: { background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' } },
          SmallXIcon ? /*#__PURE__*/React.createElement(SmallXIcon, { size: 20 }) : "✕")
      ),
      /*#__PURE__*/React.createElement("div", { className: "modal-body", style: { padding: '16px', display: 'flex', flexDirection: 'column', gap: '14px', flex: '1 1 auto', minHeight: 0, overflowY: 'auto' } },
        /*#__PURE__*/React.createElement("div", {
          className: "admin-side-menu-setting-row",
          style: { padding: '14px 12px', borderRadius: '12px', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }
        },
          /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-setting-label", style: { fontWeight: 800 } }, "알림허용"),
          ToggleSwitch && /*#__PURE__*/React.createElement(ToggleSwitch, { checked: !!isMasterNotifyEnabled, onChange: onToggleMasterNotify, label: "알림허용" })
        ),
        /*#__PURE__*/React.createElement("p", { style: { margin: 0, fontSize: 'var(--font-size-base)', color: 'var(--text-main)', lineHeight: 1.55 } },
          "채팅·메모·일정·투표 등 새 소식이 등록될 때 알림을 받으려면 알림허용이 필요합니다."),
        /*#__PURE__*/React.createElement("div", { style: { fontSize: 'var(--font-size-md)', color: 'var(--text-muted)', lineHeight: 1.5 } },
          /*#__PURE__*/React.createElement("div", { style: { fontWeight: 800, color: 'var(--text-main)', marginBottom: '6px' } }, (browserLabel || '브라우저') + " 설정 안내"),
          /*#__PURE__*/React.createElement("ol", { style: { margin: 0, paddingLeft: '18px' } },
            (helpSteps || []).map((step, i) => /*#__PURE__*/React.createElement("li", { key: i, style: { marginBottom: '4px' } }, step))
          )
        ),
        /*#__PURE__*/React.createElement("button", { type: "button", className: "btn btn-action-dark btn-action", onClick: onClose, style: { width: '100%', marginTop: '4px' } }, "확인")
      )
    )
  );
}


/** 공통 앱 네비: 채팅 / 정산 / 갤러리 / 장소 / 메모 / 보관함 */
export function SharedAppNavBlock({
  onClose,
  onChangeView,
  onOpenCreateSettlement,
  showSettlement = true,
  chatCount = 0,
  settlementBadge = null,
  galleryCount = 0,
  placeCount = 0,
  memoCount = 0,
  historyCount = 0,
  chatLastAuthor = null,
  settlementLastDate = null,
  galleryLastDate = null,
  placeLastName = null,
  memoLastTitleWord = null
}) {
  const React = window.React;
  const __deps = window.GATHER_UI_DEPS || {};
  const __comp = window.GATHER_UI_COMPONENTS || {};
  const FolderClockIcon = __comp.FolderClockIcon || __deps.FolderClockIcon;
  const NotepadTextIcon = __comp.NotepadTextIcon || __deps.NotepadTextIcon;
  const go = (view) => {
    if (typeof onChangeView === 'function') onChangeView(view);
    if (typeof onClose === 'function') onClose();
  };
    const metaPill = (text, styleExtra) => {
    if (!text) return null;
    const label = String(text).trim();
    if (!label) return null;
    return /*#__PURE__*/React.createElement("span", {
      className: "side-menu-meta-pill",
      title: label,
      style: Object.assign({
        marginLeft: "auto",
        alignSelf: "center",
        flexShrink: 0,
        maxWidth: "8.25rem",
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "flex-end",
        height: "auto",
        minHeight: "auto",
        padding: "0",
        fontSize: "var(--font-size-2xs)",
        fontWeight: 500,
        lineHeight: 1.2,
        borderRadius: "0",
        backgroundColor: "transparent",
        border: "none",
        color: "var(--text-muted, #64748B)",
        boxSizing: "border-box",
        fontVariantNumeric: "tabular-nums"
      }, styleExtra || {})
    }, label);
  };

  const chatAuthorPill = () => {
    if (!chatLastAuthor || !chatLastAuthor.name) return null;
    const color = chatLastAuthor.color || "#64748B";
    return metaPill(chatLastAuthor.name, {
      border: "none",
      color: color,
      backgroundColor: "transparent"
    });
  };

  return /*#__PURE__*/React.createElement("div", {
    className: "admin-side-menu-list",
    style: { borderTop: '1px solid var(--border-subtle, #E2E8F0)', borderBottom: 'none', paddingTop: '6px', marginTop: '2px' }
  },
    /* 1. 채팅 */
    /*#__PURE__*/React.createElement("button", { type: "button", className: "admin-side-menu-item", onClick: () => go("chat") },
      /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-icon" }, /*#__PURE__*/React.createElement("svg", { xmlns: "http://www.w3.org/2000/svg", width: "20", height: "20", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round" }, /*#__PURE__*/React.createElement("path", { d: "M7.9 20A9 9 0 1 0 4 16.1L2 22Z" }))),
      /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-copy" },
        /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-title", style: { display: "flex", alignItems: "center", gap: "6px" } }, "채팅")
      ),
      chatAuthorPill()
    ),
    /* 4. 정산 */
    showSettlement && /*#__PURE__*/React.createElement("button", { type: "button", className: "admin-side-menu-item", onClick: () => go("settlement") },
      /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-icon" }, /*#__PURE__*/React.createElement("svg", { xmlns: "http://www.w3.org/2000/svg", width: "20", height: "20", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round" }, /*#__PURE__*/React.createElement("path", { d: "M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" }), /*#__PURE__*/React.createElement("path", { d: "M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" }))),
      /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-copy" },
        /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-title", style: { display: "flex", alignItems: "center", gap: "6px" } }, "정산",
          settlementBadge && settlementBadge.text && /*#__PURE__*/React.createElement("span", {
            className: `main-menu-badge ${String(settlementBadge.text).trim().length > 1 ? 'is-multi-digit' : 'is-single-digit'}`,
            "data-digits": String(settlementBadge.text).trim().length > 1 ? "multi" : "single",
            style: { backgroundColor: settlementBadge.bgColor || "#64748B", color: "#FFFFFF", marginLeft: "4px" }
          }, settlementBadge.text)
        )
      ),
      metaPill(settlementLastDate)
    ),
    /* 5. 갤러리 */
    /*#__PURE__*/React.createElement("button", { type: "button", className: "admin-side-menu-item", onClick: () => go("gallery") },
      /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-icon" }, /*#__PURE__*/React.createElement("svg", { xmlns: "http://www.w3.org/2000/svg", width: "20", height: "20", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round" }, /*#__PURE__*/React.createElement("rect", { width: "18", height: "18", x: "3", y: "3", rx: "2", ry: "2" }), /*#__PURE__*/React.createElement("circle", { cx: "9", cy: "9", r: "2" }), /*#__PURE__*/React.createElement("path", { d: "m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" }))),
      /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-copy" },
        /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-title", style: { display: "flex", alignItems: "center", gap: "6px" } }, "갤러리")
      ),
      metaPill(galleryLastDate)
    ),
    /* 6. 장소 */
    /*#__PURE__*/React.createElement("button", { type: "button", className: "admin-side-menu-item", onClick: () => go("places") },
      /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-icon" }, /*#__PURE__*/React.createElement("svg", { xmlns: "http://www.w3.org/2000/svg", width: "20", height: "20", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round" }, /*#__PURE__*/React.createElement("path", { d: "M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" }), /*#__PURE__*/React.createElement("circle", { cx: "12", cy: "10", r: "3" }))),
      /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-copy" },
        /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-title", style: { display: "flex", alignItems: "center", gap: "6px" } }, "장소")
      ),
      metaPill(placeLastName)
    ),
    /* 7. 메모 */
    /*#__PURE__*/React.createElement("button", { type: "button", className: "admin-side-menu-item", onClick: () => go("memo") },
      /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-icon" }, NotepadTextIcon ? /*#__PURE__*/React.createElement(NotepadTextIcon, { size: 20 }) : null),
      /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-copy" },
        /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-title", style: { display: "flex", alignItems: "center", gap: "6px" } }, "메모")
      ),
      metaPill(memoLastTitleWord)
    ),
    /* 8. 컨텐츠 (지역축제/문화행사/스포츠) */
    /*#__PURE__*/React.createElement("button", { type: "button", className: "admin-side-menu-item", onClick: () => {
      try { localStorage.setItem('gather_content_tab', 'festival'); } catch (_) { /* best-effort */ }
      go("content");
    } },
      /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-icon" }, /*#__PURE__*/React.createElement("svg", { xmlns: "http://www.w3.org/2000/svg", width: "20", height: "20", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round" }, /*#__PURE__*/React.createElement("path", { d: "m12 3-8.5 4.5L12 12l8.5-4.5L12 3Z" }), /*#__PURE__*/React.createElement("path", { d: "m3.5 12 8.5 4.5 8.5-4.5" }), /*#__PURE__*/React.createElement("path", { d: "m3.5 16.5 8.5 4.5 8.5-4.5" }))),
      /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-copy" },
        /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-title", style: { display: "flex", alignItems: "center", gap: "6px" } }, "컨텐츠")
      )
    ),
    /* 9. 보관함 (구 히스토리) */
    /*#__PURE__*/React.createElement("button", { type: "button", className: "admin-side-menu-item", onClick: () => {
      try { localStorage.setItem('gather_history_tab', 'meetings'); } catch (_) { /* best-effort */ }
      go("history");
    } },
      /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-icon" }, FolderClockIcon ? /*#__PURE__*/React.createElement(FolderClockIcon, { size: 20 }) : null),
      /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-copy" },
        /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-title", style: { display: "flex", alignItems: "center", gap: "6px" } }, "보관함")
      )
    )
  );
}

export function SharedSideMenuFooter({ onClose, onOpenShare, onOpenSettings, shareLabel = '공유' }) {
  const React = window.React;
  const __deps = window.GATHER_UI_DEPS || {};
  const MenuIcon = __deps.MenuIcon;
  const handle = action => { if (typeof action === 'function') action(); };
  return /*#__PURE__*/React.createElement("div", {
    className: "admin-side-menu-list",
    style: { borderTop: '1px solid var(--border-subtle, #E2E8F0)', borderBottom: 'none', paddingTop: '6px', marginTop: '2px' }
  },
    typeof onOpenShare === 'function' && /*#__PURE__*/React.createElement("button", {
      type: "button", className: "admin-side-menu-item",
      onClick: () => { handle(onClose); handle(onOpenShare); }
    },
      /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-icon" }, MenuIcon ? /*#__PURE__*/React.createElement(MenuIcon, { paths: ["M3 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0", "M15 6a3 3 0 1 0 6 0a3 3 0 1 0 -6 0", "M15 18a3 3 0 1 0 6 0a3 3 0 1 0 -6 0", "M8.7 10.7l6.6 -3.4", "M8.7 13.3l6.6 3.4"] }) : "↗"),
      /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-copy" },
        /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-title" }, shareLabel)
      )
    ),
    typeof onOpenSettings === 'function' && /*#__PURE__*/React.createElement("button", {
      type: "button", className: "admin-side-menu-item",
      onClick: () => { handle(onClose); handle(onOpenSettings); }
    },
      /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-icon" }, /*#__PURE__*/React.createElement("svg", {
        xmlns: "http://www.w3.org/2000/svg", width: "20", height: "20", viewBox: "0 0 24 24",
        fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round"
      }, /*#__PURE__*/React.createElement("path", { d: "M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" }), /*#__PURE__*/React.createElement("circle", { cx: "12", cy: "12", r: "3" }))),
      /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-copy" },
        /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-title" }, "설정")
      )
    )
  );
}

export function SharedSideMenuSettings({
  isDarkTheme,
  onToggleTheme,
  fontScalePercent,
  onDecreaseFont,
  onIncreaseFont,
  isChatNotifyEnabled,
  onToggleChatNotifications
}) {
  const React = window.React;
  const __deps = window.GATHER_UI_DEPS || {};
  const MoonStarsIcon = __deps.MoonStarsIcon;
  const TextResizeIcon = __deps.TextResizeIcon;
  const BellIcon = __deps.BellIcon;
  const ToggleSwitch = __deps.ToggleSwitch;

  return /*#__PURE__*/React.createElement("div", {
    className: "admin-side-menu-list shared-side-menu-settings",
    style: { borderTop: '1px solid var(--border-subtle, #E2E8F0)', borderBottom: 'none', paddingTop: '8px', paddingBottom: '4px', marginTop: '2px' }
  },
    /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-setting-row" },
      /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-setting-label" },
        /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-setting-icon", "aria-hidden": "true" }, /*#__PURE__*/React.createElement(MoonStarsIcon, null)),
        "다크모드"
      ),
      /*#__PURE__*/React.createElement(ToggleSwitch, { checked: !!isDarkTheme, onChange: onToggleTheme, label: "다크모드" })
    ),
    /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-setting-row" },
      /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-setting-label" },
        /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-setting-icon", "aria-hidden": "true" }, /*#__PURE__*/React.createElement(TextResizeIcon, null)),
        "글자크기"
      ),
      /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-font-controls" },
        /*#__PURE__*/React.createElement("button", {
          type: "button", onClick: onDecreaseFont, "aria-label": "글자 크기 줄이기", className: "admin-side-menu-font-btn"
        }, "−"),
        /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-font-value" }, `${fontScalePercent || 100}%`),
        /*#__PURE__*/React.createElement("button", {
          type: "button", onClick: onIncreaseFont, "aria-label": "글자 크기 늘리기", className: "admin-side-menu-font-btn"
        }, "+")
      )
    ),
    /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-setting-row" },
      /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-setting-label" },
        /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-setting-icon", "aria-hidden": "true" }, /*#__PURE__*/React.createElement(BellIcon, null)),
        "채팅알림"
      ),
      /*#__PURE__*/React.createElement(ToggleSwitch, { checked: !!isChatNotifyEnabled, onChange: onToggleChatNotifications, label: "채팅알림" })
    )
  );
}

export function MainSideMenu({
  onOpenAppSettings,
  calendar,
  anniversaries = [],
  galleryCount = 0,
  placeCount = 0,
  chatCount = 0,
  memoCount = 0,
  historyCount = 0,
  settlementCount = 0,
  settlementBadge = null,
  chatLastAuthor = null,
  settlementLastDate = null,
  galleryLastDate = null,
  placeLastName = null,
  memoLastTitleWord = null,
  onClose,
  onOpenSettings,
  onOpenAnniversaries,
  onOpenShare,
  onOpenAdmin,
  isDarkTheme,
  onToggleTheme,
  fontScalePercent,
  onDecreaseFont,
  onIncreaseFont,
  isChatNotifyEnabled,
  onToggleChatNotifications,
  onUpdateWeatherLocation,
  onDeleteRecentLocation,
  showToast,
  onOpenGallery,
  onChangeView,
  onOpenCreateSettlement,
  showSettlement = true
}) {
  const React = window.React;
  const __deps = window.GATHER_UI_DEPS || {};
    const SharedSideMenuFooter = (window.GATHER_UI_COMPONENTS && window.GATHER_UI_COMPONENTS.SharedSideMenuFooter) || __deps.SharedSideMenuFooter;
  const SharedAppNavBlock = (window.GATHER_UI_COMPONENTS && window.GATHER_UI_COMPONENTS.SharedAppNavBlock) || __deps.SharedAppNavBlock;
  const SmallXIcon = __deps.SmallXIcon;
    const CalendarCogIcon = __deps.CalendarCogIcon;
    const GiftIcon = __deps.GiftIcon;
  const LockIcon = __deps.LockIcon;
  const WeatherBadge = __deps.WeatherBadge;
    const handle = action => {
    if (typeof action === 'function') action();
  };
  const scrollTimeoutRef = React.useRef(null);
  const [isScrollingActive, setIsScrollingActive] = React.useState(false);
  const triggerScrollActive = () => {
    setIsScrollingActive(true);
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = setTimeout(() => {
      setIsScrollingActive(false);
    }, 1200);
  };
  React.useEffect(() => () => {
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
  }, []);
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    className: "admin-side-menu-overlay lds-bd",
    onClick: onClose
  }, /*#__PURE__*/React.createElement("nav", {
    className: "admin-side-menu main-side-menu" + (isScrollingActive ? " scroll-active" : ""),
    "aria-label": "메인 메뉴",
    onClick: e => e.stopPropagation(),
    onMouseMove: triggerScrollActive,
    onScroll: triggerScrollActive
  },
	    /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-header" },
	      /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-brand" },
	        /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-copy" },
	          /*#__PURE__*/React.createElement("button", {
	            type: "button",
	            className: "admin-side-menu-title",
	            title: "메인 화면",
	            "aria-label": "메인 화면",
	            onClick: () => { onClose && onClose(); if (typeof onChangeView === 'function') onChangeView('calendar'); },
	            style: {
	              background: 'none', border: 'none', padding: 0, margin: 0,
	              color: 'inherit',
	              cursor: 'pointer', textAlign: 'left'
	            }
	          }, "메뉴")
	        )
      ),
        /* Right container: Weather badge + Settings Icon + Close Button */
        /*#__PURE__*/React.createElement("div", {
          style: { display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }
        },
          /* Weather Badge only (region settings moved to AppSettingsModal) */
          /*#__PURE__*/React.createElement(WeatherBadge, { weatherLocation: calendar?.weatherLocation }),
          /* Close Button */
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        className: "admin-side-menu-close-btn",
        title: "메뉴 닫기",
        "aria-label": "메뉴 닫기",
        onClick: onClose
      }, /*#__PURE__*/React.createElement(SmallXIcon, { size: 20 }))

        )
    ),
    /* Group 1: calendar settings + anniversaries. 사용자 매뉴얼 is removed. */
    /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-list", style: { borderTop: 'none', borderBottom: 'none', paddingTop: '4px' } },
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        className: "admin-side-menu-item",
        onClick: () => handle(onOpenSettings)
      },
        /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-icon" }, /*#__PURE__*/React.createElement(CalendarCogIcon, null)),
        /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-copy" },
          /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-title" }, "캘린더 설정")
        )
      ),
      /* 기념일 설정 -- split out of 캘린더 설정's own tab bar (that modal was accumulating too
         many sub-tabs) into its own top-level menu entry, right below it. */
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        className: "admin-side-menu-item",
        onClick: () => handle(onOpenAnniversaries)
      },
        /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-icon" }, /*#__PURE__*/React.createElement(GiftIcon, null)),
        /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-copy" },
          /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-title" }, "기념일 설정")
        )
      )
    ),
    /* Group 2: 채팅 / 정산 / 갤러리 / 장소 / 메모 */
    typeof SharedAppNavBlock === 'function' && /*#__PURE__*/React.createElement(SharedAppNavBlock, {
      onClose: onClose,
      onChangeView: onChangeView,
      onOpenCreateSettlement: onOpenCreateSettlement,
      showSettlement: showSettlement,
      chatCount: chatCount,
      settlementBadge: settlementBadge,
      galleryCount: galleryCount,
      placeCount: placeCount,
      memoCount: memoCount,
      historyCount: historyCount,
      chatLastAuthor: chatLastAuthor,
      settlementLastDate: settlementLastDate,
      galleryLastDate: galleryLastDate,
      placeLastName: placeLastName,
      memoLastTitleWord: memoLastTitleWord
    }),
/* Group 3+4: 공유하기 + 설정 */
    typeof SharedSideMenuFooter === 'function' && /*#__PURE__*/React.createElement(SharedSideMenuFooter, {
      onClose: onClose,
      onOpenShare: onOpenShare,
      onOpenSettings: onOpenAppSettings,
      shareLabel: '공유'
    }),
    /* Group 5: admin */
    /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-list", style: { marginTop: 'auto', borderTop: '1px solid var(--border-subtle, #E2E8F0)', borderBottom: 'none', paddingTop: '6px' } },
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        className: "admin-side-menu-item",
        onClick: () => {
          onClose && onClose();
          handle(onOpenAdmin);
        }
      },
        /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-icon" }, /*#__PURE__*/React.createElement(LockIcon, null)),
        /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-copy" },
          /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-title" }, "어드민")
        )
      )
    )
  )));
}

  if (typeof window !== 'undefined') {
  window.GATHER_UI_COMPONENTS = Object.assign({}, window.GATHER_UI_COMPONENTS || {}, {
    SharedSideMenuSettings: SharedSideMenuSettings,
    SharedSideMenuFooter: SharedSideMenuFooter,
    SharedAppNavBlock: SharedAppNavBlock,
    AppSettingsModal: AppSettingsModal,
    NotificationOnboardingModal: NotificationOnboardingModal,
    MainSideMenu: MainSideMenu,
  });
}
