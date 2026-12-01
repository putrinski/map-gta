// =========================================================================
// 8. MODALS: CREATE / EDIT MARKER (WITH GROUPS) & TILE SETTINGS
// =========================================================================
const markerModal = document.getElementById('markerModal');
const pinTitleInput = document.getElementById('pinTitleInput');
const pinGroupInput = document.getElementById('pinGroupInput');
const clearPinGroupBtn = document.getElementById('clearPinGroupBtn');
const markerGroupsDatalist = document.getElementById('markerGroupsDatalist');
const quickGroupChips = document.getElementById('quickGroupChips');
const pinNotesInput = document.getElementById('pinNotesInput');
const modalCategoryGrid = document.getElementById('modalCategoryGrid');

function refreshModalGroupSuggestions() {
  const groups = getUniqueGroups();
  markerGroupsDatalist.innerHTML = groups.map(g => `<option value="${escapeHtml(g)}"></option>`).join('');

  if (groups.length === 0) {
    quickGroupChips.innerHTML = '';
    return;
  }

  quickGroupChips.innerHTML = groups.map((g) => `
    <button type="button" data-quick-group="${escapeHtml(g)}"
      class="quick-group-chip px-2 py-0.5 rounded-lg bg-white/5 hover:bg-cyan-500/20 border border-white/10 hover:border-cyan-400/40 text-[10px] text-slate-300 hover:text-cyan-200 transition truncate max-w-[160px]">
      📂 ${escapeHtml(g)}
    </button>
  `).join('');

  quickGroupChips.querySelectorAll('.quick-group-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      pinGroupInput.value = chip.dataset.quickGroup;
      clearPinGroupBtn.classList.remove('hidden');
    });
  });
}

pinGroupInput.addEventListener('input', () => {
  clearPinGroupBtn.classList.toggle('hidden', !pinGroupInput.value.trim());
});

clearPinGroupBtn.addEventListener('click', () => {
  pinGroupInput.value = '';
  clearPinGroupBtn.classList.add('hidden');
  pinGroupInput.focus();
});

function renderModalCategories() {
  modalCategoryGrid.innerHTML = CATEGORIES.map((c) => `
    <button type="button" data-cat="${c.id}"
      class="modal-cat-btn flex items-center gap-2 px-2.5 py-2 rounded-xl bg-slatePanel border border-white/10 text-left text-xs font-medium text-slate-100 transition">
      <span class="w-6 h-6 rounded-lg flex items-center justify-center shrink-0" style="background:${c.bg}; color:${c.color}; border:1px solid ${c.color}">
        ${c.svg}
      </span>
      <span class="truncate">${c.name}</span>
    </button>
  `).join('');

  modalCategoryGrid.querySelectorAll('.modal-cat-btn').forEach((btn) => {
    btn.addEventListener('click', () => selectModalCategory(btn.dataset.cat));
  });
}

function selectModalCategory(catId) {
  state.selectedModalCategory = catId;
  document.querySelectorAll('.modal-cat-btn').forEach((btn) => {
    const active = btn.dataset.cat === catId;
    btn.classList.toggle('ring-2', active);
    btn.classList.toggle('ring-viceCyan', active);
    btn.classList.toggle('bg-white/15', active);
    btn.classList.toggle('opacity-65', !active);
  });
}

function openMarkerModalForCreate(latlng) {
  state.editingMarkerId = null;
  state.pendingLatLng = latlng;
  document.getElementById('markerModalHeading').innerHTML = `<span>📍</span><span>Nuevo Marcador Personalizado</span>`;
  pinTitleInput.value = '';
  pinGroupInput.value = state.activeGroupForNewPin || '';
  clearPinGroupBtn.classList.toggle('hidden', !pinGroupInput.value.trim());
  pinNotesInput.value = '';

  let defaultCat = 'interior_pending';
  if (state.activeGroupForNewPin) {
    const sample = state.markers.find(m => (m.group || '').trim() === state.activeGroupForNewPin);
    if (sample) defaultCat = sample.category;
  }
  selectModalCategory(defaultCat);
  refreshModalGroupSuggestions();

  document.getElementById('modalLatLngLabel').textContent = `Lat: ${latlng.lat.toFixed(5)}, Lng: ${latlng.lng.toFixed(5)}`;
  document.getElementById('modalTimestampLabel').textContent = new Date().toLocaleDateString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  markerModal.classList.remove('hidden');
  setTimeout(() => pinTitleInput.focus(), 50);
}

