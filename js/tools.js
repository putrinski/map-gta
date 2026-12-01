// =========================================================================
// 7. TOOL MODES, RIGHT-CLICK PAN & MOBILE TOUCH GESTURES (1 vs 2 FINGERS)
// =========================================================================
const fogControlsGroup = document.getElementById('fogControlsGroup');
const hudRightPanHint = document.getElementById('hudRightPanHint');
const hudRightPanText = document.getElementById('hudRightPanText');

function setActiveTool(tool) {
  if (tool !== 'pan' && tool !== 'ping' && checkReadOnlyGuard()) {
    tool = 'pan';
  }
  state.tool = tool;
  state.isPaintingFog = false;
  state.isRightClickPanning = false;
  state.lastPaintLatLng = null;
  state.lastRightPanClient = null;
  state.isTwoFingerGesture = false;
  state.activeTouchPoints.clear();
  if (state.touchPaintTimer) {
    clearTimeout(state.touchPaintTimer);
    state.touchPaintTimer = null;
  }
  state.touchPaintPending = null;

  document.querySelectorAll('.tool-btn').forEach((btn) => {
    const active = btn.dataset.tool === tool;
    btn.classList.toggle('bg-viceCyan', active);
    btn.classList.toggle('text-slateDark', active);
    btn.classList.toggle('shadow-lg', active);
    btn.classList.toggle('shadow-cyan-500/25', active);
    btn.classList.toggle('text-slate-300', !active);
    btn.classList.toggle('hover:bg-white/10', !active);

    const kbd = btn.querySelector('kbd');
    if (kbd) {
      kbd.classList.toggle('bg-slateDark/25', active);
      kbd.classList.toggle('text-slateDark', active);
      kbd.classList.toggle('bg-black/40', !active);
      kbd.classList.toggle('text-slate-400', !active);
    }
  });

  const isFogTool = tool === 'eraseFog' || tool === 'paintFog';
  fogControlsGroup.classList.toggle('hidden', !isFogTool);
  fogControlsGroup.classList.toggle('flex', isFogTool);

  mapWorkspace.classList.toggle('paint-touch-lock', isFogTool);

  hudRightPanHint.classList.toggle('hidden', !isFogTool);
  hudRightPanText.classList.toggle('hidden', !isFogTool);
  hudRightPanHint.classList.toggle('sm:inline', isFogTool);
  hudRightPanText.classList.toggle('sm:inline', isFogTool);

  if (isFogTool) {
    map.dragging.disable();
    if (map.touchZoom) map.touchZoom.disable();
    document.getElementById('map').style.cursor = 'none';
    brushCursorRing.style.borderColor = tool === 'eraseFog' ? '#06b6d4' : '#a855f7';
    brushCursorRing.style.backgroundColor = tool === 'eraseFog' ? 'rgba(6,182,212,0.12)' : 'rgba(168,85,247,0.15)';
  } else {
    map.dragging.enable();
    if (map.touchZoom) map.touchZoom.enable();
    brushCursorRing.classList.add('hidden');
    document.getElementById('map').style.cursor = (tool === 'pin' || tool === 'ping') ? 'crosshair' : 'grab';
  }
}

function getTwoFingerMetrics() {
  const pts = Array.from(state.activeTouchPoints.values());
  if (pts.length < 2) return null;
  const a = pts[0];
  const b = pts[1];
  return {
    mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    dist: Math.hypot(b.x - a.x, b.y - a.y)
  };
}

function commitPendingTouchPaint() {
  if (!state.touchPaintPending || state.isTwoFingerGesture) return;
  const pending = state.touchPaintPending;
  state.touchPaintPending = null;
  if (state.touchPaintTimer) {
    clearTimeout(state.touchPaintTimer);
    state.touchPaintTimer = null;
  }
  state.isPaintingFog = true;
  state.lastPaintLatLng = pending.latlng;
  addFogStrokeAtLatLng(pending.latlng, pending.mode);
  fogController.scheduleRedraw();
}

mapWorkspace.addEventListener('contextmenu', (e) => {
  if (state.tool === 'eraseFog' || state.tool === 'paintFog') {
    e.preventDefault();
  }
});

