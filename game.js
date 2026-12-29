/* Crucible Manometer — Single-Screen 2D Industrial Foundry Game */
(() => {
  "use strict";

  // Logical coordinate system (scales smoothly inside any viewport)
  const W = 1280;
  const H = 720;
  const STORAGE_KEY = "crucible_manometer_best_v1";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  // UI elements
  const titleOverlay = document.getElementById("titleOverlay");
  const gameOverOverlay = document.getElementById("gameOverOverlay");
  const startBtn = document.getElementById("startBtn");
  const retryBtn = document.getElementById("retryBtn");
  const muteBtn = document.getElementById("muteBtn");
  const restartBtn = document.getElementById("restartBtn");
  const titleBest = document.getElementById("titleBest");
  const finalScore = document.getElementById("finalScore");
  const finalBest = document.getElementById("finalBest");
  const finalPours = document.getElementById("finalPours");
  const finalHeat = document.getElementById("finalHeat");
  const failReason = document.getElementById("failReason");
  const endTitle = document.getElementById("endTitle");

  // Viewport transform state for pointer hit-testing
  let viewScale = 1;
  let viewOffsetX = 0;
  let viewOffsetY = 0;

  // Interactive diegetic valve regions (logical coordinates)
  const CONTROLS = {
    intake: { x: 185, y: 545, w: 145, h: 112, label: "STOKE", key: "W / ↑" },
    vent: { x: 350, y: 545, w: 145, h: 112, label: "VENT", key: "S / ↓" },
    pour: { x: 520, y: 545, w: 235, h: 112, label: "POUR BATCH", key: "SPACE" },
    damper: { x: 780, y: 545, w: 165, h: 112, label: "DAMPER", key: "SHIFT" },
  };

  // Game state
  let mode = "title"; // "title" | "playing" | "gameover"
  let bestScore = Number(localStorage.getItem(STORAGE_KEY) || 0);
  titleBest.textContent = bestScore.toLocaleString();

  // Persistent visual layers
  let brickPattern = null;
  let noiseCanvas = null;

  // Procedural Web Audio engine
  const audio = {
    ctx: null,
    muted: false,
    rumbleGain: null,
    hissGain: null,
    hissFilter: null,
    alarmTimer: 0,
    unlocked: false,

    init() {
      if (this.unlocked) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.unlocked = true;

      // Low furnace rumble (brownish filtered noise)
      const bufSize = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < bufSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (last + 0.03 * white) / 1.03;
        last = data[i];
        data[i] *= 2.8;
      }

      const rumble = this.ctx.createBufferSource();
      rumble.buffer = noiseBuf;
      rumble.loop = true;
      const rumbleFilter = this.ctx.createBiquadFilter();
      rumbleFilter.type = "lowpass";
      rumbleFilter.frequency.value = 110;
      this.rumbleGain = this.ctx.createGain();
      this.rumbleGain.gain.value = 0;
      rumble.connect(rumbleFilter).connect(this.rumbleGain).connect(this.ctx.destination);
      rumble.start();

      // Steam hiss (bandpass white noise)
      const hissBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const hData = hissBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) hData[i] = Math.random() * 2 - 1;

      const hiss = this.ctx.createBufferSource();
      hiss.buffer = hissBuf;
      hiss.loop = true;
      this.hissFilter = this.ctx.createBiquadFilter();
      this.hissFilter.type = "bandpass";
      this.hissFilter.frequency.value = 2400;
      this.hissFilter.Q.value = 1.4;
      this.hissGain = this.ctx.createGain();
      this.hissGain.gain.value = 0;
      hiss.connect(this.hissFilter).connect(this.hissGain).connect(this.ctx.destination);
      hiss.start();
    },

    updateAmbient(dt, pressure, isStoking, isVenting, inDanger) {
      if (!this.ctx) return;
      if (this.ctx.state === "suspended" && !this.muted) {
        this.ctx.resume().catch(() => {});
      }
      const active = mode === "playing" && !this.muted;
      const t = this.ctx.currentTime;
      const rumbleTarget = active ? 0.05 + (pressure / 100) * 0.08 + (isStoking ? 0.06 : 0) : 0.015 * (this.muted ? 0 : 1);
      const hissTarget = active && isVenting ? 0.14 : active && pressure > 82 ? 0.045 : 0;

      this.rumbleGain.gain.setTargetAtTime(rumbleTarget, t, 0.08);
      this.hissGain.gain.setTargetAtTime(hissTarget, t, 0.05);

      if (active && inDanger) {
        this.alarmTimer -= dt;
        if (this.alarmTimer <= 0) {
          this.alarmTimer = 0.58;
          this.tone(pressure > 85 ? 620 : 210, 0.08, "sawtooth", 0.045);
        }
      } else {
        this.alarmTimer = 0.1;
      }
    },

    tone(freq, dur, type = "triangle", vol = 0.08, slideTo = null) {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    },

    playPour() {
      this.tone(240, 0.22, "triangle", 0.11, 520);
      setTimeout(() => this.tone(520, 0.25, "sine", 0.09, 780), 90);
      // Sizzle burst
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * 0.45);
      const b = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = b;
      const filt = this.ctx.createBiquadFilter();
      filt.type = "highpass";
      filt.frequency.value = 1800;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      src.connect(filt).connect(g).connect(this.ctx.destination);
      src.start(t);
    },

    playClank() {
      this.tone(135, 0.08, "square", 0.05, 82);
    },

    playRupture() {
      this.tone(120, 0.65, "sawtooth", 0.16, 42);
      this.tone(320, 0.35, "square", 0.08, 90);
    },
  };

  // Input state
  const input = {
    left: false,
    right: false,
    intake: false,
    vent: false,
    damper: false,
    pointerId: null,
    pointerAction: null,
  };

  // Foundry Operator (player character) state & deck boundaries
  const player = {
    x: 638,
    y: 534,          // standing footline on iron deck
    vx: 0,
    facing: 1,       // +1 right, -1 left
    walkPhase: 0,
    idlePhase: 0,
    stepTimer: 0,
    actionTimer: 0,
    actionType: "",  // "" | "pour" | "bump"
    squash: 1,       // subtle vertical squash/stretch on pour/boundary hit
    minX: 70,        // left deck steel boundary stop
    maxX: 1210,      // right deck steel boundary stop
    halfW: 18,       // collision half-width
    height: 88,      // collision height
    invuln: 0,       // brief damage invulnerability after hazard hit
    maxSpeed: 340,
    accel: 2100,
    friction: 11.5,
  };

  // Solid deck obstacles (player cannot pass through these!)
  const SOLID_OBSTACLES = [
    { id: "SLAG CRATE", x: 132, y: 486, w: 56, h: 48, type: "crate" },
    { id: "BARRICADE",  x: 1142, y: 482, w: 52, h: 52, type: "stanchion" },
  ];

  // Cyclic floor steam-vent hazards
  const steamVents = [
    { x: 485, w: 46, timer: 2.4, phase: "idle" },   // idle | warn | erupt
    { x: 785, w: 46, timer: 5.2, phase: "idle" },
  ];

  // Falling molten slag drop hazards
  const slagDrops = [];
  let slagSpawnTimer = 3.2;

  // Simulation state
  const sim = {
    time: 0,
    score: 0,
    pours: 0,
    heat: 1,
    pressure: 50,         // 0..100 BAR
    pressureVel: 0,       // springy pressure momentum
    manometerLevel: 50,   // visual mercury fluid height (spring-damped)
    manometerVel: 0,
    targetCenter: 52,     // equilibrium band center
    targetVel: 0,
    targetGoal: 52,
    targetHalfWidth: 13,  // shrinks as heat increases
    nextTargetTimer: 4.5,
    surgeTimer: 7.5,
    surgeActive: 0,       // remaining seconds of furnace surge
    surgeDir: 1,          // +1 coal flare, -1 draft chill
    integrity: 100,       // 0..100 crucible structural integrity
    batchCharge: 0,       // 0..100 molten batch readiness
    lockStreak: 0,        // seconds continuously inside band
    combo: 1,             // 1..5
    damperEnergy: 100,    // 0..100
    damperCooldown: false,
    pourAnim: 0,          // 0..1 pouring liquid visual timer
    shake: 0,
    hitFlash: 0,
    goodFlash: 0,
    bannerText: "",
    bannerColor: "#ffbf3f",
    bannerTimer: 0,
    lastEndReason: "CRUCIBLE RUPTURE",
    bubbleSeed: 0,
    inBand: false,
    inDanger: false,
    cracks: [],
  };

  // Particle pools
  const sparks = [];
  const steams = [];
  const embers = [];
  const popups = [];

  // Conveyor belt items (ore chunks feeding left->crucible, ingots exiting crucible->right)
  const oreItems = [];
  const ingotItems = [];
  for (let i = 0; i < 6; i++) {
    oreItems.push({
      x: i * 86 + Math.random() * 18,
      w: 24 + Math.random() * 12,
      h: 13 + Math.random() * 7,
      hot: Math.random() < 0.45,
      tilt: (Math.random() - 0.5) * 0.22,
    });
  }
  for (let i = 0; i < 5; i++) {
    ingotItems.push({
      x: 800 + i * 102,
      w: 38,
      h: 14,
      heat: Math.max(0.15, 0.9 - i * 0.18),
    });
  }
  sim.beltOffset = 0;
  sim.auxManoLevel = 50;
  sim.auxManoVel = 0;

  // Upgraded molten-slag U-tube physics (two coupled columns + slosh + rising bubbles)
  sim.rightCol = 50;
  sim.rightColVel = 0;
  sim.leftCol = 50;
  sim.leftColVel = 0;
  sim.sloshAngle = 0;
  sim.sloshVel = 0;
  sim.ripplePhase = 0;
  sim.prevManoVel = 0;
  sim.dragColumn = null; // null | "left" | "right"
  sim.hoverColumn = null;

  // Explicit pressure zone thresholds (BAR)
  const LIMITS = {
    CRITICAL_LOW: 6,
    DANGER_LOW: 16,
    SAFE_LOW: 28,
    SAFE_HIGH: 72,
    DANGER_HIGH: 84,
    CRITICAL_HIGH: 95,
  };

  // Linked industrial molten-slag tanks with individual pressure values
  const tanks = [
    { id: "VAT-01", source: "left",  pressure: 54, vel: 0, bias:  4, lag: 2.2, x: 12,   y: 126, w: 92, h: 306 },
    { id: "SLAG-A", source: "left",  pressure: 44, vel: 0, bias: -6, lag: 3.8, x: 406,  y: 148, w: 84, h: 260 },
    { id: "HOLD-B", source: "right", pressure: 46, vel: 0, bias: -4, lag: 3.6, x: 800,  y: 154, w: 88, h: 254 },
    { id: "VAT-02", source: "right", pressure: 56, vel: 0, bias:  6, lag: 2.0, x: 1206, y: 134, w: 66, h: 294 },
  ];

  const MANO_RECT = { px: 964, py: 122, pw: 236, ph: 400, tubeTop: 174, tubeBot: 470, leftX: 1032, rightX: 1112, tubeW: 34 };
  const AUX_RECT = { px: 320, py: 158, pw: 76, ph: 216, cx: 358 };
  sim.nearbyManometer = null; // null | "aux" | "master"
  sim.auxCooldown = 0;
  sim.masterCooldown = 0;
  sim.activations = 0;
  sim.objTargetPours = 3;
  sim.objTargetActs = 2;
  sim.objTier = 1;
  const slagBubbles = [];
  for (let i = 0; i < 18; i++) {
    slagBubbles.push({
      side: i % 2 === 0 ? "left" : "right",
      t: Math.random(),          // 0 (bottom) .. 1 (top surface)
      xOff: (Math.random() - 0.5) * 14,
      r: 1.8 + Math.random() * 3.0,
      speed: 0.18 + Math.random() * 0.28,
      wobble: Math.random() * Math.PI * 2,
    });
  }

  // Initialize ambient rising embers
  for (let i = 0; i < 48; i++) {
    embers.push({
      x: Math.random() * W,
      y: Math.random() * H,
      r: 1 + Math.random() * 2.2,
      vy: 16 + Math.random() * 34,
      vx: (Math.random() - 0.5) * 14,
      alpha: 0.15 + Math.random() * 0.5,
      phase: Math.random() * Math.PI * 2,
    });
  }

  function resetGame() {
    sim.time = 0;
    sim.score = 0;
    sim.pours = 0;
    sim.heat = 1;
    sim.pressure = 50;
    sim.pressureVel = 0;
    sim.manometerLevel = 50;
    sim.manometerVel = 0;
    sim.targetCenter = 52;
    sim.targetGoal = 52;
    sim.targetVel = 0;
    sim.targetHalfWidth = 13;
    sim.nextTargetTimer = 4.2;
    sim.surgeTimer = 8.0;
    sim.surgeActive = 0;
    sim.surgeDir = 1;
    sim.integrity = 100;
    sim.batchCharge = 22;
    sim.lockStreak = 0;
    sim.combo = 1;
    sim.damperEnergy = 100;
    sim.damperCooldown = false;
    sim.pourAnim = 0;
    sim.shake = 0;
    sim.hitFlash = 0;
    sim.goodFlash = 0;
    sim.bannerText = "SHIFT 1 — HOLD EQUILIBRIUM";
    sim.bannerColor = "#e5be67";
    sim.bannerTimer = 2.4;
    sim.cracks = [];
    sim.activations = 0;
    sim.objTargetPours = 3;
    sim.objTargetActs = 2;
    sim.objTier = 1;
    sim.stage = 1;        // 1 = Guided Beginner Stage, 2 = Full Foundry
    sim.guideStep = 1;    // 1: walk to manometer, 2: activate, 3: pour batch
    sim.targetHalfWidth = 17; // generous beginner equilibrium band
    sim.batchCharge = 55;     // quick first pour in guided stage
    sim.bannerText = "GUIDED STAGE — FOLLOW STEPS BELOW";
    sparks.length = 0;
    steams.length = 0;
    popups.length = 0;
    input.left = false;
    input.right = false;
    input.intake = false;
    input.vent = false;
    input.damper = false;
    player.x = 638;
    player.vx = 0;
    player.facing = 1;
    player.walkPhase = 0;
    player.actionTimer = 0;
    player.actionType = "";
    player.squash = 1;
    player.invuln = 0;
    slagDrops.length = 0;
    slagSpawnTimer = 3.2;
    steamVents[0].timer = 2.4;
    steamVents[0].phase = "idle";
    steamVents[1].timer = 5.2;
    steamVents[1].phase = "idle";
  }

  function startGame() {
    audio.init();
    audio.playClank();
    resetGame();
    mode = "playing";
    titleOverlay.classList.remove("visible");
    gameOverOverlay.classList.remove("visible");
  }

  function endGame(reason) {
    mode = "gameover";
    sim.lastEndReason = reason;
    audio.playRupture();
    sim.shake = 22;
    sim.hitFlash = 0.85;

    const final = Math.floor(sim.score);
    if (final > bestScore) {
      bestScore = final;
      localStorage.setItem(STORAGE_KEY, String(bestScore));
    }

    titleBest.textContent = bestScore.toLocaleString();
    finalScore.textContent = final.toLocaleString();
    finalBest.textContent = bestScore.toLocaleString();
    finalPours.textContent = String(sim.pours);
    finalHeat.textContent = String(sim.heat);
    failReason.textContent = reason;
    endTitle.textContent = reason.includes("STALL") ? "MELT SOLIDIFIED" : "CRUCIBLE LOST";
    gameOverOverlay.classList.add("visible");
  }

  function showBanner(text, color = "#ffbf3f", duration = 2.0) {
    sim.bannerText = text;
    sim.bannerColor = color;
    sim.bannerTimer = duration;
  }

  function addPopup(x, y, text, color = "#ffe08a") {
    popups.push({ x, y, text, color, life: 1.15, maxLife: 1.15 });
  }

  function spawnSpark(x, y, count = 1, speed = 160, color = "#ffae38") {
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * 0.85 + Math.random() * Math.PI * 0.7;
      const spd = speed * (0.45 + Math.random() * 0.75);
      sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd + (Math.random() - 0.5) * 80,
        vy: Math.sin(ang) * spd,
        life: 0.35 + Math.random() * 0.5,
        maxLife: 0.85,
        size: 1.8 + Math.random() * 2.6,
        color,
      });
    }
  }

  function spawnSteam(x, y, dirX = 0, dirY = -1, count = 1, dark = false) {
    for (let i = 0; i < count; i++) {
      steams.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 8,
        vx: dirX * (70 + Math.random() * 110) + (Math.random() - 0.5) * 40,
        vy: dirY * (65 + Math.random() * 95) + (Math.random() - 0.5) * 28,
        r: 7 + Math.random() * 12,
        life: 0.45 + Math.random() * 0.45,
        maxLife: 0.9,
        dark,
      });
    }
  }

  function attemptPour() {
    if (mode !== "playing") return;
    if (sim.batchCharge < 45) {
      audio.playClank();
      addPopup(635, 360, "NOT READY", "#b9ad97");
      return;
    }

    if (sim.inBand) {
      // Successful molten pour!
      const isPerfect = sim.batchCharge >= 92;
      const bonus = Math.round((isPerfect ? 420 : 220) * sim.combo * (1 + (sim.heat - 1) * 0.25));
      sim.score += bonus;
      sim.pours += 1;
      sim.pourAnim = 1.0;
      sim.goodFlash = isPerfect ? 0.5 : 0.28;
      sim.shake = Math.max(sim.shake, isPerfect ? 9 : 5);
      sim.integrity = Math.min(100, sim.integrity + (isPerfect ? 14 : 7));
      sim.batchCharge = 0;
      // Pouring vents a small amount of pressure naturally
      sim.pressureVel -= 8;
      audio.playPour();

      spawnSpark(638, 435, isPerfect ? 26 : 14, 240, "#ffd15c");
      spawnSteam(638, 470, 0, -1, 10, false);
      addPopup(638, 250, isPerfect ? `PERFECT POUR +${bonus}` : `POUR +${bonus}`, isPerfect ? "#ffe066" : "#ffba3b");

      // Drop a fresh glowing ingot onto the right cooling conveyor
      ingotItems.unshift({ x: 780, w: isPerfect ? 46 : 38, h: 16, heat: 1.0 });
      if (ingotItems.length > 9) ingotItems.pop();

      // Trigger player heave/pour animation
      player.actionType = "pour";
      player.actionTimer = 0.48;
      player.squash = 0.88;

      // Advance Heat level every 3 pours
      const newHeat = 1 + Math.floor(sim.pours / 3);
      if (newHeat > sim.heat) {
        sim.heat = newHeat;
        sim.targetHalfWidth = Math.max(6.8, 13 - (sim.heat - 1) * 0.9);
        showBanner(`HEAT ${sim.heat} — BAND NARROWED`, "#ff8c3a", 2.4);
      }
    } else {
      // Premature/sloppy pour wastes charge and shakes seams
      sim.batchCharge = Math.max(0, sim.batchCharge - 30);
      sim.integrity = Math.max(0, sim.integrity - 8);
      sim.shake = Math.max(sim.shake, 11);
      sim.hitFlash = 0.28;
      sim.lockStreak = 0;
      sim.combo = 1;
      audio.playClank();
      spawnSpark(638, 430, 12, 190, "#ff5e3a");
      addPopup(638, 290, "OFF-BAND TAP! -8% HULL", "#ff684d");
      if (sim.integrity <= 0) {
        endGame("SEAM FRACTURE");
      }
    }
  }

  // Build procedural industrial brick/plate background pattern once
  function buildPatterns() {
    const pCanvas = document.createElement("canvas");
    pCanvas.width = 96;
    pCanvas.height = 48;
    const pCtx = pCanvas.getContext("2d");

    pCtx.fillStyle = "#111317";
    pCtx.fillRect(0, 0, 96, 48);

    // Subtle dark refractory bricks
    const bricks = [
      [0, 0, 46, 22],
      [48, 0, 46, 22],
      [-22, 24, 46, 22],
      [26, 24, 46, 22],
      [74, 24, 46, 22],
    ];
    for (const [bx, by, bw, bh] of bricks) {
      const shade = 20 + Math.floor(Math.random() * 10);
      pCtx.fillStyle = `rgb(${shade}, ${shade - 1}, ${shade - 3})`;
      pCtx.fillRect(bx, by, bw, bh);
      pCtx.strokeStyle = "rgba(0,0,0,0.45)";
      pCtx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
      pCtx.fillStyle = "rgba(255,210,160,0.025)";
      pCtx.fillRect(bx + 1, by + 1, bw - 2, 2);
    }
    brickPattern = ctx.createPattern(pCanvas, "repeat");

    // Subtle grain overlay
    noiseCanvas = document.createElement("canvas");
    noiseCanvas.width = 160;
    noiseCanvas.height = 160;
    const nCtx = noiseCanvas.getContext("2d");
    const img = nCtx.createImageData(160, 160);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 10;
    }
    nCtx.putImageData(img, 0, 0);
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    canvas.width = Math.floor(vw * dpr);
    canvas.height = Math.floor(vh * dpr);
    canvas.style.width = `${vw}px`;
    canvas.style.height = `${vh}px`;

    // Fit 1280x720 cleanly inside viewport
    const scaleX = vw / W;
    const scaleY = vh / H;
    viewScale = Math.min(scaleX, scaleY);
    viewOffsetX = (vw - W * viewScale) * 0.5;
    viewOffsetY = (vh - H * viewScale) * 0.5;
  }

  function screenToLogical(clientX, clientY) {
    return {
      x: (clientX - viewOffsetX) / viewScale,
      y: (clientY - viewOffsetY) / viewScale,
    };
  }

  function hitTestControl(lx, ly) {
    for (const [key, r] of Object.entries(CONTROLS)) {
      if (lx >= r.x && lx <= r.x + r.w && ly >= r.y && ly <= r.y + r.h) {
        return key;
      }
    }
    return null;
  }

  // Event listeners
  window.addEventListener("resize", resize);

  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === "KeyM") {
      toggleMute();
      return;
    }
    if (e.code === "KeyR") {
      if (mode !== "title") startGame();
      return;
    }
    if (mode === "title" && (e.code === "Space" || e.code === "Enter")) {
      startGame();
      return;
    }
    if (mode === "gameover" && (e.code === "Space" || e.code === "Enter")) {
      startGame();
      return;
    }
    if (mode !== "playing") return;

    audio.init();
    if (e.code === "KeyA" || e.code === "ArrowLeft") input.left = true;
    if (e.code === "KeyD" || e.code === "ArrowRight") input.right = true;
    if (e.code === "KeyW" || e.code === "ArrowUp") input.intake = true;
    if (e.code === "KeyS" || e.code === "ArrowDown") input.vent = true;
    if (e.code === "ShiftLeft" || e.code === "ShiftRight") input.damper = true;
    if (e.code === "Space" && !e.repeat) {
      attemptPour();
    }
    if ((e.code === "KeyE" || e.code === "Enter") && !e.repeat) {
      if (sim.nearbyManometer) {
        activateManometer(sim.nearbyManometer);
      } else {
        addPopup(player.x, player.y - 102, "MOVE NEAR A MANOMETER", "#c9bfa9");
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "KeyA" || e.code === "ArrowLeft") input.left = false;
    if (e.code === "KeyD" || e.code === "ArrowRight") input.right = false;
    if (e.code === "KeyW" || e.code === "ArrowUp") input.intake = false;
    if (e.code === "KeyS" || e.code === "ArrowDown") input.vent = false;
    if (e.code === "ShiftLeft" || e.code === "ShiftRight") input.damper = false;
  });

  function hitTestManometerColumn(lx, ly) {
    if (ly < MANO_RECT.tubeTop - 16 || ly > MANO_RECT.tubeBot + 6) return null;
    if (Math.abs(lx - MANO_RECT.leftX) <= 34) return "left";
    if (Math.abs(lx - MANO_RECT.rightX) <= 34) return "right";
    return null;
  }

  function applyManometerDrag(ly) {
    const frac = Math.max(0, Math.min(1, (MANO_RECT.tubeBot - ly) / (MANO_RECT.tubeBot - MANO_RECT.tubeTop)));
    const val = frac * 100;
    const targetPressure = sim.dragColumn === "left" ? 100 - val : val;
    const delta = targetPressure - sim.pressure;
    sim.pressure = Math.max(0, Math.min(100, targetPressure));
    sim.pressureVel = Math.max(-95, Math.min(95, delta * 9.5));
    sim.sloshVel += delta * 0.14;
  }

  function activateManometer(which) {
    if (mode !== "playing") return;
    if (which === "aux") {
      if (sim.auxCooldown > 0) {
        addPopup(AUX_RECT.cx, AUX_RECT.py - 10, `COOLING ${sim.auxCooldown.toFixed(1)}s`, "#b9ad97");
        return;
      }
      sim.auxCooldown = 3.5;
      sim.activations += 1;
      sim.pressure += (sim.targetCenter - sim.pressure) * 0.45;
      sim.pressureVel *= 0.25;
      sim.score += 85;
      player.actionType = "pour";
      player.actionTimer = 0.36;
      spawnSteam(AUX_RECT.cx, AUX_RECT.py + 12, 0, -1, 8, false);
      spawnSpark(AUX_RECT.cx, AUX_RECT.py + 90, 10, 150, "#ffcf54");
      audio.tone(420, 0.16, "triangle", 0.08, 660);
      addPopup(AUX_RECT.cx, AUX_RECT.py - 14, "EQUALIZED! +85", "#ffe066");
    } else if (which === "master") {
      if (sim.masterCooldown > 0) {
        addPopup(MANO_RECT.px + MANO_RECT.pw / 2, MANO_RECT.py - 10, `COOLING ${sim.masterCooldown.toFixed(1)}s`, "#b9ad97");
        return;
      }
      sim.masterCooldown = 4.0;
      sim.activations += 1;
      sim.pressure += (sim.targetCenter - sim.pressure) * 0.65;
      sim.pressureVel *= 0.15;
      sim.sloshVel *= 0.2;
      sim.integrity = Math.min(100, sim.integrity + 6);
      sim.score += 120;
      sim.goodFlash = 0.25;
      player.actionType = "pour";
      player.actionTimer = 0.4;
      spawnSpark(MANO_RECT.px + MANO_RECT.pw / 2, MANO_RECT.py + 140, 14, 170, "#ffe066");
      audio.tone(520, 0.18, "sine", 0.09, 780);
      addPopup(MANO_RECT.px + MANO_RECT.pw / 2, MANO_RECT.py - 14, "CALIBRATED! +120", "#ffe066");
    }
  }

  function hitTestAuxManometer(lx, ly) {
    return lx >= AUX_RECT.px && lx <= AUX_RECT.px + AUX_RECT.pw && ly >= AUX_RECT.py && ly <= AUX_RECT.py + AUX_RECT.ph;
  }

  function hitTestMasterFrame(lx, ly) {
    return lx >= MANO_RECT.px && lx <= MANO_RECT.px + MANO_RECT.pw && ly >= MANO_RECT.py && ly <= MANO_RECT.py + MANO_RECT.ph;
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (mode !== "playing") return;
    audio.init();
    const { x, y } = screenToLogical(e.clientX, e.clientY);

    // Click AUX ΔP manometer to equalize (only active in Stage 2: Full Foundry)
    if (sim.stage >= 2 && hitTestAuxManometer(x, y)) {
      activateManometer("aux");
      return;
    }

    // Check direct drag on either U-tube liquid column first
    const colHit = hitTestManometerColumn(x, y);
    if (colHit) {
      canvas.setPointerCapture(e.pointerId);
      input.pointerId = e.pointerId;
      input.pointerAction = "manometer";
      sim.dragColumn = colHit;
      applyManometerDrag(y);
      audio.playClank();
      return;
    }

    // Click master manometer housing to calibrate
    if (hitTestMasterFrame(x, y)) {
      activateManometer("master");
      return;
    }

    const hit = hitTestControl(x, y);
    if (!hit) return;
    canvas.setPointerCapture(e.pointerId);
    input.pointerId = e.pointerId;
    input.pointerAction = hit;

    if (hit === "intake") {
      input.intake = true;
      audio.playClank();
    } else if (hit === "vent") {
      input.vent = true;
      audio.playClank();
    } else if (hit === "damper") {
      input.damper = true;
      audio.playClank();
    } else if (hit === "pour") {
      attemptPour();
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    const { x, y } = screenToLogical(e.clientX, e.clientY);
    sim.hoverColumn = mode === "playing" ? hitTestManometerColumn(x, y) : null;
    if (sim.dragColumn && input.pointerId === e.pointerId && mode === "playing") {
      applyManometerDrag(y);
    }
  });

  function clearPointer() {
    if (input.pointerAction === "intake") input.intake = false;
    if (input.pointerAction === "vent") input.vent = false;
    if (input.pointerAction === "damper") input.damper = false;
    if (input.pointerAction === "manometer") sim.dragColumn = null;
    input.pointerId = null;
    input.pointerAction = null;
  }

  canvas.addEventListener("pointerup", clearPointer);
  canvas.addEventListener("pointercancel", clearPointer);

  startBtn.addEventListener("click", startGame);
  retryBtn.addEventListener("click", startGame);
  restartBtn.addEventListener("click", () => {
    startGame();
  });

  function toggleMute() {
    audio.muted = !audio.muted;
    muteBtn.textContent = audio.muted ? "SFX: OFF" : "SFX: ON";
  }
  muteBtn.addEventListener("click", toggleMute);

  // Simulation update
  function update(dt) {
    sim.time += dt;
    sim.bubbleSeed += dt;

    // Move conveyor belts & items continuously
    const beltSpeed = mode === "playing" ? 44 + (input.intake ? 28 : 0) + (sim.heat - 1) * 6 : 28;
    sim.beltOffset = (sim.beltOffset + beltSpeed * dt) % 36;
    for (const ore of oreItems) {
      ore.x += beltSpeed * dt;
      if (ore.x > 498) {
        ore.x = -36;
        ore.hot = Math.random() < 0.55;
      }
    }
    for (let i = ingotItems.length - 1; i >= 0; i--) {
      const ing = ingotItems[i];
      ing.x += (beltSpeed * 0.85) * dt;
      ing.heat = Math.max(0.08, ing.heat - dt * 0.085);
      if (ing.x > W + 60) {
        ingotItems.splice(i, 1);
      }
    }
    if (ingotItems.length < 4 && (ingotItems.length === 0 || ingotItems[0].x > 890)) {
      ingotItems.unshift({ x: 782, w: 38, h: 14, heat: 0.72 });
    }

    // Auxiliary intake differential U-tube level
    const auxTarget = Math.max(
      8,
      Math.min(92, sim.pressure * 0.78 + (input.intake ? 16 : 0) - (input.vent ? 14 : 0) + Math.sin(sim.time * 3.1) * 5)
    );
    sim.auxManoVel += (auxTarget - sim.auxManoLevel) * 52 * dt;
    sim.auxManoVel *= Math.pow(0.06, dt);
    sim.auxManoLevel += sim.auxManoVel * dt;

    // Update foundry operator character movement, animations, and boundaries
    updatePlayer(dt);

    // Update nearby manometer detection & activation cooldowns
    sim.auxCooldown = Math.max(0, sim.auxCooldown - dt);
    sim.masterCooldown = Math.max(0, sim.masterCooldown - dt);
    if (sim.stage >= 2 && Math.abs(player.x - AUX_RECT.cx) <= 95) {
      sim.nearbyManometer = "aux";
    } else if (Math.abs(player.x - (MANO_RECT.px + MANO_RECT.pw / 2)) <= 145) {
      sim.nearbyManometer = "master";
    } else {
      sim.nearbyManometer = null;
    }

    // Advance guided beginner stage steps smoothly
    if (sim.stage === 1) {
      if (sim.guideStep === 1 && sim.nearbyManometer === "master") {
        sim.guideStep = 2;
        audio.tone(520, 0.12, "triangle", 0.07, 680);
      } else if (sim.guideStep === 2 && sim.activations >= 1) {
        sim.guideStep = 3;
        audio.tone(600, 0.14, "triangle", 0.08, 760);
      } else if (sim.guideStep === 3 && sim.pours >= 1) {
        sim.stage = 2;
        sim.guideStep = 4;
        sim.targetHalfWidth = 13;
        sim.score += 250;
        sim.goodFlash = 0.45;
        audio.tone(587, 0.16, "triangle", 0.1, 880);
        showBanner("GUIDED STAGE COMPLETE! +250 — FULL FOUNDRY", "#ffe066", 3.0);
      }
    }

    // Ambient embers always drift
    for (const em of embers) {
      em.y -= em.vy * dt;
      em.x += (em.vx + Math.sin(sim.time * 1.3 + em.phase) * 14) * dt;
      if (em.y < -10) {
        em.y = H + 10;
        em.x = Math.random() * W;
      }
      if (em.x < -10) em.x = W + 10;
      if (em.x > W + 10) em.x = -10;
    }

    // Update particles
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 380 * dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }

    for (let i = steams.length - 1; i >= 0; i--) {
      const st = steams[i];
      st.life -= dt;
      st.x += st.vx * dt;
      st.y += st.vy * dt;
      st.r += 24 * dt;
      st.vx *= 0.96;
      if (st.life <= 0) steams.splice(i, 1);
    }

    for (let i = popups.length - 1; i >= 0; i--) {
      const p = popups[i];
      p.life -= dt;
      p.y -= 36 * dt;
      if (p.life <= 0) popups.splice(i, 1);
    }

    // Decay visual effects
    sim.shake = Math.max(0, sim.shake - dt * 28);
    sim.hitFlash = Math.max(0, sim.hitFlash - dt * 1.8);
    sim.goodFlash = Math.max(0, sim.goodFlash - dt * 1.6);
    sim.pourAnim = Math.max(0, sim.pourAnim - dt * 1.15);
    if (sim.bannerTimer > 0) sim.bannerTimer -= dt;

    if (mode === "title") {
      // Gentle living furnace idle animation on title screen
      sim.pressure = 50 + Math.sin(sim.time * 0.9) * 14 + Math.sin(sim.time * 2.1) * 3;
      const diff = sim.pressure - sim.manometerLevel;
      sim.manometerVel += diff * 36 * dt;
      sim.manometerVel *= 0.88;
      sim.manometerLevel += sim.manometerVel * dt;
      sim.leftCol = 100 - sim.manometerLevel;
      sim.rightCol = sim.manometerLevel;
      for (let i = 0; i < tanks.length; i++) {
        const tk = tanks[i];
        const target = (tk.source === "left" ? sim.leftCol : sim.rightCol) + tk.bias;
        tk.pressure += (Math.max(5, Math.min(95, target)) - tk.pressure) * Math.min(1, dt * tk.lag);
      }
      audio.updateAmbient(dt, sim.pressure, false, false, false);
      return;
    }

    if (mode === "gameover") {
      audio.updateAmbient(dt, 0, false, false, false);
      return;
    }

    // --- Playing simulation ---
    // Damper energy management
    let damperActive = false;
    if (input.damper && !sim.damperCooldown && sim.damperEnergy > 0) {
      damperActive = true;
      sim.damperEnergy = Math.max(0, sim.damperEnergy - 36 * dt);
      if (sim.damperEnergy <= 0) sim.damperCooldown = true;
    } else {
      sim.damperEnergy = Math.min(100, sim.damperEnergy + 20 * dt);
      if (sim.damperCooldown && sim.damperEnergy >= 30) sim.damperCooldown = false;
    }

    const volMult = damperActive ? 0.32 : 1.0;
    const heatFactor = 1 + (sim.heat - 1) * 0.16;

    // Target band drifting
    sim.nextTargetTimer -= dt;
    if (sim.nextTargetTimer <= 0) {
      sim.nextTargetTimer = Math.max(2.6, 5.2 - (sim.heat - 1) * 0.35);
      sim.targetGoal = 24 + Math.random() * 54;
    }
    const targetDiff = sim.targetGoal - sim.targetCenter;
    sim.targetCenter += targetDiff * Math.min(1, dt * (0.75 + sim.heat * 0.12));

    // Surge events (only in Stage 2: Full Foundry — calm during guided beginner stage)
    if (sim.stage >= 2) {
      sim.surgeTimer -= dt;
      if (sim.surgeTimer <= 0 && sim.surgeActive <= 0) {
        sim.surgeActive = 2.6 + Math.min(2.0, sim.heat * 0.25);
        sim.surgeDir = Math.random() < 0.62 ? 1 : -1;
        sim.surgeTimer = Math.max(5.0, 9.5 - sim.heat * 0.5);
        showBanner(
          sim.surgeDir > 0 ? "COAL SURGE — VENT EXCESS!" : "COLD DRAFT — STOKE HARD!",
          sim.surgeDir > 0 ? "#ff6835" : "#59b8ff",
          2.1
        );
        audio.tone(sim.surgeDir > 0 ? 440 : 185, 0.22, "sawtooth", 0.06);
      }
    } else {
      sim.surgeActive = 0;
    }
    if (sim.surgeActive > 0) {
      sim.surgeActive = Math.max(0, sim.surgeActive - dt);
    }

    // Natural furnace pressure acceleration (gentler in Stage 1 beginner mode)
    const stageCalm = sim.stage === 1 ? 0.45 : 1.0;
    let accel = 0;
    const driftWave =
      Math.sin(sim.time * (0.95 + sim.heat * 0.14)) * 12 * heatFactor * stageCalm +
      Math.sin(sim.time * 2.45 + 1.3) * 6.5 * heatFactor * stageCalm;
    accel += driftWave * volMult;

    // Slight thermal bias upward as furnace warms
    accel += 2.8 * volMult * stageCalm;

    // Surge push
    if (sim.surgeActive > 0) {
      accel += sim.surgeDir * (22 + sim.heat * 2.6) * volMult;
    }

    // Player controls (crisp, responsive)
    if (input.intake) {
      accel += 54;
      if (Math.random() < 0.45) spawnSpark(260, 415, 1, 130, "#ff9d2e");
    }
    if (input.vent) {
      accel -= 58;
      if (Math.random() < 0.6) spawnSteam(915, 148, 0.4, -1, 1, false);
    }

    // Integrate pressure velocity with tactile damping
    sim.pressureVel += accel * dt;
    sim.pressureVel *= Math.pow(damperActive ? 0.14 : 0.28, dt);
    sim.pressure += sim.pressureVel * dt;

    // Hard walls with minor bounce
    if (sim.pressure > 100) {
      sim.pressure = 100;
      sim.pressureVel = -Math.abs(sim.pressureVel) * 0.25;
      sim.shake = Math.max(sim.shake, 4);
    } else if (sim.pressure < 0) {
      sim.pressure = 0;
      sim.pressureVel = Math.abs(sim.pressureVel) * 0.25;
      sim.shake = Math.max(sim.shake, 3);
    }

    // Spring-damped glass manometer dual molten-slag columns + slosh physics
    const mDiff = sim.pressure - sim.manometerLevel;
    sim.manometerVel += mDiff * 68 * dt;
    sim.manometerVel *= Math.pow(0.035, dt);
    sim.manometerLevel += sim.manometerVel * dt;

    // Right (crucible) column responds quickly; left (reference) column lags slightly across the U-bend
    const rTarget = sim.manometerLevel;
    const lTarget = 100 - sim.manometerLevel;
    sim.rightColVel += (rTarget - sim.rightCol) * 82 * dt;
    sim.rightColVel *= Math.pow(0.04, dt);
    sim.rightCol = Math.max(2, Math.min(98, sim.rightCol + sim.rightColVel * dt));

    sim.leftColVel += (lTarget - sim.leftCol) * 58 * dt;
    sim.leftColVel *= Math.pow(0.048, dt);
    sim.leftCol = Math.max(2, Math.min(98, sim.leftCol + sim.leftColVel * dt));

    // Surface slosh tilt & ripple wave driven by fluid acceleration
    const fluidAccel = (sim.manometerVel - sim.prevManoVel) / Math.max(0.001, dt);
    sim.prevManoVel = sim.manometerVel;
    sim.sloshVel += Math.max(-28, Math.min(28, fluidAccel * 0.045)) * dt;
    sim.sloshVel += -sim.sloshAngle * 46 * dt;
    sim.sloshVel *= Math.pow(0.08, dt);
    sim.sloshAngle = Math.max(-0.42, Math.min(0.42, sim.sloshAngle + sim.sloshVel * dt));
    sim.ripplePhase += dt * (4.2 + Math.min(9, Math.abs(sim.manometerVel) * 0.14));

    // Update rising slag bubbles inside both columns
    const heatBoost = 1 + (sim.pressure / 100) * 0.9;
    for (const b of slagBubbles) {
      b.t += b.speed * heatBoost * dt;
      if (b.t >= 0.98) {
        b.t = 0.02 + Math.random() * 0.08;
        b.side = Math.random() < 0.5 ? "left" : "right";
        b.xOff = (Math.random() - 0.5) * 14;
      }
    }

    // Update linked tank individual pressures driven by left/right manometer columns
    for (let i = 0; i < tanks.length; i++) {
      const tk = tanks[i];
      const base = tk.source === "left" ? sim.leftCol : sim.rightCol;
      const harmonic = Math.sin(sim.time * (1.2 + i * 0.35) + i * 1.4) * 2.2;
      const goal = Math.max(0, Math.min(100, base + tk.bias + harmonic));
      tk.vel += (goal - tk.pressure) * (14 * tk.lag) * dt;
      tk.vel *= Math.pow(0.055, dt);
      tk.pressure = Math.max(0, Math.min(100, tk.pressure + tk.vel * dt));
    }

    // Evaluate explicit Safe / Unstable / Danger / Critical pressure limits
    const dist = Math.abs(sim.pressure - sim.targetCenter);
    sim.inBand = dist <= sim.targetHalfWidth;
    if (sim.pressure >= LIMITS.CRITICAL_HIGH) {
      sim.pressureState = "CRITICAL";
      endGame("CRITICAL OVERPRESSURE");
      return;
    }
    if (sim.pressure <= LIMITS.CRITICAL_LOW) {
      sim.pressureState = "CRITICAL";
      endGame("CRITICAL LOW STALL");
      return;
    }

    const inWarn = sim.pressure < LIMITS.SAFE_LOW || sim.pressure > LIMITS.SAFE_HIGH;
    sim.inDanger = sim.pressure >= LIMITS.DANGER_HIGH || sim.pressure <= LIMITS.DANGER_LOW;
    sim.pressureState = sim.inDanger ? "DANGER" : inWarn ? "UNSTABLE" : "SAFE";

    if (sim.inBand) {
      sim.lockStreak += dt;
      sim.combo = Math.min(5, 1 + Math.floor(sim.lockStreak / 2.2));
      sim.score += (26 + sim.heat * 8) * sim.combo * dt;
      sim.batchCharge = Math.min(100, sim.batchCharge + (20 + sim.heat * 1.4) * dt);
      if (Math.random() < 0.14) spawnSpark(638 + (Math.random() - 0.5) * 90, 310, 1, 80, "#ffcf54");
    } else {
      sim.lockStreak = Math.max(0, sim.lockStreak - dt * 1.8);
      if (sim.lockStreak <= 0.1) sim.combo = 1;
      sim.batchCharge = Math.min(100, sim.batchCharge + 3.2 * dt);
    }

    // Structural damage in dangerous zones (plus faster drain closer to critical)
    if (sim.inDanger) {
      const nearCrit = sim.pressure >= 90 || sim.pressure <= 11;
      const severity = nearCrit ? 22 : 11;
      sim.integrity = Math.max(0, sim.integrity - severity * dt);
      sim.shake = Math.max(sim.shake, sim.pressure >= LIMITS.DANGER_HIGH ? 5.2 : 3.2);
      if (Math.random() < 0.38) {
        spawnSpark(638 + (Math.random() - 0.5) * 140, 340 + (Math.random() - 0.5) * 90, 1, 180, "#ff5c33");
      }
      if (sim.pressure >= LIMITS.DANGER_HIGH && Math.random() < 0.55) {
        spawnSteam(1062, 118, 0.2, -1, 1, true);
      }
      if (sim.integrity < 65 && sim.cracks.length < 4 && Math.random() < 0.04) {
        sim.cracks.push({
          x: 540 + Math.random() * 190,
          y: 265 + Math.random() * 150,
          ang: Math.random() * Math.PI * 2,
          len: 18 + Math.random() * 28,
        });
      }
      if (sim.integrity <= 0) {
        endGame(sim.pressure >= LIMITS.DANGER_HIGH ? "OVERPRESSURE RUPTURE" : "THERMAL STALL");
      }
    } else if (sim.inBand) {
      // Tiny stabilization regen while locked
      sim.integrity = Math.min(100, sim.integrity + 1.8 * dt);
    }

    // Check shift objective completion (pours + manometer activations)
    if (sim.pours >= sim.objTargetPours && sim.activations >= sim.objTargetActs) {
      const objBonus = 300 * sim.objTier;
      sim.score += objBonus;
      sim.objTier += 1;
      sim.objTargetPours += 3;
      sim.objTargetActs += 2;
      sim.goodFlash = 0.4;
      audio.tone(587, 0.14, "triangle", 0.09, 880);
      showBanner(`OBJECTIVE COMPLETE! +${objBonus} — TIER ${sim.objTier}`, "#ffe066", 2.4);
    }

    // Continuous molten sparks from hearth
    if (Math.random() < 0.18 + (sim.pressure / 100) * 0.25) {
      spawnSpark(638 + (Math.random() - 0.5) * 130, 488, 1, 120, "#ff8b26");
    }

    audio.updateAmbient(dt, sim.pressure, input.intake, input.vent, sim.inDanger);
  }

  // --- Rendering ---
  function render() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vw = canvas.width / dpr;
    const vh = canvas.height / dpr;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Outer soot backdrop
    ctx.fillStyle = "#060709";
    ctx.fillRect(0, 0, vw, vh);

    // Transform into logical 1280x720 space
    const shakeX = sim.shake > 0 ? (Math.random() - 0.5) * sim.shake * 1.4 : 0;
    const shakeY = sim.shake > 0 ? (Math.random() - 0.5) * sim.shake * 1.4 : 0;
    ctx.translate(viewOffsetX + shakeX * viewScale, viewOffsetY + shakeY * viewScale);
    ctx.scale(viewScale, viewScale);

    // Clip to stage
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();

    drawFoundryBackground();
    drawMoltenTanks();
    drawPipesAndManifold();
    drawConveyorBelts();
    drawLeftGaugePanel();
    if (sim.stage >= 2) drawAuxManometer();
    drawCrucibleFurnace();
    drawManometerUTube();
    drawObstaclesAndHazards();
    drawPlayerCharacter();
    drawDiegeticControls();
    drawParticles();
    drawTopHUD();
    drawInteractionPrompts();
    drawBannerAndPopups();
    drawVignetteAndFlashes();

    ctx.restore();
  }

  function updatePlayer(dt) {
    player.idlePhase += dt * 3.2;
    player.squash += (1 - player.squash) * Math.min(1, dt * 12);
    if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);
    if (player.actionTimer > 0) {
      player.actionTimer = Math.max(0, player.actionTimer - dt);
      if (player.actionTimer === 0) player.actionType = "";
    }

    if (mode !== "playing") {
      // Gentle idle settle on title/gameover screens
      player.vx *= Math.exp(-8 * dt);
      return;
    }

    // Update foundry hazards (paused during calm Stage 1 guided mode)
    if (sim.stage >= 2) {
      updateHazards(dt);
    }

    const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (moveDir !== 0) {
      player.vx += moveDir * player.accel * dt;
      player.facing = moveDir;
    } else {
      // Smooth exponential friction stop
      player.vx *= Math.exp(-player.friction * dt);
      if (Math.abs(player.vx) < 2) player.vx = 0;
    }

    // Clamp max horizontal speed
    if (player.vx > player.maxSpeed) player.vx = player.maxSpeed;
    if (player.vx < -player.maxSpeed) player.vx = -player.maxSpeed;

    player.x += player.vx * dt;

    // Solid AABB obstacle collision resolution (prevents player passing through!)
    const pTop = player.y - player.height;
    const pBot = player.y;
    for (const ob of SOLID_OBSTACLES) {
      const overlapY = pBot > ob.y && pTop < ob.y + ob.h;
      if (!overlapY) continue;
      const pLeft = player.x - player.halfW;
      const pRight = player.x + player.halfW;
      if (pRight > ob.x && pLeft < ob.x + ob.w) {
        const pushLeft = pRight - ob.x;
        const pushRight = (ob.x + ob.w) - pLeft;
        if (pushLeft < pushRight) {
          player.x = ob.x - player.halfW;
          if (player.vx > 65) {
            spawnSpark(ob.x, player.y - 26, 4, 100, "#ffbe55");
            player.squash = 0.92;
            audio.playClank();
          }
        } else {
          player.x = ob.x + ob.w + player.halfW;
          if (player.vx < -65) {
            spawnSpark(ob.x + ob.w, player.y - 26, 4, 100, "#ffbe55");
            player.squash = 0.92;
            audio.playClank();
          }
        }
        player.vx = 0;
      }
    }

    // Movement boundaries with soft steel bumper feedback
    if (player.x < player.minX) {
      if (player.vx < -60) {
        spawnSpark(player.minX - 18, player.y - 26, 4, 110, "#ffbe55");
        player.squash = 0.92;
      }
      player.x = player.minX;
      player.vx = 0;
    } else if (player.x > player.maxX) {
      if (player.vx > 60) {
        spawnSpark(player.maxX + 18, player.y - 26, 4, 110, "#ffbe55");
        player.squash = 0.92;
      }
      player.x = player.maxX;
      player.vx = 0;
    }

    // Walk cycle animation & subtle footstep dust/ember puffs
    const speedRatio = Math.abs(player.vx) / player.maxSpeed;
    if (speedRatio > 0.08) {
      player.walkPhase += dt * (8.5 + speedRatio * 7.5);
      player.stepTimer -= dt;
      if (player.stepTimer <= 0) {
        player.stepTimer = 0.24 - speedRatio * 0.08;
        spawnSteam(player.x - player.facing * 8, player.y - 2, -player.facing * 0.35, -0.22, 1, true);
      }
    } else {
      player.stepTimer = 0.08;
    }
  }

    // Check hazard hit damage while standing in front of vents/slag
    function hurtPlayer(damage, label, sourceX) {
      if (player.invuln > 0 || mode !== "playing") return;
      player.invuln = 1.05;
      sim.integrity = Math.max(0, sim.integrity - damage);
      sim.hitFlash = 0.42;
      sim.shake = Math.max(sim.shake, 10);
      const pushDir = player.x >= sourceX ? 1 : -1;
      player.vx = pushDir * 240;
      player.squash = 0.82;
      spawnSpark(player.x, player.y - 42, 12, 190, "#ff5c38");
      audio.tone(160, 0.22, "sawtooth", 0.09, 70);
      addPopup(player.x, player.y - 98, `${label} -${damage}%`, "#ff684d");
      if (sim.integrity <= 0) {
        endGame(label.includes("STEAM") ? "STEAM HAZARD RUPTURE" : "SLAG BURN FAILURE");
      }
    }

    function updateHazards(dt) {
      // Cyclic floor steam grates
      for (const v of steamVents) {
        v.timer -= dt;
        if (v.phase === "idle" && v.timer <= 0) {
          v.phase = "warn";
          v.timer = 1.25;
        } else if (v.phase === "warn") {
          if (Math.random() < 0.35) spawnSteam(v.x, 524, 0, -0.6, 1, false);
          if (v.timer <= 0) {
            v.phase = "erupt";
            v.timer = 1.45;
            audio.tone(240, 0.24, "sawtooth", 0.05, 130);
          }
        } else if (v.phase === "erupt") {
          if (Math.random() < 0.85) spawnSteam(v.x + (Math.random() - 0.5) * 20, 522, 0, -2.1, 1, false);
          // AABB check against player inside steam column
          const overlapX = Math.abs(player.x - v.x) < player.halfW + v.w * 0.42;
          if (overlapX && player.y > 410) {
            hurtPlayer(10, "STEAM BURN!", v.x);
          }
          if (v.timer <= 0) {
            v.phase = "idle";
            v.timer = Math.max(3.2, 6.2 - sim.heat * 0.35) + Math.random() * 1.8;
          }
        }
      }

      // Falling molten slag drops from overhead header
      slagSpawnTimer -= dt;
      if (slagSpawnTimer <= 0) {
        slagSpawnTimer = Math.max(1.8, 3.8 - sim.heat * 0.25) + Math.random() * 1.5;
        const dropX = 240 + Math.random() * 780;
        slagDrops.push({ x: dropX, y: 102, vy: 210 + sim.heat * 22, r: 9 });
      }
      for (let i = slagDrops.length - 1; i >= 0; i--) {
        const d = slagDrops[i];
        d.vy += 260 * dt;
        d.y += d.vy * dt;

        // Player AABB collision against falling molten drop
        const hitX = Math.abs(player.x - d.x) < player.halfW + d.r;
        const hitY = d.y + d.r > player.y - player.height && d.y - d.r < player.y;
        if (hitX && hitY) {
          hurtPlayer(8, "SLAG HIT!", d.x);
          slagDrops.splice(i, 1);
          continue;
        }
        if (d.y >= 530) {
          spawnSpark(d.x, 528, 7, 130, "#ff9d2e");
          slagDrops.splice(i, 1);
        }
      }
    }

    function drawObstaclesAndHazards() {
      // Draw floor steam-grate hazard vents
      for (const v of steamVents) {
        const gx = v.x - v.w / 2;
        const gy = 524;
        ctx.fillStyle = v.phase === "erupt" ? "#ff6835" : v.phase === "warn" ? "#b87922" : "#222730";
        ctx.fillRect(gx, gy, v.w, 10);
        ctx.strokeStyle = v.phase === "idle" ? "#4b515c" : "#ffe066";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(gx, gy, v.w, 10);
        for (let sx = gx + 6; sx < gx + v.w - 4; sx += 8) {
          ctx.fillStyle = "#0e1014";
          ctx.fillRect(sx, gy + 2, 4, 6);
        }
        if (v.phase === "warn") {
          ctx.fillStyle = `rgba(255, 190, 74, ${0.4 + 0.4 * Math.sin(sim.time * 18)})`;
          ctx.font = "800 9px ui-monospace, Consolas, monospace";
          ctx.textAlign = "center";
          ctx.fillText("▲ STEAM", v.x, gy - 6);
        } else if (v.phase === "erupt") {
          const jetGrad = ctx.createLinearGradient(0, 410, 0, gy);
          jetGrad.addColorStop(0, "rgba(255, 255, 255, 0)");
          jetGrad.addColorStop(0.5, "rgba(235, 238, 242, 0.45)");
          jetGrad.addColorStop(1, "rgba(255, 168, 92, 0.72)");
          ctx.fillStyle = jetGrad;
          ctx.fillRect(v.x - v.w * 0.4, 410, v.w * 0.8, gy - 410);
        }
      }

      // Draw falling molten slag drops + ground warning shadows
      for (const d of slagDrops) {
        const proximity = Math.max(0.15, Math.min(1, (d.y - 100) / 430));
        ctx.fillStyle = `rgba(255, 120, 35, ${proximity * 0.55})`;
        ctx.beginPath();
        ctx.ellipse(d.x, 531, 10 + proximity * 10, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();

        const dg = ctx.createRadialGradient(d.x, d.y - 2, 1, d.x, d.y, d.r + 3);
        dg.addColorStop(0, "#fff4ba");
        dg.addColorStop(0.45, "#ff9d26");
        dg.addColorStop(1, "rgba(210, 50, 12, 0.2)");
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r + 2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw solid deck obstacles (riveted iron slag crate & steel barricade)
      for (const ob of SOLID_OBSTACLES) {
        ctx.save();
        ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
        ctx.fillRect(ob.x - 4, ob.y + ob.h - 2, ob.w + 8, 6);

        if (ob.type === "crate") {
          const cg = ctx.createLinearGradient(ob.x, 0, ob.x + ob.w, 0);
          cg.addColorStop(0, "#232832");
          cg.addColorStop(0.5, "#38404d");
          cg.addColorStop(1, "#181c22");
          ctx.fillStyle = cg;
          roundRect(ctx, ob.x, ob.y, ob.w, ob.h, 4);
          ctx.fill();
          ctx.strokeStyle = "#8a6d30";
          ctx.lineWidth = 2;
          ctx.stroke();

          // Diagonal cross-bracing
          ctx.strokeStyle = "#14171c";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(ob.x + 6, ob.y + 6);
          ctx.lineTo(ob.x + ob.w - 6, ob.y + ob.h - 6);
          ctx.moveTo(ob.x + ob.w - 6, ob.y + 6);
          ctx.lineTo(ob.x + 6, ob.y + ob.h - 6);
          ctx.stroke();
        } else {
          // Hazard-striped steel barricade stanchion
          ctx.fillStyle = "#262c35";
          roundRect(ctx, ob.x, ob.y, ob.w, ob.h, 5);
          ctx.fill();
          ctx.strokeStyle = "#c59b43";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = "#c59b43";
          for (let sy = ob.y + 8; sy < ob.y + ob.h - 6; sy += 12) {
            ctx.fillRect(ob.x + 6, sy, ob.w - 12, 5);
          }
        }
        ctx.restore();
      }
    }

  function drawPlayerCharacter() {
    // Draw steel deck boundary stops at left & right edges of walkable zone
    for (const bx of [player.minX - 30, player.maxX + 18]) {
      ctx.fillStyle = "#222730";
      ctx.fillRect(bx, 496, 12, 38);
      ctx.fillStyle = "#c59b43";
      for (let sy = 500; sy < 530; sy += 9) {
        ctx.fillRect(bx + 2, sy, 8, 4);
      }
      ctx.strokeStyle = "#0e1014";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx, 496, 12, 38);
    }

    const x = player.x;
    const y = player.y;
    const speedRatio = Math.min(1, Math.abs(player.vx) / player.maxSpeed);
    const moving = speedRatio > 0.08;
    const stride = moving ? Math.sin(player.walkPhase) : 0;
    const bob = moving
      ? Math.abs(Math.sin(player.walkPhase)) * 4.5 * speedRatio
      : Math.sin(player.idlePhase) * 1.4;
    const lean = (player.vx / player.maxSpeed) * 0.16;
    const brace = input.damper && !sim.damperCooldown && sim.damperEnergy > 0 ? 5 : 0;

    // Grounded contact shadow on iron deck
    ctx.fillStyle = "rgba(0, 0, 0, 0.52)";
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 22 + speedRatio * 5, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft warm furnace bounce highlight under boots
    ctx.fillStyle = "rgba(255, 132, 32, 0.16)";
    ctx.beginPath();
    ctx.ellipse(x, y + 1, 24, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    if (player.invuln > 0 && Math.floor(sim.time * 16) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }
    ctx.translate(x, y);
    ctx.scale(player.facing, player.squash);
    ctx.rotate(lean);
    ctx.translate(0, -bob + brace);

    // Back leg & heavy steel-toe boot
    const legSwing = stride * 12;
    drawOperatorLeg(-5 - legSwing * 0.45, -24, -legSwing * 0.75, "#1a1e24", "#0f1115");

    // Back arm (raises on vent/pour/stoke)
    const backArmAng =
      player.actionType === "pour"
        ? -1.2
        : input.intake
        ? -1.35 + Math.sin(sim.time * 16) * 0.12
        : input.vent
        ? -0.95
        : -stride * 0.65;
    drawOperatorArm(-10, -56, backArmAng, "#2a303a", "#7f552d");

    // Torso — dark foundry canvas jacket + riveted leather apron
    ctx.fillStyle = "#262c36";
    ctx.strokeStyle = "#101216";
    ctx.lineWidth = 2;
    roundRect(ctx, -15, -62, 30, 38, 7);
    ctx.fill();
    ctx.stroke();

    // Leather heat apron
    ctx.fillStyle = "#5c341d";
    roundRect(ctx, -11, -56, 22, 34, 4);
    ctx.fill();
    ctx.strokeStyle = "#2c170b";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Brass tool belt & buckle
    ctx.fillStyle = "#1d1a16";
    ctx.fillRect(-15, -34, 30, 6);
    ctx.fillStyle = "#d9ad4c";
    ctx.fillRect(-4, -35, 8, 8);

    // Shoulder pauldron trim
    ctx.fillStyle = "#9c7631";
    roundRect(ctx, -16, -64, 32, 8, 4);
    ctx.fill();

    // Front leg & boot
    drawOperatorLeg(5 + legSwing * 0.45, -24, legSwing * 0.75, "#252b34", "#14171c");

    // Welding helmet / hard-hat head
    ctx.save();
    ctx.translate(0, -76 + (moving ? Math.cos(player.walkPhase * 2) * 1.1 : 0));

    // Helmet dome
    ctx.fillStyle = "#353b45";
    ctx.strokeStyle = "#111317";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 14.5, Math.PI * 0.9, Math.PI * 2.1);
    ctx.lineTo(14, 9);
    ctx.lineTo(-14, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Brass brim / ridge
    ctx.fillStyle = "#c59b43";
    ctx.fillRect(-14, -4, 31, 4);
    ctx.fillStyle = "#8a6827";
    ctx.fillRect(-3, -15, 6, 11);

    // Glowing amber welding goggles visor
    const visorPulse = 0.8 + Math.sin(sim.time * 4.5) * 0.15;
    ctx.fillStyle = "#181410";
    roundRect(ctx, 1, 0, 14, 8, 3);
    ctx.fill();
    ctx.fillStyle = sim.inDanger
      ? `rgba(255, 84, 52, ${visorPulse})`
      : sim.inBand
      ? `rgba(255, 232, 108, ${visorPulse})`
      : `rgba(255, 168, 52, ${visorPulse})`;
    roundRect(ctx, 3, 2, 10, 4, 2);
    ctx.fill();
    ctx.restore();

    // Front arm with insulated glove & wrench during pour/action
    const frontArmAng =
      player.actionType === "pour"
        ? -1.45 + Math.sin((1 - player.actionTimer / 0.48) * Math.PI) * 1.1
        : input.intake
        ? -1.1 + Math.sin(sim.time * 16) * 0.18
        : input.vent
        ? -0.75 + Math.cos(sim.time * 12) * 0.08
        : stride * 0.65;
    drawOperatorArm(10, -56, frontArmAng, "#363e4a", "#9c6230", player.actionType === "pour" || input.intake);

    ctx.restore();
  }

  function drawOperatorLeg(x, y, offsetX, pantsCol, bootCol) {
    ctx.strokeStyle = pantsCol;
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + offsetX, -5);
    ctx.stroke();

    ctx.fillStyle = bootCol;
    roundRect(ctx, x + offsetX - 6, -8, 15, 8, 3);
    ctx.fill();
  }

  function drawOperatorArm(x, y, angle, sleeveCol, gloveCol, holdWrench = false) {
    ctx.save();
    if (player.invuln > 0 && Math.floor(sim.time * 16) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.strokeStyle = sleeveCol;
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 22);
    ctx.stroke();

    ctx.fillStyle = gloveCol;
    ctx.beginPath();
    ctx.arc(0, 23, 5, 0, Math.PI * 2);
    ctx.fill();

    if (holdWrench) {
      ctx.strokeStyle = "#b8c0cc";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(0, 23);
      ctx.lineTo(14, 16);
      ctx.stroke();
      ctx.strokeStyle = "#e0b860";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(16, 15, 4, 0.4, Math.PI * 1.7);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFoundryBackground() {
    // Refractory brick wall
    if (brickPattern) {
      ctx.fillStyle = brickPattern;
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = "#13161b";
      ctx.fillRect(0, 0, W, H);
    }

    // Warm furnace bounce light behind center crucible
    const pNorm = sim.pressure / 100;
    const flicker = 0.92 + Math.sin(sim.time * 13) * 0.05 + Math.cos(sim.time * 7.3) * 0.03;
    const glow = ctx.createRadialGradient(638, 430, 30, 638, 390, 560);
    glow.addColorStop(0, `rgba(255, ${Math.round(115 + pNorm * 25)}, 28, ${(0.28 + pNorm * 0.16) * flicker})`);
    glow.addColorStop(0.45, `rgba(175, 58, 18, ${(0.12 + pNorm * 0.06) * flicker})`);
    glow.addColorStop(1, "rgba(6, 7, 10, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Structural vertical steel pilasters
    const columns = [48, 390, 888, 1200];
    for (const cx of columns) {
      const grad = ctx.createLinearGradient(cx, 0, cx + 34, 0);
      grad.addColorStop(0, "#101317");
      grad.addColorStop(0.45, "#262c35");
      grad.addColorStop(1, "#0e1014");
      ctx.fillStyle = grad;
      ctx.fillRect(cx, 0, 34, H);
      ctx.fillStyle = "#3a404a";
      for (let ry = 40; ry < H; ry += 72) {
        ctx.beginPath();
        ctx.arc(cx + 10, ry, 2.4, 0, Math.PI * 2);
        ctx.arc(cx + 24, ry, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Overhead gantry I-beam
    const beamGrad = ctx.createLinearGradient(0, 0, 0, 64);
    beamGrad.addColorStop(0, "#2b3038");
    beamGrad.addColorStop(0.5, "#191c22");
    beamGrad.addColorStop(1, "#0d0f13");
    ctx.fillStyle = beamGrad;
    ctx.fillRect(0, 0, W, 62);
    ctx.fillStyle = "rgba(210, 170, 95, 0.18)";
    ctx.fillRect(0, 61, W, 2);

    // Heavy iron floor deck
    const floorGrad = ctx.createLinearGradient(0, 520, 0, H);
    floorGrad.addColorStop(0, "#1f2329");
    floorGrad.addColorStop(0.12, "#14171c");
    floorGrad.addColorStop(1, "#090a0d");
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, 522, W, H - 522);
    ctx.fillStyle = "rgba(255, 165, 80, 0.14)";
    ctx.fillRect(0, 522, W, 2);

    // Background rising embers
    for (const em of embers) {
      ctx.fillStyle = `rgba(255, 145, 50, ${em.alpha * (0.65 + pNorm * 0.5)})`;
      ctx.beginPath();
      ctx.arc(em.x, em.y, em.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle hanging chains flanking crucible
    drawChain(510, 62, 232);
    drawChain(766, 62, 232);

    // Grain texture overlay
    if (noiseCanvas) {
      const pat = ctx.createPattern(noiseCanvas, "repeat");
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fillRect(0, 0, W, H);
      }
    }
  }

  function drawChain(x, yStart, yEnd) {
    ctx.strokeStyle = "#3c4149";
    ctx.lineWidth = 4;
    for (let y = yStart; y < yEnd; y += 18) {
      ctx.beginPath();
      ctx.ellipse(x, y + 8, 5, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawPipe(x1, y1, x2, y2, thickness = 24, brassFlanges = true) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0e1014";
    ctx.lineWidth = thickness + 6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    const horiz = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
    const grad = horiz
      ? ctx.createLinearGradient(0, y1 - thickness / 2, 0, y1 + thickness / 2)
      : ctx.createLinearGradient(x1 - thickness / 2, 0, x1 + thickness / 2, 0);
    grad.addColorStop(0, "#232830");
    grad.addColorStop(0.32, "#4f5661");
    grad.addColorStop(0.62, "#2a2f37");
    grad.addColorStop(1, "#12151a");

    ctx.strokeStyle = grad;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    if (brassFlanges) {
      ctx.fillStyle = "#9d7933";
      ctx.strokeStyle = "#2b210e";
      ctx.lineWidth = 1.5;
      for (const [fx, fy] of [[x1, y1], [x2, y2]]) {
        if (horiz) {
          ctx.fillRect(fx - 5, fy - thickness * 0.7, 10, thickness * 1.4);
          ctx.strokeRect(fx - 5, fy - thickness * 0.7, 10, thickness * 1.4);
        } else {
          ctx.fillRect(fx - thickness * 0.7, fy - 5, thickness * 1.4, 10);
          ctx.strokeRect(fx - thickness * 0.7, fy - 5, thickness * 1.4, 10);
        }
      }
    }
    ctx.restore();
  }

  function drawMoltenTanks() {
    // Background catwalk truss spanning behind the furnace
    ctx.fillStyle = "#16191f";
    ctx.fillRect(0, 382, W, 10);
    ctx.strokeStyle = "rgba(197, 155, 67, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 360);
    ctx.lineTo(W, 360);
    ctx.stroke();
    for (let rx = 20; rx < W; rx += 56) {
      ctx.beginPath();
      ctx.moveTo(rx, 360);
      ctx.lineTo(rx, 382);
      ctx.stroke();
    }

    // Large industrial holding tanks linked directly to left/right manometer columns
    // Stage 1 (Guided Beginner) keeps only 2 clear tanks: VAT-01 (L) & VAT-02 (R)
    for (const tk of tanks) {
      if (sim.stage === 1 && tk.id !== "VAT-01" && tk.id !== "VAT-02") continue;
      drawSingleTank(tk.x, tk.y, tk.w, tk.h, tk.pressure / 100, tk.id, tk.pressure, tk.source);
    }
  }

  function drawSingleTank(x, y, w, h, fillFrac, label, pressure, source) {
    ctx.save();
    const isHigh = pressure >= 82;
    const isLow = pressure <= 18;

    // Tank outer glow
    const tg = ctx.createRadialGradient(x + w / 2, y + h * 0.6, 10, x + w / 2, y + h * 0.6, w * 1.25);
    tg.addColorStop(0, isHigh ? "rgba(255, 68, 36, 0.24)" : isLow ? "rgba(85, 168, 224, 0.16)" : "rgba(255, 112, 24, 0.16)");
    tg.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = tg;
    ctx.fillRect(x - 36, y - 16, w + 72, h + 40);

    // Cylindrical steel tank body
    const bodyGrad = ctx.createLinearGradient(x, 0, x + w, 0);
    bodyGrad.addColorStop(0, "#121519");
    bodyGrad.addColorStop(0.28, "#2f3540");
    bodyGrad.addColorStop(0.58, "#1f242c");
    bodyGrad.addColorStop(1, "#0d0f13");
    ctx.fillStyle = bodyGrad;
    roundRect(ctx, x, y, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = isHigh ? "#e24a32" : isLow ? "#58a8df" : "#414752";
    ctx.lineWidth = isHigh ? 2.5 : 2;
    ctx.stroke();

    // Domed top cap highlight
    ctx.fillStyle = "#292e37";
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + 10, w / 2 - 2, 10, 0, Math.PI, 0);
    ctx.fill();

    // Horizontal iron weld bands with rivets
    for (const frac of [0.22, 0.5, 0.78]) {
      const by = y + h * frac;
      ctx.fillStyle = "#181b21";
      ctx.fillRect(x - 2, by, w + 4, 7);
      ctx.fillStyle = "#7b622c";
      ctx.fillRect(x, by + 2, w, 2);
    }

    // Recessed glowing molten sight glass strip
    const sw = Math.max(18, Math.round(w * 0.28));
    const sx = x + (w - sw) / 2;
    const sy = y + 32;
    const sh = h - 82;
    ctx.save();
    roundRect(ctx, sx, sy, sw, sh, 6);
    ctx.clip();
    ctx.fillStyle = "#160a06";
    ctx.fillRect(sx, sy, sw, sh);

    const fluidTop = sy + sh * (1 - Math.max(0.10, Math.min(0.95, fillFrac)));
    const fg = ctx.createLinearGradient(0, fluidTop, 0, sy + sh);
    fg.addColorStop(0, isLow ? "#a8d8ff" : "#fff0a8");
    fg.addColorStop(0.22, isHigh ? "#ff5c38" : isLow ? "#4e9fd6" : "#ffae2b");
    fg.addColorStop(0.75, isLow ? "#1e4b6e" : "#c93b0e");
    fg.addColorStop(1, isLow ? "#0e2233" : "#5c1404");
    ctx.fillStyle = fg;
    ctx.fillRect(sx, fluidTop, sw, sy + sh - fluidTop);

    // Subtle rising bubble shimmer
    const bubY = sy + sh - ((sim.time * (22 + pressure * 0.35) + x) % Math.max(20, sy + sh - fluidTop));
    ctx.fillStyle = "rgba(255, 240, 170, 0.45)";
    ctx.beginPath();
    ctx.arc(sx + sw * 0.5 + Math.sin(sim.time * 4 + x) * 3, bubY, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = isHigh ? "#ff684a" : isLow ? "#6ab9ff" : "#8a6d30";
    ctx.lineWidth = 1.6;
    roundRect(ctx, sx, sy, sw, sh, 6);
    ctx.stroke();

    // Stenciled tank label & live individual BAR pressure plate
    const pw = Math.min(w - 6, 58);
    ctx.fillStyle = "rgba(10, 12, 16, 0.9)";
    roundRect(ctx, x + (w - pw) / 2, y + h - 42, pw, 34, 4);
    ctx.fill();
    ctx.strokeStyle = isHigh ? "#e24a32" : isLow ? "#58a8df" : "rgba(197, 155, 67, 0.45)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = "#b59a62";
    ctx.font = "700 8px ui-monospace, Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillText(`${label}·${source === "left" ? "L" : "R"}`, x + w / 2, y + h - 29);

    ctx.fillStyle = isHigh ? "#ff684a" : isLow ? "#7ec7ff" : "#ffe08a";
    ctx.font = "800 11px ui-monospace, Consolas, monospace";
    ctx.fillText(`${Math.round(pressure)} BAR`, x + w / 2, y + h - 14);

    ctx.restore();
  }

  function drawValveWheel(cx, cy, r, angle = 0, color = "#9c7631") {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.strokeStyle = "#161108";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.fillStyle = "#e0b860";
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPipesAndManifold() {
    // Overhead factory steam & molten header lines
    drawPipe(0, 88, W, 88, 18, false);
    drawPipe(86, 114, 445, 114, 14, true);
    drawPipe(846, 114, 1226, 114, 14, true);

    // Tank vertical risers & feeds
    drawPipe(58, 88, 58, 128, 14, true);
    drawPipe(448, 114, 448, 152, 14, true);
    drawPipe(844, 114, 844, 158, 14, true);
    drawPipe(1239, 88, 1239, 138, 14, true);

    // Lower return slag line connecting outer tanks beneath conveyors
    drawPipe(58, 430, 58, 464, 16, true);
    drawPipe(1239, 426, 1239, 464, 16, true);

    // Intake pipe from left blower to crucible
    drawPipe(104, 430, 505, 430, 26);
    drawPipe(260, 430, 260, 545, 22);

    // Overhead pressure manifold from crucible to manometer & relief stack
    drawPipe(638, 178, 638, 130, 22);
    drawPipe(638, 130, 1018, 130, 22);
    drawPipe(915, 130, 915, 165, 20, false);

    // Pipe linking crucible left wall to analog dial & aux manometer
    drawPipe(268, 265, 505, 265, 18);

    // Relief vent chimney on top of manometer side
    drawPipe(915, 86, 915, 135, 24);
    ctx.fillStyle = "#9c7834";
    ctx.fillRect(896, 80, 38, 12);

    // Industrial valve handwheels mounted on key joints
    drawValveWheel(445, 114, 14, sim.time * (input.intake ? 4.5 : 0.2), "#b85c34");
    drawValveWheel(915, 130, 15, -sim.time * (input.vent ? 5.2 : 0.15), "#c59b43");
    drawValveWheel(148, 430, 13, sim.time * (input.intake ? 5.5 : 0.0), "#c59b43");

    // Glow seam on intake pipe when stoking
    if (input.intake && mode === "playing") {
      ctx.strokeStyle = "rgba(255, 136, 36, 0.55)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(270, 430);
      ctx.lineTo(498, 430);
      ctx.stroke();
    }
  }

  function drawConveyorBelts() {
    // Left ore-feed conveyor carrying coal/ore chunks to crucible
    drawSingleConveyor(0, 476, 510, 26, true);
    for (const ore of oreItems) {
      if (ore.x < -30 || ore.x > 505) continue;
      ctx.save();
      ctx.translate(ore.x + ore.w / 2, 476 - ore.h / 2 + 2);
      ctx.rotate(ore.tilt);
      ctx.fillStyle = ore.hot ? "#3a1f16" : "#242830";
      ctx.strokeStyle = ore.hot ? "#ff7d26" : "#4d535e";
      ctx.lineWidth = 1.6;
      roundRect(ctx, -ore.w / 2, -ore.h / 2, ore.w, ore.h, 4);
      ctx.fill();
      ctx.stroke();
      if (ore.hot) {
        ctx.fillStyle = "rgba(255, 160, 48, 0.65)";
        ctx.fillRect(-ore.w * 0.28, -ore.h * 0.2, ore.w * 0.56, 3);
      }
      ctx.restore();
    }

    // Right cast-ingot conveyor carrying hot molten ingots away
    drawSingleConveyor(768, 476, W - 768, 26, false);
    for (const ing of ingotItems) {
      ctx.save();
      const ix = ing.x;
      const iy = 476 - ing.h + 1;
      // Glow halo for fresh hot ingots
      if (ing.heat > 0.2) {
        ctx.fillStyle = `rgba(255, 120, 25, ${ing.heat * 0.28})`;
        ctx.fillRect(ix - 8, iy - 6, ing.w + 16, ing.h + 10);
      }
      // Trapezoidal ingot body
      ctx.beginPath();
      ctx.moveTo(ix + 4, iy);
      ctx.lineTo(ix + ing.w - 4, iy);
      ctx.lineTo(ix + ing.w, iy + ing.h);
      ctx.lineTo(ix, iy + ing.h);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, iy, 0, iy + ing.h);
      g.addColorStop(0, ing.heat > 0.5 ? "#ffcf54" : "#6c5d4e");
      g.addColorStop(0.55, ing.heat > 0.25 ? "#d95018" : "#3a3f47");
      g.addColorStop(1, "#1e2228");
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = ing.heat > 0.4 ? "#ff9f38" : "#565d68";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawSingleConveyor(x, y, w, h, leftToRight) {
    ctx.save();
    // Steel frame legs down to floor deck
    ctx.fillStyle = "#171a20";
    for (let lx = x + 36; lx < x + w - 20; lx += 130) {
      ctx.fillRect(lx, y + h - 2, 10, 522 - (y + h - 2));
      ctx.fillStyle = "#2b303a";
      ctx.fillRect(lx + 2, y + h - 2, 3, 522 - (y + h - 2));
      ctx.fillStyle = "#171a20";
    }

    // Conveyor belt body
    ctx.fillStyle = "#12151a";
    roundRect(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = "#4d525c";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Moving belt cleats / slats
    ctx.save();
    roundRect(ctx, x + 2, y + 1, w - 4, 8, 3);
    ctx.clip();
    const offset = leftToRight ? sim.beltOffset : sim.beltOffset;
    ctx.fillStyle = "#2b3038";
    for (let sx = x - 36 + offset; sx < x + w + 36; sx += 36) {
      ctx.fillRect(sx, y + 1, 14, 7);
    }
    ctx.restore();

    // Spinning steel & brass rollers inside conveyor rail
    for (let rx = x + 18; rx < x + w - 12; rx += 38) {
      ctx.fillStyle = "#2c323b";
      ctx.beginPath();
      ctx.arc(rx, y + h * 0.62, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#9c7834";
      ctx.beginPath();
      ctx.arc(rx, y + h * 0.62, 2.5, 0, Math.PI * 2);
      ctx.fill();
      // Tiny rotating spoke hint
      const sa = sim.time * 4.2 * (leftToRight ? 1 : 0.85);
      ctx.strokeStyle = "#d9b45b";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(rx, y + h * 0.62);
      ctx.lineTo(rx + Math.cos(sa) * 5, y + h * 0.62 + Math.sin(sa) * 5);
      ctx.stroke();
    }

    // Side guard trim
    ctx.fillStyle = "rgba(197, 155, 67, 0.35)";
    ctx.fillRect(x, y + h - 4, w, 2);
    ctx.restore();
  }

  function drawAuxManometer() {
    // Secondary U-tube manometer mounted beside the left analog dial
    const px = 320;
    const py = 158;
    const pw = 76;
    const ph = 216;

    ctx.fillStyle = "#171b22";
    ctx.strokeStyle = "#6c5529";
    ctx.lineWidth = 2.2;
    roundRect(ctx, px, py, pw, ph, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#c59b43";
    ctx.font = "700 8px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("AUX ΔP", px + pw / 2, py + 16);

    const tubeTop = py + 28;
    const tubeBot = py + ph - 26;
    const tubeH = tubeBot - tubeTop;
    const lx = px + 24;
    const rx = px + 56;
    const tw = 14;

    const uPath = () => {
      ctx.beginPath();
      ctx.moveTo(lx, tubeTop);
      ctx.lineTo(lx, tubeBot - 8);
      ctx.arc((lx + rx) / 2, tubeBot - 8, (rx - lx) / 2, Math.PI, 0, true);
      ctx.lineTo(rx, tubeTop);
    };

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0b0d10";
    ctx.lineWidth = tw + 4;
    uPath();
    ctx.stroke();
    ctx.strokeStyle = "#1e232c";
    ctx.lineWidth = tw;
    uPath();
    ctx.stroke();

    const rFrac = Math.max(0.08, Math.min(0.92, sim.auxManoLevel / 100));
    const lFrac = 1 - rFrac;
    const rY = tubeTop + tubeH * (1 - rFrac);
    const lY = tubeTop + tubeH * (1 - lFrac);

    ctx.strokeStyle = "#ff8b26";
    ctx.lineWidth = tw - 5;
    ctx.beginPath();
    ctx.moveTo(lx, lY);
    ctx.lineTo(lx, tubeBot - 8);
    ctx.arc((lx + rx) / 2, tubeBot - 8, (rx - lx) / 2, Math.PI, 0, true);
    ctx.lineTo(rx, rY);
    ctx.stroke();

    ctx.fillStyle = "#ffe9a8";
    ctx.beginPath();
    ctx.ellipse(lx, lY, tw * 0.32, 2.5, 0, 0, Math.PI * 2);
    ctx.ellipse(rx, rY, tw * 0.32, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Small etched ticks
    ctx.strokeStyle = "rgba(210, 195, 165, 0.45)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const ty = tubeTop + (i / 4) * tubeH;
      ctx.beginPath();
      ctx.moveTo(rx + 8, ty);
      ctx.lineTo(rx + 13, ty);
      ctx.stroke();
    }

    // Glass glare line
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(lx - 3, tubeTop + 4);
    ctx.lineTo(lx - 3, tubeBot - 10);
    ctx.moveTo(rx - 3, tubeTop + 4);
    ctx.lineTo(rx - 3, tubeBot - 10);
    ctx.stroke();
  }

  function drawLeftGaugePanel() {
    const cx = 212;
    const cy = 265;
    const r = 84;

    // Iron backing plate
    ctx.fillStyle = "#191d24";
    ctx.strokeStyle = "#6c5529";
    ctx.lineWidth = 3;
    roundRect(ctx, cx - 102, cy - 114, 204, 228, 12);
    ctx.fill();
    ctx.stroke();

    // Brass bezel
    const bezel = ctx.createRadialGradient(cx - 25, cy - 30, r * 0.65, cx, cy, r + 14);
    bezel.addColorStop(0, "#e1b963");
    bezel.addColorStop(0.55, "#8d6a27");
    bezel.addColorStop(1, "#3b2c11");
    ctx.fillStyle = bezel;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 12, 0, Math.PI * 2);
    ctx.fill();

    // Dial face
    ctx.fillStyle = "#101216";
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Arc scale: 135° to 405° (270° sweep)
    const startA = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;

    // Danger red arc (0..13 and 86..100)
    ctx.lineWidth = 11;
    ctx.strokeStyle = "rgba(95, 168, 224, 0.55)";
    ctx.beginPath();
    ctx.arc(cx, cy, r - 18, startA, startA + sweep * 0.13);
    ctx.stroke();

    ctx.strokeStyle = "rgba(226, 67, 46, 0.85)";
    ctx.beginPath();
    ctx.arc(cx, cy, r - 18, startA + sweep * 0.86, startA + sweep);
    ctx.stroke();

    // Target equilibrium arc
    const tLow = Math.max(0, sim.targetCenter - sim.targetHalfWidth) / 100;
    const tHigh = Math.min(100, sim.targetCenter + sim.targetHalfWidth) / 100;
    ctx.strokeStyle = sim.inBand ? "#ffe066" : "rgba(197, 155, 67, 0.75)";
    ctx.beginPath();
    ctx.arc(cx, cy, r - 18, startA + sweep * tLow, startA + sweep * tHigh);
    ctx.stroke();

    // Graduation ticks
    for (let i = 0; i <= 10; i++) {
      const a = startA + (i / 10) * sweep;
      const inner = r - (i % 2 === 0 ? 32 : 24);
      ctx.strokeStyle = i >= 9 ? "#ff684a" : "#d8cfb9";
      ctx.lineWidth = i % 2 === 0 ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * (r - 11), cy + Math.sin(a) * (r - 11));
      ctx.stroke();
    }

    // Center readout
    ctx.fillStyle = "#9d927d";
    ctx.font = "700 10px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("BAR PRESSURE", cx, cy + 44);
    ctx.fillStyle = sim.inDanger ? "#ff6549" : sim.inBand ? "#ffe066" : "#efe5cf";
    ctx.font = "800 28px ui-monospace, Consolas, monospace";
    ctx.fillText(Math.round(sim.pressure).toString().padStart(2, "0"), cx, cy + 72);

    // Needle
    const nAng = startA + (sim.manometerLevel / 100) * sweep;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(nAng);
    ctx.fillStyle = "#e24a2f";
    ctx.beginPath();
    ctx.moveTo(-18, -3.5);
    ctx.lineTo(r - 22, 0);
    ctx.lineTo(-18, 3.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Center brass cap
    ctx.fillStyle = "#c59b43";
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2b210e";
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCrucibleFurnace() {
    const cx = 638;
    const pNorm = sim.pressure / 100;

    // Furnace coal hearth bed underneath
    const hearthGrad = ctx.createRadialGradient(cx, 502, 16, cx, 502, 150);
    hearthGrad.addColorStop(0, input.intake ? "#fff1b0" : "#ffba3b");
    hearthGrad.addColorStop(0.35, "#ff5e14");
    hearthGrad.addColorStop(0.75, "#7d2207");
    hearthGrad.addColorStop(1, "rgba(18, 12, 10, 0)");
    ctx.fillStyle = hearthGrad;
    ctx.fillRect(cx - 170, 435, 340, 100);

    // Furnace iron grate bars
    ctx.fillStyle = "#181b21";
    ctx.fillRect(cx - 138, 496, 276, 18);
    for (let gx = cx - 122; gx <= cx + 122; gx += 22) {
      ctx.fillStyle = "#2f3540";
      ctx.fillRect(gx, 490, 9, 24);
    }

    // Crucible molten stream during pour animation
    if (sim.pourAnim > 0) {
      const streamAlpha = Math.min(1, sim.pourAnim * 1.4);
      const streamW = 16 + Math.sin(sim.time * 40) * 4;
      const sGrad = ctx.createLinearGradient(cx - streamW, 0, cx + streamW, 0);
      sGrad.addColorStop(0, `rgba(255, 110, 20, ${streamAlpha})`);
      sGrad.addColorStop(0.5, `rgba(255, 240, 165, ${streamAlpha})`);
      sGrad.addColorStop(1, `rgba(255, 110, 20, ${streamAlpha})`);
      ctx.fillStyle = sGrad;
      ctx.fillRect(cx - streamW * 0.5, 432, streamW, 92);
    }

    // Main crucible vessel body
    const topY = 238;
    const botY = 442;
    const topW = 248;
    const botW = 186;

    // Outer cast-iron shell path
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - topW / 2, topY);
    ctx.lineTo(cx + topW / 2, topY);
    ctx.lineTo(cx + botW / 2, botY);
    ctx.quadraticCurveTo(cx, botY + 26, cx - botW / 2, botY);
    ctx.closePath();

    const ironGrad = ctx.createLinearGradient(cx - topW / 2, 0, cx + topW / 2, 0);
    ironGrad.addColorStop(0, "#15181d");
    ironGrad.addColorStop(0.28, "#39404b");
    ironGrad.addColorStop(0.62, "#242931");
    ironGrad.addColorStop(1, "#0f1216");
    ctx.fillStyle = ironGrad;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = sim.inDanger ? "#d9432e" : "#4b515c";
    ctx.stroke();

    // Inner recessed sight-window showing molten metal
    const winX = cx - 86;
    const winY = 270;
    const winW = 172;
    const winH = 148;
    ctx.save();
    roundRect(ctx, winX, winY, winW, winH, 16);
    ctx.clip();

    // Dark chamber interior
    ctx.fillStyle = "#160a06";
    ctx.fillRect(winX, winY, winW, winH);

    // Molten fill height tied to batchCharge + slight pressure expansion
    const fillFrac = 0.25 + (sim.batchCharge / 100) * 0.62;
    const liquidTop = winY + winH - winH * fillFrac;

    const liqGrad = ctx.createLinearGradient(0, liquidTop - 12, 0, winY + winH);
    liqGrad.addColorStop(0, "#fff2ad");
    liqGrad.addColorStop(0.18, sim.inBand ? "#ffca3a" : "#ff8d24");
    liqGrad.addColorStop(0.65, "#d64212");
    liqGrad.addColorStop(1, "#6b1806");
    ctx.fillStyle = liqGrad;

    ctx.beginPath();
    ctx.moveTo(winX, winY + winH);
    for (let x = winX; x <= winX + winW + 4; x += 8) {
      const wave =
        Math.sin(x * 0.06 + sim.time * (3.5 + pNorm * 5)) * (3 + pNorm * 5.5) +
        Math.cos(x * 0.11 - sim.time * 4.2) * 2.5;
      ctx.lineTo(x, liquidTop + wave);
    }
    ctx.lineTo(winX + winW, winY + winH);
    ctx.closePath();
    ctx.fill();

    // Bubbling slag highlights
    for (let b = 0; b < 5; b++) {
      const bx = winX + 24 + ((b * 37 + sim.time * 14 * (b % 2 ? 1 : -1)) % (winW - 48) + (winW - 48)) % (winW - 48);
      const by = liquidTop + 18 + Math.sin(sim.time * 3 + b * 2.1) * 14;
      const br = 3 + Math.sin(sim.time * 5 + b) * 1.5;
      ctx.fillStyle = "rgba(255, 240, 175, 0.5)";
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cracks when hull integrity is low
    if (sim.cracks.length > 0) {
      ctx.strokeStyle = "#fff4be";
      ctx.lineWidth = 2;
      for (const c of sim.cracks) {
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(c.x + Math.cos(c.ang) * c.len * 0.55, c.y + Math.sin(c.ang) * c.len * 0.55);
        ctx.lineTo(c.x + Math.cos(c.ang + 0.5) * c.len, c.y + Math.sin(c.ang + 0.5) * c.len);
        ctx.stroke();
      }
    }

    // Heavy glass glare over sight-window
    const glassGlare = ctx.createLinearGradient(winX, winY, winX + winW, winY + winH);
    glassGlare.addColorStop(0, "rgba(255,255,255,0.16)");
    glassGlare.addColorStop(0.25, "rgba(255,255,255,0.03)");
    glassGlare.addColorStop(1, "rgba(0,0,0,0.22)");
    ctx.fillStyle = glassGlare;
    ctx.fillRect(winX, winY, winW, winH);
    ctx.restore();

    // Window brass frame
    ctx.strokeStyle = sim.batchCharge >= 92 ? "#ffe066" : "#a88235";
    ctx.lineWidth = sim.batchCharge >= 92 ? 4 : 3;
    roundRect(ctx, winX, winY, winW, winH, 16);
    ctx.stroke();

    // Crucible top rim & dome cap
    ctx.fillStyle = "#2b303a";
    ctx.fillRect(cx - topW / 2 - 14, topY - 18, topW + 28, 22);
    ctx.strokeStyle = "#9c7834";
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - topW / 2 - 14, topY - 18, topW + 28, 22);

    // Top pressure dome
    ctx.fillStyle = "#252a33";
    ctx.beginPath();
    ctx.arc(cx, topY - 18, 74, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = "#6c5529";
    ctx.stroke();

    // Horizontal iron reinforcing bands
    for (const by of [258, 424]) {
      ctx.fillStyle = "#8a6a2a";
      ctx.fillRect(cx - (by === 258 ? 124 : 96), by, by === 258 ? 248 : 192, 8);
    }

    // Batch Charge progress bar directly beneath crucible window
    const barW = 190;
    const barX = cx - barW / 2;
    const barY = 456;
    ctx.fillStyle = "rgba(8, 10, 14, 0.85)";
    roundRect(ctx, barX, barY, barW, 14, 4);
    ctx.fill();
    const fillW = (sim.batchCharge / 100) * (barW - 4);
    ctx.fillStyle = sim.batchCharge >= 92 ? "#ffe066" : sim.batchCharge >= 45 ? "#ff9f2e" : "#706554";
    roundRect(ctx, barX + 2, barY + 2, fillW, 10, 3);
    ctx.fill();
    ctx.strokeStyle = "rgba(197, 155, 67, 0.65)";
    ctx.lineWidth = 1.2;
    roundRect(ctx, barX, barY, barW, 14, 4);
    ctx.stroke();

    ctx.fillStyle = sim.batchCharge >= 45 ? "#ffe7a0" : "#9c917c";
    ctx.font = "700 10px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      sim.batchCharge >= 92 ? "BATCH READY — POUR!" : sim.batchCharge >= 45 ? `MELT ${Math.round(sim.batchCharge)}%` : "HEATING CHARGE",
      cx,
      barY - 5
    );

    ctx.restore();
  }

  function drawManometerUTube() {
    // Panel frame on the right
    const { px, py, pw, ph, tubeTop, tubeBot, leftX, rightX, tubeW } = MANO_RECT;
    const tubeH = tubeBot - tubeTop;
    const innerR = (tubeW - 6) * 0.5;
    const uCenterX = (leftX + rightX) * 0.5;
    const uRadius = (rightX - leftX) * 0.5;

    ctx.fillStyle = "#171b22";
    ctx.strokeStyle = sim.dragColumn ? "#ffe066" : "#7a5f2c";
    ctx.lineWidth = sim.dragColumn ? 3.5 : 3;
    roundRect(ctx, px, py, pw, ph, 12);
    ctx.fill();
    ctx.stroke();

    // Brass rivets on panel
    ctx.fillStyle = "#a68238";
    for (const [rx, ry] of [[px + 12, py + 12], [px + pw - 12, py + 12], [px + 12, py + ph - 12], [px + pw - 12, py + ph - 12]]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Header plate
    ctx.fillStyle = "#e5be67";
    ctx.font = "800 12px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SLAG MANOMETER", px + pw / 2, py + 24);

    // Subtle column sub-labels
    ctx.fillStyle = "#9c917d";
    ctx.font = "700 9px ui-monospace, Consolas, monospace";
    ctx.fillText("REF L", leftX, py + 41);
    ctx.fillText("CRUC R", rightX, py + 41);

    // Background etched SAFE / UNSTABLE / DANGER / CRITICAL limit zones behind right column
    const yAt = (val) => tubeTop + tubeH * (1 - val / 100);
    // Safe zone tint
    ctx.fillStyle = "rgba(92, 198, 128, 0.08)";
    ctx.fillRect(rightX - 23, yAt(LIMITS.SAFE_HIGH), 46, yAt(LIMITS.SAFE_LOW) - yAt(LIMITS.SAFE_HIGH));
    // Danger high/low zones
    ctx.fillStyle = "rgba(226, 67, 46, 0.24)";
    ctx.fillRect(rightX - 23, tubeTop, 46, yAt(LIMITS.DANGER_HIGH) - tubeTop);
    ctx.fillStyle = "rgba(85, 168, 224, 0.22)";
    ctx.fillRect(rightX - 23, yAt(LIMITS.DANGER_LOW), 46, tubeBot - yAt(LIMITS.DANGER_LOW));

    // Critical limit dashed lines
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = "#ff4e36";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(rightX - 26, yAt(LIMITS.CRITICAL_HIGH));
    ctx.lineTo(rightX + 26, yAt(LIMITS.CRITICAL_HIGH));
    ctx.moveTo(rightX - 26, yAt(LIMITS.CRITICAL_LOW));
    ctx.lineTo(rightX + 26, yAt(LIMITS.CRITICAL_LOW));
    ctx.stroke();
    ctx.restore();

    // Brass sliding Target Equilibrium Bracket on right tube
    const bandTop = tubeTop + tubeH * (1 - Math.min(100, sim.targetCenter + sim.targetHalfWidth) / 100);
    const bandBot = tubeTop + tubeH * (1 - Math.max(0, sim.targetCenter - sim.targetHalfWidth) / 100);
    ctx.fillStyle = sim.inBand ? "rgba(255, 224, 90, 0.30)" : "rgba(197, 155, 67, 0.16)";
    ctx.fillRect(rightX - 29, bandTop, 58, bandBot - bandTop);
    ctx.strokeStyle = sim.inBand ? "#ffe066" : "#c59b43";
    ctx.lineWidth = sim.inBand ? 3 : 2;
    ctx.strokeRect(rightX - 29, bandTop, 58, bandBot - bandTop);

    // Helper for glass U-tube outer/inner path
    const drawUTubePath = () => {
      ctx.beginPath();
      ctx.moveTo(leftX, tubeTop);
      ctx.lineTo(leftX, tubeBot - 12);
      ctx.arc(uCenterX, tubeBot - 12, uRadius, Math.PI, 0, true);
      ctx.lineTo(rightX, tubeTop);
    };

    // Dark recessed steel casing + glass cavity
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#090b0f";
    ctx.lineWidth = tubeW + 10;
    drawUTubePath();
    ctx.stroke();

    ctx.strokeStyle = "#1b2028";
    ctx.lineWidth = tubeW;
    drawUTubePath();
    ctx.stroke();

    // Compute dual molten-slag column fluid levels
    const leftVal = mode === "title" ? 100 - sim.manometerLevel : sim.leftCol;
    const rightVal = mode === "title" ? sim.manometerLevel : sim.rightCol;
    const leftFluidY = tubeTop + tubeH * (1 - Math.max(0.02, Math.min(0.98, leftVal / 100)));
    const rightFluidY = tubeTop + tubeH * (1 - Math.max(0.02, Math.min(0.98, rightVal / 100)));
    const rippleAmp = 2.0 + Math.min(5.5, Math.abs(sim.manometerVel) * 0.12 + Math.abs(sim.sloshVel) * 1.4);

    // Clip molten slag strictly inside the glass U-tube interior
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = tubeW - 6;
    drawUTubePath();

    // Incandescent multi-stop slag fluid fill via vertical gradient
    const slagGrad = ctx.createLinearGradient(0, Math.min(leftFluidY, rightFluidY) - 10, 0, tubeBot + 42);
    slagGrad.addColorStop(0, "#fff2ad");
    slagGrad.addColorStop(0.18, sim.inDanger ? "#ff5c38" : sim.inBand ? "#ffdb58" : "#ffa828");
    slagGrad.addColorStop(0.62, "#d13f10");
    slagGrad.addColorStop(1, "#5c1304");

    // Draw U-bend base molten pool + rising left & right columns
    ctx.strokeStyle = slagGrad;
    ctx.beginPath();
    ctx.moveTo(leftX, leftFluidY + 2);
    ctx.lineTo(leftX, tubeBot - 12);
    ctx.arc(uCenterX, tubeBot - 12, uRadius, Math.PI, 0, true);
    ctx.lineTo(rightX, rightFluidY + 2);
    ctx.stroke();

    // Hot luminous inner core stream
    ctx.lineWidth = tubeW - 18;
    ctx.strokeStyle = sim.inDanger ? "rgba(255, 110, 72, 0.72)" : "rgba(255, 238, 152, 0.62)";
    ctx.beginPath();
    ctx.moveTo(leftX, leftFluidY + 6);
    ctx.lineTo(leftX, tubeBot - 12);
    ctx.arc(uCenterX, tubeBot - 12, uRadius, Math.PI, 0, true);
    ctx.lineTo(rightX, rightFluidY + 6);
    ctx.stroke();

    // Animated rising molten slag bubbles inside both columns
    for (const b of slagBubbles) {
      const isLeft = b.side === "left";
      const colX = isLeft ? leftX : rightX;
      const topY = isLeft ? leftFluidY : rightFluidY;
      const colH = Math.max(12, tubeBot - 12 - topY);
      const by = tubeBot - 12 - b.t * colH;
      const bx = colX + b.xOff * 0.65 + Math.sin(sim.time * 4.5 + b.wobble) * 2.2;
      ctx.fillStyle = `rgba(255, 245, 190, ${0.28 + (1 - b.t) * 0.35})`;
      ctx.beginPath();
      ctx.arc(bx, by, b.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sloshing meniscus waves & dark slag dross flecks on BOTH column surfaces
    const drawMeniscus = (cx, cy, phaseOffset, tiltSign) => {
      const tilt = sim.sloshAngle * tiltSign * 14;
      ctx.save();
      ctx.fillStyle = "#fff5c2";
      ctx.beginPath();
      ctx.moveTo(cx - innerR, cy + 5);
      for (let i = -innerR; i <= innerR; i += 4) {
        const u = i / innerR;
        const wave = Math.sin(sim.ripplePhase + u * 2.6 + phaseOffset) * rippleAmp;
        const curve = (1 - u * u) * -2.2; // subtle concave meniscus tension
        ctx.lineTo(cx + i, cy + u * tilt + wave + curve);
      }
      ctx.lineTo(cx + innerR, cy + 5);
      ctx.closePath();
      ctx.fill();

      // Tiny cooling slag dross fleck drifting on surface
      const drossX = cx + Math.sin(sim.ripplePhase * 0.45 + phaseOffset) * 6;
      ctx.fillStyle = "#3a180c";
      ctx.fillRect(drossX - 3, cy - 1 + tilt * 0.2, 6, 2.5);
      ctx.restore();
    };

    drawMeniscus(leftX, leftFluidY, 0.0, 1);
    drawMeniscus(rightX, rightFluidY, 1.8, -1);
    ctx.restore();

    // Specular glass highlight stripes along both tubes
    ctx.strokeStyle = "rgba(255, 255, 255, 0.26)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(leftX - 9, tubeTop + 8);
    ctx.lineTo(leftX - 9, tubeBot - 16);
    ctx.moveTo(rightX - 9, tubeTop + 8);
    ctx.lineTo(rightX - 9, tubeBot - 16);
    ctx.stroke();

    // Interactive brass grab-slider tabs showing BOTH columns are adjustable
    const drawGrabTab = (x, y, side, isLeft) => {
      const hot = sim.dragColumn === side || sim.hoverColumn === side;
      ctx.fillStyle = hot ? "#ffe066" : "#a88336";
      ctx.strokeStyle = "#1d1609";
      ctx.lineWidth = 1.5;
      if (isLeft) {
        ctx.beginPath();
        ctx.moveTo(x - 21, y);
        ctx.lineTo(x - 32, y - 6);
        ctx.lineTo(x - 32, y + 6);
        ctx.closePath();
      } else {
        ctx.beginPath();
        ctx.moveTo(x + 21, y);
        ctx.lineTo(x + 32, y - 6);
        ctx.lineTo(x + 32, y + 6);
        ctx.closePath();
      }
      ctx.fill();
      ctx.stroke();
    };
    drawGrabTab(leftX, leftFluidY, "left", true);
    drawGrabTab(rightX, rightFluidY, "right", false);

    // Graduation ticks & labels on right scale
    ctx.fillStyle = "#cfc3ad";
    ctx.font = "700 10px ui-monospace, Consolas, monospace";
    ctx.textAlign = "left";
    for (let v = 0; v <= 100; v += 20) {
      const y = tubeTop + tubeH * (1 - v / 100);
      ctx.strokeStyle = v >= 80 ? "#ff684a" : "#8b7f6b";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(rightX + 20, y);
      ctx.lineTo(rightX + 29, y);
      ctx.stroke();
      ctx.fillText(String(v), rightX + 34, y + 3);
    }

    // Differential head readout (L / R / Δh) + status LED at bottom
    const deltaH = Math.round(rightVal - leftVal);
    ctx.fillStyle = "rgba(10, 12, 16, 0.85)";
    roundRect(ctx, px + 14, py + ph - 40, pw - 28, 30, 5);
    ctx.fill();
    ctx.strokeStyle = "rgba(197, 155, 67, 0.4)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const statusCol = sim.inDanger ? "#ff4e36" : sim.inBand ? "#ffe066" : "#ffba4a";
    ctx.fillStyle = statusCol;
    ctx.beginPath();
    ctx.arc(px + 28, py + ph - 25, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#e8dec8";
    ctx.font = "700 10px ui-monospace, Consolas, monospace";
    ctx.textAlign = "left";
    ctx.fillText(
      `L:${String(Math.round(leftVal)).padStart(2, "0")}  R:${String(Math.round(rightVal)).padStart(2, "0")}  Δh:${deltaH >= 0 ? "+" : ""}${deltaH}`,
      px + 40,
      py + ph - 21
    );
  }

  function drawDiegeticControls() {
    for (const [id, r] of Object.entries(CONTROLS)) {
      const active =
        (id === "intake" && input.intake) ||
        (id === "vent" && input.vent) ||
        (id === "damper" && input.damper && !sim.damperCooldown && sim.damperEnergy > 0) ||
        (id === "pour" && sim.pourAnim > 0.35);

      const ready = id === "pour" && sim.batchCharge >= 92;

      const grad = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
      if (active) {
        grad.addColorStop(0, id === "vent" ? "#2d4c66" : "#9c5e18");
        grad.addColorStop(1, "#1b1d22");
      } else {
        grad.addColorStop(0, ready ? "#5a461c" : "#282e38");
        grad.addColorStop(1, "#14171c");
      }

      ctx.fillStyle = grad;
      roundRect(ctx, r.x, r.y + (active ? 3 : 0), r.w, r.h - (active ? 3 : 0), 8);
      ctx.fill();

      ctx.strokeStyle = ready
        ? "#ffe066"
        : active
        ? "#ffba4a"
        : "rgba(197, 155, 67, 0.45)";
      ctx.lineWidth = ready || active ? 2.5 : 1.5;
      roundRect(ctx, r.x, r.y + (active ? 3 : 0), r.w, r.h - (active ? 3 : 0), 8);
      ctx.stroke();

      // Label
      ctx.fillStyle = active || ready ? "#fff2c2" : "#e9e0cc";
      ctx.font = "900 15px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(r.label, r.x + r.w / 2, r.y + 42 + (active ? 2 : 0));

      // Key badge
      ctx.fillStyle = "#c59b43";
      ctx.font = "700 11px ui-monospace, Consolas, monospace";
      ctx.fillText(`[${r.key}]`, r.x + r.w / 2, r.y + 66 + (active ? 2 : 0));

      // Extra mini meter for Damper energy & Pour charge
      if (id === "damper") {
        const mw = r.w - 30;
        const mx = r.x + 15;
        const my = r.y + 82;
        ctx.fillStyle = "#0d1014";
        ctx.fillRect(mx, my, mw, 10);
        ctx.fillStyle = sim.damperCooldown ? "#b84433" : "#6ab9ff";
        ctx.fillRect(mx + 1, my + 1, Math.max(0, (mw - 2) * (sim.damperEnergy / 100)), 8);
      } else if (id === "pour") {
        const mw = r.w - 36;
        const mx = r.x + 18;
        const my = r.y + 82;
        ctx.fillStyle = "#0d1014";
        ctx.fillRect(mx, my, mw, 10);
        ctx.fillStyle = sim.batchCharge >= 92 ? "#ffe066" : sim.batchCharge >= 45 ? "#ff9d2e" : "#5e574a";
        ctx.fillRect(mx + 1, my + 1, (mw - 2) * (sim.batchCharge / 100), 8);
      } else {
        // Valve icon indicator circle
        const vy = r.y + 88;
        ctx.fillStyle = active ? (id === "intake" ? "#ff942e" : "#78c6ff") : "#363c46";
        ctx.beginPath();
        ctx.arc(r.x + r.w / 2, vy, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawParticles() {
    for (const st of steams) {
      const a = Math.max(0, st.life / st.maxLife) * (st.dark ? 0.38 : 0.28);
      ctx.fillStyle = st.dark ? `rgba(45, 42, 40, ${a})` : `rgba(220, 224, 228, ${a})`;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const s of sparks) {
      const a = Math.max(0, s.life / s.maxLife);
      ctx.fillStyle = s.color;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawTopHUD() {
    // 1. Yield Score
    drawHUDPlate(20, 14, 148, 58, "YIELD SCORE", Math.floor(sim.score).toLocaleString(), "#ffe08a");

    // 2. Live Pressure readout + safe/unstable/danger indicator dot
    const pState = sim.pressureState || "SAFE";
    const pColor = pState === "DANGER" || pState === "CRITICAL" ? "#ff5c38" : pState === "UNSTABLE" ? "#ffbe4a" : "#6fe096";
    drawHUDPlate(178, 14, 128, 58, `PRESS · ${pState}`, `${Math.round(sim.pressure)} BAR`, pColor);

    // 3. Manometer Activation Count
    drawHUDPlate(316, 14, 114, 58, "ACTIVATIONS", `${sim.activations}`, "#e9e0cc");

    // 4. Combo & Heat
    drawHUDPlate(440, 14, 92, 58, `HEAT ${sim.heat}`, `x${sim.combo}`, sim.combo >= 3 ? "#ffe066" : "#ff9d42");

    // 5. Crucible Integrity + live Player Status tag
    const ix = 542;
    const iy = 14;
    const iw = 278;
    const ih = 58;
    ctx.fillStyle = "rgba(18, 21, 27, 0.92)";
    ctx.strokeStyle = sim.integrity < 35 ? "#e2432e" : "rgba(197, 155, 67, 0.55)";
    ctx.lineWidth = 2;
    roundRect(ctx, ix, iy, iw, ih, 5);
    ctx.fill();
    ctx.stroke();

    const opStatus =
      player.invuln > 0
        ? "HIT STUN"
        : input.damper && !sim.damperCooldown && sim.damperEnergy > 0
        ? "DAMPER ON"
        : sim.nearbyManometer
        ? "AT MANO"
        : "NOMINAL";
    const opColor =
      opStatus === "HIT STUN" ? "#ff5c38" : opStatus === "DAMPER ON" ? "#6ab9ff" : opStatus === "AT MANO" ? "#ffe066" : "#6fe096";

    ctx.fillStyle = "#a89d89";
    ctx.font = "700 9px 'Segoe UI', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("INTEGRITY", ix + 12, iy + 18);

    ctx.textAlign = "right";
    ctx.fillStyle = opColor;
    ctx.font = "800 9px ui-monospace, Consolas, monospace";
    ctx.fillText(`● OP: ${opStatus}  ${Math.ceil(sim.integrity)}%`, ix + iw - 12, iy + 18);

    const bx = ix + 12;
    const by = iy + 28;
    const bw = iw - 24;
    ctx.fillStyle = "#0b0d10";
    ctx.fillRect(bx, by, bw, 17);
    const col = sim.integrity > 60 ? "#d9a73e" : sim.integrity > 30 ? "#ff7d2a" : "#e2432e";
    ctx.fillStyle = col;
    ctx.fillRect(bx + 2, by + 2, Math.max(0, (bw - 4) * (sim.integrity / 100)), 13);
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.strokeRect(bx, by, bw, 17);

    // 6. Objective Progress Panel (clears corner SFX/RESET buttons at x >= 1105)
    const ox = 830;
    const oy = 14;
    const ow = 258;
    const oh = 58;
    const pourProg = Math.min(1, sim.pours / Math.max(1, sim.objTargetPours));
    const actProg = Math.min(1, sim.activations / Math.max(1, sim.objTargetActs));
    const totalProg = (pourProg + actProg) * 0.5;

    ctx.fillStyle = "rgba(18, 21, 27, 0.92)";
    ctx.strokeStyle = "rgba(197, 155, 67, 0.55)";
    ctx.lineWidth = 1.8;
    roundRect(ctx, ox, oy, ow, oh, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#e5be67";
    ctx.font = "700 9px 'Segoe UI', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`SHIFT GOAL T${sim.objTier}`, ox + 12, oy + 17);

    ctx.textAlign = "right";
    ctx.fillStyle = "#d9cfb8";
    ctx.font = "700 10px ui-monospace, Consolas, monospace";
    ctx.fillText(`POUR ${sim.pours}/${sim.objTargetPours} · ACT ${sim.activations}/${sim.objTargetActs}`, ox + ow - 12, oy + 17);

    const obx = ox + 12;
    const oby = oy + 28;
    const obw = ow - 24;
    ctx.fillStyle = "#0b0d10";
    ctx.fillRect(obx, oby, obw, 17);
    ctx.fillStyle = totalProg >= 1 ? "#ffe066" : "#6fe096";
    ctx.fillRect(obx + 2, oby + 2, (obw - 4) * totalProg, 13);
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.strokeRect(obx, oby, obw, 17);

    // Lower-left warning annunciator panel
    drawWarningIndicatorsPanel();

    // Linked Tank Pressure HUD Console (bottom-right deck beside controls)
    drawTankPressureHUD();
  }

  function drawWarningIndicatorsPanel() {
    const wx = 20;
    const wy = 545;
    const ww = 152;
    const wh = 112;

    ctx.fillStyle = "rgba(16, 19, 25, 0.94)";
    ctx.strokeStyle = sim.inDanger ? "#ff5c38" : "rgba(197, 155, 67, 0.52)";
    ctx.lineWidth = sim.inDanger ? 2.2 : 1.8;
    roundRect(ctx, wx, wy, ww, wh, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#e5be67";
    ctx.font = "800 9px 'Segoe UI', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("STATUS / ALERTS", wx + 12, wy + 18);

    const blink = Math.sin(sim.time * 12) > 0;
    const hazActive = steamVents.some((v) => v.phase !== "idle") || slagDrops.length > 0;
    const manoReady = sim.auxCooldown <= 0 || sim.masterCooldown <= 0;

    const leds = [
      {
        label: sim.pressure >= LIMITS.DANGER_HIGH ? "OVERPRESS!" : sim.pressure <= LIMITS.DANGER_LOW ? "LOW STALL!" : "PRESS OK",
        active: sim.inDanger ? blink : sim.pressureState === "UNSTABLE",
        col: sim.inDanger ? "#ff4e36" : sim.pressureState === "UNSTABLE" ? "#ffbe4a" : "#6fe096",
      },
      {
        label: hazActive ? "HAZARD LIVE" : "DECK CLEAR",
        active: hazActive ? blink : false,
        col: hazActive ? "#ff9d2e" : "#5e6a73",
      },
      {
        label: manoReady ? "MANO READY" : "COOLING...",
        active: manoReady,
        col: manoReady ? "#ffe066" : "#6c6454",
      },
    ];

    for (let i = 0; i < leds.length; i++) {
      const l = leds[i];
      const ly = wy + 34 + i * 25;
      ctx.fillStyle = "rgba(8, 10, 14, 0.85)";
      roundRect(ctx, wx + 10, ly - 8, ww - 20, 20, 4);
      ctx.fill();

      ctx.fillStyle = l.active || l.col === "#6fe096" ? l.col : "#2a2e36";
      ctx.beginPath();
      ctx.arc(wx + 22, ly + 2, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = l.active ? "#fff2c2" : "#bfb49f";
      ctx.font = "700 9px ui-monospace, Consolas, monospace";
      ctx.textAlign = "left";
      ctx.fillText(l.label, wx + 33, ly + 5);
    }
  }

  function drawTankPressureHUD() {
    const hx = 964;
    const hy = 545;
    const hw = 290;
    const hh = 112;

    ctx.fillStyle = "rgba(16, 19, 25, 0.94)";
    ctx.strokeStyle = "rgba(197, 155, 67, 0.58)";
    ctx.lineWidth = 2;
    roundRect(ctx, hx, hy, hw, hh, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#e5be67";
    ctx.font = "800 10px 'Segoe UI', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("LINKED TANK PRESSURES", hx + 14, hy + 18);
    // Color-coded pressure state tag in console header
    ctx.textAlign = "right";
    const stLabel = sim.pressureState || "SAFE";
    ctx.fillStyle = stLabel === "DANGER" || stLabel === "CRITICAL" ? "#ff5c38" : stLabel === "UNSTABLE" ? "#ffbe4a" : "#6fe096";
    ctx.font = "800 9px ui-monospace, Consolas, monospace";
    ctx.fillText(`● ${stLabel}`, hx + hw - 14, hy + 18);

    const colW = (hw - 36) / 2;
    const rowH = 38;
    for (let i = 0; i < tanks.length; i++) {
      const tk = tanks[i];
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cx = hx + 12 + col * (colW + 12);
      const cy = hy + 26 + row * (rowH + 6);
      const isHigh = tk.pressure >= 82;
      const isLow = tk.pressure <= 18;
      const pCol = isHigh ? "#ff5c38" : isLow ? "#6ab9ff" : "#ffca4a";

      ctx.fillStyle = "rgba(9, 11, 15, 0.85)";
      roundRect(ctx, cx, cy, colW, rowH, 4);
      ctx.fill();
      ctx.strokeStyle = isHigh ? "rgba(255, 92, 56, 0.7)" : isLow ? "rgba(106, 185, 255, 0.6)" : "rgba(197, 155, 67, 0.25)";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = "#cfc3ad";
      ctx.font = "700 9px ui-monospace, Consolas, monospace";
      ctx.textAlign = "left";
      ctx.fillText(`${tk.id} (${tk.source === "left" ? "L" : "R"})`, cx + 7, cy + 13);

      ctx.fillStyle = pCol;
      ctx.font = "800 11px ui-monospace, Consolas, monospace";
      ctx.textAlign = "right";
      ctx.fillText(`${Math.round(tk.pressure)} BAR`, cx + colW - 7, cy + 13);

      // Mini pressure bar
      const bx = cx + 7;
      const by = cy + 21;
      const bw = colW - 14;
      ctx.fillStyle = "#191d24";
      ctx.fillRect(bx, by, bw, 9);
      ctx.fillStyle = pCol;
      ctx.fillRect(bx + 1, by + 1, Math.max(0, (bw - 2) * (tk.pressure / 100)), 7);
    }
  }

  function drawHUDPlate(x, y, w, h, label, value, color) {
    ctx.fillStyle = "rgba(18, 21, 27, 0.9)";
    ctx.strokeStyle = "rgba(197, 155, 67, 0.52)";
    ctx.lineWidth = 1.8;
    roundRect(ctx, x, y, w, h, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#a89d89";
    ctx.font = "700 10px 'Segoe UI', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(label, x + 12, y + 19);

    ctx.fillStyle = color;
    ctx.font = "800 22px ui-monospace, Consolas, monospace";
    ctx.fillText(value, x + 12, y + 46);
  }

  function drawInteractionPrompts() {
    // Bottom single-line control & interaction instruction bar
    ctx.fillStyle = "rgba(10, 12, 16, 0.78)";
    roundRect(ctx, 130, 674, 1020, 30, 6);
    ctx.fill();
    ctx.strokeStyle = "rgba(197, 155, 67, 0.35)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = "#d9cfb8";
    ctx.font = "700 11px ui-monospace, Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillText(
      "A/D MOVE   •   W/S STOKE & VENT   •   E / CLICK ACTIVATE MANOMETER   •   DRAG SLAG COLUMNS   •   SPACE POUR   •   SHIFT DAMPER",
      W / 2,
      693
    );

    if (mode !== "playing") return;

    // Highlight and show prompt above nearby interactable manometer
    const showPrompt = (x, y, text, ready, color) => {
      const pulse = ready ? 0.8 + Math.sin(sim.time * 7) * 0.2 : 0.7;
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.fillStyle = "rgba(12, 14, 18, 0.92)";
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.8;
      roundRect(ctx, x - 86, y - 24, 172, 24, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = "800 10px ui-monospace, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText(text, x, y - 8);
      ctx.restore();
    };

    if (sim.nearbyManometer === "aux") {
      const ready = sim.auxCooldown <= 0;
      ctx.save();
      ctx.strokeStyle = ready ? "#ffe066" : "rgba(197, 155, 67, 0.45)";
      ctx.lineWidth = 3;
      roundRect(ctx, AUX_RECT.px - 2, AUX_RECT.py - 2, AUX_RECT.pw + 4, AUX_RECT.ph + 4, 10);
      ctx.stroke();
      ctx.restore();
      showPrompt(
        AUX_RECT.cx,
        AUX_RECT.py - 6,
        ready ? "[E] / CLICK • EQUALIZE" : `EQUALIZE IN ${sim.auxCooldown.toFixed(1)}s`,
        ready,
        ready ? "#ffe066" : "#a89d89"
      );
    } else if (sim.nearbyManometer === "master") {
      const ready = sim.masterCooldown <= 0;
      ctx.save();
      ctx.strokeStyle = ready ? "#ffe066" : "rgba(197, 155, 67, 0.45)";
      ctx.lineWidth = 3;
      roundRect(ctx, MANO_RECT.px - 2, MANO_RECT.py - 2, MANO_RECT.pw + 4, MANO_RECT.ph + 4, 14);
      ctx.stroke();
      ctx.restore();
      showPrompt(
        MANO_RECT.px + MANO_RECT.pw / 2,
        MANO_RECT.py - 6,
        ready ? "[E] / CLICK • CALIBRATE" : `CALIBRATE IN ${sim.masterCooldown.toFixed(1)}s`,
        ready,
        ready ? "#ffe066" : "#a89d89"
      );
    }
  }

  function drawBannerAndPopups() {
    // Persistent guided beginner coaching banner (Stage 1)
    if (mode === "playing" && sim.stage === 1 && sim.pressureState === "SAFE") {
      const guideText =
        sim.guideStep === 1
          ? "GUIDED 1/3: WALK RIGHT [D / →] TO THE SLAG MANOMETER  ▶"
          : sim.guideStep === 2
          ? "GUIDED 2/3: ACTIVATE SLAG MANOMETER  [E] OR CLICK IT"
          : "GUIDED 3/3: HOLD BAND & PRESS [SPACE] TO POUR BATCH";
      ctx.save();
      ctx.fillStyle = "rgba(12, 18, 16, 0.92)";
      ctx.strokeStyle = "#6fe096";
      ctx.lineWidth = 2;
      roundRect(ctx, 378, 86, 520, 34, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#b8ffd0";
      ctx.font = "800 12px ui-monospace, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText(guideText, 638, 108);
      ctx.restore();
    } else if (mode === "playing" && (sim.pressureState === "UNSTABLE" || sim.pressureState === "DANGER")) {
      const pulse = 0.65 + 0.35 * Math.sin(sim.time * (sim.inDanger ? 14 : 7));
      const isHigh = sim.pressure > 50;
      const msg = sim.inDanger
        ? isHigh
          ? `▲ DANGER: ${Math.round(sim.pressure)} BAR — VENT BEFORE ${LIMITS.CRITICAL_HIGH} BAR!`
          : `▼ DANGER: ${Math.round(sim.pressure)} BAR — STOKE ABOVE ${LIMITS.CRITICAL_LOW} BAR!`
        : `⚠ PRESSURE UNSTABLE (${Math.round(sim.pressure)} BAR) — STABILIZE`;
      const col = sim.inDanger ? "#ff4e36" : "#ffbe4a";

      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.fillStyle = "rgba(18, 10, 8, 0.88)";
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      roundRect(ctx, 412, 86, 452, 34, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.font = "900 12px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(msg, 638, 108);
      ctx.restore();
    } else if (sim.bannerTimer > 0 && mode === "playing") {
      const a = Math.min(1, sim.bannerTimer * 1.6);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = "rgba(10, 12, 16, 0.82)";
      ctx.strokeStyle = sim.bannerColor;
      ctx.lineWidth = 2;
      roundRect(ctx, 430, 88, 416, 34, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = sim.bannerColor;
      ctx.font = "800 13px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(sim.bannerText, 638, 110);
      ctx.restore();
    }

    for (const p of popups) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = "900 18px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.strokeStyle = "rgba(0,0,0,0.8)";
      ctx.lineWidth = 4;
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    }
  }

  function drawVignetteAndFlashes() {
    const vig = ctx.createRadialGradient(W / 2, H / 2, W * 0.28, W / 2, H / 2, W * 0.72);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(0,0,0,0.62)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    if (mode === "playing" && sim.inDanger) {
      const edgePulse = (0.14 + 0.14 * Math.sin(sim.time * 12));
      ctx.strokeStyle = `rgba(226, 67, 46, ${edgePulse + 0.18})`;
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, W - 10, H - 10);
    } else if (mode === "playing" && sim.pressureState === "UNSTABLE") {
      const edgePulse = (0.07 + 0.06 * Math.sin(sim.time * 6));
      ctx.strokeStyle = `rgba(255, 190, 74, ${edgePulse + 0.08})`;
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, W - 6, H - 6);
    }

    if (sim.hitFlash > 0) {
      ctx.fillStyle = `rgba(226, 67, 46, ${sim.hitFlash * 0.28})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (sim.goodFlash > 0) {
      ctx.fillStyle = `rgba(255, 224, 102, ${sim.goodFlash * 0.2})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function roundRect(context, x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  // Main RAF loop
  let lastTime = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  // Boot
  buildPatterns();
  resize();
  requestAnimationFrame(frame);
})();
