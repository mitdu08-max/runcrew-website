/* RunCrew — Espace Club & Coach (runcrew.fr/club)
   Dépend des SDK Firebase compat chargés dans <head> et de /js/site.js. Chargé en defer. */

// ─── Configuration Firebase Web ───
const firebaseConfig = {
  apiKey: "AIzaSyDBZN64PqkoFARkF0sFAsxcvhbVDEm8eaE",
  authDomain: "runcrew-89257.firebaseapp.com",
  projectId: "runcrew-89257",
  storageBucket: "runcrew-89257.firebasestorage.app",
  messagingSenderId: "903695840840",
  appId: "1:903695840840:web:a17bb21c91380e679a0a7d",
  databaseURL: "https://runcrew-89257-default-rtdb.firebaseio.com"
};
if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const auth = firebase.auth();
const rtdb = firebase.database ? firebase.database() : null;
const storage = firebase.storage ? firebase.storage() : null;
const functionsEu = firebase.app().functions ? firebase.app().functions('europe-west1') : null;

// ─── Catalogue des 4 formules équilibrées ───
const PLANS = {
  coach_10: {
    id: 'coach_10',
    kind: 'coach',
    name: 'Coach 10',
    monthlyLabel: '19,90 € / mois',
    annualLabel: '199 € / an',
    maxMembers: 10,
    maxLiveRunners: 10,
    maxCoaches: 1,
    capacityBadge: 'Jusqu\'à 10 en direct',
    capacitySummary: '10 sportifs en direct · 1 coach',
    summaryDesc: '1 accès Coach confidentiel, code séance modifiable à volonté, 0 € pour vos 10 athlètes.'
  },
  coach_25: {
    id: 'coach_25',
    kind: 'coach',
    name: 'Coach 25',
    monthlyLabel: '34,90 € / mois',
    annualLabel: '349 € / an',
    maxMembers: 25,
    maxLiveRunners: 25,
    maxCoaches: 1,
    capacityBadge: 'Jusqu\'à 25 en direct',
    capacitySummary: '25 sportifs en direct · 1 coach',
    summaryDesc: '1 accès Coach confidentiel, groupes A/B, code séance modifiable, suivi live Europe.'
  },
  club_60: {
    id: 'club_60',
    kind: 'club',
    name: 'Club 60',
    monthlyLabel: '59 € / mois',
    annualLabel: '590 € / an',
    maxMembers: 60,
    maxLiveRunners: 60,
    maxCoaches: null,
    capacityBadge: 'Jusqu\'à 60 licenciés',
    capacitySummary: '60 licenciés · coachs illimités',
    summaryDesc: 'Entraîneurs illimités (codes perso), logo & couleurs du club, 0 € pour vos licenciés.'
  },
  club_150: {
    id: 'club_150',
    kind: 'club',
    name: 'Club 150',
    monthlyLabel: '89 € / mois',
    annualLabel: '890 € / an',
    maxMembers: 150,
    maxLiveRunners: 150,
    maxCoaches: null,
    capacityBadge: 'Jusqu\'à 150 licenciés',
    capacitySummary: '150 licenciés · coachs illimités',
    summaryDesc: 'Entraîneurs illimités (ex. 8+ coachs), séances en parallèle par groupe, facture club PDF.'
  }
};

function getPlan(planId) {
  return PLANS[planId] || PLANS.club_60;
}

// ─── État local ───
let currentClub = null;
let currentClubId = null;
let currentRole = 'owner'; // 'owner' (Président / Coach solo) | 'coach' (Entraîneur assigné restreint)
let currentCoachProfile = null;
let coachesList = [];
let sessionsList = [];
let billingCycle = 'monthly';
let structureMode = 'club';
let regLogoDataUrl = '';
let regAccentColor = '#FF5500';
let editLogoDataUrl = '';
let editAccentColor = '#FF5500';
let toastTimer = null;

// ─── Utilitaires ───
const $ = (id) => document.getElementById(id);

function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function showToast(msg, isError) {
  const el = $('rcToast');
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle('err', !!isError);
  el.classList.add('visible');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('visible'), 3600);
}

function copyText(text, successMsg) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => showToast(successMsg || 'Copié dans le presse-papiers.'))
      .catch(() => fallbackCopy(text, successMsg));
  } else {
    fallbackCopy(text, successMsg);
  }
}

function fallbackCopy(text, successMsg) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast(successMsg || 'Copié dans le presse-papiers.');
  } catch (_) {
    showToast('Copie manuelle requise.', true);
  } finally {
    document.body.removeChild(ta);
  }
}

function randomToken(len) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(len);
  if (window.crypto && window.crypto.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < len; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let out = '';
  for (let i = 0; i < len; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

function generateCoachActivationCode() {
  return `RC-${randomToken(4)}-${randomToken(4)}`;
}

function generateCoachSessionCode(nameSeed) {
  const clean = String(nameSeed || 'COACH').replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 4).padEnd(3, 'C');
  return `${clean}${randomToken(4)}`;
}

function showError(box, msg, info) {
  box.textContent = msg;
  box.classList.toggle('info', !!info);
  box.style.display = 'block';
}
function hideError(box) { box.style.display = 'none'; box.classList.remove('info'); }

function authMessage(err) {
  const map = {
    'auth/wrong-password': "Mot de passe incorrect.",
    'auth/invalid-credential': "Email ou mot de passe incorrect.",
    'auth/invalid-login-credentials': "Email ou mot de passe incorrect.",
    'auth/user-not-found': "Aucun espace enregistré avec cet email.",
    'auth/invalid-email': "Format d'email invalide.",
    'auth/weak-password': "Le mot de passe doit comporter au moins 8 caractères.",
    'auth/too-many-requests': "Trop de tentatives. Réessayez dans quelques minutes.",
    'auth/network-request-failed': "Connexion impossible. Vérifiez votre accès internet.",
    'auth/email-already-in-use': "Un compte existe déjà avec cet email. Connectez-vous ou utilisez « Mot de passe oublié »."
  };
  return map[err && err.code] || (err && err.message) || "Une erreur est survenue.";
}

// ─── Compression logo en carré 192×192 (stocké dans Firestore sans Storage) ───
function resizeImageToDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Format image non reconnu (PNG, JPG ou WebP attendu).'));
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      reject(new Error('Image trop lourde (6 Mo maximum).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Image invalide ou corrompue.'));
      img.onload = () => {
        const size = 192;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.fillStyle = '#090E17';
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function renderAvatarEl(el, logoUrl, fallbackText, accentColor) {
  if (!el) return;
  el.style.background = accentColor || '#FF5500';
  if (logoUrl) {
    el.innerHTML = `<img src="${esc(logoUrl)}" alt="Logo">`;
  } else {
    el.textContent = (fallbackText || 'R').trim().charAt(0).toUpperCase() || 'R';
  }
}

function triggerLogoUpload(scope) {
  const input = $(scope === 'edit' ? 'editLogoInput' : 'regLogoInput');
  if (input) input.click();
}

function clearLogo(scope) {
  if (scope === 'edit') {
    editLogoDataUrl = '';
    $('editLogoInput').value = '';
    $('editLogoClearBtn').style.display = 'none';
    renderAvatarEl($('editLogoPreview'), '', $('editClubName').value || 'C', editAccentColor);
  } else {
    regLogoDataUrl = '';
    $('regLogoInput').value = '';
    $('regLogoClearBtn').style.display = 'none';
    renderAvatarEl($('regLogoPreview'), '', $('regClubName').value || 'R', regAccentColor);
  }
}

function pickColor(arg) {
  const [scope, hex] = String(arg || '').split(':');
  if (!hex) return;
  const container = $(scope === 'edit' ? 'editColorSwatches' : 'regColorSwatches');
  if (container) {
    container.querySelectorAll('.color-swatch').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.arg === arg);
    });
  }
  if (scope === 'edit') {
    editAccentColor = hex;
    renderAvatarEl($('editLogoPreview'), editLogoDataUrl, $('editClubName').value || 'C', editAccentColor);
  } else {
    regAccentColor = hex;
    renderAvatarEl($('regLogoPreview'), regLogoDataUrl, $('regClubName').value || 'R', regAccentColor);
  }
}

