"use strict";

const GAME_LEVEL = {
  number: 1,
  name: "The First Distillation",
  initialState: {
    vesselLiquid: 0.82,
    heat: 0.12,
  },
  rules: {
    ambientTemperature: 22,
    safeFlaskTemperature: 60,
    warningFlaskTemperature: 70,
    criticalFlaskTemperature: 90,
    flaskCoolingRate: 0.045,
    heatPerLiquidUnit: 240,
    plasterDryingSeconds: 300,
  },
  objective: {
    targetSide: "elixir",
    targetLabel: "Elixir",
    targetPurity: 95,
    targetAmount: 0.12,
    basePurity: 90,
  },
};

const LEVEL_TWO = {
  number: 2,
  name: "Twin Distillation",
  rules: {
    ...GAME_LEVEL.rules,
    safeFlaskTemperature: 48,
    warningFlaskTemperature: 58,
    criticalFlaskTemperature: 74,
    flaskCoolingRate: 0.035,
    heatPerLiquidUnit: 300,
    plasterDryingSeconds: 180,
  },
  initialState: {
    vesselLiquid: 0.82,
    heat: 0.12,
  },
  routes: [
    {
      id: "solar",
      label: "SOLAR",
      x: 0.34,
      objective: { targetPurity: 95, targetAmount: 0.12, basePurity: 90 },
    },
    {
      id: "lunar",
      label: "LUNAR",
      x: 0.66,
      objective: { targetPurity: 97, targetAmount: 0.14, basePurity: 90 },
    },
  ],
};

let activeLevel = GAME_LEVEL;
const GAME_RULES = GAME_LEVEL.rules;

const SENTRY_RULES = {
  alertThreshold: 0.95,
  alertedSeconds: 4.5,
  hearingRadius: 0.78,
  noiseDuration: 0.7,
  steamNoiseIntensity: 1,
  steamNoiseInterval: 1.8,
  suspiciousSeconds: 2.8,
  valveNoiseIntensity: 0.82,
};

const LEVEL_TWO_STEALTH_RULES = {
  ...SENTRY_RULES,
  hearingRadius: 0.64,
  valveNoiseIntensity: 0.62,
  steamNoiseIntensity: 0.92,
};

function getActiveGameRules() {
  return activeLevel.number === 2 ? LEVEL_TWO.rules : GAME_RULES;
}

function getActiveSentryRules() {
  return activeLevel.number === 2 ? LEVEL_TWO_STEALTH_RULES : SENTRY_RULES;
}

class AudioManager {
  constructor() {
    this.context = null;
    this.masterGain = null;
    this.flowGain = null;
    this.heatGain = null;
    this.noiseBuffer = null;
    this.unlocked = false;
    this.supported = true;
    this.muted = false;
    this.volume = 0.32;
    this.volumeInput = null;
    this.muteButton = null;
    this.statusElement = null;
    this.unlockPromise = null;
    this.errorMessage = "";
    this.lastEventAt = new Map();
    this.lastSentryStates = new Map();
    this.lastLoopLevels = new Map();
    this.condensationElapsed = 0;
    this.footstepElapsed = 0;
    this.warningElapsed = 0;
  }

  bindControls(volumeInput, muteButton, statusElement) {
    this.volumeInput = volumeInput;
    this.muteButton = muteButton;
    this.statusElement = statusElement;
    this.supported = Boolean(window.AudioContext || window.webkitAudioContext);
    this.volume = Number(volumeInput.value) / 100;

    volumeInput.addEventListener("input", () => {
      this.setVolume(Number(volumeInput.value) / 100);
      this.unlock();
    });
    muteButton.addEventListener("click", () => this.toggleMute());
    this.updateControls();
  }

  updateControls() {
    if (!this.muteButton || !this.volumeInput || !this.statusElement) return;

    this.volumeInput.value = String(Math.round(this.volume * 100));
    this.muteButton.textContent = this.muted ? "Unmute audio" : "Mute audio";
    this.muteButton.setAttribute("aria-pressed", String(this.muted));
    if (!this.supported) {
      this.statusElement.textContent = "Audio unavailable in this browser; sounds are disabled.";
    } else if (this.errorMessage) {
      this.statusElement.textContent = this.errorMessage;
    } else if (!this.unlocked) {
      this.statusElement.textContent = "Audio starts after interaction";
    } else if (this.muted) {
      this.statusElement.textContent = "Audio muted";
    } else {
      this.statusElement.textContent = `Audio on · ${Math.round(this.volume * 100)}%`;
    }
  }

  setVolume(volume) {
    this.volume = Math.max(0, Math.min(1, volume));
    this.applyMasterVolume();
    this.updateControls();
  }

  toggleMute() {
    this.muted = !this.muted;
    this.applyMasterVolume();
    this.updateControls();
    if (!this.muted) this.unlock();
  }

  async unlock() {
    if (!this.supported) {
      this.updateControls();
      return false;
    }
    if (this.unlockPromise) return this.unlockPromise;

    this.unlockPromise = (async () => {
      try {
        if (!this.context) {
          const ContextConstructor = window.AudioContext || window.webkitAudioContext;
          if (!ContextConstructor) {
            this.supported = false;
            this.updateControls();
            return false;
          }
          this.createAudioGraph(ContextConstructor);
        }
        if (this.context.state !== "running") await this.context.resume();
        if (this.context.state !== "running") {
          throw new Error("The audio context did not enter the running state.");
        }
        this.unlocked = true;
        this.errorMessage = "";
        this.applyMasterVolume();
        this.updateControls();
        return true;
      } catch (error) {
        this.errorMessage = "Audio could not start; check browser permissions and try again.";
        console.error("Fresco Alembic audio could not start:", error);
        this.updateControls();
        return false;
      } finally {
        this.unlockPromise = null;
      }
    })();

    return this.unlockPromise;
  }

  createAudioGraph(ContextConstructor) {
    const context = new ContextConstructor();
    this.context = context;
    this.masterGain = context.createGain();
    this.masterGain.gain.value = 0;

    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -18;
    limiter.knee.value = 18;
    limiter.ratio.value = 10;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.25;
    this.masterGain.connect(limiter);
    limiter.connect(context.destination);

    this.noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const noiseSamples = this.noiseBuffer.getChannelData(0);
    let seed = 0xFAE5C0;
    for (let index = 0; index < noiseSamples.length; index += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      noiseSamples[index] = (seed / 0x100000000) * 2 - 1;
    }

    const noiseSource = context.createBufferSource();
    noiseSource.buffer = this.noiseBuffer;
    noiseSource.loop = true;

    const roomFilter = context.createBiquadFilter();
    roomFilter.type = "lowpass";
    roomFilter.frequency.value = 420;
    const roomGain = context.createGain();
    roomGain.gain.value = 0.018;
    noiseSource.connect(roomFilter);
    roomFilter.connect(roomGain);
    roomGain.connect(this.masterGain);

    const flowFilter = context.createBiquadFilter();
    flowFilter.type = "bandpass";
    flowFilter.frequency.value = 850;
    flowFilter.Q.value = 0.7;
    this.flowGain = context.createGain();
    this.flowGain.gain.value = 0;
    noiseSource.connect(flowFilter);
    flowFilter.connect(this.flowGain);
    this.flowGain.connect(this.masterGain);
    noiseSource.start();

    const roomTone = context.createOscillator();
    roomTone.type = "sine";
    roomTone.frequency.value = 110;
    const roomToneGain = context.createGain();
    roomToneGain.gain.value = 0.018;
    roomTone.connect(roomToneGain);
    roomToneGain.connect(this.masterGain);
    roomTone.start();

    this.heatOscillator = context.createOscillator();
    this.heatOscillator.type = "triangle";
    this.heatOscillator.frequency.value = 64;
    this.heatGain = context.createGain();
    this.heatGain.gain.value = 0;
    this.heatOscillator.connect(this.heatGain);
    this.heatGain.connect(this.masterGain);
    this.heatOscillator.start();
  }

  applyMasterVolume() {
    if (!this.context || !this.masterGain) return;
    const target = this.muted ? 0 : this.volume;
    this.masterGain.gain.setTargetAtTime(target, this.context.currentTime, 0.025);
  }

  canPlay() {
    return this.unlocked && !this.muted && this.context
      && this.context.state === "running" && this.masterGain;
  }

  allowEvent(name, cooldownSeconds) {
    if (!this.canPlay()) return false;
    const now = this.context.currentTime;
    const previous = this.lastEventAt.get(name);
    if (previous !== undefined && now - previous < cooldownSeconds) return false;
    this.lastEventAt.set(name, now);
    return true;
  }

  playTone(frequency, duration, level, type = "sine", endFrequency = frequency, delay = 0) {
    if (!this.canPlay()) return;

    const now = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const envelope = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (endFrequency !== frequency) {
      oscillator.frequency.exponentialRampToValueAtTime(endFrequency, now + duration);
    }
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(level, now + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(envelope);
    envelope.connect(this.masterGain);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
    };
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  playNoiseBurst(duration, frequency, level) {
    if (!this.canPlay()) return;

    const now = this.context.currentTime;
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const envelope = this.context.createGain();
    source.buffer = this.noiseBuffer;
    filter.type = "lowpass";
    filter.frequency.value = frequency;
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(level, now + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(this.masterGain);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      envelope.disconnect();
    };
    source.start(now);
    source.stop(now + duration + 0.02);
  }

  playValve(isOpen) {
    if (!this.allowEvent("valve", 0.045)) return;
    this.playTone(isOpen ? 310 : 235, 0.1, 0.12, "triangle", isOpen ? 470 : 175);
    this.playNoiseBurst(0.075, isOpen ? 1500 : 900, 0.055);
  }

  playCondensation() {
    if (!this.allowEvent("condensation", 0.55)) return;
    this.playTone(1040, 0.14, 0.055, "sine", 680);
  }

  playOverheat(critical) {
    if (!this.allowEvent("overheat", 0.35)) return;
    const frequency = critical ? 880 : 700;
    this.playTone(frequency, 0.13, 0.095, "sine", frequency * 0.84);
    this.playTone(frequency, 0.13, 0.095, "sine", frequency * 0.84, 0.18);
  }

  playFootstep() {
    if (!this.allowEvent("footstep", 0.22)) return;
    this.playTone(92, 0.11, 0.07, "sine", 58);
    this.playNoiseBurst(0.08, 180, 0.045);
  }

  playSentryAlert() {
    if (!this.allowEvent("sentry-alert", 0.8)) return;
    this.playTone(680, 0.2, 0.11, "triangle", 390);
    this.playTone(520, 0.18, 0.075, "sine", 340, 0.12);
  }

  playPurification() {
    if (!this.allowEvent("purification", 0.25)) return;
    this.playTone(660, 0.2, 0.085, "sine");
    this.playTone(880, 0.22, 0.075, "sine", 880, 0.12);
  }

  playVictory() {
    if (!this.canPlay()) return;
    [440, 554.37, 659.25].forEach((frequency, index) => {
      this.playTone(frequency, 0.48, 0.09, "sine", frequency, index * 0.12);
    });
  }

  playFailure() {
    if (!this.canPlay()) return;
    [420, 290, 190].forEach((frequency, index) => {
      this.playTone(frequency, 0.3, 0.09, "triangle", frequency * 0.82, index * 0.14);
    });
  }

  setLoopLevel(name, node, value) {
    if (!node) return;
    const previous = this.lastLoopLevels.get(name);
    if (previous !== undefined && Math.abs(previous - value) < 0.002) return;
    this.lastLoopLevels.set(name, value);
    node.gain.setTargetAtTime(value, this.context.currentTime, 0.16);
  }

  update(deltaTime) {
    if (!this.canPlay()) return;

    const active = gameSession.started && gameSession.status === "playing"
      && !gameSession.paused && !tutorialState.open;
    const routes = activeLevel.number === 2 ? apparatus.routes : null;
    const steamFlow = !active ? 0 : routes
      ? routes.reduce((total, route) => total + route.steamFlow, 0)
      : apparatus.steamFlow;
    const heat = !active ? 0 : routes
      ? routes.reduce((total, route) => total + route.heat, 0) / routes.length
      : apparatus.heat;
    const heating = active && (routes
      ? routes.some((route) => route.feedValve.open)
      : apparatus.valves.some((valve) => valve.id === "steam" && valve.open));

    this.setLoopLevel("flow", this.flowGain, Math.min(0.035, steamFlow * 1.15));
    this.setLoopLevel(
      "heat",
      this.heatGain,
      heat > 0.08 ? Math.min(0.018, heat * (heating ? 0.018 : 0.01)) : 0,
    );
    if (this.heatOscillator) {
      const frequency = heating ? 54 + heat * 62 : 82 - heat * 24;
      this.heatOscillator.frequency.setTargetAtTime(frequency, this.context.currentTime, 0.2);
    }

    if (active && steamFlow > 0.002) {
      this.condensationElapsed += deltaTime;
      if (this.condensationElapsed >= 0.85) {
        this.condensationElapsed = 0;
        this.playCondensation();
      }
    } else {
      this.condensationElapsed = 0;
    }

    const warningFlasks = active ? apparatus.flasks.filter((flask) => flask.warning) : [];
    if (warningFlasks.length > 0) {
      this.warningElapsed += deltaTime;
      const critical = warningFlasks.some(
        (flask) => flask.temperature >= getActiveGameRules().criticalFlaskTemperature,
      );
      if (this.warningElapsed >= (critical ? 0.7 : 1.15)) {
        this.warningElapsed = 0;
        this.playOverheat(critical);
      }
    } else {
      this.warningElapsed = 0;
    }

    const patrolling = active && sentries.some((sentry) => sentry.state === "patrol");
    if (patrolling) {
      this.footstepElapsed += deltaTime;
      if (this.footstepElapsed >= 0.52) {
        this.footstepElapsed = 0;
        this.playFootstep();
      }
    } else {
      this.footstepElapsed = 0;
    }

    let newAlert = false;
    for (const sentry of sentries) {
      const previousState = this.lastSentryStates.get(sentry.id);
      if (previousState && previousState !== "alerted" && sentry.state === "alerted") {
        newAlert = true;
      }
      this.lastSentryStates.set(sentry.id, sentry.state);
    }
    if (newAlert) this.playSentryAlert();
  }
}

const audioManager = new AudioManager();

const PURIFICATION_RULES = {
  ...GAME_LEVEL.objective,
  invalidPurity: 35,
};

const gameState = {
  status: "loading",
  elapsed: 0,
  frame: 0,
  width: 0,
  height: 0,
  pixelRatio: 1,
  pointer: { x: null, y: null },
  pulse: 0,
  lastFrameTime: null,
  sceneTransitionRemaining: 0,
  purificationBursts: [],
  outcomeEffect: null,
};

const apparatus = {
  vessel: { id: "heating-vessel", x: 0.5, y: 0.61, radiusX: 0.066, radiusY: 0.098 },
  chambers: [
    { id: "elixir-condenser", label: "ELIXIR CONDENSER", x: 0.5, y: 0.5, width: 0.09, height: 0.18, side: "elixir", condensate: 0, capacity: 0.44, purity: 0, liquidType: "empty" },
  ],
  flasks: [
    { id: "elixir-flask", label: "ELIXIR", x: 0.5, y: 0.77, side: "elixir", amount: 0, capacity: 0.62, temperature: GAME_RULES.ambientTemperature, warning: false, purity: 0, liquidType: "empty" },
  ],
  pipes: [
    { id: "steam-riser", kind: "feed", valveId: "steam", points: [[0.5, 0.455], [0.5, 0.355]], speed: 0.32, phase: 0, flowing: false },
    { id: "elixir-header", kind: "feed", valveId: "steam", points: [[0.5, 0.355], [0.5, 0.41]], speed: 0.24, phase: 0.32, flowing: false },
    { id: "elixir-drain", kind: "drain", side: "elixir", valveId: "elixir-outlet", points: [[0.5, 0.59], [0.5, 0.65], [0.5, 0.69]], speed: 0.3, phase: 0.12, flowing: false },
  ],
  valves: [
    { id: "steam", label: "STEAM FEED", x: 0.5, y: 0.355, open: false, angle: 0 },
    { id: "elixir-outlet", label: "ELIXIR OUTLET", x: 0.5, y: 0.65, open: false, angle: 0 },
  ],
  vesselLiquid: GAME_LEVEL.initialState.vesselLiquid,
  heat: GAME_LEVEL.initialState.heat,
  steamFlow: 0,
  hoveredValveId: null,
  routes: [],
};

const gameSession = {
  status: "ready",
  started: false,
  paused: true,
  plasterRemaining: GAME_RULES.plasterDryingSeconds,
  elapsedSeconds: 0,
  lastHudSecond: null,
  hudRefreshElapsed: 0,
  resultReason: "",
};

const tutorialState = {
  completed: false,
  open: false,
  wasPaused: false,
};

const menuState = {
  screen: "main-menu",
  settingsReturnScreen: "main-menu",
};

const purificationState = {
  progress: 0,
  purity: 0,
  status: "ready",
};

const progressionState = {
  level2Unlocked: false,
  level2Complete: false,
};

const sentries = [
  {
    id: "west",
    x: 0.33,
    y: 0.84,
    patrolMin: 0.315,
    patrolMax: 0.445,
    startX: 0.33,
    startPatrolMin: 0.315,
    startPatrolMax: 0.445,
    direction: 1,
    startDirection: 1,
    speed: 0.055,
    hearingRadius: SENTRY_RULES.hearingRadius,
    levelTwoPatrol: { startX: 0.445, patrolMin: 0.405, patrolMax: 0.49, direction: 1 },
    state: "idle",
    stateTimer: 0.8,
    initialIdleSeconds: 0.8,
    lastHeardNoiseId: 0,
    investigateX: null,
  },
  {
    id: "east",
    x: 0.67,
    y: 0.84,
    patrolMin: 0.555,
    patrolMax: 0.685,
    startX: 0.67,
    startPatrolMin: 0.555,
    startPatrolMax: 0.685,
    direction: -1,
    startDirection: -1,
    speed: 0.055,
    hearingRadius: SENTRY_RULES.hearingRadius,
    levelTwoPatrol: { startX: 0.555, patrolMin: 0.51, patrolMax: 0.595, direction: -1 },
    state: "idle",
    stateTimer: 1.25,
    initialIdleSeconds: 1.25,
    lastHeardNoiseId: 0,
    investigateX: null,
  },
];

const sentryNoiseState = {
  nextId: 0,
  activeNoise: null,
  steamNoiseElapsed: 0,
  steamNoiseRouteIndex: 0,
};

let canvas;
let context;
let statusElement;
let plasterTimerElement;
let gamePhaseElement;
let elixirTemperatureElement;
let purificationHudElement;
let purificationProgressElement;
let purificationAmountElement;
let purificationPurityElement;
let purificationTargetElement;
let levelIndicatorElement;
let objectiveElement;
let overheatingWarningElement;
let elixirFlaskLevelElement;
let elixirFlaskLevelReading;
let elixirCondenserLevelElement;
let steamValveStatusElement;
let elixirValveStatusElement;
let sentryAwarenessElement;
let singleRouteHudElement;
let dualRouteHudElement;
let dualRouteHudElements = {};
let pauseButton;
let resumeButton;
let tutorialButton;
let tutorialBackButton;
let tutorialCompleteButton;
let tutorialStatusElement;
let tutorialPanel;
let levelOneTutorialContent;
let levelTwoTutorialContent;
let pausePanel;
let resultsPanelElement;
let resultsEyebrowElement;
let resultsTitleElement;
let resultsSummaryElement;
let resultsPurityElement;
let resultsElapsedElement;
let resultsProgressionElement;
let retryButton;
let restartButton;
let continueButton;
let mainMenuPanel;
let levelSelectPanel;
let instructionsPanel;
let settingsPanel;
let gameControls;
let gameHud;
let menuPlayButton;
let menuLevelSelectButton;
let menuInstructionsButton;
let menuSettingsButton;
let levelOneStartButton;
let levelTwoStartButton;
let levelTwoStatusElement;
let levelSelectBackButton;
let instructionsLevelSelectButton;
let instructionsBackButton;
let settingsBackButton;
let settingsButton;
let pauseSettingsButton;
let pauseRestartButton;
let pauseMainMenuButton;
let resultsLevelSelectButton;
let resultsMainMenuButton;
let audioVolumeInput;
let audioMuteButton;
let audioStatusElement;
let resizeObserver;

function initializeGame() {
  canvas = document.getElementById("fresco-canvas");
  statusElement = document.getElementById("game-status");
  plasterTimerElement = document.getElementById("plaster-timer");
  gamePhaseElement = document.getElementById("game-phase");
  elixirTemperatureElement = document.getElementById("elixir-temperature");
  purificationHudElement = document.getElementById("purification-hud");
  purificationProgressElement = document.getElementById("purification-progress");
  purificationAmountElement = document.getElementById("purification-amount");
  purificationPurityElement = document.getElementById("purification-purity");
  purificationTargetElement = document.getElementById("purification-target");
  levelIndicatorElement = document.getElementById("level-indicator");
  objectiveElement = document.getElementById("current-objective");
  overheatingWarningElement = document.getElementById("overheating-warning");
  elixirFlaskLevelElement = document.getElementById("elixir-flask-fill");
  elixirFlaskLevelReading = document.getElementById("elixir-flask-level");
  elixirCondenserLevelElement = document.getElementById("elixir-condenser-level");
  steamValveStatusElement = document.getElementById("steam-valve-status");
  elixirValveStatusElement = document.getElementById("elixir-valve-status");
  sentryAwarenessElement = document.getElementById("sentry-awareness");
  singleRouteHudElement = document.getElementById("single-route-hud");
  dualRouteHudElement = document.getElementById("dual-route-hud");
  dualRouteHudElements = Object.fromEntries(LEVEL_TWO.routes.map((route) => {
    const prefix = route.id;
    return [route.id, {
      card: document.getElementById(`${prefix}-route-card`),
      inputLevel: document.getElementById(`${prefix}-input-level`),
      temperature: document.getElementById(`${prefix}-temperature`),
      condenserLevel: document.getElementById(`${prefix}-condenser-level`),
      flaskLevel: document.getElementById(`${prefix}-flask-level`),
      purity: document.getElementById(`${prefix}-purity`),
      target: document.getElementById(`${prefix}-target`),
      progress: document.getElementById(`${prefix}-progress`),
      feedValve: document.getElementById(`${prefix}-feed-status`),
      outletValve: document.getElementById(`${prefix}-outlet-status`),
    }];
  }));
  pauseButton = document.getElementById("pause-button");
  resumeButton = document.getElementById("resume-button");
  tutorialButton = document.getElementById("tutorial-button");
  tutorialBackButton = document.getElementById("tutorial-back-button");
  tutorialCompleteButton = document.getElementById("tutorial-complete");
  tutorialStatusElement = document.getElementById("tutorial-status");
  tutorialPanel = document.getElementById("tutorial-panel");
  levelOneTutorialContent = document.getElementById("tutorial-level-one");
  levelTwoTutorialContent = document.getElementById("tutorial-level-two");
  pausePanel = document.getElementById("pause-panel");
  resultsPanelElement = document.getElementById("results-panel");
  resultsEyebrowElement = document.getElementById("results-eyebrow");
  resultsTitleElement = document.getElementById("results-title");
  resultsSummaryElement = document.getElementById("results-summary");
  resultsPurityElement = document.getElementById("results-purity");
  resultsElapsedElement = document.getElementById("results-elapsed");
  resultsProgressionElement = document.getElementById("results-progression");
  retryButton = document.getElementById("retry-button");
  restartButton = document.getElementById("restart-button");
  continueButton = document.getElementById("continue-button");
  mainMenuPanel = document.getElementById("main-menu-panel");
  levelSelectPanel = document.getElementById("level-select-panel");
  instructionsPanel = document.getElementById("instructions-panel");
  settingsPanel = document.getElementById("settings-panel");
  gameControls = document.getElementById("game-controls");
  gameHud = document.querySelector(".game-hud");
  menuPlayButton = document.getElementById("menu-play-button");
  menuLevelSelectButton = document.getElementById("menu-level-select-button");
  menuInstructionsButton = document.getElementById("menu-instructions-button");
  menuSettingsButton = document.getElementById("menu-settings-button");
  levelOneStartButton = document.getElementById("level-one-start-button");
  levelTwoStartButton = document.getElementById("level-two-start-button");
  levelTwoStatusElement = document.getElementById("level-two-status");
  levelSelectBackButton = document.getElementById("level-select-back-button");
  instructionsLevelSelectButton = document.getElementById("instructions-level-select-button");
  instructionsBackButton = document.getElementById("instructions-back-button");
  settingsBackButton = document.getElementById("settings-back-button");
  settingsButton = document.getElementById("settings-button");
  pauseSettingsButton = document.getElementById("pause-settings-button");
  pauseRestartButton = document.getElementById("pause-restart-button");
  pauseMainMenuButton = document.getElementById("pause-main-menu-button");
  resultsLevelSelectButton = document.getElementById("results-level-select-button");
  resultsMainMenuButton = document.getElementById("results-main-menu-button");
  audioVolumeInput = document.getElementById("audio-volume");
  audioMuteButton = document.getElementById("audio-mute-button");
  audioStatusElement = document.getElementById("audio-status");

  if (!canvas || !statusElement || !plasterTimerElement || !gamePhaseElement
    || !elixirTemperatureElement || !purificationHudElement
    || !purificationProgressElement || !purificationAmountElement || !purificationPurityElement
    || !purificationTargetElement || !levelIndicatorElement || !objectiveElement
    || !overheatingWarningElement || !elixirFlaskLevelElement || !elixirFlaskLevelReading
    || !elixirCondenserLevelElement || !steamValveStatusElement || !elixirValveStatusElement
    || !sentryAwarenessElement || !singleRouteHudElement || !dualRouteHudElement
    || !Object.values(dualRouteHudElements).every((elements) => Object.values(elements).every(Boolean))
    || !pauseButton || !resumeButton || !tutorialButton
    || !tutorialBackButton || !tutorialCompleteButton || !tutorialStatusElement || !tutorialPanel
    || !levelOneTutorialContent || !levelTwoTutorialContent || !pausePanel
    || !resultsPanelElement || !resultsEyebrowElement || !resultsTitleElement
    || !resultsSummaryElement || !resultsPurityElement || !resultsElapsedElement
    || !resultsProgressionElement || !retryButton || !restartButton || !continueButton
    || !mainMenuPanel || !levelSelectPanel || !instructionsPanel || !settingsPanel
    || !gameControls || !gameHud || !menuPlayButton || !menuLevelSelectButton
    || !menuInstructionsButton || !menuSettingsButton || !levelOneStartButton
    || !levelTwoStartButton || !levelTwoStatusElement || !levelSelectBackButton
    || !instructionsLevelSelectButton || !instructionsBackButton || !settingsBackButton
    || !settingsButton || !pauseSettingsButton || !pauseRestartButton || !pauseMainMenuButton
    || !resultsLevelSelectButton || !resultsMainMenuButton
    || !audioVolumeInput || !audioMuteButton || !audioStatusElement) {
    throw new Error("A required game, HUD, or status element is missing.");
  }

  audioManager.bindControls(audioVolumeInput, audioMuteButton, audioStatusElement);
  context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Your browser could not create a 2D canvas context.");
  }

