// =========================================================================
// 6. CUSTOM CONTEXT MARKERS + GROUPS / BRANCHES + ROUTE LINES
// =========================================================================
const groupLinesLayer = L.layerGroup().addTo(map);
const markersLayer = L.layerGroup().addTo(map);
const markerInstances = new Map();

function saveMarkers() {
  if (!state.roomId) {
    localStorage.setItem(PINS_STORAGE_KEY, JSON.stringify(state.markers));
  }
  renderMarkersOnMap();
  renderSidebarMarkers();
  if (typeof interiorsController !== 'undefined') interiorsController.refresh();
}

function getUniqueGroups() {
  const groups = new Set();
  state.markers.forEach((m) => {
    const g = (m.group || '').trim();
    if (g) groups.add(g);
  });
  return Array.from(groups).sort((a, b) => a.localeCompare(b, 'es'));
}

function getFilteredMarkers() {
  const q = state.searchQuery.trim().toLowerCase();
  return state.markers.filter((m) => {
    const catOk = state.selectedFilter === 'all' || m.category === state.selectedFilter;
    const textOk = !q ||
      m.title.toLowerCase().includes(q) ||
      (m.notes && m.notes.toLowerCase().includes(q)) ||
      (m.group && m.group.toLowerCase().includes(q));
    return catOk && textOk;
  });
}

function getCategoryById(id) {
  return CATEGORIES.find(c => c.id === id) || CATEGORIES[CATEGORIES.length - 1];
}

function fitGroupOnMap(groupName) {
  const items = state.markers.filter(m => (m.group || '').trim() === groupName);
  if (items.length === 0) return;

  if (state.hiddenGroups.has(groupName)) {
    state.hiddenGroups.delete(groupName);
    renderMarkersOnMap();
    renderSidebarMarkers();
  }

  if (items.length === 1) {
    map.flyTo([items[0].lat, items[0].lng], Math.max(map.getZoom(), 16), { duration: 0.7 });
    return;
  }
  const bounds = L.latLngBounds(items.map(m => [m.lat, m.lng]));
  map.flyToBounds(bounds, { padding: [70, 70], maxZoom: 16, duration: 0.75 });
}

function setActiveGroupForNewPin(groupName) {
  state.activeGroupForNewPin = (groupName || '').trim();
  const banner = document.getElementById('activeGroupBanner');
  const nameEl = document.getElementById('activeGroupBannerName');
  if (state.activeGroupForNewPin) {
    nameEl.textContent = state.activeGroupForNewPin;
    banner.classList.remove('hidden');
  } else {
    banner.classList.add('hidden');
  }
}

document.getElementById('clearActiveGroupBtn').addEventListener('click', () => {
  setActiveGroupForNewPin('');
});