mapWorkspace.addEventListener('pointermove', (e) => {
  const rect = map.getContainer().getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  const latlng = map.containerPointToLatLng([sx, sy]);

  document.getElementById('hudCoords').textContent = `Lat: ${latlng.lat.toFixed(4)}, Lng: ${latlng.lng.toFixed(4)}`;

  // Touch gestures in Paint Mode: 1 finger paints, 2 fingers pan & pinch-zoom
  if (e.pointerType === 'touch' && state.activeTouchPoints.has(e.pointerId)) {
    state.activeTouchPoints.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (state.isTwoFingerGesture && state.activeTouchPoints.size >= 2) {
      const metrics = getTwoFingerMetrics();
      if (metrics && state.twoFingerPrevMid && state.twoFingerPrevDist) {
        const dx = state.twoFingerPrevMid.x - metrics.mid.x;
        const dy = state.twoFingerPrevMid.y - metrics.mid.y;
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
          map.panBy([dx, dy], { animate: false });
        }

        const ratio = metrics.dist / Math.max(10, state.twoFingerPrevDist);
        if (ratio > 1.18 || ratio < 0.85) {
          const deltaZ = ratio > 1 ? 1 : -1;
          const nextZoom = Math.min(map.getMaxZoom(), Math.max(map.getMinZoom(), map.getZoom() + deltaZ));
          if (nextZoom !== map.getZoom()) {
            const aroundLatLng = map.containerPointToLatLng([metrics.mid.x - rect.left, metrics.mid.y - rect.top]);
            map.setZoomAround(aroundLatLng, nextZoom, { animate: false });
          }
          state.twoFingerPrevDist = metrics.dist;
        }
        state.twoFingerPrevMid = metrics.mid;
      }
      return;
    }

    if (state.touchPaintPending) {
      const moved = Math.hypot(e.clientX - state.touchPaintPending.x, e.clientY - state.touchPaintPending.y);
      if (moved >= 5) {
        commitPendingTouchPaint();
      } else {
        return;
      }
    }

    if (state.isPaintingFog && state.lastPaintLatLng) {
      const mode = state.tool === 'eraseFog' ? 'erase' : 'paint';
      strokeFogBetweenLatLngs(state.lastPaintLatLng, latlng, mode);
      state.lastPaintLatLng = latlng;
    }
    return;
  }

  // Right-click panning while in paint mode (desktop mouse)
  if (state.isRightClickPanning && state.lastRightPanClient) {
    const dx = state.lastRightPanClient.x - e.clientX;
    const dy = state.lastRightPanClient.y - e.clientY;
    state.lastRightPanClient = { x: e.clientX, y: e.clientY };
    map.panBy([dx, dy], { animate: false });
    return;
  }

  if (state.tool === 'eraseFog' || state.tool === 'paintFog') {
    if (e.pointerType !== 'touch') {
      brushCursorRing.classList.remove('hidden');
      brushCursorRing.style.left = e.clientX + 'px';
      brushCursorRing.style.top = e.clientY + 'px';
      brushCursorRing.style.width = (state.brushSize * 2) + 'px';
      brushCursorRing.style.height = (state.brushSize * 2) + 'px';
    }

    if (state.isPaintingFog && state.lastPaintLatLng) {
      const mode = state.tool === 'eraseFog' ? 'erase' : 'paint';
      strokeFogBetweenLatLngs(state.lastPaintLatLng, latlng, mode);
      state.lastPaintLatLng = latlng;
    }
  }
});

mapWorkspace.addEventListener('pointerleave', () => {
  brushCursorRing.classList.add('hidden');
});