  window.addEventListener("resize", resizeCanvas);
  canvas.addEventListener("pointermove", handleInput);
  canvas.addEventListener("pointerleave", handleInput);
  canvas.addEventListener("pointerdown", handleInput);
  canvas.addEventListener("keydown", handleInput);
  window.addEventListener("keydown", handleGlobalKeyboardInput);
  pauseButton.addEventListener("click", togglePause);
  resumeButton.addEventListener("click", resumeGame);
  tutorialButton.addEventListener("click", openTutorial);
  tutorialBackButton.addEventListener("click", closeTutorial);
  tutorialCompleteButton.addEventListener("click", completeTutorial);
  retryButton.addEventListener("click", restartCurrentLevel);
  restartButton.addEventListener("click", restartCurrentLevel);
  continueButton.addEventListener("click", continueToLevelTwo);
  menuPlayButton.addEventListener("click", startLevelOneFromMenu);
  menuLevelSelectButton.addEventListener("click", openLevelSelection);
  menuInstructionsButton.addEventListener("click", openInstructions);
  menuSettingsButton.addEventListener("click", openSettings);
  levelOneStartButton.addEventListener("click", startLevelOneFromMenu);
  levelTwoStartButton.addEventListener("click", startLevelTwoFromMenu);
  levelSelectBackButton.addEventListener("click", returnToMainMenu);
  instructionsLevelSelectButton.addEventListener("click", openLevelSelection);
  instructionsBackButton.addEventListener("click", returnToMainMenu);
  settingsBackButton.addEventListener("click", closeSettings);
  settingsButton.addEventListener("click", openSettings);
  pauseSettingsButton.addEventListener("click", openSettings);
  pauseRestartButton.addEventListener("click", restartCurrentLevel);
  pauseMainMenuButton.addEventListener("click", returnToMainMenu);
  resultsLevelSelectButton.addEventListener("click", openLevelSelection);
  resultsMainMenuButton.addEventListener("click", returnToMainMenu);

  if ("ResizeObserver" in window) {
    resizeObserver = new ResizeObserver(resizeCanvas);
    resizeObserver.observe(canvas);
  }

  resizeCanvas();
  gameState.status = "ready";
  setMenuScreen("main-menu", false);
  updateControlUI();
  statusElement.textContent = getApparatusStatus();
  statusElement.dataset.state = "ready";
  updateHud();
  updateSentryHud();
  menuPlayButton.focus();
  requestAnimationFrame(gameLoop);
}

function resizeCanvas() {
  if (!canvas || !context) return;

  const bounds = canvas.getBoundingClientRect();
  if (bounds.width === 0 || bounds.height === 0) return;

  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  const backingWidth = Math.round(bounds.width * pixelRatio);
  const backingHeight = Math.round(bounds.height * pixelRatio);
  const sizeChanged = gameState.width !== bounds.width
    || gameState.height !== bounds.height
    || gameState.pixelRatio !== pixelRatio;
  const backingSizeChanged = canvas.width !== backingWidth || canvas.height !== backingHeight;
  if (!sizeChanged && !backingSizeChanged) return;

  gameState.width = bounds.width;
  gameState.height = bounds.height;
  gameState.pixelRatio = pixelRatio;
  if (canvas.width !== backingWidth) canvas.width = backingWidth;
  if (canvas.height !== backingHeight) canvas.height = backingHeight;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  renderGame();
}

function handleInput(event) {
  if (gameSession.status === "lost" || gameSession.status === "won"
    || gameSession.paused || tutorialState.open) {
    if (event.type === "keydown" && event.key.startsWith("Arrow")) event.preventDefault();
    return;
  }
  if (event.type === "keydown") {
    handleKeyboardInput(event);
    return;
  }

  const bounds = canvas.getBoundingClientRect();

  if (event.type === "pointerleave") {
    gameState.pointer.x = null;
    gameState.pointer.y = null;
    apparatus.hoveredValveId = null;
    canvas.style.cursor = "default";
    statusElement.textContent = getApparatusStatus();
    return;
  }

  gameState.pointer.x = event.clientX - bounds.left;
  gameState.pointer.y = event.clientY - bounds.top;
  const valve = getValveAt(gameState.pointer.x, gameState.pointer.y);
  apparatus.hoveredValveId = valve ? valve.id : null;
  canvas.style.cursor = valve ? "pointer" : "default";

  if (event.type === "pointerdown") {
    canvas.focus({ preventScroll: true });
    gameState.pulse = 1;
    if (valve) {
      toggleValve(valve);
    }
  } else if (valve) {
    statusElement.textContent = `${valve.label}: ${valve.open ? "open" : "closed"} · click to ${valve.open ? "close" : "open"}`;
  } else {
    statusElement.textContent = getApparatusStatus();
  }
}

function handleKeyboardInput(event) {
  if (gameSession.status === "lost" || gameSession.status === "won"
    || gameSession.paused || tutorialState.open) return;

  const currentIndex = apparatus.valves.findIndex((valve) => valve.id === apparatus.hoveredValveId);
  let nextIndex = currentIndex < 0 ? 0 : currentIndex;

  if (event.key === "ArrowRight" || event.key === "ArrowDown") {
    nextIndex = (nextIndex + 1) % apparatus.valves.length;
  } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
    nextIndex = (nextIndex - 1 + apparatus.valves.length) % apparatus.valves.length;
  } else if (event.key === "Enter" || event.key === " ") {
    const valve = apparatus.valves[nextIndex];
    apparatus.hoveredValveId = valve.id;
    toggleValve(valve);
  } else {
    return;
  }

  event.preventDefault();
  apparatus.hoveredValveId = apparatus.valves[nextIndex].id;
  if (event.key.startsWith("Arrow")) {
    const valve = apparatus.valves[nextIndex];
    statusElement.textContent = `${valve.label}: ${valve.open ? "open" : "closed"} · press Enter to ${valve.open ? "close" : "open"}`;
  }
}

function trapDialogFocus(event, dialog) {
  if (event.key !== "Tab") return;
  const focusable = Array.from(dialog.querySelectorAll(
    "button:not(:disabled):not([hidden]), input:not(:disabled):not([hidden])",
  ));
  if (focusable.length === 0) return;

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
    event.preventDefault();
    first.focus();
  }
}

function handleGlobalKeyboardInput(event) {
  if (menuState.screen === "settings") {
    if (event.key === "Escape") {
      event.preventDefault();
      closeSettings();
    } else {
      trapDialogFocus(event, settingsPanel);
    }
    return;
  }

  if (menuState.screen === "level-select" || menuState.screen === "instructions") {
    if (event.key === "Escape") {
      event.preventDefault();
      returnToMainMenu();
    } else {
      trapDialogFocus(event, menuState.screen === "level-select" ? levelSelectPanel : instructionsPanel);
    }
    return;
  }

  if (menuState.screen === "main-menu") {
    trapDialogFocus(event, mainMenuPanel);
    return;
  }

  if (menuState.screen === "tutorial") {
    if (event.key === "Escape") {
      event.preventDefault();
      closeTutorial();
    } else {
      trapDialogFocus(event, tutorialPanel);
    }
    return;
  }

  if (menuState.screen === "pause") {
    if (event.key === "Escape") {
      event.preventDefault();
      resumeGame();
    } else {
      trapDialogFocus(event, pausePanel);
    }
    return;
  }

  if (menuState.screen === "results") {
    if (event.key === "Escape") {
      event.preventDefault();
      returnToMainMenu();
    } else {
      trapDialogFocus(event, resultsPanelElement);
    }
    return;
  }

  if (event.repeat) return;

  const target = event.target;
  const isPauseControl = target === pauseButton || target === resumeButton;
  if (!isPauseControl && target instanceof Element
    && target.closest("button, input, select, textarea, a, [contenteditable='true'], [role='dialog']")) {
    return;
  }

  const key = event.key.toLowerCase();
  if (key !== "p" && key !== "escape") return;

  event.preventDefault();
  togglePause();
}

function updateControlUI() {
  const terminal = gameSession.status === "lost" || gameSession.status === "won";
  const gameControlsAvailable = menuState.screen === "game" || menuState.screen === "pause";
  pauseButton.textContent = gameSession.paused ? "Resume (P)" : "Pause (P)";
  pauseButton.setAttribute("aria-pressed", String(gameSession.paused));
  pauseButton.disabled = !gameControlsAvailable || tutorialState.open || terminal;
  tutorialButton.disabled = !gameControlsAvailable || tutorialState.open || terminal;
  settingsButton.disabled = !gameControlsAvailable || tutorialState.open || terminal;
  tutorialStatusElement.textContent = tutorialState.completed ? "Tutorial complete" : "Tutorial not complete";
  tutorialCompleteButton.textContent = activeLevel.number === 2
    ? "Enter the lanes"
    : tutorialState.completed ? "Continue experiment" : "Begin experiment";
  tutorialBackButton.textContent = menuState.tutorialReturnScreen === "level-select"
    ? "Back to level selection"
    : menuState.tutorialReturnScreen === "pause"
      ? "Back to pause menu"
      : menuState.tutorialReturnScreen === "game" ? "Close tutorial" : "Back to main menu";
}

