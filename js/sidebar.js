// =========================================================================
// 9. RIGHT SIDEBAR: FILTERS, GROUPED BRANCHES, QUICK COMPLETE & DELETE
// =========================================================================
function renderCategoryFilters() {
  const bar = document.getElementById('categoryFilterBar');
  const allActive = state.selectedFilter === 'all';
  let html = `
    <button data-filter="all"
      class="filter-pill px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
        allActive ? 'bg-viceCyan text-slateDark' : 'bg-white/5 text-slate-300 hover:bg-white/10'
      }">
      Todos
    </button>
  `;

  CATEGORIES.forEach((c) => {
    const active = state.selectedFilter === c.id;
    html += `
      <button data-filter="${c.id}"
        class="filter-pill inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition ${
          active ? 'ring-1 ring-white text-white font-semibold' : 'bg-white/5 text-slate-300 hover:bg-white/10'
        }"
        style="${active ? `background:${c.bg}; color:${c.color}` : ''}">
        ${c.svg} <span>${c.shortName || c.name.split(' ')[0]}</span>
      </button>
    `;
  });

  bar.innerHTML = html;
  bar.querySelectorAll('.filter-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedFilter = btn.dataset.filter;
      renderCategoryFilters();
      renderMarkersOnMap();
      renderSidebarMarkers();
    });
  });
}

function buildSidebarCardHtml(m) {
  const cat = getCategoryById(m.category);
  const snippet = m.notes && m.notes.trim() ? m.notes.trim() : 'Sin notas adicionales...';
  const canEdit = !(state.roomId && state.isViewOnly);

  const quickCompleteBtn = (canEdit && m.category === 'interior_pending')
    ? `<button type="button" data-complete-id="${m.id}" class="sidebar-complete-btn px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-400/35 text-[10px] font-bold text-emerald-200 transition" title="Marcar interior como completado">✅ Completar</button>`
    : '';

  const deleteBtnHtml = canEdit ? `
    <button type="button" data-delete-id="${m.id}" class="sidebar-delete-btn p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/15 transition shrink-0" title="Eliminar marcador">
      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
      </svg>
    </button>
  ` : '';

  const authorTag = m.author ? `<span class="text-[10px] text-cyan-300/75 truncate">👤 ${escapeHtml(m.author)}</span>` : '';

  return `
    <div data-id="${m.id}" class="sidebar-pin-card group cursor-pointer p-3 rounded-xl bg-slatePanel/80 hover:bg-slatePanel border border-white/5 hover:border-viceCyan/40 transition space-y-1.5">
      <div class="flex items-start justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <span class="w-6 h-6 rounded-lg flex items-center justify-center shrink-0" style="background:${cat.bg}; color:${cat.color}; border:1px solid ${cat.color}">
            ${cat.svg}
          </span>
          <h4 class="text-xs font-bold text-white truncate group-hover:text-viceCyan transition">${escapeHtml(m.title)}</h4>
        </div>
        ${deleteBtnHtml}
      </div>
      <p class="text-[11px] text-slate-400 line-clamp-2 leading-relaxed pl-8">${escapeHtml(snippet)}</p>
      <div class="flex items-center justify-between gap-2 pl-8 pt-0.5">
        <div class="flex items-center gap-2 min-w-0">
          <span class="text-[10px] font-mono text-slate-500 shrink-0">${m.lat.toFixed(2)}, ${m.lng.toFixed(2)}</span>
          ${authorTag}
        </div>
        ${quickCompleteBtn}
      </div>
    </div>
  `;
}