$('regLogoInput').addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    regLogoDataUrl = await resizeImageToDataUrl(file);
    renderAvatarEl($('regLogoPreview'), regLogoDataUrl, $('regClubName').value, regAccentColor);
    $('regLogoClearBtn').style.display = 'inline-flex';
    showToast('Logo importé.');
  } catch (err) {
    showToast(err.message, true);
  }
});

$('editLogoInput').addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    editLogoDataUrl = await resizeImageToDataUrl(file);
    renderAvatarEl($('editLogoPreview'), editLogoDataUrl, $('editClubName').value, editAccentColor);
    $('editLogoClearBtn').style.display = 'inline-flex';
    showToast('Logo prêt — cliquez sur « Enregistrer les modifications ».');
  } catch (err) {
    showToast(err.message, true);
  }
});

$('regClubName').addEventListener('input', () => {
  if (!regLogoDataUrl) {
    renderAvatarEl($('regLogoPreview'), '', $('regClubName').value || 'R', regAccentColor);
  }
});

// ─── Grille tarifaire & sélection de formule ───
function setBillingCycle(cycle) {
  billingCycle = cycle === 'annual' ? 'annual' : 'monthly';
  $('billMonthlyBtn').classList.toggle('active', billingCycle === 'monthly');
  $('billAnnualBtn').classList.toggle('active', billingCycle === 'annual');
  document.querySelectorAll('[data-price-monthly]').forEach((el) => {
    el.textContent = billingCycle === 'annual' ? el.dataset.priceAnnual : el.dataset.priceMonthly;
  });
  document.querySelectorAll('[data-unit-monthly]').forEach((el) => {
    el.textContent = billingCycle === 'annual' ? el.dataset.unitAnnual : el.dataset.unitMonthly;
  });
  document.querySelectorAll('[data-sub-monthly]').forEach((el) => {
    el.textContent = billingCycle === 'annual' ? el.dataset.subAnnual : el.dataset.subMonthly;
  });
  if ($('regBillingCycle')) {
    $('regBillingCycle').value = billingCycle;
    updateRegPlanSummary();
  }
}

function setStructureMode(mode) {
  structureMode = mode === 'coach' ? 'coach' : 'club';
  $('modeClubBtn').classList.toggle('active', structureMode === 'club');
  $('modeCoachBtn').classList.toggle('active', structureMode === 'coach');

  const isCoach = structureMode === 'coach';
  $('regClubNameLabel').innerHTML = isCoach
    ? 'Nom de votre activité / coaching sportif <span class="req">*</span>'
    : 'Nom officiel du club ou de l\'association <span class="req">*</span>';
  $('regClubName').placeholder = isCoach
    ? 'Ex : Coaching Marc Running, Coach Trail 83…'
    : 'Ex : Athlétic Club Estérel, Team Trail 83…';
  $('regMemberCountLabel').innerHTML = isCoach
    ? 'Nombre d\'athlètes suivis estimé <span class="req">*</span>'
    : 'Nombre de licenciés / athlètes estimé <span class="req">*</span>';

  if (isCoach) {
    $('regClubType').value = 'coach_pro';
    $('regContactRole').value = 'coach_solo';
    if ($('regPlanSelect').value.startsWith('club_')) $('regPlanSelect').value = 'coach_10';
    $('regMemberCount').value = '1-10';
    $('regFirstCoachTitle').style.display = 'none';
    $('regFirstCoachRow').style.display = 'none';
  } else {
    if ($('regClubType').value === 'coach_pro') $('regClubType').value = 'athle';
    if ($('regContactRole').value === 'coach_solo') $('regContactRole').value = 'president';
    if ($('regPlanSelect').value.startsWith('coach_')) $('regPlanSelect').value = 'club_60';
    $('regFirstCoachTitle').style.display = 'flex';
    $('regFirstCoachRow').style.display = 'grid';
  }
  updateRegPlanSummary();
}

function selectPlan(planId) {
  const plan = getPlan(planId);
  setStructureMode(plan.kind);
  $('regPlanSelect').value = plan.id;
  $('regBillingCycle').value = billingCycle;
  if (plan.id === 'coach_10') $('regMemberCount').value = '1-10';
  else if (plan.id === 'coach_25') $('regMemberCount').value = '10-25';
  else if (plan.id === 'club_60') $('regMemberCount').value = '25-60';
  else if (plan.id === 'club_150') $('regMemberCount').value = '60-150';

  document.querySelectorAll('[data-plan-card]').forEach((c) => {
    c.classList.toggle('selected', c.dataset.planCard === plan.id);
  });
  updateRegPlanSummary();
  goToAuth('register');
}

function updateRegPlanSummary() {
  const plan = getPlan($('regPlanSelect').value);
  const cycle = $('regBillingCycle').value === 'annual' ? 'annual' : 'monthly';
  $('regSummaryTitle').textContent = `${plan.name} · ${plan.capacityBadge}`;
  $('regSummaryDesc').textContent = plan.summaryDesc;
  $('regSummaryPrice').textContent = cycle === 'annual' ? plan.annualLabel : plan.monthlyLabel;
}

$('regPlanSelect').addEventListener('change', () => {
  const plan = getPlan($('regPlanSelect').value);
  if (plan.kind !== structureMode) {
    structureMode = plan.kind;
    $('modeClubBtn').classList.toggle('active', structureMode === 'club');
    $('modeCoachBtn').classList.toggle('active', structureMode === 'coach');
    $('regFirstCoachTitle').style.display = structureMode === 'coach' ? 'none' : 'flex';
    $('regFirstCoachRow').style.display = structureMode === 'coach' ? 'none' : 'grid';
  }
  updateRegPlanSummary();
});
$('regBillingCycle').addEventListener('change', updateRegPlanSummary);

// ─── Onglets inscription / connexion / accès entraîneur ───
function showAuthTab(type) {
  const mode = (type === 'login' || type === 'coach') ? type : 'register';
  $('registerFormBox').style.display = mode === 'register' ? 'block' : 'none';
  $('loginFormBox').style.display = mode === 'login' ? 'block' : 'none';
  if ($('coachAccessFormBox')) {
    $('coachAccessFormBox').style.display = mode === 'coach' ? 'block' : 'none';
  }
  $('tabBtnRegister').classList.toggle('active', mode === 'register');
  $('tabBtnLogin').classList.toggle('active', mode === 'login');
  if ($('tabBtnCoachAccess')) {
    $('tabBtnCoachAccess').classList.toggle('active', mode === 'coach');
  }
}

function goToAuth(type) {
  showAuthTab(type);
  $('acces').scrollIntoView({ behavior: 'smooth', block: 'start' });
  setTimeout(() => {
    const id = type === 'login' ? 'loginEmail' : (type === 'coach' ? 'coachSecretCodeInput' : 'regClubName');
    const f = $(id);
    if (f) f.focus({ preventScroll: true });
  }, 450);
}

// ─── Écouteur d'authentification ───
auth.onAuthStateChanged(async (user) => {
  if (user) {
    const hasClub = await loadClubData(user.uid);
    if (!hasClub) {
      const hasCoach = await tryLoadAssignedCoachAccess();
      if (!hasCoach) syncVisitorAuthBanner(user);
    }
  } else {
    currentRole = 'owner';
    currentCoachProfile = null;
    syncVisitorAuthBanner(null);
    showVisitor();
  }
});

