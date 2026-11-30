/**
 * Holographic Sci-Fi Lab HUD background canvas.
 * Renders a subtle lab grid, live action-potential / ECG waveform,
 * converging energy particles, and radial pulse waves.
 */

const DEFAULT_PULSE_COLOR = '#00f0ff';

function clamp01(value) {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

/**
 * Generates a stylized action-potential + ECG-like y-offset (-1..1)
 * for a normalized phase t in [0, 1).
 */
function sampleActionPotential(phase) {
  const p = ((phase % 1) + 1) % 1;

  // Small P-wave / pre-depolarization bump
  if (p >= 0.12 && p < 0.22) {
    const x = (p - 0.12) / 0.1;
    return -0.14 * Math.sin(x * Math.PI);
  }
  // Sharp Q dip
  if (p >= 0.26 && p < 0.29) {
    const x = (p - 0.26) / 0.03;
    return 0.22 * Math.sin(x * Math.PI);
  }
  // Tall R / action-potential spike
  if (p >= 0.29 && p < 0.35) {
    const x = (p - 0.29) / 0.06;
    return -1.0 * Math.sin(x * Math.PI);
  }
  // S undershoot / hyperpolarization
  if (p >= 0.35 && p < 0.41) {
    const x = (p - 0.35) / 0.06;
    return 0.38 * Math.sin(x * Math.PI);
  }
  // T-wave / repolarization dome
  if (p >= 0.48 && p < 0.64) {
    const x = (p - 0.48) / 0.16;
    return -0.24 * Math.sin(x * Math.PI);
  }
  return 0;
}

export function createHudCanvas(canvasEl) {
  if (!canvasEl) {
    return { setIntensity() {}, pulse() {} };
  }

  const ctx = canvasEl.getContext('2d');
  if (!ctx) {
    return { setIntensity() {}, pulse() {} };
  }

  let width = 0;
  let height = 0;
  let dpr = 1;

  let targetIntensity = 0;
  let intensity = 0;
  let lastTime = performance.now();
  let wavePhase = 0;

  const pulses = [];
  const particles = [];
  const PARTICLE_COUNT = 38;

  function createParticle(randomProgress = false) {
    const angle = Math.random() * Math.PI * 2;
    const maxRadius = Math.hypot(width || 400, height || 800) * 0.58;
    const radius = randomProgress
      ? Math.random() * maxRadius
      : maxRadius * (0.65 + Math.random() * 0.35);

    return {
      angle,
      radius,
      baseSpeed: 12 + Math.random() * 24,
      angularSpeed: (Math.random() - 0.5) * 0.35,
      size: 1.1 + Math.random() * 1.9,
      alpha: 0.25 + Math.random() * 0.55,
      hueShift: Math.random() > 0.35 ? 'cyan' : 'emerald',
    };
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvasEl.width = Math.floor(width * dpr);
    canvasEl.height = Math.floor(height * dpr);
    canvasEl.style.width = `${width}px`;
    canvasEl.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resize();
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    particles.push(createParticle(true));
  }
  window.addEventListener('resize', resize, { passive: true });

  function drawGrid() {
    const step = 36;
    const gridAlpha = 0.045 + intensity * 0.04;

    ctx.save();
    ctx.strokeStyle = `rgba(0, 240, 255, ${gridAlpha.toFixed(3)})`;
    ctx.lineWidth = 1;

    ctx.beginPath();
    for (let x = (width % step) * 0.5; x < width; x += step) {
      const px = Math.round(x) + 0.5;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, height);
    }
    for (let y = (height % step) * 0.5; y < height; y += step) {
      const py = Math.round(y) + 0.5;
      ctx.moveTo(0, py);
      ctx.lineTo(width, py);
    }
    ctx.stroke();

    // Subtle center reticle
    const cx = width * 0.5;
    const cy = height * 0.5;
    const reticleRadius = 90 + intensity * 26;
    ctx.strokeStyle = `rgba(0, 212, 170, ${(0.06 + intensity * 0.14).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(cx, cy, reticleRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawWaveform(dt) {
    const speed = 0.32 + intensity * 0.55;
    wavePhase = (wavePhase + dt * speed) % 1;

    const baseY = height * 0.52;
    const amplitude = Math.min(height * 0.11, 64) * (0.65 + intensity * 0.65);
    const cycles = Math.max(1.4, width / 260);
    const stepX = 4;

    ctx.save();
    ctx.lineWidth = 1.6 + intensity * 1.1;
    ctx.strokeStyle =
      intensity > 0.65
        ? `rgba(0, 255, 157, ${(0.22 + intensity * 0.28).toFixed(3)})`
        : `rgba(0, 240, 255, ${(0.16 + intensity * 0.26).toFixed(3)})`;
    ctx.shadowColor = intensity > 0.65 ? '#00ff9d' : '#00f0ff';
    ctx.shadowBlur = 6 + intensity * 12;

    ctx.beginPath();
    for (let x = 0; x <= width; x += stepX) {
      const normX = x / Math.max(width, 1);
      const sample = sampleActionPotential(normX * cycles - wavePhase);
      const y = baseY + sample * amplitude;
      if (x === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();

    // Scanning cursor dot riding the waveform
    const scanX = ((wavePhase * 1.25) % 1) * width;
    const scanSample = sampleActionPotential((scanX / Math.max(width, 1)) * cycles - wavePhase);
    const scanY = baseY + scanSample * amplitude;
    ctx.fillStyle = intensity > 0.65 ? '#00ff9d' : '#00f0ff';
    ctx.beginPath();
    ctx.arc(scanX, scanY, 2.4 + intensity * 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawParticles(dt) {
    const cx = width * 0.5;
    const cy = height * 0.52;
    const maxRadius = Math.hypot(width, height) * 0.6;

    ctx.save();
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const inwardSpeed = p.baseSpeed * (0.25 + intensity * 4.5);
      p.radius -= inwardSpeed * dt;
      p.angle += p.angularSpeed * (1 + intensity * 2.4) * dt;

      if (p.radius < 14) {
        p.radius = maxRadius * (0.72 + Math.random() * 0.28);
        p.angle = Math.random() * Math.PI * 2;
      }

      const x = cx + Math.cos(p.angle) * p.radius;
      const y = cy + Math.sin(p.angle) * p.radius;
      const fade = Math.min(1, p.radius / 90);
      const alpha = p.alpha * (0.45 + intensity * 0.55) * fade;

      ctx.fillStyle =
        p.hueShift === 'emerald'
          ? `rgba(0, 255, 157, ${alpha.toFixed(3)})`
          : `rgba(0, 240, 255, ${alpha.toFixed(3)})`;

      ctx.beginPath();
      ctx.arc(x, y, p.size * (1 + intensity * 0.45), 0, Math.PI * 2);
      ctx.fill();

      // Subtle convergence streak when charging
      if (intensity > 0.2) {
        const tailLen = 6 + intensity * 18;
        const tx = cx + Math.cos(p.angle) * (p.radius + tailLen);
        const ty = cy + Math.sin(p.angle) * (p.radius + tailLen);
        ctx.strokeStyle =
          p.hueShift === 'emerald'
            ? `rgba(0, 255, 157, ${(alpha * 0.45).toFixed(3)})`
            : `rgba(0, 240, 255, ${(alpha * 0.45).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawPulses(dt) {
    if (pulses.length === 0) return;

    const cx = width * 0.5;
    const cy = height * 0.52;
    const maxRadius = Math.hypot(width, height) * 0.65;

    ctx.save();
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i];
      p.progress += dt * 1.45;
      if (p.progress >= 1) {
        pulses.splice(i, 1);
        continue;
      }

      const eased = 1 - Math.pow(1 - p.progress, 3);
      const radius = 24 + eased * maxRadius;
      const alpha = (1 - p.progress) * 0.7;

      ctx.strokeStyle = p.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 2.5 * (1 - p.progress * 0.6);
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    // Smoothly approach targetIntensity
    intensity += (targetIntensity - intensity) * Math.min(1, dt * 8);

    ctx.clearRect(0, 0, width, height);
    drawGrid();
    drawWaveform(dt);
    drawParticles(dt);
    drawPulses(dt);

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);

  return {
    setIntensity(value) {
      targetIntensity = clamp01(value);
    },
    pulse(color = DEFAULT_PULSE_COLOR) {
      pulses.push({
        color: color || DEFAULT_PULSE_COLOR,
        progress: 0,
      });
    },
  };
}