mapWorkspace.addEventListener('pointerdown', (e) => {
  if (e.target.closest('.glass-panel') || e.target.closest('.leaflet-control') || e.target.closest('.leaflet-popup')) {
    return;
  }

  // Middle-click -> Tactical Live Ping
  if (e.button === 1) {
    e.preventDefault();
    if (state.roomId && state.isViewOnly) {
      showToast('🔒 En modo solo lectura no puedes enviar pings a la sala', 'info');
      return;
    }
    const rect = map.getContainer().getBoundingClientRect();
    const latlng = map.containerPointToLatLng([e.clientX - rect.left, e.clientY - rect.top]);
    roomSync.sendPing(latlng);
    return;
  }

  const isFogTool = state.tool === 'eraseFog' || state.tool === 'paintFog';
  if (!isFogTool) return;

  // Touch handling in Paint Mode: 1 finger paints, 2 fingers pan/pinch-zoom
  if (e.pointerType === 'touch') {
    state.activeTouchPoints.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (state.activeTouchPoints.size >= 2) {
      if (state.touchPaintTimer) {
        clearTimeout(state.touchPaintTimer);
        state.touchPaintTimer = null;
      }
      state.touchPaintPending = null;
      if (state.isPaintingFog) {
        state.isPaintingFog = false;
        state.lastPaintLatLng = null;
        if (state.roomId) {
          roomSync.flushPendingFogBatch();
        } else {
          saveFogStrokes();
        }
      }
      state.isTwoFingerGesture = true;
      const metrics = getTwoFingerMetrics();
      state.twoFingerPrevMid = metrics ? metrics.mid : null;
      state.twoFingerPrevDist = metrics ? metrics.dist : null;
      return;
    }

    const rect = map.getContainer().getBoundingClientRect();
    const latlng = map.containerPointToLatLng([e.clientX - rect.left, e.clientY - rect.top]);
    const mode = state.tool === 'eraseFog' ? 'erase' : 'paint';
    state.isTwoFingerGesture = false;
    state.touchPaintPending = { latlng, mode, x: e.clientX, y: e.clientY };
    state.touchPaintTimer = setTimeout(() => {
      commitPendingTouchPaint();
    }, 55);
    return;
  }

  // Right click -> pan map smoothly (desktop mouse)
  if (e.button === 2) {
    e.preventDefault();
    state.isRightClickPanning = true;
    state.lastRightPanClient = { x: e.clientX, y: e.clientY };
    brushCursorRing.classList.add('hidden');
    document.getElementById('map').style.cursor = 'grabbing';
    return;
  }

  // Left click -> paint or erase fog (desktop mouse)
  if (e.button === 0) {
    const rect = map.getContainer().getBoundingClientRect();
    const latlng = map.containerPointToLatLng([e.clientX - rect.left, e.clientY - rect.top]);
    const mode = state.tool === 'eraseFog' ? 'erase' : 'paint';
    state.isPaintingFog = true;
    state.lastPaintLatLng = latlng;
    addFogStrokeAtLatLng(latlng, mode);
    fogController.scheduleRedraw();
  }
});

function handlePointerFinish(e) {
  if (e.pointerType === 'touch') {
    const wasPendingSingleTap = Boolean(state.touchPaintPending) && !state.isTwoFingerGesture && state.activeTouchPoints.size <= 1;
    if (wasPendingSingleTap) {
      commitPendingTouchPaint();
    }
    state.activeTouchPoints.delete(e.pointerId);
    if (state.activeTouchPoints.size < 2) {
      state.twoFingerPrevMid = null;
      state.twoFingerPrevDist = null;
    }
    if (state.activeTouchPoints.size === 0) {
      state.isTwoFingerGesture = false;
      if (state.touchPaintTimer) {
        clearTimeout(state.touchPaintTimer);
        state.touchPaintTimer = null;
      }
      state.touchPaintPending = null;
    }
  }

  if (state.isRightClickPanning) {
    state.isRightClickPanning = false;
    state.lastRightPanClient = null;
    if (state.tool === 'eraseFog' || state.tool === 'paintFog') {
      document.getElementById('map').style.cursor = 'none';
      brushCursorRing.classList.remove('hidden');
      brushCursorRing.style.left = e.clientX + 'px';
      brushCursorRing.style.top = e.clientY + 'px';
    }
  }
  if (state.isPaintingFog) {
    state.isPaintingFog = false;
    state.lastPaintLatLng = null;
    if (state.roomId) {
      roomSync.flushPendingFogBatch();
    } else {
      saveFogStrokes();
    }
  }
}

window.addEventListener('pointerup', handlePointerFinish);
window.addEventListener('pointercancel', handlePointerFinish);

map.on('click', (e) => {
  if (e.originalEvent.altKey || state.tool === 'ping') {
    if (state.roomId && state.isViewOnly) {
      showToast('🔒 En modo solo lectura no puedes enviar pings a la sala', 'info');
      return;
    }
    roomSync.sendPing(e.latlng);
    return;
  }

  if (state.tool === 'pin' || e.originalEvent.shiftKey) {
    if (checkReadOnlyGuard()) return;
    openMarkerModalForCreate(e.latlng);
  }
});