function renderSidebarMarkers() {
  const list = document.getElementById('markersList');
  const countLabel = document.getElementById('markerCountLabel');
  const filtered = getFilteredMarkers();

  const totalGroups = getUniqueGroups().length;
  countLabel.textContent = `${state.markers.length} ${state.markers.length === 1 ? 'marcador' : 'marcadores'}${totalGroups > 0 ? ` · ${totalGroups} ${totalGroups === 1 ? 'rama' : 'ramas'}` : ''}`;

  if (filtered.length === 0) {
    list.innerHTML = `
      <div class="text-center py-10 px-4 space-y-2">
        <div class="text-2xl">📍</div>
        <p class="text-xs font-semibold text-slate-300">No hay marcadores aquí</p>
        <p class="text-[11px] text-slate-400 leading-relaxed">
          Pulsa <span class="text-viceCyan font-semibold">"Nuevo Pin"</span> (o haz <kbd class="px-1 py-0.5 bg-white/10 rounded">Shift+Clic</kbd>) sobre cualquier zona para guardar su contexto o agruparlo en una rama.
        </p>
      </div>
    `;
    return;
  }

  const groupedMap = new Map();
  const ungrouped = [];
  filtered.forEach((m) => {
    const g = (m.group || '').trim();
    if (g) {
      if (!groupedMap.has(g)) groupedMap.set(g, []);
      groupedMap.get(g).push(m);
    } else {
      ungrouped.push(m);
    }
  });

  let html = '';

  groupedMap.forEach((items, groupName) => {
    const isCollapsed = state.collapsedGroups.has(groupName);
    const isHidden = state.hiddenGroups.has(groupName);
    const isLinked = state.linkedGroups.has(groupName);
    const safeGroupAttr = escapeHtml(groupName);

    html += `
      <div class="rounded-2xl bg-slateDark/65 border border-white/10 overflow-hidden ${isHidden ? 'opacity-60' : ''}">
        <div data-toggle-group="${safeGroupAttr}" class="group-header-toggle cursor-pointer px-3 py-2.5 bg-white/[0.04] hover:bg-white/[0.08] flex items-center justify-between gap-2 transition">
          <div class="flex items-center gap-2 min-w-0">
            <svg class="w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${isCollapsed ? '-rotate-90' : ''}" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
            </svg>
            <span class="text-xs shrink-0">📂</span>
            <span class="text-xs font-bold text-cyan-100 truncate" title="${safeGroupAttr}">${safeGroupAttr}</span>
            <span class="px-1.5 py-0.5 rounded-md bg-viceCyan/15 text-viceCyan text-[10px] font-mono font-bold shrink-0">${items.length}</span>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" data-add-group="${safeGroupAttr}" class="group-add-btn p-1 rounded-lg text-slate-400 hover:text-viceCyan hover:bg-viceCyan/15 transition text-xs font-bold" title="Añadir nuevo pin a esta rama">
              +
            </button>
            <button type="button" data-link-group="${safeGroupAttr}" class="group-link-btn p-1 rounded-lg transition text-[11px] ${isLinked ? 'bg-viceCyan/25 text-viceCyan' : 'text-slate-400 hover:text-white hover:bg-white/10'}" title="${isLinked ? 'Ocultar líneas entre ubicaciones' : 'Conectar ubicaciones con línea en el mapa'}">
              🔗
            </button>
            <button type="button" data-fit-group="${safeGroupAttr}" class="group-fit-btn p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition text-[11px]" title="Centrar mapa en toda esta rama">
              🎯
            </button>
            <button type="button" data-hide-group="${safeGroupAttr}" class="group-hide-btn p-1 rounded-lg transition text-[11px] ${isHidden ? 'bg-rose-500/20 text-rose-300' : 'text-slate-400 hover:text-white hover:bg-white/10'}" title="${isHidden ? 'Mostrar esta rama en el mapa' : 'Ocultar esta rama en el mapa'}">
              ${isHidden ? '🙈' : '👁️'}
            </button>
          </div>
        </div>
        ${isCollapsed ? '' : `
          <div class="p-2 pl-3">
            <div class="pl-2.5 border-l-2 border-viceCyan/35 space-y-2">
              ${items.map(m => buildSidebarCardHtml(m)).join('')}
            </div>
          </div>
        `}
      </div>
    `;
  });

  if (groupedMap.size > 0 && ungrouped.length > 0) {
    html += `
      <div class="flex items-center gap-2 pt-1 pb-0.5 px-1">
        <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Sin grupo (${ungrouped.length})</span>
        <div class="flex-1 h-[1px] bg-white/10"></div>
      </div>
    `;
  }

  html += ungrouped.map(m => buildSidebarCardHtml(m)).join('');
  list.innerHTML = html;

  list.querySelectorAll('.group-header-toggle').forEach((header) => {
    header.addEventListener('click', () => {
      const g = header.dataset.toggleGroup;
      if (state.collapsedGroups.has(g)) {
        state.collapsedGroups.delete(g);
      } else {
        state.collapsedGroups.add(g);
      }
      renderSidebarMarkers();
    });
  });

  list.querySelectorAll('.group-add-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (checkReadOnlyGuard()) return;
      const g = btn.dataset.addGroup;
      setActiveGroupForNewPin(g);
      setActiveTool('pin');
      if (window.innerWidth < 768) setSidebarOpen(false);
      showToast(`Haz clic en el mapa para añadir otro pin a "${g}"`, 'info');
    });
  });

  list.querySelectorAll('.group-link-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const g = btn.dataset.linkGroup;
      if (state.linkedGroups.has(g)) {
        state.linkedGroups.delete(g);
      } else {
        state.linkedGroups.add(g);
      }
      renderMarkersOnMap();
      renderSidebarMarkers();
    });
  });

  list.querySelectorAll('.group-fit-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (window.innerWidth < 768) setSidebarOpen(false);
      fitGroupOnMap(btn.dataset.fitGroup);
    });
  });

  list.querySelectorAll('.group-hide-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const g = btn.dataset.hideGroup;
      if (state.hiddenGroups.has(g)) {
        state.hiddenGroups.delete(g);
      } else {
        state.hiddenGroups.add(g);
      }
      renderMarkersOnMap();
      renderSidebarMarkers();
    });
  });

  list.querySelectorAll('.sidebar-pin-card').forEach((card) => {
    card.addEventListener('click', () => {
      const m = state.markers.find(item => item.id === card.dataset.id);
      if (!m) return;
      const grp = (m.group || '').trim();
      if (grp && state.hiddenGroups.has(grp)) {
        state.hiddenGroups.delete(grp);
        renderMarkersOnMap();
        renderSidebarMarkers();
      }
      if (window.innerWidth < 768) setSidebarOpen(false);
      map.flyTo([m.lat, m.lng], Math.max(map.getZoom(), 16), { duration: 0.7 });
      setTimeout(() => {
        const inst = markerInstances.get(m.id);
        if (inst) inst.openPopup();
      }, 720);
    });
  });

  list.querySelectorAll('.sidebar-complete-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      window.toggleInteriorStatusById(btn.dataset.completeId);
    });
  });

  list.querySelectorAll('.sidebar-delete-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      window.deletePinById(btn.dataset.deleteId);
    });
  });
}

function updateZoomHudAndLabels() {
  const z = map.getZoom();
  document.getElementById('hudZoom').textContent = `Zoom: ${z}`;
  document.getElementById('map').classList.toggle('hide-pin-labels', z < 15);
}

map.on('zoom viewreset', updateZoomHudAndLabels);

