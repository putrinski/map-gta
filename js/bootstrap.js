// =========================================================================
// 11. BOOTSTRAP
// =========================================================================
window.addEventListener('DOMContentLoaded', () => {
  try {
    renderCategoryFilters();
    renderModalCategories();
    setActiveTool('pan');
    setSidebarOpen(window.innerWidth >= 768, false);
    updateFogModeUI();
    updateZoomHudAndLabels();
    roomSync.updateRoomUI();
    if (state.showDetectedInteriors && typeof interiorsController !== 'undefined') {
      interiorsController.setEnabled(true, true);
    }

    const urlRoomInfo = roomSync.parseRoomFromUrl();
    if (urlRoomInfo.roomId) {
      roomSync.joinRoom(urlRoomInfo.roomId, {
        seedLocalIfEmpty: false,
        viewOnly: urlRoomInfo.isViewOnly
      });
    } else {
      if (localStorage.getItem(FOG_STROKES_KEY) === null) {
        saveFogStrokes();
      }
      fogController.setStrokes(state.fogStrokes);

      if (state.markers.length === 0 && !localStorage.getItem('leonida_initialized_v2')) {
        state.markers = [
          {
            id: 'pin_starter_interior',
            lat: 0.3461,
            lng: -0.3900,
            title: 'Ejemplo: Edificio azul accesible',
            group: '',
            category: 'interior_pending',
            notes: 'Usa [3] Descubrir para ir quitando el difuminado conforme exploras.\nActiva "Resaltar Interiores" arriba para distinguir mejor las casas azul oscuro.',
            createdAt: 'Guía inicial'
          }
        ];
        localStorage.setItem('leonida_initialized_v2', 'true');
        saveMarkers();
      } else {
        renderMarkersOnMap();
        renderSidebarMarkers();
      }
    }
  } catch (err) {
    console.error('Error al inicializar Leonida Recon HD:', err);
  }
});