function setMenuScreen(screen, focus = true) {
  menuState.screen = screen;
  const panels = {
    "main-menu": mainMenuPanel,
    "level-select": levelSelectPanel,
    instructions: instructionsPanel,
    settings: settingsPanel,
    tutorial: tutorialPanel,
    pause: pausePanel,
    results: resultsPanelElement,
  };
  for (const [panelName, panel] of Object.entries(panels)) {
    panel.hidden = panelName !== screen;
  }

  const menuOnly = ["main-menu", "level-select", "instructions", "settings"].includes(screen);
  gameHud.hidden = menuOnly;
  statusElement.hidden = menuOnly;
  gameControls.hidden = screen !== "game" && screen !== "pause";
  if (screen === "level-select") updateLevelSelection();
  if (screen === "settings") {
    settingsBackButton.textContent = menuState.settingsReturnScreen === "pause"
      ? "Return to pause menu" : "Back";
  }
  if (screen === "tutorial") updateControlUI();

  const panel = panels[screen];
  if (focus && panel) {
    const target = panel.querySelector(
      "button:not(:disabled):not([hidden]), input:not(:disabled):not([hidden])",
    );
    if (target) target.focus();
  }
}

function updateLevelSelection() {
  const unlocked = progressionState.level2Unlocked;
  levelTwoStartButton.disabled = !unlocked;
  levelTwoStartButton.textContent = !unlocked
    ? "Level 2 locked"
    : progressionState.level2Complete ? "Replay Level 2" : "Begin Level 2";
  levelTwoStatusElement.textContent = !unlocked
    ? "Locked · Complete Level 1 to unlock"
    : progressionState.level2Complete ? "Complete · Replay any time" : "Unlocked · Twin Distillation";
  levelTwoStatusElement.dataset.state = unlocked ? "unlocked" : "locked";
}

function openLevelSelection() {
  setMenuScreen("level-select");
}

function openInstructions() {
  setMenuScreen("instructions");
}

function openSettings() {
  if (menuState.screen === "tutorial" || menuState.screen === "results") return;
  if (menuState.screen === "game") {
    gameSession.paused = true;
    menuState.settingsReturnScreen = "pause";
    updateControlUI();
    updateHud();
  } else {
    menuState.settingsReturnScreen = menuState.screen;
  }
  setMenuScreen("settings");
}

function closeSettings() {
  const returnScreen = menuState.settingsReturnScreen;
  if (returnScreen === "pause") {
    gameSession.paused = true;
    setMenuScreen("pause");
    updateControlUI();
    updateHud();
    return;
  }
  setMenuScreen(returnScreen || "main-menu");
}

function returnToMainMenu() {
  gameSession.paused = true;
  tutorialState.open = false;
  tutorialState.wasPaused = false;
  setMenuScreen("main-menu");
  updateControlUI();
  updateHud();
}

function startLevelOneFromMenu() {
  const returnScreen = menuState.screen;
  activeLevel = GAME_LEVEL;
  restartLevelOne();
  openTutorial(returnScreen);
}

function startLevelTwoFromMenu() {
  if (!progressionState.level2Unlocked) return;
  activeLevel = LEVEL_TWO;
  restartLevelTwo("level-select");
}

function togglePause() {
  if ((menuState.screen !== "game" && menuState.screen !== "pause")
    || tutorialState.open || gameSession.status === "lost" || gameSession.status === "won") return;
  if (gameSession.paused) {
    resumeGame();
    return;
  }

  gameSession.paused = true;
  setMenuScreen("pause");
  updateControlUI();
  updateHud();
}

function resumeGame() {
  if (!gameSession.paused || tutorialState.open) return;
  gameSession.paused = false;
  setMenuScreen("game", false);
  gameState.lastFrameTime = null;
  updateControlUI();
  updateHud();
  canvas.focus({ preventScroll: true });
}

function openTutorial(returnScreen = menuState.screen) {
  if (tutorialState.open || gameSession.status === "lost" || gameSession.status === "won") return;
  menuState.tutorialReturnScreen = returnScreen;
  updateTutorialContent();
  tutorialState.wasPaused = gameSession.paused;
  tutorialState.open = true;
  gameSession.paused = true;
  setMenuScreen("tutorial");
  gameState.lastFrameTime = null;
  updateControlUI();
  updateHud();
  tutorialCompleteButton.focus();
}

function closeTutorial() {
  if (!tutorialState.open) return;
  const returnScreen = menuState.tutorialReturnScreen || "main-menu";
  tutorialState.open = false;
  tutorialState.wasPaused = false;
  gameSession.paused = returnScreen === "pause"
    || (returnScreen !== "game" && returnScreen !== "tutorial");
  setMenuScreen(returnScreen, false);
  gameState.lastFrameTime = null;
  updateControlUI();
  updateHud();
  if (returnScreen === "game") canvas.focus({ preventScroll: true });
}

function updateTutorialContent() {
  const levelTwo = activeLevel.number === 2;
  levelOneTutorialContent.hidden = levelTwo;
  levelTwoTutorialContent.hidden = !levelTwo;
  tutorialPanel.setAttribute(
    "aria-labelledby",
    levelTwo ? "tutorial-title-level-two" : "tutorial-title",
  );
}

function completeTutorial() {
  if (!tutorialState.open) return;
  audioManager.unlock();
  tutorialState.completed = true;
  tutorialState.open = false;
  gameSession.paused = tutorialState.wasPaused;
  setMenuScreen(gameSession.paused ? "pause" : "game", false);
  gameState.lastFrameTime = null;
  gameState.sceneTransitionRemaining = gameSession.paused ? 0 : 0.42;
  updateControlUI();
  updateHud();
  if (gameSession.paused) {
    resumeButton.focus();
  } else {
    canvas.focus({ preventScroll: true });
  }
}

function toggleValve(valve) {
  if (tutorialState.open || gameSession.paused
    || gameSession.status === "lost" || gameSession.status === "won") return;

  valve.open = !valve.open;
  audioManager.playValve(valve.open);
  emitNoise(
    valve.x * gameState.width,
    valve.y * gameState.height,
    getActiveSentryRules().valveNoiseIntensity,
  );
  if (!gameSession.started) {
    gameSession.started = true;
    gameSession.status = "playing";
    gameSession.lastHudSecond = null;
    gameSession.hudRefreshElapsed = 0;
  }
  statusElement.textContent = getApparatusStatus();
  updateHud();
}

function emitNoise(x, y, intensity) {
  sentryNoiseState.nextId += 1;
  sentryNoiseState.activeNoise = {
    id: sentryNoiseState.nextId,
    x,
    y,
    intensity,
    duration: SENTRY_RULES.noiseDuration,
    remaining: SENTRY_RULES.noiseDuration,
  };
}

function setSentryState(sentry, state, duration = 0) {
  sentry.state = state;
  sentry.stateTimer = duration;
}

function updateSentries(deltaTime) {
  const rules = getActiveSentryRules();
  const flowingRoutes = apparatus.routes.filter((route) => route.steamFlow > 0.002);
  const flowingRoute = flowingRoutes.length > 0
    ? flowingRoutes[sentryNoiseState.steamNoiseRouteIndex % flowingRoutes.length]
    : null;
  const steamFlowing = activeLevel.number === 2
    ? flowingRoutes.length > 0
    : apparatus.steamFlow > 0.002;
  if (steamFlowing) {
    sentryNoiseState.steamNoiseElapsed += deltaTime;
    if (sentryNoiseState.steamNoiseElapsed >= rules.steamNoiseInterval) {
      sentryNoiseState.steamNoiseElapsed = 0;
      const steamValve = flowingRoute
        ? flowingRoute.feedValve
        : apparatus.valves.find((valve) => valve.id === "steam");
      emitNoise(
        steamValve.x * gameState.width,
        steamValve.y * gameState.height,
        rules.steamNoiseIntensity,
      );
      if (activeLevel.number === 2) sentryNoiseState.steamNoiseRouteIndex += 1;
    }
  } else {
    sentryNoiseState.steamNoiseElapsed = 0;
    sentryNoiseState.steamNoiseRouteIndex = 0;
  }

  const noise = sentryNoiseState.activeNoise;
  if (noise) {
    for (const sentry of sentries) {
      if (sentry.lastHeardNoiseId === noise.id) continue;
      const dx = sentry.x * gameState.width - noise.x;
      const dy = sentry.y * gameState.height - noise.y;
      const radius = Math.min(gameState.width, gameState.height)
        * sentry.hearingRadius * noise.intensity;
      if (dx * dx + dy * dy > radius * radius) continue;

      sentry.lastHeardNoiseId = noise.id;
      sentry.investigateX = noise.x;
      if (sentry.state === "alerted") {
        sentry.stateTimer = rules.alertedSeconds;
      } else if (sentry.state === "suspicious" || noise.intensity >= rules.alertThreshold) {
        setSentryState(sentry, "alerted", rules.alertedSeconds);
      } else {
        setSentryState(sentry, "suspicious", rules.suspiciousSeconds);
      }
    }

    noise.remaining = Math.max(0, noise.remaining - deltaTime);
    if (noise.remaining === 0) sentryNoiseState.activeNoise = null;
  }

  for (const sentry of sentries) {
    if (sentry.state !== "patrol") {
      sentry.stateTimer = Math.max(0, sentry.stateTimer - deltaTime);
      if (sentry.stateTimer === 0) {
        setSentryState(sentry, "patrol");
        sentry.investigateX = null;
      }
    }

    if (sentry.state === "patrol") {
      sentry.x += sentry.direction * sentry.speed * gameState.height / gameState.width * deltaTime;
      if (sentry.x <= sentry.patrolMin) {
        sentry.x = sentry.patrolMin;
        sentry.direction = 1;
      } else if (sentry.x >= sentry.patrolMax) {
        sentry.x = sentry.patrolMax;
        sentry.direction = -1;
      }
    }
  }

  updateSentryHud();
}

function updateSentryHud() {
  if (!sentryAwarenessElement) return;

  const counts = sentries.reduce((result, sentry) => {
    result[sentry.state] += 1;
    return result;
  }, { idle: 0, patrol: 0, suspicious: 0, alerted: 0 });
  const summary = ["alerted", "suspicious", "patrol", "idle"]
    .filter((state) => counts[state] > 0)
    .map((state) => `${counts[state]} ${state === "patrol" ? "patrolling" : state}`)
    .join(" · ");
  const state = counts.alerted > 0
    ? "alerted"
    : counts.suspicious > 0
      ? "suspicious"
      : counts.idle > 0
        ? "idle"
        : "patrol";
  const label = `Sentries · ${summary}`;
  if (sentryAwarenessElement.textContent !== label) {
    sentryAwarenessElement.textContent = label;
    sentryAwarenessElement.dataset.state = state;
  }
}

function getValveAt(x, y) {
  const hitRadius = Math.max(21, Math.min(gameState.width, gameState.height) * 0.047);
  return apparatus.valves.find((valve) => {
    const dx = x - valve.x * gameState.width;
    const dy = y - valve.y * gameState.height;
    return dx * dx + dy * dy <= hitRadius * hitRadius;
  });
}

function getApparatusStatus() {
  if (activeLevel.number === 2) return getDualRouteApparatusStatus();

  const feed = apparatus.valves.find((valve) => valve.id === "steam");
  const outlet = apparatus.valves.find((valve) => valve.id === `${PURIFICATION_RULES.targetSide}-outlet`);
  const warmFlask = apparatus.flasks.find((flask) => flask.temperature >= GAME_RULES.warningFlaskTemperature);
  const targetName = PURIFICATION_RULES.targetLabel.toLowerCase();

  if (gameSession.status === "won") {
    return `Pure ${targetName} isolated · ${Math.round(purificationState.purity)}% purity`;
  }
  if (gameSession.status === "lost") {
    return `Experiment lost · ${gameSession.resultReason}`;
  }
  if (tutorialState.open) return "Tutorial · review the controls before beginning";
  if (gameSession.paused) return "Experiment paused · press P or Escape to resume";
  if (warmFlask) return `Warning · ${warmFlask.label} flask at ${Math.round(warmFlask.temperature)}°C`;
  if (feed.open && apparatus.vesselLiquid <= 0.001) {
    return "Reservoir empty · close steam feed to cool vessel";
  }
  if (feed.open && outlet.open) {
    const stream = purifyLiquid({
      heat: apparatus.heat,
      feedOpen: feed.open,
      targetOutletOpen: outlet.open,
    });
    return stream.type === "pure"
      ? `Collecting ${targetName} · ${stream.purity}% condensation purity`
      : `Warming vapor · ${stream.purity}% purity; keep both valves open`;
  }
  if (!feed.open && !outlet.open) return `Apparatus idle · open Steam and ${PURIFICATION_RULES.targetLabel} to begin`;
  if (!feed.open && outlet.open) {
    const chamber = apparatus.chambers.find((candidate) => candidate.side === PURIFICATION_RULES.targetSide);
    if (chamber.condensate > 0.001) return `Steam off · draining stored ${targetName}`;
    return `${PURIFICATION_RULES.targetLabel} outlet open · waiting for Steam`;
  }
  if (feed.open && !outlet.open) return `Steam heating · open the ${PURIFICATION_RULES.targetLabel} outlet to collect`;
  return "Steam feed open · heating vessel";
}

function getDualRouteApparatusStatus() {
  if (gameSession.status === "won") return "Both purification lanes complete.";
  if (gameSession.status === "lost") return `Experiment lost · ${gameSession.resultReason}`;
  if (tutorialState.open) return "Tutorial · review the controls before beginning";
  if (gameSession.paused) return "Experiment paused · press P or Escape to resume";

  return apparatus.routes.map((route) => {
    if (route.status === "complete") {
      return route.feedValve.open || route.outletValve.open
        ? `${route.label} target met · close valves to cool`
        : `${route.label} complete`;
    }
    if (route.feedValve.open && route.outletValve.open) {
      return `${route.label} ${route.purity >= route.objective.targetPurity ? "collecting" : "warming"}`;
    }
    if (route.feedValve.open) return `${route.label} heating`;
    if (route.outletValve.open) return `${route.label} waiting for feed`;
    return `${route.label} idle`;
  }).join(" · ");
}

