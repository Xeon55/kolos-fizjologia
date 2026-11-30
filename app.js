import { TARGET_QUESTIONS, POOL_DISTRACTORS, BONUS_URL } from './questions.js';
import { createHudCanvas } from './hud-canvas.js';

const START_HOLD_MS = 2000;
const CHARGE_HOLD_MS = 2200;
const SCAN_DURATION_MS = 1600;
const DECAY_DURATION_MS = 550;
const ADVANCE_DELAY_MS = 450;
const BONUS_DELAY_MS = 250;

const START_CIRCUMFERENCE = 2 * Math.PI * 80;
const CHARGE_CIRCUMFERENCE = 2 * Math.PI * 70;

const canvasEl = document.getElementById('hud-canvas');
const flashOverlay = document.getElementById('flash-overlay');
const hudLuckValue = document.getElementById('hud-luck-value');

const screenStart = document.getElementById('screen-start');
const screenQuestion = document.getElementById('screen-question');
const screenFinale = document.getElementById('screen-finale');

const btnStart = document.getElementById('btn-start');
const startRingProgress = document.getElementById('start-ring-progress');
const startPercent = document.getElementById('start-percent');
const startLog = document.getElementById('start-log');

const qStepLabel = document.getElementById('q-step-label');
const stepSegments = Array.from(document.querySelectorAll('.step-seg'));
const qCard = document.getElementById('q-card');
const qBadge = document.getElementById('q-badge');
const qText = document.getElementById('q-text');
const qLogs = document.getElementById('q-logs');
const qChargeFill = document.getElementById('q-charge-fill');
const qChargePct = document.getElementById('q-charge-pct');
const btnCharge = document.getElementById('btn-charge');
const chargeRingProgress = document.getElementById('charge-ring-progress');
const chargeBtnHint = document.getElementById('charge-btn-hint');

const finaleLuck = document.getElementById('finale-luck');
const finaleList = document.getElementById('finale-list');
const btnBonus = document.getElementById('btn-bonus');

const hudCanvas = createHudCanvas(canvasEl);

let currentQuestionIdx = 0;
let baseLuck = 100;
let isLockedForCharge = false;
let isTransitioning = false;
let activeScanTimers = [];

function initRing(circleEl, circumference) {
  if (!circleEl) return;
  circleEl.style.strokeDasharray = `${circumference}`;
  circleEl.style.strokeDashoffset = `${circumference}`;
}

function setRingProgress(circleEl, circumference, progress) {
  if (!circleEl) return;
  const clamped = Math.max(0, Math.min(1, progress));
  circleEl.style.strokeDashoffset = `${circumference * (1 - clamped)}`;
}

function triggerFlash() {
  if (!flashOverlay) return;
  flashOverlay.classList.remove('is-flashing');
  void flashOverlay.offsetWidth;
  flashOverlay.classList.add('is-flashing');
  window.setTimeout(() => {
    flashOverlay.classList.remove('is-flashing');
  }, 480);
}

function showScreen(targetScreen) {
  [screenStart, screenQuestion, screenFinale].forEach((el) => {
    if (!el) return;
    el.classList.toggle('is-active', el === targetScreen);
  });
}

function clearScanTimers() {
  activeScanTimers.forEach((id) => window.clearTimeout(id));
  activeScanTimers = [];
}

function appendLogLine(container, text, isHighlight = false) {
  if (!container) return;
  const line = document.createElement('div');
  line.className = isHighlight ? 'log-line is-highlight' : 'log-line';
  line.textContent = text;
  container.appendChild(line);
  container.scrollTop = container.scrollHeight;
}

/**
 * Mobile-safe hold controller using Pointer Events.
 * Prevents context menus, text selection, and handles early-release decay.
 */