function syncVisitorAuthBanner(user) {
  const banner = $('regConnectedBanner');
  const googleBox = $('regGoogleBox');
  const pwdField = $('regPasswordField');
  const pwdInput = $('regPassword');
  const emailInput = $('regEmail');

  // Synchronise aussi le formulaire d'accès entraîneur
  const coachBanner = $('coachAuthConnectedBanner');
  const coachLoginBlock = $('coachAuthLoginBlock');
  if (coachBanner && coachLoginBlock) {
    if (user && user.email) {
      $('coachAuthConnectedEmail').textContent = user.email;
      coachBanner.style.display = 'flex';
      coachLoginBlock.style.display = 'none';
    } else {
      coachBanner.style.display = 'none';
      coachLoginBlock.style.display = 'block';
    }
  }

  if (!banner || !pwdField || !pwdInput || !emailInput) return;

  if (user && user.email) {
    $('regConnectedEmail').textContent = user.email;
    banner.style.display = 'flex';
    if (googleBox) googleBox.style.display = 'none';
    emailInput.value = user.email;
    emailInput.readOnly = true;
    if (user.displayName && !$('regContactName').value.trim()) {
      $('regContactName').value = user.displayName;
    }
    pwdField.style.display = 'none';
    pwdInput.required = false;
    pwdInput.value = '';
  } else {
    banner.style.display = 'none';
    if (googleBox) googleBox.style.display = 'flex';
    emailInput.readOnly = false;
    pwdField.style.display = 'block';
    pwdInput.required = true;
  }
}

async function signInWithGoogleCoach() {
  const errBox = $('coachAccessErrorBox');
  hideError(errBox);
  try {
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await auth.signInWithPopup(provider);
    syncVisitorAuthBanner(cred.user);
    const hasCoach = await tryLoadAssignedCoachAccess();
    if (!hasCoach) {
      showToast('Connecté ! Saisissez maintenant votre code confidentiel Coach.');
      if ($('coachSecretCodeInput')) $('coachSecretCodeInput').focus();
    }
  } catch (err) {
    if (err && (err.code === 'auth/popup-closed-by-user' || err.code === 'auth/cancelled-popup-request')) return;
    if (err && err.code === 'auth/unauthorized-domain') {
      showError(errBox, "La connexion Google n'est pas autorisée sur ce domaine. Saisissez votre e-mail et mot de passe RunCrew.");
      return;
    }
    showError(errBox, authMessage(err));
  }
}

async function tryLoadAssignedCoachAccess() {
  if (!functionsEu || !auth.currentUser) return false;
  try {
    const fn = functionsEu.httpsCallable('refreshCoachAccess');
    const res = await fn({});
    const data = res && res.data ? res.data : null;
    if (data && data.active === true && data.profile) {
      openAssignedCoachDashboard(data.profile, Array.isArray(data.sessions) ? data.sessions : []);
      return true;
    }
  } catch (err) {
    console.warn('[COACH_PORTAL] refreshCoachAccess ignoré:', err && err.message);
  }
  return false;
}

function openAssignedCoachDashboard(profile, sessions) {
  currentRole = 'coach';
  currentCoachProfile = profile;
  currentClubId = profile.clubId;
  currentClub = {
    clubName: profile.clubName,
    planId: profile.planId,
    structureKind: profile.structureKind,
    accentColor: profile.accentColor || '#FF5500',
    logoDataUrl: profile.logoDataUrl || '',
    clubCode: profile.sessionCode || profile.clubCode || '',
    city: profile.city || '',
    contactName: profile.coachName || 'Entraîneur',
    groupName: profile.groupName || 'Mon groupe',
    maxLiveRunners: profile.maxLiveRunners || 50,
    maxMembers: profile.maxMembers || 50,
    billingCycle: 'monthly',
    subscriptionStatus: 'active'
  };
  sessionsList = Array.isArray(sessions) ? sessions : [];
  renderDashboard();
  renderSessionsList();
  // Pré-remplit le sélecteur d'entraîneur dans la modale Planning
  const sel = $('sessionCoachSelect');
  if (sel) {
    sel.innerHTML = `<option value="${esc(profile.coachName || 'Coach')}">${esc(profile.coachName || 'Coach')} (${esc(profile.groupName || 'Mon groupe')})</option>`;
  }
  switchDashTab('cockpit');
}

