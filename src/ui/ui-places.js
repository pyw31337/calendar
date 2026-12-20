import { showUndoableToast } from '../core/undo-toast.js';
import { snapshotPlaces, revertPlaceSave, revertPlaceChanges } from '../core/app-undo-actions.js';
import { readAppVvHeight, subscribeAppVvRemeasure } from '../core/app-vv-measure.js';
/**
 * Places map + places view (P4-10)
 */

import { PanelResizeHandle } from './ui-widgets.js';
import { LikeButton } from './like-button.js';

/* P6 ESM classic-compat: free names that live scripts shared via global lexical scope */
const GATHER_APP_UTILS = window.GATHER_APP_UTILS || {};
function __gatherUiDeps() { return window.GATHER_UI_DEPS || {}; }
function highlightKeyword(...args) {
  const f = __gatherUiDeps().highlightKeyword || GATHER_APP_UTILS.highlightKeyword;
  return typeof f === 'function' ? f(...args) : args[0];
}

function placeFieldsMatchQuery(place, queryLower) {
  if (!queryLower) return true;
  return [place && place.name, place && place.alias, place && place.address, place && place.memo]
    .some(value => value && String(value).toLowerCase().includes(queryLower));
}

// Matching visit rows move to the front so the yellow mark is on screen without
// opening "N개 장소 더보기" first. Non-matches stay behind that toggle.
function orderVisitEntriesForSearch(entries, query) {
  const q = String(query || '').trim().toLowerCase();
  const list = entries || [];
  if (!q) return { ordered: list, matches: [] };
  const matches = [];
  const rest = [];
  list.forEach(entry => {
    const blob = `${(entry && entry.date) || ''} ${(entry && entry.note) || ''}`.toLowerCase();
    if (blob.includes(q)) matches.push(entry);
    else rest.push(entry);
  });
  return { ordered: matches.concat(rest), matches };
}
/* __fb() bridge */
function __fb() {
  const deps = __gatherUiDeps();
  if (deps && typeof deps.getDb === 'function') {
    try { const d = deps.getDb(); if (d) return d; } catch (e) {}
  }
  return (typeof window !== 'undefined' && window.__gatherFirebaseDb) || null;
}

function extractFirstUrl(...args) {
  const f = __gatherUiDeps().extractFirstUrl || GATHER_APP_UTILS.extractFirstUrl;
  return typeof f === 'function' ? f(...args) : undefined;
}
function formatPlaceBadgeDate(...args) {
  const f = __gatherUiDeps().formatPlaceBadgeDate || GATHER_APP_UTILS.formatPlaceBadgeDate;
  return typeof f === 'function' ? f(...args) : undefined;
}
function getDisplayPlaceAddress(...args) {
  const f = __gatherUiDeps().getDisplayPlaceAddress || GATHER_APP_UTILS.getDisplayPlaceAddress;
  return typeof f === 'function' ? f(...args) : undefined;
}
function isDomesticLatLng(...args) {
  const f = __gatherUiDeps().isDomesticLatLng || GATHER_APP_UTILS.isDomesticLatLng;
  return typeof f === 'function' ? f(...args) : undefined;
}
function removeFirstUrl(...args) {
  const f = __gatherUiDeps().removeFirstUrl || GATHER_APP_UTILS.removeFirstUrl;
  return typeof f === 'function' ? f(...args) : undefined;
}
function trimLatLngOutliers(...args) {
  const f = __gatherUiDeps().trimLatLngOutliers || GATHER_APP_UTILS.trimLatLngOutliers;
  return typeof f === 'function' ? f(...args) : undefined;
}
const PLACE_MARKER_SIZE = __gatherUiDeps().PLACE_MARKER_SIZE || 28;
function renderTextWithUrlBadge(...args) {
  const f = __gatherUiDeps().renderTextWithUrlBadge || GATHER_APP_UTILS.renderTextWithUrlBadge;
  return typeof f === 'function' ? f(...args) : undefined;
}
function copyTextToClipboard(...args) {
  const utils = (typeof window !== 'undefined' && window.GATHER_APP_UTILS) || GATHER_APP_UTILS || {};
  const f = __gatherUiDeps().copyTextToClipboard || utils.copyTextToClipboard;
  return typeof f === 'function' ? f(...args) : Promise.resolve(false);
}
function encodeGatherPlacesFragment(...args) {
  const utils = (typeof window !== 'undefined' && window.GATHER_APP_UTILS) || GATHER_APP_UTILS || {};
  const f = __gatherUiDeps().encodeGatherPlacesFragment || utils.encodeGatherPlacesFragment;
  return typeof f === 'function' ? f(...args) : '';
}
function parseGatherPlacesClipboardText(...args) {
  const utils = (typeof window !== 'undefined' && window.GATHER_APP_UTILS) || GATHER_APP_UTILS || {};
  const f = __gatherUiDeps().parseGatherPlacesClipboardText || utils.parseGatherPlacesClipboardText;
  return typeof f === 'function' ? f(...args) : null;
}
function getGatherPlacesMaxShare() {
  const utils = (typeof window !== 'undefined' && window.GATHER_APP_UTILS) || GATHER_APP_UTILS || {};
  return Number(utils.GATHER_PLACES_MAX_SHARE) || 50;
}
// A deliberately quiet basemap: enough coastline, water, major roads and broad place names to
// orient the user, but no POIs, buildings, shops, transit labels or neighbourhood-level noise.
// The source is isolated behind a normal MapLibre style object so moving it to our own PMTiles
// archive later only requires replacing `sources.openmaptiles`, not rewriting the map UI.
const MINIMAL_MONO_MAP_STYLE = {
  version: 8,
  name: 'Gather Minimal Mono',
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    openmaptiles: {
      type: 'vector',
      url: 'https://tiles.openfreemap.org/planet',
      attribution: 'OpenFreeMap &copy; OpenMapTiles Data from OpenStreetMap'
    }
  },
  layers: [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': '#f8f8f6' }
    },
    {
      id: 'water',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'water',
      paint: { 'fill-color': '#e7eaeb', 'fill-antialias': true }
    },
    {
      id: 'parks',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'park',
      minzoom: 8,
      paint: { 'fill-color': '#f0f1ed', 'fill-opacity': 0.72 }
    },
    {
      id: 'waterways',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'waterway',
      minzoom: 9,
      paint: { 'line-color': '#dce1e2', 'line-width': 0.8, 'line-opacity': 0.78 }
    },
    {
      id: 'major-road-casing',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      minzoom: 7,
      filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary']]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#e1e1de',
        'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1.2, 13, 4, 18, 9],
        'line-opacity': 0.65
      }
    },
    {
      id: 'major-roads',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      minzoom: 7,
      filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary']]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#ffffff',
        'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.6, 13, 2.5, 18, 6.5],
        'line-opacity': 0.9
      }
    },
    {
      id: 'country-boundaries',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'boundary',
      filter: ['==', ['get', 'admin_level'], 2],
      paint: { 'line-color': '#babdbd', 'line-width': 1, 'line-opacity': 0.65 }
    },
    {
      id: 'regional-boundaries',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'boundary',
      minzoom: 7,
      filter: ['in', ['get', 'admin_level'], ['literal', [3, 4]]],
      paint: {
        'line-color': '#c9cbca',
        'line-width': 0.7,
        'line-opacity': 0.55,
        'line-dasharray': [3, 3]
      }
    },
    {
      id: 'country-labels',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'place',
      maxzoom: 7,
      filter: ['==', ['get', 'class'], 'country'],
      layout: {
        'text-field': ['coalesce', ['get', 'name:ko'], ['get', 'name']],
        'text-font': ['Noto Sans Regular'],
        'text-size': 11,
        'text-letter-spacing': 0.08
      },
      paint: { 'text-color': '#74797b', 'text-halo-color': '#f8f8f6', 'text-halo-width': 1.1 }
    },
    {
      id: 'region-labels',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'place',
      minzoom: 5,
      maxzoom: 11,
      filter: ['==', ['get', 'class'], 'state'],
      layout: {
        'text-field': ['coalesce', ['get', 'name:ko'], ['get', 'name']],
        'text-font': ['Noto Sans Regular'],
        'text-size': 10,
        'text-letter-spacing': 0.05
      },
      paint: { 'text-color': '#818688', 'text-halo-color': '#f8f8f6', 'text-halo-width': 1.1 }
    },
    {
      id: 'city-labels',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'place',
      minzoom: 5,
      filter: ['in', ['get', 'class'], ['literal', ['city', 'town']]],
      layout: {
        'text-field': ['coalesce', ['get', 'name:ko'], ['get', 'name']],
        'text-font': ['Noto Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 5, 10, 11, 13],
        'text-max-width': 8
      },
      paint: { 'text-color': '#62686a', 'text-halo-color': '#f8f8f6', 'text-halo-width': 1.25 }
    }
  ]
};


