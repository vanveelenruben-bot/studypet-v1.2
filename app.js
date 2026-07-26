// ===================================================================
// Study Pet — Web
// Ported from the StudyPet.swiftpm SwiftUI app. All state persists to
// localStorage, mirroring the original's @AppStorage-backed models.
//
// Per product decision: Quizzim's On-Device and Cloud (Apple
// Foundation Models) sources don't exist on the web and are disabled
// outright. The only available model source is ChatGPT — opened as
// its own site, since ChatGPT blocks being embedded in an iframe on
// other domains (it sends X-Frame-Options/CSP frame-ancestors
// restrictions), so a truly embedded chat like the SwiftUI version's
// WKWebView isn't possible in a regular browser tab.
// ===================================================================

const StorageKeys = {
  isLoggedIn: 'studypet.isLoggedIn',
  email: 'studypet.email',
  petData: 'studypet.petData',
  focusModeEnabled: 'studypet.focusModeEnabled',
  appearance: 'studypet.appearance',
  colorTheme: 'studypet.colorTheme',
  pingPongWins: 'studypet.pingpong.wins',
  quizzimThreads: 'studypet.quizzim.threads',
};

const GameConstants = {
  feedCost: 15,
  feedHungerReduction: 20,
  feedHappinessIncrease: 15,
  maxStatValue: 100,
  minStatValue: 0,
  gameCost: 10,
  sessionDurationPresets: [15, 20, 25, 30, 45, 60, 90],
  defaultPomodoroWorkMinutes: 25,
  defaultPomodoroBreakMinutes: 5,
  defaultPomodoroLongBreakMinutes: 15,
  defaultPomodoroCyclesBeforeLongBreak: 4,
  defaultPomodoroTotalCycles: 4,
  coinsEarned(minutes) { return minutes; },
  level(totalCoinsEarned) { return Math.max(1, Math.floor(totalCoinsEarned / 100) + 1); },
};

const BuildInfo = { versionName: '1.1', buildNumber: '2 (Web)' };

// ---------------------------------------------------------------
// Color themes — ported 1:1 from AppColorTheme.swift / Theme.swift
// ---------------------------------------------------------------
const THEMES = {
  default: { name: 'Default', bgL:'#FAF0DE', bgD:'#1F1A14', cardL:'#FFFAF0', cardD:'#2E2621', priL:'#ED9E6B', priD:'#E09466', secL:'#8CBA8C', secD:'#759E78' },
  blue:    { name: 'Blue',    bgL:'#DEEBFA', bgD:'#121A2B', cardL:'#F0F7FF', cardD:'#1F293D', priL:'#73A1EB', priD:'#6B94D9', secL:'#94C2D9', secD:'#6B94AD' },
  green:   { name: 'Green',   bgL:'#E0F5E3', bgD:'#122417', cardL:'#F2FCF2', cardD:'#213324', priL:'#78BF8F', priD:'#66A87A', secL:'#ADD18F', secD:'#85A875' },
  yellow:  { name: 'Yellow',  bgL:'#FCF5D4', bgD:'#29210D', cardL:'#FFFCE6', cardD:'#383017', priL:'#EDCC6B', priD:'#D9B861', secL:'#DBB278', secD:'#B29461' },
  pink:    { name: 'Pink',    bgL:'#FCE6ED', bgD:'#2B171F', cardL:'#FFF2F5', cardD:'#38242B', priL:'#ED8FAB', priD:'#D9829E', secL:'#DBABC4', secD:'#AD8299' },
  red:     { name: 'Red',     bgL:'#FCE6E0', bgD:'#2E1412', cardL:'#FFF2F0', cardD:'#3B211F', priL:'#E68275', priD:'#D1756E', secL:'#E0A88F', secD:'#B28273' },
};
const CONST_COLORS = {
  coin:'#F0C759', heart:'#DE7882', bathroom:'#9E7852',
  textL:'#594538', textD:'#F2EBE0', text2L:'#8C786B', text2D:'#B8ADA3',
  dangerL:'#D16B6B', dangerD:'#DB7A7A',
};

function resolvedMode() {
  const pref = localStorage.getItem(StorageKeys.appearance) || 'system';
  if (pref === 'light' || pref === 'dark') return pref;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyTheme() {
  const themeKey = localStorage.getItem(StorageKeys.colorTheme) || 'default';
  const t = THEMES[themeKey] || THEMES.default;
  const dark = resolvedMode() === 'dark';
  const root = document.documentElement.style;
  root.setProperty('--bg', dark ? t.bgD : t.bgL);
  root.setProperty('--card', dark ? t.cardD : t.cardL);
  root.setProperty('--primary', dark ? t.priD : t.priL);
  root.setProperty('--secondary', dark ? t.secD : t.secL);
  root.setProperty('--coin', CONST_COLORS.coin);
  root.setProperty('--heart', CONST_COLORS.heart);
  root.setProperty('--bathroom', CONST_COLORS.bathroom);
  root.setProperty('--text', dark ? CONST_COLORS.textD : CONST_COLORS.textL);
  root.setProperty('--text2', dark ? CONST_COLORS.text2D : CONST_COLORS.text2L);
  root.setProperty('--danger', dark ? CONST_COLORS.dangerD : CONST_COLORS.dangerL);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
}

// ---------------------------------------------------------------
// Pet state
// ---------------------------------------------------------------
const starterPet = () => ({
  name: 'Pixel', level: 1, hunger: 80, happiness: 80, bathroom: 0,
  coins: 20, totalCoinsEarned: 0, totalMinutesStudied: 0,
  sessionsCompleted: 0, studyStreak: 0,
});

let pet = loadPet();
function loadPet() {
  try {
    const raw = localStorage.getItem(StorageKeys.petData);
    if (!raw) return starterPet();
    const parsed = JSON.parse(raw);
    return { ...starterPet(), ...parsed };
  } catch { return starterPet(); }
}
function savePet() { localStorage.setItem(StorageKeys.petData, JSON.stringify(pet)); }

function petMood() {
  if (pet.hunger < 25) return 'hungry';
  if (pet.happiness < 25) return 'sad';
  if (pet.happiness > 75 && pet.hunger > 60) return 'happy';
  return 'idle';
}
const MOOD_EMOJI = { idle: '🐱', happy: '😻', hungry: '🙀', sad: '😿', eating: '😻' };

let feedbackTimer = null;
function showFeedback(msg) {
  const el = document.getElementById('feedback-msg');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => el.classList.add('hidden'), 2000);
}