if ($('coachCodeLoginForm')) {
  $('coachCodeLoginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = $('coachAccessErrorBox');
    hideError(errBox);
    const secret = ($('coachSecretCodeInput').value || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (secret.length < 6) {
      showError(errBox, 'Saisissez votre code confidentiel Coach (6 à 20 caractères).');
      return;
    }

    const btn = $('coachSecretSubmitBtn');
    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Vérification du code…';
    try {
      if (!auth.currentUser) {
        const email = ($('coachLoginEmail').value || '').trim().toLowerCase();
        const password = $('coachLoginPassword').value || '';
        if (!email || !password) {
          throw new Error("Connectez-vous d'abord avec Google ou votre e-mail + mot de passe RunCrew.");
        }
        try {
          await auth.signInWithEmailAndPassword(email, password);
        } catch (signInErr) {
          if (signInErr && (signInErr.code === 'auth/user-not-found' || signInErr.code === 'auth/invalid-credential')) {
            throw new Error("Compte introuvable ou mot de passe incorrect. Utilisez votre compte RunCrew ou Google.");
          }
          throw signInErr;
        }
      }
      if (!functionsEu) throw new Error('Service Cloud Functions indisponible.');
      const fn = functionsEu.httpsCallable('activateCoachCode');
      const res = await fn({ code: secret });
      const data = res && res.data ? res.data : {};
      if (!data.success || !data.profile) {
        throw new Error(data.error || 'Code confidentiel invalide ou révoqué.');
      }
      if (data.profile.role === 'owner') {
        // Le responsable a saisi son code admin : on vérifie s'il est propriétaire
        const hasClub = await loadClubData(auth.currentUser.uid);
        if (hasClub) {
          showToast('Espace Club ouvert !');
          return;
        }
      }
      openAssignedCoachDashboard(data.profile, Array.isArray(data.sessions) ? data.sessions : []);
      showToast(`Cockpit Entraîneur ouvert (${data.profile.clubName}) !`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      showError(errBox, err && err.message ? err.message : authMessage(err));
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
    }
  });
}

async function signInWithGoogleClub() {
  const errBox = $('loginFormBox').style.display !== 'none' ? $('loginErrorBox') : $('regErrorBox');
  hideError(errBox);
  try {
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await auth.signInWithPopup(provider);
    const hasClub = await loadClubData(cred.user.uid);
    if (hasClub) {
      showToast('Connexion réussie !');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      showAuthTab('register');
      syncVisitorAuthBanner(cred.user);
      showToast(`Connecté (${cred.user.email}) — complétez la fiche pour créer votre espace.`);
      $('acces').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  } catch (err) {
    if (err && (err.code === 'auth/popup-closed-by-user' || err.code === 'auth/cancelled-popup-request')) return;
    if (err && err.code === 'auth/unauthorized-domain') {
      showError(errBox, "La connexion Google n'est pas encore autorisée sur ce domaine. Utilisez votre e-mail ou « Recevoir un lien pour définir un mot de passe ».");
      return;
    }
    showError(errBox, authMessage(err));
  }
}

async function switchAuthAccount() {
  await auth.signOut();
  syncVisitorAuthBanner(null);
  $('regEmail').value = '';
  hideError($('regErrorBox'));
  showToast('Vous pouvez saisir un autre compte.');
}

async function sendRegisterPasswordReset() {
  const errBox = $('regErrorBox');
  const email = $('regEmail').value.trim().toLowerCase();
  if (!email) {
    showError(errBox, "Saisissez d'abord votre adresse e-mail.");
    $('regEmail').focus();
    return;
  }
  try {
    await auth.sendPasswordResetEmail(email);
    showError(errBox, `Un e-mail vient d'être envoyé à ${email} pour définir votre mot de passe RunCrew (vérifiez vos spams). Revenez ensuite ici avec ce mot de passe.`, true);
  } catch (err) {
    showError(errBox, authMessage(err));
  }
}

function showVisitor() {
  $('visitorView').style.display = 'block';
  $('dashboardView').style.display = 'none';
  $('navVisitorLinks').style.display = 'flex';
  $('navUserLinks').style.display = 'none';
}

// ─── Chargement des données du club ───
async function loadClubData(uid) {
  try {
    const snap = await db.collection('clubs').where('ownerUid', '==', uid).limit(1).get();
    if (snap.empty) {
      const userEmail = auth.currentUser && auth.currentUser.email ? auth.currentUser.email.toLowerCase() : '';
      if (userEmail) {
        try {
          const snapByEmail = await db.collection('clubs').where('email', '==', userEmail).limit(1).get();
          if (!snapByEmail.empty) {
            currentClubId = snapByEmail.docs[0].id;
            currentClub = snapByEmail.docs[0].data();
          }
        } catch (_) {}
      }
    } else {
      currentClubId = snap.docs[0].id;
      currentClub = snap.docs[0].data();
    }

    if (currentClub) {
      currentRole = 'owner';
      currentCoachProfile = null;
      // Garantit qu'un code confidentiel d'activation Coach existe même sur les comptes pilotes existants
      if (!currentClub.adminCoachCode) {
        const newSecret = generateCoachActivationCode();
        currentClub.adminCoachCode = newSecret;
        try {
          await db.collection('clubs').doc(currentClubId).update({ adminCoachCode: newSecret });
        } catch (_) {}
      }
      renderDashboard();
      await fetchCoaches();
      await fetchSessions();
      return true;
    }
    showVisitor();
    return false;
  } catch (err) {
    console.error("Erreur chargement club :", err);
    showVisitor();
    return false;
  }
}

// ─── Rendu du tableau de bord V2 (Président / Coach solo / Entraîneur assigné) ───
function renderDashboard() {
  const isAssignedCoach = currentRole === 'coach';
  $('visitorView').style.display = 'none';
  $('dashboardView').style.display = 'block';
  $('dashboardView').dataset.role = isAssignedCoach ? 'coach' : 'owner';
  $('navVisitorLinks').style.display = 'none';
  $('navUserLinks').style.display = 'flex';

  const plan = getPlan(currentClub.planId || (currentClub.clubType === 'coach_pro' ? 'coach_10' : 'club_60'));
  const cycle = currentClub.billingCycle === 'annual' ? 'annual' : 'monthly';
  const accent = currentClub.accentColor || '#FF5500';
  const logo = currentClub.logoDataUrl || '';
  const name = currentClub.clubName || 'Votre espace';
  const isSoloCoach = plan.kind === 'coach';

  document.documentElement.style.setProperty('--club-accent', accent);

  $('navClubName').textContent = isAssignedCoach
    ? `${name} · Entraîneur`
    : name;
  $('dashClubNameTitle').textContent = name;
  renderAvatarEl($('dashAvatar'), logo, name, accent);

  $('dashPlanBadge').textContent = isAssignedCoach
    ? `Entraîneur · ${currentClub.groupName || 'Mon groupe'}`
    : `${plan.name} · ${cycle === 'annual' ? 'Annuel' : 'Mensuel'}`;
  $('dashCapacityBadge').textContent = plan.capacityBadge;
  $('dashCityMeta').textContent = currentClub.city || 'France';
  $('dashContactMeta').textContent = isAssignedCoach
    ? `Coach : ${currentClub.contactName || 'Entraîneur'}`
    : (currentClub.contactName ? `Responsable : ${currentClub.contactName}` : (currentClub.email || ''));
  $('dashClubCodeText').textContent = currentClub.clubCode || 'CODE';
  if (!isAssignedCoach) {
    $('dashAdminCoachCode').textContent = currentClub.adminCoachCode || 'RC-XXXX-XXXX';
  }

  // Adaptation Coach Solo vs Club Multi-Entraîneurs vs Entraîneur assigné
  $('dashMemberCodeTitle').textContent = isAssignedCoach
    ? `Votre code séance (${currentClub.groupName || 'Mon groupe'})`
    : (isSoloCoach
        ? 'Votre code séance athlètes (modifiable)'
        : 'Code officiel d\'invitation licenciés');
  $('dashMemberCodeDesc').innerHTML = isAssignedCoach
    ? 'Partagez ce code aux sportifs de votre groupe : ils rejoignent votre séance <strong>gratuitement</strong> dans l\'app RunCrew.'
    : (isSoloCoach
        ? `Partagez ce code aux <strong>${plan.maxLiveRunners} sportifs</strong> de votre séance en direct : vous pouvez le changer quand vous voulez.`
        : 'Donnez ce code à vos coureurs : ils rejoignent votre club <strong>gratuitement</strong> dans l\'app RunCrew.');

  if (!isAssignedCoach) {
    $('tabCoachesTitle').textContent = isSoloCoach ? 'Mon profil Coach & code séance' : 'Équipe des entraîneurs & groupes';
    $('tabCoachesSubtitle').textContent = isSoloCoach
      ? `Formule ${plan.name} : 1 coach inclus, jusqu'à ${plan.maxLiveRunners} sportifs simultanés en direct.`
      : 'Entraîneurs illimités : chacun dispose de son code confidentiel d\'activation Coach et de son propre code séance modifiable pour son groupe.';

    // Fiche & Formule
    editLogoDataUrl = logo;
    editAccentColor = accent;
    renderAvatarEl($('editLogoPreview'), editLogoDataUrl, name, editAccentColor);
    $('editLogoClearBtn').style.display = editLogoDataUrl ? 'inline-flex' : 'none';
    $('editColorSwatches').querySelectorAll('.color-swatch').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.arg === `edit:${accent}`);
    });

    $('editClubName').value = currentClub.clubName || '';
    $('editCity').value = currentClub.city || '';
    $('editPostalCode').value = currentClub.postalCode || '';
    $('editContactName').value = currentClub.contactName || '';
    $('editPhone').value = currentClub.phone || '';

    $('settingsPlanName').textContent = plan.name;
    $('settingsPlanCap').textContent = plan.capacitySummary;
    $('settingsPlanPrice').textContent = cycle === 'annual' ? plan.annualLabel : plan.monthlyLabel;
    $('settingsPlanState').textContent = currentClub.subscriptionStatus === 'active'
      ? 'Abonnement actif'
      : 'Espace configuré (facturation directe / pilote)';
    $('editPlanSelect').value = plan.id;
    $('editBillingSelect').value = cycle;
  }

  $('statCapacityMax').textContent = String(plan.maxMembers);
  $('statCapacityLabel').textContent = isSoloCoach ? 'Max en direct' : 'Capacité licenciés';
  $('statMembersCount').textContent = currentClub.memberCount || '–';

  // Synchronise le Cockpit Live PC (avec la liste des groupes/codes entraîneurs)
  syncCockpitContext();
}

function syncCockpitContext() {
  if (!currentClub || !window.rcCockpit || typeof window.rcCockpit.syncContext !== 'function') return;
  const plan = getPlan(currentClub.planId || (currentClub.clubType === 'coach_pro' ? 'coach_10' : 'club_60'));
  const isSoloCoach = plan.kind === 'coach';
  window.rcCockpit.syncContext({
    clubId: currentClubId,
    clubName: currentClub.clubName || 'Votre espace',
    structureKind: isSoloCoach ? 'coach' : 'club',
    sessionCode: currentClub.clubCode || '',
    groupName: currentClub.groupName || (isSoloCoach ? 'Séance en direct' : 'Groupe principal'),
    coachName: currentClub.contactName || (auth.currentUser && auth.currentUser.displayName) || 'Coach',
    maxRunners: plan.maxLiveRunners || 50,
    accentColor: currentClub.accentColor || '#FF5500',
    role: currentRole,
    coaches: coachesList.map((c) => ({
      id: c.id,
      name: `${c.firstname || ''} ${c.lastname || ''}`.trim() || 'Coach',
      groupName: c.groupName || c.specialty || 'Groupe',
      sessionCode: c.sessionCode || ''
    }))
  });
}