function renderMarkersOnMap() {
  markersLayer.clearLayers();
  groupLinesLayer.clearLayers();
  markerInstances.clear();

  const filtered = getFilteredMarkers();
  const visibleByGroup = new Map();

  filtered.forEach((m) => {
    const grp = (m.group || '').trim();
    if (grp && state.hiddenGroups.has(grp)) return;

    if (grp) {
      if (!visibleByGroup.has(grp)) visibleByGroup.set(grp, []);
      visibleByGroup.get(grp).push(m);
    }

    const cat = getCategoryById(m.category);
    const isDoneInterior = m.category === 'interior_done';
    const pulseHtml = cat.pulse ? '<span class="pin-pulse-ring"></span>' : '';
    const pinIconHtml = isDoneInterior
      ? '<svg class="w-3 h-3" fill="none" stroke="currentColor" stroke-width="3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>'
      : cat.svg;

    const icon = L.divIcon({
      className: '',
      iconSize: [0, 0],
      iconAnchor: [0, 0],
      popupAnchor: [0, isDoneInterior ? -12 : -34],
      html: `
        <div class="custom-pin-wrapper${isDoneInterior ? ' is-interior-done' : ''}" title="${escapeHtml(m.title)}${grp ? ' [' + escapeHtml(grp) + ']' : ''}">
          ${pulseHtml}
          <div class="custom-pin-head" style="background:${cat.color}">
            <span class="custom-pin-emoji">${pinIconHtml}</span>
          </div>
          <div class="custom-pin-label" style="border-color:${cat.color}">${escapeHtml(m.title)}</div>
        </div>
      `
    });

    const leafletMarker = L.marker([m.lat, m.lng], { icon });
    const canEdit = !(state.roomId && state.isViewOnly);

    let statusActionBtn = '';
    if (canEdit && m.category === 'interior_pending') {
      statusActionBtn = `
        <button onclick="window.toggleInteriorStatusById('${m.id}')"
          class="w-full px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-xs font-bold text-emerald-200 transition flex items-center justify-center gap-1.5">
          <span>✅ Marcar como Completado</span>
        </button>
      `;
    } else if (canEdit && m.category === 'interior_done') {
      statusActionBtn = `
        <button onclick="window.toggleInteriorStatusById('${m.id}')"
          class="w-full px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-xs font-semibold text-amber-200 transition flex items-center justify-center gap-1.5">
          <span>⚠️ Reabrir como Pendiente</span>
        </button>
      `;
    }

    const groupBadgeHtml = grp ? `
      <button onclick="window.fitMarkerGroupById('${m.id}')"
        class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-[10px] font-semibold text-cyan-200 transition max-w-full truncate"
        title="Centrar el mapa en todos los marcadores de esta rama">
        <span>📂</span>
        <span class="truncate">${escapeHtml(grp)}</span>
      </button>
    ` : '';

    const authorMeta = m.author
      ? `<p class="text-[10px] text-cyan-300/80 mt-0.5">👤 Por ${escapeHtml(m.author)}${m.createdAt ? ' · ' + escapeHtml(m.createdAt) : ''}</p>`
      : '';

    const editActionsHtml = canEdit ? `
      <div class="pt-1 flex items-center justify-between gap-2">
        <button onclick="window.deletePinById('${m.id}')"
          class="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-[11px] font-semibold text-rose-300 transition">
          🗑️ Eliminar
        </button>
        <button onclick="window.editPinById('${m.id}')"
          class="px-3 py-1.5 rounded-lg bg-viceCyan/20 hover:bg-viceCyan/30 border border-viceCyan/40 text-[11px] font-semibold text-cyan-200 transition">
          ✏️ Editar Nota
        </button>
      </div>
    ` : '';

    const popupHtml = `
      <div class="p-4 space-y-3">
        <div class="flex flex-wrap items-center gap-1.5 pr-5">
          <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-bold"
            style="background:${cat.bg}; color:${cat.color}; border:1px solid ${cat.color}">
            ${cat.svg} ${cat.name}
          </span>
          ${groupBadgeHtml}
        </div>
        <div>
          <h3 class="text-sm font-bold text-white leading-snug">${escapeHtml(m.title)}</h3>
          <p class="text-[10px] font-mono text-slate-400 mt-0.5">Lat: ${m.lat.toFixed(4)} · Lng: ${m.lng.toFixed(4)}</p>
          ${authorMeta}
        </div>
        <div class="bg-black/40 border border-white/10 rounded-xl p-2.5 max-h-40 overflow-y-auto">
          <p class="text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">${
            m.notes && m.notes.trim() ? escapeHtml(m.notes) : '<span class="text-slate-500 italic">Sin notas adicionales</span>'
          }</p>
        </div>
        ${statusActionBtn}
        ${editActionsHtml}
      </div>
    `;

    leafletMarker.bindPopup(popupHtml);
    leafletMarker.addTo(markersLayer);
    markerInstances.set(m.id, leafletMarker);
  });

  state.linkedGroups.forEach((grp) => {
    if (state.hiddenGroups.has(grp)) return;
    const list = visibleByGroup.get(grp);
    if (!list || list.length < 2) return;
    const latlngs = [...list].reverse().map(m => [m.lat, m.lng]);
    const catColor = getCategoryById(list[0].category).color || '#06b6d4';
    L.polyline(latlngs, {
      color: catColor,
      weight: 3,
      opacity: 0.85,
      dashArray: '8, 8',
      interactive: false
    }).addTo(groupLinesLayer);
  });
}

window.fitMarkerGroupById = (id) => {
  const m = state.markers.find(item => item.id === id);
  if (!m || !m.group) return;
  map.closePopup();
  fitGroupOnMap(m.group.trim());
};

window.toggleInteriorStatusById = (id) => {
  if (checkReadOnlyGuard()) return;
  const idx = state.markers.findIndex(item => item.id === id);
  if (idx === -1) return;
  const curr = state.markers[idx];
  const nextCat = curr.category === 'interior_pending' ? 'interior_done' : 'interior_pending';
  const updated = { ...curr, category: nextCat, updatedAt: Date.now() };
  state.markers[idx] = updated;
  map.closePopup();
  saveMarkers();
  if (state.roomId) {
    roomSync.upsertMarker(updated);
    roomSync.logActivity(
      nextCat === 'interior_done'
        ? `completó "${updated.title}"`
        : `reabrió "${updated.title}" como pendiente`
    );
  }
  showToast(
    nextCat === 'interior_done'
      ? '✅ Interior marcado como completado'
      : '⚠️ Interior reabierto como pendiente',
    'success'
  );
};

window.editPinById = (id) => {
  if (checkReadOnlyGuard()) return;
  const m = state.markers.find(item => item.id === id);
  if (!m) return;
  map.closePopup();
  openMarkerModalForEdit(m);
};

window.deletePinById = async (id) => {
  if (checkReadOnlyGuard()) return;
  const m = state.markers.find(item => item.id === id);
  if (!m) return;
  map.closePopup();
  const ok = await showConfirm('¿Eliminar marcador?', `Se borrará "${m.title}" y sus notas.`);
  if (!ok) return;
  state.markers = state.markers.filter(item => item.id !== id);
  saveMarkers();
  if (state.roomId) {
    roomSync.deleteMarker(id);
    roomSync.logActivity(`eliminó el pin "${m.title}"`);
  }
  showToast('Marcador eliminado');
};