function feedPet() {
  if (pet.coins < GameConstants.feedCost) { showFeedback('Not enough coins.'); return; }
  pet.coins -= GameConstants.feedCost;
  pet.hunger = Math.min(100, pet.hunger + GameConstants.feedHungerReduction);
  pet.happiness = Math.min(100, pet.happiness + GameConstants.feedHappinessIncrease);
  savePet();
  const wrap = document.getElementById('pet-face-wrap');
  wrap.classList.add('eating');
  setTimeout(() => wrap.classList.remove('eating'), 600);
  renderHome();
}

function useBathroom() { pet.bathroom = 0; savePet(); renderHome(); }

function renamePet() {
  const next = prompt('Give your pet a new name.', pet.name);
  if (next && next.trim()) { pet.name = next.trim(); savePet(); renderHome(); }
}

function spendCoins(amount) {
  if (pet.coins < amount) { showFeedback('Not enough coins.'); return false; }
  pet.coins -= amount;
  savePet();
  return true;
}

function applyStudyReward(minutesStudied, coinsEarned) {
  pet.coins += coinsEarned;
  pet.totalCoinsEarned += coinsEarned;
  pet.totalMinutesStudied += minutesStudied;
  pet.sessionsCompleted += 1;
  pet.level = GameConstants.level(pet.totalCoinsEarned);
  pet.happiness = Math.min(100, pet.happiness + 5);
  savePet();
}

// Bathroom fills over 15 real minutes, ticking every 10s — paused while studying.
let bathroomInterval = null;
let isStudyingNow = false;
function startBathroomLoop() {
  clearInterval(bathroomInterval);
  const tickSeconds = 10, fullCycleSeconds = 15 * 60;
  const inc = 100 * (tickSeconds / fullCycleSeconds);
  bathroomInterval = setInterval(() => {
    if (isStudyingNow) return;
    if (pet.bathroom >= 100) return;
    pet.bathroom = Math.min(100, pet.bathroom + Math.round(inc));
    savePet();
    if (currentTab === 'home') renderHome();
  }, tickSeconds * 1000);
}

// ---------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------
let currentTab = 'home';
const TABS = [
  { id: 'home', label: 'Home', icon: '🏠' },
  { id: 'study', label: 'Study', icon: '📖' },
  { id: 'games', label: 'Games', icon: '🎮' },
  { id: 'quizzim', label: 'Quizzim', icon: '🧠' },
  { id: 'progress', label: 'Progress', icon: '📊' },
];

function renderTabbar() {
  const bar = document.getElementById('tabbar');
  bar.innerHTML = TABS.map(t => `
    <button class="tab-btn ${t.id === currentTab ? 'active' : ''}" data-tab="${t.id}">
      <span class="tab-icon">${t.icon}</span>${t.label}
    </button>`).join('');
  bar.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
}

function switchTab(tab) {
  currentTab = tab;
  renderTabbar();
  renderScreen();
}

function renderScreen() {
  const screen = document.getElementById('screen');
  if (currentTab === 'home') { screen.innerHTML = homeTemplate(); afterRenderHome(); }
  else if (currentTab === 'study') { screen.innerHTML = studySetupTemplate(); afterRenderStudySetup(); }
  else if (currentTab === 'games') { screen.innerHTML = gamesTemplate(); afterRenderGames(); }
  else if (currentTab === 'quizzim') { screen.innerHTML = quizzimTemplate(); afterRenderQuizzim(); }
  else if (currentTab === 'progress') { screen.innerHTML = progressTemplate(); }
}

// ---------------------------------------------------------------
// HOME
// ---------------------------------------------------------------
function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning!';
  if (h < 17) return 'Good afternoon!';
  return 'Good evening!';
}

function statBarHTML(icon, label, value, colorVar) {
  return `
    <div class="stat-row">
      <span class="icon">${icon}</span>
      ${label ? `<span class="label">${label}</span>` : '<span class="label"></span>'}
      <div class="stat-track"><div class="stat-fill" style="width:${value}%;background:${colorVar}"></div></div>
      <span class="stat-val">${value}</span>
    </div>`;
}

function homeTemplate() {
  return `
    <div class="top-row">
      <div>
        <p class="greeting">${greeting()}</p>
        <p class="streak">🔥 ${pet.studyStreak} day streak</p>
      </div>
      <div class="top-right">
        <button class="icon-btn" id="settings-btn">⚙️</button>
        <span class="chip">🪙 ${pet.coins}</span>
      </div>
    </div>

    <div class="card pet-card">
      <div class="pet-face-wrap" id="pet-face-wrap">${MOOD_EMOJI[petMood()]}</div>
      <button class="pet-name-btn" id="rename-btn">${escapeHtml(pet.name)} ✏️</button>
      <div class="pet-level">⭐ Level ${pet.level}</div>
    </div>

    <div class="card">
      ${statBarHTML('🍖', 'Hunger', pet.hunger, 'var(--primary)')}
      ${statBarHTML('❤️', 'Happiness', pet.happiness, 'var(--heart)')}
      ${statBarHTML('💩', 'Bathroom', pet.bathroom, 'var(--bathroom)')}
    </div>

    <div id="feedback-msg" class="feedback-msg hidden"></div>

    <button class="btn-primary" id="feed-btn">🍎 Feed Pet</button>
    <button class="btn-primary" id="bathroom-btn">🚽 Bathroom</button>
  `;
}

