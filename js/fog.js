// =========================================================================
// 5. LIGHTWEIGHT BACKDROP-FILTER BLUR FOG WITH CANVAS ALPHA MASK (RAF)
// =========================================================================
const fogBlurOverlay = document.getElementById('fogBlurOverlay');
const brushCursorRing = document.getElementById('brushCursorRing');

function getMetersPerPixel(lat, zoom) {
  return (156543.03392 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, zoom);
}

const fogController = (() => {
  let strokes = Array.isArray(state.fogStrokes) ? state.fogStrokes : [];
  let rafId = null;
  const maskCanvas = document.createElement('canvas');
  const maskCtx = maskCanvas.getContext('2d');

  function redraw() {
    if (!fogBlurOverlay || !maskCtx) return;

    if (state.fogBlurMode === 'none') {
      fogBlurOverlay.style.webkitMaskImage = 'none';
      fogBlurOverlay.style.maskImage = 'none';
      return;
    }

    const rect = fogBlurOverlay.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));

    const scale = 0.5;
    const cw = Math.max(1, Math.round(width * scale));
    const ch = Math.max(1, Math.round(height * scale));

    if (maskCanvas.width !== cw || maskCanvas.height !== ch) {
      maskCanvas.width = cw;
      maskCanvas.height = ch;
    }

    maskCtx.save();
    maskCtx.setTransform(scale, 0, 0, scale, 0, 0);

    maskCtx.globalCompositeOperation = 'source-over';
    maskCtx.fillStyle = '#ffffff';
    maskCtx.fillRect(0, 0, width, height);

    const zoom = map.getZoom();
    const mapRect = map.getContainer().getBoundingClientRect();
    const offsetX = mapRect.left - rect.left;
    const offsetY = mapRect.top - rect.top;

    for (let i = 0; i < strokes.length; i++) {
      const s = strokes[i];
      if (!s || typeof s.lat !== 'number' || typeof s.lng !== 'number') continue;

      const pt = map.latLngToContainerPoint([s.lat, s.lng]);
      const cx = pt.x + offsetX;
      const cy = pt.y + offsetY;
      const mpp = getMetersPerPixel(s.lat, zoom);
      const radiusPx = Math.max(4, (s.radiusMeters || 120) / mpp);

      if (
        cx + radiusPx < 0 ||
        cx - radiusPx > width ||
        cy + radiusPx < 0 ||
        cy - radiusPx > height
      ) {
        continue;
      }

      if (s.mode === 'erase') {
        maskCtx.globalCompositeOperation = 'destination-out';
        const grad = maskCtx.createRadialGradient(cx, cy, radiusPx * 0.45, cx, cy, radiusPx);
        grad.addColorStop(0, 'rgba(0,0,0,1)');
        grad.addColorStop(0.75, 'rgba(0,0,0,0.92)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        maskCtx.fillStyle = grad;
        maskCtx.beginPath();
        maskCtx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
        maskCtx.fill();
      } else {
        maskCtx.globalCompositeOperation = 'source-over';
        const grad = maskCtx.createRadialGradient(cx, cy, radiusPx * 0.5, cx, cy, radiusPx);
        grad.addColorStop(0, 'rgba(255,255,255,1)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        maskCtx.fillStyle = grad;
        maskCtx.beginPath();
        maskCtx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
        maskCtx.fill();
      }
    }

    maskCtx.restore();

    const dataUrl = maskCanvas.toDataURL('image/png');
    const maskCss = `url("${dataUrl}")`;
    fogBlurOverlay.style.webkitMaskImage = maskCss;
    fogBlurOverlay.style.maskImage = maskCss;
    fogBlurOverlay.style.webkitMaskRepeat = 'no-repeat';
    fogBlurOverlay.style.maskRepeat = 'no-repeat';
    fogBlurOverlay.style.webkitMaskSize = '100% 100%';
    fogBlurOverlay.style.maskSize = '100% 100%';
  }

  function scheduleRedraw() {
    if (rafId !== null) return;
    rafId = requestAnimationFrame(() => {
      rafId = null;
      redraw();
    });
  }

  function setStrokes(nextStrokes) {
    strokes = Array.isArray(nextStrokes) ? nextStrokes : [];
    scheduleRedraw();
  }

  map.on('move zoom viewreset resize', scheduleRedraw);
  window.addEventListener('resize', scheduleRedraw);

  return { scheduleRedraw, setStrokes };
})();

function addFogStrokeAtLatLng(latlng, mode) {
  if (!Array.isArray(state.fogStrokes)) state.fogStrokes = [];
  const mpp = getMetersPerPixel(latlng.lat, map.getZoom());
  const radiusMeters = state.brushSize * mpp;
  const strokeObj = {
    lat: Number(latlng.lat.toFixed(6)),
    lng: Number(latlng.lng.toFixed(6)),
    radiusMeters: Math.round(radiusMeters),
    mode
  };
  state.fogStrokes.push(strokeObj);
  if (state.roomId) {
    state.pendingFogBatch.push(strokeObj);
  }
  fogController.setStrokes(state.fogStrokes);
}

