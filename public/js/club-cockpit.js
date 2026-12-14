/* RunCrew — Cockpit Live PC, Blocs VMA à chaud, Talkie-Walkie Groupe/Privé & Bilans
   Chargé en defer après /js/club.js. Zéro onclick inline (CSP strict). */
(() => {
  'use strict';
  const B = window.rcClubBridge;
  if (!B) return;

  const { db, auth, rtdb, storage, $, esc, showToast, copyText, openModal, closeModal } = B;

  const RUNNER_COLORS = ['#FF5500', '#00C2FF', '#22C55E', '#F59E0B', '#A855F7', '#EC4899', '#14B8A6', '#EAB308'];

  const CATEGORY_META = {
    warmup:     { icon: '🔥', label: 'Échauffement / Cardio' },
    run_zone:   { icon: '🏃', label: 'Course Zone VMA' },
    interval:   { icon: '⚡', label: 'Fractionné' },
    recovery:   { icon: '🧘', label: 'Récupération' },
    strength:   { icon: '💪', label: 'Renfo musculaire' },
    stretching: { icon: '🤸', label: 'Étirements' },
    free:       { icon: '🔓', label: 'Libre' }
  };

  const ZONE_META = {
    Z1:   { label: 'Z1 · Récup (<65% VMA)', minPct: 50, maxPct: 65 },
    Z2:   { label: 'Z2 · Cardio (65–75% VMA)', minPct: 65, maxPct: 75 },
    Z3:   { label: 'Z3 · Tempo (75–85% VMA)', minPct: 75, maxPct: 85 },
    Z4:   { label: 'Z4 · Seuil (85–92% VMA)', minPct: 85, maxPct: 92 },
    Z5:   { label: 'Z5 · VMA (92–105% VMA)', minPct: 92, maxPct: 105 },
    Z6:   { label: 'Z6 · Sprint (>105% VMA)', minPct: 105, maxPct: 130 },
    NONE: { label: 'Allure libre', minPct: 0, maxPct: 0 }
  };

  const PRESETS = {
    seance_2h: [
      { category: 'warmup', title: 'Échauffement cardio progressif', durationMin: 20, targetZone: 'Z2', targetGroup: 'ALL', instructions: 'Départ souple en aisance respiratoire, cadence régulière.' },
      { category: 'run_zone', title: 'Bloc course endurance / seuil VMA', durationMin: 40, targetZone: 'Z4', targetGroup: 'ALL', instructions: 'Maintenez votre zone cible VMA sans vous mettre dans le rouge.' },
      { category: 'recovery', title: 'Récupération active', durationMin: 15, targetZone: 'Z1', targetGroup: 'ALL', instructions: 'Trot très lent, respiration profonde et hydratation.' },
      { category: 'strength', title: 'Renforcement musculaire fin de séance', durationMin: 20, targetZone: 'NONE', targetGroup: 'ALL', instructions: 'Sur place : gainage planche 3×45s, squats, fentes et étirements.' }
    ],
    vma_3030: [
      { category: 'warmup', title: 'Échauffement footing + gammes', durationMin: 15, targetZone: 'Z2', targetGroup: 'ALL', instructions: 'Footing léger puis quelques accélérations progressives.' },
      { category: 'interval', title: 'Fractionné 10×30/30 VMA', durationMin: 10, targetZone: 'Z5', series: 10, effortSec: 30, recoverySec: 30, targetGroup: 'ALL', instructions: '30 secondes dynamiques à 100% VMA, 30 secondes trot lent.' },
      { category: 'stretching', title: 'Retour au calme', durationMin: 10, targetZone: 'Z1', targetGroup: 'ALL', instructions: 'Marche et étirements doux des mollets et ischios.' }
    ],
    seuil: [
      { category: 'warmup', title: 'Échauffement Z2', durationMin: 15, targetZone: 'Z2', targetGroup: 'ALL', instructions: 'Mise en route tranquille.' },
      { category: 'run_zone', title: 'Bloc Seuil continu', durationMin: 25, targetZone: 'Z4', targetGroup: 'ALL', instructions: 'Allure soutenue et régulière, respiration contrôlée.' },
      { category: 'recovery', title: 'Récupération active', durationMin: 10, targetZone: 'Z1', targetGroup: 'ALL', instructions: 'Relâchez les bras et récupérez.' }
    ],
    libre: []
  };

  // ─── État du Cockpit PC ───
  let ctx = {
    clubId: '',
    clubName: 'RunCrew',
    structureKind: 'club',
    sessionCode: '',
    groupName: 'Groupe principal',
    coachName: 'Coach',
    maxRunners: 50,
    accentColor: '#FF5500',
    role: 'owner'
  };

  let blockQueue = [];
  let activeCode = null;
  let sessionRef = null;
  let sessionData = null;
  let blockSeq = 0;
  let currentFilter = 'all';
  let targetedRunnerId = null;
  let targetedRunnerName = '';

  let chronoInterval = null;
  let sessionRunningSince = null;
  let sessionElapsedSec = 0;
  let hasStartedOnce = false;
  let blockRemainingSec = null;
  let lastBlockSeqTracked = 0;

  // Carte Leaflet (4 styles couleurs + tracés GPS + zoom + suivi auto)
  let map = null;
  let activeTileLayers = [];
  let currentMapStyle = 'color';
  let runnerMarkers = {};
  let runnerTrails = {};
  let followedRunnerId = null;
  let mapAutoFitted = false;

  // Push-to-Talk micro PC
  let mediaRecorder = null;
  let audioChunks = [];
  let pttStream = null;
  let pttStartedAt = 0;
  let pttTimerId = null;
  let isRecording = false;
  let spaceHeld = false;

  function uid() {
    return auth.currentUser ? auth.currentUser.uid : null;
  }

  function makeId() {
    return 'blk_' + Math.random().toString(36).slice(2, 9);
  }

  function formatMMSS(totalSec) {
    const s = Math.max(0, Math.floor(totalSec || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
  }

  function formatPaceFromSpeed(speedKmh) {
    if (!speedKmh || speedKmh < 0.8) return '--:--';
    const minPerKm = 60 / speedKmh;
    const m = Math.floor(minPerKm);
    const s = Math.round((minPerKm - m) * 60);
    if (m >= 30) return '--:--';
    return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function logCockpitEvent(text) {
    const el = $('cockpitEventLog');
    if (!el) return;
    const now = new Date();
    const hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    const span = document.createElement('span');
    span.textContent = `[${hm}] ${text}`;
    el.prepend(span);
    while (el.children.length > 4) el.removeChild(el.lastChild);
  }

  // ─── File de blocs & Presets ───
  function loadBlockPreset(presetKey) {
    const src = PRESETS[presetKey] || [];
    blockQueue = src.map((b) => ({ id: makeId(), ...b }));
    renderBlockQueue();
    renderLiveBlocksRow();
    showToast(blockQueue.length ? `Modèle chargé (${blockQueue.length} blocs).` : 'Séance libre sélectionnée.');
  }

  function blockSummaryLine(b) {
    const parts = [];
    if (b.category === 'interval') {
      parts.push(`${b.series || 10}×${b.effortSec || 30}s/${b.recoverySec || 30}s`);
    } else {
      parts.push(`${b.durationMin || 20} min`);
    }
    if (b.targetZone && b.targetZone !== 'NONE' && ZONE_META[b.targetZone]) {
      parts.push(ZONE_META[b.targetZone].label);
    } else if (b.category === 'strength') {
      parts.push('Sur place · sans contrainte GPS');
    }
    if (b.targetGroup && b.targetGroup !== 'ALL') {
      parts.push(`Groupe ${b.targetGroup}`);
    }
    return parts.join(' · ');
  }

  function renderBlockQueue() {
    const container = $('cockpitQueueList');
    const countEl = $('cockpitQueueCount');
    if (countEl) countEl.textContent = String(blockQueue.length);
    if (!container) return;
    if (blockQueue.length === 0) {
      container.innerHTML = '<div class="empty-state" style="padding:14px">Aucun bloc préparé (séance libre). Choisissez un modèle 1 clic ou ajoutez vos propres blocs (Cardio, Zone VMA, Fractionné, Renfo…).</div>';
      return;
    }
    container.innerHTML = '';
    blockQueue.forEach((b, idx) => {
      const cat = CATEGORY_META[b.category] || CATEGORY_META.free;
      const item = document.createElement('div');
      item.className = 'queue-block-item';
      item.innerHTML = `
        <div class="queue-block-meta">
          <span class="block-cat-tag cat-${esc(b.category)}">${idx + 1}. ${cat.icon} ${esc(cat.label)}</span>
          <strong>${esc(b.title)}</strong>
          <span style="color:var(--text-2);font-size:0.82rem">${esc(blockSummaryLine(b))}</span>
        </div>
        <button type="button" class="btn btn-danger btn-xs" data-remove-block="${esc(b.id)}">Retirer</button>
      `;
      item.querySelector('[data-remove-block]').addEventListener('click', () => {
        blockQueue = blockQueue.filter((x) => x.id !== b.id);
        renderBlockQueue();
        renderLiveBlocksRow();
      });
      container.appendChild(item);
    });
  }

  function renderLiveBlocksRow() {
    const row = $('cockpitLiveBlocksRow');
    if (!row) return;
    const activeId = sessionData && sessionData.activeBlock ? sessionData.activeBlock.blockId : null;
    row.innerHTML = '';

    const items = blockQueue.length ? blockQueue : PRESETS.seance_2h.map((b, i) => ({ id: 'quick_' + i, ...b }));
    items.forEach((b) => {
      const cat = CATEGORY_META[b.category] || CATEGORY_META.free;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hot-block-btn' + (activeId === b.id ? ' is-current' : '');
      const dur = b.category === 'interval'
        ? `${b.series || 10}×${b.effortSec || 30}/${b.recoverySec || 30}`
        : `${b.durationMin || 20}m`;
      const zTag = b.targetZone && b.targetZone !== 'NONE' ? ` · ${b.targetZone}` : '';
      btn.innerHTML = `<span>${cat.icon}</span><strong>${esc(b.title)}</strong><span style="color:var(--muted)">(${esc(dur + zTag)})</span>`;
      btn.addEventListener('click', () => pushBlockLive(b));
      row.appendChild(btn);
    });
  }

  function openBlockBuilderModal() {
    const pushBtn = $('btnPushBlockNow');
    if (pushBtn) pushBtn.style.display = activeCode ? 'inline-flex' : 'none';
    syncBlockBuilderFields();
    openModal('modalBlockBuilder');
  }

  function syncBlockBuilderFields() {
    const cat = $('blkCategory') ? $('blkCategory').value : 'run_zone';
    const isInterval = cat === 'interval';
    const isStationary = cat === 'strength' || cat === 'stretching';
    if ($('blkIntervalsRow')) $('blkIntervalsRow').style.display = isInterval ? 'grid' : 'none';
    if ($('blkZoneWrap')) $('blkZoneWrap').style.display = isStationary ? 'none' : 'block';
    if (isStationary && $('blkZone')) $('blkZone').value = 'NONE';
    if (!isStationary && $('blkZone') && $('blkZone').value === 'NONE') {
      $('blkZone').value = cat === 'warmup' ? 'Z2' : (cat === 'recovery' ? 'Z1' : (cat === 'interval' ? 'Z5' : 'Z4'));
    }
  }

  if ($('blkCategory')) {
    $('blkCategory').addEventListener('change', syncBlockBuilderFields);
  }

  function readBlockForm() {
    const category = $('blkCategory').value;
    const title = ($('blkTitle').value || '').trim() || (CATEGORY_META[category] ? CATEGORY_META[category].label : 'Bloc');
    const durationMin = Math.max(1, Math.min(240, parseInt($('blkDurationMin').value, 10) || 20));
    const targetZone = (category === 'strength' || category === 'stretching') ? 'NONE' : ($('blkZone').value || 'NONE');
    const targetGroup = $('blkTargetGroup').value || 'ALL';
    const instructions = ($('blkInstructions').value || '').trim().slice(0, 160);
    const blk = {
      id: makeId(),
      category,
      title,
      durationMin,
      targetZone,
      targetGroup,
      instructions
    };
    if (category === 'interval') {
      blk.series = Math.max(1, Math.min(60, parseInt($('blkSeries').value, 10) || 10));
      blk.effortSec = Math.max(5, Math.min(1200, parseInt($('blkEffortSec').value, 10) || 30));
      blk.recoverySec = Math.max(5, Math.min(600, parseInt($('blkRecoverySec').value, 10) || 30));
      blk.durationMin = Math.max(1, Math.ceil((blk.series * (blk.effortSec + blk.recoverySec)) / 60));
    }
    return blk;
  }

  if ($('blockBuilderForm')) {
    $('blockBuilderForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const blk = readBlockForm();
      blockQueue.push(blk);
      renderBlockQueue();
      renderLiveBlocksRow();
      closeModal('modalBlockBuilder');
      $('blockBuilderForm').reset();
      showToast(`Bloc « ${blk.title} » ajouté à la file.`);
    });
  }

  async function submitAndPushBlockNow() {
    const blk = readBlockForm();
    blockQueue.push(blk);
    renderBlockQueue();
    renderLiveBlocksRow();
    closeModal('modalBlockBuilder');
    $('blockBuilderForm').reset();
    await pushBlockLive(blk);
  }

  function blockToRtdbPayload(b, seqNum, startRunning) {
    const zm = ZONE_META[b.targetZone || 'NONE'] || ZONE_META.NONE;
    const durationSec = b.category === 'interval'
      ? ((b.series || 10) * ((b.effortSec || 30) + (b.recoverySec || 30)))
      : ((b.durationMin || 20) * 60);
    return {
      seq: seqNum,
      blockId: b.id || makeId(),
      category: b.category || 'run_zone',
      title: String(b.title || 'Bloc').slice(0, 80),
      durationSec,
      targetZone: b.targetZone || 'NONE',
      vmaMinPct: zm.minPct,
      vmaMaxPct: zm.maxPct,
      series: b.category === 'interval' ? (b.series || 10) : 1,
      effortSec: b.category === 'interval' ? (b.effortSec || 30) : durationSec,
      recoverySec: b.category === 'interval' ? (b.recoverySec || 30) : 0,
      targetGroup: b.targetGroup || 'ALL',
      instructions: String(b.instructions || '').slice(0, 160),
      startedAt: startRunning ? firebase.database.ServerValue.TIMESTAMP : 0
    };
  }

  async function pushBlockLive(b) {
    if (!activeCode || !rtdb) return;
    const isRunning = sessionData && sessionData.isRunning === true;
    blockSeq = Math.max(blockSeq, (sessionData && sessionData.activeBlock && sessionData.activeBlock.seq) || 0) + 1;
    const payload = blockToRtdbPayload(b, blockSeq, isRunning);
    blockRemainingSec = payload.durationSec;
    lastBlockSeqTracked = blockSeq;
    try {
      await rtdb.ref(`coachSessions/${activeCode}/activeBlock`).set(payload);
      if (isRunning) {
        showToast(`⚡ Bloc lancé en direct : ${b.title}`);
        logCockpitEvent(`Bloc lancé → ${b.title} (${blockSummaryLine(b)})`);
      } else {
        showToast(`📋 Bloc prêt (en attente de votre DÉPART) : ${b.title}`);
        logCockpitEvent(`Bloc préparé (pause) → ${b.title}`);
      }
    } catch (err) {
      showToast('Erreur envoi du bloc : ' + err.message, true);
    }
  }

  // ─── Carte Leaflet multi-styles en couleurs + Zoom + Plein écran + Tracés live (0 €) ───
  function buildTileLayersForStyle(style) {
    if (!window.L) return [];
    switch (style) {
      case 'satellite':
        return [
          L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19 }),
          L.tileLayer('https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, opacity: 0.85 })
        ];
      case 'topo':
        return [
          L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', { maxZoom: 17 })
        ];
      case 'dark':
        return [
          L.tileLayer('https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18 }),
          L.tileLayer('https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18, opacity: 0.85 })
        ];
      case 'color':
      default:
        return [
          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 })
        ];
    }
  }

  function applyMapStyle(style) {
    currentMapStyle = style || 'color';
    document.querySelectorAll('.map-style-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.mapstyle === currentMapStyle);
    });
    if (!map) return;
    activeTileLayers.forEach((l) => map.removeLayer(l));
    activeTileLayers = buildTileLayersForStyle(currentMapStyle);
    activeTileLayers.forEach((l) => l.addTo(map));
  }

  function setCockpitMapStyle(style) {
    ensureMap();
    applyMapStyle(style);
  }

  function ensureMap() {
    if (map || !window.L || !$('cockpitMap')) return;
    map = L.map('cockpitMap', {
      zoomControl: false,
      scrollWheelZoom: true,
      doubleClickZoom: true,
      touchZoom: true,
      attributionControl: false
    }).setView([43.45, 6.73], 14);
    applyMapStyle(currentMapStyle);
    map.on('dragstart', () => {
      if (followedRunnerId) stopCockpitFollow();
    });
  }

  function cockpitZoomIn() {
    ensureMap();
    if (map) map.zoomIn();
  }

  function cockpitZoomOut() {
    ensureMap();
    if (map) map.zoomOut();
  }

  function cockpitToggleFullscreen() {
    const wrap = $('cockpitMapWrap');
    if (!wrap) return;
    if (!document.fullscreenElement) {
      if (wrap.requestFullscreen) wrap.requestFullscreen().catch(() => {});
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    setTimeout(() => { if (map) map.invalidateSize(); }, 250);
  }

  document.addEventListener('fullscreenchange', () => {
    setTimeout(() => { if (map) map.invalidateSize(); }, 180);
  });

  function stopCockpitFollow() {
    followedRunnerId = null;
    if ($('cockpitFollowPill')) $('cockpitFollowPill').style.display = 'none';
  }

  function updateMapRunners(runners) {
    ensureMap();
    if (!map) return;

    const seen = new Set();
    const validLatLngs = [];

    runners.forEach((r) => {
      if (!r.lat || !r.lng || (Math.abs(r.lat) < 0.001 && Math.abs(r.lng) < 0.001)) return;
      seen.add(r.id);
      const pos = [r.lat, r.lng];
      validLatLngs.push(pos);
      const color = RUNNER_COLORS[(r.colorIndex || 0) % RUNNER_COLORS.length];
      const initial = (r.name || 'C').trim().charAt(0).toUpperCase();
      const spd = (Number(r.speed) || 0).toFixed(1);
      const pace = formatPaceFromSpeed(Number(r.speed) || 0);
      const label = `${r.name || 'Coureur'} · ${spd} km/h (${pace}/km)`;

      if (!runnerMarkers[r.id]) {
        const icon = L.divIcon({
          className: '',
          html: `<div class="leaflet-marker-runner" style="background:${color}">${esc(initial)}</div>`,
          iconSize: [34, 34],
          iconAnchor: [17, 17]
        });
        const m = L.marker(pos, { icon }).addTo(map);
        m.bindTooltip(label, { permanent: true, direction: 'top', offset: [0, -16] });
        m.on('click', () => targetRunner(r.id, r.name));
        runnerMarkers[r.id] = m;
        runnerTrails[r.id] = L.polyline([pos], { color, weight: 4, opacity: 0.85 }).addTo(map);
      } else {
        runnerMarkers[r.id].setLatLng(pos);
        runnerMarkers[r.id].setTooltipContent(label);
        if (runnerTrails[r.id]) {
          const pts = runnerTrails[r.id].getLatLngs();
          const last = pts.length ? pts[pts.length - 1] : null;
          if (!last || Math.abs(last.lat - pos[0]) > 0.00001 || Math.abs(last.lng - pos[1]) > 0.00001) {
            runnerTrails[r.id].addLatLng(pos);
            if (pts.length > 400) {
              pts.shift();
              runnerTrails[r.id].setLatLngs(pts);
            }
          }
        }
      }

      if (followedRunnerId === r.id) {
        map.panTo(pos, { animate: true, duration: 0.5 });
      }
    });

    Object.keys(runnerMarkers).forEach((id) => {
      if (!seen.has(id)) {
        map.removeLayer(runnerMarkers[id]);
        delete runnerMarkers[id];
        if (runnerTrails[id]) {
          map.removeLayer(runnerTrails[id]);
          delete runnerTrails[id];
        }
      }
    });

    const hint = $('cockpitMapHint');
    if (hint) {
      hint.style.display = validLatLngs.length ? 'none' : 'block';
    }
    if (!mapAutoFitted && validLatLngs.length > 0) {
      mapAutoFitted = true;
      if (validLatLngs.length === 1) {
        map.setView(validLatLngs[0], 16);
      } else {
        map.fitBounds(L.latLngBounds(validLatLngs).pad(0.25), { maxZoom: 16 });
      }
    }
  }

  function cockpitFitBounds() {
    stopCockpitFollow();
    if (!map) return;
    const pts = Object.values(runnerMarkers).map((m) => m.getLatLng());
    if (pts.length === 0) {
      showToast('Aucune position GPS reçue pour le moment.');
      return;
    }
    if (pts.length === 1) map.setView(pts[0], 16);
    else map.fitBounds(L.latLngBounds(pts).pad(0.25), { maxZoom: 17 });
  }

  function focusRunnerOnMap(runnerId, runnerName) {
    if (!map || !runnerMarkers[runnerId]) {
      showToast('Position GPS de ce coureur non encore reçue.');
      return;
    }
    followedRunnerId = runnerId;
    if ($('cockpitFollowName')) $('cockpitFollowName').textContent = runnerName || 'Coureur';
    if ($('cockpitFollowPill')) $('cockpitFollowPill').style.display = 'flex';
    map.setView(runnerMarkers[runnerId].getLatLng(), Math.max(map.getZoom(), 16), { animate: true });
  }

  // ─── Sélecteur de Groupe / Code Séance (zéro confusion entre code club global et code groupe) ───
  let selectedGroupCode = '';
  let selectedGroupLabel = '';

  function rebuildGroupSelector() {
    const sel = $('cockpitGroupSelect');
    const wrap = $('cockpitGroupSelectorWrap');
    const options = [];
    const seen = new Set();

    // 1. Groupes individuels des entraîneurs en premier (ex. LES TRAILEURS · TONYCHOPPER)
    if (Array.isArray(ctx.coaches)) {
      ctx.coaches.forEach((c) => {
        const clean = (c.sessionCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (clean.length >= 4 && !seen.has(clean)) {
          seen.add(clean);
          options.push({
            code: clean,
            group: c.groupName || 'Groupe',
            label: `${c.groupName || 'Groupe'} (${c.name}) — ${clean}`
          });
        }
      });
    }

    // 2. Code global du club / coach
    const clubCode = (ctx.sessionCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clubCode.length >= 4 && !seen.has(clubCode)) {
      seen.add(clubCode);
      options.push({
        code: clubCode,
        group: ctx.role === 'coach' ? (ctx.groupName || 'Mon groupe') : 'Club global',
        label: ctx.role === 'coach'
          ? `${ctx.groupName || 'Mon groupe'} — ${clubCode}`
          : `Club global (${ctx.clubName}) — ${clubCode}`
      });
    }

    if (sel) {
      sel.innerHTML = '';
      options.forEach((o) => {
        const opt = document.createElement('option');
        opt.value = o.code;
        opt.dataset.group = o.group;
        opt.textContent = o.label;
        sel.appendChild(opt);
      });
      if (options.length > 0) {
        const keep = options.find((o) => o.code === selectedGroupCode);
        const picked = keep || options[0];
        selectedGroupCode = picked.code;
        selectedGroupLabel = picked.group;
        sel.value = picked.code;
      }
    }
    if (wrap) {
      wrap.style.display = options.length > 0 ? 'flex' : 'none';
    }
    if ($('cockpitSetupCode')) $('cockpitSetupCode').textContent = resolveCode();
    if ($('cockpitSetupGroupHint')) {
      $('cockpitSetupGroupHint').textContent = selectedGroupLabel ? `Groupe : ${selectedGroupLabel}` : '';
    }
  }

  if ($('cockpitGroupSelect')) {
    $('cockpitGroupSelect').addEventListener('change', () => {
      const sel = $('cockpitGroupSelect');
      const opt = sel.options[sel.selectedIndex];
      selectedGroupCode = sel.value || '';
      selectedGroupLabel = (opt && opt.dataset && opt.dataset.group) || '';
      if ($('cockpitSetupCode')) $('cockpitSetupCode').textContent = resolveCode();
      if ($('cockpitSetupGroupHint')) {
        $('cockpitSetupGroupHint').textContent = selectedGroupLabel ? `Groupe : ${selectedGroupLabel}` : '';
      }
    });
  }

  // ─── Démarrage / Reprise / Écoute RTDB ───
  function resolveCode() {
    const picked = (selectedGroupCode || ctx.sessionCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (picked.length >= 4 && picked.length <= 12) return picked;
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = 'RC';
    for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  function minimizeCockpitView() {
    if ($('cockpitLiveView')) $('cockpitLiveView').style.display = 'none';
    document.body.classList.remove('cockpit-fullscreen-lock');
    if (activeCode && $('cockpitMinimizedBanner')) {
      $('cockpitMiniCode').textContent = activeCode;
      $('cockpitMinimizedBanner').style.display = 'flex';
    }
    if ($('cockpitSetupView')) $('cockpitSetupView').style.display = 'block';
  }

  function reopenCockpitView() {
    if (!activeCode) return;
    if ($('cockpitMinimizedBanner')) $('cockpitMinimizedBanner').style.display = 'none';
    if ($('cockpitSetupView')) $('cockpitSetupView').style.display = 'none';
    if ($('cockpitLiveView')) $('cockpitLiveView').style.display = 'flex';
    document.body.classList.add('cockpit-fullscreen-lock');
    setTimeout(() => {
      ensureMap();
      if (map) map.invalidateSize();
    }, 120);
  }

  async function startCockpitSession() {
    if (!rtdb || !uid()) {
      showToast('Connexion requise pour ouvrir une séance live.', true);
      return;
    }
    const btn = $('btnStartCockpitSession');
    const origText = btn ? btn.textContent : '';
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Ouverture de la séance…';
    }
    const code = resolveCode();
    // Séance ouverte en ATTENTE (isRunning: false) — le bloc est prêt mais ne décompte PAS avant DÉPART !
    const firstBlock = blockQueue.length ? blockToRtdbPayload(blockQueue[0], 1, false) : null;
    blockSeq = firstBlock ? 1 : 0;
    blockRemainingSec = firstBlock ? firstBlock.durationSec : null;
    lastBlockSeqTracked = blockSeq;
    hasStartedOnce = false;

    const payload = {
      coachId: uid(),
      coachName: String(ctx.coachName || 'Coach').slice(0, 40),
      isActive: true,
      isRunning: false,
      startedAt: firebase.database.ServerValue.TIMESTAMP,
      maxRunners: ctx.maxRunners || 50,
      structureName: ctx.clubName || 'RunCrew',
      structureKind: ctx.structureKind || 'club',
      groupName: ctx.groupName || 'Groupe',
      objective: { type: 'free' },
      program: { type: 'free', warmupSec: 0, cooldownSec: 0, series: 1, effortSec: 0, recoverySec: 0, distMeters: 0, targetSec: 0, durationSec: 0 }
    };
    if (firstBlock) payload.activeBlock = firstBlock;

    try {
      await rtdb.ref(`coachSessions/${code}`).set(payload);
      attachSession(code);
      showToast(`Séance live ouverte sur PC — Code : ${code}`);
      logCockpitEvent(`Séance ouverte (code ${code})`);
    } catch (err) {
      console.error('[COCKPIT] startCockpitSession error:', err);
      showToast('Impossible d\'ouvrir la séance : ' + (err && err.message ? err.message : err), true);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = origText;
      }
    }
  }

  async function resumeCockpitSession() {
    if (!rtdb || !uid()) return;
    const code = resolveCode();
    try {
      const snap = await rtdb.ref(`coachSessions/${code}`).once('value');
      if (!snap.exists()) {
        showToast(`Aucune séance active trouvée pour le code ${code}.`, true);
        return;
      }
      const val = snap.val() || {};
      if (val.coachId !== uid()) {
        showToast('Cette session appartient à un autre compte coach.', true);
        return;
      }
      if (val.isActive === false) {
        showToast('Cette séance est déjà clôturée. Lancez une nouvelle séance.', true);
        return;
      }
      attachSession(code);
      showToast(`Séance ${code} reprise sur PC !`);
    } catch (err) {
      showToast('Erreur reprise : ' + err.message, true);
    }
  }

  function attachSession(code) {
    detachSession();
    activeCode = code;
    mapAutoFitted = false;
    if ($('cockpitMinimizedBanner')) $('cockpitMinimizedBanner').style.display = 'none';
    $('cockpitSetupView').style.display = 'none';
    $('cockpitLiveView').style.display = 'flex';
    document.body.classList.add('cockpit-fullscreen-lock');
    $('cockpitLiveCode').textContent = code;
    if ($('cockpitLiveGroupTag')) {
      const grp = selectedGroupLabel || ctx.groupName || '';
      $('cockpitLiveGroupTag').textContent = grp;
      $('cockpitLiveGroupTag').style.display = grp ? 'inline-flex' : 'none';
    }
    $('cockpitRunnerMax').textContent = String(ctx.maxRunners || 50);

    setTimeout(() => {
      ensureMap();
      if (map) map.invalidateSize();
    }, 140);

    sessionRef = rtdb.ref(`coachSessions/${code}`);
    sessionRef.on('value', (snap) => {
      if (!snap.exists()) return;
      sessionData = snap.val() || {};
      renderLiveState();
    });

    chronoInterval = setInterval(tickTimers, 1000);
    renderLiveBlocksRow();
  }

  function detachSession() {
    if (sessionRef) {
      sessionRef.off();
      sessionRef = null;
    }
    if (chronoInterval) {
      clearInterval(chronoInterval);
      chronoInterval = null;
    }
    document.body.classList.remove('cockpit-fullscreen-lock');
    if ($('cockpitMinimizedBanner')) $('cockpitMinimizedBanner').style.display = 'none';
    activeCode = null;
    sessionData = null;
    sessionRunningSince = null;
    sessionElapsedSec = 0;
    hasStartedOnce = false;
    blockRemainingSec = null;
    lastBlockSeqTracked = 0;
    targetedRunnerId = null;
    targetedRunnerName = '';
  }

  function tickTimers() {
    if (!sessionData) return;
    const isRunning = sessionData.isRunning === true;
    if (isRunning) {
      hasStartedOnce = true;
      if (!sessionRunningSince) sessionRunningSince = Date.now() - (sessionElapsedSec * 1000);
      sessionElapsedSec = Math.floor((Date.now() - sessionRunningSince) / 1000);
      if (blockRemainingSec !== null && blockRemainingSec > 0) {
        blockRemainingSec = Math.max(0, blockRemainingSec - 1);
      }
    } else {
      sessionRunningSince = null;
    }
    if ($('cockpitChrono')) $('cockpitChrono').textContent = formatMMSS(sessionElapsedSec);

    // Compte à rebours du bloc actif — figé en ATTENTE / PAUSE, ne décompte QUE si isRunning === true
    const blk = sessionData.activeBlock;
    const timerEl = $('cockpitActiveBlockTimer');
    if (timerEl) {
      if (blk && blk.durationSec) {
        if (blockRemainingSec === null) {
          blockRemainingSec = Number(blk.durationSec) || 0;
        }
        timerEl.textContent = formatMMSS(blockRemainingSec);
      } else {
        timerEl.textContent = '--:--';
      }
    }
  }

  function renderLiveState() {
    if (!sessionData) return;
    const isRunning = sessionData.isRunning === true;
    if (isRunning) hasStartedOnce = true;
    const badge = $('cockpitStatusBadge');
    if (badge) {
      badge.textContent = isRunning ? '● EN COURS' : (hasStartedOnce ? '⏸ EN PAUSE' : '⏳ EN ATTENTE');
      badge.classList.toggle('running', isRunning);
    }
    const startBtn = $('btnWhistleStart');
    if (startBtn) {
      startBtn.style.display = isRunning ? 'none' : 'inline-flex';
      startBtn.textContent = hasStartedOnce ? '▶ REPRENDRE' : '▶ DÉPART';
    }
    if ($('btnWhistlePause')) $('btnWhistlePause').style.display = isRunning ? 'inline-flex' : 'none';

    // Bloc actif
    const blk = sessionData.activeBlock;
    if (blk) {
      const seqNum = Number(blk.seq) || 0;
      if (seqNum !== lastBlockSeqTracked) {
        lastBlockSeqTracked = seqNum;
        blockRemainingSec = Number(blk.durationSec) || 0;
      }
      blockSeq = Math.max(blockSeq, seqNum);
      const cat = CATEGORY_META[blk.category] || CATEGORY_META.free;
      const zm = ZONE_META[blk.targetZone || 'NONE'] || ZONE_META.NONE;
      const stateTag = isRunning ? 'EN COURS' : (hasStartedOnce ? 'EN PAUSE' : 'PRÊT · EN ATTENTE DU DÉPART');
      $('cockpitActiveBlockCat').textContent = `${cat.icon} ${stateTag} · ${cat.label.toUpperCase()}`;
      $('cockpitActiveBlockTitle').textContent = blk.title || cat.label;
      const details = [];
      if (blk.category === 'interval') details.push(`${blk.series}×${blk.effortSec}s/${blk.recoverySec}s`);
      else details.push(`${Math.round((blk.durationSec || 0) / 60)} min`);
      if (blk.targetZone && blk.targetZone !== 'NONE') details.push(zm.label);
      if (blk.targetGroup && blk.targetGroup !== 'ALL') details.push(`Groupe ${blk.targetGroup}`);
      if (blk.instructions) details.push(blk.instructions);
      $('cockpitActiveBlockSub').textContent = details.join(' · ');
    }
    renderLiveBlocksRow();

    // Coureurs
    const rawRunners = sessionData.runners || {};
    const runners = Object.keys(rawRunners).map((id) => ({ id, ...(rawRunners[id] || {}) }));
    runners.sort((a, b) => (Number(b.distance) || 0) - (Number(a.distance) || 0));

    if ($('cockpitRunnerCount')) $('cockpitRunnerCount').textContent = String(runners.length);
    updateHudMetrics(runners);
    syncTargetDropdown(runners);
    updateMapRunners(runners);
    renderRunnersList(runners);
    tickTimers();
  }

  function updateHudMetrics(runners) {
    const active = runners.filter((r) => !r.stoppedByCoach);
    const avgSpd = active.length
      ? active.reduce((s, r) => s + (Number(r.speed) || 0), 0) / active.length
      : 0;
    const totDist = runners.reduce((s, r) => s + (Number(r.distance) || 0), 0);
    const withHr = runners.filter((r) => Number(r.heartRate) > 0);
    const avgHr = withHr.length
      ? Math.round(withHr.reduce((s, r) => s + Number(r.heartRate), 0) / withHr.length)
      : 0;
    const inZone = active.filter((r) => r.targetZoneStatus === 'inZone').length;

    if ($('cockpitHudAvgSpeed')) $('cockpitHudAvgSpeed').textContent = `${avgSpd.toFixed(1)} km/h`;
    if ($('cockpitHudTotalDist')) $('cockpitHudTotalDist').textContent = `${totDist.toFixed(2)} km`;
    if ($('cockpitHudAvgHr')) $('cockpitHudAvgHr').textContent = avgHr > 0 ? `${avgHr} bpm` : '-- bpm';
    if ($('cockpitHudInZone')) $('cockpitHudInZone').textContent = `${inZone} / ${active.length}`;
  }

  function syncTargetDropdown(runners) {
    const sel = $('cockpitTargetSelect');
    if (!sel) return;
    const wanted = targetedRunnerId || '';
    let html = '<option value="">📢 Tout le groupe (tous les écouteurs)</option>';
    runners.forEach((r) => {
      const spd = (Number(r.speed) || 0).toFixed(1);
      html += `<option value="${esc(r.id)}" data-name="${esc(r.name || 'Coureur')}">🎯 ${esc(r.name || 'Coureur')} uniquement (${spd} km/h)</option>`;
    });
    if (sel.innerHTML !== html) {
      sel.innerHTML = html;
    }
    sel.value = wanted;
  }

  if ($('cockpitTargetSelect')) {
    $('cockpitTargetSelect').addEventListener('change', () => {
      const sel = $('cockpitTargetSelect');
      const val = sel.value;
      if (!val) {
        clearCockpitTarget();
      } else {
        const opt = sel.options[sel.selectedIndex];
        const name = (opt && opt.dataset && opt.dataset.name) || 'Coureur';
        setTargetedRunner(val, name, false);
      }
    });
  }

  function renderRunnersList(runners) {
    const container = $('cockpitRunnersList');
    if (!container) return;

    const filtered = runners.filter((r) => {
      if (currentFilter === 'A') return (r.groupId || 'A') === 'A';
      if (currentFilter === 'B') return (r.groupId || 'A') === 'B';
      if (currentFilter === 'stopped') return r.stoppedByCoach === true;
      return true;
    });

    if (filtered.length === 0) {
      container.innerHTML = `<div class="empty-state">${runners.length === 0
        ? 'Aucun coureur connecté pour l\'instant.<br>Partagez le code <strong>' + esc(activeCode || '') + '</strong> : vos sportifs apparaîtront ici en temps réel.'
        : 'Aucun coureur dans ce filtre.'}</div>`;
      return;
    }

    container.innerHTML = '';
    filtered.forEach((r, idx) => {
      const color = RUNNER_COLORS[(r.colorIndex || idx) % RUNNER_COLORS.length];
      const spdNum = Number(r.speed) || 0;
      const spdPct = Math.min(100, Math.round((spdNum / 22) * 100));
      const pace = formatPaceFromSpeed(spdNum);
      const dist = (Number(r.distance) || 0).toFixed(2);
      const hr = Number(r.heartRate) > 0 ? `${Math.round(r.heartRate)} bpm` : '--';
      const grp = (r.groupId || 'A').toUpperCase() === 'B' ? 'B' : 'A';
      const zStatus = r.targetZoneStatus || 'unknown';
      const zText = r.targetZoneLabel
        || (zStatus === 'inZone' ? '🟢 Dans zone' : zStatus === 'belowZone' ? '🔵 Trop lent' : zStatus === 'aboveZone' ? '🔴 Trop rapide' : '—');
      const isStopped = r.stoppedByCoach === true;

      const card = document.createElement('div');
      card.className = 'cockpit-runner-card'
        + (targetedRunnerId === r.id ? ' targeted' : '')
        + (isStopped ? ' stopped' : '');
      card.innerHTML = `
        <div class="runner-card-top">
          <div class="runner-ident">
            <span class="runner-dot" style="background:${color}"></span>
            <span class="runner-name">${esc(r.name || 'Coureur')}</span>
            <button type="button" class="runner-group-pill" data-act="toggleGrp" title="Basculer Groupe A / B">Grp ${grp}</button>
          </div>
          <span class="runner-zone-pill ${esc(zStatus)}">${esc(isStopped ? '⏸ Stoppé' : zText)}</span>
        </div>
        <div class="runner-speed-hero">
          <span class="runner-speed-val">⚡ ${spdNum.toFixed(1)} km/h</span>
          <div class="runner-speed-bar-wrap"><div class="runner-speed-bar" style="width:${spdPct}%"></div></div>
          <strong style="font-size:0.84rem;color:#E2E8F0">${pace} /km</strong>
        </div>
        <div class="runner-metrics-grid">
          <div class="runner-metric-cell"><span>Dist.</span><strong>${dist} km</strong></div>
          <div class="runner-metric-cell"><span>Allure</span><strong>${pace}</strong></div>
          <div class="runner-metric-cell"><span>Cardio</span><strong>${hr}</strong></div>
          <div class="runner-metric-cell"><span>Statut</span><strong>${isStopped ? 'Pause' : (spdNum > 0.8 ? 'Court' : 'Arrêt')}</strong></div>
        </div>
        <div class="runner-card-actions">
          <button type="button" class="runner-act-btn" data-act="center">🎯 Suivre</button>
          <button type="button" class="runner-act-btn ${isStopped ? 'act-restart' : 'act-stop'}" data-act="stopToggle">${isStopped ? '▶ Relancer' : '⏸ Stopper'}</button>
          <button type="button" class="runner-act-btn act-tts" data-act="writeTts">💬 Écrire (TTS)</button>
          <button type="button" class="runner-act-btn act-mic" data-act="target">${targetedRunnerId === r.id ? '🎙️ Ciblé ✓' : '🎤 Micro privé'}</button>
        </div>
      `;

      card.querySelector('[data-act="toggleGrp"]').addEventListener('click', () => toggleRunnerGroup(r.id, grp));
      card.querySelector('[data-act="center"]').addEventListener('click', () => focusRunnerOnMap(r.id, r.name));
      card.querySelector('[data-act="stopToggle"]').addEventListener('click', () => isStopped ? restartRunner(r.id, r.name) : stopRunner(r.id, r.name));
      card.querySelector('[data-act="writeTts"]').addEventListener('click', () => {
        setTargetedRunner(r.id, r.name, true);
      });
      card.querySelector('[data-act="target"]').addEventListener('click', () => targetRunner(r.id, r.name));
      container.appendChild(card);
    });
  }

  // ─── Commandes globales (DÉPART / PAUSE / STOP-RAZ) & individuelles ───
  async function cockpitWhistleStart() {
    if (!activeCode || !rtdb || !uid()) return;
    const wasPaused = hasStartedOnce;
    try {
      const updates = { isRunning: true };
      if (sessionData && sessionData.activeBlock && !sessionData.activeBlock.startedAt) {
        updates['activeBlock/startedAt'] = firebase.database.ServerValue.TIMESTAMP;
      }
      await rtdb.ref(`coachSessions/${activeCode}`).update(updates);
      await pushMessage('whistle', 'start', null);
      hasStartedOnce = true;
      showToast(wasPaused ? '▶ Séance REPRISE !' : '🎺 Coup de sifflet DÉPART envoyé !');
      logCockpitEvent(wasPaused ? '▶ REPRISE de la séance' : '🎺 Sifflet DÉPART');
    } catch (err) {
      showToast('Erreur départ : ' + err.message, true);
    }
  }

  async function cockpitWhistlePause() {
    if (!activeCode || !rtdb || !uid()) return;
    try {
      await rtdb.ref(`coachSessions/${activeCode}`).update({ isRunning: false });
      await pushMessage('whistle', 'stop', null);
      showToast('⏸ Séance en PAUSE (chronos figés, les coureurs peuvent souffler / boire).');
      logCockpitEvent('⏸ PAUSE globale');
    } catch (err) {
      showToast('Erreur pause : ' + err.message, true);
    }
  }

  async function cockpitStopResetBlock() {
    if (!activeCode || !rtdb || !uid()) return;
    try {
      await rtdb.ref(`coachSessions/${activeCode}`).update({ isRunning: false });
      await pushMessage('whistle', 'stop', null);
      if (sessionData && sessionData.activeBlock && sessionData.activeBlock.durationSec) {
        blockRemainingSec = Number(sessionData.activeBlock.durationSec) || 0;
        await rtdb.ref(`coachSessions/${activeCode}/activeBlock/startedAt`).set(0);
      }
      hasStartedOnce = false;
      tickTimers();
      renderLiveState();
      showToast('⏹ Bloc stoppé et remis à zéro — cliquez sur ▶ DÉPART quand vous êtes prêt.');
      logCockpitEvent('⏹ STOP & remise à zéro du bloc');
    } catch (err) {
      showToast('Erreur stop : ' + err.message, true);
    }
  }

  async function stopRunner(runnerId, runnerName) {
    if (!activeCode || !rtdb) return;
    try {
      await rtdb.ref(`coachSessions/${activeCode}/runners/${runnerId}`).update({
        stoppedByCoach: true,
        finishTime: Date.now()
      });
      showToast(`⏸ ${runnerName || 'Coureur'} mis en pause.`);
      logCockpitEvent(`⏸ Stoppé : ${runnerName}`);
    } catch (err) {
      showToast('Erreur : ' + err.message, true);
    }
  }

  async function restartRunner(runnerId, runnerName) {
    if (!activeCode || !rtdb) return;
    try {
      await rtdb.ref(`coachSessions/${activeCode}/runners/${runnerId}`).update({
        stoppedByCoach: false,
        finishRank: null,
        finishTime: null
      });
      showToast(`▶ ${runnerName || 'Coureur'} relancé !`);
      logCockpitEvent(`▶ Relancé : ${runnerName}`);
    } catch (err) {
      showToast('Erreur : ' + err.message, true);
    }
  }

  async function toggleRunnerGroup(runnerId, currentGrp) {
    if (!activeCode || !rtdb) return;
    const next = currentGrp === 'A' ? 'B' : 'A';
    try {
      await rtdb.ref(`coachSessions/${activeCode}/runners/${runnerId}`).update({ groupId: next });
      showToast(`Athlète basculé en Groupe ${next}.`);
    } catch (_) {}
  }

  async function cockpitEndSession() {
    if (!activeCode || !rtdb || !uid()) return;
    if (!confirm('Terminer cette séance pour tous les coureurs et archiver le bilan ?')) return;
    const code = activeCode;
    const snapshot = sessionData || {};
    try {
      const runnersEntries = Object.entries(snapshot.runners || {});
      const runnersArray = runnersEntries.map(([rId, r]) => {
        const obj = r || {};
        const spd = Number(obj.speed) || 0;
        return {
          id: String(rId),
          name: String(obj.name || 'Coureur').slice(0, 40),
          distance: Number((Number(obj.distance) || 0).toFixed(2)),
          sessionSeconds: Math.round(Number(obj.sessionSeconds || sessionElapsedSec) || 0),
          pace: (obj.pace && String(obj.pace) !== '--:--') ? String(obj.pace) : formatPaceFromSpeed(spd),
          elevationGain: Number((Number(obj.elevationGain) || 0).toFixed(1)),
          elevationLoss: Number((Number(obj.elevationLoss) || 0).toFixed(1)),
          finishRank: obj.finishRank != null ? Number(obj.finishRank) : null,
          stoppedByCoach: obj.stoppedByCoach === true,
          heartRate: Math.round(Number(obj.heartRate) || 0),
          cadence: Math.round(Number(obj.cadence) || 0),
          gapSpeed: Number((Number(obj.gapSpeed) || 0).toFixed(2)),
          groupId: (obj.groupId || 'A').toUpperCase() === 'B' ? 'B' : 'A',
          complianceScore: Number(obj.complianceScore != null ? obj.complianceScore : 100),
          targetZoneStatus: String(obj.targetZoneStatus || 'unknown')
        };
      });
      const totalKm = runnersArray.reduce((acc, r) => acc + r.distance, 0);
      const activeTitle = snapshot.activeBlock && snapshot.activeBlock.title
        ? `💻 ${snapshot.activeBlock.title}`
        : (blockQueue.length ? `💻 Séance ${blockQueue.length} blocs` : '💻 Cockpit PC');
      const ts = firebase.firestore.FieldValue.serverTimestamp();
      await db.collection('coachHistory').doc(uid()).collection('sessions').add({
        // Champs unifiés compatibles App Mobile (CoachHistoryScreen) + Portail Web
        date: ts,
        endedAt: ts,
        sessionCode: code,
        clubId: ctx.clubId || '',
        clubName: ctx.clubName || 'RunCrew',
        coachName: ctx.coachName || 'Coach',
        durationSeconds: sessionElapsedSec,
        durationSec: sessionElapsedSec,
        programLabel: activeTitle,
        objectiveLabel: selectedGroupLabel ? `🏟️ ${selectedGroupLabel}` : '🔓 Libre',
        totalRunners: runnersArray.length,
        runnerCount: runnersArray.length,
        totalDistanceKm: Number(totalKm.toFixed(2)),
        runners: runnersArray,
        source: 'web_cockpit_pc'
      });
    } catch (err) {
      console.warn('[COCKPIT] Archivage bilan ignoré:', err && err.message);
    }

    try {
      await rtdb.ref(`coachSessions/${code}`).update({ isActive: false, isRunning: false });
      await rtdb.ref(`coachSessions/${code}/messages`).remove().catch(() => {});
      setTimeout(() => {
        rtdb.ref(`coachSessions/${code}`).remove().catch(() => {});
      }, 3500);
    } catch (_) {}

    detachSession();
    $('cockpitLiveView').style.display = 'none';
    $('cockpitSetupView').style.display = 'block';
    showToast('Séance clôturée et archivée dans vos Bilans !');
    refreshCoachBilans();
  }

  // ─── Ciblage Groupe vs 1 Coureur privé (Micro + TTS) ───
  function setTargetedRunner(runnerId, runnerName, focusInput) {
    targetedRunnerId = runnerId;
    targetedRunnerName = runnerName || 'Coureur';
    const pill = $('cockpitTargetPill');
    if (pill) {
      pill.classList.add('is-private');
      pill.innerHTML = `🎯 Diffusion PRIVÉE : <strong>${esc(targetedRunnerName)}</strong> uniquement`;
    }
    if ($('cockpitTargetSelect')) $('cockpitTargetSelect').value = runnerId;
    if ($('btnClearTargetRunner')) $('btnClearTargetRunner').style.display = 'inline-flex';
    const input = $('cockpitFlashInput');
    if (input) {
      input.placeholder = `Message privé lu en voix TTS dans les écouteurs de ${targetedRunnerName}…`;
      if (focusInput) {
        input.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => input.focus(), 180);
      }
    }
    renderLiveState();
    showToast(`TTS & Micro ciblés sur ${targetedRunnerName} uniquement.`);
  }

  function targetRunner(runnerId, runnerName) {
    if (targetedRunnerId === runnerId) {
      clearCockpitTarget();
      return;
    }
    setTargetedRunner(runnerId, runnerName, false);
  }

  function clearCockpitTarget() {
    targetedRunnerId = null;
    targetedRunnerName = '';
    const pill = $('cockpitTargetPill');
    if (pill) {
      pill.classList.remove('is-private');
      pill.innerHTML = '📢 Diffusion : <strong>TOUT LE GROUPE</strong>';
    }
    if ($('cockpitTargetSelect')) $('cockpitTargetSelect').value = '';
    if ($('btnClearTargetRunner')) $('btnClearTargetRunner').style.display = 'none';
    if ($('cockpitFlashInput')) {
      $('cockpitFlashInput').placeholder = 'Écrire un message lu en voix TTS dans les écouteurs (groupe ou coureur ciblé)…';
    }
    renderLiveState();
  }

  function setCockpitFilter(filter) {
    currentFilter = filter || 'all';
    document.querySelectorAll('.filter-chip').forEach((b) => {
      b.classList.toggle('active', b.dataset.filter === currentFilter);
    });
    renderLiveState();
  }

  // ─── Messages Flash TTS & Vocaux Micro PC ───
  async function pushMessage(type, content, targetId) {
    if (!activeCode || !rtdb || !uid()) return;
    await rtdb.ref(`coachSessions/${activeCode}/messages`).push().set({
      type,
      content: String(content).slice(0, 600),
      fromName: String(ctx.coachName || 'Coach').slice(0, 40),
      targetId: targetId || null,
      timestamp: Date.now(),
      senderId: uid()
    });
  }

  async function sendQuickFlash(text) {
    if (!activeCode) return;
    const target = targetedRunnerId || null;
    try {
      await pushMessage('flash', text, target);
      const who = target ? targetedRunnerName : 'tout le groupe';
      showToast(`💬 Envoyé (TTS) à ${who}.`);
      logCockpitEvent(`💬 TTS → ${who} : "${text}"`);
    } catch (err) {
      showToast('Erreur envoi message : ' + err.message, true);
    }
  }

  if ($('cockpitFlashForm')) {
    $('cockpitFlashForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = $('cockpitFlashInput');
      const text = (input.value || '').trim();
      if (!text || !activeCode) return;
      input.value = '';
      await sendQuickFlash(text);
    });
  }

  // ─── Push-to-Talk Micro PC (MediaRecorder → Firebase Storage coach_vocals/{uid}) ───
  function pickAudioMime() {
    if (!window.MediaRecorder || typeof MediaRecorder.isTypeSupported !== 'function') return { mime: '', ext: 'webm' };
    const candidates = [
      { mime: 'audio/mp4', ext: 'm4a' },
      { mime: 'audio/webm;codecs=opus', ext: 'webm' },
      { mime: 'audio/webm', ext: 'webm' },
      { mime: 'audio/ogg;codecs=opus', ext: 'ogg' }
    ];
    for (const c of candidates) {
      if (MediaRecorder.isTypeSupported(c.mime)) return c;
    }
    return { mime: '', ext: 'webm' };
  }

  async function startPttRecording() {
    if (isRecording || !activeCode || !storage || !uid()) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('Votre navigateur ne supporte pas le micro. Utilisez les consignes TTS.', true);
      return;
    }
    try {
      pttStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chosen = pickAudioMime();
      audioChunks = [];
      mediaRecorder = chosen.mime
        ? new MediaRecorder(pttStream, { mimeType: chosen.mime })
        : new MediaRecorder(pttStream);
      mediaRecorder._rcExt = chosen.ext;
      mediaRecorder._rcMime = chosen.mime || 'audio/webm';
      mediaRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunks.push(ev.data);
      };
      mediaRecorder.onstop = () => uploadAndSendVocal(chosen.ext, chosen.mime || 'audio/webm');
      mediaRecorder.start();
      isRecording = true;
      pttStartedAt = Date.now();
      const btn = $('btnCockpitPtt');
      if (btn) btn.classList.add('recording');
      if ($('pttLabel')) $('pttLabel').textContent = targetedRunnerId ? `ENREGISTREMENT PRIVÉ (${targetedRunnerName})…` : 'PARLEZ AU GROUPE…';
      if ($('pttTimer')) {
        $('pttTimer').style.display = 'inline-block';
        $('pttTimer').textContent = '00:00';
      }
      pttTimerId = setInterval(() => {
        const sec = Math.floor((Date.now() - pttStartedAt) / 1000);
        if ($('pttTimer')) $('pttTimer').textContent = formatMMSS(sec);
        if (sec >= 45) stopPttRecording();
      }, 250);
    } catch (err) {
      showToast('Accès micro refusé : autorisez le microphone dans votre navigateur.', true);
      cleanupPttUi();
    }
  }

  function stopPttRecording() {
    if (!isRecording) return;
    isRecording = false;
    if (pttTimerId) {
      clearInterval(pttTimerId);
      pttTimerId = null;
    }
    const elapsedMs = Date.now() - pttStartedAt;
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder._rcTooShort = elapsedMs < 350;
      mediaRecorder.stop();
    }
    if (pttStream) {
      pttStream.getTracks().forEach((t) => t.stop());
      pttStream = null;
    }
    cleanupPttUi();
  }

  function cleanupPttUi() {
    const btn = $('btnCockpitPtt');
    if (btn) btn.classList.remove('recording');
    if ($('pttLabel')) $('pttLabel').textContent = 'MAINTENIR POUR PARLER (ou touche Espace)';
    if ($('pttTimer')) $('pttTimer').style.display = 'none';
  }

  async function uploadAndSendVocal(ext, mime) {
    if (mediaRecorder && mediaRecorder._rcTooShort) {
      showToast('Maintenez le bouton au moins 1 seconde pour parler.');
      return;
    }
    if (!audioChunks.length || !activeCode || !storage || !uid()) return;
    const blob = new Blob(audioChunks, { type: mime });
    audioChunks = [];
    const target = targetedRunnerId || null;
    const who = target ? targetedRunnerName : 'tout le groupe';

    try {
      const ref = storage.ref(`coach_vocals/${uid()}/${Date.now()}.${ext}`);
      await ref.put(blob, { contentType: mime });
      const url = await ref.getDownloadURL();
      await pushMessage('vocal', url, target);
      showToast(`🎙️ Message vocal envoyé à ${who} !`);
      logCockpitEvent(`🎙️ Vocal envoyé → ${who}`);
    } catch (err) {
      showToast('Erreur envoi vocal : ' + err.message, true);
    }
  }

  // Binding souris / tactile / touche Espace pour Push-to-Talk
  const pttBtn = $('btnCockpitPtt');
  if (pttBtn) {
    pttBtn.addEventListener('mousedown', (e) => { e.preventDefault(); startPttRecording(); });
    pttBtn.addEventListener('touchstart', (e) => { e.preventDefault(); startPttRecording(); }, { passive: false });
    window.addEventListener('mouseup', stopPttRecording);
    window.addEventListener('touchend', stopPttRecording);
  }
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || spaceHeld || !activeCode) return;
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    e.preventDefault();
    spaceHeld = true;
    startPttRecording();
  });
  document.addEventListener('keyup', (e) => {
    if (e.code !== 'Space' || !spaceHeld) return;
    e.preventDefault();
    spaceHeld = false;
    stopPttRecording();
  });

  function copyCockpitCode() {
    if (!activeCode) return;
    copyText(activeCode, `Code séance ${activeCode} copié !`);
  }

  // ─── Bilans (historique Cloud partagé PC / Tablette / Téléphone : coachHistory/{uid}/sessions) ───
  async function refreshCoachBilans() {
    const container = $('coachBilansList');
    if (!container || !uid()) return;
    try {
      const snap = await db.collection('coachHistory').doc(uid()).collection('sessions').limit(40).get();
      if (snap.empty) {
        container.innerHTML = '<div class="empty-state" style="margin-top:8px">Aucune séance archivée pour le moment. Les bilans apparaîtront ici (synchronisés entre PC, tablette et téléphone) dès que vous clôturerez une séance.</div>';
        return;
      }
      const docs = [];
      snap.forEach((doc) => {
        const s = doc.data() || {};
        const rawTs = s.date || s.endedAt;
        const dt = rawTs && rawTs.toDate ? rawTs.toDate() : null;
        docs.push({ id: doc.id, s, ms: dt ? dt.getTime() : 0, dt });
      });
      docs.sort((a, b) => b.ms - a.ms);

      container.innerHTML = '';
      docs.slice(0, 25).forEach(({ s, dt }) => {
        const dateStr = dt ? dt.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Récent';
        const dur = formatMMSS(s.durationSeconds != null ? s.durationSeconds : (s.durationSec || 0));
        const runnersArr = Array.isArray(s.runners) ? s.runners : [];
        const count = s.totalRunners != null ? s.totalRunners : (s.runnerCount != null ? s.runnerCount : runnersArr.length);
        const computedKm = runnersArr.reduce((acc, r) => acc + (Number(r && r.distance) || 0), 0);
        const km = Number(s.totalDistanceKm != null ? s.totalDistanceKm : computedKm).toFixed(1);
        const title = s.programLabel || s.clubName || ctx.clubName || 'Séance Coach';
        const item = document.createElement('div');
        item.className = 'session-item';
        item.innerHTML = `
          <div class="session-main">
            <div class="session-date-badge">
              <div class="session-date-day">${esc(s.sessionCode || 'LIVE')}</div>
              <div class="session-date-hour">${esc(dur)}</div>
            </div>
            <div class="session-info">
              <h4>${esc(title)} — ${esc(dateStr)}</h4>
              <p>🏃 ${count} sportif(s) · 📏 ${km} km cumulés${s.source === 'web_cockpit_pc' ? ' · 💻 Cockpit PC' : ' · 📱 App Mobile'}</p>
            </div>
          </div>
        `;
        container.appendChild(item);
      });
    } catch (err) {
      console.warn('[BILANS] Lecture impossible:', err && err.message);
    }
  }

  // ─── API publique branchée sur club.js ───
  window.rcCockpit = {
    syncContext(newCtx) {
      ctx = { ...ctx, ...newCtx };
      rebuildGroupSelector();
      if (blockQueue.length === 0) {
        blockQueue = PRESETS.seance_2h.map((b) => ({ id: makeId(), ...b }));
      }
      renderBlockQueue();
      renderLiveBlocksRow();
    },
    updateSessionCode(code) {
      ctx.sessionCode = code;
      rebuildGroupSelector();
    },
    onTabShown(tabName) {
      if (tabName === 'cockpit' && map) {
        setTimeout(() => map.invalidateSize(), 100);
      }
      if (tabName === 'stats') {
        refreshCoachBilans();
      }
    }
  };

  B.registerActions({
    loadBlockPreset,
    openBlockBuilderModal,
    submitAndPushBlockNow,
    startCockpitSession,
    resumeCockpitSession,
    minimizeCockpitView,
    reopenCockpitView,
    cockpitWhistleStart,
    cockpitWhistlePause,
    cockpitStopResetBlock,
    cockpitFitBounds,
    cockpitZoomIn,
    cockpitZoomOut,
    cockpitToggleFullscreen,
    setCockpitMapStyle,
    stopCockpitFollow,
    cockpitEndSession,
    copyCockpitCode,
    clearCockpitTarget,
    setCockpitFilter,
    sendQuickFlash,
    refreshCoachBilans
  });
})();