function formatTime(seconds) {
  const totalSeconds = Math.ceil(Math.max(0, seconds));
  const minutes = Math.floor(totalSeconds / 60);
  const remainingSeconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${remainingSeconds}`;
}

function updateHud() {
  const rules = getActiveGameRules();
  plasterTimerElement.textContent = formatTime(gameSession.plasterRemaining);
  levelIndicatorElement.textContent = `Level ${activeLevel.number} · ${activeLevel.name}`;
  objectiveElement.textContent = getObjectiveMessage();
  gamePhaseElement.textContent = gameSession.status === "lost"
    ? "Failed"
    : gameSession.status === "won" ? "Complete"
      : tutorialState.open ? "Tutorial"
        : gameSession.paused ? "Paused" : gameSession.started ? "Running" : "Ready";
  const timer = plasterTimerElement.parentElement;
  timer.dataset.state = gameSession.started && gameSession.plasterRemaining <= 30 ? "warning" : "safe";

  const dualRoute = activeLevel.number === 2;
  singleRouteHudElement.hidden = dualRoute;
  dualRouteHudElement.hidden = !dualRoute;
  canvas.setAttribute("aria-label", dualRoute
    ? "Fresco Alembic Level 2. Operate the independent Solar and Lunar feed and outlet valves to collect pure elixirs."
    : "Fresco Alembic Level 1. Open Steam and Elixir to collect pure elixir; use the arrow keys and Enter to toggle valves. Valve noise attracts sentries patrolling the walkway.");
  if (dualRoute) {
    updateDualPurificationState();
    updateDualRouteHud();
  } else {
    updatePurificationState();
    const purificationPercent = Math.round(purificationState.progress * 100);
    purificationProgressElement.value = purificationPercent;
    purificationProgressElement.textContent = `${purificationPercent}%`;
    purificationAmountElement.textContent = `${purificationPercent}% collected`;
    purificationPurityElement.textContent = `${Math.round(purificationState.purity)}% purity`;
    purificationTargetElement.textContent = `Target: ${PURIFICATION_RULES.targetLabel} · ${PURIFICATION_RULES.targetPurity}% · ${PURIFICATION_RULES.targetAmount.toFixed(2)} units`;
    purificationHudElement.dataset.state = purificationState.status;

    for (const flask of apparatus.flasks) {
      const chamber = apparatus.chambers.find((candidate) => candidate.side === flask.side);
      elixirTemperatureElement.textContent = `${flask.label} ${Math.round(flask.temperature)}°C`;
      elixirTemperatureElement.dataset.state = flask.temperature >= rules.criticalFlaskTemperature
        ? "critical"
        : flask.temperature >= rules.warningFlaskTemperature ? "warning" : "safe";
      const fillPercent = getCapacityPercent(flask.amount, flask.capacity);
      elixirFlaskLevelElement.value = fillPercent;
      elixirFlaskLevelElement.textContent = `${fillPercent}%`;
      elixirFlaskLevelReading.textContent = `${fillPercent}%`;
      elixirCondenserLevelElement.textContent = `${getCapacityPercent(chamber.condensate, chamber.capacity)}%`;
    }

    for (const [valveId, element] of [
      ["steam", steamValveStatusElement],
      [`${PURIFICATION_RULES.targetSide}-outlet`, elixirValveStatusElement],
    ]) {
      const valve = apparatus.valves.find((candidate) => candidate.id === valveId);
      element.textContent = `${valve.label} · ${valve.open ? "OPEN" : "CLOSED"}`;
      element.dataset.state = valve.open ? "open" : "closed";
    }
  }

  const warmFlask = apparatus.flasks.find(
    (flask) => flask.temperature >= rules.warningFlaskTemperature,
  );
  overheatingWarningElement.hidden = !warmFlask;
  if (warmFlask) {
    const critical = warmFlask.temperature >= rules.criticalFlaskTemperature;
    overheatingWarningElement.textContent = `${critical ? "CRITICAL HEAT" : "OVERHEATING WARNING"} · ${warmFlask.label} FLASK`;
    overheatingWarningElement.dataset.state = critical ? "critical" : "warning";
  } else {
    overheatingWarningElement.textContent = "";
    overheatingWarningElement.dataset.state = "safe";
  }

  statusElement.textContent = getApparatusStatus();
  updateControlUI();
}

function updateDualRouteHud() {
  const rules = getActiveGameRules();
  for (const route of apparatus.routes) {
    const elements = dualRouteHudElements[route.id];
    const temperature = Math.round(route.flask.temperature);
    const fillPercent = getCapacityPercent(route.flask.amount, route.flask.capacity);
    const condenserPercent = getCapacityPercent(route.chamber.condensate, route.chamber.capacity);
    const progressPercent = Math.round(route.progress * 100);
    const temperatureState = temperature >= rules.criticalFlaskTemperature
      ? "critical"
      : temperature >= rules.warningFlaskTemperature ? "warning" : "safe";

    elements.card.dataset.state = route.status;
    elements.card.setAttribute("aria-label", `${route.label} route · ${route.status}`);
    elements.inputLevel.textContent = `${getCapacityPercent(route.vesselLiquid, route.initialVesselLiquid)}%`;
    elements.temperature.textContent = `${temperature}°C`;
    elements.temperature.dataset.state = temperatureState;
    elements.condenserLevel.textContent = `${condenserPercent}%`;
    elements.flaskLevel.textContent = `${fillPercent}%`;
    elements.purity.textContent = `${Math.round(route.purity)}%`;
    elements.target.textContent = `${route.objective.targetAmount.toFixed(2)} units · ${route.objective.targetPurity}%`;
    elements.progress.value = progressPercent;
    elements.progress.textContent = `${progressPercent}%`;

    for (const [valve, element] of [
      [route.feedValve, elements.feedValve],
      [route.outletValve, elements.outletValve],
    ]) {
      element.textContent = `${valve.id.endsWith("feed") ? "Feed" : "Outlet"} · ${valve.open ? "OPEN" : "CLOSED"}`;
      element.dataset.state = valve.open ? "open" : "closed";
    }
  }
}

function getObjectiveMessage() {
  if (gameSession.status === "won") {
    return activeLevel.number === 2
      ? "Objective complete · Both pure elixirs isolated."
      : "Objective complete · Pure elixir isolated.";
  }
  if (gameSession.status === "lost") return "Objective failed · See the experiment result.";
  if (tutorialState.open) {
    return activeLevel.number === 2
      ? "Twin Distillation · Review the lane targets, heat limits, and sentry routes."
      : `Guided challenge · Open Steam, then the ${PURIFICATION_RULES.targetLabel} outlet.`;
  }
  if (gameSession.paused) return "Objective paused · Resume when ready.";
  if (activeLevel.number === 2) {
    const targets = apparatus.routes.map((route) => (
      `${route.label} ${route.objective.targetAmount.toFixed(2)} units at ${route.objective.targetPurity}%`
    )).join(" · ");
    return `Dual objective · ${targets} before the shared plaster deadline.`;
  }

  const targetFlask = apparatus.flasks.find((flask) => flask.side === PURIFICATION_RULES.targetSide);
  const remaining = Math.max(0, PURIFICATION_RULES.targetAmount - targetFlask.amount);
  const feed = apparatus.valves.find((valve) => valve.id === "steam");
  const outlet = apparatus.valves.find((valve) => valve.id === `${PURIFICATION_RULES.targetSide}-outlet`);
  const targetName = PURIFICATION_RULES.targetLabel.toLowerCase();
  if (!feed.open) return "Step 1 · Open Steam to warm the alembic.";
  if (!outlet.open) return `Step 2 · Open the ${PURIFICATION_RULES.targetLabel} outlet to begin collection.`;

  const stream = purifyLiquid({
    heat: apparatus.heat,
    feedOpen: feed.open,
    targetOutletOpen: outlet.open,
  });
  if (stream.purity < PURIFICATION_RULES.targetPurity) {
    return `Step 3 · Keep both valves open until vapor reaches ${PURIFICATION_RULES.targetPurity}% purity.`;
  }
  return `Step 4 · Collect ${remaining.toFixed(2)} units of ${targetName} at ${PURIFICATION_RULES.targetPurity}% purity.`;
}

function getCapacityPercent(amount, capacity) {
  return Math.round(Math.max(0, Math.min(1, amount / capacity)) * 100);
}

function updatePurificationState() {
  if (activeLevel.number === 2) {
    updateDualPurificationState();
    return;
  }

  const targetFlask = apparatus.flasks.find((flask) => flask.side === PURIFICATION_RULES.targetSide);
  const feed = apparatus.valves.find((valve) => valve.id === "steam");
  const targetOutlet = apparatus.valves.find((valve) => valve.id === `${PURIFICATION_RULES.targetSide}-outlet`);

  purificationState.progress = Math.min(1, targetFlask.amount / PURIFICATION_RULES.targetAmount);
  if (targetFlask.amount > 0) {
    purificationState.purity = targetFlask.purity;
  } else if (feed.open && targetOutlet.open) {
    purificationState.purity = purifyLiquid({
      heat: apparatus.heat,
      feedOpen: feed.open,
      targetOutletOpen: targetOutlet.open,
    }).purity;
  } else {
    purificationState.purity = 0;
  }

  if (gameSession.status === "won") {
    purificationState.status = "complete";
  } else if (feed.open && targetOutlet.open) {
    purificationState.status = purificationState.purity >= PURIFICATION_RULES.targetPurity
      ? "isolating" : "warming";
  } else if (targetFlask.amount > 0) {
    purificationState.status = "collecting";
  } else {
    purificationState.status = "ready";
  }
}

function updateDualPurificationState() {
  for (const route of apparatus.routes) {
    const wasComplete = route.status === "complete";
    const stream = purifyLiquid({
      heat: route.heat,
      feedOpen: route.feedValve.open,
      targetOutletOpen: route.outletValve.open,
      targetPurity: route.objective.targetPurity,
      basePurity: route.objective.basePurity,
    });
    route.progress = Math.min(1, route.flask.amount / route.objective.targetAmount);
    route.purity = route.flask.amount > 0
      ? route.flask.purity
      : route.feedValve.open && route.outletValve.open ? stream.purity : 0;
    route.status = route.flask.amount >= route.objective.targetAmount
      && route.flask.purity >= route.objective.targetPurity
      ? "complete"
      : route.feedValve.open && route.outletValve.open
        ? route.purity >= route.objective.targetPurity ? "isolating" : "warming"
        : route.flask.amount > 0 ? "collecting" : "ready";
    if (!wasComplete && route.status === "complete") {
      audioManager.playPurification();
      if (gameState.purificationBursts.length >= 4) gameState.purificationBursts.shift();
      gameState.purificationBursts.push({
        x: route.flask.x,
        y: route.flask.y,
        startedAt: gameState.elapsed,
      });
    }
  }

  purificationState.progress = apparatus.routes.reduce(
    (total, route) => total + route.progress,
    0,
  ) / apparatus.routes.length;
  purificationState.purity = apparatus.routes.reduce(
    (total, route) => total + route.purity,
    0,
  ) / apparatus.routes.length;
  purificationState.status = gameSession.status === "won"
    ? "complete"
    : apparatus.routes.every((route) => route.status === "complete")
      ? "complete"
      : apparatus.routes.some((route) => route.status === "isolating")
        ? "isolating"
        : apparatus.routes.some((route) => route.status === "warming")
          ? "warming"
          : apparatus.routes.some((route) => route.status === "collecting")
            ? "collecting"
            : "ready";
}

function purifyLiquid({
  heat,
  feedOpen,
  targetOutletOpen,
  targetPurity = PURIFICATION_RULES.targetPurity,
  basePurity = PURIFICATION_RULES.basePurity,
  invalidPurity = PURIFICATION_RULES.invalidPurity,
}) {
  const isolated = feedOpen && targetOutletOpen;
  const boundedHeat = Math.max(0, Math.min(1, heat));
  const purity = isolated
    ? Math.round(basePurity + boundedHeat * (100 - basePurity))
    : invalidPurity;

  return {
    type: purity >= targetPurity ? "pure" : "impure",
    purity,
  };
}

function addLiquid(container, incomingAmount, incomingPurity, targetPurity = PURIFICATION_RULES.targetPurity) {
  const amountKey = container.condensate === undefined ? "amount" : "condensate";
  const currentAmount = container[amountKey];
  const acceptedAmount = Math.min(incomingAmount, container.capacity - currentAmount);
  if (acceptedAmount <= 0) return 0;

  const combinedAmount = currentAmount + acceptedAmount;
  container.purity = currentAmount > 0
    ? (container.purity * currentAmount + incomingPurity * acceptedAmount) / combinedAmount
    : incomingPurity;
  container[amountKey] = combinedAmount;
  container.liquidType = container.purity >= targetPurity ? "pure" : "impure";
  return acceptedAmount;
}

function triggerGameOver(reason) {
  if (gameSession.status === "lost" || gameSession.status === "won") return;

  audioManager.playFailure();
  gameSession.status = "lost";
  gameSession.resultReason = reason;
  gameState.outcomeEffect = { type: "failure", startedAt: gameState.elapsed };
  statusElement.textContent = `Experiment lost · ${reason}`;
  statusElement.dataset.state = "error";
  canvas.style.cursor = "default";
  for (const valve of apparatus.valves) valve.open = false;
  for (const pipe of apparatus.pipes) pipe.flowing = false;
  updateHud();
  showResults();
}

function triggerPurificationSuccess() {
  if (gameSession.status === "won" || gameSession.status === "lost") return;
  if (activeLevel.number === 2
    && !apparatus.routes.every((route) => route.status === "complete")) return;

  audioManager.playPurification();
  audioManager.playVictory();
  gameSession.status = "won";
  gameState.outcomeEffect = { type: "success", startedAt: gameState.elapsed };
  if (activeLevel.number === 1) {
    progressionState.level2Unlocked = true;
  } else {
    progressionState.level2Complete = true;
  }
  for (const valve of apparatus.valves) valve.open = false;
  for (const pipe of apparatus.pipes) pipe.flowing = false;
  statusElement.textContent = activeLevel.number === 1
    ? `Pure elixir isolated · ${Math.round(purificationState.purity)}% purity`
    : `Both lanes complete · ${Math.round(purificationState.purity)}% average purity`;
  statusElement.dataset.state = "success";
  canvas.style.cursor = "default";
  updateHud();
  showResults();
}

function showResults() {
  const victory = gameSession.status === "won";
  const levelLabel = `Level ${activeLevel.number}`;
  resultsPanelElement.dataset.state = victory ? "victory" : "failure";
  resultsEyebrowElement.textContent = victory ? "Experiment complete" : "Experiment ended";
  resultsTitleElement.textContent = victory ? `${levelLabel} complete` : "Experiment failed";
  resultsSummaryElement.textContent = victory
    ? activeLevel.number === 1
      ? "Pure elixir isolated. Your Level 1 challenge is complete."
      : "Both pure elixirs isolated. Your Level 2 challenge is complete."
    : gameSession.resultReason;
  resultsPurityElement.textContent = `${Math.round(purificationState.purity)}%`;
  resultsElapsedElement.textContent = formatElapsedTime(gameSession.elapsedSeconds);
  resultsProgressionElement.hidden = !progressionState.level2Unlocked;
  resultsProgressionElement.textContent = progressionState.level2Unlocked
    ? activeLevel.number === 1
      ? "Level 2 unlocked · Twin Distillation is ready."
      : progressionState.level2Complete
        ? "Both Level 2 routes complete."
        : "Level 2 is unlocked · Retry to attempt both lanes again."
    : "";
  retryButton.hidden = victory;
  restartButton.hidden = !victory;
  retryButton.textContent = `Retry ${levelLabel}`;
  restartButton.textContent = `Restart ${levelLabel}`;
  continueButton.hidden = !(victory && activeLevel.number === 1 && progressionState.level2Unlocked);
  setMenuScreen("results");
}

function continueToLevelTwo() {
  if (!progressionState.level2Unlocked || activeLevel.number !== 1) return;
  activeLevel = LEVEL_TWO;
  restartLevelTwo("level-select");
}

function restartCurrentLevel() {
  if (activeLevel.number === 2) {
    restartLevelTwo(menuState.screen === "pause" ? "pause" : "level-select");
  } else {
    restartLevelOne();
  }
}

function configureLevelTwoNetwork() {
  const routes = LEVEL_TWO.routes.map((definition) => {
    const vessel = {
      id: `${definition.id}-vessel`,
      x: definition.x,
      y: 0.61,
      radiusX: 0.052,
      radiusY: 0.081,
    };
    const feedValve = {
      id: `${definition.id}-feed`,
      label: `${definition.label} FEED`,
      x: definition.x,
      y: 0.355,
      open: false,
      angle: 0,
    };
    const outletValve = {
      id: `${definition.id}-outlet`,
      label: `${definition.label} OUTLET`,
      x: definition.x,
      y: 0.65,
      open: false,
      angle: 0,
    };
    const chamber = {
      id: `${definition.id}-condenser`,
      label: `${definition.label} CONDENSER`,
      x: definition.x,
      y: 0.48,
      width: 0.078,
      height: 0.15,
      side: definition.id,
      condensate: 0,
      capacity: 0.4,
      purity: 0,
      liquidType: "empty",
      steamFlow: 0,
    };
    const flask = {
      id: `${definition.id}-flask`,
      label: definition.label,
      x: definition.x,
      y: 0.77,
      side: definition.id,
      amount: 0,
      capacity: 0.62,
      temperature: LEVEL_TWO.rules.ambientTemperature,
      warning: false,
      purity: 0,
      liquidType: "empty",
    };
    const pipes = [
      {
        id: `${definition.id}-steam-riser`,
        kind: "feed",
        valveId: feedValve.id,
        points: [[definition.x, 0.52], [definition.x, 0.355]],
        speed: 0.32,
        phase: 0,
        flowing: false,
      },
      {
        id: `${definition.id}-steam-header`,
        kind: "feed",
        valveId: feedValve.id,
        points: [[definition.x, 0.355], [definition.x, 0.405]],
        speed: 0.24,
        phase: 0.32,
        flowing: false,
      },
      {
        id: `${definition.id}-drain`,
        kind: "drain",
        side: definition.id,
        valveId: outletValve.id,
        points: [[definition.x, 0.555], [definition.x, 0.605], [definition.x, 0.65], [definition.x, 0.69]],
        speed: 0.3,
        phase: 0.12,
        flowing: false,
      },
    ];

    return {
      id: definition.id,
      label: definition.label,
      vessel,
      feedValve,
      outletValve,
      chamber,
      flask,
      pipes,
      objective: definition.objective,
      initialVesselLiquid: LEVEL_TWO.initialState.vesselLiquid,
      vesselLiquid: LEVEL_TWO.initialState.vesselLiquid,
      heat: LEVEL_TWO.initialState.heat,
      steamFlow: 0,
      purity: 0,
      progress: 0,
      status: "ready",
    };
  });

  apparatus.routes = routes;
  apparatus.chambers = routes.map((route) => route.chamber);
  apparatus.flasks = routes.map((route) => route.flask);
  apparatus.valves = routes.flatMap((route) => [route.feedValve, route.outletValve]);
  apparatus.pipes = routes.flatMap((route) => route.pipes);
  apparatus.vesselLiquid = 0;
  apparatus.heat = 0;
  apparatus.steamFlow = 0;
  apparatus.hoveredValveId = null;
}

function restartLevelTwo(tutorialReturnScreen = menuState.screen) {
  configureLevelTwoNetwork();

  gameSession.status = "ready";
  gameSession.started = false;
  gameSession.paused = false;
  gameSession.plasterRemaining = getActiveGameRules().plasterDryingSeconds;
  gameSession.elapsedSeconds = 0;
  gameSession.lastHudSecond = null;
  gameSession.hudRefreshElapsed = 0;
  gameSession.resultReason = "";

  gameState.status = "ready";
  gameState.elapsed = 0;
  gameState.frame = 0;
  gameState.pulse = 0;
  gameState.pointer.x = null;
  gameState.pointer.y = null;
  gameState.lastFrameTime = null;
  gameState.sceneTransitionRemaining = 0;
  gameState.purificationBursts = [];
  gameState.outcomeEffect = null;

  purificationState.progress = 0;
  purificationState.purity = 0;
  purificationState.status = "ready";
  tutorialState.open = true;
  tutorialState.wasPaused = false;
  menuState.tutorialReturnScreen = tutorialReturnScreen;
  resetSentries();

  updateTutorialContent();
  setMenuScreen("tutorial", false);
  canvas.style.cursor = "default";
  statusElement.dataset.state = "ready";
  statusElement.textContent = getApparatusStatus();
  updateControlUI();
  updateHud();
  renderGame();
  tutorialCompleteButton.focus();
}

function formatElapsedTime(seconds) {
  const totalSeconds = Math.floor(Math.max(0, seconds));
  const minutes = Math.floor(totalSeconds / 60);
  const remainingSeconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${remainingSeconds}`;
}

function configureLevelOneNetwork() {
  const chamber = {
    id: "elixir-condenser",
    label: "ELIXIR CONDENSER",
    x: 0.5,
    y: 0.5,
    width: 0.09,
    height: 0.18,
    side: "elixir",
    condensate: 0,
    capacity: 0.44,
    purity: 0,
    liquidType: "empty",
  };
  const flask = {
    id: "elixir-flask",
    label: "ELIXIR",
    x: 0.5,
    y: 0.77,
    side: "elixir",
    amount: 0,
    capacity: 0.62,
    temperature: GAME_LEVEL.rules.ambientTemperature,
    warning: false,
    purity: 0,
    liquidType: "empty",
  };

  apparatus.vessel = { id: "heating-vessel", x: 0.5, y: 0.61, radiusX: 0.066, radiusY: 0.098 };
  apparatus.chambers = [chamber];
  apparatus.flasks = [flask];
  apparatus.pipes = [
    { id: "steam-riser", kind: "feed", valveId: "steam", points: [[0.5, 0.455], [0.5, 0.355]], speed: 0.32, phase: 0, flowing: false },
    { id: "elixir-header", kind: "feed", valveId: "steam", points: [[0.5, 0.355], [0.5, 0.41]], speed: 0.24, phase: 0.32, flowing: false },
    { id: "elixir-drain", kind: "drain", side: "elixir", valveId: "elixir-outlet", points: [[0.5, 0.59], [0.5, 0.65], [0.5, 0.69]], speed: 0.3, phase: 0.12, flowing: false },
  ];
  apparatus.valves = [
    { id: "steam", label: "STEAM FEED", x: 0.5, y: 0.355, open: false, angle: 0 },
    { id: "elixir-outlet", label: "ELIXIR OUTLET", x: 0.5, y: 0.65, open: false, angle: 0 },
  ];
  apparatus.routes = [];
  apparatus.vesselLiquid = GAME_LEVEL.initialState.vesselLiquid;
  apparatus.heat = GAME_LEVEL.initialState.heat;
  apparatus.steamFlow = 0;
  apparatus.hoveredValveId = null;
}

