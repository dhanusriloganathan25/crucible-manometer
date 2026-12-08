/**
 * CRUCIBLE MANOMETER
 * Single-screen 2D HTML5 Canvas pressure-balancing & smelting game.
 * Zero external dependencies — modular vanilla ES6 architecture.
 */
(() => {
  'use strict';

  /* ============================================================================
   * 1. CONFIGURATION & CONSTANTS
   * ========================================================================== */
  const CONFIG = Object.freeze({
    LOGICAL_WIDTH: 1280,
    LOGICAL_HEIGHT: 720,
    MAX_DT: 0.05,
    MAX_DPR: 2,

    PRESSURE_MIN: 0,
    PRESSURE_MAX: 120,
    REDLINE_KPA: 95,
    STALL_KPA: 15,

    // U-Tube Manometer physics (damped spring fluid column)
    MERCURY_STIFFNESS: 48,
    MERCURY_DAMPING: 8.6,

    // Batches / Alloys
    BATCHES: [
      {
        name: 'BRONZE ALLOY',
        moltenColor: '#ff7b29',
        moltenCore: '#ffd27d',
        targetMin: 35,
        targetMax: 68,
        bandWidth: 22,
        driftSpeed: 0.35,
        smeltRate: 11.5,
        reagentInterval: 7.5,
        surgeStrength: 16,
      },
      {
        name: 'QUICKSILVER AMALGAM',
        moltenColor: '#e85d35',
        moltenCore: '#ffe099',
        targetMin: 32,
        targetMax: 76,
        bandWidth: 20,
        driftSpeed: 0.55,
        smeltRate: 10.5,
        reagentInterval: 6.4,
        surgeStrength: 21,
      },
      {
        name: 'COBALT STEEL',
        moltenColor: '#ff5126',
        moltenCore: '#fff0b3',
        targetMin: 40,
        targetMax: 84,
        bandWidth: 18,
        driftSpeed: 0.72,
        smeltRate: 9.8,
        reagentInterval: 5.8,
        surgeStrength: 25,
      },
      {
        name: 'AETHER BRASS',
        moltenColor: '#ff9a1f',
        moltenCore: '#fff7cc',
        targetMin: 28,
        targetMax: 86,
        bandWidth: 16,
        driftSpeed: 0.9,
        smeltRate: 9.2,
        reagentInterval: 5.2,
        surgeStrength: 29,
      },
      {
        name: 'SOLARIS GOLD',
        moltenColor: '#ffbe2e',
        moltenCore: '#ffffff',
        targetMin: 30,
        targetMax: 90,
        bandWidth: 15,
        driftSpeed: 1.08,
        smeltRate: 8.8,
        reagentInterval: 4.8,
        surgeStrength: 33,
      },
    ],

    REAGENTS: [
      { id: 'BRIMSTONE', label: 'BRIMSTONE', symbol: '+P', color: '#ff6b35', deltaP: 20, deltaTemp: 12 },
      { id: 'CRYO_FLUX', label: 'CRYO FLUX', symbol: '-P', color: '#4cc9f0', deltaP: -18, deltaTemp: -10 },
      { id: 'IRON_SLAG', label: 'DENSE ORE', symbol: '▲P', color: '#f4a261', deltaP: 13, deltaTemp: 6 },
      { id: 'ALKALI', label: 'ALKALI SALT', symbol: '±P', color: '#b8f28b', deltaP: -11, deltaTemp: 4 },
    ],

    // Manifold leak coordinates in logical space
    LEAK_SLOTS: [
      { x: 472, y: 274 },
      { x: 562, y: 274 },
      { x: 702, y: 274 },
    ],

    // Interactive brass control regions in logical space
    CONTROLS: {
      bellows: { x: 105, y: 586, w: 190, h: 86 },
      vent: { x: 325, y: 586, w: 190, h: 86 },
      seal: { x: 545, y: 586, w: 155, h: 86 },
      mute: { x: 1214, y: 20, w: 46, h: 36 },
      pause: { x: 1158, y: 20, w: 46, h: 36 },
    },

    STORAGE_KEY: 'crucible_manometer_best_v1',
  });

  /* ============================================================================
   * 2. MATH & UTILITY HELPERS
   * ========================================================================== */
  const MathUtils = {
    clamp(val, min, max) {
      return val < min ? min : val > max ? max : val;
    },
    lerp(a, b, t) {
      return a + (b - a) * t;
    },
    randRange(min, max) {
      return min + Math.random() * (max - min);
    },
    pointInRect(px, py, rect) {
      return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
    },
    dist(x1, y1, x2, y2) {
      return Math.hypot(x2 - x1, y2 - y1);
    },
  };

  /* ============================================================================
   * 3. PROCEDURAL WEB AUDIO ENGINE
   * ========================================================================== */
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.steamGain = null;
      this.rumbleGain = null;
      this.initialized = false;
      this._alarmCooldown = 0;
    }

    unlock() {
      if (this.initialized) {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      try {
        this.ctx = new AudioCtx();
        this._setupContinuousNodes();
        this.initialized = true;
      } catch (_) {
        this.ctx = null;
      }
    }

    _setupContinuousNodes() {
      if (!this.ctx) return;

      // White noise buffer for steam hiss
      const bufferSize = this.ctx.sampleRate * 1.5;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      const noiseSource = this.ctx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;

      const bandpass = this.ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.value = 2600;
      bandpass.Q.value = 1.2;

      this.steamGain = this.ctx.createGain();
      this.steamGain.gain.value = 0;

      noiseSource.connect(bandpass);
      bandpass.connect(this.steamGain);
      this.steamGain.connect(this.ctx.destination);
      noiseSource.start();

      // Low furnace rumble
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 54;

      const lowpass = this.ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 140;

      this.rumbleGain = this.ctx.createGain();
      this.rumbleGain.gain.value = 0;

      osc.connect(lowpass);
      lowpass.connect(this.rumbleGain);
      this.rumbleGain.connect(this.ctx.destination);
      osc.start();
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.muted) {
        this.setContinuous(0, 0);
      }
      return this.muted;
    }

    setContinuous(steamLevel, rumbleLevel) {
      if (!this.ctx || !this.steamGain || !this.rumbleGain) return;
      const now = this.ctx.currentTime;
      const s = this.muted ? 0 : MathUtils.clamp(steamLevel, 0, 1) * 0.14;
      const r = this.muted ? 0 : MathUtils.clamp(rumbleLevel, 0, 1) * 0.12;
      this.steamGain.gain.setTargetAtTime(s, now, 0.05);
      this.rumbleGain.gain.setTargetAtTime(r, now, 0.08);
    }

    playTone(freq, duration, type = 'sine', volume = 0.12, slideTo = null) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
      }
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    playClang() {
      this.playTone(420, 0.11, 'triangle', 0.16, 180);
      this.playTone(910, 0.08, 'sine', 0.08, 620);
    }

    playReagentDrop(isPositive) {
      if (isPositive) {
        this.playTone(210, 0.22, 'sawtooth', 0.09, 360);
      } else {
        this.playTone(480, 0.22, 'sine', 0.1, 210);
      }
    }

    playLeakBurst() {
      this.playTone(150, 0.18, 'sawtooth', 0.15, 70);
    }

    playBatchComplete() {
      this.playTone(523.25, 0.18, 'triangle', 0.14);
      setTimeout(() => this.playTone(659.25, 0.18, 'triangle', 0.14), 90);
      setTimeout(() => this.playTone(783.99, 0.34, 'triangle', 0.16), 180);
    }

    playGameOver() {
      this.playTone(190, 0.45, 'sawtooth', 0.18, 52);
      setTimeout(() => this.playTone(110, 0.55, 'square', 0.12, 38), 140);
    }

    tickAlarm(dt, inDanger) {
      this._alarmCooldown = Math.max(0, this._alarmCooldown - dt);
      if (inDanger && this._alarmCooldown <= 0) {
        this.playTone(860, 0.07, 'square', 0.06, 780);
        this._alarmCooldown = 0.45;
      }
    }
  }

  /* ============================================================================
   * 4. PARTICLE & FLOATING TEXT SYSTEM
   * ========================================================================== */
  class ParticleSystem {
    constructor() {
      this.particles = [];
      this.texts = [];
    }

    clear() {
      this.particles.length = 0;
      this.texts.length = 0;
    }

    spawnSteam(x, y, vx = 0, vy = -120, size = 10) {
      this.particles.push({
        kind: 'steam',
        x,
        y,
        vx: vx + MathUtils.randRange(-28, 28),
        vy: vy + MathUtils.randRange(-35, 15),
        size: size * MathUtils.randRange(0.75, 1.3),
        growth: MathUtils.randRange(18, 34),
        life: 0,
        maxLife: MathUtils.randRange(0.55, 1.05),
        color: '#dde6ef',
      });
    }

    spawnSpark(x, y, color = '#ffd166', count = 1) {
      for (let i = 0; i < count; i++) {
        const angle = MathUtils.randRange(0, Math.PI * 2);
        const speed = MathUtils.randRange(70, 230);
        this.particles.push({
          kind: 'spark',
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 40,
          size: MathUtils.randRange(2, 4.2),
          growth: 0,
          life: 0,
          maxLife: MathUtils.randRange(0.25, 0.55),
          color,
        });
      }
    }

    spawnBubble(x, y, color = '#ffbe55') {
      this.particles.push({
        kind: 'bubble',
        x,
        y,
        vx: MathUtils.randRange(-12, 12),
        vy: MathUtils.randRange(-48, -22),
        size: MathUtils.randRange(3, 6.5),
        growth: -1.5,
        life: 0,
        maxLife: MathUtils.randRange(0.5, 0.95),
        color,
      });
    }

    spawnText(x, y, text, color = '#ffe599') {
      this.texts.push({
        x,
        y,
        vy: -36,
        text,
        color,
        life: 0,
        maxLife: 1.15,
      });
    }

    update(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          this.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'spark') {
          p.vy += 380 * dt;
          p.vx *= 0.98;
        } else if (p.kind === 'steam') {
          p.vx *= 0.96;
          p.size += p.growth * dt;
        } else if (p.kind === 'bubble') {
          p.size = Math.max(0.8, p.size + p.growth * dt);
        }
      }

      for (let i = this.texts.length - 1; i >= 0; i--) {
        const t = this.texts[i];
        t.life += dt;
        if (t.life >= t.maxLife) {
          this.texts.splice(i, 1);
          continue;
        }
        t.y += t.vy * dt;
      }
    }
  }

  /* ============================================================================
   * 5. UNIFIED INPUT CONTROLLER (KEYBOARD + RESPONSIVE POINTER)
   * ========================================================================== */
  class InputController {
    constructor(canvas, sound) {
      this.canvas = canvas;
      this.sound = sound;
      this.keys = new Set();
      this.pointer = { x: 0, y: 0, down: false, clicked: false };
      this.justPressedKeys = new Set();

      // Logical stage transform (updated by resize)
      this.transform = { scale: 1, offsetX: 0, offsetY: 0 };

      this._bindEvents();
    }

    setTransform(scale, offsetX, offsetY) {
      this.transform.scale = scale;
      this.transform.offsetX = offsetX;
      this.transform.offsetY = offsetY;
    }

    _toLogical(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const x = (clientX - rect.left - this.transform.offsetX) / this.transform.scale;
      const y = (clientY - rect.top - this.transform.offsetY) / this.transform.scale;
      return { x, y };
    }

    _bindEvents() {
      window.addEventListener('keydown', (e) => {
        this.sound.unlock();
        const code = e.code;
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
          e.preventDefault();
        }
        if (!this.keys.has(code)) {
          this.justPressedKeys.add(code);
        }
        this.keys.add(code);
      });

      window.addEventListener('keyup', (e) => {
        this.keys.delete(e.code);
      });

      window.addEventListener('blur', () => {
        this.keys.clear();
        this.pointer.down = false;
      });

      this.canvas.addEventListener('pointerdown', (e) => {
        this.sound.unlock();
        const pos = this._toLogical(e.clientX, e.clientY);
        this.pointer.x = pos.x;
        this.pointer.y = pos.y;
        this.pointer.down = true;
        this.pointer.clicked = true;
      });

      window.addEventListener('pointermove', (e) => {
        const pos = this._toLogical(e.clientX, e.clientY);
        this.pointer.x = pos.x;
        this.pointer.y = pos.y;
      });

      window.addEventListener('pointerup', () => {
        this.pointer.down = false;
      });
    }

    consumeKeyPress(code) {
      if (this.justPressedKeys.has(code)) {
        this.justPressedKeys.delete(code);
        return true;
      }
      return false;
    }

    consumeClick() {
      if (this.pointer.clicked) {
        this.pointer.clicked = false;
        return true;
      }
      return false;
    }

    endFrame() {
      this.justPressedKeys.clear();
      this.pointer.clicked = false;
    }

    isHoldingBellows() {
      const key =
        this.keys.has('KeyW') ||
        this.keys.has('ArrowUp');
      const ptr =
        this.pointer.down &&
        MathUtils.pointInRect(this.pointer.x, this.pointer.y, CONFIG.CONTROLS.bellows);
      return key || ptr;
    }

    isHoldingVent() {
      const key =
        this.keys.has('KeyS') ||
        this.keys.has('ArrowDown') ||
        this.keys.has('Space');
      const ptr =
        this.pointer.down &&
        MathUtils.pointInRect(this.pointer.x, this.pointer.y, CONFIG.CONTROLS.vent);
      return key || ptr;
    }
  }

  /* ============================================================================
   * 6. U-TUBE MANOMETER FLUID PHYSICS MODEL
   * ========================================================================== */
  class ManometerModel {
    constructor() {
      this.reset();
    }

    reset() {
      this.mercuryKpa = 45;
      this.velocity = 0;
      this.dialKpa = 45;
      this.sloshWave = 0;
    }

    update(dt, truePressure) {
      // Damped harmonic oscillator tracking crucible pressure
      const diff = truePressure - this.mercuryKpa;
      const accel =
        CONFIG.MERCURY_STIFFNESS * diff -
        CONFIG.MERCURY_DAMPING * this.velocity;

      this.velocity += accel * dt;
      this.mercuryKpa = MathUtils.clamp(
        this.mercuryKpa + this.velocity * dt,
        CONFIG.PRESSURE_MIN,
        CONFIG.PRESSURE_MAX
      );

      // Analog Bourdon gauge needle reacts fast with tiny jitter
      this.dialKpa = MathUtils.lerp(this.dialKpa, truePressure, Math.min(1, dt * 14));
      this.sloshWave = MathUtils.lerp(this.sloshWave, this.velocity * 0.25, Math.min(1, dt * 10));
    }
  }

  /* ============================================================================
   * 7. CRUCIBLE SIMULATION ENGINE
   * ========================================================================== */
  class CrucibleSim {
    constructor(particles, sound) {
      this.particles = particles;
      this.sound = sound;
      this.manometer = new ManometerModel();

      this.bestScore = this._loadBestScore();
      this.state = 'TITLE'; // 'TITLE' | 'PLAYING' | 'PAUSED' | 'GAME_OVER'
      this.time = 0;

      this.resetRun();
    }

    _loadBestScore() {
      try {
        return Number(localStorage.getItem(CONFIG.STORAGE_KEY)) || 0;
      } catch (_) {
        return 0;
      }
    }

    _saveBestScore() {
      try {
        localStorage.setItem(CONFIG.STORAGE_KEY, String(Math.floor(this.bestScore)));
      } catch (_) {
        // Ignore storage restrictions
      }
    }

    resetRun() {
      this.batchIndex = 0;
      this.batchesCompleted = 0;
      this.score = 0;
      this.integrity = 100;
      this.smeltProgress = 0;

      this.pressure = 46;
      this.temperature = 680;
      this.bellowsPower = 0;
      this.ventOpen = 0;
      this.shake = 0;
      this.peakPressure = 46;

      this.targetCenter = 50;
      this.targetPhase = 0;
      this.inZone = false;
      this.inCore = false;

      this.impulsePressure = 0;
      this.impulseTimer = 0;

      this.reagentTimer = 3.2;
      this.fallingReagent = null;
      this.nextReagent = this._pickReagent();

      this.leaks = CONFIG.LEAK_SLOTS.map((slot, idx) => ({
        id: idx,
        x: slot.x,
        y: slot.y,
        active: false,
        age: 0,
      }));
      this.leakSpawnCooldown = 8;

      this.batchBannerTimer = 0;
      this.batchBannerText = '';
      this.statusLabel = 'STABLE';
      this.statusColor = '#7ae582';

      this.manometer.reset();
      this.particles.clear();
    }

    get currentBatch() {
      const idx = Math.min(this.batchIndex, CONFIG.BATCHES.length - 1);
      const base = CONFIG.BATCHES[idx];
      const extraScale = Math.max(0, this.batchIndex - (CONFIG.BATCHES.length - 1));
      return {
        ...base,
        name:
          extraScale > 0
            ? `${base.name} +${extraScale}`
            : base.name,
        bandWidth: Math.max(12, base.bandWidth - extraScale * 1.1),
        driftSpeed: base.driftSpeed + extraScale * 0.14,
        surgeStrength: base.surgeStrength + extraScale * 3,
      };
    }

    _pickReagent() {
      const list = CONFIG.REAGENTS;
      return list[Math.floor(Math.random() * list.length)];
    }

    startGame() {
      this.resetRun();
      this.state = 'PLAYING';
      this.sound.playClang();
      this.particles.spawnText(300, 310, 'FURNACE IGNITED', '#ffd166');
    }

    togglePause() {
      if (this.state === 'PLAYING') {
        this.state = 'PAUSED';
        this.sound.setContinuous(0, 0);
      } else if (this.state === 'PAUSED') {
        this.state = 'PLAYING';
      }
    }

    sealLeakAt(lx, ly, viaKey = false) {
      if (this.state !== 'PLAYING') return false;
      let sealed = false;

      for (const leak of this.leaks) {
        if (!leak.active) continue;
        if (viaKey || MathUtils.dist(lx, ly, leak.x, leak.y) <= 34) {
          leak.active = false;
          leak.age = 0;
          this.score += 55;
          this.sound.playClang();
          this.particles.spawnSpark(leak.x, leak.y, '#ffd166', 14);
          this.particles.spawnText(leak.x, leak.y - 24, 'SEALED +55', '#80ed99');
          sealed = true;
          if (viaKey) break; // F seals one leak per press
        }
      }
      return sealed;
    }

    update(dt, input) {
      this.time += dt;

      if (this.state === 'TITLE') {
        // Gentle idle oscillation on title screen
        this.pressure = 48 + Math.sin(this.time * 1.1) * 10;
        this.manometer.update(dt, this.pressure);
        this.bellowsPower = 0.25 + 0.15 * Math.sin(this.time * 2);
        if (Math.random() < dt * 4) {
          this.particles.spawnBubble(MathUtils.randRange(225, 375), 390, '#ffba52');
        }
        this.particles.update(dt);
        this.sound.setContinuous(0, 0);
        return;
      }

      if (this.state !== 'PLAYING') {
        this.particles.update(dt);
        this.sound.setContinuous(0, 0);
        return;
      }

      const batch = this.currentBatch;

      // 1. Controls: Bellows & Vent
      const holdingBellows = input.isHoldingBellows();
      const holdingVent = input.isHoldingVent();

      this.bellowsPower = MathUtils.lerp(
        this.bellowsPower,
        holdingBellows ? 1 : 0,
        Math.min(1, dt * 10)
      );
      this.ventOpen = MathUtils.lerp(
        this.ventOpen,
        holdingVent ? 1 : 0,
        Math.min(1, dt * 13)
      );

      // 2. Target Band Drift
      this.targetPhase += dt * batch.driftSpeed;
      const mid = (batch.targetMin + batch.targetMax) * 0.5;
      const amp = (batch.targetMax - batch.targetMin) * 0.5;
      this.targetCenter =
        mid +
        Math.sin(this.targetPhase) * amp * 0.72 +
        Math.sin(this.targetPhase * 2.17) * amp * 0.28;

      // 3. Reagents falling from hopper into crucible
      this.reagentTimer -= dt;
      if (!this.fallingReagent && this.reagentTimer <= 0) {
        this.fallingReagent = {
          spec: this.nextReagent,
          x: 300,
          y: 162,
          vy: 140,
        };
        this.nextReagent = this._pickReagent();
        this.reagentTimer = batch.reagentInterval;
      }

      if (this.fallingReagent) {
        this.fallingReagent.vy += 420 * dt;
        this.fallingReagent.y += this.fallingReagent.vy * dt;
        if (this.fallingReagent.y >= 352) {
          const spec = this.fallingReagent.spec;
          const scale = batch.surgeStrength / 20;
          this.impulsePressure += spec.deltaP * scale;
          this.impulseTimer = 2.0;
          this.temperature = MathUtils.clamp(this.temperature + spec.deltaTemp, 320, 1250);
          this.sound.playReagentDrop(spec.deltaP >= 0);
          this.particles.spawnSpark(300, 355, spec.color, 12);
          this.particles.spawnText(300, 325, `${spec.label} (${spec.symbol})`, spec.color);
          this.fallingReagent = null;
        }
      }

      // 4. Pipe Leaks
      let activeLeaks = 0;
      for (const leak of this.leaks) {
        if (leak.active) {
          activeLeaks++;
          leak.age += dt;
          if (Math.random() < dt * 18) {
            this.particles.spawnSteam(leak.x, leak.y - 4, MathUtils.randRange(-25, 25), -85, 6);
          }
        }
      }

      this.leakSpawnCooldown -= dt;
      const leakChanceRate = this.pressure > 82 ? 0.55 : 0.14;
      if (
        this.leakSpawnCooldown <= 0 &&
        activeLeaks < 2 + Math.min(1, Math.floor(this.batchIndex / 2)) &&
        Math.random() < dt * leakChanceRate
      ) {
        const closed = this.leaks.filter((l) => !l.active);
        if (closed.length > 0) {
          const chosen = closed[Math.floor(Math.random() * closed.length)];
          chosen.active = true;
          chosen.age = 0;
          this.leakSpawnCooldown = Math.max(4.5, 9 - this.batchIndex * 0.7);
          this.sound.playLeakBurst();
          this.particles.spawnSpark(chosen.x, chosen.y, '#ff595e', 10);
          this.particles.spawnText(chosen.x, chosen.y - 26, 'PIPE LEAK!', '#ff758f');
        }
      }

      // 5. Pressure & Temperature Simulation
      // Ambient furnace boil rises gently; bellows accelerates heat & pressure; vent bleeds rapidly
      const tempTarget = 620 + this.bellowsPower * 420 - this.ventOpen * 160;
      this.temperature = MathUtils.lerp(this.temperature, tempTarget, Math.min(1, dt * 1.4));

      const heatDrive = ((this.temperature - 540) / 480) * 14.5;
      const bellowsBoost = this.bellowsPower * 36;
      const ventBleed = this.ventOpen * (26 + this.pressure * 0.34);
      const leakBleed = activeLeaks * (8.5 + this.pressure * 0.08);

      let impulseStep = 0;
      if (this.impulseTimer > 0) {
        const decay = Math.min(dt, this.impulseTimer) / 2.0;
        impulseStep = this.impulsePressure * decay * 1.35;
        this.impulseTimer -= dt;
        if (this.impulseTimer <= 0) {
          this.impulsePressure = 0;
        }
      }

      const dPressure = (heatDrive + bellowsBoost - ventBleed - leakBleed) * dt + impulseStep;
      this.pressure = MathUtils.clamp(
        this.pressure + dPressure,
        CONFIG.PRESSURE_MIN,
        CONFIG.PRESSURE_MAX
      );
      this.peakPressure = Math.max(this.peakPressure, this.pressure);

      // Update Manometer Mercury column
      this.manometer.update(dt, this.pressure);

      // 6. Target Band & Integrity Evaluation
      const kpa = this.manometer.mercuryKpa;
      const halfBand = batch.bandWidth * 0.5;
      const deltaFromTarget = Math.abs(kpa - this.targetCenter);

      this.inZone = deltaFromTarget <= halfBand;
      this.inCore = deltaFromTarget <= halfBand * 0.35;

      const overpressure = kpa >= CONFIG.REDLINE_KPA;
      const underpressure = kpa <= CONFIG.STALL_KPA;

      if (this.inZone) {
        const rateMult = this.inCore ? 1.85 : 1.0;
        this.smeltProgress += batch.smeltRate * rateMult * dt;
        this.score += (this.inCore ? 42 : 22) * dt;
        this.statusLabel = this.inCore ? 'GOLDEN CORE ×2' : 'IN TARGET BAND';
        this.statusColor = this.inCore ? '#ffd166' : '#7ae582';
      } else if (overpressure) {
        const severity = (kpa - CONFIG.REDLINE_KPA) / (CONFIG.PRESSURE_MAX - CONFIG.REDLINE_KPA);
        this.integrity -= (11 + severity * 20) * dt;
        this.shake = Math.max(this.shake, 3 + severity * 6);
        this.statusLabel = 'REDLINE DANGER!';
        this.statusColor = '#ff4d6d';
      } else if (underpressure) {
        this.integrity -= 6.5 * dt;
        this.smeltProgress = Math.max(0, this.smeltProgress - 2.2 * dt);
        this.statusLabel = 'PRESSURE STALL!';
        this.statusColor = '#4cc9f0';
      } else if (activeLeaks > 0) {
        this.integrity -= activeLeaks * 1.8 * dt;
        this.statusLabel = 'MANIFOLD LEAK';
        this.statusColor = '#ff9f1c';
      } else {
        this.statusLabel = kpa > this.targetCenter ? 'VENT EXCESS' : 'STOKE BELLOWS';
        this.statusColor = '#f4a261';
      }

      // Leak damage even while in zone
      if (activeLeaks > 0 && this.inZone) {
        this.integrity -= activeLeaks * 1.4 * dt;
      }

      // 7. Ambient Visual FX (steam from vent, flames, molten bubbles)
      if (this.ventOpen > 0.12 && Math.random() < dt * 42 * this.ventOpen) {
        this.particles.spawnSteam(
          388,
          172,
          MathUtils.randRange(18, 65),
          -140 - this.ventOpen * 90,
          11
        );
      }

      if (this.bellowsPower > 0.15 && Math.random() < dt * 26 * this.bellowsPower) {
        this.particles.spawnSpark(
          MathUtils.randRange(235, 365),
          495,
          '#ffb703',
          1
        );
      }

      if (Math.random() < dt * (5 + (this.temperature - 400) / 140)) {
        this.particles.spawnBubble(
          MathUtils.randRange(218, 382),
          392,
          batch.moltenCore
        );
      }

      this.shake = Math.max(0, this.shake - 18 * dt);
      this.batchBannerTimer = Math.max(0, this.batchBannerTimer - dt);

      // Audio loops & danger alarm
      this.sound.setContinuous(
        Math.max(this.ventOpen * 0.95, activeLeaks * 0.45),
        0.2 + this.bellowsPower * 0.8
      );
      this.sound.tickAlarm(dt, overpressure || this.integrity < 25);

      // 8. Batch Completion
      if (this.smeltProgress >= 100) {
        this.smeltProgress = 0;
        this.batchesCompleted += 1;
        this.batchIndex += 1;
        const bonus = 350 + this.batchesCompleted * 150;
        this.score += bonus;
        this.integrity = Math.min(100, this.integrity + 18);
        this.batchBannerText = `BATCH ${String(this.batchesCompleted).padStart(2, '0')} POURED  +${bonus}`;
        this.batchBannerTimer = 2.4;
        this.sound.playBatchComplete();
        this.particles.spawnSpark(300, 360, '#ffd166', 24);
        this.particles.spawnText(300, 295, `INGOT CAST! +${bonus}`, '#ffd166');
      }

      // 9. Best Score & Game Over
      if (this.score > this.bestScore) {
        this.bestScore = Math.floor(this.score);
      }

      if (this.integrity <= 0) {
        this.integrity = 0;
        this.state = 'GAME_OVER';
        this.shake = 14;
        this._saveBestScore();
        this.sound.setContinuous(0, 0);
        this.sound.playGameOver();
        this.particles.spawnSpark(300, 360, '#ff4d6d', 40);
      }

      this.particles.update(dt);
    }
  }

  /* ============================================================================
   * 8. CANVAS 2D RENDERER
   * ========================================================================== */
  class Renderer {
    constructor(ctx, sim, input, sound) {
      this.ctx = ctx;
      this.sim = sim;
      this.input = input;
      this.sound = sound;
    }

    render() {
      const ctx = this.ctx;
      const W = CONFIG.LOGICAL_WIDTH;
      const H = CONFIG.LOGICAL_HEIGHT;

      ctx.save();

      // Apply subtle camera shake on overpressure / rupture
      if (this.sim.shake > 0.1) {
        const sx = (Math.random() - 0.5) * this.sim.shake * 1.8;
        const sy = (Math.random() - 0.5) * this.sim.shake * 1.8;
        ctx.translate(sx, sy);
      }

      this._drawWorkshopBackdrop(ctx, W, H);
      this._drawConnectingManifold(ctx);
      this._drawFurnaceAndCrucible(ctx);
      this._drawBourdonGauge(ctx, 605, 200, 62);
      this._drawUTubeManometer(ctx);
      this._drawInteractiveControls(ctx);
      this._drawParticles(ctx);
      this._drawTopHUD(ctx, W);
      this._drawBottomLegend(ctx, W, H);

      if (this.sim.batchBannerTimer > 0 && this.sim.state === 'PLAYING') {
        this._drawBatchBanner(ctx, W);
      }

      if (this.sim.state === 'TITLE') {
        this._drawTitleOverlay(ctx, W, H);
      } else if (this.sim.state === 'PAUSED') {
        this._drawPauseOverlay(ctx, W, H);
      } else if (this.sim.state === 'GAME_OVER') {
        this._drawGameOverOverlay(ctx, W, H);
      }

      ctx.restore();
    }

    _roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(x, y, w, h, r);
      } else {
        const radius = Math.min(r, w * 0.5, h * 0.5);
        ctx.moveTo(x + radius, y);
        ctx.arcTo(x + w, y, x + w, y + h, radius);
        ctx.arcTo(x + w, y + h, x, y + h, radius);
        ctx.arcTo(x, y + h, x, y, radius);
        ctx.arcTo(x, y, x + w, y, radius);
        ctx.closePath();
      }
    }

    _drawWorkshopBackdrop(ctx, W, H) {
      // Slate workshop plate
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#12161e');
      bg.addColorStop(0.6, '#151a24');
      bg.addColorStop(1, '#0d1016');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Warm crucible ambient glow
      const heatGlow = ctx.createRadialGradient(300, 400, 30, 300, 400, 360);
      const glowAlpha = 0.14 + this.sim.bellowsPower * 0.12;
      heatGlow.addColorStop(0, `rgba(255, 132, 43, ${glowAlpha})`);
      heatGlow.addColorStop(1, 'rgba(255, 132, 43, 0)');
      ctx.fillStyle = heatGlow;
      ctx.fillRect(0, 0, W, H);

      // Subtle blueprint / workshop grid
      ctx.strokeStyle = 'rgba(180, 155, 110, 0.045)';
      ctx.lineWidth = 1;
      for (let x = 40; x < W; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 76);
        ctx.lineTo(x, H - 30);
        ctx.stroke();
      }
      for (let y = 80; y < H - 20; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }

      // Outer brass stage frame
      ctx.strokeStyle = '#3c3428';
      ctx.lineWidth = 2;
      ctx.strokeRect(10, 10, W - 20, H - 20);
    }

    _drawConnectingManifold(ctx) {
      // Main brass/copper conduit from Crucible (x=395) -> Gauge (x=605) -> Manometer Left Limb (x=855)
      const pipeY = 274;
      const grad = ctx.createLinearGradient(0, pipeY - 14, 0, pipeY + 14);
      grad.addColorStop(0, '#5d4227');
      grad.addColorStop(0.35, '#d39f5a');
      grad.addColorStop(0.65, '#8f6234');
      grad.addColorStop(1, '#3c2916');

      ctx.fillStyle = grad;
      ctx.fillRect(390, pipeY - 12, 465, 24);
      ctx.strokeStyle = '#24180c';
      ctx.lineWidth = 2;
      ctx.strokeRect(390, pipeY - 12, 465, 24);

      // Vertical riser to Bourdon gauge
      ctx.fillStyle = '#a87842';
      ctx.fillRect(597, 238, 16, 36);
      ctx.strokeRect(597, 238, 16, 36);

      // Exhaust Relief Stack (rises from crucible shoulder x=388)
      ctx.fillStyle = '#5f6875';
      ctx.fillRect(374, 178, 28, 96);
      ctx.strokeStyle = '#1e242c';
      ctx.strokeRect(374, 178, 28, 96);
      // Flared chimney lip
      ctx.fillStyle = '#8b95a3';
      ctx.fillRect(368, 170, 40, 10);
      ctx.strokeRect(368, 170, 40, 10);

      // Vent butterfly flap indicator
      ctx.save();
      ctx.translate(388, 172);
      ctx.rotate(-this.sim.ventOpen * 0.95);
      ctx.fillStyle = this.sim.ventOpen > 0.2 ? '#ffd166' : '#c79248';
      ctx.fillRect(-16, -4, 32, 6);
      ctx.restore();

      // Riveted flange collars along manifold
      for (const fx of [430, 518, 650, 765]) {
        ctx.fillStyle = '#c5934c';
        ctx.fillRect(fx - 6, pipeY - 17, 12, 34);
        ctx.strokeStyle = '#24180c';
        ctx.strokeRect(fx - 6, pipeY - 17, 12, 34);
      }

      // Leak slots (normal rivets or glowing active leaks!)
      for (const leak of this.sim.leaks) {
        if (leak.active) {
          const pulse = 0.65 + 0.35 * Math.sin(this.sim.time * 16);
          const glow = ctx.createRadialGradient(leak.x, leak.y, 2, leak.x, leak.y, 28);
          glow.addColorStop(0, `rgba(255, 77, 109, ${0.85 * pulse})`);
          glow.addColorStop(1, 'rgba(255, 77, 109, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(leak.x, leak.y, 28, 0, Math.PI * 2);
          ctx.fill();

          // Crack zigzag
          ctx.strokeStyle = '#fff0f3';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(leak.x - 8, leak.y - 7);
          ctx.lineTo(leak.x + 2, leak.y);
          ctx.lineTo(leak.x - 4, leak.y + 7);
          ctx.lineTo(leak.x + 7, leak.y + 10);
          ctx.stroke();

          // Clickable target ring
          ctx.strokeStyle = `rgba(255, 209, 102, ${pulse})`;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(leak.x, leak.y, 20, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.fillStyle = '#382a1a';
          ctx.beginPath();
          ctx.arc(leak.x, leak.y, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    _drawFurnaceAndCrucible(ctx) {
      const batch = this.sim.currentBatch;
      const cx = 300;

      // Reagent Hopper Chute above crucible
      ctx.fillStyle = '#252c38';
      ctx.strokeStyle = '#8b6a3e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 56, 98);
      ctx.lineTo(cx + 56, 98);
      ctx.lineTo(cx + 26, 162);
      ctx.lineTo(cx - 26, 162);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Next reagent indicator inside hopper
      const next = this.sim.nextReagent;
      ctx.fillStyle = '#12161d';
      this._roundRect(ctx, cx - 50, 104, 100, 26, 4);
      ctx.fill();
      ctx.fillStyle = next.color;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`NEXT: ${next.label}`, cx, 121);

      // Countdown bar for next reagent
      const pct = MathUtils.clamp(1 - this.sim.reagentTimer / batch.reagentInterval, 0, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(cx - 34, 136, 68, 5);
      ctx.fillStyle = next.color;
      ctx.fillRect(cx - 34, 136, 68 * pct, 5);

      // Falling reagent capsule
      if (this.sim.fallingReagent) {
        const fr = this.sim.fallingReagent;
        ctx.fillStyle = fr.spec.color;
        ctx.beginPath();
        ctx.arc(fr.x, fr.y, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#0e1116';
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.fillText(fr.spec.symbol, fr.x, fr.y + 3.5);
      }

      // Furnace Hearth & Animated Flame beneath Crucible
      ctx.fillStyle = '#1d222b';
      this._roundRect(ctx, 180, 466, 240, 86, 10);
      ctx.fill();
      ctx.strokeStyle = '#4b5563';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Flame intensity
      const flamePower = MathUtils.clamp(0.35 + this.sim.bellowsPower * 0.75 - this.sim.ventOpen * 0.2, 0.15, 1.15);
      for (let i = -2; i <= 2; i++) {
        const fx = cx + i * 32;
        const flicker = Math.sin(this.sim.time * 18 + i * 2.1) * 6;
        const fh = (34 + flicker) * flamePower;

        const flameGrad = ctx.createLinearGradient(fx, 515, fx, 515 - fh);
        flameGrad.addColorStop(0, this.sim.bellowsPower > 0.35 ? '#3a86ff' : '#ff5400');
        flameGrad.addColorStop(0.55, '#ff9e00');
        flameGrad.addColorStop(1, '#fff3b0');

        ctx.fillStyle = flameGrad;
        ctx.beginPath();
        ctx.moveTo(fx - 15, 518);
        ctx.quadraticCurveTo(fx, 518 - fh * 1.35, fx + 15, 518);
        ctx.closePath();
        ctx.fill();
      }

      // Crucible Outer Cast-Iron Shell
      const vesselGrad = ctx.createLinearGradient(178, 250, 422, 250);
      vesselGrad.addColorStop(0, '#2a303b');
      vesselGrad.addColorStop(0.28, '#4a5363');
      vesselGrad.addColorStop(0.7, '#2d3340');
      vesselGrad.addColorStop(1, '#1a1e26');

      ctx.fillStyle = vesselGrad;
      ctx.beginPath();
      ctx.moveTo(186, 256);
      ctx.lineTo(414, 256);
      ctx.lineTo(396, 446);
      ctx.quadraticCurveTo(300, 476, 204, 446);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#8b6a3e';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Brass Crucible Collar & Dome Lid
      ctx.fillStyle = '#b58441';
      this._roundRect(ctx, 174, 240, 252, 22, 6);
      ctx.fill();
      ctx.strokeStyle = '#2d1e0d';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Viewport Window into Molten Crucible Bath
      ctx.save();
      this._roundRect(ctx, 206, 304, 188, 126, 16);
      ctx.clip();

      // Dark interior above molten line
      ctx.fillStyle = '#120d0c';
      ctx.fillRect(206, 304, 188, 126);

      // Molten alloy surface wave
      const surfaceY = 352;
      const moltenGrad = ctx.createLinearGradient(0, surfaceY - 10, 0, 430);
      moltenGrad.addColorStop(0, batch.moltenCore);
      moltenGrad.addColorStop(0.35, batch.moltenColor);
      moltenGrad.addColorStop(1, '#7a1c08');

      ctx.fillStyle = moltenGrad;
      ctx.beginPath();
      ctx.moveTo(204, 432);
      ctx.lineTo(204, surfaceY);
      const agitate = 2.5 + this.sim.bellowsPower * 4 + (this.sim.pressure > 85 ? 4 : 0);
      for (let x = 206; x <= 396; x += 10) {
        const wy = surfaceY + Math.sin(x * 0.06 + this.sim.time * 5.2) * agitate;
        ctx.lineTo(x, wy);
      }
      ctx.lineTo(396, 432);
      ctx.closePath();
      ctx.fill();

      // Glass window highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.fillRect(216, 310, 22, 112);

      ctx.restore();

      // Window brass bezel
      ctx.strokeStyle = '#c9974c';
      ctx.lineWidth = 3;
      this._roundRect(ctx, 206, 304, 188, 126, 16);
      ctx.stroke();

      // Crucible badge text
      ctx.fillStyle = '#e7cfa0';
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`CRUCIBLE CORE · ${Math.round(this.sim.temperature)}°C`, cx, 286);
    }

    _drawBourdonGauge(ctx, cx, cy, r) {
      // Brass bezel
      ctx.fillStyle = '#b98945';
      ctx.beginPath();
      ctx.arc(cx, cy, r + 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2b1e0e';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Dial face
      ctx.fillStyle = '#151922';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      const startAngle = Math.PI * 0.75;
      const sweep = Math.PI * 1.5;

      // Redline arc (95..120 kPa)
      const redStart = startAngle + (CONFIG.REDLINE_KPA / CONFIG.PRESSURE_MAX) * sweep;
      ctx.strokeStyle = '#e63946';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 9, redStart, startAngle + sweep);
      ctx.stroke();

      // Stall arc (0..15 kPa)
      const stallEnd = startAngle + (CONFIG.STALL_KPA / CONFIG.PRESSURE_MAX) * sweep;
      ctx.strokeStyle = '#4cc9f0';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 9, startAngle, stallEnd);
      ctx.stroke();

      // Tick marks
      ctx.strokeStyle = '#cfc3aa';
      for (let i = 0; i <= 12; i++) {
        const a = startAngle + (i / 12) * sweep;
        const inner = i % 3 === 0 ? r - 16 : r - 11;
        ctx.lineWidth = i % 3 === 0 ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
        ctx.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
        ctx.stroke();
      }

      ctx.fillStyle = '#cbb790';
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('MANIFOLD', cx, cy + 28);
      ctx.fillText('kPa', cx, cy + 40);

      // Needle
      const frac = MathUtils.clamp(this.sim.manometer.dialKpa / CONFIG.PRESSURE_MAX, 0, 1);
      const needleAngle = startAngle + frac * sweep;
      ctx.strokeStyle = '#ff6b4a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(needleAngle) * (r - 13), cy + Math.sin(needleAngle) * (r - 13));
      ctx.stroke();

      // Center cap
      ctx.fillStyle = '#e6c27a';
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    _drawUTubeManometer(ctx) {
      const boardX = 760;
      const boardY = 102;
      const boardW = 482;
      const boardH = 570;

      // Cast-iron & brass gauge backing plate
      const boardGrad = ctx.createLinearGradient(boardX, boardY, boardX, boardY + boardH);
      boardGrad.addColorStop(0, '#1f2530');
      boardGrad.addColorStop(1, '#141820');
      ctx.fillStyle = boardGrad;
      this._roundRect(ctx, boardX, boardY, boardW, boardH, 14);
      ctx.fill();
      ctx.strokeStyle = '#a3773c';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Corner rivets
      for (const [rx, ry] of [
        [boardX + 16, boardY + 16],
        [boardX + boardW - 16, boardY + 16],
        [boardX + 16, boardY + boardH - 16],
        [boardX + boardW - 16, boardY + boardH - 16],
      ]) {
        ctx.fillStyle = '#c5944c';
        ctx.beginPath();
        ctx.arc(rx, ry, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Header plate
      ctx.fillStyle = '#e6c27a';
      ctx.font = 'bold 14px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('U-TUBE MERCURY MANOMETER', boardX + boardW / 2, boardY + 28);

      // Geometry of the U-Tube (sized cleanly above the bottom readout panel)
      const leftX = 855;
      const rightX = 1025;
      const tubeTopY = 160;
      const tubeBottomY = 486;
      const tubeRadius = 17;
      const uBendCenterX = (leftX + rightX) * 0.5;
      const uBendRadius = (rightX - leftX) * 0.5;

      // Map 0..120 kPa -> vertical Y along limbs
      // Higher pressure pushes left limb DOWN and right limb UP!
      const kpa = this.sim.manometer.mercuryKpa;
      const slosh = this.sim.manometer.sloshWave;
      const kpaToY = (val) => {
        const t = MathUtils.clamp(val / CONFIG.PRESSURE_MAX, 0, 1);
        return MathUtils.lerp(tubeBottomY - 12, tubeTopY + 18, t);
      };

      const rightSurfaceY = kpaToY(kpa) + slosh;
      // Conservation of mercury volume: left shifts opposite from neutral midpoint
      const midY = (tubeTopY + 18 + tubeBottomY - 12) * 0.5;
      const leftSurfaceY = MathUtils.clamp(2 * midY - rightSurfaceY, tubeTopY + 18, tubeBottomY - 6);

      // Draw Target Pressure Band behind Right Limb
      const batch = this.sim.currentBatch;
      const bandTopY = kpaToY(this.sim.targetCenter + batch.bandWidth * 0.5);
      const bandBotY = kpaToY(this.sim.targetCenter - batch.bandWidth * 0.5);
      const coreTopY = kpaToY(this.sim.targetCenter + batch.bandWidth * 0.175);
      const coreBotY = kpaToY(this.sim.targetCenter - batch.bandWidth * 0.175);

      ctx.fillStyle = this.sim.inZone
        ? 'rgba(122, 229, 130, 0.25)'
        : 'rgba(122, 229, 130, 0.12)';
      this._roundRect(ctx, rightX - 42, bandTopY, 84, Math.max(8, bandBotY - bandTopY), 6);
      ctx.fill();
      ctx.strokeStyle = this.sim.inZone ? '#7ae582' : '#4a8c57';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Golden Core band inside Target Zone
      ctx.fillStyle = this.sim.inCore
        ? 'rgba(255, 209, 102, 0.48)'
        : 'rgba(255, 209, 102, 0.24)';
      ctx.fillRect(rightX - 38, coreTopY, 76, Math.max(4, coreBotY - coreTopY));

      // Redline & Stall markers on right scale
      const redY = kpaToY(CONFIG.REDLINE_KPA);
      const stallY = kpaToY(CONFIG.STALL_KPA);

      ctx.fillStyle = 'rgba(230, 57, 70, 0.16)';
      ctx.fillRect(rightX + 30, tubeTopY + 12, 60, redY - (tubeTopY + 12));
      ctx.fillStyle = 'rgba(76, 201, 240, 0.14)';
      ctx.fillRect(rightX + 30, stallY, 60, tubeBottomY - 18 - stallY);

      // Scale Ticks (0 to 120 kPa)
      ctx.font = '11px Consolas, monospace';
      ctx.textAlign = 'left';
      for (let v = 0; v <= 120; v += 10) {
        const ty = kpaToY(v);
        const major = v % 20 === 0;
        ctx.strokeStyle = v >= CONFIG.REDLINE_KPA ? '#ff5c6c' : v <= CONFIG.STALL_KPA ? '#4cc9f0' : '#9aa4b2';
        ctx.lineWidth = major ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(rightX + 26, ty);
        ctx.lineTo(rightX + (major ? 40 : 34), ty);
        ctx.stroke();

        if (major) {
          ctx.fillStyle = v >= CONFIG.REDLINE_KPA ? '#ff8592' : '#d5ccb8';
          ctx.fillText(`${v}`, rightX + 44, ty + 4);
        }
      }

      // Draw Glass U-Tube Cavity (dark interior)
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#0c1016';
      ctx.lineWidth = tubeRadius * 2;
      ctx.beginPath();
      ctx.moveTo(leftX, tubeTopY);
      ctx.lineTo(leftX, tubeBottomY);
      ctx.arc(uBendCenterX, tubeBottomY, uBendRadius, Math.PI, 0, true);
      ctx.lineTo(rightX, tubeTopY);
      ctx.stroke();

      // Liquid Mercury Fill inside U-Tube
      const hgGrad = ctx.createLinearGradient(leftX - tubeRadius, 0, rightX + tubeRadius, 0);
      hgGrad.addColorStop(0, '#788496');
      hgGrad.addColorStop(0.25, '#e2e9f2');
      hgGrad.addColorStop(0.5, '#95a3b8');
      hgGrad.addColorStop(0.75, '#f0f5fa');
      hgGrad.addColorStop(1, '#6f7c8e');

      ctx.strokeStyle = hgGrad;
      ctx.lineWidth = tubeRadius * 1.48;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(leftX, leftSurfaceY);
      ctx.lineTo(leftX, tubeBottomY);
      ctx.arc(uBendCenterX, tubeBottomY, uBendRadius, Math.PI, 0, true);
      ctx.lineTo(rightX, rightSurfaceY);
      ctx.stroke();

      // Bright Mercury Meniscus Caps
      for (const [mx, my] of [
        [leftX, leftSurfaceY],
        [rightX, rightSurfaceY],
      ]) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(mx, my, tubeRadius * 0.72, 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Outer Glass Tube Rim & Specular Highlights
      ctx.strokeStyle = 'rgba(200, 225, 255, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(leftX - tubeRadius, tubeTopY);
      ctx.lineTo(leftX - tubeRadius, tubeBottomY);
      ctx.arc(uBendCenterX, tubeBottomY, uBendRadius + tubeRadius, Math.PI, 0, true);
      ctx.lineTo(rightX + tubeRadius, tubeTopY);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(leftX + tubeRadius, tubeTopY);
      ctx.lineTo(leftX + tubeRadius, tubeBottomY);
      ctx.arc(uBendCenterX, tubeBottomY, uBendRadius - tubeRadius, Math.PI, 0, true);
      ctx.lineTo(rightX - tubeRadius, tubeTopY);
      ctx.stroke();

      // Right-limb pointer arrow at current meniscus height
      ctx.fillStyle = this.sim.inCore ? '#ffd166' : this.sim.inZone ? '#7ae582' : '#f8f9fa';
      ctx.beginPath();
      ctx.moveTo(rightX + 22, rightSurfaceY);
      ctx.lineTo(rightX + 34, rightSurfaceY - 6);
      ctx.lineTo(rightX + 34, rightSurfaceY + 6);
      ctx.closePath();
      ctx.fill();

      // Digital / Mechanical Readout Panel at bottom of Manometer Board
      ctx.fillStyle = '#0d1117';
      this._roundRect(ctx, boardX + 24, boardY + 506, boardW - 48, 48, 8);
      ctx.fill();
      ctx.strokeStyle = '#534530';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#e6c27a';
      ctx.font = 'bold 20px Consolas, monospace';
      ctx.fillText(`${kpa.toFixed(1)} kPa`, boardX + 42, boardY + 537);

      ctx.textAlign = 'right';
      ctx.fillStyle = this.sim.statusColor;
      ctx.font = 'bold 15px Consolas, monospace';
      ctx.fillText(this.sim.statusLabel, boardX + boardW - 42, boardY + 535);
    }

    _drawInteractiveControls(ctx) {
      const { bellows, vent, seal } = CONFIG.CONTROLS;
      const activeLeaks = this.sim.leaks.filter((l) => l.active).length;

      this._drawBrassButton(
        ctx,
        bellows,
        'STOKE BELLOWS',
        'HOLD [W / ↑]',
        this.sim.bellowsPower > 0.2,
        '#ff9f1c'
      );

      this._drawBrassButton(
        ctx,
        vent,
        'RELIEF VENT',
        'HOLD [S / SPACE]',
        this.sim.ventOpen > 0.2,
        '#4cc9f0'
      );

      this._drawBrassButton(
        ctx,
        seal,
        activeLeaks > 0 ? `SEAL LEAK (${activeLeaks})` : 'PIPES INTACT',
        'KEY [F] / CLICK',
        activeLeaks > 0,
        activeLeaks > 0 ? '#ff4d6d' : '#7ae582'
      );
    }

    _drawBrassButton(ctx, rect, title, sub, active, accentColor) {
      const hover = MathUtils.pointInRect(this.input.pointer.x, this.input.pointer.y, rect);

      ctx.fillStyle = active ? '#2b2419' : hover ? '#242934' : '#1a1f28';
      this._roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
      ctx.fill();

      ctx.strokeStyle = active ? accentColor : hover ? '#d8b06a' : '#735832';
      ctx.lineWidth = active ? 3 : 2;
      ctx.stroke();

      // Indicator LED
      ctx.fillStyle = active ? accentColor : '#2c323d';
      ctx.beginPath();
      ctx.arc(rect.x + 20, rect.y + 24, 5.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.fillStyle = active ? '#fff8e7' : '#e6c27a';
      ctx.font = 'bold 14px Consolas, monospace';
      ctx.fillText(title, rect.x + rect.w * 0.5 + 4, rect.y + 38);

      ctx.fillStyle = '#9aa5b4';
      ctx.font = '11px Consolas, monospace';
      ctx.fillText(sub, rect.x + rect.w * 0.5, rect.y + 62);
    }

    _drawParticles(ctx) {
      for (const p of this.sim.particles.particles) {
        const t = p.life / p.maxLife;
        const alpha = 1 - t;
        ctx.save();
        ctx.globalAlpha = alpha * (p.kind === 'steam' ? 0.55 : 0.95);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (const txt of this.sim.particles.texts) {
        const alpha = 1 - txt.life / txt.maxLife;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = 'bold 14px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = txt.color;
        ctx.fillText(txt.text, txt.x, txt.y);
        ctx.restore();
      }
    }

    _drawTopHUD(ctx, W) {
      // Top steel header bar
      ctx.fillStyle = 'rgba(13, 16, 22, 0.92)';
      ctx.fillRect(12, 12, W - 24, 64);
      ctx.strokeStyle = '#4e3f2a';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(12, 12, W - 24, 64);

      // Left: Title & Current Batch
      ctx.textAlign = 'left';
      ctx.fillStyle = '#e6c27a';
      ctx.font = 'bold 18px Consolas, monospace';
      ctx.fillText('CRUCIBLE MANOMETER', 28, 36);

      ctx.fillStyle = '#a7b4c4';
      ctx.font = '12px Consolas, monospace';
      ctx.fillText(
        `BATCH ${String(this.sim.batchesCompleted + 1).padStart(2, '0')} · ${this.sim.currentBatch.name}`,
        28,
        58
      );

      // Center-Left: Hull Integrity Bar
      this._drawBar(
        ctx,
        360,
        24,
        230,
        16,
        this.sim.integrity / 100,
        this.sim.integrity < 30 ? '#ff4d6d' : '#7ae582',
        `HULL INTEGRITY ${Math.ceil(this.sim.integrity)}%`
      );

      // Center-Right: Smelt Progress Bar
      this._drawBar(
        ctx,
        625,
        24,
        230,
        16,
        this.sim.smeltProgress / 100,
        '#ffd166',
        `SMELT ASSAY ${Math.floor(this.sim.smeltProgress)}%`
      );

      // Score & Best
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 16px Consolas, monospace';
      ctx.fillText(`SCORE ${Math.floor(this.sim.score)}`, 1125, 36);

      ctx.fillStyle = '#9aa5b4';
      ctx.font = '12px Consolas, monospace';
      ctx.fillText(`BEST ${Math.floor(this.sim.bestScore)}`, 1125, 58);

      // Pause & Mute mini-buttons
      this._drawIconBtn(ctx, CONFIG.CONTROLS.pause, this.sim.state === 'PAUSED' ? '▶' : '❚❚');
      this._drawIconBtn(ctx, CONFIG.CONTROLS.mute, this.sound.muted ? '🔇' : '🔊');
    }

    _drawBar(ctx, x, y, w, h, ratio, color, label) {
      ctx.fillStyle = '#9aa5b4';
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(label, x, y + 40);

      ctx.fillStyle = '#0c0f14';
      this._roundRect(ctx, x, y, w, h, 4);
      ctx.fill();

      const fillW = Math.max(0, Math.min(1, ratio)) * (w - 4);
      if (fillW > 0) {
        ctx.fillStyle = color;
        this._roundRect(ctx, x + 2, y + 2, fillW, h - 4, 3);
        ctx.fill();
      }

      ctx.strokeStyle = '#534530';
      ctx.lineWidth = 1.5;
      this._roundRect(ctx, x, y, w, h, 4);
      ctx.stroke();
    }

    _drawIconBtn(ctx, rect, label) {
      const hover = MathUtils.pointInRect(this.input.pointer.x, this.input.pointer.y, rect);
      ctx.fillStyle = hover ? '#2a303c' : '#181c24';
      this._roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 6);
      ctx.fill();
      ctx.strokeStyle = hover ? '#e6c27a' : '#534530';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#e6c27a';
      ctx.font = 'bold 14px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(label, rect.x + rect.w * 0.5, rect.y + 23);
    }

    _drawBottomLegend(ctx, W, H) {
      ctx.fillStyle = '#7e8999';
      ctx.font = '12px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        '[W / ↑] Stoke Bellows   ·   [S / ↓ / SPACE] Relief Vent   ·   [CLICK LEAK / F] Seal Pipe   ·   [P] Pause   ·   [M] Mute',
        W / 2,
        H - 18
      );
    }

    _drawBatchBanner(ctx, W) {
      const alpha = Math.min(1, this.sim.batchBannerTimer * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(20, 24, 32, 0.92)';
      this._roundRect(ctx, W / 2 - 230, 92, 460, 44, 8);
      ctx.fill();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 16px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(this.sim.batchBannerText, W / 2, 120);
      ctx.restore();
    }

    _drawTitleOverlay(ctx, W, H) {
      ctx.fillStyle = 'rgba(9, 11, 16, 0.72)';
      ctx.fillRect(0, 0, W, H);

      const cw = 640;
      const ch = 350;
      const cx = (W - cw) / 2;
      const cy = (H - ch) / 2;

      ctx.fillStyle = '#151922';
      this._roundRect(ctx, cx, cy, cw, ch, 14);
      ctx.fill();
      ctx.strokeStyle = '#c5944c';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 34px Consolas, monospace';
      ctx.fillText('CRUCIBLE MANOMETER', W / 2, cy + 64);

      ctx.fillStyle = '#9aa5b4';
      ctx.font = '14px Consolas, monospace';
      ctx.fillText('HIGH-PRESSURE ALCHEMICAL SMELTING', W / 2, cy + 92);

      const lines = [
        '• Keep the U-Tube mercury meniscus inside the glowing GREEN BAND.',
        '• Hold [W / ↑] or STOKE BELLOWS to raise heat and pressure.',
        '• Hold [S / SPACE] or RELIEF VENT to bleed dangerous pressure.',
        '• Click glowing PIPE LEAKS (or press [F]) to seal ruptures fast.',
      ];

      ctx.textAlign = 'left';
      ctx.fillStyle = '#dde5ed';
      ctx.font = '14px Consolas, monospace';
      lines.forEach((line, i) => {
        ctx.fillText(line, cx + 44, cy + 144 + i * 30);
      });

      // Start button hint
      ctx.fillStyle = '#c5944c';
      this._roundRect(ctx, W / 2 - 175, cy + 276, 350, 46, 8);
      ctx.fill();

      ctx.fillStyle = '#12161e';
      ctx.font = 'bold 16px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('CLICK OR PRESS SPACE TO IGNITE', W / 2, cy + 305);
    }

    _drawPauseOverlay(ctx, W, H) {
      ctx.fillStyle = 'rgba(9, 11, 16, 0.72)';
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = '#151922';
      this._roundRect(ctx, W / 2 - 200, H / 2 - 90, 400, 180, 12);
      ctx.fill();
      ctx.strokeStyle = '#c5944c';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 28px Consolas, monospace';
      ctx.fillText('RIG PAUSED', W / 2, H / 2 - 22);

      ctx.fillStyle = '#cdd6e0';
      ctx.font = '14px Consolas, monospace';
      ctx.fillText('Press [P] or Click to Resume', W / 2, H / 2 + 22);
      ctx.fillStyle = '#9aa5b4';
      ctx.fillText('Press [R] to Restart Run', W / 2, H / 2 + 52);
    }

    _drawGameOverOverlay(ctx, W, H) {
      ctx.fillStyle = 'rgba(12, 8, 10, 0.8)';
      ctx.fillRect(0, 0, W, H);

      const cw = 520;
      const ch = 310;
      const cx = (W - cw) / 2;
      const cy = (H - ch) / 2;

      ctx.fillStyle = '#18141a';
      this._roundRect(ctx, cx, cy, cw, ch, 14);
      ctx.fill();
      ctx.strokeStyle = '#ff4d6d';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff4d6d';
      ctx.font = 'bold 30px Consolas, monospace';
      ctx.fillText('CRUCIBLE RUPTURE!', W / 2, cy + 62);

      ctx.fillStyle = '#e6c27a';
      ctx.font = '16px Consolas, monospace';
      ctx.fillText(`FINAL SCORE: ${Math.floor(this.sim.score)}`, W / 2, cy + 114);
      ctx.fillText(`BATCHES CAST: ${this.sim.batchesCompleted}`, W / 2, cy + 144);
      ctx.fillText(`PEAK PRESSURE: ${this.sim.peakPressure.toFixed(1)} kPa`, W / 2, cy + 174);
      ctx.fillStyle = '#ffd166';
      ctx.fillText(`BEST SCORE: ${Math.floor(this.sim.bestScore)}`, W / 2, cy + 204);

      ctx.fillStyle = '#ffd166';
      this._roundRect(ctx, W / 2 - 150, cy + 236, 300, 46, 8);
      ctx.fill();

      ctx.fillStyle = '#151922';
      ctx.font = 'bold 16px Consolas, monospace';
      ctx.fillText('CLICK OR PRESS SPACE TO RETRY', W / 2, cy + 265);
    }
  }

  /* ============================================================================
   * 9. MAIN GAME CONTROLLER & REQUESTANIMATIONFRAME LOOP
   * ========================================================================== */
  class Game {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');

      this.sound = new SoundEngine();
      this.particles = new ParticleSystem();
      this.input = new InputController(canvas, this.sound);
      this.sim = new CrucibleSim(this.particles, this.sound);
      this.renderer = new Renderer(this.ctx, this.sim, this.input, this.sound);

      this.lastTime = 0;
      this.rafId = null;

      this._resize = this._resize.bind(this);
      this._loop = this._loop.bind(this);

      window.addEventListener('resize', this._resize);
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
          this.lastTime = performance.now();
        }
      });

      this._resize();
    }

    _resize() {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, CONFIG.MAX_DPR);

      this.canvas.width = Math.max(1, Math.floor(vw * dpr));
      this.canvas.height = Math.max(1, Math.floor(vh * dpr));

      const scale = Math.min(vw / CONFIG.LOGICAL_WIDTH, vh / CONFIG.LOGICAL_HEIGHT);
      const offsetX = (vw - CONFIG.LOGICAL_WIDTH * scale) * 0.5;
      const offsetY = (vh - CONFIG.LOGICAL_HEIGHT * scale) * 0.5;

      this.dpr = dpr;
      this.scale = scale;
      this.offsetX = offsetX;
      this.offsetY = offsetY;

      this.input.setTransform(scale, offsetX, offsetY);
    }

    _handleDiscreteInputs() {
      // Global Mute [M] or Mute Icon
      const clicked = this.input.consumeClick();
      const px = this.input.pointer.x;
      const py = this.input.pointer.y;

      if (
        this.input.consumeKeyPress('KeyM') ||
        (clicked && MathUtils.pointInRect(px, py, CONFIG.CONTROLS.mute))
      ) {
        this.sound.toggleMute();
        return;
      }

      if (this.sim.state === 'TITLE') {
        if (clicked || this.input.consumeKeyPress('Space') || this.input.consumeKeyPress('Enter')) {
          this.sim.startGame();
        }
        return;
      }

      if (this.sim.state === 'GAME_OVER') {
        if (clicked || this.input.consumeKeyPress('Space') || this.input.consumeKeyPress('Enter')) {
          this.sim.startGame();
        }
        return;
      }

      // Pause Toggle [P] / [Escape] / Pause Icon
      if (
        this.input.consumeKeyPress('KeyP') ||
        this.input.consumeKeyPress('Escape') ||
        (clicked && MathUtils.pointInRect(px, py, CONFIG.CONTROLS.pause))
      ) {
        this.sim.togglePause();
        return;
      }

      if (this.sim.state === 'PAUSED') {
        if (this.input.consumeKeyPress('KeyR')) {
          this.sim.startGame();
        } else if (clicked) {
          this.sim.togglePause();
        }
        return;
      }

      // Active gameplay discrete actions: Seal Leaks ([F] or clicking leak or seal button)
      if (this.input.consumeKeyPress('KeyF')) {
        this.sim.sealLeakAt(0, 0, true);
      } else if (clicked) {
        if (MathUtils.pointInRect(px, py, CONFIG.CONTROLS.seal)) {
          this.sim.sealLeakAt(0, 0, true);
        } else {
          this.sim.sealLeakAt(px, py, false);
        }
      }
    }

    _loop(timestamp) {
      if (!this.lastTime) {
        this.lastTime = timestamp;
      }
      const rawDt = (timestamp - this.lastTime) / 1000;
      this.lastTime = timestamp;
      const dt = Math.min(Math.max(rawDt, 0), CONFIG.MAX_DT);

      this._handleDiscreteInputs();
      this.sim.update(dt, this.input);
      this.input.endFrame();

      // Clear physical canvas and apply logical 1280x720 DPR-aware transform
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.ctx.setTransform(
        this.dpr * this.scale,
        0,
        0,
        this.dpr * this.scale,
        this.dpr * this.offsetX,
        this.dpr * this.offsetY
      );

      this.renderer.render();
      this.rafId = requestAnimationFrame(this._loop);
    }

    start() {
      if (this.rafId === null) {
        this.lastTime = performance.now();
        this.rafId = requestAnimationFrame(this._loop);
      }
    }
  }

  /* ============================================================================
   * 10. BOOTSTRAP
   * ========================================================================== */
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('game-canvas');
    if (!canvas || !canvas.getContext) return;
    const game = new Game(canvas);
    game.start();
  });
})();
