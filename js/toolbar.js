// =========================================================================
// 10. TOOLBAR, MOBILE DRAWER, BACKUPS & KEYBOARD HOTKEYS
// =========================================================================
document.querySelectorAll('.tool-btn').forEach((btn) => {
  btn.addEventListener('click', () => setActiveTool(btn.dataset.tool));
});

const brushSizeSlider = document.getElementById('brushSizeSlider');
const brushSizeLabel = document.getElementById('brushSizeLabel');
brushSizeSlider.addEventListener('input', (e) => {
  state.brushSize = Number(e.target.value);
  brushSizeLabel.textContent = `${state.brushSize}px`;
});

const sidebar = document.getElementById('sidebar');
const sidebarBackdrop = document.getElementById('sidebarBackdrop');
const openSidebarBtn = document.getElementById('openSidebarBtn');
const topToolbar = document.getElementById('topToolbar');
const collapseToolbarBtn = document.getElementById('collapseToolbarBtn');
const expandToolbarBtn = document.getElementById('expandToolbarBtn');

function setToolbarCollapsed(collapsed) {
  state.toolbarCollapsed = Boolean(collapsed);
  topToolbar.classList.toggle('hidden', state.toolbarCollapsed);
  expandToolbarBtn.classList.toggle('hidden', !state.toolbarCollapsed);
}

collapseToolbarBtn.addEventListener('click', () => setToolbarCollapsed(true));
expandToolbarBtn.addEventListener('click', () => setToolbarCollapsed(false));

function setSidebarOpen(open, animateMapResize = true) {
  state.sidebarOpen = Boolean(open);
  const isMobile = window.innerWidth < 768;

  if (state.sidebarOpen) {
    sidebar.classList.remove('translate-x-full', 'md:-mr-80', 'lg:-mr-96', 'pointer-events-none');
    openSidebarBtn.classList.add('hidden');
    sidebarBackdrop.classList.toggle('hidden', !isMobile);
  } else {
    sidebar.classList.add('translate-x-full', 'md:-mr-80', 'lg:-mr-96', 'pointer-events-none');
    openSidebarBtn.classList.remove('hidden');
    sidebarBackdrop.classList.add('hidden');
  }

  if (animateMapResize) {
    setTimeout(() => {
      map.invalidateSize();
      fogController.scheduleRedraw();
    }, 310);
  }
}

document.getElementById('closeSidebarBtn').addEventListener('click', () => setSidebarOpen(false));
openSidebarBtn.addEventListener('click', () => setSidebarOpen(true));
sidebarBackdrop.addEventListener('click', () => setSidebarOpen(false));

window.addEventListener('resize', () => {
  const isMobile = window.innerWidth < 768;
  sidebarBackdrop.classList.toggle('hidden', !(state.sidebarOpen && isMobile));
});

document.getElementById('sidebarNewPinBtn').addEventListener('click', () => {
  if (checkReadOnlyGuard()) return;
  setActiveGroupForNewPin('');
  setActiveTool('pin');
  if (window.innerWidth < 768) setSidebarOpen(false);
  showToast('Haz clic sobre cualquier edificio o zona para guardar un pin');
});

const searchInput = document.getElementById('searchInput');
const clearSearchBtn = document.getElementById('clearSearchBtn');
searchInput.addEventListener('input', (e) => {
  state.searchQuery = e.target.value;
  clearSearchBtn.classList.toggle('hidden', !state.searchQuery);
  renderMarkersOnMap();
  renderSidebarMarkers();
});
clearSearchBtn.addEventListener('click', () => {
  state.searchQuery = '';
  searchInput.value = '';
  clearSearchBtn.classList.add('hidden');
  renderMarkersOnMap();
  renderSidebarMarkers();
});

document.getElementById('centerLeonidaBtn').addEventListener('click', () => {
  map.flyTo(INITIAL_CENTER, INITIAL_ZOOM, { duration: 0.8 });
  showToast('Centrado en Leonida');
});

// Export / Import JSON Backup
document.getElementById('exportBackupBtn').addEventListener('click', () => {
  const backup = {
    version: 7,
    exportedAt: new Date().toISOString(),
    tileUrl: state.tileUrl,
    tileTms: state.tileTms,
    markers: state.markers,
    fogStrokes: state.fogStrokes
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `leonida-recon-hd-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Backup descargado (.json)', 'success');
});

document.getElementById('importBackupInput').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (checkReadOnlyGuard()) {
    e.target.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const data = JSON.parse(ev.target.result);
      if (typeof data.tileUrl === 'string' && data.tileUrl.includes('{z}')) {
        state.tileUrl = data.tileUrl;
        state.tileTms = Boolean(data.tileTms);
        localStorage.setItem('leonida_tile_url', state.tileUrl);
        localStorage.setItem('leonida_tile_tms', String(state.tileTms));
        setTileSource(state.tileUrl, state.tileTms);
        updateMapBackgroundTheme();
      }
      if (Array.isArray(data.markers)) {
        state.markers = migrateMarkers(data.markers);
        saveMarkers();
        if (state.roomId) roomSync.replaceAllMarkers(state.markers);
      }
      if (Array.isArray(data.fogStrokes)) {
        state.fogStrokes = data.fogStrokes;
        fogController.setStrokes(state.fogStrokes);
        if (state.roomId) {
          roomSync.replaceAllFogStrokes(state.fogStrokes);
        } else {
          saveFogStrokes();
        }
      }
      showToast('Marcadores, ramas, difuminado y ajustes restaurados', 'success');
    } catch {
      showToast('Archivo JSON inválido', 'error');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
});

// Keyboard Hotkeys
window.addEventListener('keydown', (e) => {
  if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
    if (e.key === 'Escape') {
      markerModal.classList.add('hidden');
      tileSettingsModal.classList.add('hidden');
      roomModal.classList.add('hidden');
    }
    return;
  }

  if (e.key === 'Escape') {
    markerModal.classList.add('hidden');
    tileSettingsModal.classList.add('hidden');
    roomModal.classList.add('hidden');
  } else if (e.key === '1') {
    setActiveTool('pan');
  } else if (e.key === '2') {
    setActiveTool('pin');
  } else if (e.key === '3') {
    setActiveTool('eraseFog');
  } else if (e.key === '4') {
    setActiveTool('paintFog');
  } else if (e.key === '5') {
    setActiveTool('ping');
  } else if (e.key === '[') {
    state.brushSize = Math.max(16, state.brushSize - 12);
    brushSizeSlider.value = state.brushSize;
    brushSizeLabel.textContent = `${state.brushSize}px`;
  } else if (e.key === ']') {
    state.brushSize = Math.min(220, state.brushSize + 12);
    brushSizeSlider.value = state.brushSize;
    brushSizeLabel.textContent = `${state.brushSize}px`;
  }
});

