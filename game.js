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
    WARNING_HIGH_KPA: 88,
    WARNING_LOW_KPA: 22,

    // U-Tube Manometer hydrostatic & fluid physics
    MERCURY_STIFFNESS: 48,
    MERCURY_DAMPING: 8.6,
    SLAG_RHO: 6800,
    GRAVITY: 9.81,
    COLUMN_TOTAL_MM: 1000,
    COLUMN_MIN_MM: 50,
    COLUMN_MAX_MM: 950,

    // Interconnected industrial pressure tank specifications & blowout timing
    BLOWOUT_THRESHOLD_SEC: 5.5,
    BLOWOUT_RECOVERY_RATE: 1.6,
    TANKS: {
      blastTank: { label: 'BLAST-01', initial: 56, safeMin: 35, safeMax: 85, capacity: 1.25 },
      condenserN2: { label: 'N2-COND', initial: 58, safeMin: 40, safeMax: 82, capacity: 1.0 },
      condenserHg: { label: 'HG-BUF', initial: 48, safeMin: 28, safeMax: 88, capacity: 1.1 },
      reserveTank: { label: 'RES-COOL', initial: 50, safeMin: 30, safeMax: 78, capacity: 0.75 },
    },

    // Batches / Alloys
    BATCHES: [
      {
        name: 'STARTER BAY · BRONZE',
        moltenColor: '#ff7b29',
        moltenCore: '#ffd27d',
        targetMin: 42,
        targetMax: 62,
        bandWidth: 26,
        driftSpeed: 0.14,
        smeltRate: 12,
        reagentInterval: 9.0,
        surgeStrength: 10,
        parTime: 45,
      },
      {
        name: 'INTERLOCK BAY · QUICKSILVER',
        moltenColor: '#e85d35',
        moltenCore: '#ffe099',
        targetMin: 32,
        targetMax: 76,
        bandWidth: 20,
        driftSpeed: 0.52,
        smeltRate: 10.5,
        reagentInterval: 6.8,
        surgeStrength: 19,
        parTime: 65,
      },
      {
        name: 'CONVEYOR BAY · COBALT STEEL',
        moltenColor: '#ff5126',
        moltenCore: '#fff0b3',
        targetMin: 40,
        targetMax: 84,
        bandWidth: 18,
        driftSpeed: 0.72,
        smeltRate: 9.8,
        reagentInterval: 5.8,
        surgeStrength: 24,
        parTime: 75,
      },
      {
        name: 'FINAL CORE · SOLARIS GOLD',
        moltenColor: '#ffbe2e',
        moltenCore: '#ffffff',
        targetMin: 30,
        targetMax: 90,
        bandWidth: 14,
        driftSpeed: 1.05,
        smeltRate: 8.6,
        reagentInterval: 4.6,
        surgeStrength: 32,
        parTime: 95,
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

    // Floor molten-slag overflow channels that gradually cool into solid crust obstacles
    SLAG_CHANNELS: [
      { id: 0, label: 'LEFT RUNNEL', x: 76, y: 516, w: 72, h: 16 },
      { id: 1, label: 'CENTER RUNNEL', x: 468, y: 514, w: 68, h: 16 },
      { id: 2, label: 'RIGHT RUNNEL', x: 642, y: 528, w: 64, h: 14 },
    ],

    // Interactive brass control regions in logical space
    CONTROLS: {
      bellows: { x: 22, y: 586, w: 112, h: 86 },
      vent: { x: 142, y: 586, w: 112, h: 86 },
      seal: { x: 262, y: 586, w: 106, h: 86 },
      valve1: { x: 378, y: 586, w: 86, h: 86 },
      valve2: { x: 472, y: 586, w: 86, h: 86 },
      valve3: { x: 566, y: 586, w: 86, h: 86 },
      valve4: { x: 660, y: 586, w: 86, h: 86 },
      trimUp: { x: 1124, y: 294, w: 100, h: 48 },
      trimDown: { x: 1124, y: 456, w: 100, h: 48 },
      trimZero: { x: 1124, y: 514, w: 100, h: 32 },
      auxTap: { x: 1048, y: 164, w: 62, h: 34 },
      auxSiphon: { x: 1048, y: 456, w: 62, h: 44 },
      retryLevel: { x: 400, y: 422, w: 230, h: 46 },
      newRun: { x: 650, y: 422, w: 230, h: 46 },
      titleStart: { x: 400, y: 454, w: 230, h: 46 },
      titleContinue: { x: 650, y: 454, w: 230, h: 46 },
      mute: { x: 1214, y: 20, w: 46, h: 36 },
      pause: { x: 1158, y: 20, w: 46, h: 36 },
    },

    MENU: {
      panel: { x: 290, y: 120, w: 700, h: 454 },
      playFull: { x: 410, y: 268, w: 460, h: 48 },
      playSplit: { x: 370, y: 268, w: 260, h: 48 },
      continueBtn: { x: 650, y: 268, w: 260, h: 48 },
      instructionsBtn: { x: 410, y: 328, w: 460, h: 44 },
      soundBtn: { x: 410, y: 382, w: 460, h: 44 },
      creditsBtn: { x: 410, y: 436, w: 460, h: 44 },
      backBtn: { x: 525, y: 506, w: 230, h: 42 },
      muteToggle: { x: 430, y: 222, w: 420, h: 40 },
      masterDec: { x: 430, y: 276, w: 46, h: 36 },
      masterBar: { x: 486, y: 276, w: 308, h: 36 },
      masterInc: { x: 804, y: 276, w: 46, h: 36 },
      ambDec: { x: 430, y: 326, w: 46, h: 36 },
      ambBar: { x: 486, y: 326, w: 308, h: 36 },
      ambInc: { x: 804, y: 326, w: 46, h: 36 },
      sfxDec: { x: 430, y: 376, w: 46, h: 36 },
      sfxBar: { x: 486, y: 376, w: 308, h: 36 },
      sfxInc: { x: 804, y: 376, w: 46, h: 36 },
      testSound: { x: 495, y: 430, w: 290, h: 38 },
      pausePanel: { x: 400, y: 184, w: 480, h: 342 },
      pauseResumeBtn: { x: 480, y: 274, w: 320, h: 48 },
      pauseRestartBtn: { x: 480, y: 336, w: 320, h: 44 },
      pauseMenuBtn: { x: 480, y: 394, w: 320, h: 44 },
      lvlPanel: { x: 290, y: 122, w: 700, h: 452 },
      lvlContinueBtn: { x: 410, y: 406, w: 460, h: 48 },
      lvlReplayBtn: { x: 410, y: 468, w: 220, h: 42 },
      lvlMenuBtn: { x: 650, y: 468, w: 220, h: 42 },
      vicPanel: { x: 280, y: 118, w: 720, h: 462 },
      vicReplayBtn: { x: 370, y: 446, w: 260, h: 48 },
      vicMenuBtn: { x: 650, y: 446, w: 260, h: 48 },
    },

    // Pipe valve handwheel hitboxes on the foundry schematic
    PIPE_VALVES: [
      { id: 'v1', x: 156, y: 312, r: 22, label: 'V1' },
      { id: 'v2', x: 687, y: 356, r: 20, label: 'V2' },
      { id: 'v3', x: 692, y: 446, r: 20, label: 'V3' },
      { id: 'v4', x: 535, y: 410, r: 20, label: 'V4' },
    ],

    EQ_TOLERANCE_KPA: 8.0,
    STARTER_EQ_TOLERANCE_KPA: 10.0,
    FINAL_EQ_TOLERANCE_KPA: 6.0,

    // Per-level unbalanced starting tank pressures (kPa)
    LEVEL_TANKS: [
      { blastTank: 66, condenserN2: 38, condenserHg: 52, reserveTank: 52 },
      { blastTank: 88, condenserN2: 34, condenserHg: 84, reserveTank: 34 },
      { blastTank: 28, condenserN2: 86, condenserHg: 32, reserveTank: 82 },
      { blastTank: 20, condenserN2: 90, condenserHg: 24, reserveTank: 84 },
    ],

    // Playable industrial maintenance worker tuning & foundry floor boundaries
    PLAYER: {
      START_X: 510,
      START_Y: 530,
      MIN_X: 28,
      MAX_X: 740,
      MIN_Y: 462,
      MAX_Y: 554,
      FOOT_WIDTH: 22,
      FOOT_HEIGHT: 12,
      SPRITE_WIDTH: 24,
      SPRITE_HEIGHT: 58,
      MAX_SPEED: 235,
      ACCEL: 1750,
      FRICTION: 14,
    },

    // Solid foundry AABB colliders (walls, platforms, tanks, machinery, obstacles)
    FOUNDRY_COLLIDERS: [
      { kind: 'wall', label: 'LEFT WALL', x: 18, y: 78, w: 18, h: 480 },
      { kind: 'wall', label: 'MANOMETER WALL', x: 736, y: 78, w: 506, h: 594 },
      { kind: 'wall', label: 'BACK WALL', x: 18, y: 78, w: 736, h: 386 },
      { kind: 'platform', label: 'SLAG TRENCH CURB', x: 18, y: 552, w: 736, h: 32 },
      { kind: 'platform', label: 'CONVEYOR PLINTH', x: 490, y: 464, w: 226, h: 16 },
      { kind: 'tank', label: 'BLAST TANK-01', x: 40, y: 458, w: 86, h: 32 },
      { kind: 'tank', label: 'RESERVE TANK', x: 668, y: 492, w: 48, h: 24 },
      { kind: 'machinery', label: 'AIR BELLOWS', x: 128, y: 458, w: 50, h: 32 },
      { kind: 'machinery', label: 'BLAST FURNACE', x: 178, y: 458, w: 246, h: 36 },
      { kind: 'obstacle', label: 'SLAG BOLLARD', x: 424, y: 484, w: 26, h: 22 },
      { kind: 'obstacle', label: 'SUPPLY CRATE', x: 566, y: 502, w: 48, h: 22 },
    ],

    STORAGE_KEY: 'crucible_manometer_best_v1',
    PROGRESS_KEY: 'crucible_manometer_progress_v2',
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
   * 2B. REUSABLE SPRITE BOUNDING-BOX COLLISION SYSTEM (AABB)
   * ========================================================================== */
  class CollisionSystem {
    static createBox(x, y, w, h, kind = 'solid', label = '') {
      return { x, y, w, h, kind, label };
    }

    static intersects(a, b) {
      return (
        a.x < b.x + b.w &&
        a.x + a.w > b.x &&
        a.y < b.y + b.h &&
        a.y + a.h > b.y
      );
    }

    static getEntityBounds(entity) {
      return typeof entity.getBounds === 'function' ? entity.getBounds() : entity;
    }

    static resolveMovement(entity, dx, dy, colliders, ignoreCollider = null) {
      const result = { hitX: false, hitY: false, hits: [] };
      const maxStep = 4;
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / maxStep));
      const stepX = dx / steps;
      const stepY = dy / steps;

      for (let s = 0; s < steps; s++) {
        // Resolve X axis first for clean sliding along solid edges
        if (stepX !== 0) {
          entity.x += stepX;
          let boxX = CollisionSystem.getEntityBounds(entity);
          for (const solid of colliders) {
            if (solid.active === false || solid === ignoreCollider) continue;
            if (!CollisionSystem.intersects(boxX, solid)) continue;
            if (stepX > 0) {
              entity.x = solid.x - boxX.w * 0.5;
            } else {
              entity.x = solid.x + solid.w + boxX.w * 0.5;
            }
            entity.vx = 0;
            result.hitX = true;
            if (!result.hits.includes(solid)) result.hits.push(solid);
            boxX = CollisionSystem.getEntityBounds(entity);
          }
        }

        // Resolve Y axis second
        if (stepY !== 0) {
          entity.y += stepY;
          let boxY = CollisionSystem.getEntityBounds(entity);
          for (const solid of colliders) {
            if (solid.active === false || solid === ignoreCollider) continue;
            if (!CollisionSystem.intersects(boxY, solid)) continue;
            if (stepY > 0) {
              entity.y = solid.y;
            } else {
              entity.y = solid.y + solid.h + boxY.h;
            }
            entity.vy = 0;
            result.hitY = true;
            if (!result.hits.includes(solid)) result.hits.push(solid);
            boxY = CollisionSystem.getEntityBounds(entity);
          }
        }
      }

      return result;
    }
  }

  /* ============================================================================
   * 3. PROCEDURAL WEB AUDIO ENGINE
   * ========================================================================== */
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.audioStorageKey = 'crucible_manometer_audio_v1';
      this.muted = false;
      this.masterVolume = 0.9;
      this.ambienceVolume = 0.85;
      this.sfxVolume = 0.9;
      this._loadAudioSettings();

      this.masterGain = null;
      this.steamGain = null;
      this.rumbleGain = null;
      this.ambienceGain = null;
      this.conveyorGain = null;
      this.noiseBuffer = null;
      this.initialized = false;
      this.unlockedByUser = false;
      this._alarmCooldown = 0;
    }

    _loadAudioSettings() {
      try {
        const raw = localStorage.getItem(this.audioStorageKey);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return;
        this.muted = Boolean(parsed.muted);
        if (typeof parsed.masterVolume === 'number') {
          this.masterVolume = MathUtils.clamp(parsed.masterVolume, 0, 1);
        }
        if (typeof parsed.ambienceVolume === 'number') {
          this.ambienceVolume = MathUtils.clamp(parsed.ambienceVolume, 0, 1);
        }
        if (typeof parsed.sfxVolume === 'number') {
          this.sfxVolume = MathUtils.clamp(parsed.sfxVolume, 0, 1);
        }
      } catch (_) {
        // Ignore storage restrictions
      }
    }

    _saveAudioSettings() {
      try {
        localStorage.setItem(
          this.audioStorageKey,
          JSON.stringify({
            muted: this.muted,
            masterVolume: this.masterVolume,
            ambienceVolume: this.ambienceVolume,
            sfxVolume: this.sfxVolume,
          })
        );
      } catch (_) {
        // Ignore storage restrictions
      }
    }

    _applyMasterGain() {
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(
          this.muted ? 0 : this.masterVolume,
          this.ctx.currentTime,
          0.03
        );
      }
    }

    setMasterVolume(val) {
      this.masterVolume = MathUtils.clamp(Math.round(val * 20) / 20, 0, 1);
      if (this.masterVolume > 0 && this.muted) {
        this.muted = false;
      }
      this._applyMasterGain();
      this._saveAudioSettings();
      return this.masterVolume;
    }

    setAmbienceVolume(val) {
      this.ambienceVolume = MathUtils.clamp(Math.round(val * 20) / 20, 0, 1);
      this._saveAudioSettings();
      return this.ambienceVolume;
    }

    setSfxVolume(val) {
      this.sfxVolume = MathUtils.clamp(Math.round(val * 20) / 20, 0, 1);
      this._saveAudioSettings();
      return this.sfxVolume;
    }

    unlock() {
      if (this.initialized) {
        this.unlockedByUser = true;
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
        this.unlockedByUser = true;
      } catch (_) {
        this.ctx = null;
      }
    }

    _setupContinuousNodes() {
      if (!this.ctx) return;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
      this.masterGain.connect(this.ctx.destination);

      // Shared white noise buffer for steam vents, bellows air rush & blowout hiss
      const bufferSize = this.ctx.sampleRate * 1.5;
      this.noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      // 1. Steam / Relief Vent Hiss
      const noiseSource = this.ctx.createBufferSource();
      noiseSource.buffer = this.noiseBuffer;
      noiseSource.loop = true;

      const bandpass = this.ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.value = 2500;
      bandpass.Q.value = 1.2;

      this.steamGain = this.ctx.createGain();
      this.steamGain.gain.value = 0;

      noiseSource.connect(bandpass);
      bandpass.connect(this.steamGain);
      this.steamGain.connect(this.masterGain);
      noiseSource.start();

      // 2. Furnace Hearth Rumble (54Hz + 81Hz lowpass)
      const oscA = this.ctx.createOscillator();
      oscA.type = 'triangle';
      oscA.frequency.value = 54;
      const oscB = this.ctx.createOscillator();
      oscB.type = 'sawtooth';
      oscB.frequency.value = 81;

      const lowpass = this.ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 145;

      this.rumbleGain = this.ctx.createGain();
      this.rumbleGain.gain.value = 0;

      oscA.connect(lowpass);
      oscB.connect(lowpass);
      lowpass.connect(this.rumbleGain);
      this.rumbleGain.connect(this.masterGain);
      oscA.start();
      oscB.start();

      // 3. Background Industrial Workshop Ambience (modulated drone)
      const droneA = this.ctx.createOscillator();
      droneA.type = 'triangle';
      droneA.frequency.value = 39;
      const droneB = this.ctx.createOscillator();
      droneB.type = 'sine';
      droneB.frequency.value = 58.5;

      const droneFilter = this.ctx.createBiquadFilter();
      droneFilter.type = 'lowpass';
      droneFilter.frequency.value = 120;

      const lfo = this.ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.18;
      const lfoDepth = this.ctx.createGain();
      lfoDepth.gain.value = 32;
      lfo.connect(lfoDepth);
      lfoDepth.connect(droneFilter.frequency);

      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = 0;

      droneA.connect(droneFilter);
      droneB.connect(droneFilter);
      droneFilter.connect(this.ambienceGain);
      this.ambienceGain.connect(this.masterGain);
      droneA.start();
      droneB.start();
      lfo.start();

      // 4. Conveyor Motor Drive Hum
      const convOsc = this.ctx.createOscillator();
      convOsc.type = 'triangle';
      convOsc.frequency.value = 108;
      const convFilter = this.ctx.createBiquadFilter();
      convFilter.type = 'lowpass';
      convFilter.frequency.value = 210;

      this.conveyorGain = this.ctx.createGain();
      this.conveyorGain.gain.value = 0;

      convOsc.connect(convFilter);
      convFilter.connect(this.conveyorGain);
      this.conveyorGain.connect(this.masterGain);
      convOsc.start();
    }

    toggleMute() {
      this.muted = !this.muted;
      this._applyMasterGain();
      if (this.muted) {
        this.setContinuous(0, 0, 0, 0);
      }
      this._saveAudioSettings();
      return this.muted;
    }

    setContinuous(steamLevel, rumbleLevel, ambienceLevel = 0, conveyorLevel = 0) {
      if (!this.ctx || !this.unlockedByUser || !this.steamGain || !this.rumbleGain) return;
      const now = this.ctx.currentTime;
      const active = !this.muted;
      const ambScale = this.ambienceVolume;
      const s = active ? MathUtils.clamp(steamLevel, 0, 1) * 0.14 * ambScale : 0;
      const r = active ? MathUtils.clamp(rumbleLevel, 0, 1) * 0.11 * ambScale : 0;
      const a = active ? MathUtils.clamp(ambienceLevel, 0, 1) * 0.06 * ambScale : 0;
      const c = active ? MathUtils.clamp(conveyorLevel, 0, 1) * 0.028 * ambScale : 0;
      this.steamGain.gain.setTargetAtTime(s, now, 0.05);
      this.rumbleGain.gain.setTargetAtTime(r, now, 0.08);
      if (this.ambienceGain) this.ambienceGain.gain.setTargetAtTime(a, now, 0.15);
      if (this.conveyorGain) this.conveyorGain.gain.setTargetAtTime(c, now, 0.08);
    }

    playTone(freq, duration, type = 'sine', volume = 0.12, slideTo = null) {
      if (this.muted || !this.ctx || !this.unlockedByUser || this.sfxVolume <= 0) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
      }
      gain.gain.setValueAtTime(Math.max(0.0002, volume * this.sfxVolume), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.masterGain || this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    _playNoiseBurst(duration, centerFreq, q = 1.4, volume = 0.08, sweepTo = null) {
      if (this.muted || !this.ctx || !this.unlockedByUser || !this.noiseBuffer || this.sfxVolume <= 0) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(centerFreq, now);
      if (sweepTo !== null) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(60, sweepTo), now + duration);
      }
      filter.Q.value = q;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(Math.max(0.0002, volume * this.sfxVolume), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain || this.ctx.destination);
      src.start(now);
      src.stop(now + duration);
    }

    playMenuClick() {
      this.playTone(540, 0.055, 'triangle', 0.09, 680);
      this.playTone(260, 0.05, 'sine', 0.05, 190);
    }

    playTestChime() {
      this.playTone(523.25, 0.14, 'triangle', 0.12);
      setTimeout(() => this.playTone(783.99, 0.18, 'sine', 0.12), 80);
    }

    playClang() {
      this.playTone(420, 0.11, 'triangle', 0.15, 180);
      this.playTone(910, 0.08, 'sine', 0.07, 620);
    }

    playBellowsBlast() {
      this._playNoiseBurst(0.22, 320, 0.9, 0.09, 680);
      this.playTone(96, 0.18, 'triangle', 0.1, 145);
    }

    playManometerActivate(stepMod = 1, siphonOn = false) {
      const pitch = stepMod === 0 ? 493.88 : stepMod === 1 ? 392.0 : 440.0;
      this._playNoiseBurst(0.14, 520, 1.8, 0.055, siphonOn ? 1280 : 920);
      this.playTone(pitch, 0.11, 'triangle', 0.1, pitch * 1.12);
    }

    playConveyorReverse(dir = -1) {
      this.playTone(dir < 0 ? 280 : 210, 0.18, 'sawtooth', 0.11, dir < 0 ? 125 : 290);
      this.playTone(540, 0.12, 'triangle', 0.08, 420);
    }

    playBeltTick(reversed = false) {
      this.playTone(reversed ? 195 : 240, 0.025, 'triangle', 0.024, reversed ? 140 : 180);
    }

    playEqualizedLock() {
      this.playTone(587.33, 0.16, 'sine', 0.12);
      setTimeout(() => this.playTone(880.0, 0.24, 'triangle', 0.12), 70);
    }

    playReagentDrop(isPositive) {
      if (isPositive) {
        this.playTone(210, 0.22, 'sawtooth', 0.09, 360);
      } else {
        this.playTone(480, 0.22, 'sine', 0.1, 210);
      }
    }

    playLeakBurst() {
      this._playNoiseBurst(0.2, 2200, 1.4, 0.1, 900);
      this.playTone(150, 0.18, 'sawtooth', 0.14, 70);
    }

    playBatchComplete(isVictory = false) {
      this.playTone(523.25, 0.18, 'triangle', 0.13);
      setTimeout(() => this.playTone(659.25, 0.18, 'triangle', 0.13), 90);
      setTimeout(() => this.playTone(783.99, 0.24, 'triangle', 0.14), 180);
      setTimeout(() => this.playTone(1046.5, 0.36, 'triangle', 0.15), 270);
      if (isVictory) {
        setTimeout(() => this.playTone(1318.51, 0.55, 'sine', 0.14), 380);
      }
    }

    playGameOver() {
      this._playNoiseBurst(0.85, 1800, 1.0, 0.12, 320);
      this.playTone(190, 0.45, 'sawtooth', 0.16, 52);
      setTimeout(() => this.playTone(110, 0.55, 'square', 0.11, 38), 140);
    }

    tickAlarm(dt, mode = 'NONE') {
      this._alarmCooldown = Math.max(0, this._alarmCooldown - dt);
      if (this._alarmCooldown > 0) return;
      if (mode === 'CRITICAL' || mode === true) {
        this.playTone(880, 0.075, 'square', 0.06, 760);
        this._alarmCooldown = 0.42;
      } else if (mode === 'WARNING') {
        this.playTone(620, 0.07, 'triangle', 0.045, 580);
        this._alarmCooldown = 0.92;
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
      this._pool = [];
    }

    clear() {
      while (this.particles.length > 0) {
        if (this._pool.length < 240) this._pool.push(this.particles.pop());
        else this.particles.pop();
      }
      this.texts.length = 0;
    }

    _pushParticle(kind, x, y, vx, vy, size, growth, maxLife, color) {
      if (this.particles.length >= 220) {
        const recycled = this.particles[0];
        this.particles[0] = this.particles[this.particles.length - 1];
        this.particles.pop();
        if (this._pool.length < 240) this._pool.push(recycled);
      }
      const p = this._pool.length > 0 ? this._pool.pop() : {};
      p.kind = kind;
      p.x = x;
      p.y = y;
      p.vx = vx;
      p.vy = vy;
      p.size = size;
      p.growth = growth;
      p.life = 0;
      p.maxLife = maxLife;
      p.color = color;
      this.particles.push(p);
    }

    spawnSteam(x, y, vx = 0, vy = -120, size = 10) {
      this._pushParticle(
        'steam',
        x,
        y,
        vx + MathUtils.randRange(-28, 28),
        vy + MathUtils.randRange(-35, 15),
        size * MathUtils.randRange(0.75, 1.3),
        MathUtils.randRange(18, 34),
        MathUtils.randRange(0.55, 1.05),
        '#dde6ef'
      );
    }

    spawnSpark(x, y, color = '#ffd166', count = 1) {
      for (let i = 0; i < count; i++) {
        const angle = MathUtils.randRange(0, Math.PI * 2);
        const speed = MathUtils.randRange(70, 230);
        this._pushParticle(
          'spark',
          x,
          y,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed - 40,
          MathUtils.randRange(2, 4.2),
          0,
          MathUtils.randRange(0.25, 0.55),
          color
        );
      }
    }

    spawnBubble(x, y, color = '#ffbe55') {
      this._pushParticle(
        'bubble',
        x,
        y,
        MathUtils.randRange(-12, 12),
        MathUtils.randRange(-48, -22),
        MathUtils.randRange(3, 6.5),
        -1.5,
        MathUtils.randRange(0.5, 0.95),
        color
      );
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
          const lastIdx = this.particles.length - 1;
          if (i !== lastIdx) this.particles[i] = this.particles[lastIdx];
          this.particles.pop();
          if (this._pool.length < 240) this._pool.push(p);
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
          const lastIdx = this.texts.length - 1;
          if (i !== lastIdx) this.texts[i] = this.texts[lastIdx];
          this.texts.pop();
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
      this.pointer = { x: 0, y: 0, down: false, clicked: false, type: 'mouse' };
      this.justPressedKeys = new Set();
      this.touchMoveTarget = null;

      // Logical stage transform (updated by resize)
      this.transform = { scale: 1, offsetX: 0, offsetY: 0 };

      this._bindEvents();
    }

    setTransform(scale, offsetX, offsetY) {
      this.transform.scale = scale;
      this.transform.offsetX = offsetX;
      this.transform.offsetY = offsetY;
    }

    clearTouchTarget() {
      this.touchMoveTarget = null;
    }

    _toLogical(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const scale = Math.max(0.01, this.transform.scale || 1);
      const x = (clientX - rect.left - this.transform.offsetX) / scale;
      const y = (clientY - rect.top - this.transform.offsetY) / scale;
      return { x, y };
    }

    _bindEvents() {
      window.addEventListener('keydown', (e) => {
        this.sound.unlock();
        const code = e.code;
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Backspace'].includes(code)) {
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
        this.touchMoveTarget = null;
      });

      const unlockHandler = () => this.sound.unlock();
      window.addEventListener('pointerdown', unlockHandler, { passive: true });
      window.addEventListener('touchend', unlockHandler, { passive: true });

      this.canvas.addEventListener('pointerdown', (e) => {
        this.sound.unlock();
        const pos = this._toLogical(e.clientX, e.clientY);
        this.pointer.x = pos.x;
        this.pointer.y = pos.y;
        this.pointer.down = true;
        this.pointer.clicked = true;
        this.pointer.type = e.pointerType || 'mouse';
      });

      window.addEventListener('pointermove', (e) => {
        const pos = this._toLogical(e.clientX, e.clientY);
        this.pointer.x = pos.x;
        this.pointer.y = pos.y;
        if (this.pointer.down && e.pointerType === 'touch' && pos.x >= 24 && pos.x <= 740 && pos.y >= 458 && pos.y <= 558) {
          this.touchMoveTarget = { x: pos.x, y: pos.y };
        }
      });

      const clearPointer = () => {
        this.pointer.down = false;
      };
      window.addEventListener('pointerup', clearPointer);
      window.addEventListener('pointercancel', clearPointer);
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

    getMovementVector(player = null) {
      let dx = 0;
      let dy = 0;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy += 1;

      if (dx !== 0 || dy !== 0) {
        this.touchMoveTarget = null;
        if (dx !== 0 && dy !== 0) {
          const inv = 1 / Math.SQRT2;
          dx *= inv;
          dy *= inv;
        }
        return { dx, dy };
      }

      if (player && this.touchMoveTarget) {
        const tx = this.touchMoveTarget.x - player.x;
        const ty = this.touchMoveTarget.y - player.y;
        const dist = Math.hypot(tx, ty);
        if (dist <= 6) {
          this.touchMoveTarget = null;
          return { dx: 0, dy: 0 };
        }
        return { dx: tx / dist, dy: ty / dist };
      }

      return { dx: 0, dy: 0 };
    }

    isHoldingBellows(player = null) {
      const nearBellows = player && player.x < 245;
      const key =
        this.keys.has('KeyQ') ||
        (nearBellows && this.keys.has('KeyE'));
      const ptr =
        this.pointer.down &&
        MathUtils.pointInRect(this.pointer.x, this.pointer.y, CONFIG.CONTROLS.bellows);
      return key || ptr;
    }

    isHoldingVent() {
      const key = this.keys.has('Space');
      const ptr =
        this.pointer.down &&
        MathUtils.pointInRect(this.pointer.x, this.pointer.y, CONFIG.CONTROLS.vent);
      return key || ptr;
    }

    getManometerTrimInput() {
      let dir = 0;
      if (this.keys.has('KeyX') || this.keys.has('KeyL')) dir += 1;
      if (this.keys.has('KeyZ') || this.keys.has('KeyJ')) dir -= 1;
      if (this.pointer.down) {
        if (MathUtils.pointInRect(this.pointer.x, this.pointer.y, CONFIG.CONTROLS.trimUp)) dir += 1;
        if (MathUtils.pointInRect(this.pointer.x, this.pointer.y, CONFIG.CONTROLS.trimDown)) dir -= 1;
      }
      return MathUtils.clamp(dir, -1, 1);
    }
  }

  /* ============================================================================
   * 5B. PLAYABLE INDUSTRIAL MAINTENANCE WORKER CHARACTER
   * ========================================================================== */
  class WorkerPlayer {
    constructor() {
      this.reset();
    }

    reset() {
      this.x = CONFIG.PLAYER.START_X;
      this.y = CONFIG.PLAYER.START_Y;
      this.vx = 0;
      this.vy = 0;
      this.facing = -1; // -1 = left (toward crucible), 1 = right
      this.state = 'idle'; // 'idle' | 'walking'
      this.animTime = 0;
      this.walkCycle = 0;
      this.speedRatio = 0;
      this.workTimer = 0;
      this.lastCollisionHits = [];
      this._stepDustCooldown = 0;
    }

    getBounds() {
      const w = CONFIG.PLAYER.FOOT_WIDTH;
      const h = CONFIG.PLAYER.FOOT_HEIGHT;
      return {
        x: this.x - w * 0.5,
        y: this.y - h,
        w,
        h,
      };
    }

    getSpriteBounds() {
      const w = CONFIG.PLAYER.SPRITE_WIDTH;
      const h = CONFIG.PLAYER.SPRITE_HEIGHT;
      return {
        x: this.x - w * 0.5,
        y: this.y - h,
        w,
        h,
      };
    }

    triggerWorkAction(targetX = null) {
      if (targetX !== null && Math.abs(targetX - this.x) > 4) {
        this.facing = targetX >= this.x ? 1 : -1;
      }
      this.workTimer = 0.28;
    }

    update(dt, input, particles, colliders = [], canMove = true) {
      this.animTime += dt;
      this.workTimer = Math.max(0, this.workTimer - dt);
      this._stepDustCooldown = Math.max(0, this._stepDustCooldown - dt);

      const move = canMove ? input.getMovementVector(this) : { dx: 0, dy: 0 };

      if (move.dx !== 0) {
        this.facing = move.dx > 0 ? 1 : -1;
        this.vx += move.dx * CONFIG.PLAYER.ACCEL * dt;
      } else {
        this.vx = MathUtils.lerp(this.vx, 0, Math.min(1, dt * CONFIG.PLAYER.FRICTION));
      }

      if (move.dy !== 0) {
        this.vy += move.dy * CONFIG.PLAYER.ACCEL * dt;
      } else {
        this.vy = MathUtils.lerp(this.vy, 0, Math.min(1, dt * CONFIG.PLAYER.FRICTION));
      }

      // Clamp total velocity magnitude to MAX_SPEED
      const speed = Math.hypot(this.vx, this.vy);
      if (speed > CONFIG.PLAYER.MAX_SPEED) {
        const scale = CONFIG.PLAYER.MAX_SPEED / speed;
        this.vx *= scale;
        this.vy *= scale;
      }

      // Snap tiny residual drift cleanly to zero
      if (Math.abs(this.vx) < 2 && move.dx === 0) this.vx = 0;
      if (Math.abs(this.vy) < 2 && move.dy === 0) this.vy = 0;

      // Resolve AABB collisions against walls, platforms, tanks, machinery, and obstacles
      const collisionResult = CollisionSystem.resolveMovement(
        this,
        this.vx * dt,
        this.vy * dt,
        colliders
      );
      this.lastCollisionHits = collisionResult.hits;

      // Hard outer single-screen foundry bounds safety clamp
      this.x = MathUtils.clamp(this.x, CONFIG.PLAYER.MIN_X, CONFIG.PLAYER.MAX_X);
      this.y = MathUtils.clamp(this.y, CONFIG.PLAYER.MIN_Y, CONFIG.PLAYER.MAX_Y);

      const finalSpeed = Math.hypot(this.vx, this.vy);
      this.speedRatio = MathUtils.clamp(finalSpeed / CONFIG.PLAYER.MAX_SPEED, 0, 1);

      if (this.speedRatio > 0.08) {
        this.state = 'walking';
        this.walkCycle += dt * (7.5 + this.speedRatio * 5.5);

        if (particles && this._stepDustCooldown <= 0 && this.speedRatio > 0.45) {
          particles.spawnSteam(this.x - this.facing * 6, this.y - 2, -this.vx * 0.15, -18, 3.5);
          this._stepDustCooldown = 0.22;
        }
      } else {
        this.state = 'idle';
        // Smoothly settle walk phase toward neutral stance
        this.walkCycle = MathUtils.lerp(this.walkCycle, Math.round(this.walkCycle / Math.PI) * Math.PI, Math.min(1, dt * 10));
      }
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
      this.balanceTrimKpa = 0;
      this.leftHeightMm = 612.5;
      this.rightHeightMm = 387.5;
      this.heightDiffMm = -225;
      this.deltaP = (this.heightDiffMm * CONFIG.SLAG_RHO * CONFIG.GRAVITY) / 1000000;
      this.pressureState = 'SAFE'; // 'SAFE' | 'WARNING' | 'CRITICAL'
    }

    zeroTrim() {
      this.balanceTrimKpa = 0;
    }

    evaluatePressureState(rawPressure, targetCenter, bandWidth, inZone) {
      const peakP = Math.max(rawPressure, this.mercuryKpa);
      const deviation = Math.abs(this.mercuryKpa - targetCenter);

      if (
        peakP >= CONFIG.REDLINE_KPA ||
        this.mercuryKpa <= CONFIG.STALL_KPA ||
        deviation > bandWidth * 1.45
      ) {
        this.pressureState = 'CRITICAL';
      } else if (
        !inZone ||
        peakP >= CONFIG.WARNING_HIGH_KPA ||
        this.mercuryKpa <= CONFIG.WARNING_LOW_KPA
      ) {
        this.pressureState = 'WARNING';
      } else {
        this.pressureState = 'SAFE';
      }
      return this.pressureState;
    }

    update(dt, truePressure, trimDir = 0) {
      if (trimDir !== 0) {
        this.balanceTrimKpa = MathUtils.clamp(
          this.balanceTrimKpa + trimDir * 28 * dt,
          -25,
          25
        );
      }

      const effectiveTarget = MathUtils.clamp(
        truePressure + this.balanceTrimKpa,
        CONFIG.PRESSURE_MIN,
        CONFIG.PRESSURE_MAX
      );

      // Damped harmonic oscillator tracking molten-slag column equilibrium
      const diff = effectiveTarget - this.mercuryKpa;
      const accel =
        CONFIG.MERCURY_STIFFNESS * diff -
        CONFIG.MERCURY_DAMPING * this.velocity;

      this.velocity += accel * dt;
      this.mercuryKpa = MathUtils.clamp(
        this.mercuryKpa + this.velocity * dt,
        CONFIG.PRESSURE_MIN,
        CONFIG.PRESSURE_MAX
      );

      // Derive physical liquid column heights (mm) from fluid displacement
      const frac = MathUtils.clamp(this.mercuryKpa / CONFIG.PRESSURE_MAX, 0, 1);
      this.rightHeightMm = MathUtils.lerp(CONFIG.COLUMN_MIN_MM, CONFIG.COLUMN_MAX_MM, frac);
      this.leftHeightMm = CONFIG.COLUMN_TOTAL_MM - this.rightHeightMm;
      this.heightDiffMm = this.rightHeightMm - this.leftHeightMm;

      // Hydrostatic pressure difference: ΔP (kPa) = ρ * g * Δh / 1000 (where Δh in m = heightDiffMm / 1000)
      this.deltaP = (this.heightDiffMm * CONFIG.SLAG_RHO * CONFIG.GRAVITY) / 1000000;

      // Analog Bourdon gauge needle reacts fast to raw manifold pressure
      this.dialKpa = MathUtils.lerp(this.dialKpa, truePressure, Math.min(1, dt * 14));
      this.sloshWave = MathUtils.lerp(this.sloshWave, this.velocity * 0.25, Math.min(1, dt * 10));
    }
  }

  /* ============================================================================
   * 6A. INTERCONNECTED INDUSTRIAL PRESSURE TANK NETWORK
   * ========================================================================== */
  class TankNetwork {
    constructor() {
      this.reset();
    }

    _makeTank(spec) {
      return {
        label: spec.label,
        pressure: spec.initial,
        safeMin: spec.safeMin,
        safeMax: spec.safeMax,
        capacity: spec.capacity || 1.0,
        criticalHigh: spec.safeMax + 10,
        criticalTimer: 0,
        blowoutRisk: 0,
        enabled: true,
        state: 'SAFE',
        active: false,
      };
    }

    reset(levelIndex = 0) {
      this.tanks = {
        blastTank: this._makeTank(CONFIG.TANKS.blastTank),
        condenserN2: this._makeTank(CONFIG.TANKS.condenserN2),
        condenserHg: this._makeTank(CONFIG.TANKS.condenserHg),
        reserveTank: this._makeTank(CONFIG.TANKS.reserveTank),
      };
      this.starterMode = levelIndex === 0;
      this.activeTankKeys = this.starterMode
        ? ['blastTank', 'condenserN2']
        : ['blastTank', 'condenserN2', 'condenserHg', 'reserveTank'];
      this.valves = { v1: false, v2: false, v3: false, v4: false };
      this.edgeFlows = { v1: 0, v2: 0, v3: 0, v4: 0 };
      this.auxTaps = [
        { id: 'v1', short: 'B↔N2', left: 'blastTank', right: 'condenserN2', leftTag: 'B', rightTag: 'N2' },
        { id: 'v2', short: 'N2↔HG', left: 'condenserN2', right: 'condenserHg', leftTag: 'N2', rightTag: 'HG' },
        { id: 'v3', short: 'HG↔R', left: 'condenserHg', right: 'reserveTank', leftTag: 'HG', rightTag: 'R' },
        { id: 'v4', short: 'R↔B', left: 'reserveTank', right: 'blastTank', leftTag: 'R', rightTag: 'B' },
      ];
      this.auxTapIndex = 0;
      this.siphonMode = false;
      this.auxLeftKpa = 66;
      this.auxRightKpa = 38;
      this.auxDeltaP = -28;
      this.transferFlow = 0;
      this.tankSpread = 0;
      this.allSafe = true;
      this.manometerCouplingKpa = 0;
      this.criticalTank = null;
      this.maxBlowoutRisk = 0;
      this.blowoutTriggered = null;
      this.initForLevel(levelIndex);
    }

    initForLevel(levelIndex = 0) {
      this.starterMode = levelIndex === 0;
      this.activeTankKeys = this.starterMode
        ? ['blastTank', 'condenserN2']
        : ['blastTank', 'condenserN2', 'condenserHg', 'reserveTank'];

      const presets = CONFIG.LEVEL_TANKS;
      const idx = Math.min(levelIndex, presets.length - 1);
      const base = presets[idx];
      const swing = Math.min(8, Math.max(0, levelIndex - (presets.length - 1)) * 2);

      this.tanks.blastTank.pressure = MathUtils.clamp(base.blastTank + (levelIndex % 2 === 0 ? swing : -swing), 12, 108);
      this.tanks.condenserN2.pressure = MathUtils.clamp(base.condenserN2 - (levelIndex % 2 === 0 ? swing : -swing), 12, 108);
      this.tanks.condenserHg.pressure = MathUtils.clamp(base.condenserHg + swing * 0.5, 12, 108);
      this.tanks.reserveTank.pressure = MathUtils.clamp(base.reserveTank - swing * 0.5, 12, 108);

      this.tanks.blastTank.enabled = true;
      this.tanks.condenserN2.enabled = true;
      this.tanks.condenserHg.enabled = !this.starterMode;
      this.tanks.reserveTank.enabled = !this.starterMode;

      for (const tank of Object.values(this.tanks)) {
        tank.criticalTimer = 0;
        tank.blowoutRisk = 0;
      }
      this.criticalTank = null;
      this.maxBlowoutRisk = 0;
      this.blowoutTriggered = null;
      this.valves.v1 = false;
      this.valves.v2 = false;
      this.valves.v3 = false;
      this.valves.v4 = false;
      this.edgeFlows = { v1: 0, v2: 0, v3: 0, v4: 0 };
      if (this.starterMode) {
        this.auxTapIndex = 0;
        this.siphonMode = false;
      }
      this.transferFlow = 0;
      this._recomputeMetrics();
    }

    get currentAuxTap() {
      return this.auxTaps[this.starterMode ? 0 : this.auxTapIndex];
    }

    cycleAuxTap() {
      if (this.starterMode) return this.currentAuxTap;
      this.auxTapIndex = (this.auxTapIndex + 1) % this.auxTaps.length;
      this._recomputeMetrics();
      return this.currentAuxTap;
    }

    toggleSiphonMode() {
      if (this.starterMode) return false;
      this.siphonMode = !this.siphonMode;
      return this.siphonMode;
    }

    toggleValve(valveId) {
      if (this.starterMode && valveId !== 'v1') {
        return false;
      }
      if (Object.prototype.hasOwnProperty.call(this.valves, valveId)) {
        this.valves[valveId] = !this.valves[valveId];
        return this.valves[valveId];
      }
      return false;
    }

    _recomputeMetrics() {
      let minP = Infinity;
      let maxP = -Infinity;
      let safe = true;
      for (const key of this.activeTankKeys) {
        const tank = this.tanks[key];
        this._classifyTank(tank);
        if (tank.pressure < minP) minP = tank.pressure;
        if (tank.pressure > maxP) maxP = tank.pressure;
        if (tank.state !== 'SAFE') safe = false;
      }
      for (const tank of Object.values(this.tanks)) {
        if (!tank.enabled) {
          tank.state = 'SAFE';
        }
      }
      this.tankSpread = maxP - minP;
      this.allSafe = safe;
      if (this.auxTaps) {
        const tap = this.currentAuxTap;
        this.auxLeftKpa = this.tanks[tap.left].pressure;
        this.auxRightKpa = this.tanks[tap.right].pressure;
        this.auxDeltaP = this.auxRightKpa - this.auxLeftKpa;
      }
    }

    _classifyTank(tank) {
      if (tank.pressure >= tank.safeMin && tank.pressure <= tank.safeMax) {
        tank.state = 'SAFE';
      } else if (
        tank.pressure >= tank.safeMin - 10 &&
        tank.pressure <= tank.safeMax + 10
      ) {
        tank.state = 'WARNING';
      } else {
        tank.state = 'CRITICAL';
      }
    }

    onMechanismImpulse(kind, deltaKpa) {
      if (kind === 'leakSeal') {
        this.tanks.condenserN2.pressure = MathUtils.clamp(this.tanks.condenserN2.pressure + deltaKpa * 0.5, 5, 118);
        this.tanks.condenserHg.pressure = MathUtils.clamp(this.tanks.condenserHg.pressure + deltaKpa * 0.35, 5, 118);
      } else if (kind === 'batchCast') {
        this.tanks.reserveTank.pressure = MathUtils.clamp(this.tanks.reserveTank.pressure + deltaKpa, 5, 118);
      } else if (kind === 'zeroTrim') {
        this.transferFlow = 0;
      }
      this._recomputeMetrics();
    }

    update(dt, { manifoldPressure, manometerKpa, balanceTrimKpa, bellowsPower, ventOpen, trimDir, activeLeaks }) {
      const { blastTank, condenserN2, condenserHg, reserveTank } = this.tanks;

      // 1. Mechanism-driven pressure injection / venting
      // Bellows injects air pressure into BLAST-01; Relief Vent bleeds manifold/reserve load
      blastTank.pressure += (bellowsPower * 18 - ventOpen * 10) * dt;
      blastTank.active = bellowsPower > 0.15 || this.valves.v1;

      if (ventOpen > 0.15) {
        // Venting relieves high manifold/N2/HG pressure and temporarily warms Reserve Tank
        condenserN2.pressure -= ventOpen * 11 * dt;
        condenserHg.pressure -= ventOpen * 11 * dt;
        reserveTank.pressure += (bellowsPower > 0.15 ? 4 : -8) * ventOpen * dt;
      } else {
        // Gentle thermal coupling to manifold only when not balanced
        const thermalDrift = (manifoldPressure - 55) * 0.04;
        condenserHg.pressure += thermalDrift * dt;
      }

      // 2. Coupled Tank-Network Transfer across OPEN Valves (V1, V2, V3, V4)
      // Opening valves WITHOUT engaging Manometer Trim (|trim| < 2) yields zero solving flow.
      const trimActive = Math.abs(balanceTrimKpa) >= 2.0;
      const pumpRate = trimActive ? (balanceTrimKpa / 25) * 18.5 : 0;
      this.transferFlow = pumpRate;
      this.edgeFlows = { v1: 0, v2: 0, v3: 0, v4: 0 };

      if (this.starterMode) {
        if (this.valves.v1 && trimActive) {
          const flow = pumpRate * dt;
          if (flow > 0) {
            const actual = Math.min(
              flow,
              Math.max(0, (blastTank.pressure - 8) * blastTank.capacity)
            );
            blastTank.pressure -= actual / blastTank.capacity;
            condenserN2.pressure += actual / condenserN2.capacity;
          } else if (flow < 0) {
            const actual = Math.min(
              -flow,
              Math.max(0, (condenserN2.pressure - 8) * condenserN2.capacity)
            );
            condenserN2.pressure -= actual / condenserN2.capacity;
            blastTank.pressure += actual / blastTank.capacity;
          }
          this.edgeFlows.v1 = pumpRate;
        }
        condenserHg.pressure = 52;
        reserveTank.pressure = 52;
      } else {
        // Level 2+: 4-node ring topology with volume-capacity conservation & Siphon Bridge mode
        const edges = [
          ['v1', blastTank, condenserN2],
          ['v2', condenserN2, condenserHg],
          ['v3', condenserHg, reserveTank],
          ['v4', reserveTank, blastTank],
        ];
        const tapId = this.currentAuxTap.id;
        const openCount = edges.reduce((acc, [id]) => acc + (this.valves[id] ? 1 : 0), 0);
        const ripple = Math.sin(performance.now() * 0.008) * 3.5;

        for (const [id, leftTank, rightTank] of edges) {
          if (!this.valves[id]) continue;
          if (!trimActive) {
            // Anti-cheese: leaving 3+ valves open without Manometer trim produces unstable ripple only
            if (openCount >= 3) {
              const osc = ripple * dt;
              leftTank.pressure += osc / leftTank.capacity;
              rightTank.pressure -= osc / rightTank.capacity;
              this.edgeFlows[id] = ripple;
            }
            continue;
          }

          let rate;
          if (this.siphonMode) {
            // Siphon Bridge Mode [G]: equalizes coupled nodes toward shared equilibrium (weighted by capacity)
            // plus tapped Aux-Bridge priority boost (1.55x) on the selected node pair
            const gain = (0.45 + (Math.abs(balanceTrimKpa) / 25) * 0.55) * (id === tapId ? 1.55 : 1.0);
            rate = (leftTank.pressure - rightTank.pressure) * gain + pumpRate * 0.16;
          } else {
            // Direct Pump Mode: Manometer Trim pumps around open ring + gentle differential coupling
            const diffCoupling = (leftTank.pressure - rightTank.pressure) * 0.14;
            const tapBoost = id === tapId ? 1.2 : 1.0;
            rate = (pumpRate + diffCoupling) * tapBoost;
          }

          const dq = rate * dt;
          if (dq > 0) {
            const actual = Math.min(dq, Math.max(0, (leftTank.pressure - 8) * leftTank.capacity));
            leftTank.pressure -= actual / leftTank.capacity;
            rightTank.pressure += actual / rightTank.capacity;
          } else if (dq < 0) {
            const actual = Math.min(-dq, Math.max(0, (rightTank.pressure - 8) * rightTank.capacity));
            rightTank.pressure -= actual / rightTank.capacity;
            leftTank.pressure += actual / leftTank.capacity;
          }
          this.edgeFlows[id] = rate;
        }
      }

      // Active leak bleed across unsealed manifold
      if (activeLeaks > 0) {
        condenserN2.pressure -= activeLeaks * 2.4 * dt;
        if (!this.starterMode) {
          condenserHg.pressure -= activeLeaks * 2.8 * dt;
        }
      }

      condenserN2.active = this.valves.v1 || (!this.starterMode && (this.valves.v2 || trimDir < 0));
      condenserHg.active = !this.starterMode && (this.valves.v2 || this.valves.v3 || trimDir > 0);
      reserveTank.active = !this.starterMode && (this.valves.v3 || this.valves.v4 || ventOpen > 0.15);

      // 3. Clamp, classify active tanks, update critical blowout timers & recovery
      let worstTank = null;
      let worstRisk = 0;
      this.blowoutTriggered = null;

      for (const key of this.activeTankKeys) {
        const tank = this.tanks[key];
        tank.pressure = MathUtils.clamp(tank.pressure, 5, 118);
        if (tank.pressure > tank.criticalHigh) {
          tank.criticalTimer += dt;
        } else {
          // Fair recovery when pressure drops back below critical ceiling
          tank.criticalTimer = Math.max(0, tank.criticalTimer - dt * CONFIG.BLOWOUT_RECOVERY_RATE);
        }
        tank.blowoutRisk = MathUtils.clamp(tank.criticalTimer / CONFIG.BLOWOUT_THRESHOLD_SEC, 0, 1);
        if (tank.blowoutRisk > worstRisk) {
          worstRisk = tank.blowoutRisk;
          worstTank = tank;
        }
        if (tank.criticalTimer >= CONFIG.BLOWOUT_THRESHOLD_SEC && !this.blowoutTriggered) {
          this.blowoutTriggered = tank;
        }
      }
      this.criticalTank = worstRisk > 0 ? worstTank : null;
      this.maxBlowoutRisk = worstRisk;
      this._recomputeMetrics();

      // 4. Net tank-network pressure feedback into the U-Tube Manometer
      const avgSupport = this.starterMode
        ? (blastTank.pressure + condenserN2.pressure) * 0.5
        : (blastTank.pressure + condenserHg.pressure + condenserN2.pressure) / 3;
      this.manometerCouplingKpa = MathUtils.clamp((avgSupport - 54) * 0.2, -8, 10);
    }
  }

  /* ============================================================================
   * 6B. CENTRALIZED GAME STATE MANAGER
   * ========================================================================== */
  const GameStateManager = {
    initGameState(bestScore = 0) {
      return {
        currentLevel: 1,
        playerPosition: {
          x: CONFIG.PLAYER.START_X,
          y: CONFIG.PLAYER.START_Y,
          vx: 0,
          vy: 0,
          facing: -1,
          state: 'idle',
        },
        pressureValues: {
          current: 46,
          mercury: 45,
          dial: 45,
          balanceTrim: 0,
          leftHeightMm: 612.5,
          rightHeightMm: 387.5,
          heightDiffMm: -225,
          deltaP: -15,
          pressureState: 'SAFE',
          targetCenter: 50,
          bandMin: 39,
          bandMax: 61,
          peak: 46,
          temperature: 680,
        },
        tankStates: {
          blastTank: { pressure: 66, safeMin: 35, safeMax: 85, state: 'SAFE', active: false, enabled: true },
          condenserN2: { pressure: 38, safeMin: 40, safeMax: 82, state: 'SAFE', active: false, enabled: true },
          condenserHg: { pressure: 52, safeMin: 28, safeMax: 88, state: 'SAFE', active: false, enabled: false },
          reserveTank: { pressure: 52, safeMin: 30, safeMax: 78, state: 'SAFE', active: false, enabled: false },
        },
        activationCount: {
          manometer: 0,
          bellows: 0,
          vent: 0,
          leakSeals: 0,
          valves: 0,
          conveyorReversals: 0,
          total: 0,
        },
        conveyorDirections: {
          upperFeed: 1,
          lowerOutput: 1,
          frontShuttle: 0,
          upperSpeed: 36,
          lowerSpeed: 28,
          upperOffset: 0,
          lowerOffset: 0,
          shuttleOffset: 0,
          cartX: 520,
          shuttleCartX: 350,
          shuttleActive: false,
          activationsToReverse: 3,
        },
        coolingTimers: {
          ventCooldown: 0,
          slagQuench: 0,
          leakSpawn: 8,
          reagentDrop: 3.2,
          nextCrustCountdown: 0,
          activeCrustCount: 0,
          slagChannelTemp: 1080,
        },
        score: {
          current: 0,
          best: Math.floor(bestScore),
          multiplier: 1,
          accuracyPct: 100,
          lastLevelBonus: 0,
          lastGrade: '-',
          highestLevel: 1,
        },
        gameStatus: 'TITLE',
        levelProgress: {
          assay: 0,
          integrity: 100,
          batchesCompleted: 0,
          batchName: CONFIG.BATCHES[0].name,
          inZone: false,
          inCore: false,
          tankSpread: 46,
          allTanksSafe: false,
          puzzleReady: false,
          levelElapsed: 0,
          parTime: CONFIG.BATCHES[0].parTime,
          accuracyPct: 100,
          auxTap: 'B↔N2',
          auxLeftKpa: 66,
          auxRightKpa: 38,
          auxDeltaP: -28,
          siphonMode: false,
          valves: { v1: false, v2: false, v3: false, v4: false },
        },
      };
    },

    resetGameState(stateObj, player, bestScore = 0, nextStatus = 'TITLE') {
      const fresh = GameStateManager.initGameState(bestScore);
      fresh.gameStatus = nextStatus;
      if (player) {
        fresh.playerPosition.x = player.x;
        fresh.playerPosition.y = player.y;
        fresh.playerPosition.vx = player.vx;
        fresh.playerPosition.vy = player.vy;
        fresh.playerPosition.facing = player.facing;
        fresh.playerPosition.state = player.state;
      }
      Object.assign(stateObj, fresh);
      return stateObj;
    },

    updateGameState(stateObj, sim, dt) {
      const isVictory = sim.state === 'VICTORY';
      const batch = isVictory
        ? CONFIG.BATCHES[CONFIG.BATCHES.length - 1]
        : sim.currentBatch;
      const halfBand = batch.bandWidth * 0.5;

      stateObj.currentLevel = isVictory
        ? CONFIG.BATCHES.length
        : sim.batchesCompleted + 1;
      stateObj.gameStatus = sim.state;

      stateObj.playerPosition.x = sim.player.x;
      stateObj.playerPosition.y = sim.player.y;
      stateObj.playerPosition.vx = sim.player.vx;
      stateObj.playerPosition.vy = sim.player.vy;
      stateObj.playerPosition.facing = sim.player.facing;
      stateObj.playerPosition.state = sim.player.state;

      stateObj.pressureValues.current = sim.pressure;
      stateObj.pressureValues.mercury = sim.manometer.mercuryKpa;
      stateObj.pressureValues.dial = sim.manometer.dialKpa;
      stateObj.pressureValues.balanceTrim = sim.manometer.balanceTrimKpa;
      stateObj.pressureValues.leftHeightMm = sim.manometer.leftHeightMm;
      stateObj.pressureValues.rightHeightMm = sim.manometer.rightHeightMm;
      stateObj.pressureValues.heightDiffMm = sim.manometer.heightDiffMm;
      stateObj.pressureValues.deltaP = sim.manometer.deltaP;
      stateObj.pressureValues.pressureState = sim.manometer.pressureState;
      stateObj.pressureValues.targetCenter = sim.targetCenter;
      stateObj.pressureValues.bandMin = sim.targetCenter - halfBand;
      stateObj.pressureValues.bandMax = sim.targetCenter + halfBand;
      stateObj.pressureValues.peak = sim.peakPressure;
      stateObj.pressureValues.temperature = sim.temperature;

      for (const key of ['blastTank', 'condenserN2', 'condenserHg', 'reserveTank']) {
        const src = sim.tankNetwork.tanks[key];
        const dst = stateObj.tankStates[key];
        dst.pressure = src.pressure;
        dst.safeMin = src.safeMin;
        dst.safeMax = src.safeMax;
        dst.criticalHigh = src.criticalHigh;
        dst.criticalTimer = src.criticalTimer;
        dst.blowoutRisk = src.blowoutRisk;
        dst.state = src.state;
        dst.active = src.active;
        dst.enabled = src.enabled;
      }

      // Cooling & process timers
      if (sim.ventOpen > 0.2) {
        stateObj.coolingTimers.ventCooldown = Math.min(3.0, stateObj.coolingTimers.ventCooldown + dt);
      } else {
        stateObj.coolingTimers.ventCooldown = Math.max(0, stateObj.coolingTimers.ventCooldown - dt * 1.2);
      }
      stateObj.coolingTimers.slagQuench = Math.max(0, stateObj.coolingTimers.slagQuench - dt);
      stateObj.coolingTimers.leakSpawn = Math.max(0, sim.leakSpawnCooldown);
      stateObj.coolingTimers.reagentDrop = Math.max(0, sim.reagentTimer);
      let minCrustCd = Infinity;
      let crustCount = 0;
      let minTemp = 1080;
      for (const ch of sim.slagChannels) {
        if (ch.phase === 'COOLING') {
          if (ch.countdown < minCrustCd) minCrustCd = ch.countdown;
          if (ch.tempC < minTemp) minTemp = ch.tempC;
        } else if (ch.phase === 'CRUST') {
          crustCount += 1;
          if (ch.tempC < minTemp) minTemp = ch.tempC;
        }
      }
      stateObj.coolingTimers.nextCrustCountdown = minCrustCd === Infinity ? 0 : minCrustCd;
      stateObj.coolingTimers.activeCrustCount = crustCount;
      stateObj.coolingTimers.slagChannelTemp = minTemp;

      // Conveyor directions, smooth integrated offsets, & reversal countdown
      stateObj.conveyorDirections.upperFeed = sim.state === 'PAUSED' ? 0 : sim.conveyorDirection;
      stateObj.conveyorDirections.lowerOutput = sim.state === 'PAUSED' ? 0 : sim.conveyorDirection;
      stateObj.conveyorDirections.frontShuttle = sim.state === 'PAUSED'
        ? 0
        : (sim.batchIndex >= 2 ? -sim.conveyorDirection : 0);
      stateObj.conveyorDirections.upperSpeed = 36 + Math.min(20, sim.batchesCompleted * 3);
      stateObj.conveyorDirections.lowerSpeed = sim.batchBannerTimer > 0 ? 54 : 28;
      stateObj.conveyorDirections.upperOffset = sim.upperConveyorOffset;
      stateObj.conveyorDirections.lowerOffset = sim.lowerConveyorOffset;
      stateObj.conveyorDirections.shuttleOffset = sim.shuttleConveyorOffset;
      stateObj.conveyorDirections.cartX = sim.conveyorCart.x;
      stateObj.conveyorDirections.shuttleCartX = sim.shuttleCart.x;
      stateObj.conveyorDirections.shuttleActive = sim.batchIndex >= 2;
      stateObj.conveyorDirections.activationsToReverse = 3 - (stateObj.activationCount.manometer % 3);

      // Score & progress
      stateObj.score.current = Math.floor(sim.score);
      stateObj.score.best = Math.floor(sim.bestScore);
      stateObj.score.multiplier = sim.inCore ? 2 : 1;
      stateObj.score.accuracyPct = sim.currentAccuracyPct;
      stateObj.score.lastLevelBonus = sim.lastPerformance ? sim.lastPerformance.totalBonus : 0;
      stateObj.score.lastGrade = sim.lastPerformance ? sim.lastPerformance.grade : '-';
      stateObj.score.highestLevel = sim.progress ? sim.progress.highestLevel : 1;

      stateObj.levelProgress.assay = sim.smeltProgress;
      stateObj.levelProgress.integrity = sim.integrity;
      stateObj.levelProgress.batchesCompleted = sim.batchesCompleted;
      stateObj.levelProgress.batchName = batch.name;
      stateObj.levelProgress.inZone = sim.inZone;
      stateObj.levelProgress.inCore = sim.inCore;
      stateObj.levelProgress.tankSpread = sim.tankNetwork.tankSpread;
      stateObj.levelProgress.allTanksSafe = sim.tankNetwork.allSafe;
      stateObj.levelProgress.puzzleReady = sim.puzzleReady;
      stateObj.levelProgress.levelElapsed = sim.levelElapsed;
      stateObj.levelProgress.parTime = batch.parTime || 65;
      stateObj.levelProgress.accuracyPct = sim.currentAccuracyPct;
      stateObj.levelProgress.auxTap = sim.tankNetwork.currentAuxTap.short;
      stateObj.levelProgress.auxLeftKpa = sim.tankNetwork.auxLeftKpa;
      stateObj.levelProgress.auxRightKpa = sim.tankNetwork.auxRightKpa;
      stateObj.levelProgress.auxDeltaP = sim.tankNetwork.auxDeltaP;
      stateObj.levelProgress.siphonMode = sim.tankNetwork.siphonMode;
      const vSrc = sim.tankNetwork.valves;
      const vDst = stateObj.levelProgress.valves;
      vDst.v1 = vSrc.v1;
      vDst.v2 = vSrc.v2;
      vDst.v3 = vSrc.v3;
      vDst.v4 = vSrc.v4;
    },
  };

  /* ============================================================================
   * 7. CRUCIBLE SIMULATION ENGINE
   * ========================================================================== */
  class CrucibleSim {
    constructor(particles, sound) {
      this.particles = particles;
      this.sound = sound;
      this.manometer = new ManometerModel();
      this.tankNetwork = new TankNetwork();
      this.player = new WorkerPlayer();
      this.colliders = CONFIG.FOUNDRY_COLLIDERS.map((c) =>
        CollisionSystem.createBox(c.x, c.y, c.w, c.h, c.kind, c.label)
      );
      this.conveyorCart = { x: 520, y: 481, w: 32, h: 14 };
      this.conveyorCartCollider = CollisionSystem.createBox(
        this.conveyorCart.x,
        this.conveyorCart.y,
        this.conveyorCart.w,
        this.conveyorCart.h,
        'obstacle',
        'CONVEYOR CART'
      );
      this.colliders.push(this.conveyorCartCollider);
      this.shuttleCart = { x: 350, y: 517, w: 32, h: 14 };
      this.shuttleCartCollider = CollisionSystem.createBox(
        this.shuttleCart.x,
        this.shuttleCart.y,
        this.shuttleCart.w,
        this.shuttleCart.h,
        'obstacle',
        'SHUTTLE CART'
      );
      this.shuttleCartCollider.active = false;
      this.colliders.push(this.shuttleCartCollider);
      this.slagChannels = CONFIG.SLAG_CHANNELS.map((slot) => {
        const box = CollisionSystem.createBox(slot.x, slot.y, slot.w, slot.h, 'obstacle', 'SLAG CRUST');
        box.active = false;
        this.colliders.push(box);
        return {
          id: slot.id,
          label: slot.label,
          x: slot.x,
          y: slot.y,
          w: slot.w,
          h: slot.h,
          phase: 'DORMANT',
          countdown: 0,
          maxCountdown: 10,
          crustTimer: 0,
          tempC: 1080,
          collider: box,
        };
      });
      this.showColliders = false;

      this.progress = this._loadProgress();
      this.bestScore = this.progress.bestScore;
      this.state = 'TITLE'; // 'TITLE' | 'PLAYING' | 'PAUSED' | 'GAME_OVER'
      this.menuPanel = 'MAIN'; // 'MAIN' | 'INSTRUCTIONS' | 'SOUND' | 'CREDITS'
      this.menuTransition = 1;
      this.menuFocusIndex = 0;
      this.pauseTransition = 0;
      this.pauseFocusIndex = 0;
      this.levelCompleteAnim = 0;
      this.levelCompleteFocusIndex = 0;
      this.victoryAnim = 0;
      this.victoryFocusIndex = 0;
      this.transitionAlpha = 0.65;
      this.time = 0;

      this._wasHoldingBellows = false;
      this._wasHoldingVent = false;
      this.gameState = this.initState();

      this.resetRun();
    }

    setMenuPanel(panel) {
      if (this.menuPanel === panel) return;
      this.menuPanel = panel;
      this.menuTransition = 0;
      this.sound.playMenuClick();
    }

    returnToMenu() {
      this.menuPanel = 'MAIN';
      this.menuTransition = 0;
      this.transitionAlpha = 0.85;
      this.sound.setContinuous(0, 0, 0, 0);
      this.sound.playMenuClick();
      this.resetRun();
      this.resetState('TITLE');
      this.updateState(0);
    }

    initState() {
      return GameStateManager.initGameState(this.bestScore);
    }

    resetState(nextStatus = 'TITLE') {
      this.state = nextStatus;
      this._wasHoldingBellows = false;
      this._wasHoldingVent = false;
      return GameStateManager.resetGameState(this.gameState, this.player, this.bestScore, nextStatus);
    }

    updateState(dt) {
      return GameStateManager.updateGameState(this.gameState, this, dt);
    }

    get currentAccuracyPct() {
      if (!this.accuracySamples) return 100;
      return Math.round(MathUtils.clamp((this.accuracySum / this.accuracySamples) * 100, 0, 100));
    }

    _recordActivation(type) {
      if (!this.gameState || !this.gameState.activationCount) return;
      if (Object.prototype.hasOwnProperty.call(this.gameState.activationCount, type)) {
        this.gameState.activationCount[type] += 1;
        this.gameState.activationCount.total += 1;

        if (type === 'manometer') {
          const stepMod = this.gameState.activationCount.manometer % 3;
          this.sound.playManometerActivate(stepMod, this.tankNetwork.siphonMode);
        }

        if (
          type === 'manometer' &&
          this.gameState.activationCount.manometer % 3 === 0
        ) {
          this.conveyorDirection *= -1;
          this.gameState.activationCount.conveyorReversals += 1;
          this.conveyorReversalFlash = 1.6;
          this.score += 30;
          this.sound.playConveyorReverse(this.conveyorDirection);
          const dirTag = this.conveyorDirection > 0 ? 'FWD >>' : 'REV <<';
          this.particles.spawnSpark(140, 140, '#4cc9f0', 10);
          this.particles.spawnSpark(604, 432, '#4cc9f0', 10);
          this.particles.spawnText(140, 118, `BELT ${dirTag}`, '#4cc9f0');
          this.particles.spawnText(604, 408, `BELT REVERSED (${dirTag}) +30`, '#4cc9f0');
          if (this.batchIndex >= 2) {
            const shuttleTag = this.conveyorDirection > 0 ? '<< REV' : 'FWD >>';
            this.particles.spawnSpark(302, 524, '#ffd166', 10);
            this.particles.spawnText(302, 506, `SHUTTLE ${shuttleTag}`, '#ffd166');
          }
        }
      }
    }

    _loadProgress() {
      let legacyBest = 0;
      try {
        legacyBest = Number(localStorage.getItem(CONFIG.STORAGE_KEY)) || 0;
      } catch (_) {
        legacyBest = 0;
      }

      const fallback = {
        bestScore: Math.max(0, Math.floor(legacyBest)),
        highestLevel: 1,
        totalClears: 0,
        bestAccuracyPct: 0,
        levelBest: {},
      };

      try {
        const raw = localStorage.getItem(CONFIG.PROGRESS_KEY);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return fallback;
        return {
          bestScore: Math.max(fallback.bestScore, Math.floor(Number(parsed.bestScore) || 0)),
          highestLevel: MathUtils.clamp(Math.floor(Number(parsed.highestLevel) || 1), 1, CONFIG.BATCHES.length),
          totalClears: Math.max(0, Math.floor(Number(parsed.totalClears) || 0)),
          bestAccuracyPct: MathUtils.clamp(Math.floor(Number(parsed.bestAccuracyPct) || 0), 0, 100),
          levelBest: parsed.levelBest && typeof parsed.levelBest === 'object' ? parsed.levelBest : {},
        };
      } catch (_) {
        return fallback;
      }
    }

    _saveProgress() {
      this.progress.bestScore = Math.max(this.progress.bestScore || 0, Math.floor(this.bestScore));
      this.bestScore = this.progress.bestScore;
      try {
        localStorage.setItem(CONFIG.STORAGE_KEY, String(Math.floor(this.bestScore)));
        localStorage.setItem(CONFIG.PROGRESS_KEY, JSON.stringify(this.progress));
      } catch (_) {
        // Ignore storage restrictions
      }
    }

    _loadBestScore() {
      return this._loadProgress().bestScore;
    }

    _saveBestScore() {
      this._saveProgress();
    }

    _captureLevelSnapshot() {
      const act = this.gameState && this.gameState.activationCount
        ? { ...this.gameState.activationCount }
        : { manometer: 0, bellows: 0, vent: 0, leakSeals: 0, valves: 0, conveyorReversals: 0, total: 0 };
      this._levelSnapshot = {
        batchIndex: this.batchIndex,
        batchesCompleted: this.batchesCompleted,
        endlessUnlocked: this.endlessUnlocked,
        score: this.score,
        peakPressure: this.peakPressure,
        conveyorDirection: this.conveyorDirection,
        lastPerformance: this.lastPerformance ? { ...this.lastPerformance } : null,
        activationCount: act,
      };
    }

    _evaluateLevelPerformance(clearedLevelNumber, batchSpec, isFinalClear) {
      const accuracyPct = this.currentAccuracyPct;
      const timeSec = Math.max(1, Math.round(this.levelElapsed));
      const parTime = batchSpec.parTime || 65;
      const levelActs = Math.max(
        0,
        this.gameState.activationCount.total - (this._levelSnapshot ? this._levelSnapshot.activationCount.total : 0)
      );

      const baseBonus = (isFinalClear ? 1150 : 300) + clearedLevelNumber * 150;
      const accuracyBonus = Math.round(accuracyPct * 3.5);
      const timeBonus = Math.max(0, Math.round((parTime - this.levelElapsed) * 8));
      const activationBonus = Math.min(240, levelActs * 8);
      const totalBonus = baseBonus + accuracyBonus + timeBonus + activationBonus;

      const timeRatioScore = MathUtils.clamp((parTime * 1.2 - this.levelElapsed) / (parTime * 0.7), 0, 1);
      const rating = accuracyPct * 0.62 + timeRatioScore * 23 + (this.integrity / 100) * 15;
      const grade = rating >= 88 ? 'S' : rating >= 74 ? 'A' : rating >= 58 ? 'B' : 'C';

      const prevBest = this.bestScore;
      this.score += totalBonus;
      const isNewBest = Math.floor(this.score) > prevBest;
      if (this.score > this.bestScore) {
        this.bestScore = Math.floor(this.score);
      }

      const prevLevelBest = this.progress.levelBest[clearedLevelNumber];
      const gradeRank = { S: 4, A: 3, B: 2, C: 1 };
      const bestGrade =
        prevLevelBest && (gradeRank[prevLevelBest.grade] || 0) > (gradeRank[grade] || 0)
          ? prevLevelBest.grade
          : grade;
      this.progress.levelBest[clearedLevelNumber] = {
        grade: bestGrade,
        accuracyPct: Math.max(prevLevelBest ? prevLevelBest.accuracyPct || 0 : 0, accuracyPct),
        bestTimeSec: prevLevelBest && prevLevelBest.bestTimeSec ? Math.min(prevLevelBest.bestTimeSec, timeSec) : timeSec,
        bestBonus: Math.max(prevLevelBest ? prevLevelBest.bestBonus || 0 : 0, totalBonus),
      };
      this.progress.totalClears = (this.progress.totalClears || 0) + 1;
      this.progress.highestLevel = Math.max(
        this.progress.highestLevel || 1,
        Math.min(CONFIG.BATCHES.length, isFinalClear ? CONFIG.BATCHES.length : clearedLevelNumber + 1)
      );
      this.progress.bestAccuracyPct = Math.max(this.progress.bestAccuracyPct || 0, accuracyPct);
      this._saveProgress();

      const perf = {
        level: clearedLevelNumber,
        grade,
        accuracyPct,
        timeSec,
        parTime,
        levelActs,
        baseBonus,
        accuracyBonus,
        timeBonus,
        activationBonus,
        totalBonus,
        isNewBest,
      };
      this.lastPerformance = perf;
      return perf;
    }

    _resetLevelEntities() {
      this.integrity = 100;
      this.smeltProgress = 0;

      this.pressure = 46;
      this.temperature = 680;
      this.bellowsPower = 0;
      this.ventOpen = 0;
      this.shake = 0;
      this._activeTrimDir = 0;

      this.targetCenter = 50;
      this.targetPhase = 0;
      this.inZone = false;
      this.inCore = false;
      this.puzzleReady = false;
      this._wasPuzzleReady = false;
      this.balancePulseTimer = 0;

      this.levelElapsed = 0;
      this.accuracySum = 0;
      this.accuracySamples = 0;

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
      this.batchBannerSubtext = '';
      this.statusLabel = 'STABLE';
      this.statusColor = '#7ae582';
      this.failureReason = '';
      this.blowoutTank = null;
      this.tutorialStep = this.batchIndex === 0 ? 1 : 4;
      this.tutorialMoveDist = 0;
      this.conveyorDirection = 1;
      this.upperConveyorOffset = 0;
      this.lowerConveyorOffset = 0;
      this.shuttleConveyorOffset = 0;
      this._lastTrimDir = 0;
      this.conveyorReversalFlash = 0;
      this.conveyorCart.x = 520;
      this.conveyorCartCollider.x = 520;
      this.shuttleCart.x = 350;
      this.shuttleCartCollider.x = 350;
      this.shuttleCartCollider.active = this.batchIndex >= 2;
      this.slagSpawnCooldown = 2.2;
      this._slagNextIdx = 0;
      for (const ch of this.slagChannels) {
        ch.phase = 'DORMANT';
        ch.countdown = 0;
        ch.crustTimer = 0;
        ch.tempC = 1080;
        ch.collider.active = false;
      }

      this.manometer.reset();
      this.tankNetwork.initForLevel(this.batchIndex);
      this.player.reset();
      this.particles.clear();
    }

    resetRun() {
      this.batchIndex = 0;
      this.batchesCompleted = 0;
      this.score = 0;
      this.peakPressure = 46;
      this.endlessUnlocked = false;
      this.lastPerformance = null;

      this._resetLevelEntities();
      this.resetState(this.state);
      this._captureLevelSnapshot();
      this.updateState(0);
    }

    startAtLevel(levelOneBased) {
      const targetIdx = MathUtils.clamp((levelOneBased || 1) - 1, 0, CONFIG.BATCHES.length - 1);
      this.batchIndex = targetIdx;
      this.batchesCompleted = targetIdx;
      this.score = 0;
      this.peakPressure = 46;
      this.endlessUnlocked = false;
      this.lastPerformance = null;
      this.menuPanel = 'MAIN';
      this.transitionAlpha = 0.78;

      this._resetLevelEntities();
      this.resetState('PLAYING');
      this._captureLevelSnapshot();
      this.updateState(0);
      this.sound.playClang();
      this.particles.spawnText(300, 310, `RESUMED LEVEL ${targetIdx + 1}`, '#ffd166');
    }

    restartLevel() {
      const snap = this._levelSnapshot;
      if (snap) {
        this.batchIndex = snap.batchIndex;
        this.batchesCompleted = snap.batchesCompleted;
        this.endlessUnlocked = snap.endlessUnlocked;
        this.score = snap.score;
        this.peakPressure = snap.peakPressure;
        this.lastPerformance = snap.lastPerformance ? { ...snap.lastPerformance } : null;
      }

      this._resetLevelEntities();
      this.transitionAlpha = 0.45;
      if (snap) {
        this.conveyorDirection = snap.conveyorDirection || 1;
      }
      this.resetState('PLAYING');
      if (snap && snap.activationCount) {
        this.gameState.activationCount = { ...snap.activationCount };
      }
      this.updateState(0);
      this.sound.playClang();
      this.particles.spawnText(300, 310, `LEVEL ${this.batchesCompleted + 1} RESET`, '#ffd166');
    }

    toggleValve(valveId) {
      if (this.state !== 'PLAYING') return false;
      if (this.tankNetwork.starterMode && valveId !== 'v1') {
        const pvOff = CONFIG.PIPE_VALVES.find((v) => v.id === valveId);
        if (pvOff) {
          this.particles.spawnText(pvOff.x, pvOff.y - 18, 'STANDBY (LVL 2+)', '#9aa5b4');
        }
        return false;
      }
      const isOpen = this.tankNetwork.toggleValve(valveId);
      this._recordActivation('valves');
      this.sound.playClang();
      const pv = CONFIG.PIPE_VALVES.find((v) => v.id === valveId);
      if (pv) {
        this.player.triggerWorkAction(pv.x);
        this.particles.spawnSpark(pv.x, pv.y, isOpen ? '#7ae582' : '#ff6b6b', 6);
        this.particles.spawnText(pv.x, pv.y - 18, `${pv.label} ${isOpen ? 'OPEN' : 'SHUT'}`, isOpen ? '#7ae582' : '#ff8592');
      }
      return isOpen;
    }

    cycleAuxTap() {
      if (this.state !== 'PLAYING') return;
      if (this.tankNetwork.starterMode) {
        this.particles.spawnText(1079, 204, 'STANDBY (LVL 2+)', '#9aa5b4');
        return;
      }
      const tap = this.tankNetwork.cycleAuxTap();
      this._recordActivation('manometer');
      this.particles.spawnText(1079, 152, `TAP ${tap.short}`, '#4cc9f0');
    }

    toggleSiphonMode() {
      if (this.state !== 'PLAYING') return;
      if (this.tankNetwork.starterMode) {
        this.particles.spawnText(1079, 444, 'STANDBY (LVL 2+)', '#9aa5b4');
        return;
      }
      const on = this.tankNetwork.toggleSiphonMode();
      this._recordActivation('manometer');
      this.particles.spawnText(1079, 444, on ? 'SIPHON BRIDGE ON' : 'DIRECT PUMP', on ? '#7ae582' : '#ffd166');
    }

    zeroManometerTrim() {
      if (this.state !== 'PLAYING') return false;
      const hadTrim = Math.abs(this.manometer.balanceTrimKpa) >= 0.5;
      this.manometer.zeroTrim();
      this.tankNetwork.onMechanismImpulse('zeroTrim', 0);
      if (hadTrim) {
        this._recordActivation('manometer');
      } else {
        this.sound.playClang();
      }
      return hadTrim;
    }

    get currentEqTolerance() {
      if (this.batchIndex === 0) return CONFIG.STARTER_EQ_TOLERANCE_KPA;
      if (this.batchIndex >= 3) return CONFIG.FINAL_EQ_TOLERANCE_KPA;
      return CONFIG.EQ_TOLERANCE_KPA;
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
      this.menuPanel = 'MAIN';
      this.transitionAlpha = 0.78;
      this.resetRun();
      this.resetState('PLAYING');
      this._captureLevelSnapshot();
      this.updateState(0);
      this.sound.playClang();
      this.particles.spawnText(300, 310, 'FURNACE IGNITED', '#ffd166');
    }

    proceedToNextLevel() {
      const carryActs = this.gameState && this.gameState.activationCount
        ? { ...this.gameState.activationCount }
        : null;
      const carriedHull = Math.min(100, Math.max(55, this.integrity + 20));

      this.batchesCompleted += 1;
      this.batchIndex += 1;
      this._resetLevelEntities();
      this.integrity = carriedHull;
      this.resetState('PLAYING');
      if (carryActs) {
        this.gameState.activationCount = carryActs;
      }

      this.shuttleCartCollider.active = this.batchIndex >= 2;
      if (this.batchIndex >= 1) {
        this.reagentTimer = 5.5;
        this.leakSpawnCooldown = 8.5;
      }
      this.tankNetwork.onMechanismImpulse('batchCast', 4);
      const nextSpec = this.currentBatch;
      this.batchBannerText = `LEVEL ${String(this.batchesCompleted + 1).padStart(2, '0')} · ${nextSpec.name}`;
      this.batchBannerSubtext = this.batchIndex >= 3
        ? 'FINAL STAGE · STRICT SPREAD <= 6 kPa · STABILIZE THE CORE!'
        : `PAR TIME ${nextSpec.parTime}s · EQUALIZE LINKED TANKS TO SMELT`;
      this.batchBannerTimer = 2.6;
      this.transitionAlpha = 0.65;
      this._captureLevelSnapshot();
      this.updateState(0);
      this.sound.playClang();
    }

    continueEndless() {
      this.endlessUnlocked = true;
      this.batchIndex = Math.max(CONFIG.BATCHES.length, this.batchIndex);
      this.smeltProgress = 0;
      this.levelElapsed = 0;
      this.accuracySum = 0;
      this.accuracySamples = 0;
      this.integrity = Math.min(100, Math.max(40, this.integrity + 25));
      this.tankNetwork.initForLevel(this.batchIndex);
      this.shuttleCartCollider.active = true;
      this.reagentTimer = 5.0;
      this.leakSpawnCooldown = 7.5;
      this.batchBannerText = 'ENDLESS OVERDRIVE · SOLARIS +1';
      this.batchBannerSubtext = 'STRICT SPREAD <= 6 kPa · EARN GRADE S BONUSES';
      this.batchBannerTimer = 2.6;
      this.transitionAlpha = 0.65;
      this.state = 'PLAYING';
      this._captureLevelSnapshot();
      this.updateState(0);
      this.sound.playClang();
    }

    togglePause() {
      if (this.state === 'PLAYING') {
        this.state = 'PAUSED';
        this.pauseFocusIndex = 0;
        this.pauseTransition = 0;
        this.sound.setContinuous(0, 0, 0, 0);
        this.sound.playMenuClick();
        this.updateState(0);
      } else if (this.state === 'PAUSED') {
        this.state = 'PLAYING';
        this.sound.playMenuClick();
        this.updateState(0);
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
          this.player.triggerWorkAction(leak.x);
          this._recordActivation('leakSeals');
          this.tankNetwork.onMechanismImpulse('leakSeal', 8);
          sealed = true;
          if (viaKey) break; // F seals one leak per press
        }
      }
      return sealed;
    }

    breakCrustAt(lx, ly, viaKey = false) {
      if (this.state !== 'PLAYING') return false;
      for (const ch of this.slagChannels) {
        if (ch.phase !== 'CRUST') continue;
        const cx = ch.x + ch.w * 0.5;
        const cy = ch.y + ch.h * 0.5;
        const nearPlayer = MathUtils.dist(this.player.x, this.player.y, cx, cy) <= 58;
        const hitClick =
          !viaKey &&
          lx >= ch.x - 10 &&
          lx <= ch.x + ch.w + 10 &&
          ly >= ch.y - 12 &&
          ly <= ch.y + ch.h + 12;
        if ((viaKey && nearPlayer) || hitClick) {
          ch.phase = 'DORMANT';
          ch.countdown = 0;
          ch.crustTimer = 0;
          ch.collider.active = false;
          this.score += 35;
          this.sound.playClang();
          this.player.triggerWorkAction(cx);
          this.particles.spawnSpark(cx, cy, '#ffd166', 12);
          this.particles.spawnText(cx, cy - 16, 'CRUST CLEARED +35', '#ffd166');
          return true;
        }
      }
      return false;
    }

    update(dt, input) {
      if (this.state === 'PAUSED') {
        // Freeze all gameplay timers, animations, particles, conveyors, and pressure state
        this.pauseTransition = Math.min(1, this.pauseTransition + dt * 6.5);
        this.sound.setContinuous(0, 0, 0, 0);
        return;
      }

      this.time += dt;
      this.menuTransition = Math.min(1, this.menuTransition + dt * 4.8);
      this.transitionAlpha = Math.max(0, this.transitionAlpha - dt * 2.4);

      if (this.state === 'TITLE') {
        // Gentle idle oscillation & industrial ambient FX on main menu
        this.pressure = 48 + Math.sin(this.time * 1.1) * 10;
        this.manometer.update(dt, this.pressure);
        this.manometer.evaluatePressureState(this.pressure, this.targetCenter, this.currentBatch.bandWidth, true);
        this.player.update(dt, input, null, this.colliders, false);
        this.bellowsPower = 0.25 + 0.15 * Math.sin(this.time * 2);
        if (Math.random() < dt * 4) {
          this.particles.spawnBubble(MathUtils.randRange(225, 375), 390, '#ffba52');
        }
        if (Math.random() < dt * 2.5) {
          this.particles.spawnSpark(MathUtils.randRange(180, 410), 452, '#ffb703', 1);
        }
        if (Math.random() < dt * 2.0) {
          this.particles.spawnSteam(MathUtils.randRange(95, 160), 210, 12, -55, 7);
        }
        this.upperConveyorOffset += 36 * dt;
        this.lowerConveyorOffset += 28 * dt;
        this.particles.update(dt);
        this.sound.setContinuous(0.05, 0.14, 0.4, 0.25);
        this.updateState(dt);
        return;
      }

      if (this.state === 'LEVEL_COMPLETE' || this.state === 'VICTORY') {
        if (this.state === 'LEVEL_COMPLETE') {
          this.levelCompleteAnim += dt;
        } else {
          this.victoryAnim += dt;
        }
        if (Math.random() < dt * (this.state === 'VICTORY' ? 20 : 12)) {
          const cols = ['#ffd166', '#7ae582', '#4cc9f0'];
          const sx = MathUtils.randRange(260, 1020);
          const sy = MathUtils.randRange(140, 520);
          this.particles.spawnSpark(sx, sy, cols[Math.floor(Math.random() * cols.length)], 2);
        }
        this.particles.update(dt);
        this.sound.setContinuous(0, 0, 0, 0);
        this.updateState(0);
        return;
      }

      if (this.state !== 'PLAYING') {
        // Frozen simulation overlays (e.g. GAME_OVER) keep particles settled and audio silent
        this.particles.update(dt);
        this.sound.setContinuous(0, 0, 0, 0);
        this.updateState(0);
        return;
      }

      const batch = this.currentBatch;
      const isStarter = this.batchIndex === 0;

      // 0. Update Playable Maintenance Worker (WASD / Arrow movement + AABB collisions)
      const prevPx = this.player.x;
      const prevPy = this.player.y;
      this.player.update(dt, input, this.particles, this.colliders, true);
      if (isStarter) {
        this.tutorialMoveDist += Math.hypot(this.player.x - prevPx, this.player.y - prevPy);
      }

      // 1. Controls: Bellows, Vent & Manometer Liquid Balance Trim
      const holdingBellows = input.isHoldingBellows(this.player);
      const holdingVent = input.isHoldingVent();
      const trimDir = input.getManometerTrimInput();
      this._activeTrimDir = trimDir;

      if (trimDir !== 0 && trimDir !== this._lastTrimDir) {
        const trimVal = this.manometer.balanceTrimKpa;
        const canShift = !(trimDir > 0 && trimVal >= 24.9) && !(trimDir < 0 && trimVal <= -24.9);
        if (canShift) {
          this._recordActivation('manometer');
        }
      }
      this._lastTrimDir = trimDir;

      // 1B. Conveyor Motion, Dynamic Cart Colliders & Directional Belt Carry Interactions
      const finalSpeedMult = this.batchIndex >= 3 ? 1.22 : 1.0;
      const upperSpeed = (36 + Math.min(20, this.batchesCompleted * 3)) * finalSpeedMult;
      const lowerSpeed = (this.batchBannerTimer > 0 ? 54 : 28) * finalSpeedMult;
      this.upperConveyorOffset += this.conveyorDirection * upperSpeed * dt;
      const prevBeltTick = Math.floor(this.lowerConveyorOffset / 48);
      this.lowerConveyorOffset += this.conveyorDirection * lowerSpeed * dt;
      const nextBeltTick = Math.floor(this.lowerConveyorOffset / 48);
      if (nextBeltTick !== prevBeltTick) {
        this.sound.playBeltTick(this.conveyorDirection < 0);
      }
      this.conveyorReversalFlash = Math.max(0, this.conveyorReversalFlash - dt);

      const cartStep = this.conveyorDirection * lowerSpeed * 1.45 * dt;
      this.conveyorCart.x += cartStep;
      if (this.conveyorCart.x > 624) this.conveyorCart.x = 472;
      if (this.conveyorCart.x < 472) this.conveyorCart.x = 624;
      this.conveyorCartCollider.x = this.conveyorCart.x;

      if (CollisionSystem.intersects(this.player.getBounds(), this.conveyorCartCollider)) {
        const pushRes = CollisionSystem.resolveMovement(this.player, cartStep, 0, this.colliders, this.conveyorCartCollider);
        if (pushRes.hitX || CollisionSystem.intersects(this.player.getBounds(), this.conveyorCartCollider)) {
          CollisionSystem.resolveMovement(this.player, 0, 15, this.colliders, this.conveyorCartCollider);
          if (CollisionSystem.intersects(this.player.getBounds(), this.conveyorCartCollider)) {
            CollisionSystem.resolveMovement(this.player, 0, -24, this.colliders, this.conveyorCartCollider);
          }
        }
        this.player.x = MathUtils.clamp(this.player.x, CONFIG.PLAYER.MIN_X, CONFIG.PLAYER.MAX_X);
        this.player.y = MathUtils.clamp(this.player.y, CONFIG.PLAYER.MIN_Y, CONFIG.PLAYER.MAX_Y);
      }

      const beltTrackZone = { x: 468, y: 478, w: 192, h: 20 };
      const touchingConveyor =
        CollisionSystem.intersects(this.player.getBounds(), beltTrackZone) ||
        this.player.lastCollisionHits.some(
          (h) => h.label === 'CONVEYOR PLINTH' || h.label === 'CONVEYOR CART'
        );
      if (touchingConveyor) {
        const beltCarry = this.conveyorDirection * lowerSpeed * 1.15 * dt;
        CollisionSystem.resolveMovement(this.player, beltCarry, 0, this.colliders);
        this.player.x = MathUtils.clamp(this.player.x, CONFIG.PLAYER.MIN_X, CONFIG.PLAYER.MAX_X);
        this.player.y = MathUtils.clamp(this.player.y, CONFIG.PLAYER.MIN_Y, CONFIG.PLAYER.MAX_Y);
      }

      // Level 3+: Second Front Shuttle Conveyor Belt (x=186..418, y=516..532) & Moving Shuttle Cart
      const shuttleActive = this.batchIndex >= 2;
      this.shuttleCartCollider.active = shuttleActive;
      if (shuttleActive) {
        const shuttleDir = -this.conveyorDirection;
        const shuttleSpeed = lowerSpeed * 1.35;
        this.shuttleConveyorOffset += shuttleDir * shuttleSpeed * dt;

        const shuttleStep = shuttleDir * lowerSpeed * 1.45 * dt;
        this.shuttleCart.x += shuttleStep;
        if (this.shuttleCart.x > 382) this.shuttleCart.x = 190;
        if (this.shuttleCart.x < 190) this.shuttleCart.x = 382;
        this.shuttleCartCollider.x = this.shuttleCart.x;

        if (CollisionSystem.intersects(this.player.getBounds(), this.shuttleCartCollider)) {
          const pushRes = CollisionSystem.resolveMovement(this.player, shuttleStep, 0, this.colliders, this.shuttleCartCollider);
          if (pushRes.hitX || CollisionSystem.intersects(this.player.getBounds(), this.shuttleCartCollider)) {
            CollisionSystem.resolveMovement(this.player, 0, 15, this.colliders, this.shuttleCartCollider);
            if (CollisionSystem.intersects(this.player.getBounds(), this.shuttleCartCollider)) {
              CollisionSystem.resolveMovement(this.player, 0, -24, this.colliders, this.shuttleCartCollider);
            }
          }
          this.player.x = MathUtils.clamp(this.player.x, CONFIG.PLAYER.MIN_X, CONFIG.PLAYER.MAX_X);
          this.player.y = MathUtils.clamp(this.player.y, CONFIG.PLAYER.MIN_Y, CONFIG.PLAYER.MAX_Y);
        }

        const shuttleTrackZone = { x: 186, y: 514, w: 234, h: 20 };
        const touchingShuttle =
          CollisionSystem.intersects(this.player.getBounds(), shuttleTrackZone) ||
          this.player.lastCollisionHits.some((h) => h.label === 'SHUTTLE CART');
        if (touchingShuttle) {
          const shuttleCarry = shuttleDir * lowerSpeed * 1.2 * dt;
          CollisionSystem.resolveMovement(this.player, shuttleCarry, 0, this.colliders);
          this.player.x = MathUtils.clamp(this.player.x, CONFIG.PLAYER.MIN_X, CONFIG.PLAYER.MAX_X);
          this.player.y = MathUtils.clamp(this.player.y, CONFIG.PLAYER.MIN_Y, CONFIG.PLAYER.MAX_Y);
        }
      }

      if (holdingBellows && !this._wasHoldingBellows) {
        this._recordActivation('bellows');
        this.sound.playBellowsBlast();
      }
      if (holdingVent && !this._wasHoldingVent) {
        this._recordActivation('vent');
      }
      this._wasHoldingBellows = holdingBellows;
      this._wasHoldingVent = holdingVent;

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

      // 3. Reagents falling from hopper into crucible (disabled in calm Level 1 starter bay)
      if (!isStarter) {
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

      // 4. Pipe Leaks (disabled in calm Level 1 starter bay)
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

      if (!isStarter) {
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
      }

      // 4B. Active Cooling Molten-Slag Channels -> Solid Crust Obstacles
      this.slagSpawnCooldown -= dt;
      const maxActiveSlag = this.batchIndex === 0 ? 1 : this.batchIndex >= 3 ? 3 : 2;
      let activeSlagCount = 0;
      for (let i = 0; i < this.slagChannels.length; i++) {
        if (this.slagChannels[i].phase !== 'DORMANT') activeSlagCount++;
      }
      if (this.slagSpawnCooldown <= 0 && activeSlagCount < maxActiveSlag) {
        let chosen = null;
        for (let tries = 0; tries < this.slagChannels.length; tries++) {
          const cand = this.slagChannels[(this._slagNextIdx + tries) % this.slagChannels.length];
          if (cand.phase === 'DORMANT') {
            chosen = cand;
            this._slagNextIdx = (this._slagNextIdx + tries + 1) % this.slagChannels.length;
            break;
          }
        }
        if (chosen) {
          chosen.phase = 'COOLING';
          chosen.maxCountdown = this.batchIndex === 0
            ? 10.5
            : this.batchIndex >= 3
              ? 7.2
              : Math.max(7.5, 9.5 - this.batchIndex * 0.4);
          chosen.countdown = chosen.maxCountdown;
          chosen.crustTimer = 0;
          chosen.tempC = Math.max(980, this.temperature + 300);
          chosen.collider.active = false;
          this.slagSpawnCooldown = this.batchIndex === 0 ? 6.5 : this.batchIndex >= 3 ? 3.2 : 4.2;
          this.particles.spawnText(
            chosen.x + chosen.w * 0.5,
            chosen.y - 12,
            'MOLTEN SLAG COOLING',
            '#ff9f1c'
          );
        }
      }

      for (const ch of this.slagChannels) {
        if (ch.phase === 'COOLING') {
          const coolRate =
            1.0 +
            (this.ventOpen > 0.25 ? 0.35 : 0) -
            (this.bellowsPower > 0.25 ? 0.2 : 0);
          const prevCd = ch.countdown;
          ch.countdown = Math.max(0, ch.countdown - coolRate * dt);
          const coolFrac = 1 - ch.countdown / Math.max(1, ch.maxCountdown);
          ch.tempC = MathUtils.lerp(1100, 310, coolFrac);

          if (coolFrac > 0.35) {
            const steamChance = ch.countdown <= 3.5 ? 10 : 3.5;
            if (Math.random() < dt * steamChance) {
              this.particles.spawnSteam(
                MathUtils.randRange(ch.x + 6, ch.x + ch.w - 6),
                ch.y + 4,
                MathUtils.randRange(-12, 12),
                -46,
                4.2
              );
            }
          }

          if (prevCd > 3.5 && ch.countdown <= 3.5) {
            this.particles.spawnText(
              ch.x + ch.w * 0.5,
              ch.y - 12,
              `CRUSTING ${ch.countdown.toFixed(1)}s`,
              '#ffb703'
            );
          }

          if (ch.countdown <= 0) {
            ch.phase = 'CRUST';
            ch.crustTimer = 11.5;
            ch.tempC = 240;
            ch.collider.active = true;
            this.sound.playClang();
            this.particles.spawnSteam(ch.x + ch.w * 0.5, ch.y + 4, 0, -68, 7);
            this.particles.spawnSpark(ch.x + ch.w * 0.5, ch.y + ch.h * 0.5, '#ff7b29', 8);
            this.particles.spawnText(ch.x + ch.w * 0.5, ch.y - 14, 'SLAG CRUSTED!', '#ffd166');

            // Fair repositioning if player was standing on channel at solidification moment
            if (CollisionSystem.intersects(this.player.getBounds(), ch.collider)) {
              const pBox = this.player.getBounds();
              const withoutSelf = this.colliders.filter((c) => c !== ch.collider);
              const preferUp = ch.y >= 522 || pBox.y + pBox.h * 0.5 < ch.y + ch.h * 0.5;
              const dyFirst = preferUp
                ? -(pBox.y + pBox.h - ch.y + 4)
                : ch.y + ch.h - pBox.y + 4;
              CollisionSystem.resolveMovement(this.player, 0, dyFirst, withoutSelf);
              if (CollisionSystem.intersects(this.player.getBounds(), ch.collider)) {
                CollisionSystem.resolveMovement(this.player, 0, -dyFirst * 1.4, withoutSelf);
              }
              if (CollisionSystem.intersects(this.player.getBounds(), ch.collider)) {
                const dxSide = pBox.x + pBox.w * 0.5 < ch.x + ch.w * 0.5 ? -36 : 36;
                CollisionSystem.resolveMovement(this.player, dxSide, 0, withoutSelf);
              }
              this.player.x = MathUtils.clamp(this.player.x, CONFIG.PLAYER.MIN_X, CONFIG.PLAYER.MAX_X);
              this.player.y = MathUtils.clamp(this.player.y, CONFIG.PLAYER.MIN_Y, CONFIG.PLAYER.MAX_Y);
            }
          }
        } else if (ch.phase === 'CRUST') {
          const meltRate = 1.0 + (this.bellowsPower > 0.3 ? 0.35 : 0);
          ch.crustTimer -= meltRate * dt;
          ch.tempC = MathUtils.lerp(ch.tempC, 210, Math.min(1, dt * 1.4));
          if (ch.crustTimer <= 0) {
            ch.phase = 'DORMANT';
            ch.collider.active = false;
            this.particles.spawnSteam(ch.x + ch.w * 0.5, ch.y + 4, 0, -35, 4);
          }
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

      // Update interconnected Tank Network and feed back into Molten-Slag Manometer
      this.tankNetwork.update(dt, {
        manifoldPressure: this.pressure,
        manometerKpa: this.manometer.mercuryKpa,
        balanceTrimKpa: this.manometer.balanceTrimKpa,
        bellowsPower: this.bellowsPower,
        ventOpen: this.ventOpen,
        trimDir,
        activeLeaks,
      });

      this.manometer.update(
        dt,
        this.pressure + this.tankNetwork.manometerCouplingKpa,
        trimDir
      );

      // 6. Target Band, Pressure State (SAFE/WARNING/CRITICAL) & Equalization Success Conditions
      const kpa = this.manometer.mercuryKpa;
      const halfBand = batch.bandWidth * 0.5;
      const deltaFromTarget = Math.abs(kpa - this.targetCenter);

      this.inZone = deltaFromTarget <= halfBand;
      this.inCore = deltaFromTarget <= halfBand * 0.35;

      const pState = this.manometer.evaluatePressureState(
        this.pressure,
        this.targetCenter,
        batch.bandWidth,
        this.inZone
      );

      const eqTolerance = this.currentEqTolerance;
      const tanksEqualized = this.tankNetwork.tankSpread <= eqTolerance;
      const allTanksSafe = this.tankNetwork.allSafe;
      const anyTankCritical = this.tankNetwork.activeTankKeys.some(
        (key) => this.tankNetwork.tanks[key].state === 'CRITICAL'
      );
      this.puzzleReady =
        this.inZone &&
        pState === 'SAFE' &&
        tanksEqualized &&
        allTanksSafe &&
        activeLeaks === 0;

      // Pressure balancing accuracy & elapsed level timer
      this.levelElapsed += dt;
      const bandAcc = MathUtils.clamp(1 - deltaFromTarget / Math.max(8, halfBand * 1.85), 0, 1);
      const spreadAcc = MathUtils.clamp(1 - this.tankNetwork.tankSpread / Math.max(12, eqTolerance * 2.6), 0, 1);
      const sampleAcc = bandAcc * 0.65 + spreadAcc * 0.35;
      this.accuracySum += sampleAcc * dt;
      this.accuracySamples += dt;

      if (this.puzzleReady && !this._wasPuzzleReady) {
        this.balancePulseTimer = 0.95;
        this.score += 25;
        this.sound.playEqualizedLock();
        this.particles.spawnSpark(974, 310, '#7ae582', 12);
        this.particles.spawnSpark(300, 344, '#ffd166', 10);
        this.particles.spawnText(904, 152, 'BALANCED LOCK! +25', '#7ae582');
      } else if (this.puzzleReady && Math.random() < dt * 8) {
        this.particles.spawnSpark(974 + MathUtils.randRange(-14, 14), 310 + MathUtils.randRange(-24, 24), '#ffd166', 1);
      }
      this._wasPuzzleReady = this.puzzleReady;
      this.balancePulseTimer = Math.max(0, this.balancePulseTimer - dt);

      // Gradual Level 1 tutorial progression
      if (isStarter) {
        if (this.tutorialStep === 1 && this.tutorialMoveDist >= 45) {
          this.tutorialStep = 2;
        }
        if (this.tutorialStep === 2 && this.tankNetwork.valves.v1) {
          this.tutorialStep = 3;
        }
        if (this.tutorialStep === 3 && tanksEqualized && allTanksSafe) {
          this.tutorialStep = 4;
        }
      } else {
        this.tutorialStep = 4;
      }

      const overpressure = Math.max(this.pressure, kpa) >= CONFIG.REDLINE_KPA;
      const underpressure = kpa <= CONFIG.STALL_KPA;

      if (this.puzzleReady) {
        const rateMult = this.inCore ? 1.55 : 1.0;
        this.smeltProgress += 32 * rateMult * dt;
        this.score += (this.inCore ? 55 : 30) * dt;
        this.statusLabel = this.inCore ? 'LOCKED · CORE ×2' : 'LOCKED · EQUALIZED';
        this.statusColor = this.inCore ? '#ffd166' : '#7ae582';
      } else if (pState === 'CRITICAL') {
        if (overpressure) {
          const severity = Math.max(0, (Math.max(this.pressure, kpa) - CONFIG.REDLINE_KPA) / (CONFIG.PRESSURE_MAX - CONFIG.REDLINE_KPA));
          this.integrity -= (11 + severity * 20) * dt;
          this.shake = Math.max(this.shake, 3 + severity * 6);
          this.statusLabel = 'CRITICAL · REDLINE!';
        } else if (underpressure) {
          this.integrity -= 6.5 * dt;
          this.smeltProgress = Math.max(0, this.smeltProgress - 4 * dt);
          this.statusLabel = 'CRITICAL · STALL!';
        } else {
          this.integrity -= 4.5 * dt;
          this.statusLabel = 'CRITICAL · IMBALANCE!';
        }
        this.statusColor = '#ff4d6d';
      } else if (anyTankCritical) {
        this.integrity -= 3.2 * dt;
        this.smeltProgress = Math.max(0, this.smeltProgress - 3 * dt);
        this.statusLabel = 'TANK CRITICAL!';
        this.statusColor = '#ff4d6d';
      } else if (activeLeaks > 0) {
        this.integrity -= activeLeaks * 1.8 * dt;
        this.statusLabel = 'SEAL PIPE LEAK!';
        this.statusColor = '#ffb703';
      } else if (this.inZone && (!tanksEqualized || !allTanksSafe)) {
        // Anti-cheese: sitting in band without equalizing tanks does NOT advance assay
        this.smeltProgress = Math.max(0, this.smeltProgress - 2.5 * dt);
        this.statusLabel = !allTanksSafe ? 'TANKS UNSAFE' : `EQUALIZE Δ${Math.round(this.tankNetwork.tankSpread)}`;
        this.statusColor = '#ffb703';
      } else {
        this.smeltProgress = Math.max(0, this.smeltProgress - 2.0 * dt);
        this.statusLabel = kpa > this.targetCenter ? 'VENT / TRIM DOWN' : 'STOKE / TRIM UP';
        this.statusColor = '#ffb703';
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

      // 7.5 Critical Tank Blowout Warning Effects (non-graphic steam relief, shake & alarm)
      const critTank = this.tankNetwork.criticalTank;
      const risk = this.tankNetwork.maxBlowoutRisk;
      if (critTank && risk > 0) {
        this.shake = Math.max(this.shake, 1.5 + risk * 5.8);
        if (Math.random() < dt * (12 + risk * 28)) {
          const capPos = {
            'BLAST-01': [83, 242],
            'N2-COND': [663, 302],
            'HG-BUF': [711, 302],
            'RES-COOL': [692, 474],
          }[critTank.label] || [300, 240];
          this.particles.spawnSteam(capPos[0], capPos[1], MathUtils.randRange(-22, 22), -95 - risk * 70, 7);
        }
      }

      this.shake = Math.max(0, this.shake - 18 * dt);
      this.batchBannerTimer = Math.max(0, this.batchBannerTimer - dt);

      // Audio loops & tiered pressure danger alarms
      const furnaceHeat = MathUtils.clamp((this.temperature - 550) / 500, 0.18, 0.85);
      this.sound.setContinuous(
        Math.max(this.ventOpen * 0.95, activeLeaks * 0.45, risk * 0.55),
        Math.max(furnaceHeat * 0.45, 0.25 + this.bellowsPower * 0.75),
        0.8,
        this.batchIndex >= 2 ? 0.85 : 0.6
      );
      const alarmMode =
        overpressure || this.integrity < 25 || risk > 0.1 || anyTankCritical
          ? 'CRITICAL'
          : pState === 'WARNING' || activeLeaks > 0
            ? 'WARNING'
            : 'NONE';
      this.sound.tickAlarm(dt, alarmMode);

      // 8. Batch Completion & Final Level Victory Trigger
      if (this.smeltProgress >= 100) {
        const clearedLevel = this.batchesCompleted + 1;
        if (this.batchesCompleted === 3 && !this.endlessUnlocked) {
          this.smeltProgress = 0;
          this.batchesCompleted = 4;
          this.batchIndex = 4;
          const perf = this._evaluateLevelPerformance(clearedLevel, batch, true);
          this.victoryAnim = 0;
          this.victoryFocusIndex = 0;
          this.sound.setContinuous(0, 0, 0, 0);
          this.sound.playBatchComplete(true);
          this.particles.spawnSpark(300, 360, '#ffd166', 28);
          this.particles.spawnSpark(640, 260, '#7ae582', 24);
          this.particles.spawnSpark(980, 360, '#4cc9f0', 22);
          this.particles.spawnText(300, 295, `FOUNDRY STABILIZED +${perf.totalBonus}!`, '#ffd166');
          this.state = 'VICTORY';
          this.updateState(0);
          return;
        }

        this.smeltProgress = 0;
        const perf = this._evaluateLevelPerformance(clearedLevel, batch, false);
        this.levelCompleteAnim = 0;
        this.levelCompleteFocusIndex = 0;
        this.sound.setContinuous(0, 0, 0, 0);
        this.sound.playBatchComplete(false);
        this.particles.spawnSpark(300, 360, '#ffd166', 26);
        this.particles.spawnSpark(974, 310, '#7ae582', 18);
        this.particles.spawnText(300, 295, `LEVEL ${clearedLevel} COMPLETE! +${perf.totalBonus}`, '#ffd166');
        this.state = 'LEVEL_COMPLETE';
        this.updateState(0);
        return;
      }

      // 9. Best Score & Non-Graphic Blowout / Integrity Failure Game Over
      if (this.score > this.bestScore) {
        this.bestScore = Math.floor(this.score);
      }

      const blowout = this.tankNetwork.blowoutTriggered;
      if (blowout || this.integrity <= 0) {
        if (blowout) {
          this.blowoutTank = blowout.label;
          this.failureReason = `${blowout.label} EXCEEDED CRITICAL THRESHOLD (${Math.round(blowout.pressure)} kPa)`;
          // Non-graphic safety relief steam burst
          for (let i = 0; i < 16; i++) {
            this.particles.spawnSteam(300 + MathUtils.randRange(-180, 180), 360, MathUtils.randRange(-60, 60), -130, 14);
          }
        } else {
          this.integrity = 0;
          this.blowoutTank = 'CRUCIBLE';
          this.failureReason = 'CRUCIBLE HULL PRESSURE LIMIT EXCEEDED';
        }
        this.state = 'GAME_OVER';
        this.shake = 12;
        this._saveProgress();
        this.sound.setContinuous(0, 0, 0, 0);
        this.sound.playGameOver();
      }

      this.particles.update(dt);
      this.updateState(dt);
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
      this._hoverMap = {};
      this._grads = {};
      this._staticBgCanvas = null;
      this._depthEntries = Array.from({ length: 10 }, () => ({ bottomY: 0, kind: '', ch: null }));
      this._initStaticLayers();
    }

    _initStaticLayers() {
      if (typeof document === 'undefined') return;
      const W = CONFIG.LOGICAL_WIDTH;
      const H = CONFIG.LOGICAL_HEIGHT;
      const scale = Math.min(window.devicePixelRatio || 1, CONFIG.MAX_DPR);

      const off = document.createElement('canvas');
      off.width = Math.max(1, Math.floor(W * scale));
      off.height = Math.max(1, Math.floor(H * scale));
      const sctx = off.getContext('2d', { alpha: false }) || off.getContext('2d');
      if (!sctx) return;

      sctx.setTransform(scale, 0, 0, scale, 0, 0);

      // Deep foundry interior static backdrop + slag glow + outer frame + brick walls & I-beams
      const bg = sctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0e1118');
      bg.addColorStop(0.55, '#151923');
      bg.addColorStop(1, '#0b0d12');
      sctx.fillStyle = bg;
      sctx.fillRect(0, 0, W, H);

      const slagGlow = sctx.createLinearGradient(0, 520, 0, 630);
      slagGlow.addColorStop(0, 'rgba(255, 95, 24, 0)');
      slagGlow.addColorStop(0.65, 'rgba(255, 95, 24, 0.14)');
      slagGlow.addColorStop(1, 'rgba(255, 95, 24, 0)');
      sctx.fillStyle = slagGlow;
      sctx.fillRect(16, 520, 740, 110);

      sctx.strokeStyle = '#3c3428';
      sctx.lineWidth = 2;
      sctx.strokeRect(10, 10, W - 20, H - 20);

      this._drawFoundryWallsAndBeams(sctx, W, H);
      this._staticBgCanvas = off;
    }

    _getManifoldGrad(ctx) {
      if (!this._grads.manifold) {
        const pipeY = 274;
        const g = ctx.createLinearGradient(0, pipeY - 14, 0, pipeY + 14);
        g.addColorStop(0, '#5d4227');
        g.addColorStop(0.35, '#d39f5a');
        g.addColorStop(0.65, '#8f6234');
        g.addColorStop(1, '#3c2916');
        this._grads.manifold = g;
      }
      return this._grads.manifold;
    }

    _getDeckGrad(ctx) {
      if (!this._grads.deck) {
        const g = ctx.createLinearGradient(0, 464, 0, 548);
        g.addColorStop(0, '#1e242e');
        g.addColorStop(0.5, '#29313e');
        g.addColorStop(1, '#313a48');
        this._grads.deck = g;
      }
      return this._grads.deck;
    }

    render() {
      const ctx = this.ctx;
      const W = CONFIG.LOGICAL_WIDTH;
      const H = CONFIG.LOGICAL_HEIGHT;

      ctx.save();

      // Apply subtle camera shake on overpressure / rupture
      if (this.sim.shake > 0.1 && this.sim.state !== 'GAME_OVER') {
        const sx = (Math.random() - 0.5) * this.sim.shake * 1.8;
        const sy = (Math.random() - 0.5) * this.sim.shake * 1.8;
        ctx.translate(sx, sy);
      }

      this._drawWorkshopBackdrop(ctx, W, H);
      if (!this._staticBgCanvas) {
        this._drawFoundryWallsAndBeams(ctx, W, H);
      }
      this._drawBackgroundPipesAndTanks(ctx);
      this._drawConveyorBelts(ctx);
      this._drawMetalPlatformsAndSlagChannel(ctx);
      this._drawConnectingManifold(ctx);
      this._drawFurnaceAndCrucible(ctx);
      this._drawBourdonGauge(ctx, 605, 200, 62);
      this._drawUTubeManometer(ctx);
      this._drawFloorPropsAndWorker(ctx);
      this._drawWarningLights(ctx);
      this._drawInteractiveControls(ctx);
      this._drawParticles(ctx);
      if (this.sim.showColliders) {
        this._drawCollisionDebug(ctx);
      }
      this._drawTopHUD(ctx, W);
      this._drawBottomLegend(ctx, W, H);

      if (this.sim.batchBannerTimer > 0 && this.sim.state === 'PLAYING') {
        this._drawBatchBanner(ctx, W);
      } else if (
        this.sim.batchIndex === 0 &&
        this.sim.state === 'PLAYING' &&
        this.sim.tankNetwork.maxBlowoutRisk === 0
      ) {
        this._drawStarterGuideBanner(ctx, W);
      } else if (
        this.sim.batchIndex === 1 &&
        this.sim.state === 'PLAYING' &&
        this.sim.tankNetwork.maxBlowoutRisk === 0
      ) {
        this._drawLevel2GuideBanner(ctx, W);
      } else if (
        this.sim.batchIndex === 2 &&
        this.sim.state === 'PLAYING' &&
        this.sim.tankNetwork.maxBlowoutRisk === 0
      ) {
        this._drawLevel3GuideBanner(ctx, W);
      } else if (
        this.sim.batchIndex >= 3 &&
        this.sim.state === 'PLAYING' &&
        this.sim.tankNetwork.maxBlowoutRisk === 0
      ) {
        this._drawFinalLevelGuideBanner(ctx, W);
      }

      if (this.sim.tankNetwork.maxBlowoutRisk > 0 && this.sim.state === 'PLAYING') {
        this._drawBlowoutWarningOverlay(ctx, W, H);
      }

      if (this.sim.state === 'TITLE') {
        this._drawTitleOverlay(ctx, W, H);
      } else if (this.sim.state === 'PAUSED') {
        this._drawPauseOverlay(ctx, W, H);
      } else if (this.sim.state === 'LEVEL_COMPLETE') {
        this._drawLevelCompleteOverlay(ctx, W, H);
      } else if (this.sim.state === 'GAME_OVER') {
        this._drawGameOverOverlay(ctx, W, H);
      } else if (this.sim.state === 'VICTORY') {
        this._drawVictoryOverlay(ctx, W, H);
      }

      if (this.sim.transitionAlpha > 0.005) {
        ctx.fillStyle = `rgba(11, 13, 18, ${this.sim.transitionAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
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
      if (this._staticBgCanvas) {
        ctx.drawImage(this._staticBgCanvas, 0, 0, W, H);
      } else {
        // Deep foundry interior atmosphere fallback
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#0e1118');
        bg.addColorStop(0.55, '#151923');
        bg.addColorStop(1, '#0b0d12');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        const slagGlow = ctx.createLinearGradient(0, 520, 0, 630);
        slagGlow.addColorStop(0, 'rgba(255, 95, 24, 0)');
        slagGlow.addColorStop(0.65, 'rgba(255, 95, 24, 0.14)');
        slagGlow.addColorStop(1, 'rgba(255, 95, 24, 0)');
        ctx.fillStyle = slagGlow;
        ctx.fillRect(16, 520, 740, 110);

        ctx.strokeStyle = '#3c3428';
        ctx.lineWidth = 2;
        ctx.strokeRect(10, 10, W - 20, H - 20);
      }

      // Dynamic warm crucible ambient glow pulse
      const glowAlpha = 0.16 + this.sim.bellowsPower * 0.14;
      const heatGlow = ctx.createRadialGradient(300, 410, 35, 300, 410, 430);
      heatGlow.addColorStop(0, `rgba(255, 128, 38, ${glowAlpha.toFixed(3)})`);
      heatGlow.addColorStop(0.55, `rgba(214, 72, 22, ${(glowAlpha * 0.45).toFixed(3)})`);
      heatGlow.addColorStop(1, 'rgba(255, 128, 38, 0)');
      ctx.fillStyle = heatGlow;
      ctx.fillRect(10, 78, 748, 560);
    }

    _drawFoundryWallsAndBeams(ctx, W, H) {
      // Refractory brick bays behind the furnace & tanks (left/center foundry bay)
      ctx.save();
      ctx.beginPath();
      ctx.rect(18, 78, 738, 498);
      ctx.clip();

      // Corrugated steel upper wall cladding
      ctx.fillStyle = '#171c26';
      ctx.fillRect(18, 78, 738, 170);
      for (let x = 22; x < 756; x += 14) {
        ctx.fillStyle = x % 28 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.22)';
        ctx.fillRect(x, 78, 7, 170);
      }

      // Frosted industrial clerestory windows along upper wall
      for (const wx of [72, 198, 492, 622]) {
        const winGrad = ctx.createLinearGradient(wx, 92, wx, 150);
        winGrad.addColorStop(0, '#273447');
        winGrad.addColorStop(1, '#161e2b');
        ctx.fillStyle = winGrad;
        ctx.fillRect(wx, 92, 86, 54);
        ctx.strokeStyle = '#343e4f';
        ctx.lineWidth = 2;
        ctx.strokeRect(wx, 92, 86, 54);
        // Window muntins
        ctx.beginPath();
        ctx.moveTo(wx + 43, 92);
        ctx.lineTo(wx + 43, 146);
        ctx.moveTo(wx, 119);
        ctx.lineTo(wx + 86, 119);
        ctx.stroke();
      }

      // Lower refractory brickwork wall
      const brickH = 18;
      const brickW = 42;
      for (let row = 0; row < 19; row++) {
        const by = 248 + row * brickH;
        const offset = (row % 2) * (brickW * 0.5);
        for (let bx = 18 - offset; bx < 756; bx += brickW) {
          const shade = ((row * 7 + Math.floor(bx / brickW) * 13) % 5) * 3;
          ctx.fillStyle = `rgb(${29 + shade}, ${24 + Math.floor(shade * 0.6)}, ${24 + Math.floor(shade * 0.4)})`;
          ctx.fillRect(bx + 1, by + 1, brickW - 2, brickH - 2);
        }
      }

      // Heat-soot gradient near ceiling and floor
      const sootTop = ctx.createLinearGradient(0, 78, 0, 170);
      sootTop.addColorStop(0, 'rgba(6, 8, 12, 0.72)');
      sootTop.addColorStop(1, 'rgba(6, 8, 12, 0)');
      ctx.fillStyle = sootTop;
      ctx.fillRect(18, 78, 738, 92);
      ctx.restore();

      // Right bay corrugated steel panel behind Manometer Board
      ctx.fillStyle = '#12161f';
      ctx.fillRect(756, 78, W - 772, H - 106);
      for (let x = 760; x < W - 18; x += 18) {
        ctx.fillStyle = 'rgba(255,255,255,0.018)';
        ctx.fillRect(x, 78, 6, H - 106);
      }

      // Ceiling steel truss girder (y = 78..100)
      ctx.fillStyle = '#202632';
      ctx.fillRect(16, 78, W - 32, 16);
      ctx.strokeStyle = '#384152';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(16, 78, W - 32, 16);
      ctx.strokeStyle = '#2c3442';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let tx = 24; tx < W - 40; tx += 36) {
        ctx.moveTo(tx, 79);
        ctx.lineTo(tx + 18, 93);
        ctx.lineTo(tx + 36, 79);
      }
      ctx.stroke();

      // Heavy vertical Steel I-Beam Columns
      for (const colX of [18, 444, 736, W - 36]) {
        ctx.fillStyle = '#232934';
        ctx.fillRect(colX, 78, 18, H - 106);
        ctx.fillStyle = '#343c4b';
        ctx.fillRect(colX + 4, 78, 10, H - 106);
        ctx.strokeStyle = '#12161d';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(colX, 78, 18, H - 106);

        // Column rivets
        ctx.fillStyle = '#5a6578';
        for (let ry = 104; ry < H - 40; ry += 44) {
          ctx.beginPath();
          ctx.arc(colX + 9, ry, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Foundry sector stencil on wall
      ctx.fillStyle = 'rgba(230, 194, 122, 0.16)';
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('FOUNDRY BAY 04 // HIGH-PRESSURE SMELTERY', 48, 232);
    }

    _drawBackgroundPipesAndTanks(ctx) {
      // Helper for steel pipe segments
      const drawPipe = (x1, y1, x2, y2, thickness, dark = '#28303d', highlight = '#4d596e') => {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#11151c';
        ctx.lineWidth = thickness + 4;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        ctx.strokeStyle = dark;
        ctx.lineWidth = thickness;
        ctx.stroke();

        ctx.strokeStyle = highlight;
        ctx.lineWidth = Math.max(2, thickness * 0.28);
        ctx.stroke();
        ctx.restore();
      };

      const stateColorOf = (st) =>
        st === 'CRITICAL' ? '#ff4d6d' : st === 'WARNING' ? '#ffb703' : '#7ae582';

      // Background & interconnected tank pipe network
      drawPipe(83, 182, 378, 182, 12, '#323a48', '#58647a');
      drawPipe(83, 182, 83, 250, 12, '#323a48', '#58647a');
      drawPipe(126, 312, 186, 312, 10, '#4a3826', '#8a663c'); // Blast Tank -> Crucible feed
      drawPipe(488, 146, 488, 360, 10, '#2a333f', '#4b5769');
      drawPipe(488, 360, 648, 360, 10, '#2a333f', '#4b5769');
      drawPipe(663, 274, 663, 308, 10, '#4a3826', '#7d5f3e'); // Manifold -> N2
      drawPipe(711, 274, 711, 308, 10, '#4a3826', '#7d5f3e'); // Manifold -> HG
      drawPipe(682, 356, 692, 356, 8, '#3d4759', '#6e7f99'); // N2 <-> HG crossover
      drawPipe(730, 362, 760, 362, 10, '#5d4227', '#c5934c'); // HG -> U-Tube Manometer link!
      drawPipe(692, 414, 692, 476, 8, '#2b3340', '#4d5a6e'); // Condensers -> Reserve Tank
      drawPipe(605, 286, 605, 424, 8, '#2b3340', '#4d5a6e');
      drawPipe(535, 360, 535, 492, 9, '#2b3340', '#4d5a6e');
      drawPipe(535, 492, 668, 492, 9, '#3d3328', '#7d5f3e'); // Reserve <-> V4 return leg
      drawPipe(126, 410, 535, 410, 9, '#3d3328', '#7d5f3e'); // V4 Return Bypass <-> BLAST-01

      // Animated pressure flow beads along interconnected pipes when mechanisms/valves transfer pressure
      const valves = this.sim.tankNetwork.valves;
      const edgeFlows = this.sim.tankNetwork.edgeFlows || { v1: 0, v2: 0, v3: 0, v4: 0 };
      const transferFlow = this.sim.tankNetwork.transferFlow;
      const trimActive = Math.abs(transferFlow) > 0.1 || Object.values(edgeFlows).some((v) => Math.abs(v) > 0.25);

      const flowBead = (val) => ((this.sim.time * 1.9 * (val >= 0 ? 1 : -1)) % 1 + 1) % 1;

      if (this.sim.bellowsPower > 0.15 || this.sim.ventOpen > 0.15 || trimActive) {
        const dir = transferFlow >= 0 ? 1 : -1;
        const tFlow = ((this.sim.time * 1.9 * dir) % 1 + 1) % 1;

        if (this.sim.bellowsPower > 0.15) {
          ctx.fillStyle = '#ffb703';
          ctx.beginPath();
          ctx.arc(MathUtils.lerp(128, 184, (this.sim.time * 1.8) % 1), 312, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        if (valves.v1 && Math.abs(edgeFlows.v1) > 0.2) {
          const glowCol = edgeFlows.v1 > 0 ? 'rgba(122, 229, 130, 0.35)' : 'rgba(76, 201, 240, 0.35)';
          ctx.strokeStyle = glowCol;
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(126, 312);
          ctx.lineTo(186, 312);
          ctx.stroke();
          ctx.fillStyle = edgeFlows.v1 > 0 ? '#7ae582' : '#4cc9f0';
          ctx.beginPath();
          ctx.arc(MathUtils.lerp(128, 184, flowBead(edgeFlows.v1)), 312, 3.8, 0, Math.PI * 2);
          ctx.fill();
        }
        if (valves.v2 && Math.abs(edgeFlows.v2) > 0.2) {
          ctx.strokeStyle = edgeFlows.v2 > 0 ? 'rgba(122, 229, 130, 0.4)' : 'rgba(76, 201, 240, 0.4)';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(680, 356);
          ctx.lineTo(694, 356);
          ctx.stroke();
          ctx.fillStyle = edgeFlows.v2 > 0 ? '#7ae582' : '#4cc9f0';
          ctx.beginPath();
          ctx.arc(MathUtils.lerp(680, 694, flowBead(edgeFlows.v2)), 356, 3.8, 0, Math.PI * 2);
          ctx.fill();
        }
        if (valves.v3 && Math.abs(edgeFlows.v3) > 0.2) {
          ctx.strokeStyle = edgeFlows.v3 > 0 ? 'rgba(122, 229, 130, 0.35)' : 'rgba(76, 201, 240, 0.35)';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(692, 414);
          ctx.lineTo(692, 476);
          ctx.stroke();
          ctx.fillStyle = edgeFlows.v3 > 0 ? '#7ae582' : '#4cc9f0';
          ctx.beginPath();
          ctx.arc(692, MathUtils.lerp(416, 474, flowBead(edgeFlows.v3)), 3.8, 0, Math.PI * 2);
          ctx.fill();
        }
        if (valves.v4 && Math.abs(edgeFlows.v4) > 0.2) {
          ctx.strokeStyle = edgeFlows.v4 > 0 ? 'rgba(255, 209, 102, 0.32)' : 'rgba(76, 201, 240, 0.32)';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(535, 410);
          ctx.lineTo(535, 492);
          ctx.lineTo(668, 492);
          ctx.stroke();
          ctx.fillStyle = edgeFlows.v4 > 0 ? '#ffd166' : '#4cc9f0';
          ctx.beginPath();
          ctx.arc(MathUtils.lerp(535, 668, 1 - flowBead(edgeFlows.v4)), 492, 3.8, 0, Math.PI * 2);
          ctx.fill();
        }
        // HG -> Manometer link glowing vein & pulse dot
        ctx.strokeStyle = this.sim.puzzleReady ? 'rgba(122, 229, 130, 0.42)' : 'rgba(255, 190, 60, 0.34)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(730, 362);
        ctx.lineTo(760, 362);
        ctx.stroke();
        ctx.fillStyle = trimActive ? '#ffd166' : '#ff9f1c';
        ctx.beginPath();
        ctx.arc(MathUtils.lerp(730, 760, tFlow), 362, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Decorative static shutoff valve on upper background coolant pipe
      for (const [vx, vy] of [[488, 224]]) {
        ctx.fillStyle = '#5c2b2b';
        ctx.beginPath();
        ctx.arc(vx, vy, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1d1010';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Interactive Transfer Valve Handwheels (V1, V2, V3, V4) on Tank Interconnections
      for (const pv of CONFIG.PIPE_VALVES) {
        const standby = this.sim.tankNetwork.starterMode && pv.id !== 'v1';
        const isOpen = !standby && valves[pv.id];
        const hover = !standby && MathUtils.dist(this.input.pointer.x, this.input.pointer.y, pv.x, pv.y) <= pv.r;
        const eFlow = edgeFlows[pv.id] || 0;

        ctx.save();
        ctx.translate(pv.x, pv.y);
        if (isOpen && Math.abs(eFlow) > 0.2) {
          ctx.rotate(this.sim.time * 4 * (eFlow >= 0 ? 1 : -1));
        }
        ctx.fillStyle = standby ? '#262c36' : isOpen ? '#245c38' : '#7a2525';
        ctx.beginPath();
        ctx.arc(0, 0, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = standby ? '#455060' : hover ? '#ffd166' : isOpen ? '#7ae582' : '#1d1010';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.strokeStyle = standby ? '#5b6678' : isOpen ? '#b8f28b' : '#f28b82';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-8, 0);
        ctx.lineTo(8, 0);
        ctx.moveTo(0, -8);
        ctx.lineTo(0, 8);
        ctx.stroke();
        ctx.restore();

        // Compact V1/V2/V3 badge
        ctx.fillStyle = 'rgba(13, 17, 23, 0.88)';
        ctx.fillRect(pv.x - 13, pv.y - 24, 26, 12);
        ctx.fillStyle = standby ? '#6b7688' : isOpen ? '#7ae582' : '#ff8592';
        ctx.font = 'bold 9px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(standby ? 'STBY' : pv.label, pv.x, pv.y - 15);
      }

      const gs = this.sim.gameState;
      const blast = gs.tankStates.blastTank;
      const blastCol = stateColorOf(blast.state);

      // LEFT AIR-BLAST PRESSURE TANK (x=40..126, y=244..468)
      const tx = 40;
      const ty = 244;
      const tw = 86;
      const th = 224;

      const tankGrad = ctx.createLinearGradient(tx, 0, tx + tw, 0);
      tankGrad.addColorStop(0, '#202630');
      tankGrad.addColorStop(0.32, '#4c5769');
      tankGrad.addColorStop(0.68, '#2d3442');
      tankGrad.addColorStop(1, '#171b22');

      ctx.fillStyle = tankGrad;
      this._roundRect(ctx, tx, ty, tw, th, 36);
      ctx.fill();
      ctx.strokeStyle = blast.state === 'CRITICAL' ? '#ff4d6d' : '#101318';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Tank welded steel bands
      for (const bandY of [ty + 42, ty + 114, ty + 178]) {
        ctx.fillStyle = '#3b4352';
        ctx.fillRect(tx - 2, bandY, tw + 4, 10);
        ctx.strokeStyle = '#151920';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(tx - 2, bandY, tw + 4, 10);
      }

      // Tank legs down to steel floor pad (y=458..490)
      ctx.fillStyle = '#252c36';
      ctx.fillRect(tx + 12, ty + th - 10, 12, 32);
      ctx.fillRect(tx + tw - 24, ty + th - 10, 12, 32);
      ctx.fillStyle = '#3b4454';
      ctx.fillRect(tx + 6, 484, 24, 6);
      ctx.fillRect(tx + tw - 30, 484, 24, 6);

      // Tank stencil + status LED
      ctx.fillStyle = '#d8b467';
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('BLAST-01', tx + tw / 2, ty + 74);

      ctx.fillStyle = blastCol;
      ctx.beginPath();
      ctx.arc(tx + tw / 2, ty + 90, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Analog Dial Gauge
      ctx.fillStyle = '#11151c';
      ctx.beginPath();
      ctx.arc(tx + 33, ty + 148, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#b58942';
      ctx.lineWidth = 2;
      ctx.stroke();
      const bFrac = MathUtils.clamp(blast.pressure / 120, 0, 1);
      const tAngle = -Math.PI * 0.8 + bFrac * Math.PI * 1.4;
      ctx.strokeStyle = blastCol;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tx + 33, ty + 148);
      ctx.lineTo(tx + 33 + Math.cos(tAngle) * 10, ty + 148 + Math.sin(tAngle) * 10);
      ctx.stroke();

      // Sight-glass pressure bar with Safe Range markers on Blast Tank
      const sgX = tx + 58;
      const sgY = ty + 126;
      const sgH = 44;
      ctx.fillStyle = '#0c1016';
      ctx.fillRect(sgX, sgY, 10, sgH);
      const bSafeTop = sgY + sgH * (1 - blast.safeMax / 120);
      const bSafeBot = sgY + sgH * (1 - blast.safeMin / 120);
      ctx.fillStyle = 'rgba(122, 229, 130, 0.25)';
      ctx.fillRect(sgX, bSafeTop, 10, bSafeBot - bSafeTop);
      const bFillH = sgH * bFrac;
      ctx.fillStyle = blastCol;
      ctx.fillRect(sgX + 2, sgY + sgH - bFillH, 6, bFillH);
      ctx.strokeStyle = '#4c5769';
      ctx.lineWidth = 1;
      ctx.strokeRect(sgX, sgY, 10, sgH);

      // Numeric kPa readout on Blast Tank + flashing blowout countdown when critical
      ctx.fillStyle = blastCol;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.fillText(`${Math.round(blast.pressure)} kPa`, tx + tw / 2, ty + 202);

      if (blast.criticalTimer > 0) {
        const flash = 0.5 + 0.5 * Math.sin(this.sim.time * 18);
        ctx.strokeStyle = `rgba(255, 77, 109, ${flash})`;
        ctx.lineWidth = 3;
        this._roundRect(ctx, tx - 4, ty - 4, tw + 8, th + 8, 38);
        ctx.stroke();

        const rem = Math.max(0, CONFIG.BLOWOUT_THRESHOLD_SEC - blast.criticalTimer);
        ctx.fillStyle = `rgba(180, 20, 42, ${0.75 + 0.25 * flash})`;
        this._roundRect(ctx, tx + 3, ty + 14, tw - 6, 18, 4);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.fillText(`BLOWOUT ${rem.toFixed(1)}s`, tx + tw / 2, ty + 26);
      }

      // TWIN AUXILIARY CONDENSER TANKS (N2 at x=644, HG at x=692)
      for (const [cx, key, shortLabel] of [
        [644, 'condenserN2', 'N2'],
        [692, 'condenserHg', 'HG'],
      ]) {
        const tankInfo = gs.tankStates[key];
        const standby = tankInfo.enabled === false;
        const tCol = standby ? '#5b6678' : stateColorOf(tankInfo.state);

        const cGrad = ctx.createLinearGradient(cx, 0, cx + 38, 0);
        cGrad.addColorStop(0, standby ? '#1f252e' : '#28313d');
        cGrad.addColorStop(0.35, standby ? '#394250' : '#59677b');
        cGrad.addColorStop(1, '#1b2029');
        ctx.fillStyle = cGrad;
        this._roundRect(ctx, cx, 310, 38, 104, 15);
        ctx.fill();
        ctx.strokeStyle = !standby && tankInfo.state === 'CRITICAL' ? '#ff4d6d' : '#11151b';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Brass collar & state LED
        ctx.fillStyle = standby ? '#525b68' : '#b58441';
        ctx.fillRect(cx + 8, 302, 22, 10);
        ctx.fillStyle = tCol;
        ctx.beginPath();
        ctx.arc(cx + 19, 323, 4, 0, Math.PI * 2);
        ctx.fill();

        // Vertical sight-glass pressure bar with Safe Range bracket
        const barX = cx + 14;
        const barY = 334;
        const barH = 44;
        ctx.fillStyle = '#0b0e14';
        ctx.fillRect(barX, barY, 10, barH);
        if (!standby) {
          const sTop = barY + barH * (1 - tankInfo.safeMax / 120);
          const sBot = barY + barH * (1 - tankInfo.safeMin / 120);
          ctx.fillStyle = 'rgba(122, 229, 130, 0.25)';
          ctx.fillRect(barX, sTop, 10, sBot - sTop);
          const fillH = barH * MathUtils.clamp(tankInfo.pressure / 120, 0, 1);
          ctx.fillStyle = tCol;
          ctx.fillRect(barX + 2, barY + barH - fillH, 6, fillH);
        }
        ctx.strokeStyle = '#3b4454';
        ctx.lineWidth = 1;
        ctx.strokeRect(barX, barY, 10, barH);

        // Label & numeric kPa
        ctx.fillStyle = standby ? '#7d8899' : '#e5dcc8';
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(shortLabel, cx + 19, 391);
        ctx.fillStyle = tCol;
        ctx.font = 'bold 9px Consolas, monospace';
        ctx.fillText(standby ? 'STBY' : `${Math.round(tankInfo.pressure)}`, cx + 19, 404);

        if (!standby && tankInfo.criticalTimer > 0) {
          const flash = 0.5 + 0.5 * Math.sin(this.sim.time * 18);
          ctx.strokeStyle = `rgba(255, 77, 109, ${flash})`;
          ctx.lineWidth = 2.5;
          this._roundRect(ctx, cx - 3, 307, 44, 110, 16);
          ctx.stroke();
          const rem = Math.max(0, CONFIG.BLOWOUT_THRESHOLD_SEC - tankInfo.criticalTimer);
          ctx.fillStyle = `rgba(180, 20, 42, ${0.85 * flash + 0.15})`;
          ctx.fillRect(cx - 2, 286, 42, 13);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 9px Consolas, monospace';
          ctx.fillText(`${rem.toFixed(1)}s`, cx + 19, 296);
        }
      }
    }

    _drawConveyorBelts(ctx) {
      const conv = this.sim.gameState.conveyorDirections;
      const mano = this.sim.gameState.activationCount.manometer;
      const flash = this.sim.conveyorReversalFlash > 0
        ? 0.5 + 0.5 * Math.sin(this.sim.time * 22)
        : 0;

      const drawBelt = (x, y, w, h, offset, direction = 1, itemColor = '#d89b48') => {
        const rev = direction < 0;
        const accent = rev ? '#4cc9f0' : '#7ae582';

        // Steel frame
        ctx.fillStyle = '#252b36';
        this._roundRect(ctx, x, y, w, h, h * 0.5);
        ctx.fill();
        ctx.strokeStyle = flash > 0 ? '#4cc9f0' : rev ? '#2e6f8e' : '#10141a';
        ctx.lineWidth = flash > 0 ? 2.5 : 2;
        ctx.stroke();

        // Moving belt cleats & glowing directional chevrons driven by integrated offset
        ctx.save();
        this._roundRect(ctx, x + 2, y + 2, w - 4, h - 4, h * 0.45);
        ctx.clip();
        const cleatSpacing = 22;
        const shift = ((offset % cleatSpacing) + cleatSpacing) % cleatSpacing;
        ctx.strokeStyle = '#475163';
        ctx.lineWidth = 3;
        for (let cx = x - cleatSpacing + shift; cx < x + w + cleatSpacing; cx += cleatSpacing) {
          ctx.beginPath();
          ctx.moveTo(cx, y + 1);
          ctx.lineTo(cx, y + h - 1);
          ctx.stroke();
        }

        // Subtle directional belt arrows
        if (direction !== 0) {
          const arrowDir = direction >= 0 ? 1 : -1;
          ctx.strokeStyle = rev ? 'rgba(76, 201, 240, 0.55)' : 'rgba(122, 229, 130, 0.42)';
          ctx.lineWidth = 1.6;
          for (let ax = x - cleatSpacing + shift; ax < x + w + cleatSpacing; ax += cleatSpacing * 2) {
            const ay = y + h * 0.5;
            ctx.beginPath();
            ctx.moveTo(ax - 3 * arrowDir, ay - 3);
            ctx.lineTo(ax + 2 * arrowDir, ay);
            ctx.lineTo(ax - 3 * arrowDir, ay + 3);
            ctx.stroke();
          }
        }
        ctx.restore();

        // End rollers with rotating spokes synced to integrated belt offset
        const rollerAngle = offset / Math.max(4, h * 0.36);
        for (const rx of [x + h * 0.5, x + w - h * 0.5]) {
          ctx.fillStyle = '#6c7789';
          ctx.beginPath();
          ctx.arc(rx, y + h * 0.5, h * 0.36, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#1b2028';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          if (flash > 0) {
            ctx.strokeStyle = `rgba(76, 201, 240, ${flash * 0.85})`;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(rx, y + h * 0.5, h * 0.55 + (1 - flash) * 4, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.strokeStyle = accent;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(rx - Math.cos(rollerAngle) * h * 0.28, y + h * 0.5 - Math.sin(rollerAngle) * h * 0.28);
          ctx.lineTo(rx + Math.cos(rollerAngle) * h * 0.28, y + h * 0.5 + Math.sin(rollerAngle) * h * 0.28);
          ctx.stroke();
        }

        // Animated cargo / ore chunks riding the top surface smoothly
        const itemSpan = 68;
        const itemShift = ((offset % itemSpan) + itemSpan) % itemSpan;
        for (let ix = x + 16 + itemShift; ix < x + w - 18; ix += itemSpan) {
          ctx.fillStyle = itemColor;
          ctx.fillRect(ix - 8, y - 9, 16, 9);
          ctx.strokeStyle = '#1a140d';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(ix - 8, y - 9, 16, 9);
        }
      };

      // 1. Upper Ore Feed Conveyor feeding into Reagent Hopper (x=24..258, y=132)
      drawBelt(24, 132, 234, 16, conv.upperOffset, conv.upperFeed, this.sim.nextReagent.color);
      // Support struts under upper conveyor
      ctx.fillStyle = '#333b49';
      ctx.fillRect(58, 148, 8, 34);
      ctx.fillRect(194, 148, 8, 34);

      // Upper conveyor direction badge
      const upRev = conv.upperFeed < 0;
      ctx.fillStyle = 'rgba(13, 17, 23, 0.9)';
      this._roundRect(ctx, 84, 150, 88, 14, 3);
      ctx.fill();
      ctx.strokeStyle = upRev ? '#4cc9f0' : '#4a5568';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.font = 'bold 9px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = upRev ? '#4cc9f0' : '#7ae582';
      ctx.fillText(upRev ? '<< REV FEED' : 'FWD FEED >>', 128, 160);

      // 2. Lower Ingot Output Conveyor (x=472..736, y=424)
      drawBelt(472, 424, 264, 18, conv.lowerOffset, conv.lowerOutput, '#c89242');
      // Conveyor legs down to floor plinth
      ctx.fillStyle = '#2d3440';
      ctx.fillRect(496, 442, 10, 30);
      ctx.fillRect(702, 442, 10, 30);

      // Compact belt direction & 3-activation reversal badge on Lower Conveyor frame
      const rev = conv.lowerOutput < 0;
      const stepMod = mano % 3;
      ctx.fillStyle = 'rgba(13, 17, 23, 0.9)';
      this._roundRect(ctx, 514, 445, 114, 15, 3);
      ctx.fill();
      ctx.strokeStyle = rev ? '#4cc9f0' : '#4a5568';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.font = 'bold 9px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = rev ? '#4cc9f0' : '#7ae582';
      ctx.fillText(
        `${rev ? '<< REV' : 'FWD >>'} · ACT ${stepMod}/3`,
        571,
        456
      );
    }

    _drawMetalPlatformsAndSlagChannel(ctx) {
      // 1. Upper Gantry Catwalk spanning left wall to central column (x=18..444, y=178)
      ctx.fillStyle = '#262d38';
      ctx.fillRect(18, 182, 426, 9);
      ctx.strokeStyle = '#11151b';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(18, 182, 426, 9);

      // Catwalk safety handrail (only on open left span x=24..186 so it doesn't cross hopper)
      ctx.strokeStyle = '#6f7b8f';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(24, 164);
      ctx.lineTo(186, 164);
      for (let px = 28; px <= 186; px += 32) {
        ctx.moveTo(px, 164);
        ctx.lineTo(px, 182);
      }
      ctx.stroke();

      // 2. Main 2.5D Steel Floor Deck Platform (y=464..558)
      ctx.fillStyle = this._getDeckGrad(ctx);
      ctx.fillRect(18, 464, 736, 94);

      // Perspective steel plate seams across the walkable foundry deck
      ctx.strokeStyle = 'rgba(130, 150, 180, 0.14)';
      ctx.lineWidth = 1.5;
      for (let gx = 48; gx <= 720; gx += 68) {
        const topX = 380 + (gx - 380) * 0.88;
        ctx.beginPath();
        ctx.moveTo(topX, 464);
        ctx.lineTo(gx, 546);
        ctx.stroke();
      }
      for (const gy of [488, 516]) {
        ctx.beginPath();
        ctx.moveTo(20, gy);
        ctx.lineTo(752, gy);
        ctx.stroke();
      }

      // Back wall baseboard curb & raised Conveyor Plinth
      ctx.fillStyle = '#181d26';
      ctx.fillRect(18, 462, 736, 6);

      ctx.fillStyle = '#222936';
      ctx.fillRect(490, 464, 226, 16);
      ctx.strokeStyle = '#11151c';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(490, 464, 226, 16);

      // Adjacent Floor Transfer Roller Strip (x=468..658, y=480..497) synced with lower belt
      const conv = this.sim.gameState.conveyorDirections;
      const rev = conv.lowerOutput < 0;
      const trackShift = ((conv.lowerOffset * 1.45 % 20) + 20) % 20;
      ctx.fillStyle = '#191f28';
      ctx.fillRect(468, 480, 190, 17);
      ctx.strokeStyle = rev ? '#2f6c8a' : '#3a4659';
      ctx.lineWidth = 1;
      ctx.strokeRect(468, 480, 190, 17);

      ctx.save();
      ctx.beginPath();
      ctx.rect(469, 481, 188, 15);
      ctx.clip();
      const arrowDir = conv.lowerOutput >= 0 ? 1 : -1;
      ctx.strokeStyle = rev ? 'rgba(76, 201, 240, 0.55)' : 'rgba(255, 183, 3, 0.45)';
      ctx.lineWidth = 1.6;
      for (let tx = 452 + trackShift; tx < 672; tx += 20) {
        ctx.beginPath();
        ctx.moveTo(tx - 4 * arrowDir, 484);
        ctx.lineTo(tx + 3 * arrowDir, 488.5);
        ctx.lineTo(tx - 4 * arrowDir, 493);
        ctx.stroke();
      }
      ctx.restore();

      // Right-strip illuminated direction cap badge
      ctx.fillStyle = rev ? '#4cc9f0' : '#7ae582';
      ctx.font = 'bold 9px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(rev ? '<<' : '>>', 478, 491);
      ctx.fillText(rev ? '<<' : '>>', 648, 491);

      // Level 3+: Second Front Shuttle Conveyor Belt (x=186..418, y=516..532)
      if (conv.shuttleActive) {
        const sDir = conv.frontShuttle >= 0 ? 1 : -1;
        const sRev = conv.frontShuttle < 0;
        const sShift = ((conv.shuttleOffset % 20) + 20) % 20;

        ctx.fillStyle = '#181e27';
        ctx.fillRect(186, 516, 232, 16);
        ctx.strokeStyle = sRev ? '#2f6c8a' : '#8b6a3e';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(186, 516, 232, 16);

        ctx.save();
        ctx.beginPath();
        ctx.rect(187, 517, 230, 14);
        ctx.clip();
        ctx.strokeStyle = sRev ? 'rgba(76, 201, 240, 0.72)' : 'rgba(255, 183, 3, 0.72)';
        ctx.lineWidth = 1.8;
        for (let sx = 170 + sShift; sx < 434; sx += 20) {
          ctx.beginPath();
          ctx.moveTo(sx - 4 * sDir, 520);
          ctx.lineTo(sx + 3 * sDir, 524);
          ctx.lineTo(sx - 4 * sDir, 528);
          ctx.stroke();
        }
        ctx.restore();

        // Clear end-cap direction beacons on Front Shuttle Conveyor
        ctx.fillStyle = 'rgba(13, 17, 23, 0.92)';
        ctx.fillRect(268, 533, 68, 12);
        ctx.fillStyle = sRev ? '#4cc9f0' : '#ffd166';
        ctx.font = 'bold 8px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(sRev ? '<< SHUTTLE' : 'SHUTTLE >>', 302, 542);
      }

      // Floor Molten-Slag Runnel Channels (recessed liquid/cooling phases before hardening into 2.5D crusts)
      this._drawFloorSlagChannels(ctx);

      // Front steel edge beam & hazard trim (y=544..558)
      ctx.fillStyle = '#2b323f';
      ctx.fillRect(18, 544, 736, 14);
      ctx.strokeStyle = '#10141a';
      ctx.lineWidth = 2;
      ctx.strokeRect(18, 544, 736, 14);

      // Caution hazard stripes along platform lip
      ctx.save();
      ctx.beginPath();
      ctx.rect(20, 546, 732, 8);
      ctx.clip();
      for (let sx = 12; sx < 760; sx += 24) {
        ctx.fillStyle = '#d49a2a';
        ctx.beginPath();
        ctx.moveTo(sx, 554);
        ctx.lineTo(sx + 10, 554);
        ctx.lineTo(sx + 18, 546);
        ctx.lineTo(sx + 8, 546);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 3. GLOWING MOLTEN-SLAG CHANNEL / FOUNDRY TRENCH (y=558..580)
      const trenchX = 20;
      const trenchY = 558;
      const trenchW = 732;
      const trenchH = 22;

      // Dark stone-lined channel walls
      ctx.fillStyle = '#120b09';
      ctx.fillRect(trenchX, trenchY, trenchW, trenchH);

      // Flowing molten slag gradient responsive to foundry temperature & quench cooling
      const trenchHeat = MathUtils.clamp((this.sim.temperature - 420) / 560, 0.18, 1);
      const quenchChill = MathUtils.clamp(this.sim.gameState.coolingTimers.slagQuench / 2.0, 0, 1);
      const effectiveHeat = Math.max(0.15, trenchHeat - quenchChill * 0.45);
      const slagGrad = ctx.createLinearGradient(0, trenchY, 0, trenchY + trenchH);
      slagGrad.addColorStop(0, effectiveHeat > 0.65 ? '#ff9f1c' : '#d45a1e');
      slagGrad.addColorStop(0.45, effectiveHeat > 0.5 ? '#ff5400' : '#9c2d14');
      slagGrad.addColorStop(1, '#541208');
      ctx.fillStyle = slagGrad;
      ctx.fillRect(trenchX + 2, trenchY + 4, trenchW - 4, trenchH - 6);

      // Animated bright magma ripples & cooling slag crusts scaled by thermal state
      ctx.save();
      ctx.beginPath();
      ctx.rect(trenchX + 2, trenchY + 4, trenchW - 4, trenchH - 6);
      ctx.clip();
      const flow = (this.sim.time * (26 + effectiveHeat * 24)) % 80;
      for (let rx = trenchX - 80 + flow; rx < trenchX + trenchW; rx += 80) {
        ctx.fillStyle = `rgba(255, 240, 160, ${0.22 + effectiveHeat * 0.36})`;
        ctx.beginPath();
        ctx.ellipse(rx + 22, trenchY + 11, 18, 3, 0, 0, Math.PI * 2);
        ctx.fill();

        const crustScale = 1 + (1 - effectiveHeat) * 0.65;
        ctx.fillStyle = `rgba(38, 22, 18, ${0.58 + (1 - effectiveHeat) * 0.34})`;
        ctx.beginPath();
        ctx.ellipse(rx + 56, trenchY + 13, 14 * crustScale, 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Heavy iron floor grates spanning over the slag trench
      ctx.fillStyle = '#252a34';
      for (let gx = 36; gx < trenchX + trenchW - 20; gx += 46) {
        ctx.fillRect(gx, trenchY, 8, trenchH);
      }
      ctx.strokeStyle = '#14171e';
      ctx.lineWidth = 2;
      ctx.strokeRect(trenchX, trenchY, trenchW, trenchH);
    }

    _drawFloorSlagChannels(ctx) {
      for (const ch of this.sim.slagChannels) {
        // Recessed iron runnel trough base
        ctx.fillStyle = '#141820';
        this._roundRect(ctx, ch.x, ch.y, ch.w, ch.h, 4);
        ctx.fill();
        ctx.strokeStyle = '#2c3442';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        if (ch.phase === 'DORMANT') {
          ctx.strokeStyle = '#242b36';
          ctx.lineWidth = 1.5;
          for (let gx = ch.x + 10; gx < ch.x + ch.w - 6; gx += 12) {
            ctx.beginPath();
            ctx.moveTo(gx, ch.y + 3);
            ctx.lineTo(gx, ch.y + ch.h - 3);
            ctx.stroke();
          }
          continue;
        }

        if (ch.phase === 'COOLING') {
          const heatT = MathUtils.clamp((ch.tempC - 260) / 840, 0, 1);
          const warn = ch.countdown <= 3.5;
          const pulse = warn ? 0.55 + 0.45 * Math.sin(this.sim.time * 16) : 0;

          // Temperature-shifted magma fill (gold-orange -> crimson -> cooling purple-ash)
          const r = Math.round(MathUtils.lerp(95, 255, heatT));
          const g = Math.round(MathUtils.lerp(42, 165, heatT * heatT));
          const b = Math.round(MathUtils.lerp(56, 26, heatT));
          ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
          this._roundRect(ctx, ch.x + 2, ch.y + 2, ch.w - 4, ch.h - 4, 3);
          ctx.fill();

          // Creeping dark crust plates narrowing inward as temperature drops
          ctx.save();
          this._roundRect(ctx, ch.x + 2, ch.y + 2, ch.w - 4, ch.h - 4, 3);
          ctx.clip();
          const crustWidth = (1 - heatT) * (ch.w * 0.36);
          ctx.fillStyle = '#33292f';
          ctx.fillRect(ch.x, ch.y, crustWidth, ch.h);
          ctx.fillRect(ch.x + ch.w - crustWidth, ch.y, crustWidth, ch.h);

          // Glowing liquid shimmer & thermal crackle specks along remaining hot core
          const shimmerX = ch.x + ((this.sim.time * 28 * heatT) % ch.w);
          ctx.fillStyle = `rgba(255, 240, 175, ${0.15 + heatT * 0.55})`;
          ctx.fillRect(shimmerX - 8, ch.y + 5, 16, ch.h - 10);
          if (heatT < 0.72) {
            ctx.fillStyle = `rgba(255, 190, 90, ${0.4 + 0.35 * Math.sin(this.sim.time * 14 + ch.id)})`;
            for (let ex = ch.x + 12; ex < ch.x + ch.w - 10; ex += 18) {
              ctx.fillRect(ex, ch.y + 4 + ((ex + ch.id * 3) % 6), 2, 2);
            }
          }
          ctx.restore();

          // Timed warning rim & countdown pill above cooling channel
          ctx.strokeStyle = warn ? `rgba(255, 183, 3, ${pulse})` : '#ff7b29';
          ctx.lineWidth = warn ? 2.2 : 1.3;
          this._roundRect(ctx, ch.x - 1, ch.y - 1, ch.w + 2, ch.h + 2, 4);
          ctx.stroke();

          const cx = ch.x + ch.w * 0.5;
          ctx.fillStyle = warn ? 'rgba(64, 24, 12, 0.92)' : 'rgba(13, 17, 23, 0.88)';
          this._roundRect(ctx, cx - 34, ch.y - 14, 68, 12, 3);
          ctx.fill();
          ctx.strokeStyle = warn ? '#ffb703' : '#7d4e2d';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = warn ? '#ffd166' : '#ff9f1c';
          ctx.font = 'bold 8px Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`${Math.round(ch.tempC)}°C · ${ch.countdown.toFixed(1)}s`, cx, ch.y - 5);
        }
      }
    }

    _drawWarningLights(ctx) {
      const activeLeaks = this.sim.leaks.some((l) => l.active);
      const pState = this.sim.manometer.pressureState;
      const lowHull = this.sim.integrity < 30;
      const isCritical = pState === 'CRITICAL' || lowHull;
      const isWarning = !isCritical && (pState === 'WARNING' || activeLeaks);
      const alertMode = isCritical || isWarning;

      const beacons = [
        { x: 453, y: 108 },
        { x: 745, y: 108 },
        { x: 1253, y: 108 },
      ];

      for (let i = 0; i < beacons.length; i++) {
        const b = beacons[i];
        const phase = this.sim.time * (isCritical ? 13 : isWarning ? 6 : 2.4) + i * 1.4;
        const pulse = 0.45 + 0.55 * Math.max(0, Math.sin(phase));
        const color = isCritical ? '255, 56, 86' : isWarning ? '255, 175, 24' : '122, 229, 130';

        // Volumetric warning glow cone + rotating beacon sweep beam when active
        const cone = ctx.createRadialGradient(b.x, b.y, 2, b.x, b.y, isCritical ? 72 : isWarning ? 50 : 30);
        cone.addColorStop(0, `rgba(${color}, ${0.72 * pulse})`);
        cone.addColorStop(1, `rgba(${color}, 0)`);
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.arc(b.x, b.y, alertMode ? 64 : 30, 0, Math.PI * 2);
        ctx.fill();

        if (alertMode) {
          const sweepAngle = (this.sim.time * (isCritical ? 5.2 : 2.8) + i * 2.1) % (Math.PI * 2);
          const sweepLen = isCritical ? 46 : 32;
          ctx.fillStyle = `rgba(${color}, ${0.22 * pulse})`;
          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(b.x + Math.cos(sweepAngle - 0.25) * sweepLen, b.y + Math.sin(sweepAngle - 0.25) * sweepLen);
          ctx.lineTo(b.x + Math.cos(sweepAngle + 0.25) * sweepLen, b.y + Math.sin(sweepAngle + 0.25) * sweepLen);
          ctx.closePath();
          ctx.fill();
        }

        // Beacon housing & glass dome
        ctx.fillStyle = '#2b323e';
        ctx.fillRect(b.x - 8, b.y + 4, 16, 6);
        ctx.fillStyle = `rgba(${color}, ${0.45 + 0.55 * pulse})`;
        ctx.beginPath();
        ctx.arc(b.x, b.y + 2, 7, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#141820';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    _drawConnectingManifold(ctx) {
      // Main brass/copper conduit from Crucible (x=395) -> Gauge (x=605) -> Manometer Left Limb (x=855)
      const pipeY = 274;
      ctx.fillStyle = this._getManifoldGrad(ctx);
      ctx.fillRect(390, pipeY - 12, 465, 24);
      ctx.strokeStyle = '#24180c';
      ctx.lineWidth = 2;
      ctx.strokeRect(390, pipeY - 12, 465, 24);

      // Animated pressure pulse packets traveling along main manifold conduit
      const pRatio = MathUtils.clamp(this.sim.pressure / CONFIG.PRESSURE_MAX, 0.15, 1);
      const pulseCol = this.sim.puzzleReady
        ? '122, 229, 130'
        : this.sim.pressure >= CONFIG.REDLINE_KPA
          ? '255, 77, 109'
          : '255, 185, 65';
      const pulseAlpha = 0.18 + 0.26 * pRatio;
      ctx.fillStyle = `rgba(${pulseCol}, ${pulseAlpha * 0.45})`;
      ctx.fillRect(394, pipeY - 4, 456, 8);
      const waveSpan = 110;
      const waveShift = (this.sim.time * (55 + pRatio * 95)) % waveSpan;
      ctx.fillStyle = `rgba(${pulseCol}, ${pulseAlpha})`;
      for (let px = 398 + waveShift; px < 845; px += waveSpan) {
        this._roundRect(ctx, px - 14, pipeY - 3, 28, 6, 3);
        ctx.fill();
      }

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

      // Next reagent indicator inside hopper (Calm Mode notice on Level 1 starter)
      const next = this.sim.nextReagent;
      const isStarter = this.sim.batchIndex === 0;
      ctx.fillStyle = '#12161d';
      this._roundRect(ctx, cx - 50, 104, 100, 26, 4);
      ctx.fill();
      ctx.fillStyle = isStarter ? '#7ae582' : next.color;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(isStarter ? 'CALM BAY' : `NEXT: ${next.label}`, cx, 121);

      // Countdown bar for next reagent
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(cx - 34, 136, 68, 5);
      if (isStarter) {
        ctx.fillStyle = 'rgba(122, 229, 130, 0.45)';
        ctx.fillRect(cx - 34, 136, 68, 5);
      } else {
        const pct = MathUtils.clamp(1 - this.sim.reagentTimer / batch.reagentInterval, 0, 1);
        ctx.fillStyle = next.color;
        ctx.fillRect(cx - 34, 136, 68 * pct, 5);
      }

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

      // Animated Accordion Bellows feeding the Furnace Hearth (x=130..180, y=432..480)
      const compress = this.sim.bellowsPower * 14;
      const bLeft = 130 + compress * 0.5;
      const bRight = 180;
      ctx.fillStyle = '#5a3a22';
      ctx.beginPath();
      ctx.moveTo(bLeft, 436);
      ctx.lineTo(bRight, 446);
      ctx.lineTo(bRight, 470);
      ctx.lineTo(bLeft, 480);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#24160b';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Accordion pleats
      ctx.strokeStyle = '#8b5e34';
      ctx.lineWidth = 1.5;
      for (let i = 1; i <= 3; i++) {
        const px = MathUtils.lerp(bLeft, bRight, i / 4);
        const halfH = MathUtils.lerp(20, 12, i / 4);
        ctx.beginPath();
        ctx.moveTo(px, 458 - halfH);
        ctx.lineTo(px, 458 + halfH);
        ctx.stroke();
      }
      // Blast tuyere nozzle into firebox
      ctx.fillStyle = '#4e5868';
      ctx.fillRect(176, 453, 18, 10);

      // Slag Tap Spout & Molten Trickle on right flank into the Floor Slag Trench
      ctx.fillStyle = '#3b4250';
      ctx.beginPath();
      ctx.moveTo(404, 412);
      ctx.lineTo(438, 426);
      ctx.lineTo(438, 436);
      ctx.lineTo(398, 424);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#181c24';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Glowing molten slag stream pouring from spout into trench (x=434, y=432..562)
      const streamPulse = 2.6 + Math.sin(this.sim.time * 12) * 0.8;
      const streamGrad = ctx.createLinearGradient(434, 432, 434, 562);
      streamGrad.addColorStop(0, '#ffd166');
      streamGrad.addColorStop(0.5, '#ff6b1a');
      streamGrad.addColorStop(1, '#e63900');
      ctx.strokeStyle = streamGrad;
      ctx.lineWidth = streamPulse;
      ctx.beginPath();
      ctx.moveTo(435, 432);
      ctx.quadraticCurveTo(438, 496, 434, 562);
      ctx.stroke();

      // Furnace Structural Steel Buttress Pillars & Hearth Frame
      ctx.fillStyle = '#1a1f28';
      this._roundRect(ctx, 174, 430, 252, 56, 8);
      ctx.fill();
      ctx.strokeStyle = '#525d70';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Brick-lined Firebox Arched Opening
      ctx.fillStyle = '#100c0b';
      this._roundRect(ctx, 198, 438, 204, 40, 12);
      ctx.fill();
      ctx.strokeStyle = '#734c29';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Iron tie-rod braces flanking crucible
      for (const rx of [180, 412]) {
        ctx.fillStyle = '#353d4b';
        ctx.fillRect(rx, 260, 8, 176);
        ctx.strokeStyle = '#151920';
        ctx.lineWidth = 1;
        ctx.strokeRect(rx, 260, 8, 176);
      }

      // Flame intensity & warm hearth bloom
      const flamePower = MathUtils.clamp(0.35 + this.sim.bellowsPower * 0.75 - this.sim.ventOpen * 0.2, 0.15, 1.15);
      const hearthPulse = 0.26 + 0.12 * Math.sin(this.sim.time * 11) + this.sim.bellowsPower * 0.28;
      const hearthGlow = ctx.createRadialGradient(cx, 458, 12, cx, 458, 135);
      hearthGlow.addColorStop(0, `rgba(255, 155, 45, ${hearthPulse})`);
      hearthGlow.addColorStop(1, 'rgba(255, 110, 20, 0)');
      ctx.fillStyle = hearthGlow;
      ctx.beginPath();
      ctx.arc(cx, 458, 135, 0, Math.PI * 2);
      ctx.fill();

      for (let i = -2; i <= 2; i++) {
        const fx = cx + i * 32;
        const flicker = Math.sin(this.sim.time * 18 + i * 2.1) * 5;
        const fh = (26 + flicker) * flamePower;

        const flameGrad = ctx.createLinearGradient(fx, 474, fx, 474 - fh);
        flameGrad.addColorStop(0, this.sim.bellowsPower > 0.35 ? '#3a86ff' : '#ff5400');
        flameGrad.addColorStop(0.55, '#ff9e00');
        flameGrad.addColorStop(1, '#fff3b0');

        ctx.fillStyle = flameGrad;
        ctx.beginPath();
        ctx.moveTo(fx - 14, 474);
        ctx.quadraticCurveTo(fx, 474 - fh * 1.35, fx + 14, 474);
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
      ctx.lineTo(396, 424);
      ctx.quadraticCurveTo(300, 446, 204, 424);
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
      this._roundRect(ctx, 206, 300, 188, 112, 16);
      ctx.clip();

      // Dark interior above molten line
      ctx.fillStyle = '#120d0c';
      ctx.fillRect(206, 300, 188, 112);

      // Molten alloy surface wave (dual harmonic) & luminous meniscus highlight
      const surfaceY = 344;
      const moltenGrad = ctx.createLinearGradient(0, surfaceY - 10, 0, 414);
      moltenGrad.addColorStop(0, batch.moltenCore);
      moltenGrad.addColorStop(0.35, batch.moltenColor);
      moltenGrad.addColorStop(1, '#7a1c08');

      ctx.fillStyle = moltenGrad;
      ctx.beginPath();
      ctx.moveTo(204, 416);
      ctx.lineTo(204, surfaceY);
      const agitate = 2.5 + this.sim.bellowsPower * 4 + (this.sim.pressure > 85 ? 4 : 0);
      for (let x = 206; x <= 396; x += 10) {
        const wy =
          surfaceY +
          Math.sin(x * 0.06 + this.sim.time * 5.2) * agitate +
          Math.sin(x * 0.13 - this.sim.time * 7.6) * (agitate * 0.38);
        ctx.lineTo(x, wy);
      }
      ctx.lineTo(396, 416);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 245, 195, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 206; x <= 394; x += 10) {
        const wy =
          surfaceY +
          Math.sin(x * 0.06 + this.sim.time * 5.2) * agitate +
          Math.sin(x * 0.13 - this.sim.time * 7.6) * (agitate * 0.38);
        if (x === 206) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();

      // Glass window highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.fillRect(216, 306, 22, 100);

      ctx.restore();

      // Window brass bezel
      ctx.strokeStyle = '#c9974c';
      ctx.lineWidth = 3;
      this._roundRect(ctx, 206, 300, 188, 112, 16);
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

      const pState = this.sim.manometer.pressureState;
      const stateColor =
        pState === 'CRITICAL'
          ? '#ff4d6d'
          : pState === 'WARNING'
            ? '#ffb703'
            : '#7ae582';

      // Cast-iron & brass gauge backing plate (border responds to SAFE / WARNING / CRITICAL)
      const boardGrad = ctx.createLinearGradient(boardX, boardY, boardX, boardY + boardH);
      boardGrad.addColorStop(0, '#1f2530');
      boardGrad.addColorStop(1, '#141820');
      ctx.fillStyle = boardGrad;
      this._roundRect(ctx, boardX, boardY, boardW, boardH, 14);
      ctx.fill();
      ctx.strokeStyle = pState === 'CRITICAL'
        ? (Math.sin(this.sim.time * 14) > 0 ? '#ff4d6d' : '#8a2334')
        : pState === 'WARNING'
          ? '#c78a26'
          : '#a3773c';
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
      ctx.fillText('MOLTEN-SLAG U-TUBE MANOMETER', boardX + boardW / 2, boardY + 28);

      // Geometry of the U-Tube (sized cleanly to make room for Secondary Aux-Node Manometer at x=1046..1114)
      const leftX = 832;
      const rightX = 974;
      const tubeTopY = 172;
      const tubeBottomY = 486;
      const tubeRadius = 17;
      const uBendCenterX = (leftX + rightX) * 0.5;
      const uBendRadius = (rightX - leftX) * 0.5;

      // Map physical column heights (50..950 mm) & kPa -> vertical Y along limbs
      const kpa = this.sim.manometer.mercuryKpa;
      const leftHeightMm = this.sim.manometer.leftHeightMm;
      const rightHeightMm = this.sim.manometer.rightHeightMm;
      const heightDiffMm = this.sim.manometer.heightDiffMm;
      const deltaP = this.sim.manometer.deltaP;
      const trimKpa = this.sim.manometer.balanceTrimKpa;
      const slosh = this.sim.manometer.sloshWave;

      const kpaToY = (val) => {
        const t = MathUtils.clamp(val / CONFIG.PRESSURE_MAX, 0, 1);
        return MathUtils.lerp(tubeBottomY - 12, tubeTopY + 18, t);
      };
      const heightToY = (mm) => {
        const t = MathUtils.clamp(
          (mm - CONFIG.COLUMN_MIN_MM) / (CONFIG.COLUMN_MAX_MM - CONFIG.COLUMN_MIN_MM),
          0,
          1
        );
        return MathUtils.lerp(tubeBottomY - 12, tubeTopY + 18, t);
      };

      const rightSurfaceY = MathUtils.clamp(heightToY(rightHeightMm) + slosh, tubeTopY + 14, tubeBottomY - 6);
      const leftSurfaceY = MathUtils.clamp(heightToY(leftHeightMm) - slosh, tubeTopY + 14, tubeBottomY - 6);

      // Connecting brass pressure-feed pipe from manifold (x=760, y=274) into top of Left Column
      ctx.strokeStyle = '#9c6e3b';
      ctx.lineWidth = 8;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(boardX, 274);
      ctx.lineTo(790, 274);
      ctx.lineTo(790, 144);
      ctx.lineTo(leftX, 144);
      ctx.lineTo(leftX, tubeTopY - 6);
      ctx.stroke();

      // Connecting trim manifold pipe from right column top cap to interactive Trim Piston panel
      ctx.strokeStyle = '#7d5f3e';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(rightX, tubeTopY - 6);
      ctx.lineTo(rightX, 144);
      ctx.lineTo(1174, 144);
      ctx.lineTo(1174, 160);
      ctx.stroke();

      // Animated Brass Counterweight / Trim Piston inside top of Right Limb
      const pistonOffset = (-trimKpa / 25) * 12;
      const pistonY = tubeTopY - 2 + pistonOffset;
      ctx.fillStyle = '#c5934c';
      ctx.fillRect(rightX - 3, 144, 6, pistonY - 144);
      ctx.fillStyle = '#e6c27a';
      ctx.fillRect(rightX - 10, pistonY, 20, 7);
      ctx.strokeStyle = '#2d1e0d';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(rightX - 10, pistonY, 20, 7);

      // Draw Target Pressure Band behind Right Limb
      const batch = this.sim.currentBatch;
      const bandTopY = kpaToY(this.sim.targetCenter + batch.bandWidth * 0.5);
      const bandBotY = kpaToY(this.sim.targetCenter - batch.bandWidth * 0.5);
      const coreTopY = kpaToY(this.sim.targetCenter + batch.bandWidth * 0.175);
      const coreBotY = kpaToY(this.sim.targetCenter - batch.bandWidth * 0.175);

      ctx.fillStyle = this.sim.inZone
        ? 'rgba(122, 229, 130, 0.25)'
        : 'rgba(122, 229, 130, 0.12)';
      this._roundRect(ctx, rightX - 38, bandTopY, 76, Math.max(8, bandBotY - bandTopY), 6);
      ctx.fill();
      ctx.strokeStyle = this.sim.inZone ? '#7ae582' : '#4a8c57';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Successful balance lock expanding pulse halo
      if (this.sim.balancePulseTimer > 0 || this.sim.puzzleReady) {
        const pulseAmt = this.sim.balancePulseTimer > 0
          ? this.sim.balancePulseTimer
          : 0.35 + 0.25 * Math.sin(this.sim.time * 7);
        const expand = this.sim.balancePulseTimer > 0 ? (1 - this.sim.balancePulseTimer) * 8 : 2;
        ctx.strokeStyle = `rgba(122, 229, 130, ${MathUtils.clamp(pulseAmt, 0.15, 0.85)})`;
        ctx.lineWidth = 2;
        this._roundRect(
          ctx,
          rightX - 38 - expand,
          bandTopY - expand * 0.5,
          76 + expand * 2,
          Math.max(8, bandBotY - bandTopY) + expand,
          8
        );
        ctx.stroke();
      }

      // Golden Core band inside Target Zone
      ctx.fillStyle = this.sim.inCore
        ? 'rgba(255, 209, 102, 0.48)'
        : 'rgba(255, 209, 102, 0.24)';
      ctx.fillRect(rightX - 34, coreTopY, 68, Math.max(4, coreBotY - coreTopY));

      // Redline & Stall markers on right scale
      const redY = kpaToY(CONFIG.REDLINE_KPA);
      const stallY = kpaToY(CONFIG.STALL_KPA);

      ctx.fillStyle = 'rgba(230, 57, 70, 0.16)';
      ctx.fillRect(rightX + 24, tubeTopY + 12, 40, redY - (tubeTopY + 12));
      ctx.fillStyle = 'rgba(76, 201, 240, 0.14)';
      ctx.fillRect(rightX + 24, stallY, 40, tubeBottomY - 18 - stallY);

      // Scale Ticks (0 to 120 kPa)
      ctx.font = '10px Consolas, monospace';
      ctx.textAlign = 'left';
      for (let v = 0; v <= 120; v += 10) {
        const ty = kpaToY(v);
        const major = v % 20 === 0;
        ctx.strokeStyle = v >= CONFIG.REDLINE_KPA ? '#ff5c6c' : v <= CONFIG.STALL_KPA ? '#4cc9f0' : '#9aa4b2';
        ctx.lineWidth = major ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(rightX + 22, ty);
        ctx.lineTo(rightX + (major ? 35 : 29), ty);
        ctx.stroke();

        if (major) {
          ctx.fillStyle = v >= CONFIG.REDLINE_KPA ? '#ff8592' : '#d5ccb8';
          ctx.fillText(`${v}`, rightX + 38, ty + 3.5);
        }
      }

      // Column labels tucked cleanly in the collar gap
      ctx.textAlign = 'center';
      ctx.fillStyle = '#d5ccb8';
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.fillText('CRUCIBLE (L)', leftX, tubeTopY - 11);
      ctx.fillText('BALANCE (R)', rightX, tubeTopY - 11);

      // Draw Glass U-Tube Cavity (dark interior)
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#0c0d12';
      ctx.lineWidth = tubeRadius * 2;
      ctx.beginPath();
      ctx.moveTo(leftX, tubeTopY);
      ctx.lineTo(leftX, tubeBottomY);
      ctx.arc(uBendCenterX, tubeBottomY, uBendRadius, Math.PI, 0, true);
      ctx.lineTo(rightX, tubeTopY);
      ctx.stroke();

      // Ambient molten radiance behind U-tube
      const slagGlow = ctx.createRadialGradient(uBendCenterX, 390, 20, uBendCenterX, 390, 175);
      slagGlow.addColorStop(0, 'rgba(255, 110, 24, 0.22)');
      slagGlow.addColorStop(1, 'rgba(255, 110, 24, 0)');
      ctx.fillStyle = slagGlow;
      ctx.fillRect(leftX - 40, tubeTopY, rightX - leftX + 80, tubeBottomY - tubeTopY + 105);

      // Animated Molten-Slag Liquid Fill inside U-Tube
      const slagGrad = ctx.createLinearGradient(leftX - tubeRadius, 0, rightX + tubeRadius, 0);
      slagGrad.addColorStop(0, '#8f1d06');
      slagGrad.addColorStop(0.18, '#ff5400');
      slagGrad.addColorStop(0.5, '#ff9f1c');
      slagGrad.addColorStop(0.82, '#ff5400');
      slagGrad.addColorStop(1, '#7a1504');

      ctx.strokeStyle = slagGrad;
      ctx.lineWidth = tubeRadius * 1.48;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(leftX, leftSurfaceY);
      ctx.lineTo(leftX, tubeBottomY);
      ctx.arc(uBendCenterX, tubeBottomY, uBendRadius, Math.PI, 0, true);
      ctx.lineTo(rightX, rightSurfaceY);
      ctx.stroke();

      // Animated rising incandescent slag bubbles & shimmer inside both columns
      ctx.save();
      ctx.beginPath();
      ctx.rect(leftX - tubeRadius * 0.72, leftSurfaceY + 4, tubeRadius * 1.44, tubeBottomY - leftSurfaceY);
      ctx.rect(rightX - tubeRadius * 0.72, rightSurfaceY + 4, tubeRadius * 1.44, tubeBottomY - rightSurfaceY);
      ctx.clip();

      for (let i = 0; i < 6; i++) {
        const phaseL = (this.sim.time * (0.45 + i * 0.08) + i * 0.37) % 1;
        const bxL = leftX + Math.sin(this.sim.time * 3 + i * 2) * 5;
        const byL = MathUtils.lerp(tubeBottomY, leftSurfaceY + 6, phaseL);
        ctx.fillStyle = 'rgba(255, 243, 176, 0.65)';
        ctx.beginPath();
        ctx.arc(bxL, byL, 2.2 + (i % 2), 0, Math.PI * 2);
        ctx.fill();

        const phaseR = (this.sim.time * (0.5 + i * 0.07) + i * 0.53) % 1;
        const bxR = rightX + Math.cos(this.sim.time * 2.8 + i * 1.7) * 5;
        const byR = MathUtils.lerp(tubeBottomY, rightSurfaceY + 6, phaseR);
        ctx.beginPath();
        ctx.arc(bxR, byR, 2.2 + ((i + 1) % 2), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Animated U-bend molten flow indicator chevrons when fluid surges
      const flowSpeed = this.sim.manometer.velocity;
      const flowAlpha = MathUtils.clamp(Math.abs(flowSpeed) / 22, 0.18, 0.85);
      const flowDir = flowSpeed >= 0 ? 1 : -1;
      const flowShift = ((this.sim.time * 26 * flowDir) % 24 + 24) % 24;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 240, 175, ${flowAlpha})`;
      ctx.lineWidth = 2;
      for (let ox = -24 + flowShift; ox <= 24; ox += 24) {
        const cx = uBendCenterX + ox;
        const cy = tubeBottomY + uBendRadius - 2;
        ctx.beginPath();
        ctx.moveTo(cx - 4 * flowDir, cy - 4);
        ctx.lineTo(cx + 3 * flowDir, cy);
        ctx.lineTo(cx - 4 * flowDir, cy + 4);
        ctx.stroke();
      }
      ctx.restore();

      // Glowing Incandescent Molten Meniscus Caps
      for (const [mx, my] of [
        [leftX, leftSurfaceY],
        [rightX, rightSurfaceY],
      ]) {
        const wave = Math.sin(this.sim.time * 8 + mx) * 1.4;
        ctx.fillStyle = '#fff3b0';
        ctx.beginPath();
        ctx.ellipse(mx, my + wave * 0.35, tubeRadius * 0.72, 4.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ff9f1c';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Outer Glass Tube Rim & Specular Highlights
      ctx.strokeStyle = 'rgba(255, 218, 175, 0.38)';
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

      // Visual Pressure Difference (ΔP) Calliper between Left & Right Columns
      const midColX = uBendCenterX;
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(leftX + tubeRadius + 2, leftSurfaceY);
      ctx.lineTo(midColX + 12, leftSurfaceY);
      ctx.moveTo(rightX - tubeRadius - 2, rightSurfaceY);
      ctx.lineTo(midColX - 12, rightSurfaceY);
      ctx.stroke();
      ctx.setLineDash([]);

      const diffColor = pState === 'CRITICAL'
        ? '#ff4d6d'
        : pState === 'WARNING'
          ? '#ffb703'
          : this.sim.inCore
            ? '#ffd166'
            : '#7ae582';

      if (Math.abs(leftSurfaceY - rightSurfaceY) > 6) {
        ctx.strokeStyle = diffColor;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(midColX, leftSurfaceY);
        ctx.lineTo(midColX, rightSurfaceY);
        ctx.stroke();

        // Arrowheads
        const topY = Math.min(leftSurfaceY, rightSurfaceY);
        const botY = Math.max(leftSurfaceY, rightSurfaceY);
        ctx.fillStyle = diffColor;
        ctx.beginPath();
        ctx.moveTo(midColX, topY);
        ctx.lineTo(midColX - 4, topY + 6);
        ctx.lineTo(midColX + 4, topY + 6);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(midColX, botY);
        ctx.lineTo(midColX - 4, botY - 6);
        ctx.lineTo(midColX + 4, botY - 6);
        ctx.closePath();
        ctx.fill();
      }

      // Centered ΔP pill badge between columns
      const badgeY = MathUtils.clamp((leftSurfaceY + rightSurfaceY) * 0.5, tubeTopY + 26, tubeBottomY - 26);
      ctx.fillStyle = 'rgba(13, 17, 23, 0.92)';
      this._roundRect(ctx, midColX - 42, badgeY - 13, 84, 26, 6);
      ctx.fill();
      ctx.strokeStyle = diffColor;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = diffColor;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      const signStr = deltaP >= 0 ? '+' : '';
      ctx.fillText(`ΔP ${signStr}${deltaP.toFixed(1)}`, midColX, badgeY + 4);
      ctx.restore();

      // Right-limb pointer arrow at current meniscus height
      ctx.fillStyle = this.sim.inCore ? '#ffd166' : this.sim.inZone ? '#7ae582' : '#f8f9fa';
      ctx.beginPath();
      ctx.moveTo(rightX + 20, rightSurfaceY);
      ctx.lineTo(rightX + 31, rightSurfaceY - 5);
      ctx.lineTo(rightX + 31, rightSurfaceY + 5);
      ctx.closePath();
      ctx.fill();

      // 3-LAMP INDUSTRIAL PRESSURE STATE TOWER (SAFE / WARNING / CRITICAL) on left of Manometer Board
      ctx.fillStyle = '#11151d';
      this._roundRect(ctx, 770, 316, 40, 146, 7);
      ctx.fill();
      ctx.strokeStyle = '#534530';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const lamps = [
        { state: 'CRITICAL', y: 342, rgb: '255, 77, 109', tag: 'CRIT' },
        { state: 'WARNING', y: 384, rgb: '255, 183, 3', tag: 'WARN' },
        { state: 'SAFE', y: 426, rgb: '122, 229, 130', tag: 'SAFE' },
      ];
      for (const lamp of lamps) {
        const lit = pState === lamp.state;
        const pulse = lit && lamp.state === 'CRITICAL'
          ? 0.55 + 0.45 * Math.sin(this.sim.time * 16)
          : lit ? 1 : 0.14;
        if (lit) {
          const halo = ctx.createRadialGradient(790, lamp.y, 2, 790, lamp.y, 22);
          halo.addColorStop(0, `rgba(${lamp.rgb}, ${0.65 * pulse})`);
          halo.addColorStop(1, `rgba(${lamp.rgb}, 0)`);
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(790, lamp.y, 22, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = `rgba(${lamp.rgb}, ${pulse})`;
        ctx.beginPath();
        ctx.arc(790, lamp.y, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0a0d12';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = lit ? '#ffffff' : '#6c7789';
        ctx.font = 'bold 8px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(lamp.tag, 790, lamp.y + 18);
      }

      // Column height readouts (mm) cleanly outside each lower column shoulder
      ctx.fillStyle = '#0d1117';
      this._roundRect(ctx, 768, 488, 52, 20, 4);
      ctx.fill();
      this._roundRect(ctx, 992, 488, 50, 20, 4);
      ctx.fill();
      ctx.strokeStyle = '#534530';
      ctx.lineWidth = 1;
      this._roundRect(ctx, 768, 488, 52, 20, 4);
      ctx.stroke();
      this._roundRect(ctx, 992, 488, 50, 20, 4);
      ctx.stroke();

      ctx.fillStyle = '#e6c27a';
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`L:${Math.round(leftHeightMm)}`, 794, 502);
      ctx.fillText(`R:${Math.round(rightHeightMm)}`, 1017, 502);

      // SECONDARY AUXILIARY NODE-BRIDGE MANOMETER (x=1046..1114, y=160..508)
      this._drawAuxNodeManometer(ctx);

      // RIGHT-SIDE INTERACTIVE LIQUID BALANCE TRIM & ΔP PANEL (x=1124..1224)
      ctx.fillStyle = '#11151d';
      this._roundRect(ctx, 1122, 160, 104, 124, 8);
      ctx.fill();
      ctx.strokeStyle = stateColor;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = stateColor;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.fillText(`STATE: ${pState}`, 1174, 177);

      ctx.fillStyle = diffColor;
      ctx.font = 'bold 17px Consolas, monospace';
      ctx.fillText(`${signStr}${deltaP.toFixed(1)} kPa`, 1174, 200);
      ctx.fillStyle = '#a7b4c4';
      ctx.font = '10px Consolas, monospace';
      const hSign = heightDiffMm >= 0 ? '+' : '';
      ctx.fillText(`Δh ${hSign}${Math.round(heightDiffMm)}mm`, 1174, 216);

      // Bidirectional ΔP visual bar inside meter
      ctx.fillStyle = '#090c10';
      ctx.fillRect(1134, 232, 80, 12);
      ctx.strokeStyle = '#3c3428';
      ctx.strokeRect(1134, 232, 80, 12);
      const barFrac = MathUtils.clamp(deltaP / 60, -1, 1);
      ctx.fillStyle = diffColor;
      if (barFrac >= 0) {
        ctx.fillRect(1174, 234, barFrac * 38, 8);
      } else {
        ctx.fillRect(1174 + barFrac * 38, 234, -barFrac * 38, 8);
      }
      ctx.fillStyle = '#e6c27a';
      ctx.fillRect(1173, 229, 2, 18);

      ctx.fillStyle = '#9aa5b4';
      ctx.font = '10px Consolas, monospace';
      ctx.fillText(`TRIM ${trimKpa >= 0 ? '+' : ''}${trimKpa.toFixed(1)}`, 1174, 268);

      // Trim Up (+), Slider Gauge, Trim Down (-), Zero buttons
      const { trimUp, trimDown, trimZero } = CONFIG.CONTROLS;
      this._drawSmallTrimBtn(ctx, trimUp, '+ BAL [X]', this.sim._activeTrimDir > 0, '#ff9f1c');
      this._drawSmallTrimBtn(ctx, trimDown, '- BAL [Z]', this.sim._activeTrimDir < 0, '#4cc9f0');
      this._drawSmallTrimBtn(ctx, trimZero, 'ZERO [V]', Math.abs(trimKpa) < 0.5, '#7ae582');

      // Trim piston bar between trimUp and trimDown (y=350..448)
      ctx.fillStyle = '#0d1117';
      this._roundRect(ctx, 1154, 350, 40, 98, 6);
      ctx.fill();
      ctx.strokeStyle = '#534530';
      ctx.stroke();
      ctx.strokeStyle = '#3b4352';
      ctx.beginPath();
      ctx.moveTo(1156, 399);
      ctx.lineTo(1192, 399);
      ctx.stroke();
      const knobY = MathUtils.lerp(436, 362, (trimKpa + 25) / 50);
      ctx.fillStyle = '#ffd166';
      this._roundRect(ctx, 1158, knobY - 6, 32, 12, 3);
      ctx.fill();

      // Equalization Lock Status Panel (below ZERO button: x=1122..1226, y=552..600)
      const spread = this.sim.tankNetwork.tankSpread;
      const eqOk = spread <= this.sim.currentEqTolerance;
      const safeOk = this.sim.tankNetwork.allSafe;
      const bandOk = this.sim.inZone && pState === 'SAFE';

      ctx.fillStyle = '#11151d';
      this._roundRect(ctx, 1122, 552, 104, 48, 6);
      ctx.fill();
      ctx.strokeStyle = this.sim.puzzleReady ? '#7ae582' : '#534530';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = eqOk ? '#7ae582' : '#ffb703';
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.fillText(`SPREAD ${spread.toFixed(1)} kPa`, 1174, 569);

      const checks = [
        { label: 'BND', ok: bandOk, x: 1140 },
        { label: 'EQ', ok: eqOk, x: 1174 },
        { label: 'SAFE', ok: safeOk, x: 1208 },
      ];
      for (const c of checks) {
        ctx.fillStyle = c.ok ? 'rgba(122, 229, 130, 0.2)' : 'rgba(255, 77, 109, 0.14)';
        this._roundRect(ctx, c.x - 14, 577, 28, 16, 3);
        ctx.fill();
        ctx.strokeStyle = c.ok ? '#7ae582' : '#6e3a44';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = c.ok ? '#7ae582' : '#ff8592';
        ctx.font = 'bold 9px Consolas, monospace';
        ctx.fillText(c.label, c.x, 588);
      }

      // Digital / Mechanical Readout Panel at bottom of Manometer Board
      ctx.fillStyle = '#0d1117';
      this._roundRect(ctx, boardX + 24, boardY + 506, boardW - 48, 48, 8);
      ctx.fill();
      ctx.strokeStyle = '#534530';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#e6c27a';
      ctx.font = 'bold 19px Consolas, monospace';
      ctx.fillText(`${kpa.toFixed(1)} kPa`, boardX + 40, boardY + 537);

      ctx.textAlign = 'right';
      ctx.fillStyle = this.sim.statusColor;
      ctx.font = 'bold 15px Consolas, monospace';
      ctx.fillText(this.sim.statusLabel, boardX + boardW - 40, boardY + 535);
    }

    _drawSmallTrimBtn(ctx, rect, label, active, accentColor) {
      const hover = MathUtils.pointInRect(this.input.pointer.x, this.input.pointer.y, rect);
      ctx.fillStyle = active ? '#2b2419' : hover ? '#242934' : '#181c24';
      this._roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 6);
      ctx.fill();
      ctx.strokeStyle = active ? accentColor : hover ? '#d8b06a' : '#634d30';
      ctx.lineWidth = active ? 2.5 : 1.5;
      ctx.stroke();

      ctx.fillStyle = active ? '#fff8e7' : '#e6c27a';
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(label, rect.x + rect.w * 0.5, rect.y + rect.h * 0.5 + 4);
    }

    _drawAuxNodeManometer(ctx) {
      const tn = this.sim.tankNetwork;
      const starter = tn.starterMode;
      const tap = tn.currentAuxTap;
      const { auxTap, auxSiphon } = CONFIG.CONTROLS;

      // Backing bezel inside Manometer Board
      ctx.fillStyle = '#11151d';
      this._roundRect(ctx, 1045, 160, 68, 348, 7);
      ctx.fill();
      ctx.strokeStyle = starter ? '#353d4a' : tn.siphonMode ? '#7ae582' : '#4cc9f0';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Top Node-Pair Tap selector button [T]
      this._drawSmallTrimBtn(
        ctx,
        auxTap,
        starter ? 'L2+ AUX' : `[T] ${tap.short}`,
        !starter,
        '#4cc9f0'
      );

      // Node labels (e.g., B vs N2)
      ctx.textAlign = 'center';
      ctx.font = 'bold 9px Consolas, monospace';
      ctx.fillStyle = starter ? '#5b6678' : '#ffd166';
      ctx.fillText(starter ? '--' : tap.leftTag, 1065, 212);
      ctx.fillStyle = starter ? '#5b6678' : '#4cc9f0';
      ctx.fillText(starter ? '--' : tap.rightTag, 1093, 212);

      // Mini Twin-Column Differential Tube
      const lx = 1065;
      const rx = 1093;
      const topY = 220;
      const botY = 392;
      const bendX = (lx + rx) * 0.5;
      const bendR = (rx - lx) * 0.5;
      const rTube = 6.5;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#090c11';
      ctx.lineWidth = rTube * 2;
      ctx.beginPath();
      ctx.moveTo(lx, topY);
      ctx.lineTo(lx, botY);
      ctx.arc(bendX, botY, bendR, Math.PI, 0, true);
      ctx.lineTo(rx, topY);
      ctx.stroke();

      const mapY = (val) => MathUtils.lerp(botY - 8, topY + 10, MathUtils.clamp(val / 120, 0, 1));
      const leftVal = starter ? 52 : tn.auxLeftKpa;
      const rightVal = starter ? 52 : tn.auxRightKpa;
      const ly = mapY(leftVal);
      const ry = mapY(rightVal);

      // Left leg fluid (amber) & right leg fluid (cyan) meeting at U-bend
      ctx.strokeStyle = starter ? '#3e4756' : '#ff9f1c';
      ctx.lineWidth = rTube * 1.35;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx, botY);
      ctx.arc(bendX, botY, bendR, Math.PI, Math.PI * 0.5, true);
      ctx.stroke();

      ctx.strokeStyle = starter ? '#3e4756' : '#4cc9f0';
      ctx.beginPath();
      ctx.arc(bendX, botY, bendR, Math.PI * 0.5, 0, true);
      ctx.lineTo(rx, ry);
      ctx.stroke();

      // Meniscus caps
      ctx.fillStyle = starter ? '#5b6678' : '#fff3b0';
      ctx.fillRect(lx - 4, ly - 1.5, 8, 3);
      ctx.fillStyle = starter ? '#5b6678' : '#bdeeff';
      ctx.fillRect(rx - 4, ry - 1.5, 8, 3);

      // Outer glass rim
      ctx.strokeStyle = 'rgba(205, 224, 240, 0.32)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(lx - rTube, topY);
      ctx.lineTo(lx - rTube, botY);
      ctx.arc(bendX, botY, bendR + rTube, Math.PI, 0, true);
      ctx.lineTo(rx + rTube, topY);
      ctx.stroke();
      ctx.restore();

      // Node pair ΔP readout below mini U-bend
      const dP = starter ? 0 : tn.auxDeltaP;
      const dSign = dP >= 0 ? '+' : '';
      const balancedPair = Math.abs(dP) <= this.sim.currentEqTolerance;
      ctx.fillStyle = '#090c11';
      this._roundRect(ctx, 1050, 416, 58, 30, 4);
      ctx.fill();
      ctx.strokeStyle = starter ? '#353d4a' : balancedPair ? '#7ae582' : '#ffb703';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#9aa5b4';
      ctx.font = 'bold 8px Consolas, monospace';
      ctx.fillText('NODE ΔP', 1079, 427);
      ctx.fillStyle = starter ? '#6b7688' : balancedPair ? '#7ae582' : '#ffd166';
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.fillText(starter ? 'STBY' : `${dSign}${Math.round(dP)}`, 1079, 440);

      // Bottom Siphon Bridge toggle [G]
      this._drawSmallTrimBtn(
        ctx,
        auxSiphon,
        starter ? 'STBY' : tn.siphonMode ? '[G] SIPH' : '[G] PUMP',
        !starter && tn.siphonMode,
        '#7ae582'
      );
    }

    _drawFloorPropsAndWorker(ctx) {
      const pool = this._depthEntries;
      let count = 0;

      const pushEntry = (bottomY, kind, ch = null) => {
        const entry = pool[count++];
        entry.bottomY = bottomY;
        entry.kind = kind;
        entry.ch = ch;
      };

      pushEntry(this.sim.conveyorCart.y + this.sim.conveyorCart.h, 'conveyorCart');
      pushEntry(506, 'bollard');
      pushEntry(516, 'reserve');
      pushEntry(524, 'crate');
      pushEntry(this.sim.player.y, 'worker');
      if (this.sim.batchIndex >= 2) {
        pushEntry(this.sim.shuttleCart.y + this.sim.shuttleCart.h, 'shuttleCart');
      }
      for (let i = 0; i < this.sim.slagChannels.length; i++) {
        const ch = this.sim.slagChannels[i];
        if (ch.phase === 'CRUST') {
          pushEntry(ch.y + ch.h, 'crust', ch);
        }
      }

      // Insertion sort in-place on <= 9 entries (zero GC allocations)
      for (let i = 1; i < count; i++) {
        const keyY = pool[i].bottomY;
        const keyKind = pool[i].kind;
        const keyCh = pool[i].ch;
        let j = i - 1;
        while (j >= 0 && pool[j].bottomY > keyY) {
          pool[j + 1].bottomY = pool[j].bottomY;
          pool[j + 1].kind = pool[j].kind;
          pool[j + 1].ch = pool[j].ch;
          j--;
        }
        pool[j + 1].bottomY = keyY;
        pool[j + 1].kind = keyKind;
        pool[j + 1].ch = keyCh;
      }

      for (let i = 0; i < count; i++) {
        const e = pool[i];
        if (e.kind === 'conveyorCart') this._drawConveyorCartProp(ctx);
        else if (e.kind === 'bollard') this._drawSlagBollard(ctx);
        else if (e.kind === 'reserve') this._drawReserveTankProp(ctx);
        else if (e.kind === 'crate') this._drawSupplyCrateProp(ctx);
        else if (e.kind === 'worker') this._drawWorker(ctx);
        else if (e.kind === 'shuttleCart') this._drawShuttleCartProp(ctx);
        else if (e.kind === 'crust') this._drawSlagCrustProp(ctx, e.ch);
      }
    }

    _drawSlagCrustProp(ctx, ch) {
      const hover =
        this.input.pointer.x >= ch.x - 10 &&
        this.input.pointer.x <= ch.x + ch.w + 10 &&
        this.input.pointer.y >= ch.y - 12 &&
        this.input.pointer.y <= ch.y + ch.h + 12;

      // Shadow under solid basalt crust
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      this._roundRect(ctx, ch.x - 1, ch.y + 2, ch.w + 2, ch.h + 1, 4);
      ctx.fill();

      // Solidified jagged obsidian/basalt crust obstacle
      const rockGrad = ctx.createLinearGradient(0, ch.y - 6, 0, ch.y + ch.h);
      rockGrad.addColorStop(0, '#483f47');
      rockGrad.addColorStop(0.55, '#2b252c');
      rockGrad.addColorStop(1, '#19151b');
      ctx.fillStyle = rockGrad;
      this._roundRect(ctx, ch.x, ch.y - 5, ch.w, ch.h + 5, 4);
      ctx.fill();
      ctx.strokeStyle = hover ? '#ffd166' : '#6e4e42';
      ctx.lineWidth = hover ? 2 : 1.5;
      ctx.stroke();

      // Cooling internal crack lines & reheating ember shimmer before fracturing
      const crackPulse = ch.crustTimer < 3
        ? 0.45 + 0.55 * Math.sin(this.sim.time * 14 + ch.id)
        : 0.7;
      ctx.strokeStyle = ch.crustTimer < 3
        ? `rgba(255, 130, 46, ${crackPulse})`
        : '#c44d1d';
      ctx.lineWidth = ch.crustTimer < 3 ? 1.8 : 1.4;
      ctx.beginPath();
      ctx.moveTo(ch.x + 8, ch.y + 3);
      ctx.lineTo(ch.x + ch.w * 0.38, ch.y + ch.h * 0.55);
      ctx.lineTo(ch.x + ch.w * 0.66, ch.y + 1);
      ctx.lineTo(ch.x + ch.w - 8, ch.y + ch.h - 4);
      ctx.stroke();

      // Compact CRUST status tag & break hint when player is nearby or hovering
      const near = MathUtils.dist(this.sim.player.x, this.sim.player.y, ch.x + ch.w * 0.5, ch.y + ch.h * 0.5) <= 58;
      if (near || hover) {
        ctx.fillStyle = 'rgba(13, 17, 23, 0.9)';
        this._roundRect(ctx, ch.x + ch.w * 0.5 - 30, ch.y - 18, 60, 12, 3);
        ctx.fill();
        ctx.fillStyle = '#ffd166';
        ctx.font = 'bold 8px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`[F] BREAK`, ch.x + ch.w * 0.5, ch.y - 9);
      }
    }

    _drawMovingCart(ctx, cart, direction, cargoColor) {
      const rev = direction < 0;
      const dir = direction >= 0 ? 1 : -1;

      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.ellipse(cart.x + cart.w * 0.5, cart.y + cart.h, 17, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#2e3645';
      this._roundRect(ctx, cart.x, cart.y - 4, cart.w, cart.h, 3);
      ctx.fill();
      ctx.strokeStyle = rev ? '#4cc9f0' : '#ffb703';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = cargoColor;
      ctx.fillRect(cart.x + 5, cart.y - 9, cart.w - 10, 6);
      ctx.strokeStyle = '#1e160c';
      ctx.lineWidth = 1;
      ctx.strokeRect(cart.x + 5, cart.y - 9, cart.w - 10, 6);

      const midX = cart.x + cart.w * 0.5;
      const midY = cart.y + 3;
      ctx.fillStyle = rev ? '#4cc9f0' : '#7ae582';
      ctx.beginPath();
      ctx.moveTo(midX + 6 * dir, midY);
      ctx.lineTo(midX - 3 * dir, midY - 3.5);
      ctx.lineTo(midX - 3 * dir, midY + 3.5);
      ctx.closePath();
      ctx.fill();

      const wheelAngle = cart.x * 0.24;
      for (const wx of [cart.x + 6, cart.x + cart.w - 6]) {
        const wy = cart.y + cart.h - 2;
        ctx.fillStyle = '#6c7789';
        ctx.beginPath();
        ctx.arc(wx, wy, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#181c24';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(wx - Math.cos(wheelAngle) * 2.6, wy - Math.sin(wheelAngle) * 2.6);
        ctx.lineTo(wx + Math.cos(wheelAngle) * 2.6, wy + Math.sin(wheelAngle) * 2.6);
        ctx.stroke();
      }
    }

    _drawConveyorCartProp(ctx) {
      const conv = this.sim.gameState.conveyorDirections;
      this._drawMovingCart(ctx, this.sim.conveyorCart, conv.lowerOutput, '#d89b48');
    }

    _drawShuttleCartProp(ctx) {
      const conv = this.sim.gameState.conveyorDirections;
      this._drawMovingCart(ctx, this.sim.shuttleCart, conv.frontShuttle, '#ff7b29');
    }

    _drawSlagBollard(ctx) {
      // Cast-iron slag catch collar & safety bollard (collider: x=424..450, y=484..506)
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(437, 505, 14, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#2d3440';
      this._roundRect(ctx, 424, 486, 26, 20, 4);
      ctx.fill();
      ctx.strokeStyle = '#141820';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Yellow safety cap & glowing catch rim
      ctx.fillStyle = '#d49a2a';
      ctx.fillRect(426, 474, 22, 13);
      ctx.strokeRect(426, 474, 22, 13);
      ctx.fillStyle = '#ff7b29';
      ctx.fillRect(429, 476, 16, 4);
    }

    _drawReserveTankProp(ctx) {
      // Horizontal pressurized Reserve Coolant Tank on steel cradles (collider: x=668..716, y=492..516)
      const res = this.sim.gameState.tankStates.reserveTank;
      const standby = res.enabled === false;
      const resCol = standby
        ? '#5b6678'
        : res.state === 'CRITICAL'
          ? '#ff4d6d'
          : res.state === 'WARNING'
            ? '#ffb703'
            : '#7ae582';

      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(692, 515, 25, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Steel cradles
      ctx.fillStyle = '#252c36';
      ctx.fillRect(674, 504, 7, 12);
      ctx.fillRect(703, 504, 7, 12);

      // Horizontal cylinder body
      const cylGrad = ctx.createLinearGradient(0, 480, 0, 508);
      cylGrad.addColorStop(0, standby ? '#394250' : '#5a687d');
      cylGrad.addColorStop(0.5, standby ? '#262c36' : '#343d4d');
      cylGrad.addColorStop(1, '#1a2029');
      ctx.fillStyle = cylGrad;
      this._roundRect(ctx, 668, 480, 48, 28, 12);
      ctx.fill();
      ctx.strokeStyle = !standby && res.state === 'CRITICAL' ? '#ff4d6d' : '#10141a';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Brass pressure cap & status LED
      ctx.fillStyle = standby ? '#525b68' : '#b58441';
      ctx.fillRect(687, 474, 10, 7);
      ctx.fillStyle = resCol;
      ctx.beginPath();
      ctx.arc(677, 488, 3, 0, Math.PI * 2);
      ctx.fill();

      // Horizontal pressure bar with Safe Range bracket
      const bx = 674;
      const by = 496;
      const bw = 36;
      ctx.fillStyle = '#0a0d12';
      ctx.fillRect(bx, by, bw, 6);
      if (!standby) {
        const sLeft = bx + bw * (res.safeMin / 120);
        const sRight = bx + bw * (res.safeMax / 120);
        ctx.fillStyle = 'rgba(122, 229, 130, 0.25)';
        ctx.fillRect(sLeft, by, sRight - sLeft, 6);
        ctx.fillStyle = resCol;
        ctx.fillRect(bx, by + 1, bw * MathUtils.clamp(res.pressure / 120, 0, 1), 4);
      }

      // Numeric kPa readout + flashing blowout warning if critical
      ctx.fillStyle = resCol;
      ctx.font = 'bold 8px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(standby ? 'RES STBY' : `RES ${Math.round(res.pressure)}`, 695, 491);

      if (!standby && res.criticalTimer > 0) {
        const flash = 0.5 + 0.5 * Math.sin(this.sim.time * 18);
        ctx.strokeStyle = `rgba(255, 77, 109, ${flash})`;
        ctx.lineWidth = 2.5;
        this._roundRect(ctx, 665, 477, 54, 34, 13);
        ctx.stroke();
        const rem = Math.max(0, CONFIG.BLOWOUT_THRESHOLD_SEC - res.criticalTimer);
        ctx.fillStyle = `rgba(180, 20, 42, ${0.85 * flash + 0.15})`;
        ctx.fillRect(671, 462, 42, 12);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 9px Consolas, monospace';
        ctx.fillText(`${rem.toFixed(1)}s`, 692, 471);
      }
    }

    _drawSupplyCrateProp(ctx) {
      // Heavy riveted foundry tool & valve crate (collider: x=566..614, y=502..524)
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.ellipse(590, 523, 25, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Crate body
      ctx.fillStyle = '#3c3124';
      this._roundRect(ctx, 566, 488, 48, 36, 4);
      ctx.fill();
      ctx.strokeStyle = '#18120c';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Lid & brass corner brackets
      ctx.fillStyle = '#534330';
      ctx.fillRect(568, 489, 44, 9);
      ctx.fillStyle = '#c5934c';
      ctx.fillRect(566, 488, 7, 7);
      ctx.fillRect(607, 488, 7, 7);
      ctx.fillRect(566, 517, 7, 7);
      ctx.fillRect(607, 517, 7, 7);

      // Diagonal wood/steel brace
      ctx.strokeStyle = '#251d15';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(572, 500);
      ctx.lineTo(608, 520);
      ctx.stroke();
    }

    _drawCollisionDebug(ctx) {
      const palette = {
        wall: '#ff4d6d',
        platform: '#4cc9f0',
        tank: '#ffd166',
        machinery: '#ff9f1c',
        obstacle: '#b8f28b',
      };

      ctx.save();
      ctx.lineWidth = 1.5;
      ctx.font = 'bold 9px Consolas, monospace';
      ctx.textAlign = 'left';

      for (const box of this.sim.colliders) {
        if (box.active === false) continue;
        const col = palette[box.kind] || '#ffffff';
        ctx.strokeStyle = col;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.fillRect(box.x, box.y, box.w, box.h);
        ctx.strokeRect(box.x, box.y, box.w, box.h);
        if (box.h >= 16 && box.w >= 32) {
          ctx.fillStyle = col;
          ctx.fillText(box.label, box.x + 3, box.y + 11);
        }
      }

      // Draw Player Sprite Box & Foot Collision Box
      const spriteBox = this.sim.player.getSpriteBounds();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.setLineDash([3, 3]);
      ctx.strokeRect(spriteBox.x, spriteBox.y, spriteBox.w, spriteBox.h);
      ctx.setLineDash([]);

      const footBox = this.sim.player.getBounds();
      ctx.strokeStyle = this.sim.player.lastCollisionHits.length > 0 ? '#ff4d6d' : '#7ae582';
      ctx.lineWidth = 2;
      ctx.strokeRect(footBox.x, footBox.y, footBox.w, footBox.h);
      ctx.restore();
    }

    _drawWorker(ctx) {
      const p = this.sim.player;
      const isWalking = p.state === 'walking';
      const depthT = MathUtils.clamp(
        (p.y - CONFIG.PLAYER.MIN_Y) / (CONFIG.PLAYER.MAX_Y - CONFIG.PLAYER.MIN_Y),
        0,
        1
      );
      const depthScale = MathUtils.lerp(0.94, 1.05, depthT);

      const stride = isWalking ? Math.sin(p.walkCycle) * p.speedRatio : 0;
      const walkBob = isWalking ? Math.abs(Math.cos(p.walkCycle)) * 3.2 * p.speedRatio : 0;
      const idleBreath = !isWalking ? Math.sin(p.animTime * 3.1) * 1.3 : 0;
      const swing = p.workTimer > 0 ? Math.sin((p.workTimer / 0.28) * Math.PI) * 1.15 : 0;

      ctx.save();
      ctx.translate(p.x, p.y);

      // Soft floor shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 17 * depthScale, 5.5 * depthScale, 0, 0, Math.PI * 2);
      ctx.fill();

      // Apply facing flip, stride lean & 2.5D depth scale
      ctx.scale(p.facing * depthScale, depthScale);
      const strideLean = isWalking ? 0.055 * p.speedRatio : 0;

      // Headlamp subtle cone in facing direction
      const lampPulse = 0.2 + 0.04 * Math.sin(p.animTime * 9);
      const beam = ctx.createRadialGradient(10, -48 - walkBob + idleBreath, 2, 46, -42, 48);
      beam.addColorStop(0, `rgba(255, 240, 180, ${lampPulse})`);
      beam.addColorStop(1, 'rgba(255, 240, 180, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(8, -49 - walkBob + idleBreath);
      ctx.lineTo(64, -64);
      ctx.lineTo(64, -22);
      ctx.closePath();
      ctx.fill();

      const bodyY = -walkBob + idleBreath * 0.6;
      if (strideLean !== 0) {
        ctx.rotate(strideLean);
      }

      // Back Leg & Steel-Toed Boot
      const backLegX = -stride * 8;
      const backLift = isWalking ? Math.max(0, -Math.cos(p.walkCycle)) * 4 * p.speedRatio : 0;
      ctx.fillStyle = '#1b283d';
      ctx.fillRect(backLegX - 5, -20 - backLift, 8, 16);
      ctx.fillStyle = '#1d222b';
      this._roundRect(ctx, backLegX - 5, -6 - backLift, 12, 6, 2);
      ctx.fill();

      // Back Arm
      ctx.save();
      ctx.translate(-3, bodyY - 34);
      ctx.rotate(-stride * 0.45);
      ctx.fillStyle = '#243652';
      this._roundRect(ctx, -3, 0, 7, 17, 3);
      ctx.fill();
      ctx.fillStyle = '#8b5a2b';
      ctx.beginPath();
      ctx.arc(0.5, 17, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Front Leg & Steel-Toed Boot
      const frontLegX = stride * 8;
      const frontLift = isWalking ? Math.max(0, Math.cos(p.walkCycle)) * 4 * p.speedRatio : 0;
      ctx.fillStyle = '#253856';
      ctx.fillRect(frontLegX - 4, -20 - frontLift, 8, 16);
      ctx.fillStyle = '#242a36';
      this._roundRect(ctx, frontLegX - 4, -6 - frontLift, 13, 6, 2);
      ctx.fill();
      // Brass toe cap
      ctx.fillStyle = '#b58441';
      ctx.fillRect(frontLegX + 5, -5 - frontLift, 4, 4);

      // Torso: Industrial Indigo Coveralls + Safety Straps
      ctx.fillStyle = '#2b4162';
      this._roundRect(ctx, -10, bodyY - 39, 20, 22, 4);
      ctx.fill();
      ctx.strokeStyle = '#141e2e';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // High-visibility safety stripe & brass harness buckles
      ctx.fillStyle = '#f4a261';
      ctx.fillRect(-9, bodyY - 26, 18, 4);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(-6, bodyY - 38, 3, 12);
      ctx.fillRect(3, bodyY - 38, 3, 12);

      // Head & Welding Goggles
      const headY = bodyY - 48 + idleBreath * 0.4;
      ctx.fillStyle = '#e5b899';
      ctx.beginPath();
      ctx.arc(0, headY, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3a271c';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Goggles strap & cyan lens
      ctx.fillStyle = '#222834';
      ctx.fillRect(-8, headY - 3, 17, 4.5);
      ctx.fillStyle = '#4cc9f0';
      ctx.fillRect(1, headY - 2.5, 6.5, 3.5);

      // Yellow Industrial Hard Hat + Headlamp
      ctx.fillStyle = '#f5b700';
      ctx.beginPath();
      ctx.arc(0, headY - 3, 10, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#6b4c00';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      // Hard hat brim
      ctx.fillStyle = '#e0a400';
      this._roundRect(ctx, -10, headY - 4, 23, 3.5, 1.5);
      ctx.fill();
      // Headlamp housing & bulb
      ctx.fillStyle = '#2b323e';
      ctx.fillRect(5, headY - 10, 5, 5);
      ctx.fillStyle = '#fff5b8';
      ctx.beginPath();
      ctx.arc(10, headY - 7.5, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Front Arm + Heavy Pipe Wrench
      ctx.save();
      ctx.translate(2, bodyY - 34);
      ctx.rotate(stride * 0.45 - swing);
      ctx.fillStyle = '#314a70';
      this._roundRect(ctx, -3, 0, 7, 16, 3);
      ctx.fill();
      // Leather glove
      ctx.fillStyle = '#9c6633';
      ctx.beginPath();
      ctx.arc(0.5, 16, 3.8, 0, Math.PI * 2);
      ctx.fill();

      // Steel & Brass Pipe Wrench held in hand
      ctx.save();
      ctx.translate(2, 16);
      ctx.rotate(0.45);
      ctx.fillStyle = '#8b95a5';
      ctx.fillRect(-2, -14, 4, 20);
      // Wrench jaw
      ctx.fillStyle = '#c9974c';
      ctx.fillRect(-3, -18, 9, 5);
      ctx.fillRect(2, -14, 4, 3);
      ctx.restore();
      ctx.restore();

      ctx.restore();
    }

    _drawInteractiveControls(ctx) {
      const { bellows, vent, seal, valve1, valve2, valve3, valve4 } = CONFIG.CONTROLS;
      const activeLeaks = this.sim.leaks.filter((l) => l.active).length;
      const valves = this.sim.tankNetwork.valves;

      this._drawBrassButton(
        ctx,
        bellows,
        'BELLOWS',
        'HOLD [Q]',
        this.sim.bellowsPower > 0.2,
        '#ff9f1c'
      );

      this._drawBrassButton(
        ctx,
        vent,
        'VENT',
        'HOLD [SPC]',
        this.sim.ventOpen > 0.2,
        '#4cc9f0'
      );

      const starterMode = this.sim.tankNetwork.starterMode;

      this._drawBrassButton(
        ctx,
        seal,
        starterMode ? 'PIPES CALM' : activeLeaks > 0 ? `SEAL (${activeLeaks})` : 'PIPES OK',
        starterMode ? 'NO LEAKS (L1)' : 'KEY [F]',
        !starterMode && activeLeaks > 0,
        starterMode ? '#5b6678' : activeLeaks > 0 ? '#ff4d6d' : '#7ae582'
      );

      this._drawBrassButton(
        ctx,
        valve1,
        'V1 B↔N2',
        valves.v1 ? '[1] OPEN' : '[1] SHUT',
        valves.v1,
        '#7ae582'
      );

      this._drawBrassButton(
        ctx,
        valve2,
        'V2 N2↔HG',
        starterMode ? 'STBY (L2+)' : valves.v2 ? '[2] OPEN' : '[2] SHUT',
        !starterMode && valves.v2,
        starterMode ? '#5b6678' : '#7ae582'
      );

      this._drawBrassButton(
        ctx,
        valve3,
        'V3 HG↔R',
        starterMode ? 'STBY (L2+)' : valves.v3 ? '[3] OPEN' : '[3] SHUT',
        !starterMode && valves.v3,
        starterMode ? '#5b6678' : '#7ae582'
      );

      this._drawBrassButton(
        ctx,
        valve4,
        'V4 R↔B',
        starterMode ? 'STBY (L2+)' : valves.v4 ? '[4] LOOP' : '[4] SHUT',
        !starterMode && valves.v4,
        starterMode ? '#5b6678' : '#ffd166'
      );
    }

    _drawBrassButton(ctx, rect, title, sub, active, accentColor) {
      const hover = MathUtils.pointInRect(this.input.pointer.x, this.input.pointer.y, rect);
      const compact = rect.w < 100;

      ctx.fillStyle = active ? '#2b2419' : hover ? '#242934' : '#1a1f28';
      this._roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
      ctx.fill();

      ctx.strokeStyle = active ? accentColor : hover ? '#d8b06a' : '#735832';
      ctx.lineWidth = active ? 3 : 2;
      ctx.stroke();

      // Indicator LED
      ctx.fillStyle = active ? accentColor : '#2c323d';
      ctx.beginPath();
      ctx.arc(rect.x + (compact ? 14 : 20), rect.y + (compact ? 16 : 24), compact ? 4.2 : 5.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.fillStyle = active ? '#fff8e7' : '#e6c27a';
      ctx.font = `bold ${compact ? 11 : 12}px Consolas, monospace`;
      ctx.fillText(title, rect.x + rect.w * 0.5 + (compact ? 2 : 5), rect.y + 39);

      ctx.fillStyle = '#9aa5b4';
      ctx.font = '10px Consolas, monospace';
      ctx.fillText(sub, rect.x + rect.w * 0.5, rect.y + 62);
    }

    _drawParticles(ctx) {
      const particles = this.sim.particles.particles;
      const texts = this.sim.particles.texts;
      if (particles.length === 0 && texts.length === 0) return;

      ctx.save();
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const alpha = 1 - p.life / p.maxLife;
        ctx.globalAlpha = alpha * (p.kind === 'steam' ? 0.55 : 0.95);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      if (texts.length > 0) {
        ctx.font = 'bold 14px Consolas, monospace';
        ctx.textAlign = 'center';
        for (let i = 0; i < texts.length; i++) {
          const txt = texts[i];
          ctx.globalAlpha = 1 - txt.life / txt.maxLife;
          ctx.fillStyle = txt.color;
          ctx.fillText(txt.text, txt.x, txt.y);
        }
      }
      ctx.restore();
    }

    _drawTopHUD(ctx, W) {
      // Top steel header bar
      ctx.fillStyle = 'rgba(13, 16, 22, 0.92)';
      ctx.fillRect(12, 12, W - 24, 64);
      ctx.strokeStyle = '#4e3f2a';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(12, 12, W - 24, 64);

      const gs = this.sim.gameState;

      // Left: Title & Current Level / Batch
      ctx.textAlign = 'left';
      ctx.fillStyle = '#e6c27a';
      ctx.font = 'bold 18px Consolas, monospace';
      ctx.fillText('CRUCIBLE MANOMETER', 28, 36);

      ctx.fillStyle = '#a7b4c4';
      ctx.font = '12px Consolas, monospace';
      ctx.fillText(
        `LVL ${String(gs.currentLevel).padStart(2, '0')} · ${gs.levelProgress.batchName}`,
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
        gs.levelProgress.integrity / 100,
        gs.levelProgress.integrity < 30 ? '#ff4d6d' : '#7ae582',
        `HULL INTEGRITY ${Math.ceil(gs.levelProgress.integrity)}%`
      );

      // Center-Right: Smelt Progress Bar
      this._drawBar(
        ctx,
        625,
        24,
        230,
        16,
        gs.levelProgress.assay / 100,
        '#ffd166',
        `SMELT ASSAY ${Math.floor(gs.levelProgress.assay)}%`
      );

      // Score, Activations & Best
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 16px Consolas, monospace';
      ctx.fillText(`SCORE ${gs.score.current}`, 1125, 36);

      ctx.fillStyle = '#9aa5b4';
      ctx.font = '12px Consolas, monospace';
      ctx.fillText(
        `ACT ${gs.activationCount.total} · MANO ${gs.activationCount.manometer % 3}/3 · BEST ${gs.score.best}`,
        1125,
        58
      );

      // Pause & Mute mini-buttons
      this._drawIconBtn(ctx, CONFIG.CONTROLS.pause, gs.gameStatus === 'PAUSED' ? '▶' : '❚❚');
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
      ctx.font = '11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        '[WASD] Move · [1-4] Valves · [Z/X] Trim · [G] Siphon · [T] Tap · [Q] Bellows · [SPC] Vent · [F] Seal · [P] Pause',
        W / 2,
        H - 18
      );
    }

    _drawBatchBanner(ctx, W) {
      const alpha = Math.min(1, this.sim.batchBannerTimer * 1.4);
      const hasSub = Boolean(this.sim.batchBannerSubtext);
      const bw = hasSub ? 560 : 460;
      const bh = hasSub ? 56 : 44;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(20, 24, 32, 0.94)';
      this._roundRect(ctx, W / 2 - bw / 2, 90, bw, bh, 8);
      ctx.fill();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 16px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(this.sim.batchBannerText, W / 2, hasSub ? 114 : 118);

      if (hasSub) {
        ctx.fillStyle = '#9ee493';
        ctx.font = 'bold 12px Consolas, monospace';
        ctx.fillText(this.sim.batchBannerSubtext, W / 2, 134);
      }
      ctx.restore();
    }

    _drawGuideCard(ctx, title, detail, accent) {
      const gx = 366;
      const gy = 82;
      const gw = 382;
      const gh = 44;

      ctx.save();
      ctx.fillStyle = 'rgba(13, 18, 26, 0.92)';
      this._roundRect(ctx, gx, gy, gw, gh, 7);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = accent;
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.fillText(title, gx + gw * 0.5, gy + 16);

      ctx.fillStyle = '#e5dcc8';
      ctx.font = '11px Consolas, monospace';
      ctx.fillText(detail, gx + gw * 0.5, gy + 34);
      ctx.restore();
    }

    _drawStarterGuideBanner(ctx, _W) {
      const step = this.sim.tutorialStep || 1;
      const guides = {
        1: {
          title: 'STARTER STEP 1/4 · CALM FOUNDRY SECTION',
          detail: 'Move with [WASD / ARROWS] · Safe band: 42–62 kPa',
        },
        2: {
          title: 'STARTER STEP 2/4 · LINK BLAST-01 & N2',
          detail: 'Press [1] or click V1 to connect the two starter tanks',
        },
        3: {
          title: 'STARTER STEP 3/4 · EQUALIZE TWO TANKS',
          detail: 'Hold [X] (+BAL) or [Z] until SPREAD <= 10.0 kPa',
        },
        4: {
          title: 'STARTER STEP 4/4 · HOLD GREEN BAND TO SMELT',
          detail: 'Hold [Q] Bellows / [SPACE] Vent to keep slag in GREEN',
        },
      };
      const info = guides[step] || guides[4];
      this._drawGuideCard(ctx, info.title, info.detail, step >= 4 ? '#7ae582' : '#4cc9f0');
    }

    _drawLevel2GuideBanner(ctx, _W) {
      const tn = this.sim.tankNetwork;
      const spread = tn.tankSpread;
      const resP = tn.tanks.reserveTank.pressure;
      const anyOpen = tn.valves.v1 || tn.valves.v2 || tn.valves.v3 || tn.valves.v4;

      let title = 'LVL 2 · COUPLED RING (B ↔ N2 ↔ HG ↔ RES)';
      let detail = 'Pair [1] B↔N2 & [3] HG↔R, or [4] V4 loop + [G] Siphon';
      let accent = '#ffd166';

      if (resP >= 74 && tn.valves.v3) {
        title = 'CAUTION · RES-COOL IS LOW-VOLUME (0.75x)';
        detail = 'Pumping HG->RES spikes RES fast! Open [4] V4 or shut [3]';
        accent = '#ffb703';
      } else if (tn.allSafe && spread <= CONFIG.EQ_TOLERANCE_KPA) {
        title = 'ALL 4 NODES EQUALIZED · HOLD GREEN BAND';
        detail = 'Balance Crucible [Q]/[SPC] & seal leaks [F] to pour!';
        accent = '#7ae582';
      } else if (anyOpen) {
        title = `NODE NETWORK ACTIVE · SPREAD ${spread.toFixed(1)} / 8.0 kPa`;
        detail = tn.siphonMode
          ? `SIPHON ON · Trim [Z/X] to equalize · Tap [T] ${tn.currentAuxTap.short}`
          : `Watch AUX TUBE ([T] ${tn.currentAuxTap.short}) · Engage [G] SIPHON`;
        accent = '#4cc9f0';
      }

      this._drawGuideCard(ctx, title, detail, accent);
    }

    _drawLevel3GuideBanner(ctx, _W) {
      const tn = this.sim.tankNetwork;
      const gs = this.sim.gameState;
      const conv = gs.conveyorDirections;
      const rem = 3 - (gs.activationCount.manometer % 3);
      const outDir = conv.lowerOutput < 0 ? '<< REV' : 'FWD >>';
      const shDir = conv.frontShuttle < 0 ? '<< REV' : 'FWD >>';

      let title = `LVL 3 · MULTI-BELT BAY · REVERSE IN ${rem}/3 ACT`;
      let detail = `Shuttle ${shDir} | Output ${outDir} · Balance N2/RES->B/HG`;
      let accent = '#ffd166';

      if (tn.allSafe && tn.tankSpread <= CONFIG.EQ_TOLERANCE_KPA) {
        title = `NODES BALANCED · REV IN ${rem}/3 MANO ACT`;
        detail = 'Ride/dodge belts cleanly while holding GREEN BAND!';
        accent = '#7ae582';
      } else if (this.sim.conveyorReversalFlash > 0) {
        title = '3RD MANOMETER ACTIVATION · BELTS REVERSED!';
        detail = `Shuttle now ${shDir} | Output now ${outDir} — adjust route`;
        accent = '#4cc9f0';
      }

      this._drawGuideCard(ctx, title, detail, accent);
    }

    _drawFinalLevelGuideBanner(ctx, _W) {
      const tn = this.sim.tankNetwork;
      const gs = this.sim.gameState;
      const rem = 3 - (gs.activationCount.manometer % 3);
      const crusts = gs.coolingTimers.activeCrustCount;
      const tol = this.sim.currentEqTolerance;

      let title = `FINAL CORE · SPREAD ${tn.tankSpread.toFixed(1)} / ${tol.toFixed(1)} kPa`;
      let detail = `Rev ${rem}/3 | Crusts ${crusts} · [4] V4 + [2] V2 & [G] Siphon`;
      let accent = '#ff7b29';

      if (tn.allSafe && tn.tankSpread <= tol) {
        title = `SOLARIS CORE READY · REV ${rem}/3 · CRUSTS ${crusts}`;
        detail = 'Hold GOLDEN/GREEN BAND [Q]/[SPC] & dodge belts!';
        accent = '#7ae582';
      } else if (tn.tanks.reserveTank.pressure >= 78 || tn.tanks.condenserN2.pressure >= 86) {
        title = 'FINAL WARNING · HIGH N2/RES PRESSURE!';
        detail = 'Open [4] R↔B & [2] N2↔HG with [G] Siphon or [SPC] Vent';
        accent = '#ffb703';
      }

      this._drawGuideCard(ctx, title, detail, accent);
    }

    _drawGear(ctx, cx, cy, outerR, teeth, angle, fill = '#202633', stroke = '#6e5633') {
      const innerR = outerR - 10;
      const holeR = Math.max(8, outerR * 0.28);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);

      ctx.beginPath();
      for (let i = 0; i < teeth; i++) {
        const a0 = (i / teeth) * Math.PI * 2;
        const a1 = ((i + 0.25) / teeth) * Math.PI * 2;
        const a2 = ((i + 0.5) / teeth) * Math.PI * 2;
        const a3 = ((i + 0.75) / teeth) * Math.PI * 2;
        if (i === 0) ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
        else ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
        ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
        ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
        ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, innerR * 0.68, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(230, 194, 122, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, holeR, 0, Math.PI * 2);
      ctx.fillStyle = '#0e1218';
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    _menuHoverAmount(key, rect, focused = false) {
      const over = MathUtils.pointInRect(this.input.pointer.x, this.input.pointer.y, rect) || focused;
      const prev = this._hoverMap[key] || 0;
      const next = prev + ((over ? 1 : 0) - prev) * 0.22;
      this._hoverMap[key] = next;
      return next;
    }

    _drawMenuButton(ctx, key, rect, label, opts = {}) {
      const { primary = false, accent = '#c5944c', focused = false } = opts;
      const hAmt = this._menuHoverAmount(key, rect, focused);
      const lift = hAmt * 2.5;
      const bx = rect.x - lift;
      const by = rect.y - lift * 0.5;
      const bw = rect.w + lift * 2;
      const bh = rect.h + lift;

      ctx.save();
      if (primary) {
        const grad = ctx.createLinearGradient(bx, by, bx, by + bh);
        grad.addColorStop(0, hAmt > 0.2 ? '#ffe394' : '#f2c15a');
        grad.addColorStop(1, hAmt > 0.2 ? '#d99e32' : '#b8832d');
        ctx.fillStyle = grad;
        this._roundRect(ctx, bx, by, bw, bh, 9);
        ctx.fill();
        ctx.strokeStyle = focused ? '#ffffff' : '#ffe6a3';
        ctx.lineWidth = 2 + hAmt;
        ctx.stroke();

        ctx.fillStyle = '#131720';
        ctx.font = 'bold 16px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(label, rect.x + rect.w * 0.5, rect.y + rect.h * 0.5 + 6);
      } else {
        ctx.fillStyle = hAmt > 0.25 ? '#263042' : '#1b2230';
        this._roundRect(ctx, bx, by, bw, bh, 8);
        ctx.fill();
        ctx.strokeStyle = focused ? '#ffd166' : hAmt > 0.2 ? accent : '#4b5568';
        ctx.lineWidth = focused ? 2.4 : 1.6 + hAmt * 0.6;
        ctx.stroke();

        ctx.fillStyle = focused || hAmt > 0.35 ? '#ffd166' : '#e4ebf4';
        ctx.font = 'bold 14px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(label, rect.x + rect.w * 0.5, rect.y + rect.h * 0.5 + 5);
      }
      ctx.restore();
    }

    _drawVolumeRow(ctx, key, label, value, decRect, barRect, incRect, muted = false) {
      const pct = Math.round(value * 100);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = muted ? '#7e8999' : '#e6c27a';
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.fillText(label, decRect.x, decRect.y - 5);

      ctx.textAlign = 'right';
      ctx.fillStyle = muted ? '#7e8999' : '#7ae582';
      ctx.fillText(`${pct}%`, incRect.x + incRect.w, decRect.y - 5);
      ctx.restore();

      this._drawMenuButton(ctx, `${key}_dec`, decRect, '-', { accent: '#8ecae6' });
      this._drawMenuButton(ctx, `${key}_inc`, incRect, '+', { accent: '#8ecae6' });

      const hoverBar = MathUtils.pointInRect(this.input.pointer.x, this.input.pointer.y, barRect);
      ctx.save();
      ctx.fillStyle = '#0d1118';
      this._roundRect(ctx, barRect.x, barRect.y, barRect.w, barRect.h, 7);
      ctx.fill();
      ctx.strokeStyle = hoverBar ? '#ffd166' : '#434d5f';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      const fillW = Math.max(0, (barRect.w - 8) * value);
      if (fillW > 0) {
        ctx.fillStyle = muted ? '#4b5568' : '#7ae582';
        this._roundRect(ctx, barRect.x + 4, barRect.y + 6, fillW, barRect.h - 12, 4);
        ctx.fill();
      }
      const knobX = barRect.x + 4 + fillW;
      ctx.fillStyle = muted ? '#9aa5b4' : '#ffd166';
      ctx.beginPath();
      ctx.arc(knobX, barRect.y + barRect.h * 0.5, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawTitleOverlay(ctx, W, H) {
      // Dark foundry vignette + animated industrial gears & embers behind menu
      const gradBg = ctx.createRadialGradient(W * 0.5, H * 0.55, 110, W * 0.5, H * 0.5, 680);
      gradBg.addColorStop(0, 'rgba(28, 18, 12, 0.56)');
      gradBg.addColorStop(1, 'rgba(7, 9, 14, 0.84)');
      ctx.fillStyle = gradBg;
      ctx.fillRect(0, 0, W, H);

      const t = this.sim.time;
      // Animated flanking industrial cogwheels
      this._drawGear(ctx, 142, 240, 74, 12, t * 0.35, '#191f2b', '#6d5330');
      this._drawGear(ctx, 224, 336, 46, 8, -t * 0.525 + 0.3, '#1b2230', '#8b683b');
      this._drawGear(ctx, 1138, 250, 76, 12, -t * 0.32, '#191f2b', '#6d5330');
      this._drawGear(ctx, 1054, 348, 48, 8, t * 0.48, '#1b2230', '#8b683b');

      // Subtle rising foundry ember sparks around the menu frame
      for (let i = 0; i < 14; i++) {
        const seed = i * 1.73;
        const px = 120 + ((i * 89 + Math.sin(t * 0.8 + seed) * 24) % (W - 240));
        const py = H - ((t * (28 + (i % 4) * 9) + i * 58) % (H - 80));
        const alpha = 0.25 + 0.35 * Math.sin(t * 3 + seed);
        ctx.fillStyle = i % 3 === 0 ? `rgba(76, 201, 240, ${alpha.toFixed(2)})` : `rgba(255, 183, 3, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(px, py, (i % 2) + 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      const panelRect = CONFIG.MENU.panel;
      const rawT = MathUtils.clamp(this.sim.menuTransition, 0, 1);
      const ease = 1 - Math.pow(1 - rawT, 3);

      ctx.save();
      ctx.globalAlpha = ease;
      ctx.translate(0, (1 - ease) * 14);

      const { x: cx, y: cy, w: cw, h: ch } = panelRect;
      const cardGrad = ctx.createLinearGradient(cx, cy, cx, cy + ch);
      cardGrad.addColorStop(0, 'rgba(22, 27, 37, 0.96)');
      cardGrad.addColorStop(1, 'rgba(14, 18, 25, 0.97)');
      ctx.fillStyle = cardGrad;
      this._roundRect(ctx, cx, cy, cw, ch, 14);
      ctx.fill();
      ctx.strokeStyle = '#c5944c';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Inner brass border & corner rivets
      ctx.strokeStyle = 'rgba(230, 194, 122, 0.22)';
      ctx.lineWidth = 1;
      this._roundRect(ctx, cx + 8, cy + 8, cw - 16, ch - 16, 10);
      ctx.stroke();
      for (const [rx, ry] of [[cx + 18, cy + 18], [cx + cw - 18, cy + 18], [cx + 18, cy + ch - 18], [cx + cw - 18, cy + ch - 18]]) {
        ctx.fillStyle = '#8b6a3b';
        ctx.beginPath();
        ctx.arc(rx, ry, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      const panel = this.sim.menuPanel || 'MAIN';
      const prog = this.sim.progress || { bestScore: 0, highestLevel: 1, totalClears: 0, bestAccuracyPct: 0 };

      if (panel === 'MAIN') {
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffd166';
        ctx.font = 'bold 34px Consolas, monospace';
        ctx.fillText('CRUCIBLE MANOMETER', W / 2, cy + 56);

        ctx.fillStyle = '#9aa5b4';
        ctx.font = 'bold 13px Consolas, monospace';
        ctx.fillText('HIGH-PRESSURE ALCHEMICAL SMELTING & TANK NETWORK SIMULATOR', W / 2, cy + 82);

        // Saved Progress strip
        ctx.fillStyle = 'rgba(13, 18, 26, 0.9)';
        this._roundRect(ctx, cx + 60, cy + 98, cw - 120, 30, 6);
        ctx.fill();
        ctx.strokeStyle = '#334055';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#8ecae6';
        ctx.font = 'bold 12px Consolas, monospace';
        ctx.fillText(
          `BEST ${prog.bestScore}   ·   HIGHEST LVL ${prog.highestLevel}   ·   CLEARS ${prog.totalClears}   ·   TOP ACC ${prog.bestAccuracyPct || 0}%`,
          W / 2,
          cy + 117
        );

        const focus = this.sim.menuFocusIndex || 0;
        const canContinue = prog.highestLevel > 1;
        if (canContinue) {
          this._drawMenuButton(ctx, 'playSplit', CONFIG.MENU.playSplit, 'PLAY (NEW RUN)', {
            primary: true,
            focused: focus === 0,
          });
          this._drawMenuButton(ctx, 'continueBtn', CONFIG.MENU.continueBtn, `CONTINUE LVL ${prog.highestLevel} [L]`, {
            primary: false,
            accent: '#7ae582',
          });
        } else {
          this._drawMenuButton(ctx, 'playFull', CONFIG.MENU.playFull, '▶  PLAY CRUCIBLE MANOMETER', {
            primary: true,
            focused: focus === 0,
          });
        }

        this._drawMenuButton(ctx, 'instructionsBtn', CONFIG.MENU.instructionsBtn, 'INSTRUCTIONS & CONTROLS', {
          focused: focus === 1,
          accent: '#4cc9f0',
        });
        this._drawMenuButton(ctx, 'soundBtn', CONFIG.MENU.soundBtn, `SOUND SETTINGS (${this.sound.muted ? 'MUTED' : `${Math.round(this.sound.masterVolume * 100)}%`})`, {
          focused: focus === 2,
          accent: '#ffd166',
        });
        this._drawMenuButton(ctx, 'creditsBtn', CONFIG.MENU.creditsBtn, 'CREDITS', {
          focused: focus === 3,
          accent: '#e6c27a',
        });

        ctx.fillStyle = '#8e9bae';
        ctx.font = '12px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('[↑/↓ or W/S] Select   ·   [SPACE / ENTER] Activate   ·   [M] Toggle Mute', W / 2, cy + 426);
      } else if (panel === 'INSTRUCTIONS') {
        ctx.textAlign = 'center';
        ctx.fillStyle = '#4cc9f0';
        ctx.font = 'bold 24px Consolas, monospace';
        ctx.fillText('OPERATIONS MANUAL', W / 2, cy + 48);

        ctx.fillStyle = '#9aa5b4';
        ctx.font = '12px Consolas, monospace';
        ctx.fillText('EQUALIZE ALL CONNECTED TANKS & HOLD MANOMETER IN TARGET BAND TO SMELT', W / 2, cy + 72);

        const colLeft = cx + 38;
        const colRight = cx + 362;
        const controlsList = [
          ['[WASD / ARROWS]', 'Move maintenance worker'],
          ['[Q] / [SPACE]', 'Stoke Bellows (+) / Relief Vent (-)'],
          ['[1] [2] [3] [4]', 'Toggle V1-V4 tank transfer valves'],
          ['[Z] / [X] / [V]', 'Slag Trim balance (- / + / Zero)'],
          ['[T] / [G]', 'Cycle Aux node tap / Siphon bridge'],
          ['[F] / [E] / Click', 'Seal pipe leaks & break slag crusts'],
          ['[P] / [M]', 'Pause rig / Toggle master audio'],
        ];
        ctx.textAlign = 'left';
        ctx.font = 'bold 12px Consolas, monospace';
        ctx.fillStyle = '#ffd166';
        ctx.fillText('CONTROLS', colLeft, cy + 106);
        controlsList.forEach(([keyLabel, desc], idx) => {
          const yy = cy + 132 + idx * 32;
          ctx.fillStyle = '#8ecae6';
          ctx.font = 'bold 12px Consolas, monospace';
          ctx.fillText(keyLabel, colLeft, yy);
          ctx.fillStyle = '#dde5ed';
          ctx.font = '12px Consolas, monospace';
          ctx.fillText(desc, colLeft + 128, yy);
        });

        const rulesList = [
          '1. Link tanks via V1–V4 & use [Z/X] Trim',
          '   plus [G] Siphon to equalize spread.',
          '2. Every 3rd Manometer activation reverses',
          '   all conveyor belts & shuttle carts.',
          '3. Cooled slag channels harden into crusts',
          '   after countdown — break with [F]/Click.',
          '4. Beat Par Time & stay in Core (×2) for',
          '   Grade S bonuses (saved locally).',
        ];
        ctx.fillStyle = '#ffd166';
        ctx.font = 'bold 12px Consolas, monospace';
        ctx.fillText('FOUNDRY SYSTEMS', colRight, cy + 106);
        rulesList.forEach((line, idx) => {
          ctx.fillStyle = idx % 2 === 0 ? '#e5dcc8' : '#a9b7c9';
          ctx.font = '12px Consolas, monospace';
          ctx.fillText(line, colRight, cy + 132 + idx * 27);
        });

        this._drawMenuButton(ctx, 'backBtn', CONFIG.MENU.backBtn, '← BACK TO MENU [ESC]', {
          accent: '#ffd166',
          focused: true,
        });
      } else if (panel === 'SOUND') {
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffd166';
        ctx.font = 'bold 24px Consolas, monospace';
        ctx.fillText('SOUND SETTINGS', W / 2, cy + 48);

        ctx.fillStyle = '#9aa5b4';
        ctx.font = '12px Consolas, monospace';
        ctx.fillText('PROCEDURAL WEB AUDIO MIXER · SETTINGS AUTO-SAVED TO LOCALSTORAGE', W / 2, cy + 72);

        this._drawMenuButton(
          ctx,
          'muteToggle',
          CONFIG.MENU.muteToggle,
          this.sound.muted ? '🔇 AUDIO OUTPUT: MUTED  (CLICK OR [M] TO ENABLE)' : '🔊 AUDIO OUTPUT: ENABLED  (CLICK OR [M] TO MUTE)',
          { accent: this.sound.muted ? '#ff4d6d' : '#7ae582' }
        );

        this._drawVolumeRow(
          ctx,
          'master',
          'MASTER VOLUME',
          this.sound.masterVolume,
          CONFIG.MENU.masterDec,
          CONFIG.MENU.masterBar,
          CONFIG.MENU.masterInc,
          this.sound.muted
        );
        this._drawVolumeRow(
          ctx,
          'amb',
          'AMBIENCE, FURNACE & CONVEYORS',
          this.sound.ambienceVolume,
          CONFIG.MENU.ambDec,
          CONFIG.MENU.ambBar,
          CONFIG.MENU.ambInc,
          this.sound.muted
        );
        this._drawVolumeRow(
          ctx,
          'sfx',
          'SFX, MANOMETER & PRESSURE ALARMS',
          this.sound.sfxVolume,
          CONFIG.MENU.sfxDec,
          CONFIG.MENU.sfxBar,
          CONFIG.MENU.sfxInc,
          this.sound.muted
        );

        this._drawMenuButton(ctx, 'testSound', CONFIG.MENU.testSound, '♪ TEST AUDIO CHIME', {
          accent: '#4cc9f0',
        });
        this._drawMenuButton(ctx, 'backBtn', CONFIG.MENU.backBtn, '← BACK TO MENU [ESC]', {
          accent: '#ffd166',
        });
      } else if (panel === 'CREDITS') {
        ctx.textAlign = 'center';
        ctx.fillStyle = '#e6c27a';
        ctx.font = 'bold 24px Consolas, monospace';
        ctx.fillText('CREDITS & ARCHITECTURE', W / 2, cy + 48);

        ctx.fillStyle = '#ffd166';
        ctx.font = 'bold 16px Consolas, monospace';
        ctx.fillText('CRUCIBLE MANOMETER', W / 2, cy + 92);

        const creditLines = [
          ['CONCEPT & SIMULATION', 'High-Pressure Alchemical Smelting & Coupled 4-Tank Physics'],
          ['GRAPHICS ENGINE', 'Zero-Dependency HTML5 Canvas 2D + DPR-Aware Scaling'],
          ['AUDIO SYNTHESIS', 'Web Audio API Procedural Furnace, Steam, Belt & Alarm Synth'],
          ['TELEMETRY & STORAGE', 'External DOM HUD Sync + LocalStorage Score & Progress Save'],
          ['MECHANICS SUITE', 'U-Tube & Aux Bridge, 3rd-Act Belt Reversals, Cooling Slag Crusts'],
        ];
        creditLines.forEach(([role, detail], idx) => {
          const yy = cy + 138 + idx * 46;
          ctx.fillStyle = '#8ecae6';
          ctx.font = 'bold 12px Consolas, monospace';
          ctx.fillText(role, W / 2, yy);
          ctx.fillStyle = '#dde5ed';
          ctx.font = '13px Consolas, monospace';
          ctx.fillText(detail, W / 2, yy + 18);
        });

        this._drawMenuButton(ctx, 'backBtn', CONFIG.MENU.backBtn, '← BACK TO MENU [ESC]', {
          accent: '#ffd166',
          focused: true,
        });
      }

      ctx.restore();
    }

    _drawPauseOverlay(ctx, W, H) {
      ctx.fillStyle = 'rgba(9, 11, 16, 0.74)';
      ctx.fillRect(0, 0, W, H);

      const { x: cx, y: cy, w: cw, h: ch } = CONFIG.MENU.pausePanel;
      const rawT = MathUtils.clamp(this.sim.pauseTransition == null ? 1 : this.sim.pauseTransition, 0, 1);
      const ease = 1 - Math.pow(1 - rawT, 3);

      ctx.save();
      ctx.globalAlpha = ease;
      ctx.translate(0, (1 - ease) * 12);

      const cardGrad = ctx.createLinearGradient(cx, cy, cx, cy + ch);
      cardGrad.addColorStop(0, 'rgba(22, 27, 37, 0.97)');
      cardGrad.addColorStop(1, 'rgba(13, 17, 24, 0.98)');
      ctx.fillStyle = cardGrad;
      this._roundRect(ctx, cx, cy, cw, ch, 14);
      ctx.fill();
      ctx.strokeStyle = '#c5944c';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 28px Consolas, monospace';
      ctx.fillText('RIG PAUSED', W / 2, cy + 48);

      ctx.fillStyle = '#8ecae6';
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.fillText(
        `LVL ${String(this.sim.batchesCompleted + 1).padStart(2, '0')} · ASSAY ${Math.floor(this.sim.smeltProgress)}% · SCORE ${Math.floor(this.sim.score)}`,
        W / 2,
        cy + 74
      );

      const focus = this.sim.pauseFocusIndex || 0;
      this._drawMenuButton(ctx, 'pauseResumeBtn', CONFIG.MENU.pauseResumeBtn, '▶  RESUME GAME [P]', {
        primary: true,
        focused: focus === 0,
      });
      this._drawMenuButton(ctx, 'pauseRestartBtn', CONFIG.MENU.pauseRestartBtn, '↺  RESTART LEVEL [R]', {
        accent: '#4cc9f0',
        focused: focus === 1,
      });
      this._drawMenuButton(ctx, 'pauseMenuBtn', CONFIG.MENU.pauseMenuBtn, '⌂  MAIN MENU [B]', {
        accent: '#ffd166',
        focused: focus === 2,
      });

      ctx.fillStyle = '#8e9bae';
      ctx.font = '11px Consolas, monospace';
      ctx.fillText('[↑/↓] Select   ·   [ENTER/SPACE] Confirm   ·   [P/ESC] Resume', W / 2, cy + 292);
      ctx.restore();
    }

    _drawBlowoutWarningOverlay(ctx, W, H) {
      const tank = this.sim.tankNetwork.criticalTank;
      const risk = this.sim.tankNetwork.maxBlowoutRisk;
      if (!tank || risk <= 0) return;

      const flash = 0.5 + 0.5 * Math.sin(this.sim.time * (10 + risk * 12));
      const rem = Math.max(0, CONFIG.BLOWOUT_THRESHOLD_SEC - tank.criticalTimer);

      // Subtle pulsing red border vignette (non-graphic)
      ctx.save();
      ctx.strokeStyle = `rgba(255, 77, 109, ${(0.25 + 0.45 * risk) * flash})`;
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, W - 10, H - 10);

      // Top warning banner
      ctx.fillStyle = `rgba(42, 10, 16, ${0.82 + 0.14 * flash})`;
      this._roundRect(ctx, W / 2 - 270, 86, 540, 36, 8);
      ctx.fill();
      ctx.strokeStyle = '#ff4d6d';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        `⚠ OVERPRESSURE: ${tank.label} (${Math.round(tank.pressure)} kPa) · BLOWOUT IN ${rem.toFixed(1)}s — VENT [SPC] OR TRANSFER!`,
        W / 2,
        109
      );
      ctx.restore();
    }

    _drawGameOverOverlay(ctx, W, H) {
      ctx.fillStyle = 'rgba(10, 10, 14, 0.82)';
      ctx.fillRect(0, 0, W, H);

      const cw = 560;
      const ch = 336;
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
      ctx.font = 'bold 28px Consolas, monospace';
      ctx.fillText('PRESSURE BLOWOUT SHUTDOWN', W / 2, cy + 56);

      ctx.fillStyle = '#ffb3c1';
      ctx.font = 'bold 13px Consolas, monospace';
      ctx.fillText(
        this.sim.failureReason || 'CRITICAL PRESSURE THRESHOLD EXCEEDED',
        W / 2,
        cy + 86
      );

      const prog = this.sim.progress || { highestLevel: 1 };
      ctx.fillStyle = '#e6c27a';
      ctx.font = '15px Consolas, monospace';
      ctx.fillText(`LEVEL: ${this.sim.batchesCompleted + 1}   ·   FINAL SCORE: ${Math.floor(this.sim.score)}`, W / 2, cy + 122);
      ctx.fillText(
        `ACCURACY: ${this.sim.currentAccuracyPct}%   ·   TIME: ${Math.round(this.sim.levelElapsed)}s   ·   ACTS: ${this.sim.gameState.activationCount.total}`,
        W / 2,
        cy + 150
      );
      ctx.fillText(`PEAK PRESSURE: ${this.sim.peakPressure.toFixed(1)} kPa`, W / 2, cy + 178);
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 15px Consolas, monospace';
      ctx.fillText(`BEST SCORE: ${Math.floor(this.sim.bestScore)}   ·   HIGHEST LVL: ${prog.highestLevel}`, W / 2, cy + 206);

      // Recovery & Restart buttons
      const { retryLevel, newRun } = CONFIG.CONTROLS;
      const hoverRetry = MathUtils.pointInRect(this.input.pointer.x, this.input.pointer.y, retryLevel);
      const hoverNew = MathUtils.pointInRect(this.input.pointer.x, this.input.pointer.y, newRun);

      ctx.fillStyle = hoverRetry ? '#ffe08a' : '#ffd166';
      this._roundRect(ctx, retryLevel.x, retryLevel.y, retryLevel.w, retryLevel.h, 8);
      ctx.fill();
      ctx.fillStyle = '#151922';
      ctx.font = 'bold 14px Consolas, monospace';
      ctx.fillText('RETRY LEVEL [SPACE]', retryLevel.x + retryLevel.w * 0.5, retryLevel.y + 28);

      ctx.fillStyle = hoverNew ? '#2c3442' : '#1e242e';
      this._roundRect(ctx, newRun.x, newRun.y, newRun.w, newRun.h, 8);
      ctx.fill();
      ctx.strokeStyle = '#c5944c';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#e6c27a';
      ctx.font = 'bold 14px Consolas, monospace';
      ctx.fillText('NEW RUN [R]', newRun.x + newRun.w * 0.5, newRun.y + 28);

      ctx.fillStyle = '#8e9bae';
      ctx.font = '11px Consolas, monospace';
      ctx.fillText('Press [B] or [ESC] to Return to Main Menu', W / 2, cy + 308);
    }

    _drawCelebrationRings(ctx, cx, cy, animT, primaryCol, accentCol) {
      for (let i = 0; i < 3; i++) {
        const phase = (animT * 0.65 + i * 0.33) % 1;
        const radius = 140 + phase * 290;
        const alpha = (1 - phase) * 0.32;
        ctx.save();
        ctx.strokeStyle = i % 2 === 0 ? primaryCol : accentCol;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 3 - phase * 2;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawLevelCompleteOverlay(ctx, W, H) {
      ctx.fillStyle = 'rgba(8, 12, 18, 0.8)';
      ctx.fillRect(0, 0, W, H);

      const anim = this.sim.levelCompleteAnim || 0;
      this._drawCelebrationRings(ctx, W * 0.5, H * 0.5, anim, '#ffd166', '#7ae582');

      const { x: cx, y: cy, w: cw, h: ch } = CONFIG.MENU.lvlPanel;
      const rawT = MathUtils.clamp(anim * 3.8, 0, 1);
      const ease = 1 - Math.pow(1 - rawT, 3);
      const perf = this.sim.lastPerformance || {
        level: this.sim.batchesCompleted + 1,
        grade: 'A',
        accuracyPct: this.sim.currentAccuracyPct,
        timeSec: Math.round(this.sim.levelElapsed),
        parTime: this.sim.currentBatch.parTime || 65,
        baseBonus: 450,
        accuracyBonus: 300,
        timeBonus: 80,
        activationBonus: 120,
        totalBonus: 950,
        isNewBest: false,
      };
      const nextIdx = Math.min(this.sim.batchIndex + 1, CONFIG.BATCHES.length - 1);
      const nextBatch = CONFIG.BATCHES[nextIdx];
      const nextLvlNum = this.sim.batchesCompleted + 2;

      ctx.save();
      ctx.globalAlpha = ease;
      ctx.translate(0, (1 - ease) * 18);

      const grad = ctx.createLinearGradient(cx, cy, cx, cy + ch);
      grad.addColorStop(0, 'rgba(20, 27, 37, 0.97)');
      grad.addColorStop(1, 'rgba(12, 16, 24, 0.98)');
      ctx.fillStyle = grad;
      this._roundRect(ctx, cx, cy, cw, ch, 14);
      ctx.fill();
      ctx.strokeStyle = '#7ae582';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#7ae582';
      ctx.font = 'bold 28px Consolas, monospace';
      ctx.fillText(`LEVEL ${String(perf.level).padStart(2, '0')} COMPLETE!`, W / 2, cy + 48);

      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 13px Consolas, monospace';
      ctx.fillText(`${this.sim.currentBatch.name} · MANOMETER & TANKS EQUALIZED`, W / 2, cy + 74);

      // Animated Grade Crest + Accuracy & Clear Time card
      ctx.fillStyle = 'rgba(13, 18, 26, 0.9)';
      this._roundRect(ctx, cx + 44, cy + 92, cw - 88, 174, 10);
      ctx.fill();
      ctx.strokeStyle = '#364459';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Rotating pulse halo behind Grade letter
      const badgeX = cx + 114;
      const badgeY = cy + 150;
      const pulseR = 32 + Math.sin(anim * 5) * 3;
      ctx.strokeStyle = perf.grade === 'S' ? '#ffd166' : '#7ae582';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(badgeX, badgeY, pulseR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = perf.grade === 'S' ? '#ffd166' : '#7ae582';
      ctx.font = 'bold 34px Consolas, monospace';
      ctx.fillText(perf.grade, badgeX, badgeY + 11);
      ctx.fillStyle = '#9aa5b4';
      ctx.font = 'bold 11px Consolas, monospace';
      ctx.fillText('GRADE', badgeX, badgeY + 46);

      ctx.textAlign = 'left';
      const sx = cx + 180;
      ctx.fillStyle = '#8ecae6';
      ctx.font = 'bold 13px Consolas, monospace';
      ctx.fillText(
        `ACCURACY: ${perf.accuracyPct}%     TIME: ${perf.timeSec}s / PAR ${perf.parTime}s`,
        sx,
        cy + 124
      );
      ctx.fillStyle = '#dde5ed';
      ctx.font = '13px Consolas, monospace';
      ctx.fillText(
        `BASE CLEAR +${perf.baseBonus}   ·   ACCURACY +${perf.accuracyBonus}`,
        sx,
        cy + 152
      );
      ctx.fillText(
        `TIME MGMT  +${perf.timeBonus}   ·   ACTIVATIONS +${perf.activationBonus}`,
        sx,
        cy + 176
      );
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 15px Consolas, monospace';
      ctx.fillText(
        `LEVEL BONUS: +${perf.totalBonus}   ·   TOTAL SCORE: ${Math.floor(this.sim.score)}${perf.isNewBest ? '  ★ NEW BEST!' : ''}`,
        sx,
        cy + 206
      );

      ctx.textAlign = 'center';
      ctx.fillStyle = '#9ee493';
      ctx.font = 'bold 12px Consolas, monospace';
      const nextLabel = this.sim.endlessUnlocked
        ? `NEXT STAGE: ENDLESS OVERDRIVE +${nextLvlNum - 4}`
        : `NEXT STAGE: LVL ${String(nextLvlNum).padStart(2, '0')} · ${nextBatch.name}`;
      ctx.fillText(nextLabel, W / 2, cy + 248);

      const focus = this.sim.levelCompleteFocusIndex || 0;
      const contLabel = this.sim.endlessUnlocked
        ? '▶  CONTINUE ENDLESS [SPACE]'
        : `▶  CONTINUE TO LEVEL ${nextLvlNum} [SPACE]`;
      this._drawMenuButton(ctx, 'lvlContinueBtn', CONFIG.MENU.lvlContinueBtn, contLabel, {
        primary: true,
        focused: focus === 0,
      });
      this._drawMenuButton(ctx, 'lvlReplayBtn', CONFIG.MENU.lvlReplayBtn, '↺  REPLAY LEVEL [R]', {
        accent: '#4cc9f0',
        focused: focus === 1,
      });
      this._drawMenuButton(ctx, 'lvlMenuBtn', CONFIG.MENU.lvlMenuBtn, '⌂  MAIN MENU [B]', {
        accent: '#ffd166',
        focused: focus === 2,
      });

      ctx.fillStyle = '#8e9bae';
      ctx.font = '11px Consolas, monospace';
      ctx.fillText('[↑/↓] Select   ·   [ENTER/SPACE] Confirm', W / 2, cy + 422);
      ctx.restore();
    }

    _drawVictoryOverlay(ctx, W, H) {
      ctx.fillStyle = 'rgba(7, 11, 16, 0.84)';
      ctx.fillRect(0, 0, W, H);

      const anim = this.sim.victoryAnim || 0;
      this._drawCelebrationRings(ctx, W * 0.5, H * 0.5, anim, '#ffd166', '#4cc9f0');

      const { x: cx, y: cy, w: cw, h: ch } = CONFIG.MENU.vicPanel;
      const rawT = MathUtils.clamp(anim * 3.4, 0, 1);
      const ease = 1 - Math.pow(1 - rawT, 3);

      ctx.save();
      ctx.globalAlpha = ease;
      ctx.translate(0, (1 - ease) * 18);

      const grad = ctx.createLinearGradient(cx, cy, cx, cy + ch);
      grad.addColorStop(0, 'rgba(24, 29, 39, 0.97)');
      grad.addColorStop(1, 'rgba(13, 17, 24, 0.98)');
      ctx.fillStyle = grad;
      this._roundRect(ctx, cx, cy, cw, ch, 16);
      ctx.fill();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3.2;
      ctx.stroke();

      const gs = this.sim.gameState;
      const perf = this.sim.lastPerformance;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 30px Consolas, monospace';
      ctx.fillText('★  FOUNDRY STABILIZED!  ★', W / 2, cy + 52);

      ctx.fillStyle = '#7ae582';
      ctx.font = 'bold 14px Consolas, monospace';
      ctx.fillText(
        'ALL 4 LEVELS COMPLETED · PRESSURE NETWORK & SOLARIS CORE SECURED',
        W / 2,
        cy + 80
      );

      // Summary telemetry panel
      ctx.fillStyle = 'rgba(13, 18, 26, 0.9)';
      this._roundRect(ctx, cx + 48, cy + 100, cw - 96, 198, 10);
      ctx.fill();
      ctx.strokeStyle = '#534530';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 18px Consolas, monospace';
      ctx.fillText(
        `FINAL SCORE: ${Math.floor(this.sim.score)}   ·   BEST SCORE: ${Math.floor(this.sim.bestScore)}`,
        W / 2,
        cy + 134
      );

      if (perf) {
        ctx.fillStyle = '#7ae582';
        ctx.font = 'bold 14px Consolas, monospace';
        ctx.fillText(
          `LEVEL 4 GRADE ${perf.grade}   ·   ACCURACY ${perf.accuracyPct}%   ·   CLEAR ${perf.timeSec}s / PAR ${perf.parTime}s`,
          W / 2,
          cy + 166
        );
        ctx.fillStyle = '#8ecae6';
        ctx.font = '13px Consolas, monospace';
        ctx.fillText(
          `FINAL BONUS +${perf.totalBonus} (BASE ${perf.baseBonus} + ACC ${perf.accuracyBonus} + TIME ${perf.timeBonus} + ACT ${perf.activationBonus})`,
          W / 2,
          cy + 194
        );
      }

      ctx.fillStyle = '#e6c27a';
      ctx.font = '14px Consolas, monospace';
      ctx.fillText(
        `MANOMETER ACTIVATIONS: ${gs.activationCount.manometer}   ·   BELT REVERSALS: ${gs.activationCount.conveyorReversals}`,
        W / 2,
        cy + 228
      );
      ctx.fillStyle = '#a7b4c4';
      ctx.font = '13px Consolas, monospace';
      ctx.fillText(
        `PEAK CRUCIBLE PRESSURE: ${this.sim.peakPressure.toFixed(1)} kPa   ·   PROGRESS SAVED`,
        W / 2,
        cy + 256
      );
      if (perf && perf.isNewBest) {
        ctx.fillStyle = '#ffd166';
        ctx.font = 'bold 13px Consolas, monospace';
        ctx.fillText('★ NEW HIGH SCORE RECORD SET! ★', W / 2, cy + 282);
      }

      const focus = this.sim.victoryFocusIndex || 0;
      this._drawMenuButton(ctx, 'vicReplayBtn', CONFIG.MENU.vicReplayBtn, '↺  REPLAY [SPACE / R]', {
        primary: true,
        focused: focus === 0,
      });
      this._drawMenuButton(ctx, 'vicMenuBtn', CONFIG.MENU.vicMenuBtn, '⌂  MAIN MENU [B / ESC]', {
        accent: '#ffd166',
        focused: focus === 1,
      });

      ctx.fillStyle = '#8e9bae';
      ctx.font = '11px Consolas, monospace';
      ctx.fillText('[E] Endless Overdrive   ·   [←/→] Select   ·   [ENTER] Confirm', W / 2, cy + 412);
      ctx.restore();
    }
  }

  /* ============================================================================
   * 8B. EXTERNAL DOM HEADS-UP DISPLAY CONTROLLER
   * ========================================================================== */
  class ExternalHudSync {
    constructor() {
      this.cache = new Map();
      this.el = {
        levelBadge: document.getElementById('hud-level-badge'),
        batchName: document.getElementById('hud-batch-name'),
        gameStatus: document.getElementById('hud-game-status'),
        playerState: document.getElementById('hud-player-state'),
        playerPos: document.getElementById('hud-player-pos'),
        hullText: document.getElementById('hud-hull-text'),
        objText: document.getElementById('hud-obj-text'),
        assayFill: document.getElementById('hud-assay-fill'),
        scoreVal: document.getElementById('hud-score-val'),
        multBadge: document.getElementById('hud-mult-badge'),
        bestVal: document.getElementById('hud-best-val'),
        tankBlast: document.getElementById('hud-tank-blast'),
        tankN2: document.getElementById('hud-tank-n2'),
        tankHg: document.getElementById('hud-tank-hg'),
        tankRes: document.getElementById('hud-tank-res'),
        actTotal: document.getElementById('hud-act-total'),
        actMano: document.getElementById('hud-act-mano'),
        convFeed: document.getElementById('hud-conv-feed'),
        convOut: document.getElementById('hud-conv-out'),
        convShuttle: document.getElementById('hud-conv-shuttle'),
        slagCd: document.getElementById('hud-slag-cd'),
        slagCrust: document.getElementById('hud-slag-crust'),
        soundBtn: document.getElementById('hud-sound-btn'),
      };
    }

    _setText(key, text) {
      const node = this.el[key];
      if (!node) return;
      const cacheKey = `t:${key}`;
      if (this.cache.get(cacheKey) !== text) {
        node.textContent = text;
        this.cache.set(cacheKey, text);
      }
    }

    _setClass(key, cls) {
      const node = this.el[key];
      if (!node) return;
      const cacheKey = `c:${key}`;
      if (this.cache.get(cacheKey) !== cls) {
        node.className = cls;
        this.cache.set(cacheKey, cls);
      }
    }

    _tankClass(tank) {
      if (!tank || tank.enabled === false) return 'hud-chip is-stby';
      if (tank.state === 'CRITICAL') return 'hud-chip state-crit';
      if (tank.state === 'WARNING') return 'hud-chip state-warn';
      return 'hud-chip state-safe';
    }

    sync(sim) {
      const gs = sim.gameState;
      const prog = gs.levelProgress;
      const pp = gs.playerPosition;
      const tanks = gs.tankStates;
      const act = gs.activationCount;
      const conv = gs.conveyorDirections;
      const cool = gs.coolingTimers;

      this._setText('levelBadge', `LVL ${String(gs.currentLevel).padStart(2, '0')}`);
      this._setText('batchName', prog.batchName);
      this._setText('gameStatus', gs.gameStatus);
      const statusCls =
        gs.gameStatus === 'GAME_OVER'
          ? 'hud-pill state-crit'
          : gs.gameStatus === 'PLAYING' || gs.gameStatus === 'VICTORY' || gs.gameStatus === 'LEVEL_COMPLETE'
            ? 'hud-pill state-safe'
            : 'hud-pill state-warn';
      this._setClass('gameStatus', statusCls);

      const risk = sim.tankNetwork.maxBlowoutRisk;
      const pLabel = risk > 0 ? 'BLOWOUT RISK' : pp.state.toUpperCase();
      this._setText('playerState', pLabel);
      this._setClass(
        'playerState',
        risk > 0 ? 'hud-pill state-crit' : pp.state === 'walking' ? 'hud-pill is-rev' : 'hud-pill state-safe'
      );
      this._setText('playerPos', `X:${Math.round(pp.x)} Y:${Math.round(pp.y)}`);
      const hull = Math.ceil(prog.integrity);
      this._setText('hullText', `HULL ${hull}%`);

      const tol = sim.currentEqTolerance;
      const pct = Math.floor(prog.assay);
      const elapsedSec = Math.floor(prog.levelElapsed || 0);
      const parSec = Math.floor(prog.parTime || 65);
      const accPct = Math.round(prog.accuracyPct == null ? 100 : prog.accuracyPct);
      this._setText(
        'objText',
        `ASSAY ${pct}% · ACC ${accPct}% · ${elapsedSec}/${parSec}s · Δ${prog.tankSpread.toFixed(1)}/${tol.toFixed(0)}`
      );
      if (this.el.assayFill) {
        const wStr = `${MathUtils.clamp(prog.assay, 0, 100).toFixed(1)}%`;
        if (this.cache.get('w:assay') !== wStr) {
          this.el.assayFill.style.width = wStr;
          this.cache.set('w:assay', wStr);
        }
        this._setClass('assayFill', prog.puzzleReady ? 'hud-progress-fill is-locked' : 'hud-progress-fill');
      }

      this._setText('scoreVal', String(gs.score.current));
      this._setText('multBadge', `×${gs.score.multiplier}`);
      this._setClass('multBadge', gs.score.multiplier > 1 ? 'hud-pill state-warn' : 'hud-pill');
      const gradeTag = gs.score.lastGrade && gs.score.lastGrade !== '-' ? ` · ${gs.score.lastGrade}` : '';
      this._setText('bestVal', `BEST ${gs.score.best} · LVL${gs.score.highestLevel || 1}${gradeTag}`);

      this._setText('tankBlast', `B ${Math.round(tanks.blastTank.pressure)}`);
      this._setClass('tankBlast', this._tankClass(tanks.blastTank));

      this._setText('tankN2', `N2 ${Math.round(tanks.condenserN2.pressure)}`);
      this._setClass('tankN2', this._tankClass(tanks.condenserN2));

      this._setText(
        'tankHg',
        tanks.condenserHg.enabled === false ? 'HG STBY' : `HG ${Math.round(tanks.condenserHg.pressure)}`
      );
      this._setClass('tankHg', this._tankClass(tanks.condenserHg));

      this._setText(
        'tankRes',
        tanks.reserveTank.enabled === false ? 'RES STBY' : `RES ${Math.round(tanks.reserveTank.pressure)}`
      );
      this._setClass('tankRes', this._tankClass(tanks.reserveTank));

      this._setText('actTotal', `TOTAL ${act.total}`);
      const remRev = 3 - (act.manometer % 3);
      this._setText('actMano', `MANO ${act.manometer} (${remRev}→REV)`);
      this._setClass('actMano', remRev === 1 ? 'hud-pill state-warn' : 'hud-pill');

      this._setText('convFeed', conv.upperFeed < 0 ? 'FEED << REV' : 'FEED FWD >>');
      this._setClass('convFeed', conv.upperFeed < 0 ? 'hud-chip is-rev' : 'hud-chip state-safe');

      this._setText('convOut', conv.lowerOutput < 0 ? 'OUT << REV' : 'OUT FWD >>');
      this._setClass('convOut', conv.lowerOutput < 0 ? 'hud-chip is-rev' : 'hud-chip state-safe');

      if (!conv.shuttleActive) {
        this._setText('convShuttle', 'SHUTTLE STBY');
        this._setClass('convShuttle', 'hud-chip is-stby');
      } else {
        this._setText('convShuttle', conv.frontShuttle < 0 ? 'SHUTTLE <<' : 'SHUTTLE >>');
        this._setClass('convShuttle', conv.frontShuttle < 0 ? 'hud-chip is-rev' : 'hud-chip state-warn');
      }

      if (cool.nextCrustCountdown > 0) {
        this._setText('slagCd', `CRUST ${cool.nextCrustCountdown.toFixed(1)}s · ${Math.round(cool.slagChannelTemp)}°C`);
        this._setClass(
          'slagCd',
          cool.nextCrustCountdown <= 3.5 ? 'hud-pill state-warn' : 'hud-pill'
        );
      } else {
        this._setText('slagCd', `${Math.round(cool.slagChannelTemp)}°C`);
        this._setClass('slagCd', 'hud-pill');
      }
      this._setText('slagCrust', `CRUSTS ${cool.activeCrustCount}`);
      if (this.el.soundBtn && sim.sound) {
        const muted = sim.sound.muted;
        this._setText('soundBtn', muted ? '🔇 MUTED' : '🔊 ON');
        this._setClass('soundBtn', muted ? 'hud-btn state-crit' : 'hud-btn state-safe');
        const pressedStr = muted ? 'false' : 'true';
        if (this.cache.get('a:sound') !== pressedStr) {
          this.el.soundBtn.setAttribute('aria-pressed', pressedStr);
          this.cache.set('a:sound', pressedStr);
        }
      }
    }
  }

  /* ============================================================================
   * 9. MAIN GAME CONTROLLER & REQUESTANIMATIONFRAME LOOP
   * ========================================================================== */
  class Game {
    constructor(canvas) {
      this.canvas = canvas;
      this.stageEl = canvas.parentElement;
      this.ctx = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d');

      this.sound = new SoundEngine();
      this.particles = new ParticleSystem();
      this.input = new InputController(canvas, this.sound);
      this.sim = new CrucibleSim(this.particles, this.sound);
      this.renderer = new Renderer(this.ctx, this.sim, this.input, this.sound);
      this.hud = new ExternalHudSync();

      this.lastTime = 0;
      this.rafId = null;

      this._resize = this._resize.bind(this);
      this._loop = this._loop.bind(this);

      window.addEventListener('resize', this._resize);
      window.addEventListener('orientationchange', this._resize);
      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', this._resize);
      }
      if (typeof ResizeObserver === 'function' && this.stageEl) {
        this._stageObserver = new ResizeObserver(this._resize);
        this._stageObserver.observe(this.stageEl);
      }
      if (this.hud.el.soundBtn) {
        this.hud.el.soundBtn.addEventListener('click', () => {
          this.sound.unlock();
          this.sound.toggleMute();
          this.hud.sync(this.sim);
          this.hud.el.soundBtn.blur();
        });
      }
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
          this.lastTime = performance.now();
        }
      });

      this._resize();
      this.hud.sync(this.sim);
    }

    _resize() {
      const box = this.stageEl
        ? this.stageEl.getBoundingClientRect()
        : { width: window.innerWidth, height: window.innerHeight };
      const vw = Math.max(1, box.width || window.innerWidth);
      const vh = Math.max(1, box.height || window.innerHeight);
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
        this.sound.unlock();
        this.sound.toggleMute();
        this.hud.sync(this.sim);
        return;
      }

      if (this.input.consumeKeyPress('KeyC')) {
        this.sim.showColliders = !this.sim.showColliders;
        return;
      }

      if (this.sim.state === 'TITLE') {
        const panel = this.sim.menuPanel || 'MAIN';
        const canContinue = this.sim.progress && this.sim.progress.highestLevel > 1;
        const M = CONFIG.MENU;

        if (panel === 'MAIN') {
          if (this.input.consumeKeyPress('ArrowDown') || this.input.consumeKeyPress('KeyS')) {
            this.sim.menuFocusIndex = ((this.sim.menuFocusIndex || 0) + 1) % 4;
            this.sound.playMenuClick();
            return;
          }
          if (this.input.consumeKeyPress('ArrowUp') || this.input.consumeKeyPress('KeyW')) {
            this.sim.menuFocusIndex = ((this.sim.menuFocusIndex || 0) + 3) % 4;
            this.sound.playMenuClick();
            return;
          }
          if (
            canContinue &&
            (this.input.consumeKeyPress('KeyL') ||
              (clicked && MathUtils.pointInRect(px, py, M.continueBtn)))
          ) {
            this.sim.startAtLevel(this.sim.progress.highestLevel);
            return;
          }

          if (clicked) {
            const playRect = canContinue ? M.playSplit : M.playFull;
            if (MathUtils.pointInRect(px, py, playRect)) {
              this.sim.startGame();
            } else if (MathUtils.pointInRect(px, py, M.instructionsBtn)) {
              this.sim.menuFocusIndex = 1;
              this.sim.setMenuPanel('INSTRUCTIONS');
            } else if (MathUtils.pointInRect(px, py, M.soundBtn)) {
              this.sim.menuFocusIndex = 2;
              this.sim.setMenuPanel('SOUND');
            } else if (MathUtils.pointInRect(px, py, M.creditsBtn)) {
              this.sim.menuFocusIndex = 3;
              this.sim.setMenuPanel('CREDITS');
            }
            return;
          }

          if (this.input.consumeKeyPress('Space') || this.input.consumeKeyPress('Enter')) {
            const idx = this.sim.menuFocusIndex || 0;
            if (idx === 0) this.sim.startGame();
            else if (idx === 1) this.sim.setMenuPanel('INSTRUCTIONS');
            else if (idx === 2) this.sim.setMenuPanel('SOUND');
            else if (idx === 3) this.sim.setMenuPanel('CREDITS');
          }
          return;
        }

        // Sub-panels: INSTRUCTIONS, SOUND, CREDITS
        if (
          this.input.consumeKeyPress('Escape') ||
          this.input.consumeKeyPress('Backspace') ||
          (clicked && MathUtils.pointInRect(px, py, M.backBtn))
        ) {
          this.sim.setMenuPanel('MAIN');
          return;
        }

        if (panel === 'SOUND') {
          if (clicked && MathUtils.pointInRect(px, py, M.muteToggle)) {
            this.sound.unlock();
            this.sound.toggleMute();
            this.sound.playMenuClick();
            this.hud.sync(this.sim);
            return;
          }
          if (clicked && MathUtils.pointInRect(px, py, M.testSound)) {
            this.sound.unlock();
            this.sound.playTestChime();
            return;
          }
          if (clicked && MathUtils.pointInRect(px, py, M.masterDec)) {
            this.sound.setMasterVolume(this.sound.masterVolume - 0.1);
            this.sound.playMenuClick();
            this.hud.sync(this.sim);
            return;
          }
          if (clicked && MathUtils.pointInRect(px, py, M.masterInc)) {
            this.sound.setMasterVolume(this.sound.masterVolume + 0.1);
            this.sound.playMenuClick();
            this.hud.sync(this.sim);
            return;
          }
          if (clicked && MathUtils.pointInRect(px, py, M.ambDec)) {
            this.sound.setAmbienceVolume(this.sound.ambienceVolume - 0.1);
            this.sound.playMenuClick();
            return;
          }
          if (clicked && MathUtils.pointInRect(px, py, M.ambInc)) {
            this.sound.setAmbienceVolume(this.sound.ambienceVolume + 0.1);
            this.sound.playMenuClick();
            return;
          }
          if (clicked && MathUtils.pointInRect(px, py, M.sfxDec)) {
            this.sound.setSfxVolume(this.sound.sfxVolume - 0.1);
            this.sound.playMenuClick();
            return;
          }
          if (clicked && MathUtils.pointInRect(px, py, M.sfxInc)) {
            this.sound.setSfxVolume(this.sound.sfxVolume + 0.1);
            this.sound.playMenuClick();
            return;
          }
          if (this.input.pointer.down || clicked) {
            if (MathUtils.pointInRect(px, py, M.masterBar)) {
              this.sound.setMasterVolume((px - M.masterBar.x) / M.masterBar.w);
              if (clicked) this.sound.playMenuClick();
              this.hud.sync(this.sim);
              return;
            }
            if (MathUtils.pointInRect(px, py, M.ambBar)) {
              this.sound.setAmbienceVolume((px - M.ambBar.x) / M.ambBar.w);
              if (clicked) this.sound.playMenuClick();
              return;
            }
            if (MathUtils.pointInRect(px, py, M.sfxBar)) {
              this.sound.setSfxVolume((px - M.sfxBar.x) / M.sfxBar.w);
              if (clicked) this.sound.playMenuClick();
              return;
            }
          }
          return;
        }

        if (this.input.consumeKeyPress('Space') || this.input.consumeKeyPress('Enter')) {
          this.sim.setMenuPanel('MAIN');
        }
        return;
      }

      if (this.sim.state === 'LEVEL_COMPLETE') {
        const M = CONFIG.MENU;
        if (this.input.consumeKeyPress('ArrowDown') || this.input.consumeKeyPress('KeyS')) {
          this.sim.levelCompleteFocusIndex = ((this.sim.levelCompleteFocusIndex || 0) + 1) % 3;
          this.sound.playMenuClick();
          return;
        }
        if (this.input.consumeKeyPress('ArrowUp') || this.input.consumeKeyPress('KeyW')) {
          this.sim.levelCompleteFocusIndex = ((this.sim.levelCompleteFocusIndex || 0) + 2) % 3;
          this.sound.playMenuClick();
          return;
        }
        if (this.input.consumeKeyPress('KeyR')) {
          this.sim.restartLevel();
          return;
        }
        if (this.input.consumeKeyPress('KeyB') || this.input.consumeKeyPress('Escape')) {
          this.sim.returnToMenu();
          return;
        }
        if (clicked) {
          if (MathUtils.pointInRect(px, py, M.lvlContinueBtn)) {
            this.sim.proceedToNextLevel();
          } else if (MathUtils.pointInRect(px, py, M.lvlReplayBtn)) {
            this.sim.restartLevel();
          } else if (MathUtils.pointInRect(px, py, M.lvlMenuBtn)) {
            this.sim.returnToMenu();
          }
          return;
        }
        if (this.input.consumeKeyPress('Space') || this.input.consumeKeyPress('Enter')) {
          const idx = this.sim.levelCompleteFocusIndex || 0;
          if (idx === 0) this.sim.proceedToNextLevel();
          else if (idx === 1) this.sim.restartLevel();
          else this.sim.returnToMenu();
        }
        return;
      }

      if (this.sim.state === 'GAME_OVER') {
        if (this.input.consumeKeyPress('KeyB') || this.input.consumeKeyPress('Escape')) {
          this.sim.returnToMenu();
        } else if (
          this.input.consumeKeyPress('KeyR') ||
          (clicked && MathUtils.pointInRect(px, py, CONFIG.CONTROLS.newRun))
        ) {
          this.sim.startGame();
        } else if (
          this.input.consumeKeyPress('Space') ||
          this.input.consumeKeyPress('Enter') ||
          (clicked && MathUtils.pointInRect(px, py, CONFIG.CONTROLS.retryLevel))
        ) {
          this.sim.restartLevel();
        }
        return;
      }

      if (this.sim.state === 'VICTORY') {
        const M = CONFIG.MENU;
        if (this.input.consumeKeyPress('ArrowRight') || this.input.consumeKeyPress('KeyD') || this.input.consumeKeyPress('ArrowDown')) {
          this.sim.victoryFocusIndex = ((this.sim.victoryFocusIndex || 0) + 1) % 2;
          this.sound.playMenuClick();
          return;
        }
        if (this.input.consumeKeyPress('ArrowLeft') || this.input.consumeKeyPress('KeyA') || this.input.consumeKeyPress('ArrowUp')) {
          this.sim.victoryFocusIndex = ((this.sim.victoryFocusIndex || 0) + 1) % 2;
          this.sound.playMenuClick();
          return;
        }
        if (this.input.consumeKeyPress('KeyE')) {
          this.sim.continueEndless();
          return;
        }
        if (this.input.consumeKeyPress('KeyR')) {
          this.sim.startGame();
          return;
        }
        if (this.input.consumeKeyPress('KeyB') || this.input.consumeKeyPress('Escape')) {
          this.sim.returnToMenu();
          return;
        }
        if (clicked) {
          if (MathUtils.pointInRect(px, py, M.vicReplayBtn)) {
            this.sim.startGame();
          } else if (MathUtils.pointInRect(px, py, M.vicMenuBtn)) {
            this.sim.returnToMenu();
          }
          return;
        }
        if (this.input.consumeKeyPress('Space') || this.input.consumeKeyPress('Enter')) {
          if ((this.sim.victoryFocusIndex || 0) === 0) this.sim.startGame();
          else this.sim.returnToMenu();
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
        const M = CONFIG.MENU;
        if (this.input.consumeKeyPress('ArrowDown') || this.input.consumeKeyPress('KeyS')) {
          this.sim.pauseFocusIndex = ((this.sim.pauseFocusIndex || 0) + 1) % 3;
          this.sound.playMenuClick();
          return;
        }
        if (this.input.consumeKeyPress('ArrowUp') || this.input.consumeKeyPress('KeyW')) {
          this.sim.pauseFocusIndex = ((this.sim.pauseFocusIndex || 0) + 2) % 3;
          this.sound.playMenuClick();
          return;
        }
        if (this.input.consumeKeyPress('KeyR')) {
          this.sim.restartLevel();
          return;
        }
        if (this.input.consumeKeyPress('KeyN')) {
          this.sim.startGame();
          return;
        }
        if (this.input.consumeKeyPress('KeyB')) {
          this.sim.returnToMenu();
          return;
        }
        if (this.input.consumeKeyPress('Space') || this.input.consumeKeyPress('Enter')) {
          const idx = this.sim.pauseFocusIndex || 0;
          if (idx === 0) this.sim.togglePause();
          else if (idx === 1) this.sim.restartLevel();
          else this.sim.returnToMenu();
          return;
        }
        if (clicked) {
          if (MathUtils.pointInRect(px, py, M.pauseResumeBtn)) {
            this.sim.togglePause();
          } else if (MathUtils.pointInRect(px, py, M.pauseRestartBtn)) {
            this.sim.restartLevel();
          } else if (MathUtils.pointInRect(px, py, M.pauseMenuBtn)) {
            this.sim.returnToMenu();
          } else if (!MathUtils.pointInRect(px, py, M.pausePanel)) {
            this.sim.togglePause();
          }
        }
        return;
      }

      // Zero Manometer Balance Trim ([V] or clicking ZERO button)
      if (
        this.input.consumeKeyPress('KeyV') ||
        (clicked && MathUtils.pointInRect(px, py, CONFIG.CONTROLS.trimZero))
      ) {
        this.sim.zeroManometerTrim();
        return;
      }

      // Toggle Tank Transfer Valves ([1], [2], [3], [4]) & Aux Manometer ([T] Tap, [G] Siphon)
      if (this.input.consumeKeyPress('Digit1')) {
        this.sim.toggleValve('v1');
        return;
      }
      if (this.input.consumeKeyPress('Digit2')) {
        this.sim.toggleValve('v2');
        return;
      }
      if (this.input.consumeKeyPress('Digit3')) {
        this.sim.toggleValve('v3');
        return;
      }
      if (this.input.consumeKeyPress('Digit4')) {
        this.sim.toggleValve('v4');
        return;
      }
      if (this.input.consumeKeyPress('KeyT')) {
        this.sim.cycleAuxTap();
        return;
      }
      if (this.input.consumeKeyPress('KeyG')) {
        this.sim.toggleSiphonMode();
        return;
      }

      if (clicked) {
        if (MathUtils.pointInRect(px, py, CONFIG.CONTROLS.valve1)) {
          this.sim.toggleValve('v1');
          return;
        }
        if (MathUtils.pointInRect(px, py, CONFIG.CONTROLS.valve2)) {
          this.sim.toggleValve('v2');
          return;
        }
        if (MathUtils.pointInRect(px, py, CONFIG.CONTROLS.valve3)) {
          this.sim.toggleValve('v3');
          return;
        }
        if (MathUtils.pointInRect(px, py, CONFIG.CONTROLS.valve4)) {
          this.sim.toggleValve('v4');
          return;
        }
        if (MathUtils.pointInRect(px, py, CONFIG.CONTROLS.auxTap)) {
          this.sim.cycleAuxTap();
          return;
        }
        if (MathUtils.pointInRect(px, py, CONFIG.CONTROLS.auxSiphon)) {
          this.sim.toggleSiphonMode();
          return;
        }
        for (const pv of CONFIG.PIPE_VALVES) {
          if (MathUtils.dist(px, py, pv.x, pv.y) <= pv.r) {
            this.sim.toggleValve(pv.id);
            return;
          }
        }
      }

      // Active gameplay discrete actions: Seal Leaks or Break Cooled Slag Crusts ([F] / [E] / Click)
      if (this.input.consumeKeyPress('KeyF')) {
        const acted = this.sim.sealLeakAt(0, 0, true) || this.sim.breakCrustAt(0, 0, true);
        if (!acted) {
          this.sim.player.triggerWorkAction();
        }
      } else if (this.input.consumeKeyPress('KeyE') && this.sim.player.x >= 245) {
        const acted = this.sim.sealLeakAt(0, 0, true) || this.sim.breakCrustAt(0, 0, true);
        if (!acted) {
          // Contextual [E] near right-side tanks toggles nearest valve V2/V3
          if (this.sim.player.x > 610) {
            this.sim.toggleValve(this.sim.player.y < 510 ? 'v2' : 'v3');
          } else {
            this.sim.player.triggerWorkAction();
          }
        }
      } else if (clicked) {
        if (MathUtils.pointInRect(px, py, CONFIG.CONTROLS.seal)) {
          const acted = this.sim.sealLeakAt(0, 0, true) || this.sim.breakCrustAt(0, 0, true);
          if (!acted) {
            this.sim.player.triggerWorkAction();
          }
        } else {
          const acted = this.sim.sealLeakAt(px, py, false) || this.sim.breakCrustAt(px, py, false);
          if (!acted && px >= 24 && px <= 740 && py >= 458 && py <= 558) {
            this.input.touchMoveTarget = { x: px, y: py };
          }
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
      if (this.sim.state !== 'PLAYING') {
        this.input.clearTouchTarget();
      }
      this.sim.update(dt, this.input);
      this.input.endFrame();
      this.hud.sync(this.sim);

      // Clear physical canvas and apply logical 1280x720 DPR-aware transform
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (this.offsetX > 0 || this.offsetY > 0) {
        this.ctx.fillStyle = '#0a0c10';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      }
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

    getState() {
      return this.sim.gameState;
    }

    resetState(status = 'TITLE') {
      this.input.clearTouchTarget();
      this.sim.resetRun();
      const next = this.sim.resetState(status);
      this.sim._captureLevelSnapshot();
      this.sim.updateState(0);
      this.hud.sync(this.sim);
      return next;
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