// ─── Entraîneurs & Codes individuels ───
async function fetchCoaches() {
  if (!currentClubId) return;
  try {
    const coachesSnap = await db.collection('clubs').doc(currentClubId).collection('coaches').get();
    coachesList = [];
    const patches = [];
    coachesSnap.forEach((doc) => {
      const c = { id: doc.id, ...doc.data() };
      const update = {};
      if (!c.activationCode) {
        c.activationCode = generateCoachActivationCode();
        update.activationCode = c.activationCode;
      }
      if (!c.sessionCode) {
        c.sessionCode = generateCoachSessionCode(c.firstname || currentClub.clubCode);
        update.sessionCode = c.sessionCode;
      }
      if (!c.groupName) {
        c.groupName = c.specialty || 'Groupe principal';
      }
      if (Object.keys(update).length > 0) {
        patches.push(db.collection('clubs').doc(currentClubId).collection('coaches').doc(doc.id).update(update).catch(() => {}));
      }
      coachesList.push(c);
    });
    if (patches.length > 0) await Promise.all(patches);

    // Crée automatiquement le premier coach si saisi à l'inscription ou si Coach Solo
    if (coachesList.length === 0 && (currentClub.coachesRaw || currentClub.planId === 'coach_10' || currentClub.planId === 'coach_25')) {
      const firstName = currentClub.coachesRaw || currentClub.contactName || 'Coach principal';
      const data = {
        firstname: firstName,
        lastname: '',
        groupName: currentClub.firstCoachGroup || 'Groupe principal',
        specialty: 'Entraîneur référent',
        phone: currentClub.phone || '',
        activationCode: currentClub.adminCoachCode || generateCoachActivationCode(),
        sessionCode: currentClub.clubCode || generateCoachSessionCode(firstName)
      };
      const ref = await db.collection('clubs').doc(currentClubId).collection('coaches').add({
        ...data,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      coachesList.push({ id: ref.id, ...data });
    }
    renderCoachesList();
    syncCockpitContext();
  } catch (err) {
    console.error("Erreur chargement entraîneurs :", err);
  }
}

function renderCoachesList() {
  const grid = $('coachesListGrid');
  const selectEl = $('sessionCoachSelect');
  grid.innerHTML = '';
  selectEl.innerHTML = '';
  $('coachesCount').textContent = coachesList.length;
  $('statCoachesCount').textContent = coachesList.length;

  if (coachesList.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        Aucun entraîneur enregistré pour le moment.<br>
        <button class="btn btn-primary btn-sm" type="button" data-action="openAddCoachModal">Ajouter votre premier entraîneur</button>
      </div>`;
    syncCockpitContext();
    return;
  }

  coachesList.forEach((c) => {
    const opt = document.createElement('option');
    opt.value = c.firstname;
    opt.textContent = `${c.firstname}${c.groupName ? ' · ' + c.groupName : ''}`;
    selectEl.appendChild(opt);

    const card = document.createElement('div');
    card.className = 'coach-card';
    card.innerHTML = `
      <div>
        <div class="coach-card-top">
          <div class="coach-avatar" aria-hidden="true">${esc((c.firstname || '?').charAt(0).toUpperCase())}</div>
          <div>
            <div class="coach-name">${esc(c.firstname)} ${esc(c.lastname || '')}</div>
            <div class="coach-role">${esc(c.specialty || 'Entraîneur')}</div>
            <span class="coach-group-pill">${esc(c.groupName || 'Groupe principal')}</span>
          </div>
        </div>

        <div class="coach-codes-box" style="margin-top:14px">
          <div class="coach-code-row">
            <div>
              <span class="coach-code-label">Code confidentiel Coach</span>
              <span class="coach-code-val secret">${esc(c.activationCode || '—')}</span>
            </div>
            <div style="display:flex;gap:6px">
              <button class="btn btn-outline btn-xs" type="button" data-copy-secret="${esc(c.id)}" title="Copier le code confidentiel">Copier</button>
              <button class="btn btn-outline btn-xs" type="button" data-edit-secret="${esc(c.id)}" title="Personnaliser le code confidentiel">✎</button>
              <button class="btn btn-outline btn-xs" type="button" data-regen-secret="${esc(c.id)}" title="Régénérer le code confidentiel">↻</button>
            </div>
          </div>
          <div class="coach-code-row" style="padding-top:8px;border-top:1px solid var(--border)">
            <div>
              <span class="coach-code-label">Code séance du groupe</span>
              <span class="coach-code-val">${esc(c.sessionCode || '—')}</span>
            </div>
            <div style="display:flex;gap:6px">
              <button class="btn btn-outline btn-xs" type="button" data-edit-session="${esc(c.id)}">Modifier</button>
              <button class="btn btn-outline btn-xs" type="button" data-copy-session="${esc(c.id)}">Inviter</button>
            </div>
          </div>
        </div>

        <div class="coach-details" style="margin-top:10px">
          <span>${esc(c.phone || 'Contact non renseigné')}</span>
          <span class="on">Accès Coach actif</span>
        </div>
      </div>

      <div class="coach-actions">
        <button class="btn btn-outline btn-xs" type="button" data-invite-coach="${esc(c.id)}">Copier l'accès Coach</button>
        <button class="btn btn-danger btn-xs" type="button" data-delete-coach="${esc(c.id)}">Retirer</button>
      </div>`;

    card.querySelector('[data-copy-secret]').addEventListener('click', () => {
      copyText(c.activationCode, `Code confidentiel de ${c.firstname} copié.`);
    });
    card.querySelector('[data-edit-secret]').addEventListener('click', () => openEditCoachSecretModal(c.id));
    card.querySelector('[data-regen-secret]').addEventListener('click', () => regenerateCoachSecret(c.id));
    card.querySelector('[data-edit-session]').addEventListener('click', () => openEditCoachCodeModal(c.id));
    card.querySelector('[data-copy-session]').addEventListener('click', () => copyGroupSessionInvite(c));
    card.querySelector('[data-invite-coach]').addEventListener('click', () => copyCoachOnboardingInvite(c));
    card.querySelector('[data-delete-coach]').addEventListener('click', () => deleteCoach(c.id));
    grid.appendChild(card);
  });
}

function copyCoachOnboardingInvite(coach) {
  const clubName = currentClub.clubName || 'notre club';
  const msg = `Bonjour ${coach.firstname},\n\nVoici tes accès Entraîneur RunCrew pour ${clubName} (${coach.groupName || 'ton groupe'}) :\n\n• Code confidentiel d'activation Coach : ${coach.activationCode}\n• Ton code séance perso à donner à ton groupe : ${coach.sessionCode}\n\nNe partage jamais ton code confidentiel aux sportifs. Bon entraînement !`;
  copyText(msg, `Message d'accès copié pour ${coach.firstname}.`);
}

function copyGroupSessionInvite(coach) {
  const clubName = currentClub.clubName || 'notre club';
  const msg = `Rejoins la séance en direct de ${coach.firstname} (${coach.groupName || 'groupe'}) avec ${clubName} sur RunCrew !\n\n• Télécharge RunCrew (Android)\n• Saisis le code séance : ${coach.sessionCode}\n• 100 % gratuit pour tous les sportifs du groupe.`;
  copyText(msg, `Invitation groupe « ${coach.groupName} » copiée.`);
}

async function regenerateCoachSecret(coachId) {
  if (!confirm("Régénérer le code confidentiel de cet entraîneur ? L'ancien code ne fonctionnera plus.")) return;
  const newCode = generateCoachActivationCode();
  try {
    await db.collection('clubs').doc(currentClubId).collection('coaches').doc(coachId).update({
      activationCode: newCode,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    const target = coachesList.find((c) => c.id === coachId);
    if (target) target.activationCode = newCode;
    renderCoachesList();
    showToast('Nouveau code confidentiel généré.');
  } catch (err) {
    showToast("Erreur : " + err.message, true);
  }
}

function openEditCoachCodeModal(coachId) {
  const coach = coachesList.find((c) => c.id === coachId);
  if (!coach) return;
  $('editCoachId').value = coach.id;
  $('editCoachSessionCode').value = coach.sessionCode || '';
  $('editCoachGroupInput').value = coach.groupName || '';
  hideError($('editCoachCodeError'));
  openModal('modalEditCoachCode');
}

$('editCoachCodeForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const coachId = $('editCoachId').value;
  const errBox = $('editCoachCodeError');
  const newCode = $('editCoachSessionCode').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const newGroup = $('editCoachGroupInput').value.trim();
  if (newCode.length < 4) {
    showError(errBox, "Le code séance doit comporter au moins 4 lettres ou chiffres.");
    return;
  }
  try {
    const payload = {
      sessionCode: newCode,
      groupName: newGroup || 'Groupe principal',
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    await db.collection('clubs').doc(currentClubId).collection('coaches').doc(coachId).update(payload);
    const target = coachesList.find((c) => c.id === coachId);
    if (target) {
      target.sessionCode = newCode;
      target.groupName = payload.groupName;
    }
    // En mode Coach Solo, on unifie le code séance partout (1 seul code)
    const plan = getPlan(currentClub?.planId);
    if (plan.kind === 'coach') {
      await db.collection('clubs').doc(currentClubId).update({
        clubCode: newCode,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }).catch(() => {});
      currentClub.clubCode = newCode;
      $('dashClubCodeText').textContent = newCode;
    }
    renderCoachesList();
    syncCockpitContext();
    closeModal('modalEditCoachCode');
    showToast(`Code séance mis à jour : ${newCode}`);
  } catch (err) {
    showError(errBox, "Erreur lors de la mise à jour : " + err.message);
  }
});

// ─── Séances ───
async function fetchSessions() {
  if (!currentClubId) return;
  try {
    const snap = await db.collection('clubs').doc(currentClubId).collection('sessions').get();
    sessionsList = [];
    snap.forEach((doc) => sessionsList.push({ id: doc.id, ...doc.data() }));
    sessionsList.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    renderSessionsList();
  } catch (err) {
    console.error("Erreur chargement séances :", err);
  }
}

function renderSessionsList() {
  const container = $('sessionsListContainer');
  container.innerHTML = '';
  $('sessionsCount').textContent = sessionsList.length;
  $('statSessionsCount').textContent = sessionsList.length;

  if (sessionsList.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        Aucune séance planifiée. Programmez la première : vos sportifs la verront dans l'application.<br>
        <button class="btn btn-primary btn-sm" type="button" data-action="openAddSessionModal">Programmer une séance</button>
      </div>`;
    return;
  }

  sessionsList.forEach((s) => {
    const item = document.createElement('div');
    item.className = 'session-item';
    item.innerHTML = `
      <div class="session-main">
        <div class="session-date-badge">
          <div class="session-date-day">${esc((s.day || '').slice(0, 3))}</div>
          <div class="session-date-hour">${esc(s.time || '')}</div>
        </div>
        <div class="session-info">
          <h4>${esc(s.title)}</h4>
          <p>Animée par <strong>${esc(s.coach || '—')}</strong> · ${esc(s.location || 'Lieu à préciser')}</p>
        </div>
      </div>
      <button class="btn btn-danger btn-xs" type="button" data-session="${esc(s.id)}">Supprimer</button>`;
    item.querySelector('[data-session]').addEventListener('click', () => deleteSession(s.id));
    container.appendChild(item);
  });
}

// ─── Ajout d'un entraîneur ───
function openAddCoachModal() {
  const plan = getPlan(currentClub?.planId);
  if (plan.maxCoaches && coachesList.length >= plan.maxCoaches) {
    showToast(`Votre formule ${plan.name} inclut ${plan.maxCoaches} coach. Passez à Club 60 ou Club 150 dans « Fiche & Formule » pour ajouter des entraîneurs illimités.`, true);
    return;
  }
  openModal('modalAddCoach');
}

$('addCoachForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fn = $('coachFirstname').value.trim();
  const ln = $('coachLastname').value.trim();
  const groupName = $('coachGroupName').value.trim() || 'Groupe principal';
  const spec = $('coachSpecialty').value;
  const rawSessionCode = $('coachSessionCodeInput').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const ph = $('coachPhone').value.trim();

  const activationCode = generateCoachActivationCode();
  const sessionCode = rawSessionCode.length >= 4 ? rawSessionCode : generateCoachSessionCode(fn);

  try {
    const data = {
      firstname: fn,
      lastname: ln,
      groupName,
      specialty: spec,
      phone: ph,
      activationCode,
      sessionCode
    };
    const ref = await db.collection('clubs').doc(currentClubId).collection('coaches').add({
      ...data,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    coachesList.push({ id: ref.id, ...data });
    renderCoachesList();
    closeModal('modalAddCoach');
    $('addCoachForm').reset();
    showToast(`${fn} ajouté(e) avec son code confidentiel ${activationCode}.`);
  } catch (err) {
    showToast("Erreur lors de l'ajout : " + err.message, true);
  }
});

async function deleteCoach(coachId) {
  if (!confirm("Retirer cet entraîneur ? Son code confidentiel d'accès Coach sera immédiatement révoqué.")) return;
  try {
    await db.collection('clubs').doc(currentClubId).collection('coaches').doc(coachId).delete();
    coachesList = coachesList.filter((c) => c.id !== coachId);
    renderCoachesList();
    showToast('Entraîneur retiré et accès révoqué.');
  } catch (err) {
    showToast("Erreur lors de la suppression : " + err.message, true);
  }
}

// ─── Ajout d'une séance ───
$('addSessionForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = {
    title: $('sessionTitle').value.trim(),
    day: $('sessionDay').value,
    time: $('sessionTime').value.trim(),
    coach: $('sessionCoachSelect').value,
    location: $('sessionLocation').value.trim(),
    createdAt: firebase.firestore.FieldValue.serverTimestamp()
  };
  try {
    if (currentRole === 'coach') {
      if (!functionsEu) throw new Error('Service indisponible.');
      const fn = functionsEu.httpsCallable('manageCoachPlanningSession');
      const res = await fn({
        action: 'add',
        title: data.title,
        day: data.day,
        time: data.time,
        coach: data.coach,
        location: data.location
      });
      if (res && res.data && Array.isArray(res.data.sessions)) {
        sessionsList = res.data.sessions;
      }
    } else {
      const ref = await db.collection('clubs').doc(currentClubId).collection('sessions').add(data);
      sessionsList.unshift({ id: ref.id, ...data });
    }
    renderSessionsList();
    closeModal('modalAddSession');
    $('addSessionForm').reset();
    showToast('Séance ajoutée au calendrier.');
  } catch (err) {
    showToast("Erreur lors de la programmation : " + (err && err.message ? err.message : err), true);
  }
});

async function deleteSession(sessionId) {
  if (!confirm("Supprimer cette séance du calendrier ?")) return;
  try {
    if (currentRole === 'coach') {
      if (!functionsEu) throw new Error('Service indisponible.');
      const fn = functionsEu.httpsCallable('manageCoachPlanningSession');
      const res = await fn({ action: 'delete', sessionId });
      if (res && res.data && Array.isArray(res.data.sessions)) {
        sessionsList = res.data.sessions;
      } else {
        sessionsList = sessionsList.filter((s) => s.id !== sessionId);
      }
    } else {
      await db.collection('clubs').doc(currentClubId).collection('sessions').doc(sessionId).delete();
      sessionsList = sessionsList.filter((s) => s.id !== sessionId);
    }
    renderSessionsList();
    showToast('Séance supprimée.');
  } catch (err) {
    showToast("Erreur lors de la suppression : " + (err && err.message ? err.message : err), true);
  }
}

// ─── Codes Club & Admin Coach ───
function openEditCodeModal() {
  if (!currentClub) return;
  $('newCustomCode').value = currentClub.clubCode || '';
  hideError($('editCodeError'));
  openModal('modalEditCode');
}

$('editCodeForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errBox = $('editCodeError');
  const newCode = $('newCustomCode').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (newCode.length < 4) {
    showError(errBox, "Le code doit comporter au moins 4 lettres ou chiffres.");
    return;
  }
  try {
    if (currentRole === 'coach') {
      if (!functionsEu) throw new Error('Service indisponible.');
      const fn = functionsEu.httpsCallable('updateCoachSessionCode');
      const res = await fn({ sessionCode: newCode });
      if (!res || !res.data || !res.data.success) {
        throw new Error((res && res.data && res.data.error) || 'Mise à jour refusée.');
      }
    } else {
      await db.collection('clubs').doc(currentClubId).update({
        clubCode: newCode,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      // En mode Coach Solo, synchronise aussi le code du coach unique pour n'avoir qu'un seul code
      const plan = getPlan(currentClub?.planId);
      if (plan.kind === 'coach' && coachesList.length > 0) {
        await db.collection('clubs').doc(currentClubId).collection('coaches').doc(coachesList[0].id).update({
          sessionCode: newCode,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }).catch(() => {});
        coachesList[0].sessionCode = newCode;
        renderCoachesList();
      }
    }
    currentClub.clubCode = newCode;
    $('dashClubCodeText').textContent = newCode;
    syncCockpitContext();
    closeModal('modalEditCode');
    showToast(`Code séance mis à jour : ${newCode}`);
  } catch (err) {
    showError(errBox, "Erreur lors de la mise à jour : " + (err && err.message ? err.message : err));
  }
});

function copyClubInviteText() {
  const code = currentClub.clubCode || 'CODE';
  const name = currentClub.clubName || 'notre structure';
  const msg = `Rejoins les entraînements de ${name} sur l'application RunCrew !\n\n1. Télécharge RunCrew sur Google Play (Android)\n2. Entre notre code : ${code}\n3. C'est 100 % gratuit pour tous les membres.\n\nÀ très vite sur le terrain !`;
  copyText(msg, "Message d'invitation copié ! Collez-le dans WhatsApp ou par email.");
}

function copyAdminCoachCode() {
  if (!currentClub || !currentClub.adminCoachCode) return;
  copyText(currentClub.adminCoachCode, 'Code confidentiel d\'activation Coach copié.');
}

function openEditAdminSecretModal() {
  if (!currentClub) return;
  $('editSecretTargetCoachId').value = '';
  $('modalEditAdminSecretTitle').textContent = 'Personnaliser votre code confidentiel';
  $('newCustomAdminSecret').value = currentClub.adminCoachCode || '';
  hideError($('editAdminSecretError'));
  openModal('modalEditAdminSecret');
}

function openEditCoachSecretModal(coachId) {
  const coach = coachesList.find((c) => c.id === coachId);
  if (!coach) return;
  $('editSecretTargetCoachId').value = coach.id;
  $('modalEditAdminSecretTitle').textContent = `Code confidentiel · ${coach.firstname}`;
  $('newCustomAdminSecret').value = coach.activationCode || '';
  hideError($('editAdminSecretError'));
  openModal('modalEditAdminSecret');
}

$('editAdminSecretForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errBox = $('editAdminSecretError');
  hideError(errBox);
  const raw = $('newCustomAdminSecret').value.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  const clean = raw.replace(/-+/g, '-').replace(/^-|-$/g, '');
  if (clean.length < 6 || clean.length > 20) {
    showError(errBox, 'Le code confidentiel doit comporter entre 6 et 20 caractères (lettres, chiffres ou tirets).');
    return;
  }
  const targetCoachId = $('editSecretTargetCoachId').value;
  try {
    if (targetCoachId) {
      await db.collection('clubs').doc(currentClubId).collection('coaches').doc(targetCoachId).update({
        activationCode: clean,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      const target = coachesList.find((c) => c.id === targetCoachId);
      if (target) target.activationCode = clean;
      renderCoachesList();
    } else {
      const prevAdminCode = currentClub.adminCoachCode;
      await db.collection('clubs').doc(currentClubId).update({
        adminCoachCode: clean,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      currentClub.adminCoachCode = clean;
      $('dashAdminCoachCode').textContent = clean;
      // Si un coach de l'équipe partageait le code admin (ex. Coach Solo), on le synchronise aussi
      const matching = coachesList.find((c) => c.activationCode === prevAdminCode);
      if (matching) {
        await db.collection('clubs').doc(currentClubId).collection('coaches').doc(matching.id).update({
          activationCode: clean,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }).catch(() => {});
        matching.activationCode = clean;
        renderCoachesList();
      }
    }
    closeModal('modalEditAdminSecret');
    showToast(`Code confidentiel enregistré : ${clean}`);
  } catch (err) {
    showError(errBox, "Erreur lors de la mise à jour : " + err.message);
  }
});

async function regenerateAdminCoachCode() {
  if (!confirm("Régénérer votre code confidentiel d'activation Coach ? L'ancien code ne sera plus valide.")) return;
  const newSecret = generateCoachActivationCode();
  try {
    await db.collection('clubs').doc(currentClubId).update({
      adminCoachCode: newSecret,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    currentClub.adminCoachCode = newSecret;
    $('dashAdminCoachCode').textContent = newSecret;
    showToast(`Nouveau code confidentiel : ${newSecret}`);
  } catch (err) {
    showToast("Erreur : " + err.message, true);
  }
}

// ─── Coordonnées, Logo, Couleur & Formule ───
$('clubSettingsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('editClubName').value.trim();
  const city = $('editCity').value.trim();
  const postal = $('editPostalCode').value.trim();
  const contact = $('editContactName').value.trim();
  const phone = $('editPhone').value.trim();
  try {
    await db.collection('clubs').doc(currentClubId).update({
      clubName: name,
      city,
      postalCode: postal,
      contactName: contact,
      phone,
      logoDataUrl: editLogoDataUrl,
      accentColor: editAccentColor,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    Object.assign(currentClub, {
      clubName: name,
      city,
      postalCode: postal,
      contactName: contact,
      phone,
      logoDataUrl: editLogoDataUrl,
      accentColor: editAccentColor
    });
    renderDashboard();
    const s = $('editClubSuccess');
    s.style.display = 'block';
    setTimeout(() => { s.style.display = 'none'; }, 3000);
    showToast('Identité et coordonnées enregistrées.');
  } catch (err) {
    showToast("Erreur lors de la mise à jour : " + err.message, true);
  }
});

$('changePlanForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const planId = $('editPlanSelect').value;
  const cycle = $('editBillingSelect').value === 'annual' ? 'annual' : 'monthly';
  const plan = getPlan(planId);
  try {
    await db.collection('clubs').doc(currentClubId).update({
      planId: plan.id,
      billingCycle: cycle,
      maxMembers: plan.maxMembers,
      maxLiveRunners: plan.maxLiveRunners,
      maxCoaches: plan.maxCoaches,
      structureKind: plan.kind,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    Object.assign(currentClub, {
      planId: plan.id,
      billingCycle: cycle,
      maxMembers: plan.maxMembers,
      maxLiveRunners: plan.maxLiveRunners,
      maxCoaches: plan.maxCoaches,
      structureKind: plan.kind
    });
    renderDashboard();
    showToast(`Formule mise à jour : ${plan.name} (${cycle === 'annual' ? plan.annualLabel : plan.monthlyLabel}).`);
  } catch (err) {
    showToast("Erreur lors du changement de formule : " + err.message, true);
  }
});

// ─── Inscription Club / Coach Indépendant ───
$('clubRegisterForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  if (!form.reportValidity()) return;
  const btn = $('regSubmitBtn');
  const errBox = $('regErrorBox');
  hideError(errBox);
  const originalLabel = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Création de votre espace et génération des codes…";

  const plan = getPlan($('regPlanSelect').value);
  const cycle = $('regBillingCycle').value === 'annual' ? 'annual' : 'monthly';
  const clubName = $('regClubName').value.trim();
  const clubType = $('regClubType').value;
  const memberCount = $('regMemberCount').value;
  const city = $('regCity').value.trim();
  const postalCode = $('regPostalCode').value.trim();
  const contactName = $('regContactName').value.trim();
  const contactRole = $('regContactRole').value;
  const email = $('regEmail').value.trim().toLowerCase();
  const phone = $('regPhone').value.trim();
  const password = $('regPassword').value;
  const firstCoach = structureMode === 'coach' ? contactName : $('regFirstCoach').value.trim();
  const firstCoachGroup = structureMode === 'coach' ? 'Séance en direct' : ($('regFirstCoachGroup').value.trim() || 'Groupe principal');

  try {
    let userUid = null;
    if (auth.currentUser && auth.currentUser.email && auth.currentUser.email.toLowerCase() === email) {
      userUid = auth.currentUser.uid;
      const existing = await db.collection('clubs').where('ownerUid', '==', userUid).limit(1).get();
      if (!existing.empty) {
        await loadClubData(userUid);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    } else {
      try {
        const cred = await auth.createUserWithEmailAndPassword(email, password);
        userUid = cred.user.uid;
      } catch (authErr) {
        if (authErr.code !== 'auth/email-already-in-use') throw authErr;
        try {
          const logCred = await auth.signInWithEmailAndPassword(email, password);
          userUid = logCred.user.uid;
          const existing = await db.collection('clubs').where('ownerUid', '==', userUid).limit(1).get();
          if (!existing.empty) {
            await loadClubData(userUid);
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
          }
        } catch (signInErr) {
          errBox.classList.remove('info');
          errBox.innerHTML = `
            <div><strong>L'adresse ${esc(email)} existe déjà sur RunCrew</strong> (compte créé via Google, code e-mail ou avec un autre mot de passe).</div>
            <div class="error-actions">
              <button type="button" class="btn btn-outline btn-xs" data-action="signInWithGoogleClub">Continuer avec Google</button>
              <button type="button" class="btn btn-outline btn-xs" data-action="sendRegisterPasswordReset">Définir / réinitialiser le mot de passe</button>
            </div>`;
          errBox.style.display = 'block';
          return;
        }
      }
    }

    // Code club unique généré côté client (sans scanner l'annuaire privé des autres clubs)
    const clean = clubName.replace(/[^a-zA-Z]/g, '').toUpperCase();
    const clubCode = (clean.substring(0, 5).padEnd(4, 'C') + randomToken(3)).slice(0, 10);

    const adminCoachCode = generateCoachActivationCode();

    const clubData = {
      clubName,
      clubCode,
      adminCoachCode,
      clubType,
      structureKind: plan.kind,
      planId: plan.id,
      billingCycle: cycle,
      maxMembers: plan.maxMembers,
      maxLiveRunners: plan.maxLiveRunners,
      maxCoaches: plan.maxCoaches,
      memberCount,
      city,
      postalCode,
      contactName,
      contactRole,
      email,
      phone,
      coachesRaw: firstCoach,
      firstCoachGroup,
      logoDataUrl: regLogoDataUrl,
      accentColor: regAccentColor,
      ownerUid: userUid,
      isApproved: true,
      isActive: true,
      subscriptionStatus: 'pending_billing',
      plan: plan.id,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    };

    const clubRef = await db.collection('clubs').add(clubData);
    currentClubId = clubRef.id;
    currentClub = clubData;

    if (firstCoach) {
      await db.collection('clubs').doc(clubRef.id).collection('coaches').add({
        firstname: firstCoach,
        lastname: '',
        groupName: firstCoachGroup,
        specialty: plan.kind === 'coach' ? 'Coach sportif indépendant' : 'Entraîneur référent',
        phone,
        activationCode: adminCoachCode,
        sessionCode: plan.kind === 'coach' ? clubCode : generateCoachSessionCode(firstCoach),
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    }

    renderDashboard();
    await fetchCoaches();
    await fetchSessions();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast('Espace créé ! Vos codes confidentiels sont prêts.');
  } catch (err) {
    console.error("Erreur inscription :", err);
    showError(errBox, authMessage(err));
  } finally {
    btn.disabled = false;
    btn.textContent = originalLabel;
  }
});

// ─── Connexion ───
$('clubLoginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  if (!form.reportValidity()) return;
  const btn = $('loginSubmitBtn');
  const errBox = $('loginErrorBox');
  hideError(errBox);
  const originalLabel = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Connexion en cours…";

  const email = $('loginEmail').value.trim().toLowerCase();
  const password = $('loginPassword').value;
  try {
    const userCred = await auth.signInWithEmailAndPassword(email, password);
    const found = await loadClubData(userCred.user.uid);
    if (!found) showError(errBox, "Ce compte n'est rattaché à aucun espace club ou coach. Utilisez l'onglet d'inscription.");
  } catch (err) {
    console.error("Erreur connexion :", err);
    showError(errBox, authMessage(err));
  } finally {
    btn.disabled = false;
    btn.textContent = originalLabel;
  }
});

// ─── Mot de passe oublié ───
async function sendPasswordReset() {
  const errBox = $('loginErrorBox');
  const email = $('loginEmail').value.trim().toLowerCase();
  if (!email) {
    showError(errBox, "Saisissez d'abord l'email du compte, puis cliquez sur « Mot de passe oublié ».");
    $('loginEmail').focus();
    return;
  }
  try {
    await auth.sendPasswordResetEmail(email);
    showError(errBox, `Un email de réinitialisation a été envoyé à ${email}. Pensez à vérifier vos courriers indésirables.`, true);
  } catch (err) {
    showError(errBox, authMessage(err));
  }
}

// ─── Paramètres URL (?action=login, ?plan=coach_10) ───
window.addEventListener('DOMContentLoaded', () => {
  updateRegPlanSummary();
  const params = new URLSearchParams(window.location.search);
  const planParam = params.get('plan');
  if (planParam && PLANS[planParam]) {
    selectPlan(planParam);
  } else if (params.get('action') === 'login') {
    showAuthTab('login');
    setTimeout(() => $('acces').scrollIntoView({ block: 'start' }), 50);
  }
});

// ─── Déconnexion ───
async function logoutClub() {
  if (!confirm("Vous déconnecter de votre espace Club / Coach ?")) return;
  await auth.signOut();
  currentClub = null;
  currentClubId = null;
  window.location.href = '/club';
}

// ─── Onglets du tableau de bord ───
function switchDashTab(tabName) {
  // Un entraîneur assigné n'a jamais accès à 'coaches' ni 'settings'
  if (currentRole === 'coach' && (tabName === 'coaches' || tabName === 'settings')) {
    tabName = 'cockpit';
  }
  const map = {
    cockpit: 'tabCockpit',
    coaches: 'tabCoaches',
    sessions: 'tabSessions',
    stats: 'tabStats',
    settings: 'tabSettings'
  };
  document.querySelectorAll('.dash-tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-content').forEach((c) => {
    c.classList.toggle('active', c.id === map[tabName]);
  });
  if (window.rcCockpit && typeof window.rcCockpit.onTabShown === 'function') {
    window.rcCockpit.onTabShown(tabName);
  }
}

// ─── Modales ───
let lastFocus = null;
function openModal(id) {
  lastFocus = document.activeElement;
  const m = $(id);
  m.classList.add('active');
  const first = m.querySelector('input:not([type="hidden"]), select, button:not(.btn-modal-close)');
  if (first) setTimeout(() => first.focus(), 30);
}
function closeModal(id) {
  $(id).classList.remove('active');
  if (lastFocus && lastFocus.focus) lastFocus.focus();
}
function openAddSessionModal() { openModal('modalAddSession'); }

document.querySelectorAll('.modal-overlay').forEach((o) => {
  o.addEventListener('click', (e) => { if (e.target === o) closeModal(o.id); });
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') document.querySelectorAll('.modal-overlay.active').forEach((o) => closeModal(o.id));
});

// ─── Actions déclaratives (CSP strict : zéro onclick inline) ───
const ACTIONS = {
  goToAuth,
  showAuthTab,
  logoutClub,
  sendPasswordReset,
  switchDashTab,
  openAddCoachModal,
  openAddSessionModal,
  openEditCodeModal,
  closeModal,
  copyClubInviteText,
  copyAdminCoachCode,
  openEditAdminSecretModal,
  regenerateAdminCoachCode,
  setBillingCycle,
  setStructureMode,
  selectPlan,
  triggerLogoUpload,
  clearLogo,
  pickColor,
  signInWithGoogleClub,
  signInWithGoogleCoach,
  switchAuthAccount,
  sendRegisterPasswordReset
};

// Pont propre vers /js/club-cockpit.js (Cockpit Live PC, Blocs VMA à chaud, Talkie-Walkie, Bilans)
window.rcClubBridge = {
  db,
  auth,
  rtdb,
  storage,
  functionsEu,
  $,
  esc,
  showToast,
  copyText,
  openModal,
  closeModal,
  registerActions(map) {
    Object.assign(ACTIONS, map);
  }
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const fn = ACTIONS[el.dataset.action];
  if (typeof fn !== 'function') return;
  e.preventDefault();
  if ('arg' in el.dataset) fn(el.dataset.arg); else fn();
});