export function PlaceMapView({ places, calendar, onSelectPlace, scrollWheelZoom = false, resizeSignal, preferDomesticBounds = false, focusPlace = null, onSelectDate }) {
  const React = window.React;
  const __deps = window.GATHER_UI_DEPS || {};
    const getPlaceCategories = __deps.getPlaceCategories;
  const loadLeaflet = __deps.loadLeaflet;
  const loadLeafletMarkerCluster = __deps.loadLeafletMarkerCluster;
  const loadMapLibreLeaflet = __deps.loadMapLibreLeaflet;
  const buildPlaceMarkerHtml = __deps.buildPlaceMarkerHtml;
  const panMapToFitMarkerPopup = __deps.panMapToFitMarkerPopup;
  const centerMapOnMarkerAndPopup = __deps.centerMapOnMarkerAndPopup;
  const PLACE_MAP_DEFAULT_CENTER = __deps.PLACE_MAP_DEFAULT_CENTER;
  const PLACE_MAP_DEFAULT_ZOOM = __deps.PLACE_MAP_DEFAULT_ZOOM;
  const getPlaceExternalMapUrl = __deps.getPlaceExternalMapUrl;
  const parsePlaceMemoEntries = __deps.parsePlaceMemoEntries;
  const sortVisitEntriesRecentFirst = __deps.sortVisitEntriesRecentFirst;

  const containerRef = React.useRef(null);
  const mapRef = React.useRef(null);
  const markersLayerRef = React.useRef(null);
  // Keyed by place.id so the focusPlace effect below can look up and pan/zoom to a specific
  // marker (and open its popup) without needing to re-walk `places` or rebuild the marker layer.
  const markersByIdRef = React.useRef(new Map());
  // getCalendarPlaces(calendar) builds a brand-new array (and place objects) on every call, so
  // the `places` prop gets a new reference on every parent re-render even when nothing about the
  // places actually changed -- e.g. clicking a marker opens the edit modal, which re-renders the
  // parent, which recomputes `places`, which used to re-trigger the marker-rebuild effect below
  // and reset the map's pan/zoom back to its fitted view mid-interaction. Comparing an actual
  // content signature (not the array reference) lets that effect skip doing anything at all when
  // the underlying data hasn't changed.
  const dataSignatureRef = React.useRef(null);
  const [ready, setReady] = React.useState(false);
  const [loadError, setLoadError] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    loadLeaflet().then(async L => {
      if (cancelled || !containerRef.current || mapRef.current) return;
      const map = L.map(containerRef.current, {
          scrollWheelZoom,
          zoomControl: true,
          attributionControl: true,
          touchZoom: true,
          bounceAtZoomLimits: false,
          worldCopyJump: false,
          inertia: true,
          inertiaDeceleration: 2200,
          inertiaMaxSpeed: 1800,
          easeLinearity: 0.15,
          zoomAnimation: true,
          zoomAnimationThreshold: 8,
          fadeAnimation: true,
          markerZoomAnimation: true,
          wheelDebounceTime: 24,
          wheelPxPerZoomLevel: 76,
          dragging: true,
          doubleClickZoom: true,
          boxZoom: false,
          keyboard: true,
          tapTolerance: 15
        })
        .setView(PLACE_MAP_DEFAULT_CENTER, PLACE_MAP_DEFAULT_ZOOM);
      mapRef.current = map;
      try { map.invalidateSize({ animate: false }); } catch (e) {}

      // Paint a lightweight raster fallback immediately, then replace it with the intentionally
      // sparse vector style once its lazy chunk is ready. This avoids a blank map on 3G/old
      // devices while still allowing individual vector layers (POIs, buildings, minor roads,
      // transit labels) to be omitted entirely. If WebGL or the vector source fails, the raster
      // layer simply stays in place instead of turning the whole map into an error panel.
      const addOpenStreetMapLayer = () => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        maxNativeZoom: 19,
        keepBuffer: 4,
        updateWhenIdle: false,
        updateWhenZooming: false,
        className: 'places-map-raster-fallback',
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      }).addTo(map);
      const rasterFallbackLayer = addOpenStreetMapLayer();
      const userAgent = typeof navigator !== 'undefined' ? String(navigator.userAgent || '') : '';
      const isAppleWebKit = /AppleWebKit/i.test(userAgent)
        && !/(Chrome|Chromium|Edg|OPR|Whale|SamsungBrowser)/i.test(userAgent);
      // WebKit intermittently parses the OpenFreeMap vector response as HTML and throws
      // `Unexpected token '<'` inside the MapLibre worker. The raster layer above is complete
      // and interactive, so prefer it on WebKit rather than letting an optional vector overlay
      // break the entire Places view.
      // MapLibre needs WebGL. Without it (GPU acceleration off, some Firefox/Linux setups,
      // locked-down WebViews) the bridge layer is left half-attached with no GL map, and every
      // later pan/zoom throws "this._glMap is undefined". Keep the raster layer instead.
      const hasWebGL = (() => {
        try {
          const canvas = document.createElement('canvas');
          return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
        } catch (_) {
          return false;
        }
      })();
      if (!isAppleWebKit && hasWebGL && typeof loadMapLibreLeaflet === 'function') {
        let monoVectorLayer = null;
        try {
          await loadMapLibreLeaflet();
          if (!cancelled && mapRef.current && L.maplibreGL) {
            monoVectorLayer = L.maplibreGL({
              style: MINIMAL_MONO_MAP_STYLE,
              className: 'places-map-vector-basemap',
              attribution: '<a href="https://openfreemap.org/">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
              interactive: false,
              updateInterval: 8,
              padding: 0.16
            });
            // Keep the WebGL canvas in 1:1 frame lockstep with Leaflet's DOM pane during pan and
            // pinch-zoom: jumpTo() normally queues a next-frame repaint while L.DomUtil.setPosition
            // moves the container in the current frame, causing a 1-frame rubber-band lag.
            const origTransformGL = monoVectorLayer._transformGL;
            if (typeof origTransformGL === 'function') {
              monoVectorLayer._transformGL = function (gl) {
                origTransformGL.call(this, gl);
                if (gl && typeof gl.redraw === 'function') {
                  try { gl.redraw(); } catch (_) {}
                }
              };
            }
            const origPinchZoom = monoVectorLayer._pinchZoom;
            if (typeof origPinchZoom === 'function') {
              monoVectorLayer._pinchZoom = function (e) {
                origPinchZoom.call(this, e);
                if (this._glMap && typeof this._glMap.redraw === 'function') {
                  try { this._glMap.redraw(); } catch (_) {}
                }
              };
            }
            monoVectorLayer.addTo(map);
            const vectorMap = monoVectorLayer.getMaplibreMap();
            if (!vectorMap) throw new Error('MapLibre map was not created');
            let vectorReady = false;
            const vectorLoadTimer = window.setTimeout(() => {
              if (vectorReady || cancelled) return;
              try { map.removeLayer(monoVectorLayer); } catch (_) {}
            }, 12000);
            // `load` only means that the style JSON parsed; it can fire even when every vector
            // tile request is failing. `idle` confirms the first visible tile set is actually
            // complete before we remove the already-rendered raster safety layer.
            vectorMap.once('idle', () => {
              vectorReady = true;
              window.clearTimeout(vectorLoadTimer);
              if (cancelled || !mapRef.current) return;
              try { map.removeLayer(rasterFallbackLayer); } catch (_) {}
            });
            vectorMap.on('error', () => {
              if (vectorReady || cancelled) return;
              window.clearTimeout(vectorLoadTimer);
              try { map.removeLayer(monoVectorLayer); } catch (_) {}
            });
          }
        } catch (err) {
          if (monoVectorLayer) { try { map.removeLayer(monoVectorLayer); } catch (_) {} }
          console.warn('Minimal vector basemap unavailable, keeping raster fallback:', err);
        }
      }
      try { map.invalidateSize({ animate: false }); } catch (e) {}

      let clusterAvailable = false;
      try {
        await loadLeafletMarkerCluster();
        clusterAvailable = !!L.markerClusterGroup;
      } catch (err) {
        console.error('leaflet.markercluster load failed, falling back to ungrouped markers:', err);
      }
      if (cancelled) return;
      markersLayerRef.current = clusterAvailable ? L.markerClusterGroup({
        chunkedLoading: true,
        showCoverageOnHover: false,
        // We handle clusterclick ourselves so we can keep the zoom anchored to the cluster's
        // bounds while also adding a bit of padding. The earlier custom flyTo(center, +1 zoom)
        // path made clusters appear to "run away" because the centroid shifts during reclustering;
        // zooming to bounds avoids that, and the padding keeps the result from hugging the edge.
        // Both zoomToBoundsOnClick AND spiderfyOnMaxZoom must stay false here: the plugin binds
        // its own built-in _zoomOrSpiderfy click handler whenever EITHER is truthy, and that
        // handler would then run in parallel with the one registered below on every cluster
        // click -- e.g. spiderfying a cluster the same moment our handler also zooms/re-fits it,
        // leaving a spiderfied fan of markers on screen next to a freshly re-clustered icon.
        zoomToBoundsOnClick: false,
        spiderfyOnMaxZoom: false,
        disableClusteringAtZoom: 18,
        maxClusterRadius: zoom => {
          const z = typeof zoom === 'number' ? zoom : 0;
          if (z >= 17) return 42;
          if (z >= 15) return 54;
          if (z >= 13) return 66;
          return 78;
        },
        // Flat solid-color badge instead of the plugin's default ripple-ring style, to match the
        // rest of the app's flat/minimal look rather than pulling in its default CSS theme too.
        iconCreateFunction: cluster => {
          const count = cluster.getChildCount();
          // Once there's nothing left to merge with (zoomed in far enough that a "cluster" only
          // has one marker in it, or the plugin momentarily reports a stale/zero count mid-zoom),
          // show that marker's own category badge instead of a numbered cluster circle -- a
          // single-marker "cluster" should look exactly like an individual marker, not like a
          // cluster with nothing in it.
          if (count <= 1) {
            const child = cluster.getAllChildMarkers()[0];
            return L.divIcon({
              html: buildPlaceMarkerHtml(child?.placeCategory, child?.placeVisitStatus),
              className: 'place-map-marker',
              iconSize: [PLACE_MARKER_SIZE, PLACE_MARKER_SIZE],
              iconAnchor: [PLACE_MARKER_SIZE / 2, PLACE_MARKER_SIZE / 2]
            });
          }
          const size = count < 10 ? 30 : count < 50 ? 36 : 42;
          return L.divIcon({
            html: `<div style="width:100%;height:100%;border-radius:8px;background:#3B82F6;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:0.75rem;">${count}</div>`,
            className: 'place-cluster-icon',
            iconSize: [size, size]
          });
        }
      }) : L.layerGroup();
      if (clusterAvailable) {
        markersLayerRef.current.on('clusterclick', e => {
          const cluster = e && e.layer;
          const group = markersLayerRef.current;
          const map = mapRef.current;
          if (!cluster || !map || !group) return;
          try {
            if (e.originalEvent) {
              L.DomEvent.preventDefault(e.originalEvent);
              L.DomEvent.stopPropagation(e.originalEvent);
            }
          } catch (err) {}

          // Re-derive leaflet.markercluster's own "are we as deep as clustering ever goes"
          // check (normally done inside its _zoomOrSpiderfy, which we intentionally left
          // unbound above) instead of a same-coordinates heuristic: a cluster of markers a few
          // meters apart never satisfies "same location" and previously fell through to
          // fitBounds capped at zoom 16 -- below disableClusteringAtZoom (18), so it stayed
          // clustered forever with clicks doing nothing once that bound was reached.
          let bottomCluster = cluster;
          while (bottomCluster._childClusters && bottomCluster._childClusters.length === 1) {
            bottomCluster = bottomCluster._childClusters[0];
          }
          const atDeepestClusterLevel = typeof group._maxZoom === 'number'
            && bottomCluster._zoom === group._maxZoom
            && bottomCluster._childCount === cluster._childCount;

          if (atDeepestClusterLevel) {
            if (typeof cluster.spiderfy === 'function') cluster.spiderfy();
            return;
          }

          // Not yet as deep as clustering goes -- zoomToBounds() reuses the plugin's own
          // step-zoom logic (zooms in by whole levels toward the bounds, and forces at least
          // one level of advance even if the bounds already fit the current view), so a click
          // always visibly does something instead of silently no-op'ing.
          if (typeof cluster.zoomToBounds === 'function') {
            cluster.zoomToBounds({ padding: [50, 50], animate: true });
          }
        });
      }
      markersLayerRef.current.addTo(map);
      setReady(true);
      try { map.invalidateSize({ animate: false }); } catch (e) {}
    }).catch(err => {
      console.error('Leaflet load failed:', err);
      if (!cancelled) setLoadError(true);
    });
    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  React.useEffect(() => {
    if (!ready || !mapRef.current || !window.L) return;
    const L = window.L;
    const categories = getPlaceCategories(calendar);
    const placesKey = (places || []).map(p => `${p.id}|${p.lat}|${p.lng}|${p.updatedAt || 0}|${p.categoryId || ''}|${p.visitStatus || ''}`).join(';');
    const categoriesKey = (categories || []).map(c => `${c.id}|${c.color || ''}`).join(';');
    const signature = placesKey + '::' + categoriesKey;
    if (dataSignatureRef.current === signature) return;
    dataSignatureRef.current = signature;
    const layer = markersLayerRef.current;
    layer.clearLayers();
    markersByIdRef.current = new Map();
    const categoryMap = categories.reduce((acc, c) => { acc[c.id] = c; return acc; }, {});
    const bounds = [];
    (places || []).forEach(place => {
      const category = categoryMap[place.categoryId] || categoryMap.etc;
      // Flat circle instead of the earlier rotated-teardrop shape -- simpler to render (no CSS
      // transform on top of Leaflet's own positioning transform).
      const icon = L.divIcon({
        className: 'place-map-marker',
        html: buildPlaceMarkerHtml(category, place.visitStatus),
        iconSize: [PLACE_MARKER_SIZE, PLACE_MARKER_SIZE],
        iconAnchor: [PLACE_MARKER_SIZE / 2, PLACE_MARKER_SIZE / 2],
        popupAnchor: [0, -PLACE_MARKER_SIZE / 2]
      });
      const marker = L.marker([place.lat, place.lng], {
        icon,
        title: `${place.alias || place.name || '등록 장소'} 지도에서 보기`
      });
      if (place.id) markersByIdRef.current.set(place.id, marker);
      // Read back by the cluster group's iconCreateFunction above when a cluster collapses down
      // to just this one marker, so it can render the same category badge instead of a "1".
      marker.placeCategory = category;
      marker.placeVisitStatus = place.visitStatus;
      const isMobileViewport = window.innerWidth <= 720;
      const popupNode = document.createElement('div');
      popupNode.style.minWidth = '220px';

      // Header: name+address on the left, a 업체정보(external map) button and a custom close
      // button on the right -- Leaflet's own default close glyph doesn't share this app's
      // stroke-based icon styling, so closeButton is disabled below and both buttons are built
      // here instead, matching each other's size/weight/color exactly.
      const headerEl = document.createElement('div');
      headerEl.style.display = 'flex';
      headerEl.style.alignItems = 'flex-start';
      headerEl.style.justifyContent = 'space-between';
      headerEl.style.gap = '8px';
      const infoEl = document.createElement('div');
      infoEl.style.minWidth = '0';
      const nameEl = document.createElement('div');
      nameEl.style.fontWeight = '800';
      nameEl.style.fontSize = '0.85rem';
      const displayName = (place.alias && place.alias !== place.name)
        ? `${place.name || ''} (${place.alias})`
        : (place.alias || place.name || '이름 없음');
      nameEl.textContent = displayName;
      infoEl.appendChild(nameEl);
      if (place.address) {
        const addrEl = document.createElement('div');
        addrEl.style.fontSize = '0.75rem';
        addrEl.style.color = 'var(--tone-slate-ink, #64748B)';
        addrEl.textContent = getDisplayPlaceAddress(place);
        infoEl.appendChild(addrEl);
      }
      headerEl.appendChild(infoEl);

      const actionsEl = document.createElement('div');
      actionsEl.style.display = 'flex';
      actionsEl.style.alignItems = 'center';
      actionsEl.style.gap = '2px';
      actionsEl.style.flexShrink = '0';
      const popupActionBtnStyle = { width: '22px', height: '22px', border: 'none', background: 'none', cursor: 'pointer', color: 'var(--text-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0' };

      const businessInfoBtn = document.createElement('button');
      businessInfoBtn.type = 'button';
      businessInfoBtn.title = '지도에서 업체정보 보기';
      Object.assign(businessInfoBtn.style, popupActionBtnStyle);
      // Fixed, controlled markup (not user text) -- same reasoning as buildPlaceMarkerHtml's own
      // innerHTML use above.
      businessInfoBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 12h4"/><path d="M10 8h4"/><path d="M14 21v-3a2 2 0 0 0-4 0v3"/><path d="M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2"/><path d="M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16"/></svg>';
      businessInfoBtn.addEventListener('click', e => {
        e.stopPropagation();
        window.open(getPlaceExternalMapUrl(place), '_blank', 'noopener,noreferrer');
      });
      actionsEl.appendChild(businessInfoBtn);

      const popupCloseBtn = document.createElement('button');
      popupCloseBtn.type = 'button';
      popupCloseBtn.title = '닫기';
      Object.assign(popupCloseBtn.style, popupActionBtnStyle);
      popupCloseBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6l-12 12"/><path d="M6 6l12 12"/></svg>';
      popupCloseBtn.addEventListener('click', e => {
        e.stopPropagation();
        marker.closePopup();
      });
      actionsEl.appendChild(popupCloseBtn);

      headerEl.appendChild(actionsEl);
      popupNode.appendChild(headerEl);

      const memoEntries = parsePlaceMemoEntries(place.memo);
      const displayVisitEntries = sortVisitEntriesRecentFirst(memoEntries.filter(e => e.date));
      const memoWithoutDate = memoEntries.filter(e => !e.date).map(e => e.note).join('\n');

      if (displayVisitEntries.length > 0 || place.memo) {
        const dividerEl = document.createElement('hr');
        dividerEl.style.border = 'none';
        dividerEl.style.borderTop = '1px solid var(--tone-divider, #E2E8F0)';
        dividerEl.style.margin = '6px 0';
        popupNode.appendChild(dividerEl);
      }
      if (displayVisitEntries.length > 0) {
        // Bulk-imported places carry their whole visit history in one memo -- show it as an
        // actual scrollable list of {date, note} rows here instead of one long run-on line.
        const historyWrap = document.createElement('div');
        historyWrap.style.marginTop = '4px';
        historyWrap.style.maxHeight = isMobileViewport ? '120px' : '165px';
        historyWrap.style.overflowY = 'auto';
        historyWrap.style.webkitOverflowScrolling = 'touch';
        historyWrap.style.display = 'flex';
        historyWrap.style.flexDirection = 'column';
        historyWrap.style.gap = '4px';
        displayVisitEntries.forEach((entry, idx) => {
          const rowEl = document.createElement('div');
          rowEl.style.fontSize = 'max(12px, 0.75rem)';
          rowEl.style.color = '#334155';
          rowEl.style.padding = '4px 0';
          rowEl.style.cursor = 'pointer';
          rowEl.title = `${formatPlaceBadgeDate(entry.date) || entry.date} 일정 열기`;
          rowEl.addEventListener('click', (e) => {
            e.stopPropagation();
            if (typeof onSelectDate === 'function' && entry.date) {
              onSelectDate(entry.date);
            }
          });

          if (isMobileViewport) {
            // Mobile layout: Date one line, note next line, separator line at the bottom
            const dateEl = document.createElement('div');
            dateEl.textContent = formatPlaceBadgeDate(entry.date) || entry.date;
            dateEl.style.fontWeight = '700';
            dateEl.style.color = 'var(--tone-slate-ink, #64748B)';
            dateEl.style.marginBottom = '2px';
            rowEl.appendChild(dateEl);

            const noteEl = document.createElement('div');
            noteEl.textContent = entry.note;
            noteEl.style.color = '#334155';
            rowEl.appendChild(noteEl);

            if (idx < displayVisitEntries.length - 1) {
              const divider = document.createElement('div');
              divider.style.borderTop = '1px solid var(--tone-divider, #E2E8F0)';
              divider.style.margin = '6px 0 2px 0';
              rowEl.appendChild(divider);
            }
          } else {
            // PC layout: Side-by-side (flex)
            rowEl.style.display = 'flex';
            rowEl.style.gap = '8px';
            rowEl.style.alignItems = 'flex-start';

            const dateEl = document.createElement('span');
            dateEl.textContent = formatPlaceBadgeDate(entry.date) || entry.date;
            dateEl.style.flexShrink = '0';
            dateEl.style.fontWeight = '700';
            dateEl.style.color = 'var(--tone-slate-ink, #64748B)';
            rowEl.appendChild(dateEl);

            const noteEl = document.createElement('span');
            noteEl.textContent = entry.note;
            rowEl.appendChild(noteEl);
          }
          historyWrap.appendChild(rowEl);
        });
        popupNode.appendChild(historyWrap);
      } else if (memoWithoutDate) {
        // Built via DOM nodes (not innerHTML) since memo is free-text user input -- the URL
        // portion still gets the same gray capsule badge look as renderTextWithUrlBadge, just
        // hand-built here since Leaflet popups render outside React's tree.
        const memoWrap = document.createElement('div');
        memoWrap.style.fontSize = '0.75rem';
        memoWrap.style.color = '#334155';
        memoWrap.style.marginTop = '4px';
        memoWrap.style.display = 'flex';
        memoWrap.style.flexWrap = 'wrap';
        memoWrap.style.alignItems = 'center';
        memoWrap.style.gap = '4px';
        const memoUrl = extractFirstUrl(memoWithoutDate);
        const memoText = memoUrl ? removeFirstUrl(memoWithoutDate) : memoWithoutDate;
        if (memoText) {
          const textEl = document.createElement('span');
          textEl.textContent = memoText;
          memoWrap.appendChild(textEl);
        }
        if (memoUrl) {
          const urlEl = document.createElement('a');
          urlEl.href = memoUrl;
          urlEl.target = '_blank';
          urlEl.rel = 'noopener noreferrer';
          urlEl.textContent = memoUrl;
          urlEl.style.display = 'inline-block';
          urlEl.style.padding = '2px 8px';
          urlEl.style.borderRadius = 'var(--radius-full)';
          urlEl.style.fontSize = 'max(12px, 0.75rem)';
          urlEl.style.fontWeight = '600';
          urlEl.style.backgroundColor = '#E2E8F0';
          urlEl.style.color = '#475569';
          urlEl.style.textDecoration = 'none';
          urlEl.style.wordBreak = 'break-all';
          memoWrap.appendChild(urlEl);
        }
        popupNode.appendChild(memoWrap);
      }
      // closeButton disabled -- popupCloseBtn above replaces it with one that matches this app's
      // own icon styling. maxWidth wider on desktop (PC 가로폭 확장 요청) and capped at ~80% of
      // the viewport on mobile instead of a fixed pixel width, matching the isMobileViewport
      // pattern already used for fitBounds below.
      marker.bindPopup(popupNode, {
        closeButton: false,
        closeOnClick: false,
        minWidth: 220,
        maxWidth: isMobileViewport ? Math.round(window.innerWidth * 0.82) : 460,
        maxHeight: isMobileViewport ? 220 : 320,
        // Leaflet's own autoPan and our panMapToFitMarkerPopup/centerMapOnMarkerAndPopup calls
        // (fired right after every openPopup()) both try to keep the popup on screen -- leaving
        // autoPan on let the two race, each measuring the popup mid-way through the other's
        // pan and sometimes settling in a visibly wrong spot. Disabling it makes our own
        // functions, which account for the marker's position too (not just the popup's), the
        // single source of truth for where the map ends up.
        autoPan: false,
        keepInView: false
      });
      if (onSelectPlace) marker.on('click', () => onSelectPlace(place, { fromMap: true }));
      marker.addTo(layer);
      bounds.push([place.lat, place.lng]);
    });
    // The main-screen preview map opts into this: an imported travel log can mix a handful of
    // overseas trips into an otherwise domestic cluster, and fitting bounds over every single pin
    // would zoom out to "half of Asia" just to include one of them. Restricting to domestic
    // points (and trimming outliers within Korea) keeps the default view centered on wherever
    // most of the pins actually are, capped at roughly peninsula-wide as the widest it goes.
    const fitBoundsPoints = preferDomesticBounds
      ? (() => {
          const domestic = bounds.filter(([lat, lng]) => isDomesticLatLng(lat, lng));
          return domestic.length > 0 ? trimLatLngOutliers(domestic) : bounds;
        })()
      : bounds;
    // A narrow phone viewport has much less room than the padding/maxZoom values below assume,
    // so the same fitBounds fit reads as "too zoomed in" -- pins near the fitted edge end up
    // hidden under the header/list below the map. Backing off one zoom level and padding out
    // further on mobile keeps more of the cluster in frame.
    const isMobileViewport = window.innerWidth <= 720;
    // Focused place: do not re-center on marker rebuild (lets user drag after select).
    if (focusPlace && focusPlace.id) {
      const focused = markersByIdRef.current.get(focusPlace.id);
      if (focused) {
        requestAnimationFrame(() => {
          try { focused.openPopup(); } catch (e) {}
        });
      }
    } else if (fitBoundsPoints.length === 1) {
      mapRef.current.setView(fitBoundsPoints[0], isMobileViewport ? 14 : 15);
    } else if (fitBoundsPoints.length > 1) {
      mapRef.current.fitBounds(fitBoundsPoints, {
        padding: isMobileViewport ? [50, 70] : [30, 30],
        maxZoom: isMobileViewport ? 15 : 16
      });
    } else if (preferDomesticBounds) {
      mapRef.current.setView(PLACE_MAP_DEFAULT_CENTER, 10); // 등록된 장소가 없을 때는 서울 중심으로 표시
    } else {
      mapRef.current.setView(PLACE_MAP_DEFAULT_CENTER, PLACE_MAP_DEFAULT_ZOOM);
    }
  }, [ready, places, calendar, preferDomesticBounds]);

  // Pans/zooms straight to a single place's marker and opens its popup -- driven by PlacesView's
  // list rows (clicking one focuses that place's pin here) rather than by anything inside this
  // component itself. `focusPlace` carries a monotonic `token` alongside the place id so clicking
  // the SAME row twice in a row still re-triggers the pan even though the id didn't change.
  const lastFocusTokenRef = React.useRef(null);
  React.useEffect(() => {
    if (!ready || !mapRef.current) return;
    if (!focusPlace || !focusPlace.id) {
      try { mapRef.current.closePopup(); } catch (e) {}
      lastFocusTokenRef.current = null;
      return;
    }
    if (lastFocusTokenRef.current === focusPlace.token) return;
    lastFocusTokenRef.current = focusPlace.token;
    const marker = markersByIdRef.current.get(focusPlace.id);
    if (!marker) return;
    if (focusPlace.fromMap) {
      // Clicked directly on a pin that's already on screen -- just open its popup and nudge
      // the view only if that popup would otherwise clip against the map edge, rather than
      // re-centering the whole map around a marker the user can already see.
      try { marker.openPopup(); } catch (e) {}
      requestAnimationFrame(() => panMapToFitMarkerPopup(mapRef.current, marker, { animate: true }));
      return;
    }
    const performFocus = () => {
      if (!mapRef.current) return;
      const map = mapRef.current;
      const zoom = Math.max(typeof map.getZoom === 'function' ? map.getZoom() : 16, 16);
      try { marker.openPopup(); } catch (e) {}
      let targetLatLng = marker.getLatLng();
      try {
        const popup = marker.getPopup && marker.getPopup();
        const popupEl = popup && popup.getElement && popup.getElement();
        const popupHeight = popupEl ? popupEl.offsetHeight : 0;
        if (popupHeight > 0 && typeof map.project === 'function' && typeof map.unproject === 'function') {
          const markerPoint = map.project(targetLatLng, zoom);
          targetLatLng = map.unproject(markerPoint.subtract([0, Math.round(popupHeight * 0.45)]), zoom);
        }
      } catch (_) {}
      map.setView(targetLatLng, zoom, { animate: true, duration: 0.34, easeLinearity: 0.15 });
      requestAnimationFrame(() => {
        try { marker.openPopup(); } catch (e) {}
        centerMapOnMarkerAndPopup(map, marker, { animate: true });
      });
    };

    const layer = markersLayerRef.current;
    if (layer && typeof layer.getVisibleParent === 'function') {
      const parent = layer.getVisibleParent(marker);
      if (parent && parent !== marker && typeof layer.zoomToShowLayer === 'function') {
        layer.zoomToShowLayer(marker, performFocus);
        return;
      }
    }
    performFocus();
  }, [ready, focusPlace]);

  // Container size changes (the section's collapse/expand aspect-ratio toggle & window resize)
  // fire size changes. Leaflet's internal tile grid goes stale unless invalidateSize() is called.
  const lastContainerSizeRef = React.useRef({ w: 0, h: 0 });
  React.useEffect(() => {
    const triggerInvalidate = (force = false) => {
      const el = containerRef.current;
      const map = mapRef.current;
      if (!el || !map) return;
      const w = el.clientWidth || 0;
      const h = el.clientHeight || 0;
      if (!force && w === lastContainerSizeRef.current.w && h === lastContainerSizeRef.current.h) return;
      lastContainerSizeRef.current = { w, h };
      try { map.invalidateSize({ animate: false, pan: false }); } catch (e) {}
    };
    triggerInvalidate(true);
    const t1 = setTimeout(() => triggerInvalidate(false), 50);
    const t2 = setTimeout(() => triggerInvalidate(false), 200);
    const t3 = setTimeout(() => triggerInvalidate(false), 500);
    const onWindowResize = () => triggerInvalidate(false);
    window.addEventListener('resize', onWindowResize);
    let observer = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      observer = new ResizeObserver(() => {
        triggerInvalidate(false);
      });
      observer.observe(containerRef.current);
    }
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      window.removeEventListener('resize', onWindowResize);
      if (observer) observer.disconnect();
    };
  }, [ready, resizeSignal]);

  if (loadError) {
    return /*#__PURE__*/React.createElement("div", {
      style: { width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-light)', fontSize: 'var(--font-size-md)', backgroundColor: 'var(--bg-primary)' }
    }, "지도를 불러오지 못했습니다.");
  }

  return /*#__PURE__*/React.createElement("div", {
    ref: containerRef,
    // Leaflet's internal panes/controls use z-index values up to 1000, and this div (once
    // Leaflet turns it into .leaflet-container) has no z-index of its own -- without one, it
    // never opens its own stacking context, so those high z-indexes compare directly against
    // sibling elements outside the map (like the map-expand grip button below) and win despite
    // the button's explicit z-index. Giving the container a z-index here contains Leaflet's
    // internals inside their own stacking context so the button's z-index actually applies.
    style: { width: '100%', height: '100%', backgroundColor: 'var(--border-subtle)', position: 'relative', zIndex: 1 }
  }, !ready && /*#__PURE__*/React.createElement("div", {
    className: "bp-skel-fill",
    role: "status",
    "aria-label": "지도를 불러오는 중",
    style: { position: 'absolute', inset: 0 }
  }));
}