function afterRenderHome() {
  document.getElementById('settings-btn').addEventListener('click', openSettings);
  document.getElementById('rename-btn').addEventListener('click', renamePet);
  document.getElementById('feed-btn').addEventListener('click', feedPet);
  document.getElementById('bathroom-btn').addEventListener('click', useBathroom);
}
function renderHome() { if (currentTab === 'home') { document.getElementById('screen').innerHTML = homeTemplate(); afterRenderHome(); } }

function escapeHtml(s) { return s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

// ---------------------------------------------------------------
// STUDY
// ---------------------------------------------------------------
const study = {
  method: 'standard', // 'standard' | 'pomodoro'
  selectedDuration: 25,
  useCustom: false,
  customMinutes: 25,
  pomodoroWork: GameConstants.defaultPomodoroWorkMinutes,
  pomodoroBreak: GameConstants.defaultPomodoroBreakMinutes,
  pomodoroLongBreak: GameConstants.defaultPomodoroLongBreakMinutes,
  pomodoroCycles: GameConstants.defaultPomodoroTotalCycles,
};

function studySetupTemplate() {
  return `
    <div style="text-align:center;margin-bottom:18px;">
      <h2 style="margin:0 0 4px;font-size:22px;">📚 Study Session</h2>
      <p style="margin:0;color:var(--text2);font-size:13px;">Every minute studied earns a coin.</p>
    </div>

    <div class="segmented" id="method-seg">
      <button data-m="standard" class="${study.method==='standard'?'active':''}">Standard</button>
      <button data-m="pomodoro" class="${study.method==='pomodoro'?'active':''}">Pomodoro</button>
    </div>

    <div id="method-config"></div>

    <button class="btn-primary" id="start-session-btn">▶️ Start Session</button>
  `;
}

function methodConfigTemplate() {
  if (study.method === 'standard') {
    return `
      <div class="card">
        <h3 style="margin:0 0 12px;font-size:15px;">Choose a duration</h3>
        <div class="chip-grid" id="duration-grid">
          ${GameConstants.sessionDurationPresets.map(m => `
            <button class="duration-chip ${!study.useCustom && study.selectedDuration===m?'selected':''}" data-min="${m}">${m}m</button>
          `).join('')}
        </div>
        <div class="toggle-row">
          <span>Custom duration</span>
          <label class="switch"><input type="checkbox" id="custom-toggle" ${study.useCustom?'checked':''}><span class="slider-pill"></span></label>
        </div>
        ${study.useCustom ? `
          <div class="stepper-row">
            <span>${study.customMinutes} minutes</span>
            <div class="stepper-controls">
              <button data-step="custom" data-dir="-1">−</button>
              <button data-step="custom" data-dir="1">+</button>
            </div>
          </div>` : ''}
      </div>`;
  }
  return `
    <div class="card">
      <h3 style="margin:0 0 8px;font-size:15px;">Pomodoro settings</h3>
      <p style="font-size:12px;color:var(--text2);margin:0 0 8px;">Alternates focused work with short breaks, and a longer break every ${GameConstants.defaultPomodoroCyclesBeforeLongBreak} cycles. Only work time earns coins.</p>
      ${stepperRow('Focus', study.pomodoroWork, 'work', 'min')}
      ${stepperRow('Short break', study.pomodoroBreak, 'break', 'min')}
      ${stepperRow('Long break', study.pomodoroLongBreak, 'longbreak', 'min')}
      ${stepperRow('Cycles', study.pomodoroCycles, 'cycles', '')}
    </div>`;
}
function stepperRow(label, value, key, unit) {
  return `<div class="stepper-row"><span>${label}: ${value}${unit? ' '+unit:''}</span>
    <div class="stepper-controls">
      <button data-step="${key}" data-dir="-1">−</button>
      <button data-step="${key}" data-dir="1">+</button>
    </div></div>`;
}

function afterRenderStudySetup() {
  document.getElementById('method-config').innerHTML = methodConfigTemplate();
  wireStudySetupEvents();
  document.getElementById('start-session-btn').addEventListener('click', startSession);
}

function wireStudySetupEvents() {
  document.querySelectorAll('#method-seg button').forEach(b => b.addEventListener('click', () => {
    study.method = b.dataset.m;
    afterRenderStudySetup();
  }));
  const grid = document.getElementById('duration-grid');
  if (grid) grid.querySelectorAll('.duration-chip').forEach(b => b.addEventListener('click', () => {
    study.useCustom = false;
    study.selectedDuration = parseInt(b.dataset.min, 10);
    afterRenderStudySetup();
  }));
  const customToggle = document.getElementById('custom-toggle');
  if (customToggle) customToggle.addEventListener('change', () => {
    study.useCustom = customToggle.checked;
    if (study.useCustom) study.selectedDuration = study.customMinutes;
    afterRenderStudySetup();
  });
  document.querySelectorAll('[data-step]').forEach(b => b.addEventListener('click', () => {
    const dir = parseInt(b.dataset.dir, 10);
    const key = b.dataset.step;
    if (key === 'custom') { study.customMinutes = clamp(study.customMinutes + dir*5, 5, 240); study.selectedDuration = study.customMinutes; }
    if (key === 'work') study.pomodoroWork = clamp(study.pomodoroWork + dir*5, 5, 60);
    if (key === 'break') study.pomodoroBreak = clamp(study.pomodoroBreak + dir*1, 1, 30);
    if (key === 'longbreak') study.pomodoroLongBreak = clamp(study.pomodoroLongBreak + dir*5, 5, 45);
    if (key === 'cycles') study.pomodoroCycles = clamp(study.pomodoroCycles + dir*1, 1, 12);
    afterRenderStudySetup();
  }));
}
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

// ---- Timer session state ----
let session = null; // { durationMinutes, remainingSeconds, state }
let timerInterval = null;
let currentPhase = 'work';
let currentCycle = 1;
let accumulatedWorkMinutes = 0;

function newSession(durationMinutes) {
  return { durationMinutes, remainingSeconds: durationMinutes * 60, state: 'running' };
}

function startSession() {
  if (study.method === 'standard') {
    session = newSession(study.selectedDuration);
  } else {
    currentCycle = 1; currentPhase = 'work'; accumulatedWorkMinutes = 0;
    session = newSession(study.pomodoroWork);
  }
  isStudyingNow = true;
  showTimerOverlay();
  startTicking();
}

function startTicking() {
  clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    if (!session || session.state !== 'running') return;
    if (session.remainingSeconds > 0) {
      session.remainingSeconds -= 1;
      updateTimerUI();
    } else {
      session.state = 'completed';
      handlePhaseFinished();
    }
  }, 1000);
}

