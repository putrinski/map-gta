// =========================================================================
// 1. CONSTANTS, FIREBASE CONFIG & CATEGORIES
// =========================================================================
const DAY_TILE_URL = 'https://tiles.mapgenie.io/games/grand-theft-auto-6/leonida/day-v2/{z}/{y}/{x}.jpg';
const NIGHT_TILE_URL = 'https://tiles.mapgenie.io/games/grand-theft-auto-6/leonida/night-v3/{z}/{y}/{x}.jpg';
const DEFAULT_TILE_URL = DAY_TILE_URL;

const PINS_STORAGE_KEY = 'leonida_custom_pins_v1';
const FOG_STROKES_KEY = 'leonida_fog_strokes_v1';

const LEONIDA_TILE_BOUNDS = L.latLngBounds([0, -1.40625], [1.4061, 0]);
const LEONIDA_MAX_BOUNDS = L.latLngBounds([-0.3, -1.7], [1.7, 0.3]);
const INITIAL_CENTER = [0.703, -0.703];
const INITIAL_ZOOM = 10;

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyB8dTlFQ3B77y_lqX2Om99As2JhcbEg_Hw",
  authDomain: "leonida-map-coop.firebaseapp.com",
  databaseURL: "https://leonida-map-coop-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "leonida-map-coop",
  storageBucket: "leonida-map-coop.firebasestorage.app",
  messagingSenderId: "234774651466",
  appId: "1:234774651466:web:99cdae1365c840b3297cb3"
};

const CATEGORIES = [
  {
    id: 'interior_pending',
    name: 'Interior Pendiente (Volver)',
    shortName: 'Pendientes',
    color: '#f59e0b',
    bg: 'rgba(245,158,11,0.22)',
    pulse: true,
    svg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.1" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1H4a1 1 0 01-1-1v-9.5z"/><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v4m0 3h.01"/></svg>'
  },
  {
    id: 'interior_done',
    name: 'Interior Completado',
    shortName: 'Completados',
    color: '#10b981',
    bg: 'rgba(16,185,129,0.22)',
    pulse: false,
    svg: '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.1" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1H4a1 1 0 01-1-1v-9.5z"/><path stroke-linecap="round" stroke-linejoin="round" d="M9 14l2 2 4-4"/></svg>'
  },
  {
    id: 'puzzle',
    name: 'Puzle / Código',
    shortName: 'Puzle',
    color: '#eab308',
    bg: 'rgba(234,179,8,0.20)',
    svg: '<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path stroke-linecap="round" d="M8 11V7a4 4 0 118 0v4"/></svg>'
  },
  {
    id: 'loot',
    name: 'Botín / Coleccionable',
    shortName: 'Botín',
    color: '#14b8a6',
    bg: 'rgba(20,184,166,0.22)',
    svg: '<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.56 5.82 22 7 14.14l-5-4.87 6.91-1.01L12 2z"/></svg>'
  },
  {
    id: 'mystery',
    name: 'Misterio / Easter Egg',
    shortName: 'Misterio',
    color: '#8b5cf6',
    bg: 'rgba(139,92,246,0.22)',
    svg: '<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3m.08 4h.01M12 22a10 10 0 100-20 10 10 0 000 20z"/></svg>'
  },
  {
    id: 'vehicle',
    name: 'Vehículo / Garaje',
    shortName: 'Vehículo',
    color: '#06b6d4',
    bg: 'rgba(6,182,212,0.22)',
    svg: '<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l1.5-4.5A2 2 0 018.4 7h7.2a2 2 0 011.9 1.5L19 13m-14 0h14v5a1 1 0 01-1 1h-1a1 1 0 01-1-1v-1H8v1a1 1 0 01-1 1H6a1 1 0 01-1-1v-5z"/></svg>'
  },
  {
    id: 'danger',
    name: 'Peligro / Banda',
    shortName: 'Peligro',
    color: '#ef4444',
    bg: 'rgba(239,68,68,0.22)',
    svg: '<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/></svg>'
  },
  {
    id: 'note',
    name: 'Punto de Interés',
    shortName: 'Nota',
    color: '#64748b',
    bg: 'rgba(100,116,139,0.22)',
    svg: '<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 21s-6-5.33-6-10a6 6 0 1112 0c0 4.67-6 10-6 10z"/><circle cx="12" cy="11" r="2"/></svg>'
  }
];

const EMPTY_TILE_DATA_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

