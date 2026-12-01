// =========================================================================
// 5B. ONLINE CO-OP ROOMS (FIREBASE REALTIME DATABASE)
//     Presence, Tactical Live Pings, Activity Feed & Read-Only Mode
// =========================================================================
const pingsLayer = L.layerGroup().addTo(map);

const roomSync = (() => {
  let db = null;
  let markersRef = null;
  let fogRef = null;
  let presenceRef = null;
  let myPresenceRef = null;
  let pingsRef = null;
  let activityRef = null;
  let joinedAt = 0;

  function ensureDb() {
    if (db) return db;
    if (typeof firebase === 'undefined') {
      throw new Error('Firebase SDK no cargado');
    }
    if (!firebase.apps || firebase.apps.length === 0) {
      firebase.initializeApp(FIREBASE_CONFIG);
    }
    db = firebase.database();
    return db;
  }

  function sanitizeRoomId(raw) {
    return String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 36);
  }

  function parseRoomFromUrl() {
    try {
      const params = new URLSearchParams(window.location.search);
      const qRoom = params.get('room');
      const viewParam = params.get('view');
      let room = qRoom ? sanitizeRoomId(qRoom) : null;

      if (!room) {
        const hashMatch = window.location.hash.match(/#\/?room\/([a-zA-Z0-9_-]+)/i);
        if (hashMatch && hashMatch[1]) {
          room = sanitizeRoomId(hashMatch[1]);
        }
      }

      const isViewOnly = viewParam === '1' || viewParam === 'true' || window.location.hash.includes('view=1');
      return { roomId: room || null, isViewOnly };
    } catch {
      return { roomId: null, isViewOnly: false };
    }
  }

  function buildRoomUrl(roomId, viewOnly = false) {
    try {
      const url = new URL(window.location.href);
      url.hash = '';
      url.searchParams.set('room', roomId);
      if (viewOnly) {
        url.searchParams.set('view', '1');
      } else {
        url.searchParams.delete('view');
      }
      return url.toString();
    } catch {
      return `?room=${encodeURIComponent(roomId)}${viewOnly ? '&view=1' : ''}`;
    }
  }

  function updateBrowserUrl(roomId, viewOnly = false) {
    try {
      const url = new URL(window.location.href);
      url.hash = '';
      if (roomId) {
        url.searchParams.set('room', roomId);
        if (viewOnly) {
          url.searchParams.set('view', '1');
        } else {
          url.searchParams.delete('view');
        }
      } else {
        url.searchParams.delete('room');
        url.searchParams.delete('view');
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore in sandboxed/blob frames
    }
  }

  function renderPingVisual(lat, lng, nickname, color) {
    const safeName = escapeHtml(nickname || 'Explorador');
    const safeColor = color || '#06b6d4';
    const icon = L.divIcon({
      className: '',
      iconSize: [0, 0],
      iconAnchor: [0, 0],
      html: `
        <div class="tactical-ping-wrapper" style="--ping-color:${safeColor}">
          <div class="tactical-ping-wave"></div>
          <div class="tactical-ping-wave wave-2"></div>
          <div class="tactical-ping-core"></div>
          <div class="tactical-ping-tag">📡 ${safeName}</div>
        </div>
      `
    });
    const pingMarker = L.marker([lat, lng], { icon, interactive: false, zIndexOffset: 1500 }).addTo(pingsLayer);
    playPingSound();
    setTimeout(() => {
      pingsLayer.removeLayer(pingMarker);
    }, 5000);
  }

  function sendPing(latlng) {
    if (!latlng) return;
    const lat = Number(latlng.lat.toFixed(6));
    const lng = Number(latlng.lng.toFixed(6));
    renderPingVisual(lat, lng, state.nickname, state.userColor);

    if (state.roomId && pingsRef && !state.isViewOnly) {
      pingsRef.push({
        lat,
        lng,
        by: state.nickname,
        color: state.userColor,
        clientId: state.clientId,
        ts: Date.now()
      }).catch(() => {});
    } else if (!state.roomId) {
      showToast('📡 Ping local enviado (en una Sala Online lo verán tus amigos)', 'info');
    }
  }

  function logActivity(text) {
    if (!state.roomId || !activityRef || state.isViewOnly) return;
    activityRef.push({
      by: state.nickname,
      text,
      clientId: state.clientId,
      ts: Date.now()
    }).catch(() => {});
  }

  function updateOnlineUsersUI() {
    const count = Math.max(1, state.onlineUsers.length);
    const countBadge = document.getElementById('roomOnlineCountBadge');
    const listEl = document.getElementById('roomOnlineUsersList');

    if (countBadge) {
      countBadge.textContent = `${count} en sala`;
    }
    if (listEl) {
      if (state.onlineUsers.length === 0) {
        listEl.innerHTML = `<span class="text-[11px] text-slate-400">Conectando...</span>`;
      } else {
        listEl.innerHTML = state.onlineUsers.map((u) => {
          const isMe = u.clientId === state.clientId;
          return `
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] text-slate-100">
              <span class="w-2 h-2 rounded-full shrink-0" style="background:${escapeHtml(u.color || '#06b6d4')}"></span>
              <span class="font-semibold">${escapeHtml(u.name || 'Explorador')}</span>
              ${u.viewOnly ? '<span class="text-[10px] text-amber-300" title="Solo lectura">🔒</span>' : ''}
              ${isMe ? '<span class="text-[10px] text-slate-400">(tú)</span>' : ''}
            </span>
          `;
        }).join('');
      }
    }
    updateRoomUI();
  }

  function updateRoomUI() {
    const btn = document.getElementById('roomStatusBtn');
    const dot = document.getElementById('roomStatusDot');
    const label = document.getElementById('roomStatusLabel');
    const viewOnlyBanner = document.getElementById('viewOnlyBanner');
    const activePanel = document.getElementById('roomActivePanel');
    const joinForm = document.getElementById('roomJoinForm');
    const activeNameBadge = document.getElementById('roomActiveNameBadge');
    const inviteInput = document.getElementById('roomInviteLinkInput');
    const viewOnlyInput = document.getElementById('roomViewOnlyLinkInput');
    const editLinkContainer = document.getElementById('roomEditLinkContainer');
    const activeNickInput = document.getElementById('roomActiveNicknameInput');

    if (state.roomId) {
      const count = Math.max(1, state.onlineUsers.length);
      btn.classList.remove('bg-slatePanel/90', 'border-white/10', 'text-slate-200');
      btn.classList.add('bg-emerald-500/20', 'border-emerald-400/45', 'text-emerald-200');
      dot.textContent = state.isViewOnly ? '🔒' : '🟢';
      label.textContent = `Sala: ${state.roomId} · ${count}`;

      viewOnlyBanner.classList.toggle('hidden', !state.isViewOnly);
      activePanel.classList.remove('hidden');
      joinForm.classList.add('hidden');
      activeNameBadge.textContent = state.roomId;
      inviteInput.value = buildRoomUrl(state.roomId, false);
      viewOnlyInput.value = buildRoomUrl(state.roomId, true);
      editLinkContainer.classList.toggle('hidden', state.isViewOnly);
      if (activeNickInput && document.activeElement !== activeNickInput) {
        activeNickInput.value = state.nickname;
      }
    } else {
      btn.classList.add('bg-slatePanel/90', 'border-white/10', 'text-slate-200');
      btn.classList.remove('bg-emerald-500/20', 'border-emerald-400/45', 'text-emerald-200');
      dot.textContent = '🌐';
      label.textContent = 'Sala Online';

      viewOnlyBanner.classList.add('hidden');
      activePanel.classList.add('hidden');
      joinForm.classList.remove('hidden');
    }
  }

  function detachListeners() {
    if (markersRef) markersRef.off();
    if (fogRef) fogRef.off();
    if (presenceRef) presenceRef.off();
    if (pingsRef) pingsRef.off();
    if (activityRef) activityRef.off();
    if (myPresenceRef) {
      myPresenceRef.remove().catch(() => {});
    }
    markersRef = null;
    fogRef = null;
    presenceRef = null;
    myPresenceRef = null;
    pingsRef = null;
    activityRef = null;
    state.onlineUsers = [];
  }

  async function joinRoom(rawRoomId, options = {}) {
    const { seedLocalIfEmpty = false, viewOnly = false } = options;
    const roomId = sanitizeRoomId(rawRoomId);
    if (!roomId) {
      showToast('Escribe un nombre válido para la sala', 'error');
      return false;
    }

    try {
      const database = ensureDb();
      detachListeners();

      state.roomId = roomId;
      state.roomConnected = true;
      state.isViewOnly = Boolean(viewOnly);
      state.pendingFogBatch = [];
      joinedAt = Date.now();

      updateBrowserUrl(roomId, state.isViewOnly);
      updateRoomUI();

      const basePath = `rooms/${roomId}`;
      markersRef = database.ref(`${basePath}/markers`);
      fogRef = database.ref(`${basePath}/fogStrokes`);
      presenceRef = database.ref(`${basePath}/presence`);
      myPresenceRef = presenceRef.child(state.clientId);
      pingsRef = database.ref(`${basePath}/pings`);
      activityRef = database.ref(`${basePath}/activity`);

      myPresenceRef.onDisconnect().remove();
      myPresenceRef.set({
        clientId: state.clientId,
        name: state.nickname,
        color: state.userColor,
        viewOnly: state.isViewOnly,
        ts: Date.now()
      }).catch(() => {});

      if (seedLocalIfEmpty && !state.isViewOnly) {
        const snap = await database.ref(basePath).once('value');
        const val = snap.val();
        const hasRemoteMarkers = val && val.markers && Object.keys(val.markers).length > 0;
        const hasRemoteFog = val && val.fogStrokes && Object.keys(val.fogStrokes).length > 0;

        if (!hasRemoteMarkers && !hasRemoteFog) {
          const localPins = migrateMarkers(safeLoadArray(PINS_STORAGE_KEY));
          const localFog = safeLoadArray(FOG_STROKES_KEY);
          const markerObj = {};
          localPins.forEach((p) => {
            if (p && p.id) markerObj[p.id] = p;
          });
          if (Object.keys(markerObj).length > 0) {
            await markersRef.set(markerObj);
          }
          if (localFog.length > 0) {
            await fogRef.set({ initial: localFog });
          }
        }
      }

      markersRef.on('value', (snap) => {
        const raw = snap.val();
        const list = raw ? Object.values(raw).filter(Boolean) : [];
        list.sort((a, b) => (b.updatedAt || b.createdTs || 0) - (a.updatedAt || a.createdTs || 0));
        state.markers = migrateMarkers(list);
        renderMarkersOnMap();
        renderSidebarMarkers();
      });

      fogRef.on('value', (snap) => {
        const raw = snap.val();
        const flat = [];
        if (Array.isArray(raw)) {
          raw.forEach((item) => {
            if (item) flat.push(item);
          });
        } else if (raw && typeof raw === 'object') {
          Object.keys(raw).sort().forEach((k) => {
            const entry = raw[k];
            if (Array.isArray(entry)) {
              entry.forEach((s) => {
                if (s) flat.push(s);
              });
            } else if (entry && typeof entry === 'object' && typeof entry.lat === 'number') {
              flat.push(entry);
            }
          });
        }
        state.fogStrokes = flat;
        fogController.setStrokes(state.fogStrokes);
      });

      presenceRef.on('value', (snap) => {
        const raw = snap.val();
        state.onlineUsers = raw ? Object.values(raw).filter(Boolean) : [];
        updateOnlineUsersUI();
      });

      pingsRef.limitToLast(10).on('child_added', (snap) => {
        const p = snap.val();
        if (!p || p.clientId === state.clientId) return;
        if (!p.ts || p.ts < joinedAt - 1500) return;
        if (typeof p.lat === 'number' && typeof p.lng === 'number') {
          renderPingVisual(p.lat, p.lng, p.by, p.color);
        }
      });

      activityRef.limitToLast(10).on('child_added', (snap) => {
        const act = snap.val();
        if (!act || act.clientId === state.clientId) return;
        if (!act.ts || act.ts < joinedAt - 1500) return;
        showToast(`👤 ${act.by || 'Amigo'} ${act.text}`, 'info');
      });

      if (state.isViewOnly) {
        setActiveTool('pan');
        showToast(`🔒 Conectado a "${roomId}" en Modo Solo Lectura`, 'info');
      } else {
        showToast(`🟢 Conectado a la sala "${roomId}" en vivo`, 'success');
      }
      return true;
    } catch (err) {
      console.error('Firebase joinRoom error:', err);
      showToast('No se pudo conectar a Firebase. Revisa tus reglas o conexión.', 'error');
      return false;
    }
  }

  function leaveRoom() {
    detachListeners();
    state.roomId = null;
    state.roomConnected = false;
    state.isViewOnly = false;
    state.pendingFogBatch = [];
    updateBrowserUrl(null, false);

    state.markers = migrateMarkers(safeLoadArray(PINS_STORAGE_KEY));
    state.fogStrokes = safeLoadArray(FOG_STROKES_KEY);
    fogController.setStrokes(state.fogStrokes);
    renderMarkersOnMap();
    renderSidebarMarkers();
    updateRoomUI();
    showToast('Has vuelto a tu mapa local', 'info');
  }

  function updateNickname(nextName) {
    const clean = String(nextName || '').trim().slice(0, 20);
    if (!clean) return;
    state.nickname = clean;
    localStorage.setItem('leonida_coop_nickname', clean);
    if (myPresenceRef) {
      myPresenceRef.update({ name: clean }).catch(() => {});
    }
  }

  function upsertMarker(marker) {
    if (!state.roomId || !markersRef || state.isViewOnly) return;
    markersRef.child(marker.id).set(marker).catch(() => {});
  }

  function deleteMarker(id) {
    if (!state.roomId || !markersRef || state.isViewOnly) return;
    markersRef.child(id).remove().catch(() => {});
  }

  function replaceAllMarkers(markersArr) {
    if (!state.roomId || !markersRef || state.isViewOnly) return;
    const obj = {};
    markersArr.forEach((m) => {
      if (m && m.id) obj[m.id] = m;
    });
    markersRef.set(obj).catch(() => {});
  }

  function flushPendingFogBatch() {
    if (!state.roomId || !fogRef || state.isViewOnly) return;
    if (!state.pendingFogBatch || state.pendingFogBatch.length === 0) return;
    const batch = state.pendingFogBatch.splice(0, state.pendingFogBatch.length);
    fogRef.push(batch).catch(() => {});
  }

  function replaceAllFogStrokes(strokesArr) {
    if (!state.roomId || !fogRef || state.isViewOnly) return;
    state.pendingFogBatch = [];
    if (!strokesArr || strokesArr.length === 0) {
      fogRef.remove().catch(() => {});
    } else {
      fogRef.set({ initial: strokesArr }).catch(() => {});
    }
  }

  return {
    parseRoomFromUrl,
    joinRoom,
    leaveRoom,
    updateRoomUI,
    updateNickname,
    sendPing,
    logActivity,
    upsertMarker,
    deleteMarker,
    replaceAllMarkers,
    flushPendingFogBatch,
    replaceAllFogStrokes
  };
})();

// Room Modal Event Listeners
const roomModal = document.getElementById('roomModal');
const roomNameInput = document.getElementById('roomNameInput');
const roomNicknameInput = document.getElementById('roomNicknameInput');
const roomActiveNicknameInput = document.getElementById('roomActiveNicknameInput');
const roomSeedLocalCheckbox = document.getElementById('roomSeedLocalCheckbox');

function openRoomModal() {
  roomNicknameInput.value = state.nickname;
  roomActiveNicknameInput.value = state.nickname;
  roomSync.updateRoomUI();
  roomModal.classList.remove('hidden');
  if (!state.roomId) {
    setTimeout(() => roomNameInput.focus(), 50);
  }
}

document.getElementById('roomStatusBtn').addEventListener('click', openRoomModal);
document.getElementById('closeRoomModalBtn').addEventListener('click', () => roomModal.classList.add('hidden'));
document.getElementById('cancelRoomModalBtn').addEventListener('click', () => roomModal.classList.add('hidden'));
document.getElementById('doneRoomModalBtn').addEventListener('click', () => roomModal.classList.add('hidden'));

document.getElementById('randomRoomNameBtn').addEventListener('click', () => {
  const words = ['vice', 'leonida', 'keys', 'kelly', 'grassrivers', 'gellhorn'];
  const pick = words[Math.floor(Math.random() * words.length)];
  const num = Math.floor(1000 + Math.random() * 9000);
  roomNameInput.value = `${pick}-${num}`;
});

document.getElementById('roomJoinForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const nick = roomNicknameInput.value.trim();
  if (nick) roomSync.updateNickname(nick);

  const rawName = roomNameInput.value.trim();
  const ok = await roomSync.joinRoom(rawName, {
    seedLocalIfEmpty: roomSeedLocalCheckbox.checked,
    viewOnly: false
  });
  if (ok) {
    roomSync.updateRoomUI();
  }
});

document.getElementById('saveActiveNicknameBtn').addEventListener('click', () => {
  const next = roomActiveNicknameInput.value.trim();
  if (!next) return;
  roomSync.updateNickname(next);
  showToast(`Apodo actualizado a "${next}"`, 'success');
});

document.getElementById('copyRoomLinkBtn').addEventListener('click', () => {
  const val = document.getElementById('roomInviteLinkInput').value;
  if (copyTextToClipboard(val)) {
    showToast('📋 Enlace colaborativo copiado', 'success');
  } else {
    showToast('Selecciona y copia el enlace manualmente', 'info');
  }
});

document.getElementById('copyViewOnlyLinkBtn').addEventListener('click', () => {
  const val = document.getElementById('roomViewOnlyLinkInput').value;
  if (copyTextToClipboard(val)) {
    showToast('🔒 Enlace de Solo Lectura copiado', 'success');
  } else {
    showToast('Selecciona y copia el enlace manualmente', 'info');
  }
});

document.getElementById('leaveRoomBtn').addEventListener('click', () => {
  roomSync.leaveRoom();
  roomModal.classList.add('hidden');
});