function handlePhaseFinished() {
  if (study.method === 'standard') {
    clearInterval(timerInterval);
    showCompletionScreen();
    return;
  }
  if (currentPhase === 'work') {
    accumulatedWorkMinutes += study.pomodoroWork;
    if (currentCycle >= study.pomodoroCycles) {
      clearInterval(timerInterval);
      showCompletionScreen();
      return;
    }
    const isLongBreak = currentCycle % GameConstants.defaultPomodoroCyclesBeforeLongBreak === 0;
    currentPhase = isLongBreak ? 'longBreak' : 'shortBreak';
    session = newSession(isLongBreak ? study.pomodoroLongBreak : study.pomodoroBreak);
  } else {
    currentCycle += 1;
    currentPhase = 'work';
    session = newSession(study.pomodoroWork);
  }
  updateTimerUI();
}

function minutesStudiedNow() {
  return study.method === 'standard' ? (session ? session.durationMinutes : 0) : accumulatedWorkMinutes;
}

const PHASE_LABEL = { work: 'Focus', shortBreak: 'Short Break', longBreak: 'Long Break' };

function showTimerOverlay() {
  const overlay = document.createElement('div');
  overlay.className = 'timer-overlay';
  overlay.id = 'timer-overlay';
  overlay.innerHTML = `
    ${study.method === 'pomodoro' ? `<div class="timer-phase">${PHASE_LABEL[currentPhase]}</div>` : ''}
    <div class="ring-wrap">
      <canvas id="ring-canvas" width="240" height="240"></canvas>
      <div class="ring-time" id="ring-time"></div>
    </div>
    ${study.method === 'pomodoro' ? `<div class="timer-cycle">Cycle ${currentCycle} of ${study.pomodoroCycles}</div>` : '<div class="timer-cycle">&nbsp;</div>'}
    <div class="timer-controls">
      <button class="btn-secondary" id="timer-pause">⏸ Pause</button>
      <button class="btn-secondary btn-danger" id="timer-cancel">✕ Cancel</button>
    </div>
  `;
  document.body.appendChild(overlay);
  document.getElementById('timer-pause').addEventListener('click', togglePause);
  document.getElementById('timer-cancel').addEventListener('click', cancelSession);
  updateTimerUI();
}

function updateTimerUI() {
  const overlay = document.getElementById('timer-overlay');
  if (!overlay || !session) return;
  const phaseEl = overlay.querySelector('.timer-phase');
  if (phaseEl) phaseEl.textContent = PHASE_LABEL[currentPhase];
  const cycleEl = overlay.querySelector('.timer-cycle');
  if (cycleEl && study.method === 'pomodoro') cycleEl.textContent = `Cycle ${currentCycle} of ${study.pomodoroCycles}`;
  const mm = String(Math.floor(session.remainingSeconds / 60)).padStart(2, '0');
  const ss = String(session.remainingSeconds % 60).padStart(2, '0');
  document.getElementById('ring-time').textContent = `${mm}:${ss}`;
  const progress = 1 - session.remainingSeconds / (session.durationMinutes * 60);
  drawRing(document.getElementById('ring-canvas'), progress);
  document.getElementById('timer-pause').textContent = session.state === 'paused' ? '▶️ Resume' : '⏸ Pause';
}

function drawRing(canvas, progress) {
  const ctx = canvas.getContext('2d');
  const size = canvas.width, r = size/2 - 10, cx = size/2, cy = size/2;
  ctx.clearRect(0,0,size,size);
  ctx.lineWidth = 14; ctx.lineCap = 'round';
  ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--card').trim() || '#eee';
  ctx.beginPath(); ctx.arc(cx,cy,r,0,Math.PI*2); ctx.stroke();
  ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() || '#e08';
  ctx.beginPath(); ctx.arc(cx,cy,r,-Math.PI/2, -Math.PI/2 + progress*Math.PI*2); ctx.stroke();
}

function togglePause() {
  if (!session) return;
  session.state = session.state === 'running' ? 'paused' : 'running';
  updateTimerUI();
}

function cancelSession() {
  const focusOn = localStorage.getItem(StorageKeys.focusModeEnabled) === 'true';
  if (focusOn && !confirm('Focus Mode is on. Leaving now will end this session early — are you sure?')) return;
  clearInterval(timerInterval);
  session = null;
  isStudyingNow = false;
  document.getElementById('timer-overlay')?.remove();
}

