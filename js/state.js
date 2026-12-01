// =========================================================================
// 3. APPLICATION STATE
// =========================================================================
const storedUrl = localStorage.getItem('leonida_tile_url');
const migratedUrl = (storedUrl && storedUrl.includes('{z}/{x}/{y}')) ? DEFAULT_TILE_URL : (storedUrl || DEFAULT_TILE_URL);

const savedBlurMode = localStorage.getItem('leonida_fog_blur_mode');
const initialBlurMode = ['soft', 'intense', 'none'].includes(savedBlurMode) ? savedBlurMode : 'soft';

const USER_COLORS = ['#06b6d4', '#10b981', '#f59e0b', '#ec4899', '#a855f7', '#38bdf8', '#fb7185'];
const storedNick = (localStorage.getItem('leonida_coop_nickname') || '').trim();
const fallbackNick = 'Explorador-' + Math.floor(100 + Math.random() * 900);
const storedColor = localStorage.getItem('leonida_coop_color') || USER_COLORS[Math.floor(Math.random() * USER_COLORS.length)];
localStorage.setItem('leonida_coop_color', storedColor);

const state = {
  tileUrl: migratedUrl,
  tileTms: localStorage.getItem('leonida_tile_tms') === 'true',
  markers: migrateMarkers(safeLoadArray(PINS_STORAGE_KEY)),
  fogStrokes: safeLoadArray(FOG_STROKES_KEY),
  tool: 'pan', // 'pan' | 'pin' | 'eraseFog' | 'paintFog' | 'ping'
  brushSize: 65,
  fogBlurMode: initialBlurMode, // 'soft' | 'intense' | 'none'
  enhanceInteriors: localStorage.getItem('leonida_enhance_interiors') === 'true',
  showDetectedInteriors: localStorage.getItem('leonida_show_detected_interiors') === 'true',

  selectedFilter: 'all',
  searchQuery: '',
  editingMarkerId: null,
  pendingLatLng: null,
  selectedModalCategory: 'interior_pending',

  // Marker Groups / Branches UI State
  collapsedGroups: new Set(),
  hiddenGroups: new Set(),
  linkedGroups: new Set(),
  activeGroupForNewPin: '',

  // Online Co-op Room State
  clientId: 'u_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
  nickname: storedNick || fallbackNick,
  userColor: storedColor,
  roomId: null,
  roomConnected: false,
  isViewOnly: false,
  onlineUsers: [],
  pendingFogBatch: [],

  isPaintingFog: false,
  lastPaintLatLng: null,
  isRightClickPanning: false,
  lastRightPanClient: null,

  // Mobile / Tablet Touch & Second Screen State
  toolbarCollapsed: false,
  sidebarOpen: window.innerWidth >= 768,
  activeTouchPoints: new Map(),
  isTwoFingerGesture: false,
  twoFingerPrevMid: null,
  twoFingerPrevDist: null,
  touchPaintPending: null,
  touchPaintTimer: null
};

function checkReadOnlyGuard() {
  if (state.roomId && state.isViewOnly) {
    showToast('🔒 Modo Solo Lectura: no puedes editar este mapa', 'info');
    return true;
  }
  return false;
}

function saveFogStrokes() {
  if (state.roomId) return;
  const strokes = Array.isArray(state.fogStrokes) ? state.fogStrokes : [];
  try {
    localStorage.setItem(FOG_STROKES_KEY, JSON.stringify(strokes));
  } catch {
    if (strokes.length > 600) {
      state.fogStrokes = strokes.slice(-600);
      if (fogController) fogController.setStrokes(state.fogStrokes);
      localStorage.setItem(FOG_STROKES_KEY, JSON.stringify(state.fogStrokes));
    }
  }
}

// =========================================================================
// 4. INITIALIZE SINGLE STANDARD LEAFLET TILE LAYER (NO crossOrigin)
// =========================================================================
const map = L.map('map', {
  center: INITIAL_CENTER,
  zoom: INITIAL_ZOOM,
  minZoom: 8,
  maxZoom: 18,
  maxBounds: LEONIDA_MAX_BOUNDS,
  maxBoundsViscosity: 0.85,
  zoomControl: false,
  preferCanvas: true
});

L.control.zoom({ position: 'bottomright' }).addTo(map);

function createTileLayer(url, useTms = false) {
  return L.tileLayer(url, {
    minZoom: 8,
    maxZoom: 18,
    maxNativeZoom: 16,
    bounds: LEONIDA_TILE_BOUNDS,
    tms: useTms,
    noWrap: true,
    errorTileUrl: EMPTY_TILE_DATA_URL,
    attribution: 'Leonida Recon HD · Modo Sin Spoilers'
  });
}

let tileLayer = createTileLayer(state.tileUrl, state.tileTms).addTo(map);

function setTileSource(url, useTms) {
  if (tileLayer) map.removeLayer(tileLayer);
  tileLayer = createTileLayer(url, useTms).addTo(map);
}

function updateMapBackgroundTheme() {
  const isNight = state.tileUrl.includes('night');
  document.getElementById('map').classList.toggle('night-theme', isNight);
  document.getElementById('mapThemeIcon').textContent = isNight ? '🌙' : '☀️';
  document.getElementById('mapThemeText').textContent = isNight ? 'Noche' : 'Día';
}
updateMapBackgroundTheme();

document.getElementById('toggleMapThemeBtn').addEventListener('click', () => {
  const isCurrentlyNight = state.tileUrl.includes('night');
  state.tileUrl = isCurrentlyNight ? DAY_TILE_URL : NIGHT_TILE_URL;
  state.tileTms = false;
  localStorage.setItem('leonida_tile_url', state.tileUrl);
  localStorage.setItem('leonida_tile_tms', 'false');
  setTileSource(state.tileUrl, false);
  updateMapBackgroundTheme();
  showToast(isCurrentlyNight ? 'Mapa cambiado a Día (day-v2)' : 'Mapa cambiado a Noche (night-v3)', 'info');
});

// Interior Contrast Toggle
const mapWorkspace = document.getElementById('mapWorkspace');
const toggleInteriorContrastBtn = document.getElementById('toggleInteriorContrastBtn');

function updateInteriorContrastUI() {
  mapWorkspace.classList.toggle('enhance-interiors', state.enhanceInteriors);
  toggleInteriorContrastBtn.classList.toggle('bg-blue-600', state.enhanceInteriors);
  toggleInteriorContrastBtn.classList.toggle('text-white', state.enhanceInteriors);
  toggleInteriorContrastBtn.classList.toggle('shadow-lg', state.enhanceInteriors);
  toggleInteriorContrastBtn.classList.toggle('shadow-blue-500/30', state.enhanceInteriors);
  toggleInteriorContrastBtn.classList.toggle('bg-blue-600/20', !state.enhanceInteriors);
  toggleInteriorContrastBtn.classList.toggle('text-blue-200', !state.enhanceInteriors);
}
updateInteriorContrastUI();

toggleInteriorContrastBtn.addEventListener('click', () => {
  state.enhanceInteriors = !state.enhanceInteriors;
  localStorage.setItem('leonida_enhance_interiors', String(state.enhanceInteriors));
  updateInteriorContrastUI();
  showToast(
    state.enhanceInteriors
      ? 'Contraste activado: casas azul oscuro resaltadas'
      : 'Contraste de mapa normal',
    'info'
  );
});