function strokeFogBetweenLatLngs(ll0, ll1, mode) {
  const p0 = map.latLngToContainerPoint(ll0);
  const p1 = map.latLngToContainerPoint(ll1);
  const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
  const step = Math.max(6, state.brushSize * 0.35);
  const steps = Math.ceil(dist / step);

  for (let i = 0; i <= steps; i++) {
    const t = steps === 0 ? 0 : i / steps;
    const ix = p0.x + (p1.x - p0.x) * t;
    const iy = p0.y + (p1.y - p0.y) * t;
    const interpLatLng = map.containerPointToLatLng([ix, iy]);
    addFogStrokeAtLatLng(interpLatLng, mode);
  }
  fogController.scheduleRedraw();
}

// Fog Blur Mode Switcher ('soft' -> 'intense' -> 'none')
const toggleFogModeBtn = document.getElementById('toggleFogModeBtn');
function updateFogModeUI() {
  mapWorkspace.classList.remove('fog-mode-soft', 'fog-mode-intense', 'fog-mode-none');
  mapWorkspace.classList.add(`fog-mode-${state.fogBlurMode}`);

  if (state.fogBlurMode === 'soft') {
    document.getElementById('fogModeIcon').textContent = '🌫️';
    document.getElementById('fogModeText').textContent = 'Difuminado Suave';
  } else if (state.fogBlurMode === 'intense') {
    document.getElementById('fogModeIcon').textContent = '❄️';
    document.getElementById('fogModeText').textContent = 'Difuminado Intenso';
  } else {
    document.getElementById('fogModeIcon').textContent = '👁️';
    document.getElementById('fogModeText').textContent = 'Sin Difuminado';
  }
  fogController.scheduleRedraw();
}

toggleFogModeBtn.addEventListener('click', () => {
  if (state.fogBlurMode === 'soft') {
    state.fogBlurMode = 'intense';
  } else if (state.fogBlurMode === 'intense') {
    state.fogBlurMode = 'none';
  } else {
    state.fogBlurMode = 'soft';
  }
  localStorage.setItem('leonida_fog_blur_mode', state.fogBlurMode);
  updateFogModeUI();
  const label = state.fogBlurMode === 'soft'
    ? 'Difuminado Suave: siluetas visibles para guiarte'
    : state.fogBlurMode === 'intense'
      ? 'Difuminado Intenso: cristal esmerilado cerrado'
      : 'Difuminado oculto temporalmente';
  showToast(label);
});

async function handleCoverAllFog() {
  if (checkReadOnlyGuard()) return;
  const ok = await showConfirm('¿Difuminar todo el mapa de cero?', 'Se borrarán las zonas descubiertas y toda Leonida volverá a quedar difuminada.');
  if (!ok) return;
  state.fogStrokes = [];
  fogController.setStrokes(state.fogStrokes);
  if (state.roomId) {
    roomSync.replaceAllFogStrokes([]);
    roomSync.logActivity('reinició el difuminado del mapa');
  } else {
    saveFogStrokes();
  }
  if (state.fogBlurMode === 'none') {
    state.fogBlurMode = 'soft';
    localStorage.setItem('leonida_fog_blur_mode', 'soft');
    updateFogModeUI();
  }
  showToast('Todo el mapa difuminado de cero');
}

async function handleRevealAllFog() {
  if (checkReadOnlyGuard()) return;
  const ok = await showConfirm('¿Despejar todo el mapa?', 'Se revelará todo el mapa. Puedes hacer copia de seguridad antes con Exportar .JSON.');
  if (!ok) return;
  const fullReveal = [
    { lat: INITIAL_CENTER[0], lng: INITIAL_CENTER[1], radiusMeters: 1500000, mode: 'erase' }
  ];
  state.fogStrokes = fullReveal;
  fogController.setStrokes(state.fogStrokes);
  if (state.roomId) {
    roomSync.replaceAllFogStrokes(fullReveal);
    roomSync.logActivity('despejó toda la niebla del mapa');
  } else {
    saveFogStrokes();
  }
  showToast('Mapa despejado por completo');
}

document.getElementById('topResetFogBtn').addEventListener('click', handleCoverAllFog);
document.getElementById('coverAllFogBtn').addEventListener('click', handleCoverAllFog);
document.getElementById('revealAllFogBtn').addEventListener('click', handleRevealAllFog);
document.getElementById('modalCoverAllFogBtn').addEventListener('click', handleCoverAllFog);
document.getElementById('modalRevealAllFogBtn').addEventListener('click', handleRevealAllFog);