function showCompletionScreen() {
  isStudyingNow = false;
  const overlay = document.getElementById('timer-overlay');
  const minutes = minutesStudiedNow();
  const coins = GameConstants.coinsEarned(minutes);
  overlay.innerHTML = `
    <div class="complete-wrap">
      <div class="complete-emoji">🎉</div>
      <h2 style="margin:0 0 4px;">Session Complete!</h2>
      <p style="color:var(--text2);font-size:13px;margin:0;">You studied for ${minutes} minutes.</p>
      <div class="reward-pill">🪙 +${coins} coins</div>
    </div>
    <button class="btn-primary" id="collect-btn" style="width:100%;">Collect</button>
  `;
  document.getElementById('collect-btn').addEventListener('click', () => {
    applyStudyReward(minutes, coins);
    session = null; currentCycle = 1; currentPhase = 'work'; accumulatedWorkMinutes = 0;
    document.getElementById('timer-overlay')?.remove();
    if (currentTab === 'home') renderHome();
  });
}

// ---------------------------------------------------------------
// GAMES
// ---------------------------------------------------------------
function gamesTemplate() {
  return `
    <div class="top-row">
      <div>
        <h2 style="margin:0 0 2px;font-size:20px;">Arcade</h2>
        <p style="margin:0;font-size:12px;color:var(--text2);">${GameConstants.gameCost} 🪙 per round</p>
      </div>
      <span class="chip">🪙 ${pet.coins}</span>
    </div>
    <div class="card game-card" id="play-pingpong">
      <div class="game-emoji">🏓</div>
      <div class="game-info">
        <div class="game-title">Ping Pong</div>
        <div class="game-desc">Keep the rally alive — don't let the ball drop.</div>
      </div>
      <span class="chip">🪙 ${GameConstants.gameCost}</span>
    </div>
    <div class="card game-card" id="play-tictactoe">
      <div class="game-emoji">⭕️</div>
      <div class="game-info">
        <div class="game-title">Tic Tac Toe</div>
        <div class="game-desc">Best your pet's pixel brain in a classic showdown.</div>
      </div>
      <span class="chip">🪙 ${GameConstants.gameCost}</span>
    </div>
    <div id="feedback-msg" class="feedback-msg hidden"></div>
  `;
}
function afterRenderGames() {
  document.getElementById('play-pingpong').addEventListener('click', () => { if (spendCoins(GameConstants.gameCost)) openPingPong(); else afterRenderGames(); });
  document.getElementById('play-tictactoe').addEventListener('click', () => { if (spendCoins(GameConstants.gameCost)) openTicTacToe(); else afterRenderGames(); });
}

// ---- Ping Pong ----
function openPingPong() {
  renderScreen(); // refresh coin chip behind
  const overlay = document.createElement('div');
  overlay.className = 'game-overlay';
  overlay.id = 'game-overlay';
  const wins = parseInt(localStorage.getItem(StorageKeys.pingPongWins) || '0', 10);
  overlay.innerHTML = `
    <div class="game-header">
      <button class="icon-btn" id="pp-close">✕</button>
      <span class="score" id="pp-score">You 0 – 0 Pet</span>
      <span style="font-size:12px;color:var(--text2);">🏆 ${wins}</span>
    </div>
    <canvas id="pong-canvas"></canvas>
    <p style="text-align:center;font-size:12px;color:var(--text2);margin-top:10px;">Drag, or use ←/→ / A/D, to move your paddle.</p>
    <button class="btn-secondary hidden" id="pp-again">Play Again (🪙 ${GameConstants.gameCost})</button>
  `;
  document.body.appendChild(overlay);
  document.getElementById('pp-close').addEventListener('click', closePingPong);
  runPingPong();
  document.getElementById('pp-again').addEventListener('click', () => {
    if (spendCoins(GameConstants.gameCost)) {
      document.getElementById('pp-again').classList.add('hidden');
      runPingPong();
    }
  });
}
function closePingPong() {
  pongState.running = false;
  cancelAnimationFrame(pongState.raf);
  document.removeEventListener('keydown', pongKeyDown);
  document.removeEventListener('keyup', pongKeyUp);
  document.getElementById('game-overlay')?.remove();
  renderScreen();
}
const pongState = { running:false, raf:null, keys:{} };
function pongKeyDown(e){ pongState.keys[e.key.toLowerCase()] = true; }
function pongKeyUp(e){ pongState.keys[e.key.toLowerCase()] = false; }

