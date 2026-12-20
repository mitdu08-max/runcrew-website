// Le test Flutter K2 compare chaque entrée au catalogue mobile.
const rcPlanning = (() => {
  'use strict';
  const catalogue = [
    {"id": "solo_progression", "name": "Endurance progressive", "minutes": 50, "steps": ["Mise en route · 15 min", "Endurance facile · 15 min", "Tempo contrôlé · 10 min", "Retour au calme · 10 min"]},
    {"id": "solo_run_walk", "name": "Marche et course", "minutes": 31, "steps": ["Marche active · 8 min", "6 × 2 min / 1 min · 18 min", "Marche souple · 5 min"]},
    {"id": "club_tempo", "name": "Tempo en groupes", "minutes": 50, "steps": ["Mise en route · 15 min", "5 × 3 min de tempo · 25 min", "Retour au calme · 10 min"]},
    {"id": "club_lines", "name": "Piste · lignes droites", "minutes": 37, "steps": ["Mise en route · 15 min", "6 lignes droites · 12 min", "Retour au calme · 10 min"]},
    {"id": "club_complete_2h", "name": "Séance Club Complète", "minutes": 95, "steps": ["Échauffement cardio progressif · 20 min", "Corps de séance Zone VMA · 40 min", "Récupération active · 15 min", "PPG & Gainage fin de séance · 20 min"]},
    {"id": "vma_3030", "name": "VMA Courte 10×30/30", "minutes": 35, "steps": ["Footing + gammes + 4 lignes droites · 15 min", "10× 30s VMA / 30s trot · 10 min", "Retour au calme · 10 min"]},
    {"id": "piste_8x400", "name": "Piste 8×400 m VMA", "minutes": 45, "steps": ["Échauffement piste + éducatifs · 15 min", "8× 400 m (récup 1 min) · 20 min", "Récupération piste herbe · 10 min"]},
    {"id": "pyramide_piste", "name": "Pyramide VMA 200-400-600", "minutes": 45, "steps": ["Échauffement progressif · 15 min", "Montée : 200m + 400m + 600m · 11 min", "Pause hydrique & trot léger · 4 min", "Descente : 400m + 200m rapide · 6 min", "Retour au calme · 10 min"]},
    {"id": "seuil_2x12", "name": "Seuil Lactique 2×12 min", "minutes": 52, "steps": ["Échauffement Z2 · 15 min", "1er bloc Seuil Z4 · 12 min", "Récupération active · 3 min", "2e bloc Seuil Z4 · 12 min", "Retour au calme · 10 min"]},
    {"id": "allure_10k_3x2000", "name": "Spécifique 10 km · 3×2000 m", "minutes": 55, "steps": ["Échauffement progressif · 15 min", "3× 2000 m allure 10 km · 30 min", "Retour au calme · 10 min"]},
    {"id": "trail_cotes_10x45", "name": "Côtes Puissance Trail", "minutes": 47, "steps": ["Approche sentier en Z2 · 15 min", "10× 45s Côte dynamique / Descente trot · 20 min", "Retour sentier souple · 12 min"]},
    {"id": "fartlek_nature", "name": "Fartlek Nature 45 min", "minutes": 45, "steps": ["Mise en route nature · 12 min", "10× 1 min rapide / 1 min cool · 20 min", "Retour au calme · 13 min"]},
    {"id": "sortie_longue_ppg", "name": "Sortie Progressive + PPG", "minutes": 70, "steps": ["Endurance fondamentale Z2 · 35 min", "Finish Tempo Marathon Z3 · 20 min", "Renfo & Gainage collectif · 15 min"]},
    {"id": "reprise_sante", "name": "Reprise & Santé · Alterné", "minutes": 40, "steps": ["Marche active & mobilité · 8 min", "6× 3 min footing doux / 1 min marche · 24 min", "Étirements & respiration · 8 min"]},
  ];
  const days = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  const fields = ['warmup', 'reps', 'effort', 'recovery', 'zone', 'cooldown'];
  const input = k => $('plan' + k[0].toUpperCase() + k.slice(1));
  let editing = null, roll = null;
  const seconds = w => (w.warmup + w.cooldown) * 60 + w.reps * (w.effort + w.recovery);

  function describe(w, detail = false) {
    if (!w) return 'Créneau seul · séance à préparer sur mobile';
    const model = catalogue.find(t => t.id === w.id);
    if (model) return model.name + ' · ' + model.minutes + ' min' +
      (detail ? '\n' + model.steps.join('\n') : '');
    if (w.id !== 'intervals') return 'Modèle indisponible';
    const total = seconds(w);
    return w.reps + ' × ' + w.effort + ' s / ' + w.recovery + ' s · ' + w.zone +
      ' · ' + Math.floor(total / 60) + ' min' + (total % 60 ? ' ' + total % 60 + ' s' : '') +
      (detail ? '\nÉchauffement ' + w.warmup + ' min · Retour au calme ' + w.cooldown + ' min' : '');
  }

  function workout() {
    const id = $('sessionWorkout').value;
    if (!id) return null;
    const w = { id };
    if (id === 'intervals') {
      for (const k of fields) w[k] = k === 'zone' ? input(k).value : Number(input(k).value);
    }
    return w;
  }

  function preview() {
    const w = workout();
    $('intervalBuilder').disabled = $('intervalBuilder').hidden = w?.id !== 'intervals';
    const tooLong = w?.id === 'intervals' && seconds(w) > 14400;
    $('workoutPreview').textContent = tooLong ? 'Limitez la séance à 4 heures.' : describe(w, true);
    $('sessionWorkout').setCustomValidity(tooLong ? 'Durée excessive.' : '');
  }

  function prepare(slot = null) {
    editing = slot;
    $('addSessionForm').reset();
    $('sessionCoachSelect').querySelector('[data-original]')?.remove();
    for (const field of ['title', 'day', 'time', 'location', 'coach']) {
      const el = $(field === 'coach' ? 'sessionCoachSelect' : 'session' + field[0].toUpperCase() + field.slice(1));
      el.disabled = !!slot;
      if (slot && field === 'coach') {
        const original = new Option((slot.coach || 'Responsable') + (slot.canAssign ? ' · conserver' : ''), slot.coach);
        original.dataset.original = 'true';
        el.add(original, 0);
        el.selectedIndex = 0;
        el.disabled = !slot.canAssign || currentRole !== 'owner';
      } else if (slot) el.value = slot[field];
    }
    $('modalAddSessionTitle').textContent = slot ? 'Modifier le contenu' : 'Programmer une séance';
    $('submitWorkout').textContent = slot ? 'Enregistrer le contenu' : 'Publier au calendrier';
    const w = slot?.workout;
    $('sessionWorkout').value = w?.id || '';
    if (w?.id === 'intervals') for (const k of fields) input(k).value = w[k];
    preview();
    openModal('modalAddSession');
  }

  async function call(payload) {
    const uid = auth.currentUser?.uid, clubId = currentClubId;
    if (!functionsEu || !uid || !clubId) throw new Error('Reconnectez-vous au portail.');
    const { data } = await functionsEu.httpsCallable('manageCoachPlanningSession')({ ...payload, clubId });
    if (auth.currentUser?.uid !== uid || currentClubId !== clubId || !data?.success) {
      throw new Error('Espace modifié. Rechargez la page.');
    }
    return data;
  }

  async function publish(event) {
    event.preventDefault();
    if ($('submitWorkout').disabled) return;
    const common = { workout: workout() };
    const selected = $('sessionCoachSelect').selectedOptions[0]?.dataset.coachId;
    if (editing?.canAssign && selected) common.assignedCoachId = selected;
    const payload = editing
      ? { ...common, action: 'update', sessionId: editing.id, revision: editing.revision }
      : { ...common, action: 'add', title: $('sessionTitle').value.trim(), day: $('sessionDay').value,
          time: $('sessionTime').value.trim(), location: $('sessionLocation').value.trim(),
          assignedCoachId: selected || '' };
    $('submitWorkout').disabled = true;
    try {
      const data = await call(payload);
      sessionsList = data.sessions;
      renderSessionsList();
      $('submitWorkout').disabled = false;
      closeModal('modalAddSession');
      showToast('Planning enregistré. Actualisez l’espace PRO sur mobile.');
    } catch (e) {
      showToast(e.message, true);
    } finally {
      $('submitWorkout').disabled = false;
    }
  }

  function nextDate(day, today = new Date()) {
    const weekday = days.indexOf(day);
    if (weekday < 0) return null;
    return new Date(today.getFullYear(), today.getMonth(), today.getDate() + (weekday + 7 - today.getDay()) % 7, 12);
  }
  const key = d => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  function discard() {
    return !roll?.dirty && !$('rollAlias').value.trim() || confirm('Quitter sans enregistrer les modifications de cet appel ?');
  }
  function count() {
    const n = status => roll.rows.filter(row => row.status === status).length;
    $('rollCount').textContent = n('present') + ' présents · ' + n('absent') + ' absents · ' + n('pending') + ' à pointer';
  }
  function draw() {
    $('rollList').replaceChildren();
    count();
    for (const row of roll.rows) {
      const line = document.createElement('div');
      line.className = 'roll-row';
      const name = document.createElement('span');
      name.textContent = row.alias;
      const select = document.createElement('select');
      select.setAttribute('aria-label', 'Statut de ' + row.alias);
      select.add(new Option('À pointer', 'pending'));
      select.add(new Option('Présent', 'present'));
      select.add(new Option('Absent', 'absent'));
      select.className = select.value = row.status;
      select.onchange = () => {
        select.className = row.status = select.value;
        roll.dirty = true;
        count();
      };
      const remove = document.createElement('button');
      remove.className = 'btn btn-outline btn-xs';
      remove.textContent = '×';
      remove.setAttribute('aria-label', 'Retirer ' + row.alias);
      remove.onclick = () => {
        roll.rows = roll.rows.filter(r => r !== row);
        roll.dirty = true;
        draw();
      };
      line.append(name, select, remove);
      $('rollList').append(line);
    }
  }

  function controls() {
    for (const id of ['previousRoll', 'nextRoll', 'reloadRoll']) $(id).disabled = roll.busy;
    $('saveRoll').disabled = roll.busy || !roll.ready;
    $('rollForm').inert = $('rollList').inert = $('saveRoll').disabled;
  }

  async function load(slot, date) {
    if (roll && (roll.busy || !discard())) return;
    const state = roll = { slot, date, busy: true };
    $('rollError').textContent = '';
    $('rollAlias').value = '';
    $('rollList').replaceChildren();
    $('rollTitle').textContent = slot.title;
    $('rollDate').textContent = date.toLocaleDateString('fr-FR', {dateStyle:'long'});
    $('rollCount').textContent = 'Chargement…';
    controls();
    try {
      const data = await call({ action: 'roll', sessionId: slot.id, date: key(date) });
      if (state !== roll) return;
      Object.assign(state, data, { ready: true });
      draw();
    } catch (e) {
      if (state !== roll) return;
      $('rollCount').textContent = '';
      $('rollError').textContent = e.message;
    } finally {
      if (state === roll) { state.busy = false; controls(); }
    }
  }

  function addAliases(e) {
    e?.preventDefault();
    const names = $('rollAlias').value.split(',').map(s => s.trim()).filter(Boolean);
    const all = [...roll.rows.map(r => r.alias), ...names];
    if (all.some(s => s.length > 32 || /[<>@]/.test(s)) || all.length > roll.capacity ||
        new Set(all.map(s => s.normalize('NFKC').toLowerCase())).size !== all.length) {
      $('rollError').textContent = 'Pseudos distincts de 32 caractères maximum. Capacité du groupe : ' + roll.capacity + '.';
      return false;
    }
    if (names.length) {
      roll.rows.push(...names.map(alias => ({alias, status:'pending'})));
      roll.dirty = true;
      $('rollAlias').value = $('rollError').textContent = '';
      draw();
      $('rollList').scrollTop = $('rollList').scrollHeight;
    }
    return true;
  }

  async function save() {
    if (roll.busy || !roll.ready || !addAliases()) return;
    const state = roll;
    state.busy = true;
    controls();
    try {
      const data = await call({ action:'saveRoll', sessionId: state.slot.id, date: key(state.date),
        rows: state.rows, revision: state.revision });
      if (state !== roll) return;
      // La révision chargée avec l'appel peut être plus récente que le modèle à l'écran.
      if (state.slot.revision === state.revision) state.slot.revision = data.revision;
      else void fetchSessions();
      state.dirty = state.busy = false;
      closeModal('modalRoll');
      showToast('Appel enregistré.');
    } catch (e) {
      if (state !== roll) return;
      state.busy = false;
      if (['functions/permission-denied', 'functions/not-found'].includes(e.code)) {
        state.ready = state.dirty = false;
        state.rows = [];
        $('rollAlias').value = '';
        draw();
      }
      $('rollError').textContent = e.message;
      controls();
    }
  }
  function reset() {
    roll = editing = null;
    $('rollList').replaceChildren();
    $('rollAlias').value = $('rollCount').textContent = $('rollError').textContent = '';
  }
  function canClose(id) {
    if (id === 'modalAddSession' && $('submitWorkout').disabled) return false;
    if (id === 'modalRoll') {
      if (roll?.busy || !discard()) return false;
      reset();
    }
    return true;
  }
  function init() {
    for (const t of catalogue) $('sessionWorkout').add(new Option(t.name + ' · ' + t.minutes + ' min', t.id));
    $('addSessionForm').oninput = preview;
    $('addSessionForm').onsubmit = publish;
    $('previousRoll').onclick = () => load(roll.slot, new Date(roll.date.getFullYear(), roll.date.getMonth(), roll.date.getDate()-7, 12));
    $('nextRoll').onclick = () => load(roll.slot, new Date(roll.date.getFullYear(), roll.date.getMonth(), roll.date.getDate()+7, 12));
    $('reloadRoll').onclick = () => load(roll.slot, roll.date);
    $('rollForm').onsubmit = addAliases;
    $('saveRoll').onclick = save;
  }
  function openRoll(slot) {
    const date = nextDate(slot.day);
    if (!date) return showToast('Jour du créneau inconnu.', true);
    openModal('modalRoll');
    load(slot, date);
  }
  return { init, prepare, call, describe, nextDate, key, openRoll, reset, canClose };
})();
