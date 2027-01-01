/* RunCrew — Cockpit Live PC, Blocs VMA à chaud, Talkie-Walkie Groupe/Ciblé & Bilans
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
    hills:      { icon: '⛰️', label: 'Côtes / Trail' },
    recovery:   { icon: '🧘', label: 'Récupération' },
    strength:   { icon: '💪', label: 'PPG / Renfo' },
    stretching: { icon: '🤸', label: 'Étirements' },
    free:       { icon: '🔓', label: 'Libre' }
  };

  const ZONE_META = {
    Z1:   { label: 'Z1 · Récup (<65% VMA)', minPct: 50, maxPct: 65, color: '#38BDF8', h: 32 },
    Z2:   { label: 'Z2 · Cardio (65–75% VMA)', minPct: 65, maxPct: 75, color: '#22C55E', h: 48 },
    Z3:   { label: 'Z3 · Tempo (75–85% VMA)', minPct: 75, maxPct: 85, color: '#EAB308', h: 64 },
    Z4:   { label: 'Z4 · Seuil (85–92% VMA)', minPct: 85, maxPct: 92, color: '#F97316', h: 80 },
    Z5:   { label: 'Z5 · VMA (92–105% VMA)', minPct: 92, maxPct: 105, color: '#EF4444', h: 94 },
    Z6:   { label: 'Z6 · Sprint (>105% VMA)', minPct: 105, maxPct: 130, color: '#D946EF', h: 100 },
    NONE: { label: 'Allure libre', minPct: 0, maxPct: 0, color: '#94A3B8', h: 44 }
  };

  const PRO_TEMPLATES = [
    {
      id: 'club_complete_2h',
      name: 'Séance Club Complète',
      subtitle: 'Cardio → Seuil VMA → Récup → PPG sur place',
      category: 'complet',
      dominantZone: 'Z4',
      defaultObjectiveType: 'free',
      blocks: [
        { category: 'warmup', title: 'Échauffement cardio progressif', durationMin: 20, targetZone: 'Z2', targetGroup: 'ALL', instructions: 'Départ souple en aisance respiratoire, puis gammes et éducatifs.' },
        { category: 'run_zone', title: 'Corps de séance Zone VMA', durationMin: 40, targetZone: 'Z4', targetGroup: 'ALL', instructions: 'Allure soutenue calibrée sur ta VMA, posture haute et relâchée.' },
        { category: 'recovery', title: 'Récupération active', durationMin: 15, targetZone: 'Z1', targetGroup: 'ALL', instructions: 'Trot lent, respiration profonde et hydratation.' },
        { category: 'strength', title: 'PPG & Gainage fin de séance', durationMin: 20, targetZone: 'NONE', targetGroup: 'ALL', instructions: 'Sur place : gainage 3×45s, squats, fentes et étirements doux.' }
      ]
    },
    {
      id: 'vma_3030',
      name: 'VMA Courte 10×30/30',
      subtitle: 'Développement VO2max · classique piste ou nature',
      category: 'vma',
      dominantZone: 'Z5',
      defaultObjectiveType: 'vmaZone',
      defaultObjectiveValue: 'Z5',
      blocks: [
        { category: 'warmup', title: 'Footing + gammes + 4 lignes droites', durationMin: 15, targetZone: 'Z2', targetGroup: 'ALL', instructions: 'Montée progressive du cardio, finir par 4 accélérations de 60 mètres.' },
        { category: 'interval', title: '10× 30s VMA / 30s trot', durationMin: 10, targetZone: 'Z5', series: 10, effortSec: 30, recoverySec: 30, targetGroup: 'ALL', instructions: '30 secondes dynamiques à 100 % VMA sans sprinter, 30 secondes trot actif.' },
        { category: 'stretching', title: 'Retour au calme', durationMin: 10, targetZone: 'Z1', targetGroup: 'ALL', instructions: 'Trot très lent puis relâchement des mollets et ischios.' }
      ]
    },
    {
      id: 'piste_8x400',
      name: 'Piste 8×400 m VMA',
      subtitle: 'Vitesse spécifique & régularité au tour',
      category: 'vma',
      dominantZone: 'Z5',
      defaultObjectiveType: 'vmaZone',
      defaultObjectiveValue: 'Z5',
      blocks: [
        { category: 'warmup', title: 'Échauffement piste + éducatifs', durationMin: 15, targetZone: 'Z2', targetGroup: 'ALL', instructions: '10 min footing souple, montées de genoux, talons-fesses, 3 lignes droites.' },
        { category: 'interval', title: '8× 400 m (récup 1 min)', durationMin: 20, targetZone: 'Z5', series: 8, effortSec: 90, recoverySec: 60, distanceM: 400, targetGroup: 'ALL', instructions: 'Reste régulier du 1er au 8e tour, garde de la fréquence dans le dernier 100 m.' },
        { category: 'recovery', title: 'Récupération piste herbe', durationMin: 10, targetZone: 'Z1', targetGroup: 'ALL', instructions: 'Footing très léger sur la pelouse pour faire redescendre le cardio.' }
      ]
    },
    {
      id: 'pyramide_piste',
      name: 'Pyramide VMA 200-400-600',
      subtitle: 'Changement de rythme · mental & finition rapide',
      category: 'vma',
      dominantZone: 'Z5',
      defaultObjectiveType: 'free',
      blocks: [
        { category: 'warmup', title: 'Échauffement progressif', durationMin: 15, targetZone: 'Z2', targetGroup: 'ALL', instructions: 'Mise en action progressive avec 4 accélérations.' },
        { category: 'interval', title: 'Montée : 200m + 400m + 600m', durationMin: 11, targetZone: 'Z5', series: 3, effortSec: 120, recoverySec: 90, targetGroup: 'ALL', instructions: 'Contrôle ton allure sur le 600 m, récupère activement entre chaque palier.' },
        { category: 'recovery', title: 'Pause hydrique & trot léger', durationMin: 4, targetZone: 'Z1', targetGroup: 'ALL', instructions: 'Bois une gorgée, secoue les jambes avant la descente.' },
        { category: 'interval', title: 'Descente : 400m + 200m rapide', durationMin: 6, targetZone: 'Z6', series: 2, effortSec: 75, recoverySec: 90, targetGroup: 'ALL', instructions: 'Finition tonique avec foulée propre sur le dernier 200 m.' },
        { category: 'stretching', title: 'Retour au calme', durationMin: 10, targetZone: 'Z1', targetGroup: 'ALL', instructions: 'Trot souple et respiration ventrale.' }
      ]
    },
    {
      id: 'seuil_2x12',
      name: 'Seuil Lactique 2×12 min',
      subtitle: 'Soutien d’allure 10 km / Semi-marathon',
      category: 'seuil',
      dominantZone: 'Z4',
      defaultObjectiveType: 'vmaZone',
      defaultObjectiveValue: 'Z4',
      blocks: [
        { category: 'warmup', title: 'Échauffement Z2', durationMin: 15, targetZone: 'Z2', targetGroup: 'ALL', instructions: 'Footing facile en aisance respiratoire.' },
        { category: 'run_zone', title: '1er bloc Seuil Z4', durationMin: 12, targetZone: 'Z4', targetGroup: 'ALL', instructions: 'Trouve ton rythme dès la 1re minute, reste fluide.' },
        { category: 'recovery', title: 'Récupération active', durationMin: 3, targetZone: 'Z1', targetGroup: 'ALL', instructions: 'Trot souple, bois un peu avant le 2e bloc.' },
        { category: 'run_zone', title: '2e bloc Seuil Z4', durationMin: 12, targetZone: 'Z4', targetGroup: 'ALL', instructions: 'Maintiens la même allure cible que sur le 1er bloc.' },
        { category: 'recovery', title: 'Retour au calme', durationMin: 10, targetZone: 'Z1', targetGroup: 'ALL', instructions: 'Relâchement complet en footing très lent.' }
      ]
    },
    {
      id: 'allure_10k_3x2000',
      name: 'Spécifique 10 km · 3×2000 m',
      subtitle: 'Allure compétition & gestion de la fatigue',
      category: 'seuil',
      dominantZone: 'Z4',
      defaultObjectiveType: 'distance',
      defaultObjectiveValue: '10',
      blocks: [
        { category: 'warmup', title: 'Échauffement progressif', durationMin: 15, targetZone: 'Z2', targetGroup: 'ALL', instructions: '15 min faciles pour préparer les jambes à l’allure 10 km.' },
        { category: 'interval', title: '3× 2000 m allure 10 km', durationMin: 30, targetZone: 'Z4', series: 3, effortSec: 480, recoverySec: 120, distanceM: 2000, targetGroup: 'ALL', instructions: 'Allure régulière à 88–92 % VMA, 2 minutes de trot entre chaque 2000 m.' },
        { category: 'recovery', title: 'Retour au calme', durationMin: 10, targetZone: 'Z1', targetGroup: 'ALL', instructions: 'Décrassage doux et hydratation.' }
      ]
    },
    {
      id: 'trail_cotes_10x45',
      name: 'Côtes Puissance Trail',
      subtitle: '10×45s en bosse · force spécifique & pied actif',
      category: 'trail',
      dominantZone: 'Z5',
      defaultObjectiveType: 'elevation',
      defaultObjectiveValue: '350',
      blocks: [
        { category: 'warmup', title: 'Approche sentier en Z2', durationMin: 15, targetZone: 'Z2', targetGroup: 'ALL', instructions: 'Rejoins le pied de la bosse en endurance fondamentale.' },
        { category: 'hills', title: '10× 45s Côte dynamique / Descente trot', durationMin: 20, targetZone: 'Z5', series: 10, effortSec: 45, recoverySec: 75, targetGroup: 'ALL', instructions: 'Foulée courte et fréquente en montée, bras actifs, descente souple en récup.' },
        { category: 'recovery', title: 'Retour sentier souple', durationMin: 12, targetZone: 'Z1', targetGroup: 'ALL', instructions: 'Travail de relâchement en descente et retour au calme.' }
      ]
    },
    {
      id: 'fartlek_nature',
      name: 'Fartlek Nature 45 min',
      subtitle: 'Jeu d’allures sur parcours varié ou forêt',
      category: 'trail',
      dominantZone: 'Z4',
      defaultObjectiveType: 'time',
      defaultObjectiveValue: '45',
      blocks: [
        { category: 'warmup', title: 'Mise en route nature', durationMin: 12, targetZone: 'Z2', targetGroup: 'ALL', instructions: 'Allure confortable pour lire le terrain.' },
        { category: 'interval', title: '10× 1 min rapide / 1 min cool', durationMin: 20, targetZone: 'Z4', series: 10, effortSec: 60, recoverySec: 60, targetGroup: 'ALL', instructions: 'Accélère franchement sur 1 minute quelle que soit la pente, récupère 1 minute active.' },
        { category: 'recovery', title: 'Retour au calme', durationMin: 13, targetZone: 'Z2', targetGroup: 'ALL', instructions: 'Finis en endurance souple avec le groupe regroupé.' }
      ]
    },
    {
      id: 'sortie_longue_ppg',
      name: 'Sortie Progressive + PPG',
      subtitle: 'Endurance Z2 → Tempo Z3 → Renfo collectif',
      category: 'complet',
      dominantZone: 'Z3',
      defaultObjectiveType: 'free',
      blocks: [
        { category: 'run_zone', title: 'Endurance fondamentale Z2', durationMin: 35, targetZone: 'Z2', targetGroup: 'ALL', instructions: 'Aisance respiratoire totale, parle facilement avec le groupe.' },
        { category: 'run_zone', title: 'Finish Tempo Marathon Z3', durationMin: 20, targetZone: 'Z3', targetGroup: 'ALL', instructions: 'Accélération progressive maîtrisée sur la fin de sortie.' },
        { category: 'strength', title: 'Renfo & Gainage collectif', durationMin: 15, targetZone: 'NONE', targetGroup: 'ALL', instructions: 'Sur place : 3 tours chaise, gainage latéral, fentes marchées et étirements.' }
      ]
    },
    {
      id: 'reprise_sante',
      name: 'Reprise & Santé · Alterné',
      subtitle: 'Groupe loisir / reprise progressive sans pression',
      category: 'reprise',
      dominantZone: 'Z2',
      defaultObjectiveType: 'free',
      blocks: [
        { category: 'warmup', title: 'Marche active & mobilité', durationMin: 8, targetZone: 'Z1', targetGroup: 'ALL', instructions: 'Mobilisation chevilles, hanches et marche dynamique.' },
        { category: 'interval', title: '6× 3 min footing doux / 1 min marche', durationMin: 24, targetZone: 'Z2', series: 6, effortSec: 180, recoverySec: 60, targetGroup: 'ALL', instructions: 'Ne cherche pas la vitesse : cours en gardant toujours du souffle.' },
        { category: 'stretching', title: 'Étirements & respiration', durationMin: 8, targetZone: 'NONE', targetGroup: 'ALL', instructions: 'Sur place : étirements doux et retour au calme collectif.' }
      ]
    }
  ];

  const PRESETS = {
    seance_2h: PRO_TEMPLATES[0].blocks,
    vma_3030: PRO_TEMPLATES[1].blocks,
    seuil: PRO_TEMPLATES[4].blocks,
    libre: []
  };

  const WEB_FAV_KEY = 'rc_coach_web_favorites_v1';
  let activeTemplateCategory = 'all';
  let activeTemplateId = PRO_TEMPLATES[0].id;
  let activeWorkoutTitle = PRO_TEMPLATES[0].name;
  let customFavorites = [];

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
  let workspaceRevision = 0;
  let closeCurrentLive = null;
  // Les séances antérieures à K6 peuvent ne pas avoir de clubId.
  const inWorkspace = data => !data.clubId || data.clubId === ctx.clubId;
  let sessionData = null;
  let blockSeq = 0;
  const levels = ['A', 'B', 'C', 'D'];
  const knownGroup = value => {
    const id = typeof value === 'string' ? value.trim().toUpperCase() : '';
    return levels.includes(id) ? id : '';
  };
  let currentFilter = 'all';
  let targetedRunnerId = null;
  let targetedRunnerName = '';

  let chronoInterval = null;
  let hasStartedOnce = false;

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

  // ─── Mode Démo Interactive France (12 villes · 100 % local · 0 € Firebase) ───
  const FRANCE_DEMO_ROSTER = [
    { id: 'demo_lille',      name: 'Lucas (Lille)',      city: 'Lille',      lat: 50.6292, lng: 3.0573,  vma: 17.5, group: 'A', bias: 0.00 },
    { id: 'demo_brest',      name: 'Sarah (Brest)',      city: 'Brest',      lat: 48.3904, lng: -4.4861, vma: 13.5, group: 'B', bias: -0.14 },
    { id: 'demo_strasbourg', name: 'Maxime (Strasb.)',   city: 'Strasbourg', lat: 48.5734, lng: 7.7521,  vma: 16.5, group: 'A', bias: 0.02 },
    { id: 'demo_paris',      name: 'Léa (Paris)',        city: 'Paris',      lat: 48.8566, lng: 2.3522,  vma: 15.0, group: 'A', bias: -0.01 },
    { id: 'demo_nantes',     name: 'Thomas (Nantes)',    city: 'Nantes',     lat: 47.2184, lng: -1.5536, vma: 14.0, group: 'B', bias: 0.01 },
    { id: 'demo_annecy',     name: 'Chloé (Annecy)',     city: 'Annecy',     lat: 45.8992, lng: 6.1294,  vma: 18.5, group: 'A', bias: 0.13 },
    { id: 'demo_lyon',       name: 'Julien (Lyon)',      city: 'Lyon',       lat: 45.7640, lng: 4.8357,  vma: 16.0, group: 'A', bias: 0.00 },
    { id: 'demo_bordeaux',   name: 'Camille (Bord.)',    city: 'Bordeaux',   lat: 44.8378, lng: -0.5792, vma: 13.0, group: 'B', bias: -0.02 },
    { id: 'demo_biarritz',   name: 'Alex (Biarritz)',    city: 'Biarritz',   lat: 43.4832, lng: -1.5586, vma: 15.5, group: 'A', bias: 0.01 },
    { id: 'demo_toulouse',   name: 'Manon (Toulouse)',   city: 'Toulouse',   lat: 43.6047, lng: 1.4442,  vma: 14.5, group: 'B', bias: 0.00 },
    { id: 'demo_marseille',  name: 'Romain (Mars.)',     city: 'Marseille',  lat: 43.2965, lng: 5.3698,  vma: 17.0, group: 'A', bias: 0.02 },
    { id: 'demo_frejus',     name: 'Emma (Fréjus)',      city: 'Fréjus',     lat: 43.4334, lng: 6.7370,  vma: 12.5, group: 'B', bias: -0.01 }
  ];

  const DEMO_SHOWCASE_BLOCKS = [
    { category: 'warmup',   title: 'Échauffement cardio Z2',      durationMin: 15, targetZone: 'Z2',   targetGroup: 'ALL', instructions: 'Départ souple en aisance respiratoire, gammes et éducatifs.' },
    { category: 'run_zone', title: 'Seuil VMA Z4',                durationMin: 20, targetZone: 'Z4',   targetGroup: 'ALL', instructions: 'Allure soutenue calibrée automatiquement sur la VMA de chaque coureur.' },
    { category: 'interval', title: '10× 30s VMA / 30s trot',      durationMin: 10, targetZone: 'Z5',   series: 10, effortSec: 30, recoverySec: 30, targetGroup: 'ALL', instructions: '30 secondes dynamiques à 100 % VMA, 30 secondes trot actif.' },
    { category: 'recovery', title: 'Récupération active Z1',      durationMin: 10, targetZone: 'Z1',   targetGroup: 'ALL', instructions: 'Trot très lent, respiration profonde et hydratation.' },
    { category: 'strength', title: 'PPG & Gainage sur place',     durationMin: 15, targetZone: 'NONE', targetGroup: 'ALL', instructions: 'Sur place : gainage 3×45s, squats, fentes · sans alerte allure GPS.' }
  ];

  let demoMode = false;
  let demoTickInterval = null;
  let demoAthletes = [];
  let demoTickCount = 0;

  function speakDemoTts(text) {
    try {
      if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(String(text || '').slice(0, 240));
      u.lang = 'fr-FR';
      u.rate = 1.04;
      u.pitch = 1.0;
      const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      const fr = voices.find((v) => (v.lang || '').toLowerCase().startsWith('fr'));
      if (fr) u.voice = fr;
      window.speechSynthesis.speak(u);
    } catch (_) {}
  }

  function clearMapLayers() {
    if (!map) {
      runnerMarkers = {};
      runnerTrails = {};
      return;
    }
    Object.keys(runnerMarkers).forEach((id) => {
      try { map.removeLayer(runnerMarkers[id]); } catch (_) {}
    });
    Object.keys(runnerTrails).forEach((id) => {
      try { map.removeLayer(runnerTrails[id]); } catch (_) {}
    });
    runnerMarkers = {};
    runnerTrails = {};
    stopCockpitFollow();
  }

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

  // ─── Bibliothèque 10 Séances Types Pro, Timeline Graphique & Favoris PC ───
  function loadWebFavorites() {
    try {
      const raw = localStorage.getItem(WEB_FAV_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      customFavorites = Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      customFavorites = [];
    }
    if ($('proFavCount')) $('proFavCount').textContent = String(customFavorites.length);
  }

  function saveWebFavorites() {
    try {
      localStorage.setItem(WEB_FAV_KEY, JSON.stringify(customFavorites.slice(0, 20)));
    } catch (_) {}
    if ($('proFavCount')) $('proFavCount').textContent = String(customFavorites.length);
  }

  function isIntervalBlock(b) {
    return b && (b.category === 'interval' || b.category === 'hills');
  }

  function blockDurationSec(b) {
    if (!b) return 60;
    if (isIntervalBlock(b) && b.series > 0 && ((b.effortSec || 0) + (b.recoverySec || 0) > 0)) {
      return b.series * ((b.effortSec || 30) + (b.recoverySec || 30));
    }
    return Math.max(1, Number(b.durationMin) || 15) * 60;
  }

  function blockVisualStyle(b) {
    if (!b) return { color: '#94A3B8', h: 44 };
    if (b.category === 'strength') return { color: '#A855F7', h: 52 };
    if (b.category === 'stretching') return { color: '#06B6D4', h: 28 };
    if (b.category === 'hills') return { color: '#F59E0B', h: 88 };
    const zm = ZONE_META[b.targetZone || 'NONE'] || ZONE_META.NONE;
    return { color: zm.color, h: zm.h };
  }

  function formatDurationMinShort(totalMin) {
    if (!totalMin || totalMin <= 0) return 'Libre';
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (h === 0) return `${m} min`;
    if (m === 0) return `${h}h`;
    return `${h}h${String(m).padStart(2, '0')}`;
  }

  function computeWorkoutStats(blocks) {
    const arr = Array.isArray(blocks) ? blocks : [];
    let totalSec = 0;
    let load = 0;
    arr.forEach((b) => {
      const sec = blockDurationSec(b);
      totalSec += sec;
      const st = blockVisualStyle(b);
      load += (sec / 60) * ((st.h / 100) * 1.45);
    });
    return {
      totalMin: Math.ceil(totalSec / 60),
      loadScore: Math.round(load)
    };
  }

  function buildTimelineHtml(blocks, isMini) {
    const arr = Array.isArray(blocks) ? blocks : [];
    if (arr.length === 0) {
      return '<div class="pro-timeline-empty">Séance libre · Choisissez un modèle ci-dessus ou ajoutez des blocs</div>';
    }
    const totalSec = arr.reduce((acc, b) => acc + Math.max(60, blockDurationSec(b)), 0) || 1;
    return arr.map((b) => {
      const sec = Math.max(60, blockDurationSec(b));
      const pct = Math.max(8, Math.round((sec / totalSec) * 100));
      const st = blockVisualStyle(b);
      if (isIntervalBlock(b)) {
        const teeth = Math.max(3, Math.min(8, Number(b.series) || 6));
        const teethHtml = Array.from({ length: teeth }).map(() =>
          `<span class="pro-tl-tooth" style="background:linear-gradient(180deg, ${st.color}, ${st.color}44);border:1px solid ${st.color}"></span>`
        ).join('');
        return `<div class="pro-tl-seg" style="flex:${pct} 1 0" title="${esc(b.title)}"><div class="pro-tl-teeth" style="height:${st.h}%">${teethHtml}</div></div>`;
      }
      return `<div class="pro-tl-seg" style="flex:${pct} 1 0" title="${esc(b.title)}"><div class="pro-tl-bar" style="height:${st.h}%;background:linear-gradient(180deg, ${st.color}dd, ${st.color}44);border-color:${st.color}"></div></div>`;
    }).join('');
  }

  function renderProfileSummary() {
    const stats = computeWorkoutStats(blockQueue);
    if ($('proWorkoutTitle')) $('proWorkoutTitle').textContent = activeWorkoutTitle || 'Séance personnalisée';
    if ($('proStatDuration')) $('proStatDuration').textContent = formatDurationMinShort(stats.totalMin);
    if ($('proStatBlocks')) $('proStatBlocks').textContent = `${blockQueue.length} bloc${blockQueue.length > 1 ? 's' : ''}`;
    if ($('proStatLoad')) $('proStatLoad').textContent = blockQueue.length ? `${stats.loadScore} pts` : '—';
    if ($('proTimelineChart')) $('proTimelineChart').innerHTML = buildTimelineHtml(blockQueue, false);
  }

  function syncObjectiveInputUi() {
    const sel = $('cockpitObjectiveType');
    const inp = $('cockpitObjectiveValue');
    if (!sel || !inp) return;
    const t = sel.value || 'free';
    if (t === 'free') {
      inp.style.display = 'none';
      return;
    }
    inp.style.display = 'inline-block';
    const hints = {
      vmaZone: { ph: 'Ex : Z4', def: 'Z4' },
      distance: { ph: 'Distance (km) ex: 10', def: '10' },
      time: { ph: 'Durée (min) ex: 45', def: '45' },
      elevation: { ph: 'D+ (m) ex: 350', def: '350' },
      pace: { ph: 'Allure ex: 4:30', def: '4:30' }
    };
    const cfg = hints[t] || { ph: 'Valeur', def: '' };
    inp.placeholder = cfg.ph;
    if (!inp.value) inp.value = cfg.def;
  }

  if ($('cockpitObjectiveType')) {
    $('cockpitObjectiveType').addEventListener('change', () => {
      if ($('cockpitObjectiveValue')) $('cockpitObjectiveValue').value = '';
      syncObjectiveInputUi();
    });
  }

  function readSelectedObjective() {
    const t = ($('cockpitObjectiveType') && $('cockpitObjectiveType').value) || 'free';
    const raw = ($('cockpitObjectiveValue') && $('cockpitObjectiveValue').value || '').trim();
    if (t === 'distance') {
      return { type: 'distance', distanceKm: Math.max(1, parseFloat(raw.replace(',', '.')) || 10) };
    }
    if (t === 'time') {
      return { type: 'time', durationSeconds: Math.max(5, parseInt(raw, 10) || 45) * 60 };
    }
    if (t === 'elevation') {
      return { type: 'elevation', elevationGainM: Math.max(50, parseInt(raw, 10) || 350) };
    }
    if (t === 'pace') {
      return { type: 'pace', targetPace: raw || '4:30' };
    }
    if (t === 'vmaZone') {
      const z = (raw || 'Z4').toUpperCase();
      return { type: 'vmaZone', targetZone: ZONE_META[z] ? z : 'Z4' };
    }
    return { type: 'free' };
  }

  function setTemplateCategory(cat) {
    activeTemplateCategory = cat || 'all';
    document.querySelectorAll('#proTemplateFilters .pro-cat-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.cat === activeTemplateCategory);
    });
    renderTemplatesGrid();
  }

  function applyProTemplate(tpl, silent) {
    if (!tpl) return;
    activeTemplateId = tpl.id;
    activeWorkoutTitle = tpl.name;
    blockQueue = (tpl.blocks || []).map((b) => ({ id: makeId(), ...b }));
    if ($('cockpitObjectiveType')) {
      $('cockpitObjectiveType').value = tpl.defaultObjectiveType || 'free';
      if ($('cockpitObjectiveValue')) {
        $('cockpitObjectiveValue').value = tpl.defaultObjectiveValue || '';
      }
      syncObjectiveInputUi();
    }
    renderTemplatesGrid();
    renderBlockQueue();
    renderLiveBlocksRow();
    if (!silent) {
      showToast(`Séance « ${tpl.name} » chargée (${blockQueue.length} blocs).`);
    }
  }

  function renderTemplatesGrid() {
    const grid = $('proTemplatesGrid');
    if (!grid) return;
    const list = activeTemplateCategory === 'favorites'
      ? customFavorites
      : (activeTemplateCategory === 'all'
        ? PRO_TEMPLATES
        : PRO_TEMPLATES.filter((t) => t.category === activeTemplateCategory));

    if (list.length === 0) {
      grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1;padding:14px">Aucun favori enregistré. Composez une séance ci-dessous puis cliquez sur « ★ Enregistrer en favori ».</div>';
      return;
    }

    grid.innerHTML = '';
    list.forEach((tpl) => {
      const stats = computeWorkoutStats(tpl.blocks);
      const z = ZONE_META[tpl.dominantZone || 'NONE'] || ZONE_META.NONE;
      const card = document.createElement('div');
      card.className = 'pro-tpl-card' + (activeTemplateId === tpl.id ? ' is-selected' : '');
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      card.innerHTML = `
        <div class="pro-tpl-top">
          <span class="pro-tpl-zone" style="background:${z.color}22;color:${z.color}">${esc(tpl.dominantZone || 'PRO')}</span>
          <span>${esc(formatDurationMinShort(stats.totalMin))}</span>
          <span class="pro-tpl-meta-right">
            <span>${(tpl.blocks || []).length} blocs</span>
            ${tpl.isFavorite ? '<button type="button" class="pro-tpl-del" title="Supprimer ce favori">✕</button>' : ''}
          </span>
        </div>
        <div class="pro-tpl-name">${esc(tpl.name)}</div>
        <div class="pro-tpl-sub">${esc(tpl.subtitle || '')}</div>
        <div class="pro-timeline-chart is-mini">${buildTimelineHtml(tpl.blocks, true)}</div>
      `;
      card.addEventListener('click', (e) => {
        if (e.target && e.target.closest('.pro-tpl-del')) {
          e.stopPropagation();
          customFavorites = customFavorites.filter((f) => f.id !== tpl.id);
          saveWebFavorites();
          renderTemplatesGrid();
          showToast('Favori supprimé.');
          return;
        }
        applyProTemplate(tpl, false);
      });
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          applyProTemplate(tpl, false);
        }
      });
      grid.appendChild(card);
    });
  }

  function saveCurrentAsFavorite() {
    if (blockQueue.length === 0) {
      showToast('Ajoutez au moins un bloc avant d\'enregistrer un favori.', true);
      return;
    }
    const name = window.prompt('Nom de votre séance favorite :', activeWorkoutTitle || 'Ma séance club');
    if (!name || !name.trim()) return;
    const cleanName = name.trim().slice(0, 60);
    const stats = computeWorkoutStats(blockQueue);
    const fav = {
      id: 'fav_' + Date.now(),
      name: cleanName,
      subtitle: `${blockQueue.length} blocs · ${formatDurationMinShort(stats.totalMin)}`,
      category: 'favorites',
      dominantZone: (blockQueue.find((b) => b.targetZone && b.targetZone !== 'NONE') || {}).targetZone || 'Z3',
      defaultObjectiveType: ($('cockpitObjectiveType') && $('cockpitObjectiveType').value) || 'free',
      defaultObjectiveValue: ($('cockpitObjectiveValue') && $('cockpitObjectiveValue').value) || '',
      blocks: blockQueue.map(({ id, ...rest }) => ({ ...rest })),
      isFavorite: true
    };
    customFavorites.unshift(fav);
    saveWebFavorites();
    activeWorkoutTitle = cleanName;
    activeTemplateId = fav.id;
    renderProfileSummary();
    renderTemplatesGrid();
    showToast(`« ${cleanName} » enregistré dans vos favoris !`);
  }

  function applyIntervalShortcut(key) {
    const map = {
      '3030': { cat: 'interval', title: '10× 30s VMA / 30s trot', s: 10, e: 30, r: 30, z: 'Z5' },
      '4515': { cat: 'interval', title: '12× 45s / 15s VMA', s: 12, e: 45, r: 15, z: 'Z5' },
      '400m': { cat: 'interval', title: '8× 400 m piste', s: 8, e: 90, r: 60, z: 'Z5' },
      '1000m': { cat: 'interval', title: '5× 1000 m allure 10 km', s: 5, e: 240, r: 90, z: 'Z4' },
      cotes:  { cat: 'hills', title: '10× 45s Côte / Descente trot', s: 10, e: 45, r: 75, z: 'Z5' }
    };
    const p = map[key];
    if (!p) return;
    if ($('blkCategory')) $('blkCategory').value = p.cat;
    syncBlockBuilderFields();
    if ($('blkTitle')) $('blkTitle').value = p.title;
    if ($('blkSeries')) $('blkSeries').value = String(p.s);
    if ($('blkEffortSec')) $('blkEffortSec').value = String(p.e);
    if ($('blkRecoverySec')) $('blkRecoverySec').value = String(p.r);
    if ($('blkZone')) $('blkZone').value = p.z;
  }

  // ─── File de blocs & Presets ───
  function loadBlockPreset(presetKey) {
    if (presetKey === 'libre') {
      activeTemplateId = null;
      activeWorkoutTitle = 'Séance libre';
      blockQueue = [];
      if ($('cockpitObjectiveType')) $('cockpitObjectiveType').value = 'free';
      syncObjectiveInputUi();
      renderTemplatesGrid();
      renderBlockQueue();
      renderLiveBlocksRow();
      showToast('Séance libre sélectionnée.');
      return;
    }
    const found = PRO_TEMPLATES.find((t) => t.id === presetKey);
    if (found) {
      applyProTemplate(found, false);
      return;
    }
    const src = PRESETS[presetKey] || [];
    blockQueue = src.map((b) => ({ id: makeId(), ...b }));
    activeWorkoutTitle = 'Séance préparée';
    renderBlockQueue();
    renderLiveBlocksRow();
    showToast(blockQueue.length ? `Modèle chargé (${blockQueue.length} blocs).` : 'Séance libre sélectionnée.');
  }

  function blockSummaryLine(b) {
    const parts = [];
    if (isIntervalBlock(b)) {
      parts.push(b.distanceM > 0
        ? `${b.series || 8}×${b.distanceM}m (r:${b.recoverySec || 60}s)`
        : `${b.series || 10}×${b.effortSec || 30}s/${b.recoverySec || 30}s`);
    } else {
      parts.push(`${b.durationMin || 20} min`);
    }
    if (b.targetZone && b.targetZone !== 'NONE' && ZONE_META[b.targetZone]) {
      parts.push(ZONE_META[b.targetZone].label);
    } else if (b.category === 'strength' || b.category === 'stretching') {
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
    renderProfileSummary();
    if (!container) return;
    if (blockQueue.length === 0) {
      container.innerHTML = '<div class="empty-state" style="padding:14px">Aucun bloc préparé (séance libre). Choisissez une séance type ci-dessus ou ajoutez vos propres blocs (Cardio, Zone VMA, Fractionné, Côtes, Renfo…).</div>';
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
          ${b.instructions ? `<span style="color:var(--muted);font-size:0.76rem;display:block;margin-top:2px">💬 ${esc(b.instructions)}</span>` : ''}
        </div>
        <div class="queue-block-actions">
          ${idx > 0 ? '<button type="button" class="btn btn-outline btn-xs" data-move-up title="Monter">↑</button>' : ''}
          ${idx < blockQueue.length - 1 ? '<button type="button" class="btn btn-outline btn-xs" data-move-down title="Descendre">↓</button>' : ''}
          <button type="button" class="btn btn-danger btn-xs" data-remove-block="${esc(b.id)}">Retirer</button>
        </div>
      `;
      const upBtn = item.querySelector('[data-move-up]');
      if (upBtn) {
        upBtn.addEventListener('click', () => {
          const tmp = blockQueue[idx - 1];
          blockQueue[idx - 1] = blockQueue[idx];
          blockQueue[idx] = tmp;
          renderBlockQueue();
          renderLiveBlocksRow();
        });
      }
      const downBtn = item.querySelector('[data-move-down]');
      if (downBtn) {
        downBtn.addEventListener('click', () => {
          const tmp = blockQueue[idx + 1];
          blockQueue[idx + 1] = blockQueue[idx];
          blockQueue[idx] = tmp;
          renderBlockQueue();
          renderLiveBlocksRow();
        });
      }
      item.querySelector('[data-remove-block]').addEventListener('click', () => {
        blockQueue = blockQueue.filter((x) => x.id !== b.id);
        activeTemplateId = null;
        renderTemplatesGrid();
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
      const dur = isIntervalBlock(b)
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
    const isInterval = cat === 'interval' || cat === 'hills';
    const isStationary = cat === 'strength' || cat === 'stretching';
    if ($('blkIntervalsRow')) $('blkIntervalsRow').style.display = isInterval ? 'grid' : 'none';
    if ($('blkQuickShortcuts')) $('blkQuickShortcuts').style.display = isInterval ? 'flex' : 'none';
    if ($('blkZoneWrap')) $('blkZoneWrap').style.display = isStationary ? 'none' : 'block';
    if (isStationary && $('blkZone')) $('blkZone').value = 'NONE';
    if (!isStationary && $('blkZone') && $('blkZone').value === 'NONE') {
      $('blkZone').value = cat === 'warmup' ? 'Z2' : (cat === 'recovery' ? 'Z1' : (isInterval ? 'Z5' : 'Z4'));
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
    if (category === 'interval' || category === 'hills') {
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
      activeTemplateId = null;
      renderTemplatesGrid();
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
    activeTemplateId = null;
    renderTemplatesGrid();
    renderBlockQueue();
    renderLiveBlocksRow();
    closeModal('modalBlockBuilder');
    $('blockBuilderForm').reset();
    await pushBlockLive(blk);
  }

  function blockToRtdbPayload(b, seqNum, startRunning) {
    const zm = ZONE_META[b.targetZone || 'NONE'] || ZONE_META.NONE;
    const isInt = isIntervalBlock(b);
    const durationSec = blockDurationSec(b);
    const tsVal = demoMode ? Date.now() : firebase.database.ServerValue.TIMESTAMP;
    return {
      seq: seqNum,
      blockId: b.id || makeId(),
      category: b.category === 'hills' ? 'interval' : (b.category || 'run_zone'),
      title: String(b.title || 'Bloc').slice(0, 80),
      durationSec,
      targetZone: b.targetZone || 'NONE',
      vmaMinPct: zm.minPct,
      vmaMaxPct: zm.maxPct,
      series: isInt ? (b.series || 10) : 1,
      effortSec: isInt ? (b.effortSec || 30) : durationSec,
      recoverySec: isInt ? (b.recoverySec || 30) : 0,
      targetGroup: b.targetGroup || 'ALL',
      instructions: String(b.instructions || '').slice(0, 160),
      accumulatedActiveMs: 0,
      startedAt: startRunning ? tsVal : 0
    };
  }

  async function pushBlockLive(b) {
    if (!activeCode) return;
    if (demoMode) {
      const isRunning = sessionData && sessionData.isRunning === true;
      blockSeq = Math.max(blockSeq, (sessionData && sessionData.activeBlock && sessionData.activeBlock.seq) || 0) + 1;
      const payload = blockToRtdbPayload(b, blockSeq, isRunning);
      await changeClock('block', payload);
      updateDemoAthletesTick(false);
      renderLiveState();
      if (isRunning) {
        showToast(`⚡ [DÉMO] Tous les coureurs basculent sur : ${b.title}`);
        logCockpitEvent(`⚡ Bloc poussé à chaud → ${b.title} (${blockSummaryLine(b)})`);
        speakDemoTts(`Nouveau bloc : ${b.title}. ${b.instructions || ''}`);
      } else {
        showToast(`📋 [DÉMO] Bloc prêt (cliquez ▶ DÉPART) : ${b.title}`);
        logCockpitEvent(`📋 Bloc préparé (pause) → ${b.title}`);
      }
      return;
    }
    if (!rtdb) return;
    const isRunning = sessionData && sessionData.isRunning === true;
    blockSeq = Math.max(blockSeq, (sessionData && sessionData.activeBlock && sessionData.activeBlock.seq) || 0) + 1;
    const payload = blockToRtdbPayload(b, blockSeq, isRunning);
    try {
      await changeClock('block', payload);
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
      const visible = matchesFilter(r);
      if (visible) validLatLngs.push(pos);
      const color = RUNNER_COLORS[(r.colorIndex || 0) % RUNNER_COLORS.length];
      const initial = (r.name || 'C').trim().charAt(0).toUpperCase();
      const spd = (Number(r.speed) || 0).toFixed(1);
      const pace = formatPaceFromSpeed(Number(r.speed) || 0);
      const label = `${esc(r.name || 'Coureur')} · ${spd} km/h (${pace}/km)`;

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

      // Garder les 400 derniers points du sportif présent, même si masqué.
      for (const layer of [runnerMarkers[r.id], runnerTrails[r.id]]) {
        if (layer && visible !== map.hasLayer(layer)) {
          if (visible) layer.addTo(map);
          else map.removeLayer(layer);
        }
      }
      if (!visible && followedRunnerId === r.id) stopCockpitFollow();
      if (visible && followedRunnerId === r.id) {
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
    const pts = Object.values(runnerMarkers).filter(m => map.hasLayer(m)).map(m => m.getLatLng());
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
    hasStartedOnce = false;

    const payload = {
      coachId: uid(),
      coachName: String(ctx.coachName || 'Coach').slice(0, 40),
      isActive: true,
      isRunning: false,
      startedAt: firebase.database.ServerValue.TIMESTAMP,
      sessionInstanceId: rtdb.ref('coachSessions').push().key,
      startedAtMs: 0,
      accumulatedActiveMs: 0,
      maxRunners: ctx.maxRunners || 50,
      structureName: ctx.clubName || 'RunCrew',
      structureKind: ctx.structureKind || 'club',
      groupName: ctx.groupName || 'Groupe',
      objective: readSelectedObjective(),
      clubId: ctx.clubId || '',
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
      if (val.coachId !== uid() || !inWorkspace(val)) {
        showToast('Cette séance appartient à un autre compte ou espace.', true);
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
    if (demoMode) exitFranceDemo(true);
    detachSession();
    clearMapLayers();
    if ($('cockpitDemoBanner')) $('cockpitDemoBanner').style.display = 'none';
    if ($('btnEndCockpitSession')) $('btnEndCockpitSession').style.display = 'inline-flex';
    if ($('btnMinimizeCockpit')) $('btnMinimizeCockpit').style.display = 'inline-flex';
    activeCode = code;
    rememberSession(code);
    offsetRef = rtdb.ref('.info/serverTimeOffset');
    offsetRef.on('value', updateOffset);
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

    const attached = rtdb.ref(`coachSessions/${code}`);
    sessionRef = attached;
    function closeLive(accessLost) {
      if (sessionRef !== attached) return;
      rememberSession(null);
      detachSession();
      clearMapLayers();
      clearCockpitTarget();
      syncTargetDropdown([]);
      updateHudMetrics([]);
      if ($('cockpitRunnersList')) $('cockpitRunnersList').replaceChildren();
      if ($('cockpitRunnerCount')) $('cockpitRunnerCount').textContent = '0';
      $('cockpitLiveView').style.display = 'none';
      $('cockpitSetupView').style.display = 'block';
      if (accessLost) showToast('Accès à la séance interrompu. Vérifiez le compte coach.', true);
    }
    closeCurrentLive = closeLive;
    attached.on('value', (snap) => {
      if (sessionRef !== attached) return;
      const current = snap.val();
      if (!current || current.coachId !== uid() || !inWorkspace(current) || current.isActive === false ||
          (sessionData && !sameSession(current, sessionData))) {
        closeLive(false);
        return;
      }
      sessionData = current;
      renderLiveState();
    }, () => closeLive(true));
    if (sessionRef !== attached) return;
    chronoInterval = setInterval(tickTimers, 1000);
    renderLiveBlocksRow();
  }

  function detachSession() {
    closeCurrentLive = null;
    if (isRecording && !demoMode) {
      if (mediaRecorder) mediaRecorder.onstop = null;
      stopPttRecording();
    }
    if (offsetRef) offsetRef.off('value', updateOffset);
    offsetRef = null;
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
    hasStartedOnce = false;
    targetedRunnerId = null;
    targetedRunnerName = '';
  }

  let serverOffsetMs = 0;
  let offsetRef = null;
  let restoring = false;
  const serverNow = () => Date.now() + (demoMode ? 0 : serverOffsetMs);
  const millis = (v) => Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;

  // Même contrat que CoachLiveClock en Dart. startedAt reste la création.
  function readClock(data, now) {
    const running = data.isRunning === true;
    const block = data.activeBlock || {};
    const since = (start) => running && millis(start) ? Math.max(0, now - start) : 0;
    let base = millis(data.accumulatedActiveMs);
    if (data.accumulatedActiveMs == null && !running) {
      for (const runner of Object.values(data.runners || {})) {
        base = Math.max(base, millis(runner && runner.sessionSeconds) * 1000);
      }
    }
    const elapsedMs = base + since(data.startedAtMs ?? data.startedAt);
    const blockMs = millis(block.accumulatedActiveMs) + since(block.startedAt);
    return {
      elapsedMs, blockMs,
      remaining: Math.max(0, millis(block.durationSec) - Math.floor(blockMs / 1000))
    };
  }

  function clockTransition(data, now, action, replacement) {
    const clock = readClock(data, now);
    const running = action === 'start' || (action === 'block' && data.isRunning === true);
    const next = { ...data, isRunning: running, accumulatedActiveMs: clock.elapsedMs,
      startedAtMs: running ? now : 0 };
    if (replacement || data.activeBlock) {
      next.activeBlock = {
        ...(replacement || data.activeBlock),
        accumulatedActiveMs: replacement || action === 'reset' ? 0 : clock.blockMs,
        startedAt: running ? now : 0
      };
      if (replacement) {
        next.activeBlock.seq = Math.max(replacement.seq, millis(data.activeBlock?.seq) + 1);
        // Même repère en temps actif que CoachLiveClock.blockFor.
        const old = data.activeBlock;
        if (old && levels.includes(replacement.targetGroup)) {
          const saved = {};
          for (const id of ['ALL', ...levels]) {
            if (id === replacement.targetGroup) continue;
            if (id === (old.targetGroup || 'ALL')) {
              saved[id] = { ...old, sessionOffsetMs: clock.elapsedMs - clock.blockMs };
              delete saved[id].parallel;
            } else if (old.parallel?.[id]) saved[id] = old.parallel[id];
          }
          if (Object.keys(saved).length) next.activeBlock.parallel = saved;
        }
      }
    }
    if (action === 'finish') {
      next.isActive = false;
      delete next.messages;
    }
    return next;
  }

  function sameSession(current, expected) {
    if (!current || !expected || current.coachId !== expected.coachId) return false;
    if (current.sessionInstanceId || expected.sessionInstanceId) {
      return current.sessionInstanceId === expected.sessionInstanceId;
    }
    return current.startedAt === expected.startedAt;
  }

  async function changeClock(action, replacement) {
    const expected = sessionData;
    if (!expected || !activeCode) throw new Error('Séance non chargée');
    if (demoMode) {
      sessionData = clockTransition(expected, Date.now(), action, replacement);
      return sessionData;
    }
    const ref = rtdb.ref(`coachSessions/${activeCode}`);
    const legacyId = expected.sessionInstanceId || ref.push().key;
    const result = await ref.transaction((current) => {
      if (!sameSession(current, expected) || current.coachId !== uid() || current.isActive === false) return;
      const next = clockTransition(current, serverNow(), action, replacement);
      if (action === 'finish') next.sessionInstanceId = legacyId;
      return next;
    }, undefined, false);
    if (!result.committed) throw new Error('Séance clôturée ou remplacée');
    return result.snapshot.val();
  }

  async function purgeEndedSession(ref, instanceId) {
    if (!instanceId) return;
    // Garder le cache actif jusqu'au commit sans détacher une nouvelle séance.
    const keepAlive = () => {};
    ref.on('value', keepAlive);
    try {
      const current = (await ref.once('value')).val();
      if (current?.isActive !== false || current.sessionInstanceId !== instanceId) return;
      return await ref.transaction((current) => {
        if (current?.isActive === false && current.sessionInstanceId === instanceId) return null;
      }, undefined, false);
    } finally {
      ref.off('value', keepAlive);
    }
  }

  function rememberSession(code) {
    try {
      const key = 'runcrew.coach.active.' + uid();
      if (code) sessionStorage.setItem(key, code);
      else sessionStorage.removeItem(key);
    } catch (_) { /* Stockage navigateur désactivé. */ }
  }

  async function restoreAfterReload() {
    if (restoring || !uid() || !rtdb || demoMode || activeCode ||
        new URLSearchParams(window.location.search).get('demo') === 'france') return;
    let code;
    try { code = sessionStorage.getItem('runcrew.coach.active.' + uid()); } catch (_) { return; }
    if (!code || !/^[A-Z0-9]{4,12}$/.test(code)) return;
    restoring = true;
    try {
      const snap = await rtdb.ref(`coachSessions/${code}`).once('value');
      const data = snap.val();
      if (demoMode || activeCode) return;
      if (data?.coachId === uid() && inWorkspace(data) && data.isActive === true) attachSession(code);
      else rememberSession(null);
    } catch (_) { /* La reprise manuelle reste disponible. */ }
    finally { restoring = false; }
  }

  function updateOffset(snap) {
    serverOffsetMs = Number(snap.val()) || 0;
    tickTimers();
  }

  function tickTimers() {
    if (!sessionData) return;
    const clock = readClock(sessionData, serverNow());
    const sessionElapsedSec = Math.floor(clock.elapsedMs / 1000);
    const blockRemainingSec = clock.remaining;
    if ($('cockpitChrono')) $('cockpitChrono').textContent = formatMMSS(sessionElapsedSec);
    const timer = $('cockpitActiveBlockTimer');
    if (timer) timer.textContent = sessionData.activeBlock?.durationSec
      ? formatMMSS(blockRemainingSec) : '--:--';
  }

  function renderLiveState() {
    if (!sessionData) return;
    const isRunning = sessionData.isRunning === true;
    hasStartedOnce = isRunning || millis(sessionData.accumulatedActiveMs) > 0;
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
    const visible = runners.filter(matchesFilter);
    updateMapRunners(runners);
    renderRunnersList(runners, visible);
    tickTimers();
  }

  function measured(value, min, max) {
    return Number.isFinite(value) && value >= min && value <= max ? Math.round(value) : null;
  }

  function runnerMetrics(r) {
    const hr = measured(r.heartRate, 30, 250);
    const cadence = measured(r.cadence, 1, 300);
    const knownZone = ['inZone', 'belowZone', 'aboveZone'].includes(r.targetZoneStatus);
    // Les anciens mobiles envoyaient 100 par défaut, même sans mesure.
    const knownScore = r.complianceMeasured === true ||
      (knownZone && r.complianceMeasured == null && r.complianceScore !== 100);
    const score = knownScore ? measured(r.complianceScore, 0, 100) : null;
    return {
      hr: hr ? `${hr} bpm` : '—',
      cadence: cadence ? `${cadence} ppm` : '—',
      score: score == null ? '—' : `${score} %`,
      complianceScore: score
    };
  }

  function updateHudMetrics(runners) {
    const active = runners.filter((r) => !r.stoppedByCoach);
    const avgSpd = active.length
      ? active.reduce((s, r) => s + (Number(r.speed) || 0), 0) / active.length
      : 0;
    const totDist = runners.reduce((s, r) => s + (Number(r.distance) || 0), 0);
    const withHr = runners.filter((r) => measured(r.heartRate, 30, 250) != null);
    const avgHr = withHr.length
      ? Math.round(withHr.reduce((s, r) => s + Number(r.heartRate), 0) / withHr.length)
      : 0;
    const measuredZones = active.filter((r) => ['inZone', 'belowZone', 'aboveZone'].includes(r.targetZoneStatus));
    const inZone = measuredZones.filter((r) => r.targetZoneStatus === 'inZone').length;

    if ($('cockpitHudAvgSpeed')) $('cockpitHudAvgSpeed').textContent = `${avgSpd.toFixed(1)} km/h`;
    if ($('cockpitHudTotalDist')) $('cockpitHudTotalDist').textContent = `${totDist.toFixed(2)} km`;
    if ($('cockpitHudAvgHr')) $('cockpitHudAvgHr').textContent = avgHr > 0 ? `${avgHr} bpm` : '—';
    if ($('cockpitHudInZone')) $('cockpitHudInZone').textContent = measuredZones.length ? `${inZone} / ${measuredZones.length}` : '—';
  }

  function syncTargetDropdown(runners) {
    const sel = $('cockpitTargetSelect');
    if (!sel) return;
    const wanted = targetedRunnerId || '';
    let html = '<option value="">📢 Tout le groupe (tous les écouteurs)</option>';
    for (const id of levels) {
      if (wanted === 'group/' + id || runners.some(r => (knownGroup(r.groupId) || 'A') === id)) {
        html += `<option value="group/${id}" data-name="Groupe ${id}">Groupe ${id}</option>`;
      }
    }
    runners.forEach((r) => {
      const spd = (Number(r.speed) || 0).toFixed(1);
      html += `<option value="${esc(r.id)}" data-name="${esc(r.name || 'Coureur')}">🎯 ${esc(r.name || 'Coureur')} (${spd} km/h)</option>`;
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

  function matchesFilter(r) {
    if (levels.includes(currentFilter)) return (knownGroup(r.groupId) || 'A') === currentFilter;
    if (currentFilter === 'alert') return ['aboveZone', 'belowZone'].includes(r.targetZoneStatus);
    return currentFilter !== 'stopped' || r.stoppedByCoach === true;
  }

  function renderRunnersList(runners, filtered) {
    const container = $('cockpitRunnersList');
    if (!container) return;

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
      const { hr, cadence, score } = runnerMetrics(r);
      const grp = knownGroup(r.groupId) || 'A';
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
            <select class="runner-group-pill" data-act="toggleGrp" aria-label="Groupe de ${esc(r.name || 'l’athlète')}">
              ${levels.map(id => '<option value="' + id + '"' + (id === grp ? ' selected' : '') + '>Grp ' + id + '</option>').join('')}
            </select>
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
          <div class="runner-metric-cell"><span>Cadence</span><strong>${cadence}</strong></div>
          <div class="runner-metric-cell"><span>Respect</span><strong>${score}</strong></div>
          <div class="runner-metric-cell"><span>Statut</span><strong>${isStopped ? 'Pause' : (spdNum > 0.8 ? 'Court' : 'Arrêt')}</strong></div>
        </div>
        <div class="runner-card-actions">
          <button type="button" class="runner-act-btn" data-act="center">🎯 Suivre</button>
          <button type="button" class="runner-act-btn ${isStopped ? 'act-restart' : 'act-stop'}" data-act="stopToggle">${isStopped ? '▶ Relancer' : '⏸ Stopper'}</button>
          <button type="button" class="runner-act-btn act-tts" data-act="writeTts">💬 Écrire (TTS)</button>
          <button type="button" class="runner-act-btn act-mic" data-act="target">${targetedRunnerId === r.id ? '🎙️ Ciblé ✓' : '🎤 Micro ciblé'}</button>
        </div>
      `;

      card.querySelector('[data-act="toggleGrp"]').addEventListener('change', e => setRunnerGroup(r.id, e.target.value));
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
    if (demoMode && sessionData) {
      const wasPaused = hasStartedOnce;
      await changeClock('start');
      hasStartedOnce = true;
      updateDemoAthletesTick(false);
      renderLiveState();
      showToast(wasPaused ? '▶ [DÉMO] Séance REPRISE pour les 12 athlètes !' : '🎺 [DÉMO] Coup de sifflet DÉPART envoyé aux 12 villes !');
      logCockpitEvent(wasPaused ? '▶ REPRISE globale (12 athlètes)' : '🎺 Sifflet DÉPART global');
      speakDemoTts(wasPaused ? 'Reprise de la séance, c\'est reparti !' : 'Départ ! Bonne séance à tous.');
      return;
    }
    if (!activeCode || !rtdb || !uid()) return;
    const wasPaused = hasStartedOnce;
    try {
      await changeClock('start');
      await pushMessage('whistle', 'start', null);
      hasStartedOnce = true;
      showToast(wasPaused ? '▶ Séance REPRISE !' : '🎺 Coup de sifflet DÉPART envoyé !');
      logCockpitEvent(wasPaused ? '▶ REPRISE de la séance' : '🎺 Sifflet DÉPART');
    } catch (err) {
      showToast('Erreur départ : ' + err.message, true);
    }
  }

  async function cockpitWhistlePause() {
    if (demoMode && sessionData) {
      await changeClock('pause');
      updateDemoAthletesTick(false);
      renderLiveState();
      showToast('⏸ [DÉMO] Séance en PAUSE — les 12 athlètes s\'arrêtent et soufflent.');
      logCockpitEvent('⏸ PAUSE globale (12 athlètes)');
      speakDemoTts('Pause générale, hydratez-vous et relâchez les jambes.');
      return;
    }
    if (!activeCode || !rtdb || !uid()) return;
    try {
      await changeClock('pause');
      await pushMessage('whistle', 'stop', null);
      showToast('⏸ Séance en PAUSE (chronos figés, les coureurs peuvent souffler / boire).');
      logCockpitEvent('⏸ PAUSE globale');
    } catch (err) {
      showToast('Erreur pause : ' + err.message, true);
    }
  }

  async function cockpitStopResetBlock() {
    if (demoMode && sessionData) {
      await changeClock('reset');
      hasStartedOnce = false;
      updateDemoAthletesTick(false);
      tickTimers();
      renderLiveState();
      showToast('⏹ [DÉMO] Bloc stoppé et remis à zéro — cliquez ▶ DÉPART pour repartir.');
      logCockpitEvent('⏹ STOP & remise à zéro du bloc');
      return;
    }
    if (!activeCode || !rtdb || !uid()) return;
    try {
      await changeClock('reset');
      await pushMessage('whistle', 'stop', null);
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
    if (demoMode && sessionData && sessionData.runners && sessionData.runners[runnerId]) {
      const a = demoAthletes.find((x) => x.id === runnerId);
      if (a) a.stoppedByCoach = true;
      sessionData.runners[runnerId].stoppedByCoach = true;
      sessionData.runners[runnerId].speed = 0;
      renderLiveState();
      showToast(`⏸ [DÉMO] ${runnerName || 'Coureur'} mis en pause à distance.`);
      logCockpitEvent(`⏸ Stoppé à distance : ${runnerName}`);
      return;
    }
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
    if (demoMode && sessionData && sessionData.runners && sessionData.runners[runnerId]) {
      const a = demoAthletes.find((x) => x.id === runnerId);
      if (a) a.stoppedByCoach = false;
      sessionData.runners[runnerId].stoppedByCoach = false;
      updateDemoAthletesTick(false);
      renderLiveState();
      showToast(`▶ [DÉMO] ${runnerName || 'Coureur'} relancé !`);
      logCockpitEvent(`▶ Relancé : ${runnerName}`);
      return;
    }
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

  async function setRunnerGroup(runnerId, next) {
    if (!levels.includes(next) || !sessionData?.runners?.[runnerId]) return;
    if (demoMode && sessionData && sessionData.runners && sessionData.runners[runnerId]) {
      const a = demoAthletes.find((x) => x.id === runnerId);
      if (a) a.group = next;
      sessionData.runners[runnerId].groupId = next;
      renderLiveState();
      showToast(`[DÉMO] Athlète basculé en Groupe ${next}.`);
      return;
    }
    if (!activeCode || !rtdb) return;
    try {
      await rtdb.ref(`coachSessions/${activeCode}/runners/${runnerId}`).update({ groupId: next });
      showToast(`Athlète basculé en Groupe ${next}.`);
    } catch (_) {
      renderLiveState();
      showToast('Affectation non confirmée.', true);
    }
  }

  function buildReport(code, snapshot) {
    const duration = Math.floor(readClock(snapshot, serverNow()).elapsedMs / 1000);
    const runnersEntries = Object.entries(snapshot.runners || {});
    const runnersArray = runnersEntries.map(([rId, r]) => {
      const obj = r || {};
      const spd = Number(obj.speed) || 0;
      return {
        id: String(rId),
        name: String(obj.name || 'Coureur').slice(0, 40),
        distance: Number((Number(obj.distance) || 0).toFixed(2)),
        sessionSeconds: Math.round(Number(obj.sessionSeconds ?? duration) || 0),
        pace: (obj.pace && String(obj.pace) !== '--:--') ? String(obj.pace) : formatPaceFromSpeed(spd),
        elevationGain: Number((Number(obj.elevationGain) || 0).toFixed(1)),
        elevationLoss: Number((Number(obj.elevationLoss) || 0).toFixed(1)),
        finishRank: obj.finishRank != null ? Number(obj.finishRank) : null,
        stoppedByCoach: obj.stoppedByCoach === true,
        heartRate: measured(obj.heartRate, 30, 250) ?? 0,
        cadence: measured(obj.cadence, 1, 300) ?? 0,
        gapSpeed: Number((Number(obj.gapSpeed) || 0).toFixed(2)),
        ...(knownGroup(obj.groupId) ? { groupId: knownGroup(obj.groupId) } : {}),
        complianceScore: runnerMetrics(obj).complianceScore,
        targetZoneStatus: String(obj.targetZoneStatus || 'unknown')
      };
    });
    const totalKm = runnersArray.reduce((acc, r) => acc + r.distance, 0);
    const activeTitle = snapshot.activeBlock && snapshot.activeBlock.title
      ? `💻 ${snapshot.activeBlock.title}`
      : (blockQueue.length ? `💻 Séance ${blockQueue.length} blocs` : '💻 Cockpit PC');
    const ts = new Date(serverNow());
    return {
      // Champs unifiés compatibles App Mobile (CoachHistoryScreen) + Portail Web
      date: ts,
      endedAt: ts,
      sessionCode: code,
      clubId: ctx.clubId || '',
      clubName: ctx.clubName || 'RunCrew',
      coachName: ctx.coachName || 'Coach',
      durationSeconds: duration,
      durationSec: duration,
      programLabel: activeTitle,
      objectiveLabel: selectedGroupLabel ? `🏟️ ${selectedGroupLabel}` : '🔓 Libre',
      totalRunners: runnersArray.length,
      runnerCount: runnersArray.length,
      totalDistanceKm: Number(totalKm.toFixed(2)),
      runners: runnersArray,
      source: 'web_cockpit_pc'
    };
  }

  const pendingReports = new Map();
  let ending = false;

  function renderPendingReports() {
    const setup = $('cockpitSetupView');
    if (!setup) return;
    let panel = $('cockpitPendingReports');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'cockpitPendingReports';
      panel.setAttribute('role', 'status');
      setup.prepend(panel);
    }
    panel.replaceChildren();
    for (const item of pendingReports.values()) {
      if (item.owner !== uid() || !inWorkspace(item.report)) continue;
      const row = document.createElement('div');
      row.textContent = `Live ${item.report.sessionCode} terminé. ` + (item.saving
        ? 'Archivage en cours…' : 'Archivage non confirmé. Gardez cet onglet ouvert. ');
      if (!item.saving) {
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'btn btn-primary btn-sm';
        retry.textContent = 'Réessayer l’archivage';
        retry.addEventListener('click', () => saveReport(item));
        row.appendChild(retry);
      }
      panel.appendChild(row);
    }
  }

  async function saveReport(item) {
    if (item.saving || item.owner !== uid() || !inWorkspace(item.report) || demoMode) return;
    item.saving = true;
    renderPendingReports();
    let timeout;
    try {
      // Même document en cas de réponse tardive de Firestore ou de nouvel essai.
      const doc = db.collection('coachHistory').doc(item.owner)
        .collection('sessions').doc(item.id);
      await Promise.race([
        doc.set(item.report),
        new Promise((_, reject) => {
          timeout = setTimeout(() => reject(new Error('Délai dépassé')), 12000);
        })
      ]);
    } catch (error) {
      console.warn('[COCKPIT] Bilan en attente', error?.code || error?.message);
      showToast('Live terminé. Archivage non confirmé, réessayez dans le cockpit.', true);
      return;
    } finally {
      clearTimeout(timeout);
      item.saving = false;
      renderPendingReports();
    }
    pendingReports.delete(item.id);
    renderPendingReports();
    if (uid() === item.owner) {
      showToast('Séance archivée dans vos Bilans !');
      refreshCoachBilans();
    }
  }

  async function cockpitEndSession() {
    if (demoMode || ending || !activeCode || !sessionData || !rtdb || !uid()) return;
    if (!confirm('Terminer cette séance pour tous les coureurs et archiver le bilan ?')) return;
    const code = activeCode;
    const owner = uid();
    const ref = rtdb.ref(`coachSessions/${code}`);
    ending = true;
    let snapshot;
    try {
      snapshot = await changeClock('finish');
    } catch (error) {
      showToast('Clôture du live non confirmée. Vérifiez la séance puis réessayez.', true);
      return;
    } finally {
      ending = false;
    }
    const id = snapshot.sessionInstanceId;
    setTimeout(() => purgeEndedSession(ref, id).catch((e) => {
      console.warn('[COCKPIT] Purge différée impossible', e?.code);
    }), 3500);
    if (activeCode === code && sameSession(sessionData, snapshot)) {
      rememberSession(null);
      detachSession();
      $('cockpitLiveView').style.display = 'none';
      $('cockpitSetupView').style.display = 'block';
    }
    const item = { owner, id, report: buildReport(code, snapshot), saving: false };
    pendingReports.set(id, item);
    showToast('Live terminé. Archivage du bilan en cours…');
    await saveReport(item);
  }


  // ─── Ciblage Groupe vs 1 Coureur ciblé (Micro + TTS) ───
  function setTargetedRunner(runnerId, runnerName, focusInput) {
    targetedRunnerId = runnerId;
    targetedRunnerName = runnerName || 'Coureur';
    const pill = $('cockpitTargetPill');
    if (pill) {
      pill.classList.add('is-private');
      pill.innerHTML = `🎯 Lecture ciblée : <strong>${esc(targetedRunnerName)}</strong>`;
    }
    if ($('cockpitTargetSelect')) $('cockpitTargetSelect').value = runnerId;
    if ($('btnClearTargetRunner')) $('btnClearTargetRunner').style.display = 'inline-flex';
    const input = $('cockpitFlashInput');
    if (input) {
      input.placeholder = `Lecture TTS ciblée pour ${targetedRunnerName}…`;
      if (focusInput) {
        input.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => input.focus(), 180);
      }
    }
    renderLiveState();
    showToast(`Lecture ciblée pour ${targetedRunnerName}. Le groupe peut accéder au message.`);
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
    mapAutoFitted = false;
    stopCockpitFollow();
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
    const who = target ? targetedRunnerName : 'tout le groupe';
    if (demoMode) {
      const prefix = target ? `${targetedRunnerName.split(' (')[0]}, ` : '';
      speakDemoTts(prefix + text);
      showToast(`🔊 [DÉMO] Voix TTS diffusée dans les écouteurs de ${who} !`);
      logCockpitEvent(`🔊 TTS → ${who} : "${text}"`);
      return;
    }
    try {
      await pushMessage('flash', text, target);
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
    if (demoMode && activeCode) {
      if (isRecording) return;
      isRecording = true;
      pttStartedAt = Date.now();
      const btn = $('btnCockpitPtt');
      if (btn) btn.classList.add('recording');
      if ($('pttLabel')) $('pttLabel').textContent = targetedRunnerId ? `DÉMO CIBLÉE (${targetedRunnerName})…` : 'DÉMO VOCAL GROUPE…';
      if ($('pttTimer')) {
        $('pttTimer').style.display = 'inline-block';
        $('pttTimer').textContent = '00:00';
      }
      pttTimerId = setInterval(() => {
        const sec = Math.floor((Date.now() - pttStartedAt) / 1000);
        if ($('pttTimer')) $('pttTimer').textContent = formatMMSS(sec);
      }, 250);
      return;
    }
    if (isRecording || !activeCode || !storage || !uid()) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('Votre navigateur ne supporte pas le micro. Utilisez les consignes TTS.', true);
      return;
    }
    try {
      const delivery = { target: targetedRunnerId, name: targetedRunnerName, session: sessionData, code: activeCode };
      pttStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (activeCode !== delivery.code || !sameSession(sessionData, delivery.session)) {
        pttStream.getTracks().forEach(track => track.stop());
        return;
      }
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
      mediaRecorder.onstop = () => uploadAndSendVocal(chosen.ext, chosen.mime || 'audio/webm', delivery);
      mediaRecorder.start();
      isRecording = true;
      pttStartedAt = Date.now();
      const btn = $('btnCockpitPtt');
      if (btn) btn.classList.add('recording');
      if ($('pttLabel')) $('pttLabel').textContent = targetedRunnerId ? `ENREGISTREMENT CIBLÉ (${targetedRunnerName})…` : 'PARLEZ AU GROUPE…';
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
    if (demoMode) {
      cleanupPttUi();
      const who = targetedRunnerId ? targetedRunnerName : 'les 12 athlètes';
      if (elapsedMs < 350) {
        showToast('Maintenez le bouton PARLER au moins 1 seconde (ou utilisez 🔊 TTS pour écouter la voix !).');
      } else {
        showToast(`🎙️ [DÉMO] Message vocal diffusé instantanément dans les écouteurs de ${who} !`);
        logCockpitEvent(`🎙️ Vocal Talkie-Walkie (${(elapsedMs / 1000).toFixed(1)}s) → ${who}`);
      }
      return;
    }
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

  async function uploadAndSendVocal(ext, mime, delivery) {
    const valid = () => activeCode === delivery.code && sessionData?.isActive &&
      sameSession(sessionData, delivery.session);
    if (!valid()) return;
    if (mediaRecorder && mediaRecorder._rcTooShort) {
      showToast('Maintenez le bouton au moins 1 seconde pour parler.');
      return;
    }
    if (!audioChunks.length || !activeCode || !storage || !uid()) return;
    const blob = new Blob(audioChunks, { type: mime });
    audioChunks = [];
    const target = delivery.target || null;
    const who = target ? delivery.name : 'tout le groupe';

    try {
      const ref = storage.ref(`coach_vocals/${uid()}/${Date.now()}.${ext}`);
      await ref.put(blob, { contentType: mime });
      const url = await ref.getDownloadURL();
      if (!valid()) return;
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
    if (demoMode) {
      showToast('Mode Démo : créez votre espace Club / Coach pour obtenir votre code séance personnalisé !');
      return;
    }
    copyText(activeCode, `Code séance ${activeCode} copié !`);
  }

  // ─── Moteur de simulation 12 villes de France (100 % navigateur · 0 € Firebase) ───
  function updateDemoAthletesTick(advancePosition) {
    if (!demoMode || !sessionData) return;
    demoTickCount += 1;
    const isRunning = sessionData.isRunning === true;
    const blk = sessionData.activeBlock || null;
    const isStationary = blk && (blk.category === 'strength' || blk.category === 'stretching');
    const targetZone = (blk && blk.targetZone && ZONE_META[blk.targetZone]) ? blk.targetZone : 'NONE';
    const zm = ZONE_META[targetZone] || ZONE_META.NONE;
    const dtSec = 1.2;

    const runnersMap = {};
    demoAthletes.forEach((a, idx) => {
      let spd = 0;
      let hr = 98 + (idx % 5) * 3;
      let zStatus = 'unknown';
      let zLabel = '—';

      if (a.stoppedByCoach) {
        spd = 0;
        hr = 104 + (idx % 4) * 3;
        zStatus = 'unknown';
        zLabel = '⏸ Stoppé';
      } else if (!isRunning) {
        spd = 0;
        hr = 102 + (idx % 5) * 2;
        zStatus = 'unknown';
        zLabel = '⏳ Prêt';
      } else if (isStationary) {
        spd = 0;
        hr = Math.round(114 + (idx % 6) * 3 + Math.sin((demoTickCount + idx) * 0.4) * 4);
        zStatus = 'inZone';
        zLabel = '💪 Sur place';
      } else {
        // Vitesse cible calculée individuellement sur la VMA de chaque coureur
        const minKmh = zm.minPct > 0 ? (a.vma * zm.minPct / 100) : (a.vma * 0.68);
        const maxKmh = zm.maxPct > 0 ? (a.vma * zm.maxPct / 100) : (a.vma * 0.80);
        const midKmh = (minKmh + maxKmh) / 2;
        const wave = Math.sin((demoTickCount * 0.28) + idx * 1.1) * 0.045;
        spd = Math.max(6.2, midKmh * (1 + a.bias + wave));
        const pctVma = spd / a.vma;
        hr = Math.min(194, Math.max(118, Math.round(108 + pctVma * 82 + Math.sin(demoTickCount + idx) * 2)));

        if (zm.minPct > 0) {
          if (spd < minKmh * 0.98) {
            zStatus = 'belowZone';
            zLabel = `🔵 Trop lent (${minKmh.toFixed(1)}–${maxKmh.toFixed(1)})`;
          } else if (spd > maxKmh * 1.02) {
            zStatus = 'aboveZone';
            zLabel = `🔴 Trop rapide (${minKmh.toFixed(1)}–${maxKmh.toFixed(1)})`;
          } else {
            zStatus = 'inZone';
            zLabel = `🟢 ${targetZone} (${minKmh.toFixed(1)}–${maxKmh.toFixed(1)})`;
          }
        } else {
          zStatus = 'inZone';
          zLabel = '🟢 Libre';
        }

        if (advancePosition) {
          const distM = (spd / 3.6) * dtSec;
          a.distance += distM / 1000;
          a.angleRad += (distM / a.radiusM) * (idx % 2 === 0 ? 1 : -1);
          const cosLat = Math.max(0.2, Math.cos(a.homeLat * Math.PI / 180));
          a.lat = a.homeLat + (a.radiusM * Math.cos(a.angleRad)) / 111320;
          a.lng = a.homeLng + (a.radiusM * Math.sin(a.angleRad)) / (111320 * cosLat);
        }
      }

      a.speed = spd;
      a.heartRate = hr;
      runnersMap[a.id] = {
        name: a.name,
        lat: a.lat,
        lng: a.lng,
        speed: Number(spd.toFixed(1)),
        distance: Number(a.distance.toFixed(2)),
        heartRate: hr,
        cadence: spd > 1 ? Math.round(162 + (spd - 8) * 2.1) : 0,
        groupId: a.group,
        colorIndex: idx,
        stoppedByCoach: a.stoppedByCoach,
        targetZoneStatus: zStatus,
        targetZoneLabel: zLabel,
        vmaKmh: a.vma
      };
    });
    sessionData.runners = runnersMap;
  }

  function startFranceDemo() {
    exitFranceDemo(true);
    detachSession();
    clearMapLayers();

    demoMode = true;
    demoTickCount = 0;
    activeCode = 'DEMOFRANCE';
    hasStartedOnce = true;
    currentFilter = 'all';
    targetedRunnerId = null;
    targetedRunnerName = '';
    mapAutoFitted = false;

    // Charger les 5 blocs vitrines dans le dock à chaud
    blockQueue = DEMO_SHOWCASE_BLOCKS.map((b) => ({ id: makeId(), ...b }));
    const initialBlock = blockToRtdbPayload(blockQueue[1], 1, true); // Seuil VMA Z4 actif
    blockSeq = 1;

    // Initialiser les 12 coureurs aux 4 coins de la France
    demoAthletes = FRANCE_DEMO_ROSTER.map((r, idx) => {
      const radiusM = 360 + (idx % 4) * 95;
      const angleRad = idx * 0.9;
      const cosLat = Math.max(0.2, Math.cos(r.lat * Math.PI / 180));
      return {
        id: r.id,
        name: r.name,
        city: r.city,
        homeLat: r.lat,
        homeLng: r.lng,
        lat: r.lat + (radiusM * Math.cos(angleRad)) / 111320,
        lng: r.lng + (radiusM * Math.sin(angleRad)) / (111320 * cosLat),
        radiusM,
        angleRad,
        vma: r.vma,
        group: r.group,
        bias: r.bias,
        distance: Number((1.15 + (r.vma - 12) * 0.14 + (idx % 3) * 0.08).toFixed(2)),
        speed: 0,
        heartRate: 152,
        stoppedByCoach: false
      };
    });

    sessionData = {
      coachId: 'demo_coach',
      accumulatedActiveMs: 420000,
      startedAtMs: Date.now(),
      coachName: 'Coach Démo',
      isActive: true,
      isRunning: true,
      maxRunners: 60,
      structureName: 'RunCrew Démo France',
      groupName: '4 Coins de la France',
      activeBlock: { ...initialBlock, accumulatedActiveMs: Math.min(180, Math.max(0, initialBlock.durationSec - 60)) * 1000 },
      runners: {}
    };

    // UI War Room en mode Démo
    if ($('cockpitDemoBanner')) $('cockpitDemoBanner').style.display = 'flex';
    if ($('btnEndCockpitSession')) $('btnEndCockpitSession').style.display = 'none';
    if ($('btnMinimizeCockpit')) $('btnMinimizeCockpit').style.display = 'none';
    if ($('cockpitLiveCode')) $('cockpitLiveCode').textContent = 'DEMOFRANCE';
    if ($('cockpitLiveGroupTag')) {
      $('cockpitLiveGroupTag').textContent = '🇫🇷 12 villes de France';
      $('cockpitLiveGroupTag').style.display = 'inline-flex';
    }
    if ($('cockpitRunnerMax')) $('cockpitRunnerMax').textContent = '60';
    if ($('cockpitEventLog')) $('cockpitEventLog').innerHTML = '';

    document.querySelectorAll('.filter-chip').forEach((b) => {
      b.classList.toggle('active', b.dataset.filter === 'all');
    });
    clearCockpitTarget();

    if ($('cockpitLiveView')) $('cockpitLiveView').style.display = 'flex';
    document.body.classList.add('cockpit-fullscreen-lock');

    updateDemoAthletesTick(false);
    renderLiveBlocksRow();

    setTimeout(() => {
      ensureMap();
      if (map) {
        map.invalidateSize();
        renderLiveState();
        const pts = demoAthletes.map((a) => [a.lat, a.lng]);
        if (pts.length > 1) {
          map.fitBounds(L.latLngBounds(pts).pad(0.14), { maxZoom: 7 });
          mapAutoFitted = true;
        }
      } else {
        renderLiveState();
      }
    }, 140);

    logCockpitEvent('🇫🇷 12 athlètes connectés (Lille, Brest, Paris, Lyon, Marseille, Fréjus…)');
    logCockpitEvent('⚡ Bloc actif : Seuil VMA Z4 — allures calculées sur la VMA de chacun');
    showToast('🇫🇷 Démo Live ouverte : 12 athlètes en direct ! Testez les blocs VMA, la carte Satellite et le TTS.');

    chronoInterval = setInterval(tickTimers, 1000);
    demoTickInterval = setInterval(() => {
      if (!demoMode) return;
      updateDemoAthletesTick(true);
      renderLiveState();
    }, 1200);
  }

  function exitFranceDemo(silent) {
    const wasDemo = demoMode;
    demoMode = false;
    if (demoTickInterval) {
      clearInterval(demoTickInterval);
      demoTickInterval = null;
    }
    if (chronoInterval) {
      clearInterval(chronoInterval);
      chronoInterval = null;
    }
    try {
      if (window.speechSynthesis) window.speechSynthesis.cancel();
    } catch (_) {}

    if (wasDemo) {
      clearMapLayers();
      activeCode = null;
      sessionData = null;
      demoAthletes = [];
      targetedRunnerId = null;
      targetedRunnerName = '';
      if ($('cockpitDemoBanner')) $('cockpitDemoBanner').style.display = 'none';
      if ($('btnEndCockpitSession')) $('btnEndCockpitSession').style.display = 'inline-flex';
      if ($('btnMinimizeCockpit')) $('btnMinimizeCockpit').style.display = 'inline-flex';
      if ($('cockpitLiveView')) $('cockpitLiveView').style.display = 'none';
      document.body.classList.remove('cockpit-fullscreen-lock');
      if (!silent) {
        showToast('Démo Live fermée.');
      }
    }
  }

  function exitDemoToRegister() {
    exitFranceDemo(true);
    if (typeof window.goToAuth === 'function') {
      window.goToAuth('register');
    } else {
      const el = $('acces');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  // ─── Bilans (historique Cloud partagé PC / Tablette / Téléphone : coachHistory/{uid}/sessions) ───
  async function refreshCoachBilans() {
    const container = $('coachBilansList');
    if (!container || !uid()) return;
    try {
      const owner = uid(), revision = workspaceRevision;
      const snap = await db.collection('coachHistory').doc(owner).collection('sessions').limit(40).get();
      if (owner !== uid() || revision !== workspaceRevision) return;
      const selector = $('coachBilansGroup');
      if (selector) selector.onchange = null;
      if (snap.empty) {
        container.innerHTML = '<div class="empty-state" style="margin-top:8px">Aucune séance archivée pour le moment. Les bilans apparaîtront ici (synchronisés entre PC, tablette et téléphone) dès que vous clôturerez une séance.</div>';
        return;
      }
      const docs = [];
      snap.forEach((doc) => {
        const s = doc.data() || {};
        if (!inWorkspace(s)) return;
        const rawTs = s.date || s.endedAt;
        const dt = rawTs && rawTs.toDate ? rawTs.toDate() : null;
        docs.push({ id: doc.id, s, ms: dt ? dt.getTime() : 0, dt });
      });
      docs.sort((a, b) => b.ms - a.ms);

      const render = () => {
        container.replaceChildren();
        if (owner !== uid() || revision !== workspaceRevision) return;
        const group = knownGroup(selector?.value);
        let shown = 0;
        for (const { s, dt } of docs) {
          if (shown === 25) break;
          const dateStr = dt ? dt.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Récent';
          const dur = formatMMSS(s.durationSeconds != null ? s.durationSeconds : (s.durationSec || 0));
          const all = Array.isArray(s.runners) ? s.runners : [];
          const runnersArr = group
            ? all.filter(r => r?.id && r.id !== 'deleted_user' && knownGroup(r.groupId) === group)
            : all;
          if (group && !runnersArr.length) continue;
          shown++;
          const count = group ? runnersArr.length : s.totalRunners != null ? s.totalRunners : (s.runnerCount != null ? s.runnerCount : runnersArr.length);
          const computedKm = runnersArr.reduce((acc, r) => acc + (Number(r && r.distance) || 0), 0);
          const km = Number(!group && s.totalDistanceKm != null ? s.totalDistanceKm : computedKm).toFixed(1);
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
        }
        if (!shown) container.textContent = 'Aucune participation enregistrée pour cette sélection.';
      };
      if (selector) selector.onchange = render;
      render();
    } catch (err) {
      console.warn('[BILANS] Lecture impossible:', err && err.message);
    }
  }

  // ─── API publique branchée sur club.js ───
  window.rcCockpit = {
    syncContext(newCtx) {
      const next = { ...ctx, ...newCtx };
      if (['clubId', 'structureKind', 'role'].some(k => next[k] !== ctx[k])) {
        workspaceRevision++;
        closeCurrentLive?.(true);
        if ($('coachBilansList')) $('coachBilansList').replaceChildren();
        if ($('coachBilansGroup')) {
          $('coachBilansGroup').onchange = null;
          $('coachBilansGroup').value = '';
        }
      }
      ctx = next;
      renderPendingReports();
      restoreAfterReload();
      rebuildGroupSelector();
      loadWebFavorites();
      if (blockQueue.length === 0 && activeTemplateId) {
        applyProTemplate(PRO_TEMPLATES[0], true);
      } else {
        renderTemplatesGrid();
        renderBlockQueue();
        renderLiveBlocksRow();
      }
      syncObjectiveInputUi();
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
    setTemplateCategory,
    saveCurrentAsFavorite,
    applyIntervalShortcut,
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
    refreshCoachBilans,
    startFranceDemo,
    exitFranceDemo,
    exitDemoToRegister
  });

  // Lancement direct depuis runcrew.fr via /club?demo=france
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('demo') === 'france') {
      setTimeout(() => startFranceDemo(), 220);
    }
  } catch (_) {}
})();