function runPingPong() {
  const canvas = document.getElementById('pong-canvas');
  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.clientWidth, cssH = canvas.clientHeight;
  canvas.width = cssW * dpr; canvas.height = cssH * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const W = cssW, H = cssH;
  const paddleW = 70, paddleH = 12, ballR = 8;
  let playerX = W/2 - paddleW/2, petX = W/2 - paddleW/2;
  let ball = { x: W/2, y: H/2, vx: 2.2, vy: 3.2 };
  let playerScore = 0, petScore = 0, suddenDeath = false, winner = null;
  const pointsToEnd = 10;
  let petAimError = 0;

  document.addEventListener('keydown', pongKeyDown);
  document.addEventListener('keyup', pongKeyUp);

  let dragging = false;
  function pointerX(e) { const rect = canvas.getBoundingClientRect(); const cx = (e.touches ? e.touches[0].clientX : e.clientX); return cx - rect.left; }
  canvas.onpointerdown = (e) => { dragging = true; playerX = clamp(pointerX(e) - paddleW/2, 0, W-paddleW); };
  canvas.onpointermove = (e) => { if (dragging) playerX = clamp(pointerX(e) - paddleW/2, 0, W-paddleW); };
  window.addEventListener('pointerup', () => dragging = false);

  function resetBall(dir) {
    ball.x = W/2; ball.y = H/2;
    ball.vx = (Math.random() > 0.5 ? 1 : -1) * (2 + Math.random()*1.5);
    ball.vy = dir * (3 + Math.random());
    petAimError = (Math.random() - 0.5) * 60;
  }
  resetBall(1);

  function updateScoreLabel() {
    document.getElementById('pp-score').textContent = `You ${playerScore} – ${petScore} Pet`;
  }

  pongState.running = true;
  function loop() {
    if (!pongState.running) return;
    if (!winner) {
      // player keyboard
      if (pongState.keys['arrowleft'] || pongState.keys['a']) playerX -= 6;
      if (pongState.keys['arrowright'] || pongState.keys['d']) playerX += 6;
      playerX = clamp(playerX, 0, W - paddleW);

      // pet AI follows the ball with capped speed + aim error
      const target = clamp(ball.x - paddleW/2 + petAimError * 0.15, 0, W - paddleW);
      const petSpeed = 4.0;
      if (petX < target) petX = Math.min(target, petX + petSpeed);
      else if (petX > target) petX = Math.max(target, petX - petSpeed);

      ball.x += ball.vx; ball.y += ball.vy;
      if (ball.x < ballR || ball.x > W - ballR) { ball.vx *= -1; ball.x = clamp(ball.x, ballR, W-ballR); }

      // player paddle collision (bottom)
      if (ball.y > H - 40 - ballR && ball.y < H - 40 + ballR && ball.x > playerX && ball.x < playerX + paddleW && ball.vy > 0) {
        ball.vy *= -1; ball.vx += (ball.x - (playerX+paddleW/2)) * 0.05;
      }
      // pet paddle collision (top)
      if (ball.y < 40 + ballR && ball.y > 40 - ballR && ball.x > petX && ball.x < petX + paddleW && ball.vy < 0) {
        ball.vy *= -1; ball.vx += (ball.x - (petX+paddleW/2)) * 0.05;
        petAimError = (Math.random() - 0.5) * 60;
      }

      // scoring
      if (ball.y > H + ballR) { playerScore += 1; resetBall(-1); checkWin(); updateScoreLabel(); }
      else if (ball.y < -ballR) { petScore += 1; resetBall(1); checkWin(); updateScoreLabel(); }
    }

    ctx.clearRect(0,0,W,H);
    const primary = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim();
    const secondary = getComputedStyle(document.documentElement).getPropertyValue('--secondary').trim();
    const text = getComputedStyle(document.documentElement).getPropertyValue('--text').trim();
    // net
    ctx.strokeStyle = 'rgba(150,150,150,.3)'; ctx.setLineDash([6,6]);
    ctx.beginPath(); ctx.moveTo(0,H/2); ctx.lineTo(W,H/2); ctx.stroke(); ctx.setLineDash([]);
    // paddles
    ctx.fillStyle = primary; roundRect(ctx, playerX, H-40, paddleW, paddleH, 6); ctx.fill();
    ctx.fillStyle = secondary; roundRect(ctx, petX, 40-paddleH, paddleW, paddleH, 6); ctx.fill();
    // ball
    ctx.fillStyle = text; ctx.beginPath(); ctx.arc(ball.x, ball.y, ballR, 0, Math.PI*2); ctx.fill();

    if (winner) {
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0,0,W,H);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(winner === 'player' ? 'You win! 🎉' : 'Your pet wins! 🐱', W/2, H/2);
    }

    pongState.raf = requestAnimationFrame(loop);
  }

  function checkWin() {
    if (playerScore === 5 && petScore === 5) suddenDeath = true;
    if (suddenDeath && (playerScore > petScore || petScore > playerScore) && Math.abs(playerScore-petScore) >= 1 && (playerScore>5||petScore>5)) {
      winner = playerScore > petScore ? 'player' : 'pet';
    } else if (!suddenDeath && (playerScore >= pointsToEnd || petScore >= pointsToEnd) && playerScore !== petScore) {
      winner = playerScore > petScore ? 'player' : 'pet';
    }
    if (winner) {
      pongState.running = false;
      if (winner === 'player') {
        const wins = parseInt(localStorage.getItem(StorageKeys.pingPongWins) || '0', 10) + 1;
        localStorage.setItem(StorageKeys.pingPongWins, String(wins));
      }
      document.getElementById('pp-again')?.classList.remove('hidden');
    }
  }

  loop();
}
function roundRect(ctx,x,y,w,h,r){ ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath(); }