function restartLevelOne() {
  configureLevelOneNetwork();
  gameSession.status = "ready";
  gameSession.started = false;
  gameSession.paused = false;
  gameSession.plasterRemaining = GAME_RULES.plasterDryingSeconds;
  gameSession.elapsedSeconds = 0;
  gameSession.lastHudSecond = null;
  gameSession.hudRefreshElapsed = 0;
  gameSession.resultReason = "";

  gameState.status = "ready";
  gameState.elapsed = 0;
  gameState.frame = 0;
  gameState.pulse = 0;
  gameState.pointer.x = null;
  gameState.pointer.y = null;
  gameState.lastFrameTime = null;
  gameState.sceneTransitionRemaining = 0.3;
  gameState.purificationBursts = [];
  gameState.outcomeEffect = null;

  for (const chamber of apparatus.chambers) {
    chamber.condensate = 0;
    chamber.purity = 0;
    chamber.liquidType = "empty";
  }
  for (const flask of apparatus.flasks) {
    flask.amount = 0;
    flask.temperature = GAME_RULES.ambientTemperature;
    flask.warning = false;
    flask.purity = 0;
    flask.liquidType = "empty";
  }
  for (const valve of apparatus.valves) {
    valve.open = false;
    valve.angle = 0;
  }
  for (const pipe of apparatus.pipes) {
    pipe.flowing = false;
    pipe.phase = 0;
  }
  apparatus.vesselLiquid = GAME_LEVEL.initialState.vesselLiquid;
  apparatus.heat = GAME_LEVEL.initialState.heat;
  apparatus.steamFlow = 0;
  apparatus.hoveredValveId = null;
  purificationState.progress = 0;
  purificationState.purity = 0;
  purificationState.status = "ready";
  tutorialState.open = false;
  tutorialState.wasPaused = false;
  resetSentries();

  setMenuScreen("game", false);
  canvas.style.cursor = "default";
  statusElement.dataset.state = "ready";
  statusElement.textContent = getApparatusStatus();
  updateControlUI();
  updateHud();
  renderGame();
  canvas.focus({ preventScroll: true });
}

function resetSentries() {
  sentryNoiseState.activeNoise = null;
  sentryNoiseState.steamNoiseElapsed = 0;
  sentryNoiseState.steamNoiseRouteIndex = 0;
  const rules = getActiveSentryRules();
  for (const sentry of sentries) {
    const levelTwoPatrol = activeLevel.number === 2 ? sentry.levelTwoPatrol : null;
    sentry.x = levelTwoPatrol ? levelTwoPatrol.startX : sentry.startX;
    sentry.patrolMin = levelTwoPatrol ? levelTwoPatrol.patrolMin : sentry.startPatrolMin;
    sentry.patrolMax = levelTwoPatrol ? levelTwoPatrol.patrolMax : sentry.startPatrolMax;
    sentry.direction = levelTwoPatrol ? levelTwoPatrol.direction : sentry.startDirection;
    sentry.hearingRadius = rules.hearingRadius;
    sentry.state = "idle";
    sentry.stateTimer = sentry.initialIdleSeconds;
    sentry.lastHeardNoiseId = 0;
    sentry.investigateX = null;
  }
  updateSentryHud();
}

function getPlasterDryingProgress() {
  return 1 - gameSession.plasterRemaining / getActiveGameRules().plasterDryingSeconds;
}

function updateGame(deltaTime) {
  const rules = getActiveGameRules();
  gameState.elapsed += deltaTime;
  gameState.pulse = Math.max(0, gameState.pulse - deltaTime * 1.5);
  gameState.sceneTransitionRemaining = Math.max(0, gameState.sceneTransitionRemaining - deltaTime);
  audioManager.update(deltaTime);
  if (gameSession.status === "lost" || gameSession.status === "won"
    || gameSession.paused || tutorialState.open) return;

  updateSentries(deltaTime);
  if (!gameSession.started) return;
  gameSession.elapsedSeconds += deltaTime;
  updateApparatus(deltaTime);
  if (gameSession.status === "won") return;

  gameSession.plasterRemaining = Math.max(0, gameSession.plasterRemaining - deltaTime);
  const overheatedFlask = apparatus.flasks.find(
    (flask) => flask.temperature >= rules.criticalFlaskTemperature,
  );
  if (overheatedFlask) {
    triggerGameOver(`${overheatedFlask.label} collection flask overheated at ${Math.round(overheatedFlask.temperature)}°C.`);
    return;
  }
  if (gameSession.plasterRemaining <= 0) {
    triggerGameOver("The lime plaster dried before the experiment was complete.");
    return;
  }

  const timerSecond = Math.ceil(gameSession.plasterRemaining);
  gameSession.hudRefreshElapsed += deltaTime;
  if (timerSecond !== gameSession.lastHudSecond || gameSession.hudRefreshElapsed >= 0.25) {
    gameSession.lastHudSecond = timerSecond;
    gameSession.hudRefreshElapsed = 0;
    updateHud();
  }
}

function updateApparatus(deltaTime) {
  if (activeLevel.number === 2) {
    updateDualApparatus(deltaTime);
    return;
  }

  const feed = apparatus.valves.find((valve) => valve.id === "steam");
  const targetOutlet = apparatus.valves.find((valve) => valve.id === `${PURIFICATION_RULES.targetSide}-outlet`);
  const targetChamber = apparatus.chambers.find((chamber) => chamber.side === PURIFICATION_RULES.targetSide);
  const targetFlask = apparatus.flasks.find((flask) => flask.side === PURIFICATION_RULES.targetSide);
  apparatus.heat = Math.max(0, Math.min(1, apparatus.heat + (feed.open ? 0.16 : -0.06) * deltaTime));

  for (const valve of apparatus.valves) {
    const targetAngle = valve.open ? Math.PI / 4 : 0;
    valve.angle += (targetAngle - valve.angle) * Math.min(1, deltaTime * 9);
  }

  const condensation = purifyLiquid({
    heat: apparatus.heat,
    feedOpen: feed.open,
    targetOutletOpen: targetOutlet.open,
  });
  const targetCanReceiveSteam = targetChamber.condensate < targetChamber.capacity
    || (targetOutlet.open && targetFlask.amount < targetFlask.capacity);
  const steamRate = feed.open && targetOutlet.open && condensation.type === "pure"
    && targetCanReceiveSteam && apparatus.vesselLiquid > 0
    ? Math.max(0, apparatus.heat - 0.18) * 0.08
    : 0;
  const steamProduced = Math.min(apparatus.vesselLiquid, steamRate * deltaTime);
  apparatus.vesselLiquid = Math.max(0, apparatus.vesselLiquid - steamProduced);
  apparatus.steamFlow = deltaTime > 0 ? steamProduced / deltaTime : 0;

  if (steamProduced > 0) {
    addLiquid(targetChamber, steamProduced * 0.86, condensation.purity);
  }

  for (const chamber of apparatus.chambers) {
    const outlet = apparatus.valves.find((valve) => valve.id === `${chamber.side}-outlet`);
    const flask = apparatus.flasks.find((candidate) => candidate.side === chamber.side);
    const canTransfer = chamber.liquidType === "pure"
      && chamber.purity >= PURIFICATION_RULES.targetPurity;
    let transferred = 0;
    if (outlet.open && canTransfer && flask.amount < flask.capacity) {
      const thermalEfficiency = Math.max(
        0.45,
        1 - Math.max(0, flask.temperature - GAME_RULES.safeFlaskTemperature) * 0.012,
      );
      transferred = Math.min(
        chamber.condensate,
        deltaTime * (0.09 + apparatus.heat * 0.035) * thermalEfficiency,
        flask.capacity - flask.amount,
      );
      const transferredPurity = chamber.purity;
      chamber.condensate -= transferred;
      if (chamber.condensate <= 0.000001) {
        chamber.condensate = 0;
        chamber.purity = 0;
        chamber.liquidType = "empty";
      }
      addLiquid(flask, transferred, transferredPurity);
    }

    const wasWarning = flask.warning;
    const heatGain = transferred * GAME_RULES.heatPerLiquidUnit;
    const heatLoss = Math.max(0, flask.temperature - GAME_RULES.ambientTemperature)
      * GAME_RULES.flaskCoolingRate * deltaTime;
    flask.temperature = Math.max(
      GAME_RULES.ambientTemperature,
      Math.min(120, flask.temperature + heatGain - heatLoss),
    );
    flask.warning = flask.temperature >= GAME_RULES.warningFlaskTemperature;
    if (!wasWarning && flask.warning) {
      statusElement.textContent = `Warning · ${flask.label} collection flask is overheating`;
    }
  }

  updatePurificationState();
  if (targetFlask.amount >= PURIFICATION_RULES.targetAmount
    && targetFlask.purity >= PURIFICATION_RULES.targetPurity) {
    triggerPurificationSuccess();
    return;
  }

  for (const pipe of apparatus.pipes) {
    const valve = apparatus.valves.find((candidate) => candidate.id === pipe.valveId);
    if (pipe.kind === "feed") {
      pipe.flowing = valve.open && apparatus.steamFlow > 0;
    } else {
      const chamber = apparatus.chambers.find((candidate) => candidate.side === pipe.side);
      const flask = apparatus.flasks.find((candidate) => candidate.side === pipe.side);
      const targetLineReady = chamber.liquidType === "pure"
        && chamber.purity >= PURIFICATION_RULES.targetPurity;
      pipe.flowing = valve.open && targetLineReady && chamber.condensate > 0 && flask.amount < flask.capacity;
    }
    if (pipe.flowing) {
      pipe.phase = (pipe.phase + deltaTime * pipe.speed) % 1;
    }
  }
}

function updateDualApparatus(deltaTime) {
  const rules = getActiveGameRules();
  for (const route of apparatus.routes) {
    const feed = route.feedValve;
    const outlet = route.outletValve;
    const chamber = route.chamber;
    const flask = route.flask;
    route.heat = Math.max(0, Math.min(1, route.heat + (feed.open ? 0.16 : -0.06) * deltaTime));

    for (const valve of [feed, outlet]) {
      const targetAngle = valve.open ? Math.PI / 4 : 0;
      valve.angle += (targetAngle - valve.angle) * Math.min(1, deltaTime * 9);
    }

    const condensation = purifyLiquid({
      heat: route.heat,
      feedOpen: feed.open,
      targetOutletOpen: outlet.open,
      targetPurity: route.objective.targetPurity,
      basePurity: route.objective.basePurity,
    });
    const canReceiveSteam = chamber.condensate < chamber.capacity
      || (outlet.open && flask.amount < flask.capacity);
    const steamRate = feed.open && outlet.open && condensation.type === "pure"
      && canReceiveSteam && route.vesselLiquid > 0
      ? Math.max(0, route.heat - 0.18) * 0.08
      : 0;
    const steamProduced = Math.min(route.vesselLiquid, steamRate * deltaTime);
    route.vesselLiquid = Math.max(0, route.vesselLiquid - steamProduced);
    route.steamFlow = deltaTime > 0 ? steamProduced / deltaTime : 0;
    chamber.steamFlow = route.steamFlow;

    if (steamProduced > 0) {
      addLiquid(chamber, steamProduced * 0.86, condensation.purity, route.objective.targetPurity);
    }

    const canTransfer = chamber.liquidType === "pure"
      && chamber.purity >= route.objective.targetPurity;
    let transferred = 0;
    if (outlet.open && canTransfer && flask.amount < flask.capacity) {
      const thermalEfficiency = Math.max(
        0.45,
        1 - Math.max(0, flask.temperature - rules.safeFlaskTemperature) * 0.012,
      );
      transferred = Math.min(
        chamber.condensate,
        deltaTime * (0.09 + route.heat * 0.035) * thermalEfficiency,
        flask.capacity - flask.amount,
      );
      const transferredPurity = chamber.purity;
      chamber.condensate -= transferred;
      if (chamber.condensate <= 0.000001) {
        chamber.condensate = 0;
        chamber.purity = 0;
        chamber.liquidType = "empty";
      }
      addLiquid(flask, transferred, transferredPurity, route.objective.targetPurity);
    }

    const wasWarning = flask.warning;
    const heatGain = transferred * rules.heatPerLiquidUnit;
    const heatLoss = Math.max(0, flask.temperature - rules.ambientTemperature)
      * rules.flaskCoolingRate * deltaTime;
    flask.temperature = Math.max(
      rules.ambientTemperature,
      Math.min(120, flask.temperature + heatGain - heatLoss),
    );
    flask.warning = flask.temperature >= rules.warningFlaskTemperature;
    if (!wasWarning && flask.warning) {
      statusElement.textContent = `Warning · ${flask.label} collection flask is overheating`;
    }

    for (const pipe of route.pipes) {
      if (pipe.kind === "feed") {
        pipe.flowing = feed.open && route.steamFlow > 0;
      } else {
        const targetLineReady = chamber.liquidType === "pure"
          && chamber.purity >= route.objective.targetPurity;
        pipe.flowing = outlet.open && targetLineReady
          && chamber.condensate > 0 && flask.amount < flask.capacity;
      }
      if (pipe.flowing) {
        pipe.phase = (pipe.phase + deltaTime * pipe.speed) % 1;
      }
    }
  }

  updateDualPurificationState();
  if (apparatus.routes.every((route) => route.status === "complete")) {
    triggerPurificationSuccess();
  }
}

function renderGame() {
  const { width, height, elapsed, pointer, pulse } = gameState;
  if (!context || width === 0 || height === 0) return;

  const centerX = width / 2;
  const centerY = height * 0.47;
  const scale = Math.min(width / 720, height / 420, 1.25);
  const glow = context.createRadialGradient(centerX, centerY, 8, centerX, centerY, Math.max(width, height) * 0.58);
  glow.addColorStop(0, "#26382b");
  glow.addColorStop(0.55, "#1a251d");
  glow.addColorStop(1, "#151c17");

  context.clearRect(0, 0, width, height);
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);

  drawArchitectureBackground(width, height, elapsed);
  if (activeLevel.number === 2) {
    drawLevelTwoScene(width, height, elapsed);
  }
  drawPlasterDrying(width, height);
  drawAmbientLight(centerX, centerY, pointer, scale);
  drawScaffolding(width, height);
  drawSconces(width, height, elapsed);
  drawCentralWalkway(width, height);
  drawApparatus(width, height, elapsed, pulse);
  drawSentries(width, height, elapsed);
  drawNoisePulse(width, height);
  drawParticles(centerX, centerY, scale, elapsed);
  drawForegroundDetails(width, height);
  drawPurificationBursts(width, height);
  drawOutcomeEffect(width, height);
  drawSceneTransition(width, height);
}

function drawArchitectureBackground(width, height, elapsed) {
  const wall = context.createLinearGradient(0, height * 0.42, 0, height);
  wall.addColorStop(0, "#594633");
  wall.addColorStop(1, "#312a22");
  context.fillStyle = wall;
  context.fillRect(0, 0, width, height);

  drawStoneMasonry(width, height);
  drawDome(width, height);
  drawColumns(width, height);
  drawWallMedallions(width, height, elapsed);
}

function drawPlasterDrying(width, height) {
  const progress = getPlasterDryingProgress();
  if (progress <= 0) return;

  const spots = [
    { x: 0.22, y: 0.38, size: 0.026 },
    { x: 0.78, y: 0.38, size: 0.026 },
    { x: 0.16, y: 0.49, size: 0.018 },
    { x: 0.84, y: 0.49, size: 0.018 },
  ];

  context.save();
  for (const spot of spots) {
    const x = width * spot.x;
    const y = height * spot.y;
    const radiusX = width * spot.size;
    const radiusY = height * spot.size * 1.4;
    const opacity = Math.min(0.52, progress * 0.62);

    context.beginPath();
    context.moveTo(x - radiusX, y - radiusY * 0.2);
    context.lineTo(x - radiusX * 0.45, y - radiusY);
    context.lineTo(x + radiusX * 0.48, y - radiusY * 0.72);
    context.lineTo(x + radiusX, y - radiusY * 0.08);
    context.lineTo(x + radiusX * 0.68, y + radiusY * 0.74);
    context.lineTo(x - radiusX * 0.2, y + radiusY);
    context.lineTo(x - radiusX, y + radiusY * 0.36);
    context.closePath();
    context.fillStyle = `rgba(208, 178, 133, ${opacity * 0.44})`;
    context.fill();

    context.strokeStyle = `rgba(49, 39, 29, ${opacity})`;
    context.lineWidth = Math.max(1, width * 0.0015);
    context.beginPath();
    context.moveTo(x, y - radiusY * 0.72);
    context.lineTo(x - radiusX * 0.08, y - radiusY * 0.12);
    context.lineTo(x - radiusX * 0.58, y + radiusY * 0.2);
    context.moveTo(x - radiusX * 0.08, y - radiusY * 0.12);
    context.lineTo(x + radiusX * 0.58, y + radiusY * 0.34);
    context.moveTo(x - radiusX * 0.08, y - radiusY * 0.12);
    context.lineTo(x + radiusX * 0.16, y - radiusY * 0.58);
    context.stroke();

  }
  context.restore();
}