function openMarkerModalForEdit(marker) {
  state.editingMarkerId = marker.id;
  state.pendingLatLng = { lat: marker.lat, lng: marker.lng };
  document.getElementById('markerModalHeading').innerHTML = `<span>✏️</span><span>Editar Marcador</span>`;
  pinTitleInput.value = marker.title;
  pinGroupInput.value = marker.group || '';
  clearPinGroupBtn.classList.toggle('hidden', !pinGroupInput.value.trim());
  pinNotesInput.value = marker.notes || '';
  selectModalCategory(marker.category);
  refreshModalGroupSuggestions();

  document.getElementById('modalLatLngLabel').textContent = `Lat: ${marker.lat.toFixed(5)}, Lng: ${marker.lng.toFixed(5)}`;
  document.getElementById('modalTimestampLabel').textContent = marker.createdAt || '';
  markerModal.classList.remove('hidden');
  setTimeout(() => pinTitleInput.focus(), 50);
}

document.getElementById('markerForm').addEventListener('submit', (e) => {
  e.preventDefault();
  if (checkReadOnlyGuard()) return;
  const title = pinTitleInput.value.trim();
  if (!title) return;

  const group = pinGroupInput.value.trim();
  const notes = pinNotesInput.value.trim();
  const nowTs = Date.now();

  if (state.editingMarkerId) {
    const idx = state.markers.findIndex(m => m.id === state.editingMarkerId);
    if (idx !== -1) {
      const updated = {
        ...state.markers[idx],
        title,
        group,
        category: state.selectedModalCategory,
        notes,
        updatedAt: nowTs
      };
      state.markers[idx] = updated;
      if (state.roomId) {
        roomSync.upsertMarker(updated);
        roomSync.logActivity(`editó "${title}"`);
      }
    }
    showToast('Marcador actualizado', 'success');
  } else {
    const newPin = {
      id: 'pin_' + nowTs + '_' + Math.random().toString(36).slice(2, 6),
      lat: state.pendingLatLng.lat,
      lng: state.pendingLatLng.lng,
      title,
      group,
      category: state.selectedModalCategory,
      notes,
      author: state.roomId ? state.nickname : '',
      createdTs: nowTs,
      updatedAt: nowTs,
      createdAt: new Date().toLocaleDateString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
    };
    state.markers.unshift(newPin);
    if (state.roomId) {
      roomSync.upsertMarker(newPin);
      roomSync.logActivity(`añadió "${title}"`);
    }
    showToast(group ? `Guardado en la rama "${group}"` : 'Marcador guardado con su contexto', 'success');
  }

  if (group) {
    state.collapsedGroups.delete(group);
    state.hiddenGroups.delete(group);
  }

  markerModal.classList.add('hidden');
  saveMarkers();
});

document.getElementById('closeMarkerModalBtn').addEventListener('click', () => markerModal.classList.add('hidden'));
document.getElementById('cancelMarkerModalBtn').addEventListener('click', () => markerModal.classList.add('hidden'));

// Tile Settings Modal
const tileSettingsModal = document.getElementById('tileSettingsModal');
const tileUrlInput = document.getElementById('tileUrlInput');
const tileTmsCheckbox = document.getElementById('tileTmsCheckbox');

function openTileSettingsModal() {
  tileUrlInput.value = state.tileUrl;
  tileTmsCheckbox.checked = state.tileTms;
  tileSettingsModal.classList.remove('hidden');
}

document.getElementById('openTileSettingsBtn').addEventListener('click', openTileSettingsModal);
document.getElementById('closeTileSettingsBtn').addEventListener('click', () => tileSettingsModal.classList.add('hidden'));
document.getElementById('cancelTileSettingsBtn').addEventListener('click', () => tileSettingsModal.classList.add('hidden'));

document.querySelectorAll('.tile-preset-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    tileUrlInput.value = btn.dataset.preset;
    tileTmsCheckbox.checked = false;
  });
});

document.getElementById('saveTileSettingsBtn').addEventListener('click', () => {
  const newUrl = tileUrlInput.value.trim();
  const newTms = tileTmsCheckbox.checked;
  if (!newUrl || !newUrl.includes('{z}')) {
    showToast('La URL debe incluir {z}/{y}/{x}', 'error');
    return;
  }
  state.tileUrl = newUrl;
  state.tileTms = newTms;
  localStorage.setItem('leonida_tile_url', newUrl);
  localStorage.setItem('leonida_tile_tms', String(newTms));
  setTileSource(newUrl, newTms);
  updateMapBackgroundTheme();
  tileSettingsModal.classList.add('hidden');
  showToast('Capa de teselas actualizada', 'success');
});