// ---- Tic Tac Toe ----
function openTicTacToe() {
  renderScreen();
  const overlay = document.createElement('div');
  overlay.className = 'game-overlay';
  overlay.id = 'game-overlay';
  overlay.innerHTML = `
    <div class="game-header">
      <button class="icon-btn" id="ttt-close">✕</button>
      <span class="score">Tic Tac Toe</span>
      <span style="width:38px;"></span>
    </div>
    <p class="ttt-status" id="ttt-status">Your move (X)</p>
    <div class="ttt-board" id="ttt-board"></div>
    <button class="btn-secondary hidden" id="ttt-again">Play Again (🪙 ${GameConstants.gameCost})</button>
  `;
  document.body.appendChild(overlay);
  document.getElementById('ttt-close').addEventListener('click', () => { document.getElementById('game-overlay')?.remove(); renderScreen(); });
  startTicTacToe();
  document.getElementById('ttt-again').addEventListener('click', () => {
    if (spendCoins(GameConstants.gameCost)) { document.getElementById('ttt-again').classList.add('hidden'); startTicTacToe(); }
  });
}
function startTicTacToe() {
  let board = Array(9).fill(null);
  let over = false;
  const boardEl = document.getElementById('ttt-board');
  const statusEl = document.getElementById('ttt-status');
  const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];

  function winnerOf(b) {
    for (const l of lines) { const [a,c,d] = l; if (b[a] && b[a]===b[c] && b[a]===b[d]) return b[a]; }
    return b.every(Boolean) ? 'draw' : null;
  }
  function render() {
    boardEl.innerHTML = board.map((v,i) => `<button class="ttt-cell" data-i="${i}">${v||''}</button>`).join('');
    boardEl.querySelectorAll('.ttt-cell').forEach(c => c.addEventListener('click', () => onCell(parseInt(c.dataset.i,10))));
  }
  function onCell(i) {
    if (over || board[i]) return;
    board[i] = 'X';
    render();
    const w = winnerOf(board);
    if (w) return finish(w);
    setTimeout(petMove, 350);
  }
  function petMove() {
    if (over) return;
    const i = pickPetMove(board);
    if (i != null) board[i] = 'O';
    render();
    const w = winnerOf(board);
    if (w) finish(w);
    else statusEl.textContent = 'Your move (X)';
  }
  function pickPetMove(b) {
    const avail = b.map((v,i)=>v?null:i).filter(v=>v!==null);
    // try win
    for (const i of avail) { const t=[...b]; t[i]='O'; if (winnerOf(t)==='O') return i; }
    // block
    for (const i of avail) { const t=[...b]; t[i]='X'; if (winnerOf(t)==='X') return i; }
    if (b[4]==null) return 4;
    const corners = [0,2,6,8].filter(i=>avail.includes(i));
    if (corners.length) return corners[Math.floor(Math.random()*corners.length)];
    return avail[Math.floor(Math.random()*avail.length)];
  }
  function finish(w) {
    over = true;
    statusEl.textContent = w === 'draw' ? "It's a draw!" : (w === 'X' ? 'You win! 🎉' : 'Your pet wins! 🐱');
    document.getElementById('ttt-again').classList.remove('hidden');
  }
  render();
}

// ---------------------------------------------------------------
// QUIZZIM — ChatGPT only. On-Device and Cloud (Apple Foundation
// Models) are not applicable on the web and are shown disabled.
// ---------------------------------------------------------------
function loadThreads() {
  try { return JSON.parse(localStorage.getItem(StorageKeys.quizzimThreads) || '[]'); } catch { return []; }
}
function saveThreads(t) { localStorage.setItem(StorageKeys.quizzimThreads, JSON.stringify(t)); }

function quizzimTemplate() {
  const threads = loadThreads().sort((a,b) => b.updatedAt - a.updatedAt);
  return `
    <h2 style="margin:0 0 4px;font-size:20px;">🧠 Quizzim</h2>
    <p style="margin:0 0 16px;color:var(--text2);font-size:13px;">Your study chat companion.</p>

    <div class="quiz-model-row">
      <span class="qi">💬</span>
      <div style="flex:1;">
        <div class="qt">ChatGPT</div>
        <div class="qs">Your own ChatGPT account — no API key, no per-message cost</div>
      </div>
      <span class="badge-locked">ACTIVE</span>
    </div>
    <div class="quiz-model-row quiz-disabled-row">
      <span class="qi">📱</span>
      <div style="flex:1;">
        <div class="qt">On-Device</div>
        <div class="qs">Disabled — Apple Intelligence isn't available on the web</div>
      </div>
      <span class="badge-locked">DISABLED</span>
    </div>
    <div class="quiz-model-row quiz-disabled-row">
      <span class="qi">☁️</span>
      <div style="flex:1;">
        <div class="qt">Cloud</div>
        <div class="qs">Disabled — Apple Private Cloud Compute isn't available on the web</div>
      </div>
      <span class="badge-locked">DISABLED</span>
    </div>

    <div class="card">
      <p style="font-size:13px;margin:0 0 12px;">ChatGPT can't be embedded directly on a regular web page — ChatGPT blocks that. Tapping below opens your real ChatGPT conversation in a new tab, signed in with your own account.</p>
      <button class="btn-primary" id="open-chatgpt-btn">Open ChatGPT ↗</button>
    </div>

    <h3 style="font-size:14px;margin:20px 0 6px;">Recent sessions</h3>
    <div class="card" id="threads-card" style="padding:6px 14px;">
      ${threads.length === 0 ? '<p style="font-size:12px;color:var(--text2);padding:10px 4px;">No sessions yet — open ChatGPT to start one.</p>' :
        threads.map(t => `
          <div class="quiz-thread" data-id="${t.id}">
            <div>
              <div class="qtt">${escapeHtml(t.title)}</div>
              <div class="qtd">${new Date(t.updatedAt).toLocaleString()}</div>
            </div>
            <button data-del="${t.id}">🗑</button>
          </div>`).join('')}
    </div>
    <button class="btn-secondary" id="new-thread-btn">+ New Session Label</button>
  `;
}
function afterRenderQuizzim() {
  document.getElementById('open-chatgpt-btn').addEventListener('click', () => {
    window.open('https://chatgpt.com', '_blank', 'noopener');
  });
  document.getElementById('new-thread-btn').addEventListener('click', () => {
    const title = prompt('Label this session (e.g. the subject you\'re studying):', 'New Chat');
    if (!title) return;
    const threads = loadThreads();
    threads.push({ id: crypto.randomUUID(), title, updatedAt: Date.now() });
    saveThreads(threads);
    renderScreen();
  });
  document.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const id = b.dataset.del;
    saveThreads(loadThreads().filter(t => t.id !== id));
    renderScreen();
  }));
}