function drawStoneMasonry(width, height) {
  const top = height * 0.46;
  const rowHeight = Math.max(22, height * 0.085);
  const blockWidth = width * 0.14;

  context.save();
  context.beginPath();
  context.rect(0, top, width, height - top);
  context.clip();
  context.lineWidth = 1;

  for (let row = 0, y = top; y < height; row += 1, y += rowHeight) {
    const offset = row % 2 ? blockWidth / 2 : 0;
    for (let x = -blockWidth + offset; x < width; x += blockWidth) {
      const shade = ((row + Math.floor(x / blockWidth) + 10) % 3) * 4;
      context.fillStyle = `rgb(${92 + shade} ${73 + shade} ${54 + shade})`;
      context.fillRect(x, y, blockWidth, rowHeight);
      context.strokeStyle = "rgb(31 26 21 / 30%)";
      context.strokeRect(x, y, blockWidth, rowHeight);
      context.strokeStyle = "rgb(222 187 127 / 9%)";
      context.beginPath();
      context.moveTo(x + 3, y + 2);
      context.lineTo(x + blockWidth - 4, y + 2);
      context.stroke();
    }
  }

  context.restore();
}

function drawDome(width, height) {
  const centerX = width / 2;
  const left = width * 0.105;
  const right = width * 0.895;
  const springY = height * 0.54;
  const rise = height * 0.48;
  const apexY = springY - rise;

  context.save();
  context.beginPath();
  context.moveTo(left, springY);
  context.quadraticCurveTo(centerX, springY - rise * 2, right, springY);
  context.lineTo(right, height * 0.71);
  context.lineTo(left, height * 0.71);
  context.closePath();

  const shell = context.createLinearGradient(0, apexY, 0, height * 0.72);
  shell.addColorStop(0, "#80664a");
  shell.addColorStop(0.45, "#594633");
  shell.addColorStop(1, "#403529");
  context.fillStyle = shell;
  context.fill();
  context.strokeStyle = "rgb(226 192 137 / 55%)";
  context.lineWidth = 2;
  context.stroke();

  context.beginPath();
  context.moveTo(left + width * 0.025, springY);
  context.quadraticCurveTo(centerX, springY - rise * 1.88, right - width * 0.025, springY);
  context.lineTo(right - width * 0.025, height * 0.69);
  context.lineTo(left + width * 0.025, height * 0.69);
  context.closePath();
  context.clip();

  const frescoGround = context.createLinearGradient(0, apexY, 0, springY);
  frescoGround.addColorStop(0, "#514534");
  frescoGround.addColorStop(0.52, "#786247");
  frescoGround.addColorStop(1, "#574633");
  context.fillStyle = frescoGround;
  context.fillRect(left, apexY, right - left, height * 0.7);

  drawDomeRibs(width, height, centerX, springY, rise);
  drawFrescoPanels(width, height, left, right, springY, rise);
  drawDomeMosaics(width, height, left, right, springY, rise);
  drawDomeLantern(width, height, centerX, apexY);
  context.restore();
}

function drawDomeRibs(width, height, centerX, springY, rise) {
  const left = width * 0.13;
  const right = width * 0.87;

  context.save();
  context.lineWidth = Math.max(2, width * 0.004);
  context.strokeStyle = "rgb(36 32 26 / 54%)";
  for (let index = 0; index <= 6; index += 1) {
    const x = left + ((right - left) * index) / 6;
    context.beginPath();
    context.moveTo(centerX, springY - rise * 0.96);
    context.quadraticCurveTo(
      centerX + (x - centerX) * 0.72,
      springY - rise * 0.48,
      x,
      springY,
    );
    context.stroke();
  }

  context.lineWidth = 1;
  context.strokeStyle = "rgb(232 204 151 / 32%)";
  context.beginPath();
  context.moveTo(width * 0.14, springY - height * 0.02);
  context.quadraticCurveTo(centerX, springY - rise * 1.9, width * 0.86, springY - height * 0.02);
  context.stroke();
  context.restore();
}

function drawFrescoPanels(width, height, left, right, springY, rise) {
  const centers = [0.22, 0.36, 0.5, 0.64, 0.78];
  const panelWidth = width * 0.086;
  const panelHeight = height * 0.135;

  centers.forEach((position, index) => {
    const x = width * position;
    const progress = (x - left) / (right - left);
    const domeTop = springY - rise * 4 * progress * (1 - progress);
    const y = Math.min(domeTop + height * 0.105, height * 0.34);
    drawFrescoPanel(x - panelWidth / 2, y, panelWidth, panelHeight, index);
  });
}