export function PlacesView({
  onOpenAppSettings, onChangeView, chatCount = 0, settlementBadge = null, galleryCount = 0, placeCount = 0, memoCount = 0, historyCount = 0, chatLastAuthor = null, settlementLastDate = null, galleryLastDate = null, placeLastName = null, memoLastTitleWord = null, calendar, onBack, onSavePlace, onDeletePlace, showToast, onRequestConfirm, placesInitialQuery, setPlacesInitialQuery, placesInitialFocusId, setPlacesInitialFocusId, isDarkTheme, onToggleTheme, fontScalePercent, onDecreaseFont, onIncreaseFont, isChatNotifyEnabled, onToggleChatNotifications, onSharePlaces, onSelectDate, syncStatus = null, renderV2, onRegisterMenuActions = null }) {
  const React = window.React;
  const __deps = window.GATHER_UI_DEPS || {};
  const __comp = window.GATHER_UI_COMPONENTS || {};
  const PlaceMapView = __comp.PlaceMapView || __deps.PlaceMapView;
  const PlaceRegisterModal = __comp.PlaceRegisterModal || __deps.PlaceRegisterModal || (typeof window !== 'undefined' && window.GATHER_UI_COMPONENTS && window.GATHER_UI_COMPONENTS.PlaceRegisterModal);
  const SearchCategoryTabs = __deps.SearchCategoryTabs;
  const SimpleBottomSheetPicker = __deps.SimpleBottomSheetPicker;
  const PlaceCategoryMarkerIcon = __deps.PlaceCategoryMarkerIcon;
  const InlineSearchBar = __comp.InlineSearchBar || __deps.InlineSearchBar;
    const SharedSideMenuFooter = __comp.SharedSideMenuFooter || __deps.SharedSideMenuFooter;
  const SharedAppNavBlock = __comp.SharedAppNavBlock || __deps.SharedAppNavBlock;
  const WeatherBadge = __comp.WeatherBadge || __deps.WeatherBadge;
      const BackArrowIcon = __deps.BackArrowIcon;
  const BuildingIcon = __deps.BuildingIcon;
  const PencilIcon = __deps.PencilIcon;
  const PlusIcon = __comp.PlusIcon || __deps.PlusIcon;
  const SearchIcon = __deps.SearchIcon;
  const SmallXIcon = __deps.SmallXIcon;
  const TrashIcon = __comp.TrashIcon || __deps.TrashIcon;
  const ThreeLinesIcon = __deps.ThreeLinesIcon;
  const EditSelectCheckbox = __comp.EditSelectCheckbox || __deps.EditSelectCheckbox;
  const getListEditActionWrapStyle = __comp.getListEditActionWrapStyle || __deps.getListEditActionWrapStyle;
  const getListEditTextBtnStyle = __comp.getListEditTextBtnStyle || __deps.getListEditTextBtnStyle;
  const LIST_TOOLBAR_ROW_STYLE = __comp.LIST_TOOLBAR_ROW_STYLE || __deps.LIST_TOOLBAR_ROW_STYLE || {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    gap: '8px', padding: '12px 0 4px', minWidth: 0, flexWrap: 'nowrap', flexShrink: 0
  };
  const PAGE_HEADER_ICON_BTN_STYLE = __comp.PAGE_HEADER_ICON_BTN_STYLE || __deps.PAGE_HEADER_ICON_BTN_STYLE || {
    background: 'none', border: 'none', cursor: 'pointer', padding: '6px',
    color: 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
  };
  const PAGE_HEADER_BACK_BTN_STYLE = __comp.PAGE_HEADER_BACK_BTN_STYLE || __deps.PAGE_HEADER_BACK_BTN_STYLE || {
    width: '36px', height: '36px', borderRadius: '50%', backgroundColor: 'transparent', border: 'none',
    display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-muted)', flexShrink: 0
  };
  const PAGE_HEADER_ACTIONS_WRAP_STYLE = __comp.PAGE_HEADER_ACTIONS_WRAP_STYLE || __deps.PAGE_HEADER_ACTIONS_WRAP_STYLE || {
    display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0
  };
  const PAGE_HEADER_TITLE_STYLE = __comp.PAGE_HEADER_TITLE_STYLE || __deps.PAGE_HEADER_TITLE_STYLE || {
    position: 'absolute', left: '50%', transform: 'translateX(-50%)',
    display: 'flex', alignItems: 'center', fontWeight: 800, fontSize: '0.95rem',
    color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
    maxWidth: 'calc(100vw - 120px)', pointerEvents: 'none'
  };
  const getCalendarPlaces = __deps.getCalendarPlaces;
  const getPlaceCategories = __deps.getPlaceCategories;
  const parsePlaceMemoEntries = __deps.parsePlaceMemoEntries;
  const sortVisitEntriesRecentFirst = __deps.sortVisitEntriesRecentFirst;
  const upsertPlaceMemoEntry = __deps.upsertPlaceMemoEntry;
  const removePlaceMemoEntry = __deps.removePlaceMemoEntry;
  const derivePlaceVisitStatus = __deps.derivePlaceVisitStatus;
  const countPlaceVisits = __deps.countPlaceVisits;
  const getPlaceExternalMapUrl = __deps.getPlaceExternalMapUrl;
        // A plain `const isMobile = window.matchMedia(...).matches` read once per render only reflects
  // reality by accident, whenever some unrelated state change happens to force a re-render after
  // the viewport settles -- on a fresh mobile page load with no such re-render yet, it can stay
  // stuck reporting whatever it evaluated to on the very first pass. Tracked as real state with a
  // matchMedia listener instead, so it updates the moment the viewport actually crosses the
  // breakpoint (load, rotation, resize) regardless of what else is re-rendering this component.
  // 720px, not 640px, to match this file's own isMobileViewport breakpoint (used for the map's
  // fitBounds zoom) and the place-category-tabs-desktop-only/place-category-select-mobile-only
  // CSS media queries below -- the previous 640px here disagreed with both, so a viewport between
  // 640-720px got neither the desktop nor the mobile category bar rendered by React at all.
  const [isMobile, setIsMobile] = React.useState(() => typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(max-width: 720px)').matches);
  React.useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(max-width: 720px)');
    const handleChange = () => setIsMobile(mq.matches);
    handleChange();
    if (mq.addEventListener) mq.addEventListener('change', handleChange);
    else if (mq.addListener) mq.addListener(handleChange);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', handleChange);
      else if (mq.removeListener) mq.removeListener(handleChange);
    };
  }, []);

  const [isRegisterOpen, setIsRegisterOpen] = React.useState(false);
  const [editingPlace, setEditingPlace] = React.useState(null);
  const [categoryFilter, setCategoryFilter] = React.useState('all');
  const [visitFilter, setVisitFilter] = React.useState('all'); // 'all', 'visited', 'planned'
  const [mapExpanded, setMapExpanded] = React.useState(false);
  // The expanded map is position:fixed over the page. top:0/bottom:0 put its top edge (and the
  // zoom control) under the page header and its bottom under the mobile nav, so it now spans the
  // gap between the two, re-measured on resize/rotation (the header height includes the
  // standalone-app status bar inset).
  const [expandedMapInsets, setExpandedMapInsets] = React.useState({ top: 0, bottom: 0 });
  React.useLayoutEffect(() => {
    if (!mapExpanded) return undefined;
    const measure = () => {
      const visible = el => el && el.getClientRects().length > 0 && getComputedStyle(el).display !== 'none';
      const header = Array.from(document.querySelectorAll('.bp-header, .v2-page-header')).find(visible);
      const nav = Array.from(document.querySelectorAll('.bp-mobile-bottom-nav')).find(visible);
      const top = header ? Math.max(0, Math.round(header.getBoundingClientRect().bottom)) : 0;
      const bottom = nav ? Math.max(0, Math.round(window.innerHeight - nav.getBoundingClientRect().top)) : 0;
      setExpandedMapInsets(prev => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [mapExpanded]);
  // { id, token } for PlaceMapView's focus effect -- token increments on every select so clicking
  // the same list row twice in a row still re-triggers the pan/zoom even though id didn't change.
  const [focusPlace, setFocusPlace] = React.useState(null);
  const focusTokenRef = React.useRef(0);
  const scrollBodyRef = React.useRef(null);
  
  // Refined: Header search and Map drag height states
  const [listSearchQuery, setListSearchQuery] = React.useState('');
  const [isPlacesMenuOpen, setIsPlacesMenuOpen] = React.useState(false);
  const [isSearchOpen, setIsSearchOpen] = React.useState(false);
  // v2 shell (PC): side-nav's per-tab submenu needs 장소 검색/장소 등록 -- 장소 등록 already has
  // a FAB (onCompose, see renderV2 usage below) but the search toggle above is otherwise local
  // to this component.
  React.useEffect(() => {
    if (typeof onRegisterMenuActions !== 'function') return undefined;
    onRegisterMenuActions({
      search: () => {
        if (typeof renderV2 === 'function' && window.__gatherOpenPageSearch) window.__gatherOpenPageSearch();
        else setIsSearchOpen(true);
      },
      register: () => { setEditingPlace(null); setIsRegisterOpen(true); },
    });
    return () => onRegisterMenuActions(null);
  }, [onRegisterMenuActions]);
  // Per-date memo entry being edited inline (comment-style), keyed `${placeId}::${entry.date}` so
  // only one entry across all place cards is in edit mode at a time.
  const [editingMemoEntryKey, setEditingMemoEntryKey] = React.useState(null);
  const [editingMemoEntryText, setEditingMemoEntryText] = React.useState('');
  // A place card with 2+ visit-memo entries shows only the most recent one by default, with a
  // "N개 장소 더보기" toggle to reveal the rest -- keyed by place id, independent per card.
  const [expandedPlaceMemoIds, setExpandedPlaceMemoIds] = React.useState(() => new Set());
  const togglePlaceMemoExpanded = placeId => setExpandedPlaceMemoIds(prev => {
    const next = new Set(prev);
    if (next.has(placeId)) next.delete(placeId); else next.add(placeId);
    return next;
  });
  const [isBulkShareMode, setIsBulkShareMode] = React.useState(false);
  const [selectedBulkShareKeys, setSelectedBulkShareKeys] = React.useState(() => new Set());
  const [isGeneratingBulkShareUrl, setIsGeneratingBulkShareUrl] = React.useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = React.useState(false);
  const [isSavingGatherPlacesPaste, setIsSavingGatherPlacesPaste] = React.useState(false);
  const [gatherPlacesPastePreview, setGatherPlacesPastePreview] = React.useState(null);
  const [bulkShareResultUrl, setBulkShareResultUrl] = React.useState('');
  const listScrollAnimRef = React.useRef(0);

  React.useEffect(() => {
    if (placesInitialQuery) {
      setListSearchQuery(placesInitialQuery);
      if (typeof renderV2 === 'function' && window.__gatherOpenPageSearch) window.__gatherOpenPageSearch();
      else setIsSearchOpen(true);
      setCategoryFilter('all');
      setPlacesInitialQuery('');
    }
  }, [placesInitialQuery, setPlacesInitialQuery]);
  const [mapHeight, setMapHeight] = React.useState(() => Math.round((readAppVvHeight(window, document) || window.innerHeight || 800) * 0.4));
  
  const isDraggingRef = React.useRef(false);
  const mapResizeMovedRef = React.useRef(false);
  const mapUserResizedRef = React.useRef(false);
  const startYRef = React.useRef(0);
  const startHeightRef = React.useRef(mapHeight);
  const mapHeightRef = React.useRef(mapHeight);
  
  React.useEffect(() => {
    mapHeightRef.current = mapHeight;
  }, [mapHeight]);
  React.useEffect(() => {
    return subscribeAppVvRemeasure(() => {
      if (mapUserResizedRef.current || isDraggingRef.current) return;
      const next = Math.round((readAppVvHeight(window, document) || window.innerHeight || 800) * 0.4);
      setMapHeight(next);
    }, window, document);
  }, []);

  // V2 desktop: size the map once so the category bar's bottom hairline sits on the same pixel
  // row as the side nav's divider under 메모 -- one continuous line across rail and page.
  // The drag handle still resizes freely afterwards; other layouts keep the 40% default.
  const mapAreaRef = React.useRef(null);
  const categoryTabsRef = React.useRef(null);
  const mapAlignedRef = React.useRef(false);
  React.useLayoutEffect(() => {
    if (mapAlignedRef.current || typeof renderV2 !== 'function' || isMobile) return;
    const area = mapAreaRef.current;
    const tabs = categoryTabsRef.current;
    if (!area || !tabs) return;
    const divider = [...document.querySelectorAll('.bp-side-nav-group')]
      .find(group => parseFloat(getComputedStyle(group).borderTopWidth) > 0 && group.getBoundingClientRect().height > 0);
    if (!divider) return;
    mapAlignedRef.current = true;
    const target = divider.getBoundingClientRect().top + 1 - area.getBoundingClientRect().top - tabs.getBoundingClientRect().height;
    if (target >= 160) setMapHeight(Math.round(target));
  });

  const beginMapResize = event => {
    event.preventDefault();
    isDraggingRef.current = true;
    mapResizeMovedRef.current = false;
    startYRef.current = event.clientY;
    startHeightRef.current = mapHeightRef.current;
    if (event.currentTarget.setPointerCapture) event.currentTarget.setPointerCapture(event.pointerId);
  };
  const moveMapResize = event => {
    if (!isDraggingRef.current) return;
    const deltaY = event.clientY - startYRef.current;
    if (Math.abs(deltaY) > 4) mapResizeMovedRef.current = true;
    const nextHeight = Math.max(160, Math.min(window.innerHeight - 220, startHeightRef.current + deltaY));
    mapUserResizedRef.current = true;
    setMapHeight(nextHeight);
  };
  const endMapResize = () => {
    if (isDraggingRef.current && !mapResizeMovedRef.current) {
      setMapExpanded(prev => !prev);
    }
    isDraggingRef.current = false;
  };

  const places = getCalendarPlaces(calendar);
  const categories = getPlaceCategories(calendar);
  const categoryMap = categories.reduce((acc, c) => { acc[c.id] = c; return acc; }, {});

  const handleOpenRegister = () => {
    setEditingPlace(null);
    setIsRegisterOpen(true);
  };
  const handleEditPlace = place => {
    setEditingPlace(place);
    setIsRegisterOpen(true);
  };
  const toggleBulkShareSelected = key => {
    if (!key) return;
    setSelectedBulkShareKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };
  const handleToggleBulkShareMode = () => {
    setIsBulkShareMode(v => !v);
    setSelectedBulkShareKeys(new Set());
  };
  const handleClickBulkDelete = () => {
    const keys = Array.from(selectedBulkShareKeys);
    if (!keys.length || isBulkDeleting || typeof onDeletePlace !== 'function') return;
    const keySet = new Set(keys);
    const selected = (places || []).filter(place => keySet.has(place.id));
    const count = selected.length;
    if (!count) return;
    const run = async () => {
      setIsBulkDeleting(true);
      try {
        // One call for all of them: it saves once and shows '장소 N개를 삭제했습니다.' with 되돌리기.
        const ok = await Promise.resolve(onDeletePlace(selected.map(place => place.id)));
        const deleted = ok !== false ? count : 0;
        if (!deleted && showToast) showToast('삭제할 장소를 처리하지 못했습니다.', 'error');
        setSelectedBulkShareKeys(new Set());
        if (deleted) setIsBulkShareMode(false);
      } finally {
        setIsBulkDeleting(false);
      }
    };
    const message = `선택한 장소 ${count}개를 이 캘린더에서 삭제하시겠습니까? 다른 캘린더 원본은 그대로 둡니다.`;
    if (typeof onRequestConfirm === 'function') onRequestConfirm('삭제', message, run);
    else void run();
  };
  const handleClickBulkShare = async () => {
    const keys = Array.from(selectedBulkShareKeys);
    if (!keys.length || isGeneratingBulkShareUrl) return;
    if (keys.length > getGatherPlacesMaxShare()) {
      if (showToast) showToast(`한 번에 ${getGatherPlacesMaxShare()}개까지 공유할 수 있습니다.`, 'error');
      return;
    }
    const keySet = new Set(keys);
    const selected = (places || []).filter(place => keySet.has(place.id));
    if (!selected.length) {
      if (showToast) showToast('공유할 장소를 선택해 주세요.', 'error');
      return;
    }
    setIsGeneratingBulkShareUrl(true);
    try {
      const fragment = encodeGatherPlacesFragment(selected);
      if (!fragment) {
        if (showToast) showToast('공유 URL 생성 실패', 'error');
        return;
      }
      const shareUrl = `${window.location.origin}${window.location.pathname}${fragment}`;
      const ok = await copyTextToClipboard(shareUrl);
      setBulkShareResultUrl(shareUrl);
      setIsBulkShareMode(false);
      setSelectedBulkShareKeys(new Set());
      if (showToast) showToast(ok ? `장소 ${selected.length}개 공유 URL이 복사되었습니다.` : 'URL 생성은 됐지만 복사에 실패했습니다.', ok ? 'success' : 'error');
    } finally {
      setIsGeneratingBulkShareUrl(false);
    }
  };
  const offerGatherPlacesPaste = (incoming) => {
    const placesToPaste = Array.isArray(incoming) ? incoming : null;
    if (!placesToPaste || !placesToPaste.length) return false;
    setGatherPlacesPastePreview(placesToPaste);
    return true;
  };
  const handlePastePlacesFromClipboard = async (e) => {
    if (e) e.stopPropagation();
    if (isSavingGatherPlacesPaste) return;
    let clipboardText = '';
    try { clipboardText = await navigator.clipboard.readText(); } catch (_) { /* not granted/available */ }
    const parsed = parseGatherPlacesClipboardText(clipboardText);
    if (!parsed) {
      if (showToast) showToast('클립보드에 장소 공유 URL이 없습니다.', 'error');
      return;
    }
    offerGatherPlacesPaste(parsed);
  };
  const handleConfirmGatherPlacesPaste = async () => {
    if (!gatherPlacesPastePreview || typeof onSavePlace !== 'function' || isSavingGatherPlacesPaste) return;
    setIsSavingGatherPlacesPaste(true);
    const placesBefore = snapshotPlaces();
    try {
      let added = 0;
      for (const place of gatherPlacesPastePreview) {
        const ok = await Promise.resolve(onSavePlace({
          name: place.name,
          alias: place.alias || '',
          address: place.address || '',
          lat: place.lat,
          lng: place.lng,
          categoryId: place.categoryId || 'etc',
          memo: place.memo || '',
          visitStatus: place.visitStatus === 'planned' ? 'planned' : 'visited',
          visitDate: place.visitDate || '',
          sourcePlaceId: place.sourcePlaceId || ''
        }));
        if (ok !== false) added += 1;
      }
      if (added) showUndoableToast(showToast, `장소 ${added}개를 붙여넣었습니다.`, () => revertPlaceChanges(placesBefore, added), { doneMessage: '장소 붙여넣기를 되돌렸습니다.' });
      else if (showToast) showToast('장소 붙여넣기에 실패했습니다.', 'error');
      if (added) setGatherPlacesPastePreview(null);
    } finally {
      setIsSavingGatherPlacesPaste(false);
    }
  };
  React.useEffect(() => {
    const handlePaste = e => {
      const target = e.target;
      if (target && ((target.closest && target.closest('input, textarea, select, [contenteditable="true"]')) || target.isContentEditable)) return;
      const text = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
      const parsed = parseGatherPlacesClipboardText(text);
      if (!parsed) return;
      e.preventDefault();
      setIsPlacesMenuOpen(false);
      offerGatherPlacesPaste(parsed);
    };
    document.addEventListener('paste', handlePaste);
    return () => document.removeEventListener('paste', handlePaste);
  }, []);
  React.useEffect(() => {
    const onKey = e => {
      if (e.key !== 'Escape') return;
      const target = e.target;
      if (target && ((target.closest && target.closest('input, textarea, select, [contenteditable="true"]')) || target.isContentEditable)) return;
      if (isRegisterOpen) return;
      if (gatherPlacesPastePreview) { setGatherPlacesPastePreview(null); e.preventDefault(); return; }
      if (bulkShareResultUrl) { setBulkShareResultUrl(''); e.preventDefault(); return; }
      if (isBulkShareMode) {
        setIsBulkShareMode(false);
        setSelectedBulkShareKeys(new Set());
        e.preventDefault();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isRegisterOpen, gatherPlacesPastePreview, bulkShareResultUrl, isBulkShareMode]);
  const renderPlacesVisitFilter = () => /*#__PURE__*/React.createElement("div", {
    className: "visit-filter-toggle-mobile",
    style: {
      display: 'inline-flex', alignItems: 'center', height: '44px', boxSizing: 'border-box',
      padding: '3px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)',
      backgroundColor: 'var(--bg-card)', flexShrink: 0, overflow: 'hidden'
    }
  },
    [
      { key: 'all', label: '전체' },
      { key: 'visited', label: '방문' },
      { key: 'planned', label: '예정' }
    ].map(tab => /*#__PURE__*/React.createElement("button", {
      key: tab.key,
      type: "button",
      onClick: () => setVisitFilter(tab.key),
      style: {
        height: '100%', boxSizing: 'border-box', padding: '0 12px', fontSize: 'var(--font-size-md)', fontWeight: 800,
        borderRadius: 'var(--radius-sm)', border: 'none', cursor: 'pointer',
        backgroundColor: visitFilter === tab.key ? 'var(--accent-primary)' : 'transparent',
        color: visitFilter === tab.key ? '#FFFFFF' : 'var(--text-muted)'
      }
    }, tab.label))
  );
  const renderPlacesActionButtons = () => {
    const iconBtn = {
      height: '44px', minHeight: '44px', width: '44px', minWidth: '44px', maxWidth: '44px', padding: 0,
      borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'center',
      cursor: 'pointer', flexShrink: 0, boxSizing: 'border-box', aspectRatio: '1 / 1'
    };
    const textBtn = typeof getListEditTextBtnStyle === 'function'
      ? getListEditTextBtnStyle(isMobile, isBulkShareMode)
      : {
          height: '44px', minHeight: '44px', minWidth: '44px', padding: isMobile ? '0 8px' : '0 14px',
          borderRadius: 'var(--radius-md)', fontSize: isMobile ? 'var(--font-size-sm)' : 'var(--font-size-md)', fontWeight: 800,
          cursor: 'pointer', flex: isBulkShareMode && isMobile ? 1 : '0 0 auto', flexShrink: 0, whiteSpace: 'nowrap', boxSizing: 'border-box'
        };
    if (!isBulkShareMode) {
      return /*#__PURE__*/React.createElement(React.Fragment, null,
        /*#__PURE__*/React.createElement("button", {
          type: "button", className: "btn btn-action btn-action-dark",
          onClick: handleOpenRegister, title: "추가", "aria-label": "장소 추가",
          style: iconBtn
        }, PlusIcon ? /*#__PURE__*/React.createElement(PlusIcon, { size: 16 }) : "+"),
        /*#__PURE__*/React.createElement("button", {
          type: "button", className: "btn btn-action btn-action-outline",
          onClick: handleToggleBulkShareMode, title: "편집", "aria-label": "편집",
          style: iconBtn
        }, PencilIcon ? /*#__PURE__*/React.createElement(PencilIcon, { size: 15 }) : "편집")
      );
    }
    return /*#__PURE__*/React.createElement(React.Fragment, null,
      /*#__PURE__*/React.createElement("button", {
        type: "button", className: "btn btn-action btn-action-danger",
        onClick: handleClickBulkDelete,
        disabled: selectedBulkShareKeys.size === 0 || isBulkDeleting,
        title: "삭제",
        "aria-label": "삭제",
        style: {
          ...iconBtn,
          cursor: (selectedBulkShareKeys.size === 0 || isBulkDeleting) ? 'default' : 'pointer',
          opacity: (selectedBulkShareKeys.size === 0 || isBulkDeleting) ? 0.5 : 1
        }
      }, TrashIcon ? /*#__PURE__*/React.createElement(TrashIcon, { size: 16 }) : (isBulkDeleting ? "..." : "삭제")),
      /*#__PURE__*/React.createElement("button", {
        type: "button", className: "btn btn-action btn-action-outline",
        onClick: handlePastePlacesFromClipboard, disabled: isSavingGatherPlacesPaste || isBulkDeleting,
        style: { ...textBtn, cursor: (isSavingGatherPlacesPaste || isBulkDeleting) ? 'wait' : 'pointer' }
      }, "붙여넣기"),
      /*#__PURE__*/React.createElement("button", {
        type: "button", className: "btn btn-action btn-action-dark",
        onClick: handleClickBulkShare,
        disabled: selectedBulkShareKeys.size === 0 || isGeneratingBulkShareUrl || isBulkDeleting,
        style: {
          ...textBtn,
          cursor: (selectedBulkShareKeys.size === 0 || isGeneratingBulkShareUrl || isBulkDeleting) ? 'default' : 'pointer',
          opacity: (selectedBulkShareKeys.size === 0 || isGeneratingBulkShareUrl || isBulkDeleting) ? 0.5 : 1
        }
      }, isGeneratingBulkShareUrl ? "생성 중..." : `일괄공유${selectedBulkShareKeys.size > 0 ? ` (${selectedBulkShareKeys.size})` : ''}`),
      /*#__PURE__*/React.createElement("button", {
        type: "button", className: "btn btn-action btn-action-outline",
        onClick: handleToggleBulkShareMode,
        disabled: isGeneratingBulkShareUrl || isBulkDeleting,
        style: textBtn
      }, "취소")
    );
  };

  // Per-date memo entry edit/delete -- mirrors MemoCard's comment edit/delete (ui-calendar-core.js)
  // but without a participant field, since a place-memo entry isn't attributed to one person.
  const handleStartEditPlaceMemoEntry = (place, entry) => {
    setEditingMemoEntryKey(`${place.id}::${entry.date}`);
    setEditingMemoEntryText(entry.note || '');
  };
  const handleCancelEditPlaceMemoEntry = () => {
    setEditingMemoEntryKey(null);
    setEditingMemoEntryText('');
  };
  const handleSavePlaceMemoEntry = async (place, entry) => {
    const text = editingMemoEntryText.trim();
    if (!text) return;
    const nextMemo = upsertPlaceMemoEntry(place.memo || '', entry.date, text);
    const placesBefore = snapshotPlaces();
    const ok = await Promise.resolve(onSavePlace({
      id: place.id, name: place.name, alias: place.alias || '',
      address: place.address || '', lat: place.lat, lng: place.lng,
      categoryId: place.categoryId || 'etc', memo: nextMemo,
      visitStatus: place.visitStatus === 'planned' ? 'planned' : 'visited',
      visitDate: place.visitDate || ''
    }));
    if (ok !== false) {
      showUndoableToast(showToast, '메모가 수정되었습니다.', () => revertPlaceSave(placesBefore));
      setEditingMemoEntryKey(null);
      setEditingMemoEntryText('');
    } else {
      showToast('메모 수정에 실패했습니다.', 'error');
    }
  };
  const handleDeletePlaceMemoEntry = (place, entry) => {
    const label = formatPlaceBadgeDate(entry.date) || entry.date;
    const placeSnapshot = JSON.parse(JSON.stringify(place));
    onRequestConfirm('메모 삭제', `"${label}" 메모를 삭제하시겠습니까?`, async () => {
      const nextMemo = removePlaceMemoEntry(place.memo || '', entry.date);
      const ok = await Promise.resolve(onSavePlace({
        id: place.id, name: place.name, alias: place.alias || '',
        address: place.address || '', lat: place.lat, lng: place.lng,
        categoryId: place.categoryId || 'etc', memo: nextMemo,
        visitStatus: place.visitStatus === 'planned' ? 'planned' : 'visited',
        visitDate: place.visitDate || ''
      }));
      if (ok !== false) {
        showToast('메모가 삭제되었습니다.', 'delete', 5000, async () => {
          const restored = await Promise.resolve(onSavePlace(placeSnapshot));
          if (restored !== false) {
            showToast('메모 삭제를 되돌렸습니다.', 'success', 3000);
          } else {
            showToast('메모 복원 실패', 'error', 4000);
          }
        });
        if (editingMemoEntryKey === `${place.id}::${entry.date}`) {
          setEditingMemoEntryKey(null);
          setEditingMemoEntryText('');
        }
      } else {
        showToast('메모 삭제에 실패했습니다.', 'error');
      }
    });
  };

  // Click on list item focuses marker. Since scrollBodyRef scrolls only the place list container
  // now, scrolling is focused on list container or we can ignore scrolling if map is fixed!
  // Wait, let's keep the smooth scroll to top of list container if list scrolls.
  const animateListScrollTo = React.useCallback((container, targetTop, durationMs = 220) => {
    if (!container) return;
    const reduceMotion = typeof window !== 'undefined'
      && window.matchMedia
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || durationMs <= 0) {
      container.scrollTop = targetTop;
      return;
    }
    const startTop = container.scrollTop;
    const delta = targetTop - startTop;
    if (Math.abs(delta) < 4) {
      container.scrollTop = targetTop;
      return;
    }
    const token = ++listScrollAnimRef.current;
    const startTime = performance.now();
    const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
    const step = now => {
      if (listScrollAnimRef.current !== token) return;
      const progress = Math.min(1, (now - startTime) / durationMs);
      container.scrollTop = startTop + (delta * easeOutCubic(progress));
      if (progress < 1) {
        requestAnimationFrame(step);
      }
    };
    requestAnimationFrame(step);
  }, []);

  const handleSelectPlaceOnMap = (place, options = {}) => {
    if (!place || !place.id) return;
    focusTokenRef.current += 1;
    const fromMap = !!(options && options.fromMap);

    // When selected from map marker, un-filter so the place card is guaranteed to be rendered in list
    if (fromMap) {
      if (categoryFilter !== 'all' && place.categoryId !== categoryFilter) {
        setCategoryFilter('all');
      }
      if (visitFilter === 'planned' && place.visitStatus !== 'planned') {
        setVisitFilter('all');
      } else if (visitFilter === 'visited' && place.visitStatus === 'planned') {
        setVisitFilter('all');
      }
      if (listSearchQuery.trim() && !placeFieldsMatchQuery(place, listSearchQuery.toLowerCase().trim())) {
        setListSearchQuery('');
      }
    }

    setFocusPlace({ id: place.id, token: focusTokenRef.current, fromMap });
  };

  // Entering this page from the main-screen places preview (see PlacesSection's onSelectPlace
  // in app-main.js) carries the id of the place that was clicked -- focus it the same way a
  // click on its own list row or map marker would, then clear the request so it doesn't
  // re-trigger on an unrelated re-render.
  const applyPendingPlaceFocus = React.useCallback((explicitId, explicitTitle) => {
    let targetId = explicitId || '';
    let targetTitle = explicitTitle || '';
    try {
      if (!targetId) targetId = localStorage.getItem('gather_places_focus_id') || '';
      if (!targetTitle) targetTitle = localStorage.getItem('gather_places_focus_title') || '';
    } catch (_) { /* ignore */ }
    if (!targetId && !targetTitle) return false;
    const allPlaces = getCalendarPlaces(calendar) || [];
    const normTitle = String(targetTitle || '').trim();
    const target = (targetId && allPlaces.find(p => p && String(p.id) === String(targetId)))
      || (normTitle && allPlaces.find(p => p && (String(p.alias || '').trim() === normTitle || String(p.name || '').trim() === normTitle)))
      || null;
    if (!target) return false;
    try {
      localStorage.removeItem('gather_places_focus_id');
      localStorage.removeItem('gather_places_focus_title');
    } catch (_) { /* ignore */ }
    setCategoryFilter('all');
    setVisitFilter('all');
    setListSearchQuery('');
    handleSelectPlaceOnMap(target);
    return true;
  }, [calendar]);

  React.useEffect(() => {
    if (placesInitialFocusId) {
      applyPendingPlaceFocus(placesInitialFocusId, '');
      if (typeof setPlacesInitialFocusId === 'function') setPlacesInitialFocusId(null);
      return;
    }
    applyPendingPlaceFocus('', '');
  }, [placesInitialFocusId, setPlacesInitialFocusId, applyPendingPlaceFocus]);

  React.useEffect(() => {
    const onFocusReq = (ev) => {
      const detail = (ev && ev.detail) || {};
      applyPendingPlaceFocus(detail.id || '', detail.title || '');
    };
    window.addEventListener('gather-places-focus', onFocusReq);
    return () => window.removeEventListener('gather-places-focus', onFocusReq);
  }, [applyPendingPlaceFocus]);

  // Scroll list container whenever focusPlace updates and DOM is rendered
  React.useEffect(() => {
    if (!focusPlace || !focusPlace.id) return;
    const targetId = focusPlace.id;
    let attempts = 0;

    const tryScroll = () => {
      const container = scrollBodyRef.current;
      if (!container) return;
      const safeId = (window.CSS && CSS.escape) ? CSS.escape(String(targetId)) : String(targetId).replace(/"/g, '');
      const row = container.querySelector('[data-place-id="' + safeId + '"]');
      if (!row) {
        if (attempts < 12) {
          attempts++;
          setTimeout(tryScroll, 45);
        }
        return;
      }

      if (container.scrollHeight > container.clientHeight + 4) {
        const containerRect = container.getBoundingClientRect();
        const rowRect = row.getBoundingClientRect();
        const relativeTop = rowRect.top - containerRect.top + container.scrollTop;
        const targetTop = Math.max(0, relativeTop - 12);
        const maxTop = Math.max(0, container.scrollHeight - container.clientHeight);
        const finalTop = Math.min(maxTop, targetTop);
        animateListScrollTo(container, finalTop, 220);
        return;
      }

      const outerScroller = row.closest('.v2-places-legacy, .v2-dest-body, .places-view-container');
      if (outerScroller && outerScroller.scrollHeight > outerScroller.clientHeight + 4) {
        const scrollerRect = outerScroller.getBoundingClientRect();
        const rowRect = row.getBoundingClientRect();
        const relativeTop = rowRect.top - scrollerRect.top + outerScroller.scrollTop;
        const targetTop = Math.max(0, relativeTop - Math.max(16, Math.round((outerScroller.clientHeight - rowRect.height) * 0.25)));
        if (typeof outerScroller.scrollTo === 'function') {
          outerScroller.scrollTo({ top: targetTop, behavior: 'smooth' });
        } else {
          outerScroller.scrollTop = targetTop;
        }
        return;
      }

      if (typeof row.scrollIntoView === 'function') {
        row.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    };

    const timer = setTimeout(tryScroll, 30);
    return () => clearTimeout(timer);
  }, [focusPlace, animateListScrollTo]);
  const handleCloseModal = () => {
    setIsRegisterOpen(false);
    setEditingPlace(null);
  };

  // 가장 최근에 등록되었거나 정보가 수정된 장소가 맨 위로 -- handleSavePlace(app-main.js)가
  // 생성/수정 시 항상 updatedAt을 현재 시각으로 찍어주므로(createdAt은 최초 생성 시각 그대로
  // 유지) 모든 장소에 항상 값이 있다. 예전엔 방문일자(getPlaceSortDateKey) 기준으로 먼저
  // 정렬해서 방문 예정일이 먼 미래인 장소가 최근에 등록한 장소보다 위로 올라가는 등, "최근
  // 등록/수정 순"이라는 사용자 기대와 다르게 보였다.
  const sortedPlaces = [...places].sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));

  
  // Feeds the "전체 N" badge and countsByCategory below -- both need to move together with
  // visitFilter (전체/방문/예정), not just listSearchQuery, or clicking 방문/예정 changes which
  // place cards actually show (see filteredPlaces below) while every badge next to it keeps
  // showing the unfiltered total, which is what this used to do.
  const searchedPlaces = React.useMemo(() => {
    return places.filter(p => {
      const isPlanned = p.visitStatus === 'planned';
      if (visitFilter === 'visited' && isPlanned) return false;
      if (visitFilter === 'planned' && !isPlanned) return false;
      if (!listSearchQuery.trim()) return true;
      return placeFieldsMatchQuery(p, listSearchQuery.toLowerCase().trim());
    });
  }, [places, listSearchQuery, visitFilter]);

  const countsByCategory = React.useMemo(() => {
    return searchedPlaces.reduce((acc, p) => {
      acc[p.categoryId] = (acc[p.categoryId] || 0) + 1;
      return acc;
    }, {});
  }, [searchedPlaces]);
  
  // Filter by category filter, visit status filter, AND listSearchQuery query!
  const filteredPlaces = sortedPlaces.filter(p => {
    if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) return false;
    const isPlanned = p.visitStatus === 'planned';
    if (visitFilter === 'visited' && isPlanned) return false;
    if (visitFilter === 'planned' && !isPlanned) return false;
    if (listSearchQuery.trim()) {
      return placeFieldsMatchQuery(p, listSearchQuery.toLowerCase().trim());
    }
    return true;
  });

  const __placesLegacyTree = /*#__PURE__*/React.createElement("div", {
    className: "places-view-container",
    style: {
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'var(--bg-primary)',
      display: 'flex', flexDirection: 'column',
      width: '100%', maxWidth: '100%', overflowX: 'hidden'
    }
  },
    // iOS 홈화면 설치(standalone) 상태에서 콘텐츠가 상태바 영역까지 그려지는 걸 막는 여백 --
    // 헤더 자체의 높이/정렬은 그대로 두고, 헤더와 같은 배경색의 스페이서를 그 위에 얹어
    // 상태바 아이콘과 겹치지 않게 한다. 일반 브라우저 탭에서는 0px라 보이지 않는다.
    /*#__PURE__*/React.createElement("div", {
      style: { height: 'env(safe-area-inset-top, 0px)', flexShrink: 0, backgroundColor: 'var(--bg-card)' }
    }),
    /* Header: inline back button, centered title, right action buttons */
    /*#__PURE__*/React.createElement("div", {
      className: "places-view-header",
      style: {
        position: 'relative', height: '56px',
        backgroundColor: 'var(--bg-card)', borderBottom: '1px solid var(--border-subtle)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 16px', zIndex: 1010, flexShrink: 0
      }
    },
      /* Back button inline inside header */
      /*#__PURE__*/React.createElement("button", {
        type: "button",
        onClick: onBack,
        "aria-label": "뒤로가기",
        style: PAGE_HEADER_BACK_BTN_STYLE
      }, /*#__PURE__*/React.createElement(BackArrowIcon, { size: 22 })),
      
      /* Title */
      /*#__PURE__*/React.createElement("div", {
        style: PAGE_HEADER_TITLE_STYLE
      }, calendar.title, " 장소"),
      
      /* Right Controls: search + 3-line menu */
      /*#__PURE__*/React.createElement("div", { style: PAGE_HEADER_ACTIONS_WRAP_STYLE },
        /* Search + 3-line menu */
        /*#__PURE__*/React.createElement("button", {
          type: "button",
          onClick: () => setIsSearchOpen(prev => { if (prev) setListSearchQuery(''); return !prev; }),
          title: "장소 검색",
          "aria-label": "장소 검색",
          style: PAGE_HEADER_ICON_BTN_STYLE
        }, SearchIcon ? /*#__PURE__*/React.createElement(SearchIcon, { size: 20 }) : "🔍"),
        /*#__PURE__*/React.createElement("button", {
          type: "button",
          onClick: () => setIsPlacesMenuOpen(true),
          title: "장소 메뉴",
          "aria-label": "장소 메뉴 열기",
          style: PAGE_HEADER_ICON_BTN_STYLE
        }, ThreeLinesIcon ? /*#__PURE__*/React.createElement(ThreeLinesIcon, { size: 22 }) : "☰")
      )
    ),
    /* Slide-down search input bar (shared InlineSearchBar) */
    isSearchOpen && InlineSearchBar && /*#__PURE__*/React.createElement(InlineSearchBar, {
      value: listSearchQuery,
      placeholder: "등록된 장소명 또는 주소 검색...",
      onChange: e => {
        const val = e.target.value;
        setListSearchQuery(val);
        if (val.trim()) setCategoryFilter('all');
      },
      onClose: () => { setIsSearchOpen(false); setListSearchQuery(''); }
    }),

    /* Sticky Map Area */
    /*#__PURE__*/React.createElement("div", {
      className: "places-map-sticky-area",
      ref: mapAreaRef,
      style: mapExpanded
        ? { position: 'fixed', top: expandedMapInsets.top, left: 0, right: 0, bottom: expandedMapInsets.bottom, zIndex: 1005 }
        : { position: 'relative', width: '100%', height: `${mapHeight}px`, minHeight: '160px', flexShrink: 0, zIndex: 10 }
    },
      /*#__PURE__*/React.createElement(PlaceMapView, {
        places,
        calendar,
        scrollWheelZoom: true,
        resizeSignal: `${mapExpanded}_${mapHeight}`,
        focusPlace,
        onSelectPlace: handleSelectPlaceOnMap,
        onSelectDate: onSelectDate
      }),
      
      /* Shared ns-resize grip — same PanelResizeHandle as the chat composer. */
      /*#__PURE__*/React.createElement("div", {
        className: "panel-resize-bar",
        style: {
          position: 'absolute', left: 0, right: 0, bottom: 0, height: '22px',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          backgroundColor: 'var(--bg-card)', zIndex: 6, boxSizing: 'border-box'
        }
      },
        /*#__PURE__*/React.createElement(PanelResizeHandle, {
          label: mapExpanded ? '지도 축소' : '지도 높이 조절',
          value: mapHeight,
          min: 160,
          max: Math.max(160, window.innerHeight - 220),
          onPointerDown: beginMapResize,
          onPointerMove: moveMapResize,
          onPointerUp: endMapResize,
          onPointerCancel: endMapResize,
          onKeyDown: event => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              setMapExpanded(prev => !prev);
              return;
            }
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
            event.preventDefault();
            const delta = event.key === 'ArrowDown' ? 24 : -24;
            mapUserResizedRef.current = true;
          setMapHeight(height => Math.max(160, Math.min((readAppVvHeight(window, document) || window.innerHeight) - 220, height + delta)));
          }
        })
      )
    ),

    /* Sticky Category Tabs */
    !mapExpanded && categories.length > 0 && /*#__PURE__*/React.createElement("div", {
      className: "places-category-sticky-tabs",
      ref: categoryTabsRef,
      style: { flexShrink: 0, zIndex: 9, backgroundColor: 'var(--bg-card)' }
    },
      /* Desktop Category Bar (Only on PC) */
      !isMobile && /*#__PURE__*/React.createElement("div", { className: "place-category-tabs-desktop-only" },
        /*#__PURE__*/React.createElement(SearchCategoryTabs, {
          activeColor: typeof renderV2 === 'function' ? 'var(--v2-primary, #7C2FE5)' : undefined,
          tabs: [
            { key: 'all', label: '전체', count: searchedPlaces.length, color: typeof renderV2 === 'function' ? 'var(--v2-primary, #7C2FE5)' : '#2563EB' },
            ...categories.map(category => ({
              key: category.id,
              // Desktop tab bar uses plain text labels (V2 reference) -- the emoji icon
              // belongs to the mobile select box / card badges, not this row.
              label: category.name,
              count: countsByCategory[category.id] || 0,
              color: category.color
            }))
          ],
          activeKey: categoryFilter,
          onSelect: setCategoryFilter,
          containerStyle: { backgroundColor: 'var(--bg-card)' },
          tabPadding: '12px 4px',
          tabTextStyle: { fontSize: 'var(--font-size-base)', fontWeight: 700 },
          countBadgeClassName: "section-count-badge"
        })
      ),
      /* Mobile Category Select Box (visit filter lives on the list toolbar below) */
      isMobile && /*#__PURE__*/React.createElement("div", {
        className: "place-category-select-mobile-only",
        style: { display: 'flex', alignItems: 'center', padding: '6px 12px' }
      },
        /*#__PURE__*/React.createElement(SimpleBottomSheetPicker, {
          title: "항목 선택",
          value: categoryFilter,
          options: [
            {
              value: 'all',
              label: /*#__PURE__*/React.createElement(React.Fragment, null, "전체 ", (() => {
                const isMulti = searchedPlaces.length > 9;
                return /*#__PURE__*/React.createElement("span", {
                  className: `section-count-badge ${isMulti ? 'is-multi-digit' : 'is-single-digit'}`,
                  "data-digits": isMulti ? "multi" : "single",
                  style: {
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    minWidth: isMulti ? '28px' : '20px', height: '20px',
                    width: isMulti ? 'auto' : '20px',
                    aspectRatio: isMulti ? 'auto' : '1 / 1',
                    borderRadius: '9999px',
                    backgroundColor: searchedPlaces.length >= 1 ? 'var(--v2-primary, #2563EB)' : '#E2E8F0',
                    color: searchedPlaces.length >= 1 ? '#FFFFFF' : '#475569',
                    fontSize: 'var(--font-size-sm)', fontWeight: 'bold',
                    padding: isMulti ? '0 7px' : '0',
                    marginLeft: '4px'
                  }
                }, searchedPlaces.length);
              })())
            },
            ...categories.map(category => {
              const cCount = countsByCategory[category.id] || 0;
              const isMulti = cCount > 9;
              const PlaceCategoryOptionLabel = __comp.PlaceCategoryOptionLabel || __deps.PlaceCategoryOptionLabel;
              return {
                value: category.id,
                label: /*#__PURE__*/React.createElement(React.Fragment, null,
                  PlaceCategoryOptionLabel
                    ? /*#__PURE__*/React.createElement(PlaceCategoryOptionLabel, { category, size: 18 })
                    : category.name,
                  " ",
                  /*#__PURE__*/React.createElement("span", {
                    className: `section-count-badge ${isMulti ? 'is-multi-digit' : 'is-single-digit'}`,
                    "data-digits": isMulti ? "multi" : "single",
                    style: {
                      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                      minWidth: isMulti ? '28px' : '20px', height: '20px',
                      width: isMulti ? 'auto' : '20px',
                      aspectRatio: isMulti ? 'auto' : '1 / 1',
                      borderRadius: '9999px',
                      backgroundColor: cCount >= 1 ? (category.color || '#2563EB') : '#E2E8F0',
                      color: cCount >= 1 ? '#FFFFFF' : '#475569',
                      fontSize: 'var(--font-size-sm)', fontWeight: 'bold',
                      padding: isMulti ? '0 7px' : '0',
                      marginLeft: '4px'
                    }
                  }, cCount)
                )
              };
            })
          ],
          onSelect: setCategoryFilter
        })
      )
    ),

    /* List toolbar: 전체|방문|예정 + 추가/편집 (gallery module). Hidden while map is expanded. */
    !mapExpanded && /*#__PURE__*/React.createElement("div", {
      className: "places-list-toolbar",
      style: {
        ...LIST_TOOLBAR_ROW_STYLE,
        padding: '20px 16px 14px',
        gap: isMobile ? '6px' : '8px',
        backgroundColor: 'var(--bg-primary)'
      }
    },
      (!isBulkShareMode || !isMobile) && renderPlacesVisitFilter(),
      /*#__PURE__*/React.createElement("div", {
        style: typeof getListEditActionWrapStyle === 'function'
          ? getListEditActionWrapStyle(isBulkShareMode, isMobile)
          : {
              display: 'flex', alignItems: 'center', gap: isMobile ? '4px' : '6px', flexShrink: 0, minWidth: 0, flexWrap: 'nowrap',
              justifyContent: isBulkShareMode ? 'stretch' : 'flex-end',
              marginLeft: isBulkShareMode ? 0 : 'auto',
              flex: isBulkShareMode ? 1 : undefined,
              width: isBulkShareMode && isMobile ? '100%' : 'auto'
            }
      }, renderPlacesActionButtons())
    ),

    /* Scrollable Cards List Container (Scrolling independently). Cards render directly here --
       no extra card-styled wrapper div around the whole list (each place-card-row already has
       its own border/background/radius; wrapping them all in a second card box double-boxed
       them, per user feedback). */
    !mapExpanded && /*#__PURE__*/React.createElement("div", {
      ref: scrollBodyRef,
      className: "places-list-body",
      style: { flex: 1, overflowY: 'auto', padding: '20px', display: 'flex', flexDirection: 'column', gap: '10px' }
    },
        filteredPlaces.length === 0 ? /*#__PURE__*/React.createElement("div", {
          style: { padding: '30px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--font-size-base)' }
        }, places.length === 0 ? "등록된 장소가 없습니다. 추가 버튼을 눌러 등록해 보세요." : "검색 조건에 맞는 장소가 없습니다.") :
        filteredPlaces.map(place => {
          const category = categoryMap[place.categoryId] || categoryMap.etc;
          const memoEntries = parsePlaceMemoEntries(place.memo);
          const displayVisitEntries = sortVisitEntriesRecentFirst(memoEntries.filter(e => e.date));
          const memoWithoutDate = memoEntries.filter(e => !e.date).map(e => e.note).join('\n');
          const isPlaceFocused = !!(focusPlace && focusPlace.id === place.id);
          const isChecked = isBulkShareMode && selectedBulkShareKeys.has(place.id);
          return /*#__PURE__*/React.createElement("article", {
            key: place.id,
            // Same purple-border + up/down-shake "you were just brought here" treatment used
            // everywhere else in the app (see chat-search-focused-bubble/chat-search-shake).
            className: "place-card-row" + (isPlaceFocused && !isBulkShareMode ? " is-focused chat-search-focused-bubble" : ""),
            "data-place-id": place.id,
            "data-no-press-feedback": true,
            role: isBulkShareMode ? "checkbox" : undefined,
            "aria-checked": isBulkShareMode ? !!isChecked : undefined,
            tabIndex: isBulkShareMode ? 0 : undefined,
            onClickCapture: e => {
              if (isBulkShareMode) {
                e.preventDefault();
                e.stopPropagation();
                toggleBulkShareSelected(place.id);
                return;
              }
              if (e.target && typeof e.target.closest === 'function' && e.target.closest('button, input, textarea, select')) return;
              handleSelectPlaceOnMap(place);
            },
            onKeyDown: !isBulkShareMode ? undefined : (e) => {
              if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'BUTTON')) return;
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                if (isBulkShareMode) toggleBulkShareSelected(place.id);
                else handleSelectPlaceOnMap(place);
              }
            },
            style: {
              display: 'flex', flexDirection: 'column', gap: '4px',
              padding: isBulkShareMode ? '10px 12px 10px 36px' : '10px 12px', position: 'relative',
              border: isChecked ? '2px solid var(--accent-primary)' : (isPlaceFocused ? '1px solid var(--a-brand-light, #8B5CF6)' : '1px solid var(--border-subtle)'),
              boxShadow: 'none',
              borderRadius: 'var(--radius-md)',
              cursor: 'pointer',
              backgroundColor: isChecked ? 'rgb(var(--a-brand-rgb, 79 70 229) / 0.08)' : (isPlaceFocused ? 'rgb(var(--a-brand-light-rgb, 139 92 246) / 0.08)' : 'var(--bg-card)'),
              transition: 'border-color 0.15s ease, background-color 0.15s ease'
            }
          },
            // Non-bulk cards include edit/link controls, so the clickable card surface cannot
            // also be a focusable role=button. Provide a separate, screen-reader keyboard path
            // while the article itself retains its familiar pointer interaction.
            !isBulkShareMode && /*#__PURE__*/React.createElement("button", {
              type: "button",
              "aria-label": `${place.alias || place.name || '장소'} 지도에서 보기`,
              onClick: event => { event.stopPropagation(); handleSelectPlaceOnMap(place); },
              style: {
                position: 'absolute', width: '1px', height: '1px', padding: 0, margin: '-1px',
                overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0
              }
            }, "지도에서 보기"),
            isBulkShareMode && (EditSelectCheckbox
              ? /*#__PURE__*/React.createElement(EditSelectCheckbox, { checked: isChecked, variant: "onCard" })
              : /*#__PURE__*/React.createElement("span", {
              "aria-hidden": true,
              style: {
                position: 'absolute', top: '8px', left: '8px', width: '20px', height: '20px', borderRadius: '5px',
                border: isChecked ? 'none' : '2px solid var(--border-strong, #94A3B8)',
                backgroundColor: isChecked ? 'var(--accent-primary)' : 'var(--bg-card)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 1px 3px rgba(0,0,0,0.15)', pointerEvents: 'none'
              }
            }, isChecked && /*#__PURE__*/React.createElement("svg", {
              xmlns: "http://www.w3.org/2000/svg", width: "14", height: "14", viewBox: "0 0 24 24",
              fill: "none", stroke: "#fff", strokeWidth: "3", strokeLinecap: "round", strokeLinejoin: "round"
            }, /*#__PURE__*/React.createElement("path", { d: "M20 6 9 17l-5-5" })))),
            /* Top-right absolute action buttons */
            !isBulkShareMode && /*#__PURE__*/React.createElement("div", {
              style: { position: 'absolute', top: '8px', right: '8px', display: 'flex', alignItems: 'center', gap: '4px', zIndex: 10 },
              onClick: e => { e.preventDefault(); e.stopPropagation(); },
              onMouseDown: e => e.stopPropagation(),
              onTouchStart: e => e.stopPropagation()
            },
              /* 좋아요 -- left of 업체보기 */
              /*#__PURE__*/React.createElement(LikeButton, {
                calendarId: calendar?.id,
                size: 15,
                className: 'place-card-like-btn',
                style: { width: '28px', height: '28px', padding: 0 },
                item: { kind: 'place', ref: String(place.id || place.name || ''), title: place.alias || place.name || '장소', subtitle: place.address || place.roadAddress || '', url: getPlaceExternalMapUrl(place) || '', target: { placeId: place.id || '' } }
              }),
              /*#__PURE__*/React.createElement("button", {
                type: "button",
                className: "place-card-action-btn",
                onClick: event => {
                  event.preventDefault();
                  event.stopPropagation();
                  const url = getPlaceExternalMapUrl(place);
                  if (url) window.open(url, '_blank', 'noopener,noreferrer');
                },
                title: "업체보기",
                style: {
                  width: '28px', height: '28px',
                  background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-light)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0,
                  position: 'relative', zIndex: 11
                }
              }, /*#__PURE__*/React.createElement(BuildingIcon, { size: 14, style: { pointerEvents: 'none' } })),
              /*#__PURE__*/React.createElement("button", {
                type: "button",
                className: "place-card-action-btn",
                onClick: event => {
                  event.preventDefault();
                  event.stopPropagation();
                  handleEditPlace(place);
                },
                title: "장소 수정",
                style: {
                  width: '28px', height: '28px',
                  background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-light)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0,
                  position: 'relative', zIndex: 11
                }
              }, /*#__PURE__*/React.createElement(PencilIcon, { size: 14, style: { pointerEvents: 'none' } }))
            ),
            
            /* Category Label Capsule and Visit Info */
            /*#__PURE__*/React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', paddingRight: '96px' } },
              /*#__PURE__*/React.createElement("span", {
                style: {
                  display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '3px 8px 3px 3px', borderRadius: 'var(--radius-full)',
                  backgroundColor: `${category.color}18`, color: category.color, fontSize: 'var(--font-size-xs)', fontWeight: 800
                }
              },
                /*#__PURE__*/React.createElement("span", {
                  style: {
                    width: '16px', height: '16px', borderRadius: '50%', flexShrink: 0,
                    backgroundColor: place.visitStatus === 'planned' ? '#FFFFFF' : category.color,
                    border: place.visitStatus === 'planned' ? `1px solid ${category.color}` : 'none',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    boxSizing: 'border-box'
                  }
                }, /*#__PURE__*/React.createElement(PlaceCategoryMarkerIcon, {
                  category,
                  size: 10,
                  strokeColor: place.visitStatus === 'planned' ? category.color : '#fff'
                })),
                category.name
              ),
              /*#__PURE__*/React.createElement("span", {
                style: {
                  fontSize: 'var(--font-size-2xs)', fontWeight: 700, padding: '2px 7px', borderRadius: 'var(--radius-full)',
                  backgroundColor: (derivePlaceVisitStatus ? derivePlaceVisitStatus(place) : place.visitStatus) === 'planned' ? 'rgba(59, 130, 246, 0.12)' : 'rgba(16, 185, 129, 0.12)',
                  color: (derivePlaceVisitStatus ? derivePlaceVisitStatus(place) : place.visitStatus) === 'planned' ? 'var(--tone-blue-ink, #2563EB)' : 'var(--status-green)'
                }
              }, (derivePlaceVisitStatus ? derivePlaceVisitStatus(place) : place.visitStatus) === 'planned' ? '방문예정' : '방문'),
              displayVisitEntries.length > 0 && /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-xs)', color: 'var(--text-muted)', fontWeight: 700 } }, `총 ${countPlaceVisits ? countPlaceVisits(place, displayVisitEntries, category) : displayVisitEntries.length}회 ${(derivePlaceVisitStatus ? derivePlaceVisitStatus(place) : place.visitStatus) === 'planned' ? '방문예정' : '방문'}`)
            ),
            
            /* Name & Address -- alias is the list display name when set; official name shown underneath */
            /*#__PURE__*/React.createElement("div", { style: { display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0, marginTop: '2px' } },
              /*#__PURE__*/React.createElement("span", { style: { fontWeight: 800, fontSize: 'var(--font-size-base)', color: 'var(--text-main)', marginBottom: '4px' } }, highlightKeyword(place.alias || place.name || '이름 없음', listSearchQuery)),
              place.alias && place.name && /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)' } }, highlightKeyword(place.name, listSearchQuery)),
              place.address && /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)' } }, highlightKeyword(getDisplayPlaceAddress(place), listSearchQuery))
            ),
            
            /* Visits history log (one row per date, newest first) or plain dateless memo --
               each row mirrors MemoCard's comment rows (ui-calendar-core.js): a gray capsule with
               edit/delete, minus the participant dot since a place-memo entry isn't attributed to
               one person. */
                displayVisitEntries.length > 0
              ? (() => {
                  const isMemoExpanded = expandedPlaceMemoIds.has(place.id);
                  const { ordered: orderedVisitEntries, matches: matchedVisitEntries } = orderVisitEntriesForSearch(displayVisitEntries, listSearchQuery);
                  const visibleVisitEntries = isMemoExpanded
                    ? orderedVisitEntries
                    : (matchedVisitEntries.length ? matchedVisitEntries : orderedVisitEntries.slice(0, 1));
                  const hiddenCount = orderedVisitEntries.length - visibleVisitEntries.length;
                  const highlightVisitText = (text) => highlightKeyword(text, listSearchQuery);
                  return /*#__PURE__*/React.createElement("div", {
                  className: "place-memo-stack",
                  style: { display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '2px' },
                  onClick: e => e.stopPropagation()
                }, visibleVisitEntries.map((entry, idx) => {
                  const entryKey = `${place.id}::${entry.date}`;
                  const isEditingEntry = editingMemoEntryKey === entryKey;
                  if (isEditingEntry) {
                    return /*#__PURE__*/React.createElement("div", {
                      key: idx,
                      style: { display: 'flex', flexDirection: 'column', gap: '6px', backgroundColor: 'var(--bg-primary)', borderRadius: 'var(--radius-md)', padding: '8px 10px' }
                    },
                      /*#__PURE__*/React.createElement("span", { style: { fontSize: 'var(--font-size-sm)', fontWeight: 700, color: 'var(--text-muted)' } }, highlightVisitText(formatPlaceBadgeDate(entry.date) || entry.date)),
                      /*#__PURE__*/React.createElement("input", {
                        type: "text",
                        value: editingMemoEntryText,
                        autoFocus: true,
                        onChange: e => setEditingMemoEntryText(e.target.value),
                        onKeyDown: e => {
                          e.stopPropagation();
                          if (e.key === 'Enter') {
                            if (e.nativeEvent && e.nativeEvent.isComposing) return;
                            e.preventDefault();
                            handleSavePlaceMemoEntry(place, entry);
                          } else if (e.key === 'Escape') {
                            handleCancelEditPlaceMemoEntry();
                          }
                        },
                        style: { width: '100%', height: '32px', fontSize: 'var(--font-size-md)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '0 8px', backgroundColor: 'var(--bg-card)', color: 'var(--text-main)', outline: 'none', boxSizing: 'border-box' }
                      }),
                      /* Delete lives inside edit mode (left), away from 취소/수정 (right), so a
                         stray tap on the row's only icon can never delete a memo. */
                      /*#__PURE__*/React.createElement("div", { className: "item-edit-actions-row", style: { display: 'flex', gap: '6px', alignItems: 'center' } },
                        /*#__PURE__*/React.createElement("button", {
                          type: "button",
                          className: "item-edit-delete-btn",
                          onClick: e => { e.stopPropagation(); handleCancelEditPlaceMemoEntry(); handleDeletePlaceMemoEntry(place, entry); },
                          style: { height: '28px', padding: '0 10px', marginRight: 'auto', borderRadius: 'var(--radius-sm)', border: 'none', background: 'none', color: 'var(--status-red, #DC2626)', fontSize: 'var(--font-size-sm)', fontWeight: 700, cursor: 'pointer' }
                        }, "삭제"),
                        /*#__PURE__*/React.createElement("button", {
                          type: "button",
                          onClick: e => { e.stopPropagation(); handleCancelEditPlaceMemoEntry(); },
                          style: { height: '28px', padding: '0 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', background: 'none', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)', fontWeight: 700, cursor: 'pointer' }
                        }, "취소"),
                        /*#__PURE__*/React.createElement("button", {
                          type: "button",
                          onClick: e => { e.stopPropagation(); handleSavePlaceMemoEntry(place, entry); },
                          disabled: !editingMemoEntryText.trim(),
                          style: { height: '28px', padding: '0 10px', borderRadius: 'var(--radius-sm)', border: 'none', backgroundColor: 'var(--accent-primary)', color: 'var(--on-brand, #FFFFFF)', fontSize: 'var(--font-size-sm)', fontWeight: 700, cursor: 'pointer', opacity: editingMemoEntryText.trim() ? 1 : 0.5 }
                        }, "수정")
                      )
                    );
                  }
                  if (isMobile) {
                    return /*#__PURE__*/React.createElement("div", {
                      key: idx,
                      onClick: () => {
                        if (typeof onSelectDate === 'function' && entry.date) {
                          onSelectDate(entry.date);
                        }
                      },
                      title: `${formatPlaceBadgeDate(entry.date) || entry.date} 일정 열기`,
                      className: "place-visit-entry-row-mobile",
                      style: { display: 'flex', flexDirection: 'column', gap: '4px', backgroundColor: 'var(--bg-primary)', borderRadius: 'var(--radius-md)', padding: '8px 10px', cursor: 'pointer' }
                    },
                      /* Line 1: Date on left, Edit/Delete icons on right */
                      /*#__PURE__*/React.createElement("div", {
                        style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }
                      },
                        /*#__PURE__*/React.createElement("span", { className: "place-visit-entry-date", style: { fontWeight: 700, fontSize: 'var(--font-size-sm)', color: 'var(--text-main)' } }, highlightVisitText(formatPlaceBadgeDate(entry.date) || entry.date)),
                        /*#__PURE__*/React.createElement("div", {
                          style: { display: 'flex', alignItems: 'center', gap: '8px' }
                        },
                          /*#__PURE__*/React.createElement("button", {
                            type: "button", onClick: (e) => { e.stopPropagation(); handleStartEditPlaceMemoEntry(place, entry); }, title: "메모 편집", "aria-label": "메모 편집",
                            style: { background: 'none', border: 'none', cursor: 'pointer', padding: '2px', display: 'flex', alignItems: 'center', color: 'var(--text-muted)' }
                          }, /*#__PURE__*/React.createElement(PencilIcon, { size: 14 }))
                        )
                      ),
                      /* Line 2: Memo note full width below */
                      entry.note && /*#__PURE__*/React.createElement("div", {
                        style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-main)', wordBreak: 'break-word', lineHeight: 1.45, width: '100%' }
                      }, entry.note ? highlightVisitText(entry.note) : null)
                    );
                  }

                  return /*#__PURE__*/React.createElement("div", {
                    key: idx,
                    onClick: () => {
                      if (typeof onSelectDate === 'function' && entry.date) {
                        onSelectDate(entry.date);
                      }
                    },
                    title: `${formatPlaceBadgeDate(entry.date) || entry.date} 일정 열기`,
                    className: "place-visit-entry-row-desktop",
                    style: { display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: 'var(--bg-primary)', borderRadius: 'var(--radius-md)', padding: '6px 10px', cursor: 'pointer' }
                  },
                    /*#__PURE__*/React.createElement("span", { className: "place-visit-entry-date", style: { flexShrink: 0, fontWeight: 700, fontSize: 'var(--font-size-sm)' } }, highlightVisitText(formatPlaceBadgeDate(entry.date) || entry.date)),
                    /*#__PURE__*/React.createElement("span", { style: { flex: 1, minWidth: 0, fontSize: 'var(--font-size-sm)', color: 'var(--text-main)', wordBreak: 'break-word' } }, entry.note ? highlightVisitText(entry.note) : null),
                    /*#__PURE__*/React.createElement("button", {
                      type: "button", onClick: (e) => { e.stopPropagation(); handleStartEditPlaceMemoEntry(place, entry); }, title: "메모 편집", "aria-label": "메모 편집",
                      style: { background: 'none', border: 'none', cursor: 'pointer', padding: '2px', display: 'flex', alignItems: 'center', color: 'var(--text-muted)', flexShrink: 0 }
                    }, /*#__PURE__*/React.createElement(PencilIcon, { size: 12 }))
                  );
                }),
                hiddenCount > 0 && /*#__PURE__*/React.createElement("button", {
                  type: "button",
                  onClick: e => { e.stopPropagation(); togglePlaceMemoExpanded(place.id); },
                  style: {
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px',
                    background: 'none', border: 'none', cursor: 'pointer', padding: '4px 0',
                    fontSize: 'var(--font-size-sm)', fontWeight: 700, color: 'var(--text-muted)'
                  }
                }, `${hiddenCount}개 장소 더보기`, /*#__PURE__*/React.createElement("svg", {
                  xmlns: "http://www.w3.org/2000/svg", width: "14", height: "14", viewBox: "0 0 24 24",
                  fill: "none", stroke: "currentColor", strokeWidth: "2.5", strokeLinecap: "round", strokeLinejoin: "round"
                }, /*#__PURE__*/React.createElement("path", { d: "M6 9l6 6l6 -6" }))),
                isMemoExpanded && orderedVisitEntries.length > 1 && /*#__PURE__*/React.createElement("button", {
                  type: "button",
                  onClick: e => { e.stopPropagation(); togglePlaceMemoExpanded(place.id); },
                  style: {
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px',
                    background: 'none', border: 'none', cursor: 'pointer', padding: '4px 0',
                    fontSize: 'var(--font-size-sm)', fontWeight: 700, color: 'var(--text-muted)'
                  }
                }, "접기", /*#__PURE__*/React.createElement("svg", {
                  xmlns: "http://www.w3.org/2000/svg", width: "14", height: "14", viewBox: "0 0 24 24",
                  fill: "none", stroke: "currentColor", strokeWidth: "2.5", strokeLinecap: "round", strokeLinejoin: "round",
                  style: { transform: 'rotate(180deg)' }
                }, /*#__PURE__*/React.createElement("path", { d: "M6 9l6 6l6 -6" })))
                );
                })()
              : memoWithoutDate && /*#__PURE__*/React.createElement("div", { className: "place-memo-stack", style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-main)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px' } }, listSearchQuery.trim() ? highlightKeyword(memoWithoutDate, listSearchQuery) : renderTextWithUrlBadge(memoWithoutDate))
          );
        })
    ),

    isPlacesMenuOpen && typeof document !== 'undefined' && window.ReactDOM && window.ReactDOM.createPortal
      ? window.ReactDOM.createPortal(/*#__PURE__*/React.createElement("div", {
      className: "admin-side-menu-overlay lds-bd",
      onClick: () => setIsPlacesMenuOpen(false)
    }, /*#__PURE__*/React.createElement("div", {
      className: "admin-side-menu",
      onClick: e => e.stopPropagation(),
      role: "dialog",
      "aria-label": "장소 메뉴"
    },
      /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-header" },
        /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-brand" },
          /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-copy" },
            /*#__PURE__*/React.createElement("button", {
              type: "button",
              className: "admin-side-menu-title",
              title: "메인 화면으로 이동",
              "aria-label": "메인 화면으로 이동",
              onClick: () => { setIsPlacesMenuOpen(false); if (typeof onChangeView === 'function') onChangeView('calendar'); else if (typeof onBack === 'function') onBack(); },
              style: {
                background: 'none', border: 'none', padding: 0, margin: 0,
                color: 'var(--text-main)', fontSize: '1.05rem', fontWeight: 800, cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: '6px'
              }
            }, BackArrowIcon && /*#__PURE__*/React.createElement(BackArrowIcon, { size: 18 }), "장소")
          )
        ),
        /*#__PURE__*/React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 } },
          WeatherBadge ? /*#__PURE__*/React.createElement(WeatherBadge, { weatherLocation: calendar && calendar.weatherLocation }) : null,
          /*#__PURE__*/React.createElement("button", {
            type: "button", className: "admin-side-menu-close-btn",
            title: "메뉴 닫기", "aria-label": "메뉴 닫기",
            onClick: () => setIsPlacesMenuOpen(false)
          }, /*#__PURE__*/React.createElement(SmallXIcon, { size: 20 }))
        )
      ),
      /*#__PURE__*/React.createElement("div", { className: "admin-side-menu-list" },
        /*#__PURE__*/React.createElement("button", {
          type: "button", className: "admin-side-menu-item",
          onClick: () => {
            setIsPlacesMenuOpen(false);
            if (typeof renderV2 === 'function' && window.__gatherOpenPageSearch) window.__gatherOpenPageSearch();
            else setIsSearchOpen(true);
          }
        },
          /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-icon" }, /*#__PURE__*/React.createElement(SearchIcon, null)),
          /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-copy" },
            /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-title" }, "장소 검색"),
            /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-desc" }, "등록된 장소명·주소 검색")
          )
        ),
        /*#__PURE__*/React.createElement("button", {
          type: "button", className: "admin-side-menu-item",
          onClick: () => { setIsPlacesMenuOpen(false); handleOpenRegister(); }
        },
          /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-icon" }, /*#__PURE__*/React.createElement("svg", {
            xmlns: "http://www.w3.org/2000/svg", width: "20", height: "20", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round"
          }, /*#__PURE__*/React.createElement("path", { d: "M5 12h14" }), /*#__PURE__*/React.createElement("path", { d: "M12 5v14" }))),
          /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-copy" },
            /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-title" }, "장소 등록"),
            /*#__PURE__*/React.createElement("span", { className: "admin-side-menu-item-desc" }, "새 장소 추가하기")
          )
        ),
      ),
      typeof SharedAppNavBlock === 'function' && /*#__PURE__*/React.createElement(SharedAppNavBlock, {
        onClose: () => setIsPlacesMenuOpen(false),
        onChangeView: onChangeView,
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
      typeof SharedSideMenuFooter === 'function' && /*#__PURE__*/React.createElement(SharedSideMenuFooter, {
        onClose: () => setIsPlacesMenuOpen(false),
        onOpenShare: onSharePlaces,
        onOpenSettings: onOpenAppSettings,
        shareLabel: '공유'
      })
    )), document.body)
      : null,
    (() => {
      const PlaceRegisterModalComp = PlaceRegisterModal || (typeof window !== 'undefined' && window.GATHER_UI_COMPONENTS && window.GATHER_UI_COMPONENTS.PlaceRegisterModal) || (typeof window !== 'undefined' && window.GATHER_UI_DEPS && window.GATHER_UI_DEPS.PlaceRegisterModal);
      return isRegisterOpen && PlaceRegisterModalComp ? /*#__PURE__*/React.createElement(PlaceRegisterModalComp, {
        calendar,
        editingPlace,
        onClose: handleCloseModal,
        onSave: onSavePlace,
        onDelete: onDeletePlace,
        showToast,
        onRequestConfirm
      }) : null;
    })(),
    gatherPlacesPastePreview && /*#__PURE__*/React.createElement("div", {
      className: "modal-overlay lds-bd",
      style: { zIndex: 30000 },
      onClick: () => { if (!isSavingGatherPlacesPaste) setGatherPlacesPastePreview(null); }
    }, /*#__PURE__*/React.createElement((window.GATHER_UI_COMPONENTS && window.GATHER_UI_COMPONENTS.ResizableModalContainer) || "div", {
      className: "modal-container confirm-dialog-modal",
      onClick: e => e.stopPropagation(),
      style: { maxWidth: '400px', borderRadius: 'var(--radius-md)' }
    },
      /*#__PURE__*/React.createElement("h3", {
        style: { fontSize: '1.05rem', fontWeight: 800, marginBottom: '12px', color: 'var(--text-main)', textAlign: 'center' }
      }, `장소 ${gatherPlacesPastePreview.length}개를 붙여넣을까요?`),
      /*#__PURE__*/React.createElement("div", {
        style: { maxHeight: '40vh', overflowY: 'auto', marginBottom: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }
      }, gatherPlacesPastePreview.map((place, idx) => /*#__PURE__*/React.createElement("div", {
        key: `${place.name}-${idx}`,
        style: { padding: '8px 10px', borderRadius: 'var(--radius-md)', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }
      },
        /*#__PURE__*/React.createElement("strong", { style: { display: 'block', color: 'var(--text-main)' } }, place.alias || place.name),
        place.alias && place.name ? /*#__PURE__*/React.createElement("small", { style: { color: 'var(--text-muted)' } }, place.name) : null,
        place.address ? /*#__PURE__*/React.createElement("small", { style: { display: 'block', color: 'var(--text-muted)' } }, place.address) : null
      ))),
      /*#__PURE__*/React.createElement("div", {
        style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)', textAlign: 'center', marginBottom: '16px' }
      }, "복사 시점의 장소 정보가 이 캘린더에 새로 등록됩니다. 같은 외부 장소는 기존 기록에 합쳐질 수 있습니다."),
      /*#__PURE__*/React.createElement("div", { style: { display: 'flex', gap: '10px', justifyContent: 'center' } },
        /*#__PURE__*/React.createElement("button", {
          type: "button",
          className: "btn btn-secondary",
          disabled: isSavingGatherPlacesPaste,
          onClick: () => setGatherPlacesPastePreview(null),
          style: { flex: 1, height: '44px', minWidth: '44px', padding: '0 16px', fontSize: 'var(--font-size-base)' }
        }, "취소"),
        /*#__PURE__*/React.createElement("button", {
          type: "button",
          className: "btn btn-action-dark",
          disabled: isSavingGatherPlacesPaste,
          onClick: handleConfirmGatherPlacesPaste,
          style: { flex: 1, height: '44px', minWidth: '44px', padding: '0 16px', fontSize: 'var(--font-size-base)' }
        }, isSavingGatherPlacesPaste ? "붙여넣는 중..." : "붙여넣기")
      )
    )),
    bulkShareResultUrl && /*#__PURE__*/React.createElement("div", {
      className: "modal-overlay lds-bd",
      style: { zIndex: 30000 },
      onClick: () => setBulkShareResultUrl('')
    }, /*#__PURE__*/React.createElement((window.GATHER_UI_COMPONENTS && window.GATHER_UI_COMPONENTS.ResizableModalContainer) || "div", {
      className: "modal-container confirm-dialog-modal",
      onClick: e => e.stopPropagation(),
      style: { maxWidth: '400px', borderRadius: 'var(--radius-md)' }
    },
      /*#__PURE__*/React.createElement("h3", {
        style: { fontSize: '1.05rem', fontWeight: 800, marginBottom: '12px', color: 'var(--text-main)', textAlign: 'center' }
      }, "공유 URL"),
      /*#__PURE__*/React.createElement("input", {
        type: "text", className: "form-input", readOnly: true, value: bulkShareResultUrl,
        style: { width: '100%', marginBottom: '12px' }
      }),
      /*#__PURE__*/React.createElement("div", {
        style: { fontSize: 'var(--font-size-sm)', color: 'var(--text-muted)', textAlign: 'center', marginBottom: '16px' }
      }, "이 URL을 다른 캘린더 장소의 '붙여넣기' 버튼이나 Ctrl+V로 붙여넣으면 선택한 장소가 그대로 등록됩니다."),
      /*#__PURE__*/React.createElement("div", { style: { display: 'flex', gap: '10px', justifyContent: 'center' } },
        /*#__PURE__*/React.createElement("button", {
          type: "button",
          className: "btn btn-secondary",
          onClick: () => setBulkShareResultUrl(''),
          style: { flex: 1, height: '44px', minWidth: '44px', padding: '0 16px', fontSize: 'var(--font-size-base)' }
        }, "닫기"),
        /*#__PURE__*/React.createElement("button", {
          type: "button",
          className: "btn btn-action-dark",
          onClick: async () => {
            const ok = await copyTextToClipboard(bulkShareResultUrl);
            if (showToast) showToast(ok ? 'URL이 복사되었습니다.' : '복사에 실패했습니다. URL을 직접 선택해 복사해 주세요.', ok ? 'success' : 'error');
          },
          style: { flex: 1, height: '44px', minWidth: '44px', padding: '0 16px', fontSize: 'var(--font-size-base)' }
        }, "다시 복사")
      )
    ))
  );

  if (typeof renderV2 === 'function') {
    return renderV2({
      legacyView: __placesLegacyTree,
      calendar,
      searchQuery: listSearchQuery,
      onBack,
      onShare: onSharePlaces,
      onMenu: () => setIsPlacesMenuOpen(true),
      onSearch: (value) => {
        setListSearchQuery(value);
        if (String(value || '').trim()) setCategoryFilter('all');
      },
      onCompose: () => { setEditingPlace(null); setIsRegisterOpen(true); },
      onToggleMap: () => setMapExpanded(v => !v),
      // The header 지도보기 icon mirrors this state (the map's own resize handle toggles it too).
      mapExpanded,
      slots: {},
    });
  }
  return __placesLegacyTree;
}

  if (typeof window !== 'undefined') {
  window.GATHER_UI_COMPONENTS = Object.assign({}, window.GATHER_UI_COMPONENTS || {}, {
    PlaceMapView: PlaceMapView,
    PlacesView: PlacesView,
  });
}