function createHoldController(buttonEl, {
  durationMs,
  isEnabled = () => true,
  onStart = () => {},
  onRelease = () => {},
  onProgress = () => {},
  onComplete = () => {},
}) {
  let holding = false;
  let completed = false;
  let activePointerId = null;
  let progress = 0;
  let rafId = null;
  let lastFrameTime = 0;

  function stopLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function tick(now) {
    const dt = Math.min(50, Math.max(1, now - lastFrameTime));
    lastFrameTime = now;

    if (holding) {
      progress = Math.min(1, progress + dt / durationMs);
      onProgress(progress);

      if (progress >= 1 && !completed) {
        completed = true;
        holding = false;
        activePointerId = null;
        stopLoop();
        onComplete();
        return;
      }
    } else if (progress > 0) {
      progress = Math.max(0, progress - dt / DECAY_DURATION_MS);
      onProgress(progress);
      if (progress <= 0) {
        stopLoop();
        return;
      }
    } else {
      stopLoop();
      return;
    }

    rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (rafId === null) {
      lastFrameTime = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }

  function handlePointerDown(e) {
    if (!isEnabled() || completed) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;

    e.preventDefault();
    holding = true;
    activePointerId = e.pointerId;

    if (typeof buttonEl.setPointerCapture === 'function') {
      try {
        buttonEl.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable
      }
    }

    onStart();
    startLoop();
  }

  function handlePointerEnd(e) {
    if (!holding) return;
    if (activePointerId !== null && e.pointerId !== activePointerId) return;

    holding = false;
    activePointerId = null;
    onRelease();
    startLoop();
  }

  buttonEl.addEventListener('pointerdown', handlePointerDown);
  buttonEl.addEventListener('pointerup', handlePointerEnd);
  buttonEl.addEventListener('pointercancel', handlePointerEnd);
  buttonEl.addEventListener('pointerleave', handlePointerEnd);
  buttonEl.addEventListener('contextmenu', (e) => e.preventDefault());
  buttonEl.addEventListener('selectstart', (e) => e.preventDefault());

  return {
    reset() {
      holding = false;
      completed = false;
      activePointerId = null;
      progress = 0;
      stopLoop();
      onProgress(0);
    },
  };
}

// --- Start Screen ---
initRing(startRingProgress, START_CIRCUMFERENCE);
initRing(chargeRingProgress, CHARGE_CIRCUMFERENCE);

const startController = createHoldController(btnStart, {
  durationMs: START_HOLD_MS,
  isEnabled: () => !isTransitioning && screenStart.classList.contains('is-active'),
  onStart() {
    btnStart.classList.add('is-holding');
    if (startLog) {
      startLog.innerHTML = '<span class="log-line is-highlight">&gt; СИНХРОНІЗАЦІЯ БІОМЕТРІЇ АНІ... НЕ ВІДПУСКАЙТЕ</span>';
    }
  },
  onRelease() {
    btnStart.classList.remove('is-holding');
    if (startLog) {
      startLog.innerHTML = '<span class="log-line">&gt; СИСТЕМА ГОТОВА. ОЧІКУВАННЯ БІОМЕТРИЧНОГО УТРИМАННЯ...</span>';
    }
  },
  onProgress(p) {
    setRingProgress(startRingProgress, START_CIRCUMFERENCE, p);
    if (startPercent) {
      startPercent.textContent = `${Math.round(p * 100)}%`;
    }
    hudCanvas.setIntensity(p);
  },
  onComplete() {
    isTransitioning = true;
    btnStart.classList.remove('is-holding');
    hudCanvas.setIntensity(0);
    hudCanvas.pulse('#00ff9d');
    triggerFlash();
    navigator.vibrate?.(40);

    window.setTimeout(() => {
      isTransitioning = false;
      currentQuestionIdx = 0;
      baseLuck = 100;
      showScreen(screenQuestion);
      startQuestion(0);
    }, 320);
  },
});

// --- Question Screen ---
const chargeController = createHoldController(btnCharge, {
  durationMs: CHARGE_HOLD_MS,
  isEnabled: () => isLockedForCharge && !isTransitioning && !btnCharge.disabled,
  onStart() {
    btnCharge.classList.add('is-holding');
    qCard.classList.add('is-charging');
    if (chargeBtnHint) {
      chargeBtnHint.textContent = 'ПЕРЕДАЧА ІМПУЛЬСУ УДАЧІ...';
    }
  },
  onRelease() {
    btnCharge.classList.remove('is-holding');
    qCard.classList.remove('is-charging');
    if (isLockedForCharge && chargeBtnHint) {
      chargeBtnHint.textContent = 'ЗАТИСНИ ДЛЯ КОДУВАННЯ';
    }
  },
  onProgress(p) {
    setRingProgress(chargeRingProgress, CHARGE_CIRCUMFERENCE, p);
    const pct = Math.round(p * 100);
    if (qChargeFill) {
      qChargeFill.style.width = `${pct}%`;
    }
    if (qChargePct) {
      qChargePct.textContent = `${pct}%`;
    }

    const question = TARGET_QUESTIONS[currentQuestionIdx];
    if (question && hudLuckValue) {
      const currentLuck = Math.round(baseLuck + question.luckGain * p);
      hudLuckValue.textContent = `${currentLuck}%`;
    }
    hudCanvas.setIntensity(p);
  },
  onComplete() {
    isTransitioning = true;
    isLockedForCharge = false;
    btnCharge.disabled = true;
    btnCharge.classList.remove('is-holding');
    qCard.classList.remove('is-charging');
    qCard.classList.add('is-charged');

    const question = TARGET_QUESTIONS[currentQuestionIdx];
    if (question) {
      baseLuck += question.luckGain;
      if (hudLuckValue) {
        hudLuckValue.textContent = `${baseLuck}%`;
      }
    }

    if (chargeBtnHint) {
      chargeBtnHint.textContent = 'ЗАРЯД ЗАФІКСОВАНО ✓';
    }

    hudCanvas.setIntensity(0);
    hudCanvas.pulse('#00ff9d');
    triggerFlash();
    navigator.vibrate?.([30, 40, 60]);

    window.setTimeout(() => {
      isTransitioning = false;
      if (currentQuestionIdx + 1 < TARGET_QUESTIONS.length) {
        startQuestion(currentQuestionIdx + 1);
      } else {
        showFinale();
      }
    }, ADVANCE_DELAY_MS);
  },
});

function updateStepHeader(idx) {
  if (qStepLabel) {
    qStepLabel.textContent = `ПИТАННЯ ${idx + 1} / ${TARGET_QUESTIONS.length}`;
  }
  stepSegments.forEach((seg, segIdx) => {
    seg.classList.toggle('is-done', segIdx < idx);
    seg.classList.toggle('is-current', segIdx === idx);
  });
}

function startQuestion(idx) {
  clearScanTimers();
  currentQuestionIdx = idx;
  isLockedForCharge = false;
  isTransitioning = false;

  const question = TARGET_QUESTIONS[idx];
  updateStepHeader(idx);

  chargeController.reset();
  btnCharge.disabled = true;
  if (chargeBtnHint) {
    chargeBtnHint.textContent = 'ОЧІКУВАННЯ ФІКСАЦІЇ ЦІЛІ...';
  }

  qCard.classList.remove('is-locked', 'is-charging', 'is-charged');
  qCard.classList.add('is-scanning');

  if (qBadge) {
    qBadge.textContent = 'СКАНУВАННЯ БАЗИ...';
  }
  if (qLogs) {
    qLogs.innerHTML = '';
  }
  if (qChargeFill) {
    qChargeFill.style.width = '0%';
  }
  if (qChargePct) {
    qChargePct.textContent = '0%';
  }

  // Decelerating roulette ticks across ~1600ms
  const rouletteTimes = [0, 70, 150, 240, 345, 465, 605, 770, 965, 1190, 1420];
  let lastPickIdx = -1;

  rouletteTimes.forEach((delay) => {
    const tId = window.setTimeout(() => {
      if (!POOL_DISTRACTORS.length || !qText) return;
      let pick = Math.floor(Math.random() * POOL_DISTRACTORS.length);
      if (pick === lastPickIdx && POOL_DISTRACTORS.length > 1) {
        pick = (pick + 1) % POOL_DISTRACTORS.length;
      }
      lastPickIdx = pick;
      qText.textContent = POOL_DISTRACTORS[pick];
    }, delay);
    activeScanTimers.push(tId);
  });

  // Append telemetry logs progressively during Phase A
  const logTimes = [180, 760, 1520];
  question.logs.forEach((logLine, logIdx) => {
    const delay = logTimes[logIdx] ?? 200 * (logIdx + 1);
    const tId = window.setTimeout(() => {
      appendLogLine(qLogs, logLine, logIdx === question.logs.length - 1);
    }, delay);
    activeScanTimers.push(tId);
  });

  // Lock onto target question at ~1600ms
  const lockTimer = window.setTimeout(() => {
    qCard.classList.remove('is-scanning');
    qCard.classList.add('is-locked');

    if (qBadge) {
      qBadge.textContent = 'ЦІЛЬ ЗАФІКСОВАНО • 100% ПОВТОРЕННЯ';
    }
    if (qText) {
      qText.textContent = question.title;
    }

    isLockedForCharge = true;
    btnCharge.disabled = false;
    if (chargeBtnHint) {
      chargeBtnHint.textContent = 'ЗАТИСНИ ДЛЯ КОДУВАННЯ';
    }
    hudCanvas.pulse('#00f0ff');
  }, SCAN_DURATION_MS);

  activeScanTimers.push(lockTimer);
}

// --- Finale Screen ---
function showFinale() {
  clearScanTimers();
  showScreen(screenFinale);

  if (finaleLuck) {
    finaleLuck.textContent = '9999%';
  }
  if (hudLuckValue) {
    hudLuckValue.textContent = '9999%';
  }

  if (finaleList) {
    finaleList.innerHTML = '';
    TARGET_QUESTIONS.forEach((q, i) => {
      const li = document.createElement('li');
      li.className = 'finale-list-item';

      const codeSpan = document.createElement('span');
      codeSpan.className = 'finale-item-code';
      codeSpan.textContent = `0${i + 1} // ${q.code}`;

      const titleSpan = document.createElement('span');
      titleSpan.className = 'finale-item-title';
      titleSpan.textContent = q.title;

      li.appendChild(codeSpan);
      li.appendChild(titleSpan);
      finaleList.appendChild(li);
    });
  }

  hudCanvas.pulse('#00ff9d');
}

if (btnBonus) {
  btnBonus.addEventListener('click', () => {
    btnBonus.disabled = true;
    btnBonus.classList.add('is-activating');
    triggerFlash();
    hudCanvas.pulse('#00ff9d');
    navigator.vibrate?.(50);

    window.setTimeout(() => {
      window.location.href = BONUS_URL;
    }, BONUS_DELAY_MS);
  });
}

// Ensure initial state is clean
startController.reset();