// ---------------------------------------------------------------
// PROGRESS
// ---------------------------------------------------------------
function progressTemplate() {
  const wins = parseInt(localStorage.getItem(StorageKeys.pingPongWins) || '0', 10);
  return `
    <h2 style="margin:0 0 16px;font-size:20px;">📊 Progress</h2>
    <div class="stat-grid">
      <div class="stat-card"><div class="num">⭐ ${pet.level}</div><div class="cap">Level</div></div>
      <div class="stat-card"><div class="num">🪙 ${pet.totalCoinsEarned}</div><div class="cap">Coins Earned</div></div>
      <div class="stat-card"><div class="num">${pet.totalMinutesStudied}</div><div class="cap">Minutes Studied</div></div>
      <div class="stat-card"><div class="num">${pet.sessionsCompleted}</div><div class="cap">Sessions</div></div>
      <div class="stat-card"><div class="num">🔥 ${pet.studyStreak}</div><div class="cap">Day Streak</div></div>
      <div class="stat-card"><div class="num">🏓 ${wins}</div><div class="cap">Ping Pong Wins</div></div>
    </div>
  `;
}

// ---------------------------------------------------------------
// SETTINGS MODAL
// ---------------------------------------------------------------
function openSettings() {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.id = 'settings-backdrop';
  backdrop.innerHTML = `
    <div class="modal-sheet">
      <div class="modal-header"><h3>Settings</h3><button id="settings-done">Done</button></div>

      <div class="section-title">Account</div>
      <p style="font-size:13px;color:var(--text2);margin:0 0 8px;">${localStorage.getItem(StorageKeys.email) || 'Signed in'}</p>
      <button class="btn-secondary btn-danger" id="logout-btn">Log Out</button>

      <div class="section-title">Appearance</div>
      <div class="appearance-row" id="appearance-row">
        ${['system','light','dark'].map(m => `<button data-mode="${m}" class="${ (localStorage.getItem(StorageKeys.appearance)||'system')===m ? 'active':''}">${m[0].toUpperCase()+m.slice(1)}</button>`).join('')}
      </div>

      <div class="section-title">Theme Color</div>
      <div class="swatches" id="theme-swatches">
        ${Object.entries(THEMES).map(([key,t]) => `
          <button class="swatch-btn" data-theme="${key}">
            <span class="swatch-dot ${ (localStorage.getItem(StorageKeys.colorTheme)||'default')===key ? 'selected':''}" style="background:${t.bgL}">
              ${ (localStorage.getItem(StorageKeys.colorTheme)||'default')===key ? '✓' : '' }
            </span>
            <span class="lbl">${t.name}</span>
          </button>`).join('')}
      </div>

      <div class="section-title">Focus Mode</div>
      <div class="toggle-row">
        <span>👁️‍🗨️ Focus Mode</span>
        <label class="switch"><input type="checkbox" id="focus-toggle" ${localStorage.getItem(StorageKeys.focusModeEnabled)==='true'?'checked':''}><span class="slider-pill"></span></label>
      </div>
      <p class="settings-footnote">Locks in your study sessions with a distraction-minimal timer and requires confirmation to leave early. This does not block other apps or sites on your device.</p>

      <div class="section-title">Quizzim</div>
      <p class="settings-footnote">Quizzim runs on ChatGPT only. On-Device and Cloud model sources are disabled and not available on the web.</p>

      <div class="section-title">About</div>
      <div class="version-row"><span>Version</span><span>${BuildInfo.versionName} (${BuildInfo.buildNumber})</span></div>
    </div>
  `;
  document.body.appendChild(backdrop);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.remove(); });
  document.getElementById('settings-done').addEventListener('click', () => backdrop.remove());
  document.getElementById('logout-btn').addEventListener('click', () => {
    localStorage.setItem(StorageKeys.isLoggedIn, 'false');
    backdrop.remove();
    showLogin();
  });
  document.getElementById('appearance-row').querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    localStorage.setItem(StorageKeys.appearance, b.dataset.mode);
    applyTheme();
    openSettings(); backdrop.remove();
  }));
  document.getElementById('theme-swatches').querySelectorAll('.swatch-btn').forEach(b => b.addEventListener('click', () => {
    localStorage.setItem(StorageKeys.colorTheme, b.dataset.theme);
    applyTheme();
    backdrop.remove(); openSettings();
  }));
  document.getElementById('focus-toggle').addEventListener('change', (e) => {
    localStorage.setItem(StorageKeys.focusModeEnabled, e.target.checked ? 'true' : 'false');
  });
}

// ---------------------------------------------------------------
// LOGIN
// ---------------------------------------------------------------
function showLogin() {
  document.getElementById('login-screen').classList.remove('hidden');
  document.getElementById('app').classList.add('hidden');
}
function showApp() {
  document.getElementById('login-screen').classList.add('hidden');
  document.getElementById('app').classList.remove('hidden');
  renderTabbar();
  renderScreen();
  startBathroomLoop();
}
function wireLogin() {
  const err = document.getElementById('login-error');
  function attempt(mode) {
    const email = document.getElementById('login-email').value.trim();
    const pw = document.getElementById('login-password').value.trim();
    if (!email || !pw) { err.textContent = mode === 'login' ? 'Please enter an email and password.' : 'Please enter an email and password to create an account.'; return; }
    err.textContent = '';
    localStorage.setItem(StorageKeys.email, email);
    localStorage.setItem(StorageKeys.isLoggedIn, 'true');
    showApp();
  }
  document.getElementById('login-btn').addEventListener('click', () => attempt('login'));
  document.getElementById('create-account-btn').addEventListener('click', () => attempt('create'));
}

// ---------------------------------------------------------------
// INIT
// ---------------------------------------------------------------
applyTheme();
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if ((localStorage.getItem(StorageKeys.appearance)||'system') === 'system') applyTheme();
});
wireLogin();
if (localStorage.getItem(StorageKeys.isLoggedIn) === 'true') showApp();
else showLogin();
