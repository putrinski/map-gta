// =========================================================================
// 6B. AUTO-DETECTED INTERIORS LAYER (PRE-SCANNED DARK-BLUE BUILDINGS)
// =========================================================================
const DISMISSED_INTERIORS_KEY = 'leonida_dismissed_interiors_v1';

const interiorsController = (() => {
  const layerGroup = L.layerGroup();
  const canvasRenderer = L.canvas({ padding: 0.5 });
  const toggleBtn = document.getElementById('toggleDetectedInteriorsBtn');
  let loadPromise = null;

  function loadDismissedSet() {
    return new Set(safeLoadArray(DISMISSED_INTERIORS_KEY));
  }

  function saveDismissedSet(set) {
    try {
      localStorage.setItem(DISMISSED_INTERIORS_KEY, JSON.stringify(Array.from(set)));
    } catch { /* ignore storage quota errors */ }
  }

  function loadInteriorsData() {
    if (Array.isArray(window.LEONIDA_INTERIORS)) {
      return Promise.resolve(window.LEONIDA_INTERIORS);
    }
    if (loadPromise) return loadPromise;

    loadPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'data/interiors.js';
      script.async = true;
      script.onload = () => {
        if (Array.isArray(window.LEONIDA_INTERIORS)) {
          resolve(window.LEONIDA_INTERIORS);
        } else {
          reject(new Error('Datos de interiores inválidos'));
        }
      };
      script.onerror = () => reject(new Error('No se pudo cargar data/interiors.js'));
      document.head.appendChild(script);
    });
    return loadPromise;
  }

  function hasNearbyUserMarker(lat, lng) {
    const thresholdSq = 0.00025 * 0.00025;
    for (let i = 0; i < state.markers.length; i++) {
      const m = state.markers[i];
      const dLat = m.lat - lat;
      const dLng = m.lng - lng;
      if (dLat * dLat + dLng * dLng < thresholdSq) return true;
    }
    return false;
  }

  function promoteToMarker(idx, lat, lng, category) {
    if (checkReadOnlyGuard()) return;
    const isDone = category === 'interior_done';
    const title = isDone ? `Interior #${idx + 1} (Completado)` : `Interior #${idx + 1}`;
    const newPin = {
      id: `pin_auto_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      lat,
      lng,
      title,
      group: '',
      category,
      notes: 'Detectado automáticamente en el mapa (edificio azul oscuro).',
      createdAt: new Date().toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })
    };

    state.markers.unshift(newPin);
    if (state.roomId) {
      roomSync.upsertMarker(newPin);
      roomSync.logActivity(`añadió "${title}"`);
    }
    map.closePopup();
    saveMarkers();
    showToast(isDone ? 'Marcado como Interior Completado' : 'Marcado como Interior Pendiente', 'success');
  }

  function dismissInterior(idx) {
    const dismissed = loadDismissedSet();
    dismissed.add(idx);
    saveDismissedSet(dismissed);
    map.closePopup();
    render();
    showToast('Punto ocultado de la capa automática', 'info');
  }

  function buildPopupContent(idx, lat, lng, area) {
    const wrap = document.createElement('div');
    wrap.className = 'p-3 min-w-[215px] space-y-2.5 text-slate-100';
    wrap.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <span class="text-[11px] font-bold uppercase tracking-wider text-sky-300">🏢 Interior detectado</span>
        <span class="text-[10px] font-mono text-slate-400">~${area} px²</span>
      </div>
      <p class="text-[11px] text-slate-300 leading-snug">Convierte este edificio en un marcador personal para llevar tu progreso:</p>
      <div class="grid grid-cols-2 gap-1.5">
        <button data-action="pending" class="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-[11px] font-semibold text-amber-200 transition">⏳ Pendiente</button>
        <button data-action="done" class="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-[11px] font-semibold text-emerald-200 transition">✅ Completado</button>
      </div>
      <button data-action="dismiss" class="w-full px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[10px] text-slate-400 hover:text-slate-200 transition">Ocultar este punto</button>
    `;

    wrap.querySelector('[data-action="pending"]').addEventListener('click', () => {
      promoteToMarker(idx, lat, lng, 'interior_pending');
    });
    wrap.querySelector('[data-action="done"]').addEventListener('click', () => {
      promoteToMarker(idx, lat, lng, 'interior_done');
    });
    wrap.querySelector('[data-action="dismiss"]').addEventListener('click', () => {
      dismissInterior(idx);
    });
    return wrap;
  }

  function render() {
    layerGroup.clearLayers();
    if (!state.showDetectedInteriors || !Array.isArray(window.LEONIDA_INTERIORS)) return;

    const dismissed = loadDismissedSet();
    const list = window.LEONIDA_INTERIORS;

    for (let i = 0; i < list.length; i++) {
      if (dismissed.has(i)) continue;
      const item = list[i];
      const lat = item[0];
      const lng = item[1];
      const area = item[2] || 20;
      if (hasNearbyUserMarker(lat, lng)) continue;

      const radius = area >= 250 ? 6 : area >= 70 ? 4.5 : 3.5;
      const circle = L.circleMarker([lat, lng], {
        renderer: canvasRenderer,
        radius,
        color: '#38bdf8',
        weight: 1.5,
        fillColor: '#0284c7',
        fillOpacity: 0.55
      });

      circle.on('click', () => {
        if (state.tool !== 'pan') return;
        circle.bindPopup(buildPopupContent(i, lat, lng, area), { maxWidth: 250 }).openPopup();
      });

      circle.addTo(layerGroup);
    }
  }

  function updateButtonUI() {
    if (!toggleBtn) return;
    toggleBtn.classList.toggle('bg-sky-500', state.showDetectedInteriors);
    toggleBtn.classList.toggle('text-white', state.showDetectedInteriors);
    toggleBtn.classList.toggle('shadow-lg', state.showDetectedInteriors);
    toggleBtn.classList.toggle('shadow-sky-500/30', state.showDetectedInteriors);
    toggleBtn.classList.toggle('bg-sky-500/15', !state.showDetectedInteriors);
    toggleBtn.classList.toggle('text-sky-200', !state.showDetectedInteriors);
  }

  async function setEnabled(enabled, silent = false) {
    state.showDetectedInteriors = Boolean(enabled);
    localStorage.setItem('leonida_show_detected_interiors', String(state.showDetectedInteriors));
    updateButtonUI();

    if (!state.showDetectedInteriors) {
      map.removeLayer(layerGroup);
      layerGroup.clearLayers();
      if (!silent) showToast('Capa de interiores automáticos ocultada', 'info');
      return;
    }

    try {
      const data = await loadInteriorsData();
      if (!state.showDetectedInteriors) return;
      if (!map.hasLayer(layerGroup)) layerGroup.addTo(map);
      render();
      if (!silent) {
        showToast(`${data.length} edificios azul oscuro mostrados en el mapa`, 'success');
      }
    } catch (err) {
      state.showDetectedInteriors = false;
      localStorage.setItem('leonida_show_detected_interiors', 'false');
      updateButtonUI();
      showToast(err.message || 'Error al cargar los interiores detectados', 'error');
    }
  }

  if (toggleBtn) {
    updateButtonUI();
    toggleBtn.addEventListener('click', () => {
      setEnabled(!state.showDetectedInteriors);
    });
  }

  return {
    setEnabled,
    refresh: () => {
      if (state.showDetectedInteriors) render();
    }
  };
})();