function drawFrescoPanel(x, y, width, height, variation) {
  context.save();
  context.fillStyle = "#b28a58";
  context.fillRect(x - 2, y - 2, width + 4, height + 4);
  context.fillStyle = variation % 2 ? "#52674f" : "#596b62";
  context.fillRect(x, y, width, height);

  context.beginPath();
  context.rect(x + 2, y + 2, width - 4, height - 4);
  context.clip();
  context.fillStyle = variation % 2 ? "#9e815b" : "#a78960";
  context.fillRect(x, y, width, height * 0.58);

  context.fillStyle = "rgb(224 187 119 / 80%)";
  context.beginPath();
  context.arc(x + width * (variation % 2 ? 0.67 : 0.32), y + height * 0.27, height * 0.09, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "#455448";
  context.beginPath();
  context.moveTo(x, y + height * 0.72);
  context.lineTo(x + width * 0.32, y + height * 0.43);
  context.lineTo(x + width * 0.52, y + height * 0.67);
  context.lineTo(x + width * 0.73, y + height * 0.39);
  context.lineTo(x + width, y + height * 0.7);
  context.lineTo(x + width, y + height);
  context.lineTo(x, y + height);
  context.closePath();
  context.fill();

  context.fillStyle = "#344239";
  context.beginPath();
  context.moveTo(x, y + height * 0.81);
  context.quadraticCurveTo(x + width * 0.5, y + height * 0.62, x + width, y + height * 0.84);
  context.lineTo(x + width, y + height);
  context.lineTo(x, y + height);
  context.closePath();
  context.fill();

  context.strokeStyle = "rgb(239 211 157 / 78%)";
  context.lineWidth = 1;
  context.strokeRect(x, y, width, height);
  context.restore();
}

function drawDomeMosaics(width, height, left, right, springY, rise) {
  const centerX = width / 2;

  context.save();
  for (let index = 0; index <= 36; index += 1) {
    const progress = index / 36;
    const x = left + (right - left) * progress;
    const curveY = springY - rise * 4 * progress * (1 - progress);
    context.save();
    context.translate(x, curveY + height * 0.018);
    context.rotate(Math.PI / 4);
    context.fillStyle = index % 3 === 0 ? "#d0a661" : "rgb(221 194 147 / 66%)";
    context.fillRect(-2, -2, 4, 4);
    context.restore();
  }

  context.strokeStyle = "rgb(221 194 147 / 35%)";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(left + width * 0.035, springY - height * 0.035);
  context.quadraticCurveTo(centerX, springY - rise * 1.72, right - width * 0.035, springY - height * 0.035);
  context.stroke();
  context.restore();
}

function drawDomeLantern(width, height, centerX, apexY) {
  const y = Math.max(height * 0.055, apexY + height * 0.018);
  context.save();
  context.strokeStyle = "rgb(210 176 115 / 78%)";
  context.fillStyle = "#c5a36d";
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(centerX, y - height * 0.035);
  context.lineTo(centerX, y - height * 0.012);
  context.stroke();
  context.beginPath();
  context.arc(centerX, y, Math.max(3, width * 0.008), 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.arc(centerX, y, Math.max(6, width * 0.014), 0, Math.PI * 2);
  context.stroke();
  context.restore();
}

function drawColumns(width, height) {
  drawColumn(width * 0.075, width * 0.045, height * 0.29, height * 0.84);
  drawColumn(width * 0.925, width * 0.045, height * 0.29, height * 0.84);
}

function drawColumn(centerX, columnWidth, top, bottom) {
  const left = centerX - columnWidth / 2;
  const shaftTop = top + columnWidth * 0.55;
  const shaftBottom = bottom - columnWidth * 0.58;

  context.save();
  context.fillStyle = "rgb(25 22 18 / 34%)";
  context.fillRect(left - 4, shaftTop + 4, columnWidth + 8, shaftBottom - shaftTop);

  const stone = context.createLinearGradient(left, 0, left + columnWidth, 0);
  stone.addColorStop(0, "#806b50");
  stone.addColorStop(0.3, "#c1a47a");
  stone.addColorStop(0.72, "#a88a64");
  stone.addColorStop(1, "#6f5a43");
  context.fillStyle = stone;
  context.fillRect(left, shaftTop, columnWidth, shaftBottom - shaftTop);

  context.strokeStyle = "rgb(52 42 31 / 55%)";
  context.lineWidth = 1;
  for (let index = 1; index <= 3; index += 1) {
    const x = left + (columnWidth * index) / 4;
    context.beginPath();
    context.moveTo(x, shaftTop + 2);
    context.lineTo(x, shaftBottom - 2);
    context.stroke();
  }

  context.fillStyle = "#b79a70";
  context.fillRect(left - columnWidth * 0.19, top + columnWidth * 0.2, columnWidth * 1.38, columnWidth * 0.38);
  context.fillRect(left - columnWidth * 0.28, top, columnWidth * 1.56, columnWidth * 0.24);
  context.fillRect(left - columnWidth * 0.16, shaftBottom, columnWidth * 1.32, columnWidth * 0.25);
  context.fillRect(left - columnWidth * 0.28, bottom - columnWidth * 0.24, columnWidth * 1.56, columnWidth * 0.24);

  context.strokeStyle = "rgb(235 208 163 / 55%)";
  context.beginPath();
  context.moveTo(left - columnWidth * 0.23, top + columnWidth * 0.08);
  context.lineTo(left + columnWidth * 1.23, top + columnWidth * 0.08);
  context.moveTo(left - columnWidth * 0.22, bottom - columnWidth * 0.16);
  context.lineTo(left + columnWidth * 1.22, bottom - columnWidth * 0.16);
  context.stroke();
  context.restore();
}

function drawWallMedallions(width, height, elapsed) {
  for (const x of [width * 0.16, width * 0.84]) {
    const y = height * 0.44;
    context.save();
    context.strokeStyle = "rgb(202 166 105 / 40%)";
    context.lineWidth = 1;
    context.beginPath();
    context.arc(x, y, height * 0.035, 0, Math.PI * 2);
    context.arc(x, y, height * 0.025, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = `rgb(213 173 101 / ${0.08 + (Math.sin(elapsed * 1.4 + x) + 1) * 0.025})`;
    context.beginPath();
    context.arc(x, y, height * 0.013, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }
}

function drawLevelTwoScene(width, height, elapsed) {
  const lanes = [
    { left: 0.055, right: 0.42, tint: "rgb(176 129 68 / 11%)", accent: "rgb(223 174 103 / 32%)" },
    { left: 0.58, right: 0.945, tint: "rgb(78 130 118 / 12%)", accent: "rgb(140 206 185 / 30%)" },
  ];

  context.save();
  for (const [index, lane] of lanes.entries()) {
    const left = width * lane.left;
    const right = width * lane.right;
    const top = height * 0.34;
    const bottom = height * 0.82;
    const laneLight = context.createLinearGradient(left, top, right, bottom);
    laneLight.addColorStop(0, "rgb(0 0 0 / 0%)");
    laneLight.addColorStop(0.52, lane.tint);
    laneLight.addColorStop(1, "rgb(0 0 0 / 0%)");
    context.fillStyle = laneLight;
    context.fillRect(left, top, right - left, bottom - top);

    context.strokeStyle = lane.accent;
    context.lineWidth = Math.max(1, width * 0.0015);
    context.beginPath();
    context.moveTo(left + width * 0.018, height * 0.68);
    context.quadraticCurveTo(
      (left + right) / 2,
      height * (0.25 + Math.sin(elapsed * 0.4 + index) * 0.004),
      right - width * 0.018,
      height * 0.68,
    );
    context.lineTo(right - width * 0.018, bottom);
    context.moveTo(left + width * 0.018, height * 0.68);
    context.lineTo(left + width * 0.018, bottom);
    context.stroke();

    for (let tile = 0; tile < 7; tile += 1) {
      const x = left + ((right - left) * (tile + 1)) / 8;
      context.fillStyle = index === 0 ? "rgb(215 164 93 / 24%)" : "rgb(131 194 171 / 23%)";
      context.save();
      context.translate(x, height * 0.59);
      context.rotate(Math.PI / 4);
      context.fillRect(-2, -2, 4, 4);
      context.restore();
    }

    context.fillStyle = index === 0 ? "rgb(230 190 127 / 78%)" : "rgb(169 216 190 / 76%)";
    context.font = `600 ${Math.max(8, height * 0.018)}px "Segoe UI", Arial, sans-serif`;
    context.textAlign = "center";
    context.fillText(index === 0 ? "SOLAR BAY" : "LUNAR BAY", (left + right) / 2, height * 0.34);
  }

  context.setLineDash([4, 7]);
  context.strokeStyle = "rgb(224 197 141 / 34%)";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(width * 0.5, height * 0.52);
  context.lineTo(width * 0.5, height * 0.81);
  context.stroke();
  context.setLineDash([]);
  context.restore();
}

function drawScaffolding(width, height) {
  if (activeLevel.number === 2) {
    drawScaffoldBay(width * 0.055, width * 0.405, height);
    drawScaffoldBay(width * 0.595, width * 0.945, height);
    return;
  }

  drawScaffoldBay(width * 0.105, width * 0.30, height);
  drawScaffoldBay(width * 0.70, width * 0.895, height);
}

function drawScaffoldBay(left, right, height) {
  const postWidth = Math.max(4, (right - left) * 0.055);
  const top = height * 0.37;
  const bottom = height * 0.82;
  const upperPlatform = height * 0.59;
  const lowerPlatform = height * 0.74;

  context.save();
  context.fillStyle = "rgb(18 17 14 / 34%)";
  context.fillRect(left + 3, top + 5, right - left, bottom - top);

  drawTimber(left, top, postWidth, bottom - top);
  drawTimber(right - postWidth, top, postWidth, bottom - top);
  drawScaffoldDeck(left - postWidth * 0.3, right + postWidth * 0.3, upperPlatform, height);
  drawScaffoldDeck(left - postWidth * 0.3, right + postWidth * 0.3, lowerPlatform, height);

  context.strokeStyle = "#493522";
  context.lineWidth = Math.max(3, postWidth * 0.62);
  context.beginPath();
  context.moveTo(left + postWidth, upperPlatform + height * 0.055);
  context.lineTo(right - postWidth, top + height * 0.04);
  context.moveTo(right - postWidth, upperPlatform + height * 0.055);
  context.lineTo(left + postWidth, top + height * 0.04);
  context.moveTo(left + postWidth, lowerPlatform + height * 0.055);
  context.lineTo(right - postWidth, upperPlatform + height * 0.055);
  context.moveTo(right - postWidth, lowerPlatform + height * 0.055);
  context.lineTo(left + postWidth, upperPlatform + height * 0.055);
  context.stroke();

  context.strokeStyle = "rgb(193 144 82 / 55%)";
  context.lineWidth = 1;
  context.stroke();
  context.restore();
}

function drawTimber(x, y, width, height) {
  const wood = context.createLinearGradient(x, 0, x + width, 0);
  wood.addColorStop(0, "#49321f");
  wood.addColorStop(0.42, "#9a6840");
  wood.addColorStop(0.72, "#795033");
  wood.addColorStop(1, "#3d2c1e");
  context.fillStyle = wood;
  context.fillRect(x, y, width, height);

  context.strokeStyle = "rgb(224 173 111 / 34%)";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(x + width * 0.37, y + 3);
  context.lineTo(x + width * 0.37, y + height - 3);
  context.moveTo(x + 2, y + height * 0.23);
  context.lineTo(x + width - 2, y + height * 0.23);
  context.stroke();
}

function drawScaffoldDeck(left, right, y, height) {
  const boardHeight = Math.max(5, height * 0.018);
  context.fillStyle = "rgb(25 19 14 / 55%)";
  context.fillRect(left, y + boardHeight, right - left, boardHeight * 1.8);

  for (let index = 0; index < 3; index += 1) {
    const boardY = y + index * boardHeight * 0.72;
    const timber = context.createLinearGradient(0, boardY, 0, boardY + boardHeight);
    timber.addColorStop(0, "#bc8852");
    timber.addColorStop(0.45, "#825a38");
    timber.addColorStop(1, "#533a27");
    context.fillStyle = timber;
    context.fillRect(left, boardY, right - left, boardHeight);
    context.strokeStyle = "rgb(235 186 123 / 46%)";
    context.lineWidth = 1;
    context.strokeRect(left, boardY, right - left, boardHeight);
  }

  context.fillStyle = "#d1a26a";
  for (const x of [left + 5, right - 5]) {
    context.beginPath();
    context.arc(x, y + boardHeight * 0.4, 1.3, 0, Math.PI * 2);
    context.fill();
  }
}

function drawSconces(width, height, elapsed) {
  for (const [index, x] of [width * 0.115, width * 0.885].entries()) {
    const y = height * 0.48;
    const flicker = 0.82 + Math.sin(elapsed * 9 + index * 2) * 0.12;
    const glow = context.createRadialGradient(x, y - 8, 1, x, y - 8, height * 0.19);
    glow.addColorStop(0, `rgb(239 172 76 / ${0.23 * flicker})`);
    glow.addColorStop(1, "rgb(239 172 76 / 0%)");
    context.fillStyle = glow;
    context.fillRect(x - height * 0.19, y - height * 0.19, height * 0.38, height * 0.38);

    context.fillStyle = "#9d784b";
    context.fillRect(x - 3, y + 1, 6, 8);
    context.fillStyle = "#e5bf7c";
    context.fillRect(x - 2, y - 4, 4, 7);
    context.fillStyle = "#f3ca79";
    context.beginPath();
    context.ellipse(x, y - 7, 2 + flicker, 5 + flicker, 0, 0, Math.PI * 2);
    context.fill();
  }
}

function drawCentralWalkway(width, height) {
  const levelTwo = activeLevel.number === 2;
  const left = width * (levelTwo ? 0.39 : 0.29);
  const right = width * (levelTwo ? 0.61 : 0.71);
  const y = height * 0.82;
  const boardHeight = Math.max(7, height * 0.028);

  context.save();
  context.fillStyle = "rgb(18 16 13 / 42%)";
  context.fillRect(left - 5, y + boardHeight, right - left + 10, boardHeight * 2);
  for (let index = 0; index < 3; index += 1) {
    const boardY = y + index * boardHeight * 0.7;
    const board = context.createLinearGradient(0, boardY, 0, boardY + boardHeight);
    board.addColorStop(0, levelTwo ? "#9f8c61" : "#b38350");
    board.addColorStop(0.5, levelTwo ? "#5d5140" : "#765238");
    board.addColorStop(1, levelTwo ? "#39362d" : "#503a28");
    context.fillStyle = board;
    context.fillRect(left, boardY, right - left, boardHeight);
    context.strokeStyle = levelTwo ? "rgb(189 206 169 / 58%)" : "rgb(224 180 121 / 58%)";
    context.lineWidth = 1;
    context.strokeRect(left, boardY, right - left, boardHeight);
  }

  context.fillStyle = "#d0a56f";
  for (const x of [left + 7, right - 7]) {
    context.beginPath();
    context.arc(x, y + boardHeight * 0.45, 1.5, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

function drawSentries(width, height, elapsed) {
  const scale = Math.max(0.65, Math.min(width / 720, height / 420, 1.25));

  for (const sentry of sentries) {
    const x = sentry.x * width;
    const groundY = sentry.y * height;
    const stride = sentry.state === "patrol"
      ? Math.sin(elapsed * 10 + sentry.x * 4)
      : 0;
    const bodyBob = sentry.state === "patrol"
      ? Math.abs(stride) * 1.2 * scale
      : sentry.state === "alerted" ? Math.sin(elapsed * 11 + sentry.x) * 0.6 * scale : 0;
    const facing = sentry.investigateX === null
      ? sentry.direction
      : Math.sign(sentry.investigateX - x) || sentry.direction;
    const awarenessColor = sentry.state === "alerted" ? "#ef806d" : "#e2b974";

    context.save();
    context.fillStyle = "rgb(12 12 10 / 48%)";
    context.beginPath();
    context.ellipse(x, groundY + 1 * scale, 9 * scale, 2.5 * scale, 0, 0, Math.PI * 2);
    context.fill();

    context.translate(x, groundY - bodyBob);
    context.scale(facing, 1);
    context.strokeStyle = "#34261c";
    context.lineWidth = 3 * scale;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(-3 * scale, -8 * scale);
    context.lineTo((-3.5 + stride * 2.1) * scale, 0);
    context.moveTo(3 * scale, -8 * scale);
    context.lineTo((3.5 - stride * 2.1) * scale, 0);
    context.stroke();

    context.fillStyle = "#7f4433";
    context.fillRect(-6 * scale, -24 * scale, 12 * scale, 16 * scale);
    context.fillStyle = "#d1a26a";
    context.fillRect(-6 * scale, -14 * scale, 12 * scale, 2 * scale);
    context.fillRect(-1 * scale, -23 * scale, 2 * scale, 7 * scale);

    context.strokeStyle = "#87503a";
    context.lineWidth = 3.5 * scale;
    context.beginPath();
    context.moveTo(-5 * scale, -21 * scale);
    context.lineTo((-8 - stride * 1.2) * scale, -12 * scale);
    context.moveTo(5 * scale, -21 * scale);
    context.lineTo((8 + stride * 1.2) * scale, -12 * scale);
    context.stroke();

    context.fillStyle = "#c99b70";
    context.beginPath();
    context.arc(0, -29 * scale, 5.2 * scale, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#62513b";
    context.beginPath();
    context.arc(0, -30 * scale, 5.8 * scale, Math.PI, Math.PI * 2);
    context.lineTo(5.8 * scale, -28 * scale);
    context.lineTo(-5.8 * scale, -28 * scale);
    context.closePath();
    context.fill();

    context.restore();

    if (sentry.state === "suspicious" || sentry.state === "alerted") {
      context.save();
      const alertPulse = sentry.state === "alerted"
        ? 0.82 + Math.sin(elapsed * 11 + sentry.x) * 0.18
        : 0.94 + Math.sin(elapsed * 5 + sentry.x) * 0.06;
      const badgeRadius = 7 * scale * alertPulse;
      if (sentry.state === "alerted") {
        context.strokeStyle = `rgba(239, 128, 109, ${0.22 + alertPulse * 0.24})`;
        context.lineWidth = 1.2 * scale;
        context.beginPath();
        context.arc(x, groundY - 43 * scale, badgeRadius * 1.65, 0, Math.PI * 2);
        context.stroke();
      }
      context.fillStyle = sentry.state === "alerted"
        ? "rgb(70 32 27 / 94%)"
        : "rgb(65 53 31 / 94%)";
      context.strokeStyle = awarenessColor;
      context.lineWidth = 1.2 * scale;
      context.beginPath();
      context.arc(x, groundY - 43 * scale, badgeRadius, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      context.fillStyle = awarenessColor;
      context.font = `bold ${11 * scale}px Georgia, serif`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(sentry.state === "alerted" ? "!" : "?", x, groundY - 43 * scale);
      context.restore();
    }
  }
}

function drawNoisePulse(width, height) {
  const noise = sentryNoiseState.activeNoise;
  if (!noise) return;

  const rules = getActiveSentryRules();
  const progress = 1 - noise.remaining / noise.duration;
  const maxRadius = Math.min(width, height) * rules.hearingRadius * noise.intensity;
  const radius = Math.max(2, maxRadius * progress);
  const alpha = (noise.remaining / noise.duration) * 0.42;
  context.save();
  context.strokeStyle = `rgb(232 190 117 / ${alpha})`;
  context.lineWidth = Math.max(1, Math.min(width / 720, height / 420) * 1.4);
  context.setLineDash([5, 5]);
  context.beginPath();
  context.arc(noise.x, noise.y, radius, 0, Math.PI * 2);
  context.stroke();
  context.restore();
}

function drawForegroundDetails(width, height) {
  const floor = context.createLinearGradient(0, height * 0.91, 0, height);
  floor.addColorStop(0, "rgb(32 28 23 / 0%)");
  floor.addColorStop(1, "rgb(25 23 19 / 55%)");
  context.fillStyle = floor;
  context.fillRect(0, height * 0.91, width, height * 0.09);

  const vignette = context.createLinearGradient(0, 0, width, 0);
  vignette.addColorStop(0, "rgb(14 16 14 / 30%)");
  vignette.addColorStop(0.12, "rgb(14 16 14 / 0%)");
  vignette.addColorStop(0.88, "rgb(14 16 14 / 0%)");
  vignette.addColorStop(1, "rgb(14 16 14 / 30%)");
  context.fillStyle = vignette;
  context.fillRect(0, 0, width, height);
}

function drawAmbientLight(centerX, centerY, pointer, scale) {
  const offsetX = pointer.x === null ? 0 : (pointer.x - centerX) * 0.08;
  const offsetY = pointer.y === null ? 0 : (pointer.y - centerY) * 0.08;
  const light = context.createRadialGradient(
    centerX + offsetX,
    centerY + offsetY,
    0,
    centerX + offsetX,
    centerY + offsetY,
    170 * scale,
  );
  light.addColorStop(0, "rgb(202 169 99 / 12%)");
  light.addColorStop(1, "rgb(202 169 99 / 0%)");
  context.fillStyle = light;
  context.fillRect(0, 0, gameState.width, gameState.height);
}

function drawApparatus(width, height, elapsed, pulse) {
  for (const pipe of apparatus.pipes) {
    drawCopperPipe(pipe, width, height, elapsed);
  }

  for (const chamber of apparatus.chambers) {
    drawCondenser(chamber, width, height, elapsed);
  }
  for (const flask of apparatus.flasks) {
    drawCollectionFlask(flask, width, height, elapsed);
  }
  if (activeLevel.number === 2) {
    for (const route of apparatus.routes) {
      drawHeatingVessel(
        width,
        height,
        elapsed,
        pulse,
        route.vessel,
        route.heat,
        route.vesselLiquid,
        route.steamFlow,
      );
      drawHeatGauge(width, height, route);
    }
  } else {
    drawHeatingVessel(width, height, elapsed, pulse);
    drawHeatGauge(width, height);
  }

  for (const valve of apparatus.valves) {
    drawValve(valve, width, height);
  }
}

function drawCopperPipe(pipe, width, height, elapsed) {
  const route = pipe.points.map(([x, y]) => [x * width, y * height]);
  const pipeWidth = Math.max(4, Math.min(width, height) * 0.012);

  function traceRoute() {
    context.beginPath();
    context.moveTo(route[0][0], route[0][1]);
    for (let index = 1; index < route.length; index += 1) {
      context.lineTo(route[index][0], route[index][1]);
    }
  }

  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  traceRoute();
  context.strokeStyle = "rgb(31 22 17 / 82%)";
  context.lineWidth = pipeWidth + 4;
  context.stroke();

  traceRoute();
  const copper = context.createLinearGradient(route[0][0], route[0][1], route[route.length - 1][0], route[route.length - 1][1]);
  copper.addColorStop(0, "#704326");
  copper.addColorStop(0.45, "#cf8b4e");
  copper.addColorStop(1, "#80502e");
  context.strokeStyle = copper;
  context.lineWidth = pipeWidth;
  context.stroke();

  traceRoute();
  context.strokeStyle = "rgb(249 198 127 / 64%)";
  context.lineWidth = Math.max(1, pipeWidth * 0.2);
  context.stroke();

  if (pipe.flowing) {
    traceRoute();
    context.setLineDash([6, 8]);
    context.lineDashOffset = -elapsed * 28;
    context.strokeStyle = "rgb(150 218 185 / 92%)";
    context.lineWidth = Math.max(2, pipeWidth * 0.42);
    context.stroke();
    drawPipeParticles(route, pipe.phase, pipe.kind, width, height);
  }
  context.restore();
}

function drawPipeParticles(route, phase, kind, width, height) {
  const segmentLengths = [];
  let totalLength = 0;
  for (let index = 1; index < route.length; index += 1) {
    const length = Math.hypot(
      route[index][0] - route[index - 1][0],
      route[index][1] - route[index - 1][1],
    );
    segmentLengths.push(length);
    totalLength += length;
  }

  for (let particle = 0; particle < 3; particle += 1) {
    let remaining = ((phase + particle / 3) % 1) * totalLength;
    let segment = 0;
    while (segment < segmentLengths.length - 1 && remaining > segmentLengths[segment]) {
      remaining -= segmentLengths[segment];
      segment += 1;
    }

    const start = route[segment];
    const end = route[segment + 1];
    const progress = segmentLengths[segment] === 0 ? 0 : remaining / segmentLengths[segment];
    const x = start[0] + (end[0] - start[0]) * progress;
    const y = start[1] + (end[1] - start[1]) * progress;
    const radius = Math.max(2, Math.min(width, height) * 0.006);

    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fillStyle = kind === "feed" ? "#b9f1d8" : "#f1d290";
    context.fill();
    context.beginPath();
    context.arc(x - radius * 0.25, y - radius * 0.25, radius * 0.34, 0, Math.PI * 2);
    context.fillStyle = "#fff6dc";
    context.fill();
  }
}

function drawCondenser(chamber, width, height, elapsed) {
  const x = chamber.x * width;
  const y = chamber.y * height;
  const chamberWidth = chamber.width * width;
  const chamberHeight = chamber.height * height;
  const halfWidth = chamberWidth / 2;
  const halfHeight = chamberHeight / 2;
  const condensateLevel = chamber.condensate / chamber.capacity;
  const liquidDepth = chamberHeight * 0.68 * condensateLevel;
  const steamFlow = chamber.steamFlow === undefined ? apparatus.steamFlow : chamber.steamFlow;

  context.save();
  context.fillStyle = "rgb(15 17 15 / 36%)";
  context.beginPath();
  context.ellipse(x + 3, y + halfHeight + 4, halfWidth * 0.88, 5, 0, 0, Math.PI * 2);
  context.fill();

  context.beginPath();
  context.moveTo(x - halfWidth * 0.55, y - halfHeight);
  context.quadraticCurveTo(x, y - halfHeight * 1.2, x + halfWidth * 0.55, y - halfHeight);
  context.lineTo(x + halfWidth * 0.42, y + halfHeight * 0.53);
  context.quadraticCurveTo(x, y + halfHeight * 1.13, x - halfWidth * 0.42, y + halfHeight * 0.53);
  context.closePath();
  context.fillStyle = "rgb(177 211 192 / 14%)";
  context.fill();
  context.save();
  context.clip();

  const liquid = context.createLinearGradient(0, y + halfHeight - liquidDepth, 0, y + halfHeight);
  if (chamber.liquidType === "impure") {
    liquid.addColorStop(0, "rgb(204 157 93 / 58%)");
    liquid.addColorStop(1, "rgb(123 88 52 / 36%)");
  } else {
    liquid.addColorStop(0, "rgb(156 215 190 / 50%)");
    liquid.addColorStop(1, "rgb(75 146 127 / 25%)");
  }
  context.fillStyle = liquid;
  context.fillRect(x - halfWidth, y + halfHeight - liquidDepth, chamberWidth, liquidDepth + 4);

  for (let index = 0; index < 3; index += 1) {
    const drift = Math.sin(elapsed * 1.6 + index * 2.2 + x) * halfWidth * 0.22;
    const bubbleY = y + halfHeight * (0.25 - index * 0.3);
    context.beginPath();
    context.arc(x + drift, bubbleY, Math.max(1.3, chamberWidth * 0.018), 0, Math.PI * 2);
    context.fillStyle = chamber.liquidType === "impure"
      ? `rgb(239 194 127 / ${steamFlow > 0 ? 0.5 : 0.18})`
      : `rgb(215 236 213 / ${steamFlow > 0 ? 0.5 : 0.18})`;
    context.fill();
  }
  if (steamFlow > 0.002) {
    drawCondensationDroplets(x, y, halfWidth, halfHeight, steamFlow, elapsed, width, height);
  }
  context.restore();

  context.beginPath();
  context.moveTo(x - halfWidth * 0.55, y - halfHeight);
  context.quadraticCurveTo(x, y - halfHeight * 1.2, x + halfWidth * 0.55, y - halfHeight);
  context.lineTo(x + halfWidth * 0.42, y + halfHeight * 0.53);
  context.quadraticCurveTo(x, y + halfHeight * 1.13, x - halfWidth * 0.42, y + halfHeight * 0.53);
  context.closePath();
  context.strokeStyle = "rgb(220 227 194 / 86%)";
  context.lineWidth = 2;
  context.stroke();
  context.strokeStyle = "rgb(241 214 158 / 76%)";
  context.lineWidth = 2;
  context.beginPath();
  context.ellipse(x, y - halfHeight, halfWidth * 0.57, 4, 0, 0, Math.PI * 2);
  context.stroke();
  context.beginPath();
  context.ellipse(x, y + halfHeight * 0.53, halfWidth * 0.44, 4, 0, 0, Math.PI * 2);
  context.stroke();

  drawMosaicBand(x, y + halfHeight * 0.28, chamberWidth * 0.8, Math.max(5, height * 0.014), 0);
  context.fillStyle = "rgb(241 222 183 / 82%)";
  context.font = `600 ${Math.max(7, height * 0.016)}px "Segoe UI", Arial, sans-serif`;
  context.textAlign = "center";
  context.fillText("I", x, y + halfHeight * 0.13);
  context.restore();
}

function drawCondensationDroplets(x, y, halfWidth, halfHeight, steamFlow, elapsed, width, height) {
  const flowIntensity = Math.min(1, steamFlow * 42);
  const radius = Math.max(1, Math.min(width, height) * 0.003);

  for (let index = 0; index < 3; index += 1) {
    const phase = (elapsed * 1.25 + index / 3) % 1;
    const dropX = x + Math.sin(elapsed * 2 + index * 2.1) * halfWidth * 0.28;
    const dropY = y - halfHeight * 0.5 + phase * halfHeight * 0.92;
    context.beginPath();
    context.ellipse(dropX, dropY, radius * 0.8, radius * 1.35, 0, 0, Math.PI * 2);
    context.fillStyle = `rgba(218, 241, 225, ${(1 - phase * 0.35) * flowIntensity * 0.78})`;
    context.fill();
    context.beginPath();
    context.arc(dropX - radius * 0.25, dropY - radius * 0.5, radius * 0.25, 0, Math.PI * 2);
    context.fillStyle = `rgba(255, 255, 239, ${(1 - phase * 0.35) * flowIntensity * 0.75})`;
    context.fill();
  }
}

function drawCollectionFlask(flask, width, height, elapsed) {
  const rules = getActiveGameRules();
  const x = flask.x * width;
  const y = flask.y * height;
  const flaskWidth = width * 0.052;
  const flaskHeight = height * 0.105;
  const halfWidth = flaskWidth / 2;
  const halfHeight = flaskHeight / 2;

  context.save();
  const heatRatio = Math.min(1, Math.max(
    0,
    (flask.temperature - rules.ambientTemperature)
      / (rules.criticalFlaskTemperature - rules.ambientTemperature),
  ));
  const warning = flask.temperature >= rules.warningFlaskTemperature;
  const critical = flask.temperature >= rules.criticalFlaskTemperature;
  if (heatRatio > 0) {
    const glowPulse = warning ? 0.84 + Math.sin(elapsed * (critical ? 14 : 8)) * 0.16 : 1;
    const glowRadius = flaskHeight * (warning ? 1.28 : 1.1);
    const glowColor = critical ? "239, 81, 64" : "241, 134, 72";
    const heatGlow = context.createRadialGradient(x, y, 2, x, y, glowRadius);
    heatGlow.addColorStop(0, `rgba(${glowColor}, ${heatRatio * (warning ? 0.34 : 0.26) * glowPulse})`);
    heatGlow.addColorStop(1, `rgba(${glowColor}, 0)`);
    context.fillStyle = heatGlow;
    context.fillRect(x - glowRadius, y - glowRadius, glowRadius * 2, glowRadius * 2);
  }

  context.beginPath();
  context.moveTo(x - halfWidth * 0.22, y - halfHeight);
  context.lineTo(x + halfWidth * 0.22, y - halfHeight);
  context.lineTo(x + halfWidth * 0.22, y - halfHeight * 0.3);
  context.bezierCurveTo(x + halfWidth * 0.22, y - halfHeight * 0.08, x + halfWidth * 0.92, y, x + halfWidth * 0.92, y + halfHeight * 0.38);
  context.quadraticCurveTo(x + halfWidth * 0.92, y + halfHeight, x, y + halfHeight);
  context.quadraticCurveTo(x - halfWidth * 0.92, y + halfHeight, x - halfWidth * 0.92, y + halfHeight * 0.38);
  context.bezierCurveTo(x - halfWidth * 0.92, y, x - halfWidth * 0.22, y - halfHeight * 0.08, x - halfWidth * 0.22, y - halfHeight * 0.3);
  context.closePath();

  context.fillStyle = "rgb(192 224 206 / 15%)";
  context.fill();
  context.save();
  context.clip();
  const fillHeight = (flask.amount / flask.capacity) * flaskHeight * 0.68;
  const liquid = context.createLinearGradient(0, y + halfHeight - fillHeight, 0, y + halfHeight);
  if (flask.liquidType === "impure") {
    liquid.addColorStop(0, "rgb(204 157 93 / 74%)");
    liquid.addColorStop(1, "rgb(123 88 52 / 52%)");
  } else {
    liquid.addColorStop(0, "rgb(147 209 177 / 74%)");
    liquid.addColorStop(1, "rgb(79 138 112 / 45%)");
  }
  context.fillStyle = liquid;
  context.fillRect(x - halfWidth, y + halfHeight - fillHeight, flaskWidth, fillHeight + 2);
  context.restore();

  context.strokeStyle = "rgb(223 228 198 / 88%)";
  context.lineWidth = 2;
  context.stroke();
  context.strokeStyle = "rgb(206 152 87 / 82%)";
  context.lineWidth = 2;
  context.strokeRect(x - halfWidth * 0.28, y - halfHeight - 2, halfWidth * 0.56, 4);

  context.fillStyle = "#d9c69e";
  context.font = `600 ${Math.max(7, height * 0.016)}px "Segoe UI", Arial, sans-serif`;
  context.textAlign = "center";
  context.fillText(flask.label, x, y + halfHeight + height * 0.026);
  context.restore();
}

function drawHeatingVessel(
  width,
  height,
  elapsed,
  pulse,
  vessel = apparatus.vessel,
  heat = apparatus.heat,
  vesselLiquid = apparatus.vesselLiquid,
  steamFlow = apparatus.steamFlow,
) {
  const x = vessel.x * width;
  const y = vessel.y * height + Math.sin(elapsed * 0.7) * height * 0.003;
  const radiusX = vessel.radiusX * width;
  const radiusY = vessel.radiusY * height;
  const neckWidth = radiusX * 0.42;

  context.save();
  const halo = context.createRadialGradient(x, y, radiusY * 0.2, x, y, radiusY * (1.7 + pulse * 0.2));
  halo.addColorStop(0, `rgb(230 151 71 / ${0.08 + heat * 0.11 + pulse * 0.1})`);
  halo.addColorStop(1, "rgb(230 151 71 / 0%)");
  context.fillStyle = halo;
  context.fillRect(x - radiusY * 2, y - radiusY * 2, radiusY * 4, radiusY * 4);

  traceHeatingVessel(x, y, radiusX, radiusY, neckWidth);
  context.fillStyle = "rgb(181 218 197 / 15%)";
  context.fill();
  context.save();
  context.clip();
  const liquidTop = y + radiusY * (0.95 - vesselLiquid * 0.68);
  const liquid = context.createLinearGradient(0, liquidTop, 0, y + radiusY);
  liquid.addColorStop(0, `rgb(222 164 83 / ${0.32 + heat * 0.25})`);
  liquid.addColorStop(1, "rgb(104 113 69 / 72%)");
  context.fillStyle = liquid;
  context.fillRect(x - radiusX - 2, liquidTop, radiusX * 2 + 4, radiusY);
  context.beginPath();
  context.ellipse(x, liquidTop, radiusX * 0.72, Math.max(3, radiusY * 0.08), 0, 0, Math.PI * 2);
  context.fillStyle = "rgb(240 195 113 / 62%)";
  context.fill();
  for (let index = 0; index < 4; index += 1) {
    const bubbleX = x + Math.sin(elapsed * 1.3 + index * 1.9) * radiusX * 0.48;
    const bubbleY = y + radiusY * (0.5 + (index % 2) * 0.2) + Math.cos(elapsed + index) * 2;
    context.beginPath();
    context.arc(bubbleX, bubbleY, Math.max(1.5, radiusX * 0.035), 0, Math.PI * 2);
    context.fillStyle = `rgb(255 224 160 / ${0.26 + heat * 0.5})`;
    context.fill();
  }
  context.restore();

  traceHeatingVessel(x, y, radiusX, radiusY, neckWidth);
  context.strokeStyle = "rgb(229 228 192 / 92%)";
  context.lineWidth = 2.5;
  context.stroke();
  context.strokeStyle = "rgb(216 151 83 / 88%)";
  context.lineWidth = Math.max(2, height * 0.009);
  context.beginPath();
  context.moveTo(x - neckWidth * 0.65, y - radiusY * 1.15);
  context.lineTo(x + neckWidth * 0.65, y - radiusY * 1.15);
  context.moveTo(x - neckWidth / 2, y - radiusY * 0.57);
  context.lineTo(x + neckWidth / 2, y - radiusY * 0.57);
  context.stroke();

  drawMosaicBand(x, y + radiusY * 0.52, radiusX * 1.66, Math.max(7, height * 0.018), 2);
  drawHeatingBase(x, y + radiusY * 1.04, radiusX, height, elapsed, heat);
  drawSteamWisps(x, y - radiusY * 1.16, width, height, elapsed, steamFlow);
  context.restore();
}

function drawSteamWisps(x, y, width, height, elapsed, steamFlow) {
  if (steamFlow <= 0.002) return;

  const intensity = Math.min(1, steamFlow * 36);
  const scale = Math.min(width / 720, height / 420, 1.25);
  context.save();
  context.lineCap = "round";
  for (let index = 0; index < 3; index += 1) {
    const phase = (elapsed * 0.58 + index / 3) % 1;
    const rise = phase * height * 0.09;
    const drift = Math.sin(elapsed * 1.8 + index * 2.4) * width * 0.008;
    const originX = x + (index - 1) * width * 0.006;
    const alpha = (1 - phase) * intensity * 0.3;
    context.beginPath();
    context.moveTo(originX, y - rise);
    context.quadraticCurveTo(
      originX + drift,
      y - rise - height * 0.025,
      originX - drift * 0.45,
      y - rise - height * 0.05,
    );
    context.strokeStyle = `rgba(223, 236, 222, ${alpha})`;
    context.lineWidth = Math.max(1, height * 0.004 * scale) * (1 - phase * 0.45);
    context.stroke();
  }
  context.restore();
}

function traceHeatingVessel(x, y, radiusX, radiusY, neckWidth) {
  context.beginPath();
  context.moveTo(x - neckWidth / 2, y - radiusY * 1.16);
  context.lineTo(x - neckWidth / 2, y - radiusY * 0.57);
  context.bezierCurveTo(x - neckWidth / 2, y - radiusY * 0.34, x - radiusX, y - radiusY * 0.3, x - radiusX, y);
  context.bezierCurveTo(x - radiusX, y + radiusY * 0.82, x - radiusX * 0.52, y + radiusY, x, y + radiusY);
  context.bezierCurveTo(x + radiusX * 0.52, y + radiusY, x + radiusX, y + radiusY * 0.82, x + radiusX, y);
  context.bezierCurveTo(x + radiusX, y - radiusY * 0.3, x + neckWidth / 2, y - radiusY * 0.34, x + neckWidth / 2, y - radiusY * 0.57);
  context.lineTo(x + neckWidth / 2, y - radiusY * 1.16);
  context.closePath();
}

function drawHeatingBase(centerX, top, radius, height, elapsed, heat) {
  context.save();
  context.fillStyle = "#493522";
  context.fillRect(centerX - radius * 0.78, top, radius * 0.2, height * 0.048);
  context.fillRect(centerX + radius * 0.58, top, radius * 0.2, height * 0.048);
  context.fillStyle = "#a37749";
  context.beginPath();
  context.ellipse(centerX, top + height * 0.027, radius * 1.16, height * 0.018, 0, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = "rgb(230 189 126 / 68%)";
  context.lineWidth = 1;
  context.stroke();

  context.fillStyle = "rgb(227 129 59 / 78%)";
  for (let index = 0; index < 3; index += 1) {
    const flameX = centerX + (index - 1) * radius * 0.43;
    const flicker = Math.sin(elapsed * 11 + index * 2) * height * 0.004;
    context.beginPath();
    context.moveTo(flameX - radius * 0.12, top + height * 0.055);
    context.quadraticCurveTo(flameX - radius * 0.04, top + height * (0.025 + flicker), flameX, top + height * 0.035);
    context.quadraticCurveTo(flameX + radius * 0.1, top + height * 0.05, flameX + radius * 0.12, top + height * 0.055);
    context.closePath();
    context.fillStyle = `rgba(236, ${121 + Math.round(heat * 48)}, 64, ${0.46 + heat * 0.4})`;
    context.fill();
  }
  context.restore();
}

function drawMosaicBand(centerX, centerY, bandWidth, bandHeight, variation) {
  const palette = ["#39776c", "#c89a5c", "#8b5350", "#d9bf85"];
  const left = centerX - bandWidth / 2;
  const tileCount = 8;
  const tileWidth = bandWidth / tileCount;

  context.fillStyle = "#35291f";
  context.fillRect(left, centerY - bandHeight / 2, bandWidth, bandHeight);
  for (let index = 0; index < tileCount; index += 1) {
    context.fillStyle = palette[(index + variation) % palette.length];
    context.fillRect(
      left + index * tileWidth + 1,
      centerY - bandHeight * 0.36,
      tileWidth - 2,
      bandHeight * 0.72,
    );
  }
  context.strokeStyle = "rgb(240 205 143 / 66%)";
  context.lineWidth = 1;
  context.strokeRect(left, centerY - bandHeight / 2, bandWidth, bandHeight);
}

function drawHeatGauge(width, height, route = null) {
  const x = route
    ? (route.vessel.x + route.vessel.radiusX + 0.02) * width
    : width * 0.574;
  const top = route
    ? (route.vessel.y - route.vessel.radiusY * 0.55) * height
    : height * 0.548;
  const gaugeHeight = height * 0.105;
  const heat = route ? route.heat : apparatus.heat;

  context.save();
  context.fillStyle = "rgb(36 29 22 / 78%)";
  context.fillRect(x - 4, top - 4, 8, gaugeHeight + 8);
  context.fillStyle = "#d9c498";
  context.fillRect(x - 1, top, 2, gaugeHeight);
  context.fillStyle = "#c8794c";
  context.fillRect(x - 1, top + gaugeHeight * (1 - heat), 2, gaugeHeight * heat);
  context.strokeStyle = "rgb(235 207 159 / 80%)";
  context.strokeRect(x - 4, top - 4, 8, gaugeHeight + 8);
  context.restore();
}

function drawValve(valve, width, height) {
  const x = valve.x * width;
  const y = valve.y * height;
  const radius = Math.max(11, Math.min(width, height) * 0.032);
  const hovered = apparatus.hoveredValveId === valve.id;

  context.save();
  if (hovered || valve.open) {
    const glow = context.createRadialGradient(x, y, radius * 0.4, x, y, radius * 2.2);
    glow.addColorStop(0, hovered ? "rgb(238 202 124 / 28%)" : "rgb(136 211 170 / 22%)");
    glow.addColorStop(1, "rgb(238 202 124 / 0%)");
    context.fillStyle = glow;
    context.fillRect(x - radius * 2.2, y - radius * 2.2, radius * 4.4, radius * 4.4);
  }

  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fillStyle = "#33281e";
  context.fill();
  context.strokeStyle = hovered ? "#f0d091" : "#c68e54";
  context.lineWidth = hovered ? 3 : 2;
  context.stroke();

  context.translate(x, y);
  context.rotate(valve.angle);
  context.strokeStyle = valve.open ? "#a5d6a9" : "#dcb77c";
  context.lineWidth = Math.max(2, radius * 0.16);
  context.lineCap = "round";
  for (let spoke = 0; spoke < 4; spoke += 1) {
    const angle = spoke * Math.PI / 2;
    context.beginPath();
    context.moveTo(Math.cos(angle) * radius * 0.2, Math.sin(angle) * radius * 0.2);
    context.lineTo(Math.cos(angle) * radius * 0.74, Math.sin(angle) * radius * 0.74);
    context.stroke();
  }
  context.beginPath();
  context.moveTo(0, 0);
  context.lineTo(0, -radius * 1.18);
  context.strokeStyle = valve.open ? "#a5d6a9" : "#e4c48b";
  context.lineWidth = Math.max(2, radius * 0.19);
  context.stroke();
  context.beginPath();
  context.arc(0, -radius * 1.18, radius * 0.17, 0, Math.PI * 2);
  context.fillStyle = valve.open ? "#8bd0a4" : "#ddae70";
  context.fill();
  context.beginPath();
  context.arc(0, 0, radius * 0.23, 0, Math.PI * 2);
  context.fillStyle = "#eed39e";
  context.fill();
  context.restore();

  context.fillStyle = hovered ? "#fff0cb" : "#ead2a4";
  context.font = `600 ${Math.max(7, height * 0.016)}px "Segoe UI", Arial, sans-serif`;
  context.textAlign = "center";
  context.fillText(valve.label, x, y - radius - 7);
  if (hovered) {
    context.fillStyle = valve.open ? "#8bd0a4" : "#e2b974";
    context.beginPath();
    context.arc(x + radius + 5, y, 3, 0, Math.PI * 2);
    context.fill();
  }
}

function drawParticles(centerX, centerY, scale, elapsed) {
  for (let index = 0; index < 12; index += 1) {
    const phase = elapsed * 0.42 + index * 1.7;
    const x = centerX + Math.sin(phase * 0.8 + index) * (75 + index * 9) * scale;
    const y = centerY + Math.cos(phase) * (48 + index * 7) * scale;
    const radius = (1 + (index % 3) * 0.35) * scale;
    const opacity = 0.18 + (Math.sin(phase) + 1) * 0.16;

    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fillStyle = `rgb(224 197 132 / ${opacity})`;
    context.fill();
  }
}

function drawPurificationBursts(width, height) {
  const duration = 1.15;
  const scale = Math.max(0.65, Math.min(width / 720, height / 420, 1.25));
  for (const burst of gameState.purificationBursts) {
    const age = gameState.elapsed - burst.startedAt;
    if (age < 0 || age >= duration) continue;

    const progress = age / duration;
    const alpha = (1 - progress) * 0.82;
    const centerX = burst.x * width;
    const centerY = burst.y * height;
    const spread = (10 + progress * 30) * scale;
    const color = burst.x < 0.5 ? "235, 192, 116" : "174, 231, 207";
    for (let index = 0; index < 9; index += 1) {
      const angle = (index / 9) * Math.PI * 2 - Math.PI / 2 + progress * 0.45;
      const x = centerX + Math.cos(angle) * spread;
      const y = centerY + Math.sin(angle) * spread;
      const radius = Math.max(1, (2.2 - progress) * scale);
      context.beginPath();
      context.moveTo(x, y - radius);
      context.lineTo(x + radius * 0.7, y);
      context.lineTo(x, y + radius);
      context.lineTo(x - radius * 0.7, y);
      context.closePath();
      context.fillStyle = `rgba(${color}, ${alpha})`;
      context.fill();
    }
  }
}

function drawOutcomeEffect(width, height) {
  if (!gameState.outcomeEffect) return;
  const duration = gameState.outcomeEffect.type === "success" ? 1.25 : 0.8;
  const progress = (gameState.elapsed - gameState.outcomeEffect.startedAt) / duration;
  if (progress < 0 || progress >= 1) return;

  context.save();
  if (gameState.outcomeEffect.type === "failure") {
    const vignette = context.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.24,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72,
    );
    vignette.addColorStop(0, "rgba(133, 42, 34, 0)");
    vignette.addColorStop(1, `rgba(171, 53, 42, ${(1 - progress) * 0.3})`);
    context.fillStyle = vignette;
    context.fillRect(0, 0, width, height);
  } else {
    const glow = context.createRadialGradient(
      width / 2,
      height * 0.72,
      0,
      width / 2,
      height * 0.72,
      Math.max(width, height) * 0.3,
    );
    glow.addColorStop(0, `rgba(238, 204, 129, ${(1 - progress) * 0.16})`);
    glow.addColorStop(1, "rgba(238, 204, 129, 0)");
    context.fillStyle = glow;
    context.fillRect(0, 0, width, height);
  }
  context.restore();
}

function drawSceneTransition(width, height) {
  if (gameState.sceneTransitionRemaining <= 0) return;
  const opacity = (gameState.sceneTransitionRemaining / 0.42) * 0.28;
  context.fillStyle = `rgba(12, 16, 13, ${opacity})`;
  context.fillRect(0, 0, width, height);
}

function gameLoop(timestamp) {
  if (gameState.status !== "ready") return;

  try {
    const deltaTime = gameState.lastFrameTime === null
      ? 0
      : Math.min((timestamp - gameState.lastFrameTime) / 1000, 0.05);
    gameState.lastFrameTime = timestamp;

    updateGame(deltaTime);
    renderGame();
    gameState.frame += 1;
    requestAnimationFrame(gameLoop);
  } catch (error) {
    handleGameError(error);
  }
}

function handleGameError(error) {
  gameState.status = "error";
  if (resizeObserver) resizeObserver.disconnect();
  window.removeEventListener("resize", resizeCanvas);
  window.removeEventListener("keydown", handleGlobalKeyboardInput);
  pauseButton.disabled = true;
  tutorialButton.disabled = true;
  statusElement.textContent = "The studio could not be started. Please refresh to try again.";
  statusElement.dataset.state = "error";
  console.error("Fresco Alembic encountered an error:", error);
}

try {
  initializeGame();
} catch (error) {
  const status = document.getElementById("game-status");
  if (status) {
    status.textContent = "The studio could not be started. Please refresh to try again.";
    status.dataset.state = "error";
  }
  console.error("Fresco Alembic initialization failed:", error);
}