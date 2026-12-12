import { trackAnalyticsEvent, trackGameOver, trackGameStart, trackGameWin } from './analytics';
import { audio } from './audio';
import { soundForGameEvent } from './audioEvents';
import { getCommunityLevel } from './communityLevel';
import { BrowserInputManager } from './input';
import { loadLevelDefinition } from './loader';
import { FIRST_LEVEL, nextOrFirstMapName } from './levelProgression';
import { formatLevelDiagnostics, validateLevelDefinition } from './levelValidation';
import { Renderer } from './render';
import {
  clearGameSave,
  createGameSave,
  loadGameSave,
  restoreGameState,
  storeGameSave,
  type GameSaveSlot,
  type SaveActionResult,
} from './saveSystem';
import { GameSimulation } from './simulation';
import { gameStateFromLevelDefinition } from './stateFactory';
import { VirtualJoystick } from './touchControls';
import { t } from './i18n';
import type { GameAction } from './actions';
import type { GameState } from './types';

const DEATH_ANIMATION_SECONDS = 0.8;
const DEATH_RESTART_DELAY_SECONDS = 2;

export interface BrowserGameRuntimeOptions {
  container: HTMLElement;
  initialMap: string;
  initialCommunityId?: string;
  restoreSavedGame?: boolean;
  validateLevels?: boolean;
}

export class BrowserGameRuntime {
  private renderer?: Renderer;
  private joystick?: VirtualJoystick;
  private input?: BrowserInputManager;
  private simulation?: GameSimulation;
  private animationFrame = 0;
  private lastFrameTime = 0;
  private currentMap: string;
  private currentCommunityId: string | null = null;
  private deathTimer = 0;
  private loadingLevel = false;
  private saveSlot: GameSaveSlot | null = loadGameSave();
  private autoSaveSignature = '';
  private autoSaveLastWrite = 0;
  private readonly handlePageHide = () => this.autoSaveCurrentGame(true);
  private readonly handleVisibilityChange = () => {
    if (document.visibilityState === 'hidden') this.autoSaveCurrentGame(true);
  };

  constructor(private readonly options: BrowserGameRuntimeOptions) {
    this.currentMap = options.initialMap;
  }

  async start() {
    this.joystick = new VirtualJoystick();
    this.input = new BrowserInputManager((action) => {
      void this.dispatch(action);
    });
    this.input.bindKeyboard();
    const restored = this.options.restoreSavedGame === false
      ? { ok: false, message: t('game.save.none'), slot: null }
      : this.restoreSavedGame();
    if (restored.ok) {
      this.renderer?.setSaveSlot(this.saveSlot, t('game.save.autorestored'));
    } else if (this.options.initialCommunityId) {
      await this.loadCommunityLevel(this.options.initialCommunityId);
    } else {
      await this.loadLevel(this.currentMap);
    }
    window.addEventListener('pagehide', this.handlePageHide);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    audio.playBgMusic();
    this.lastFrameTime = performance.now();
    this.animationFrame = requestAnimationFrame(this.tick);
  }

  stop() {
    if (this.animationFrame) cancelAnimationFrame(this.animationFrame);
    this.input?.unbindKeyboard();
    this.joystick?.destroy();
    this.renderer?.dispose();
    audio.stopBgMusic();
    window.removeEventListener('pagehide', this.handlePageHide);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private async dispatch(action: GameAction) {
    if (!this.simulation || this.renderer?.isDialogOpen()) return;

    if (this.simulation.status() === 'playing' && !this.simulation.isMoving()) {
      this.simulation.state.animation.idleElapsed = 0;
      this.simulation.state.animation.state = 'idle';
    }

    if (action.type === 'restart') {
      await this.reloadCurrentLevel();
      return;
    }

    if ((action.type === 'advance' || action.type === 'confirm') && this.simulation.status() === 'won') {
      if (this.currentCommunityId) return;
      await this.loadLevel(nextOrFirstMapName(this.currentMap));
      return;
    }

    this.simulation.dispatch(action);
  }

  private async reloadCurrentLevel() {
    if (this.currentCommunityId) {
      await this.loadCommunityLevel(this.currentCommunityId);
      return;
    }
    await this.loadLevel(this.currentMap);
  }

  private async loadLevel(mapName: string) {
    if (this.loadingLevel) return;
    this.loadingLevel = true;

    try {
      const level = await loadLevelDefinition(mapName);
      if (this.options.validateLevels !== false) {
        const diagnostics = validateLevelDefinition(level);
        if (diagnostics.length > 0) console.warn(formatLevelDiagnostics(mapName, diagnostics));
      }

      const state = gameStateFromLevelDefinition(level);
      this.currentMap = mapName;
      this.currentCommunityId = null;
      this.syncUrl();
      this.deathTimer = 0;
      this.simulation = new GameSimulation(state);

      if (this.renderer) {
        this.renderer.setState(state);
      } else {
        this.createRenderer(state);
      }
      this.renderer?.draw();
      this.autoSaveCurrentGame(true);
      trackGameStart(state, 'built_in');
      audio.resumeBgMusic();
    } finally {
      this.loadingLevel = false;
    }
  }

  private async loadCommunityLevel(id: string) {
    if (this.loadingLevel) return;
    this.loadingLevel = true;

    try {
      const communityLevel = getCommunityLevel(id);
      if (!communityLevel) throw new Error(`Community level not found: ${id}`);
      const level = communityLevel.level;
      if (this.options.validateLevels !== false) {
        const diagnostics = validateLevelDefinition(level);
        if (diagnostics.length > 0) console.warn(formatLevelDiagnostics(communityLevel.title, diagnostics));
      }

      const state = gameStateFromLevelDefinition(level);
      this.currentMap = level.name;
      this.currentCommunityId = id;
      this.syncUrl();
      this.deathTimer = 0;
      this.simulation = new GameSimulation(state);

      if (this.renderer) {
        this.renderer.setState(state);
      } else {
        this.createRenderer(state);
      }
      this.renderer?.draw();
      this.autoSaveCurrentGame(true);
      trackGameStart(state, 'community');
      audio.resumeBgMusic();
    } finally {
      this.loadingLevel = false;
    }
  }

  private syncUrl() {
    const url = new URL(window.location.href);
    url.searchParams.delete('map');
    url.searchParams.delete('community');
    if (url.href !== window.location.href) window.history.replaceState(null, '', url);
  }

  private createRenderer(state: GameState) {
    this.renderer = new Renderer(state, this.options.container, () => {
      void this.dispatch({ type: 'advance' });
    }, {
      onMove: direction => void this.dispatch({ type: 'move', direction }),
      audioControls: {
        isMuted: () => audio.isMuted(),
        onToggleMute: () => audio.toggleMute(),
        isMusicMuted: () => audio.isMusicMuted(),
        onToggleMusic: () => audio.toggleMusicMute(),
        tap: () => audio.play('tap'),
      },
      savePanel: {
        initialSlot: this.saveSlot,
        onRestartLevel: () => this.restartCurrentLevel(),
        onStartOver: () => this.startNewGame(),
      },
    });
  }

  private autoSaveCurrentGame(force = false): GameSaveSlot | null {
    if (!this.simulation) return null;
    if (this.simulation.isMoving()) return null;
    if (this.simulation.status() === 'dead') return null;

    const now = Date.now();
    const signature = this.createAutoSaveSignature();
    if (!force && signature === this.autoSaveSignature && now - this.autoSaveLastWrite < 2500) return null;

    try {
      const slot = createGameSave(this.simulation.state, this.currentMap, this.currentCommunityId);
      storeGameSave(slot);
      this.saveSlot = slot;
      this.autoSaveSignature = signature;
      this.autoSaveLastWrite = now;
      this.renderer?.setSaveSlot(slot);
      return slot;
    } catch {
      this.renderer?.setSaveSlot(this.saveSlot, t('game.save.denied'));
      return null;
    }
  }

  private createAutoSaveSignature(): string {
    if (!this.simulation) return '';
    const { state } = this.simulation;
    return [
      this.currentCommunityId ?? this.currentMap,
      this.simulation.status(),
      state.stats.steps,
      Math.floor(state.stats.timeElapsed / 2),
      state.inventory.carrots,
      state.player.pos.x,
      state.player.pos.y,
      state.won ? 1 : 0,
    ].join(':');
  }

  private restoreSavedGame(): SaveActionResult {
    if (this.loadingLevel) return { ok: false, message: t('game.save.loading') };
    this.saveSlot = loadGameSave();
    if (!this.saveSlot) return { ok: false, message: t('game.save.none'), slot: null };

    const state = restoreGameState(this.saveSlot);
    if (!state) {
      clearGameSave();
      this.saveSlot = null;
      this.renderer?.setSaveSlot(null, t('game.save.corrupt'));
      return { ok: false, message: t('game.save.corrupt'), slot: null };
    }

    this.currentMap = this.saveSlot.currentMap;
    this.currentCommunityId = this.saveSlot.currentCommunityId;
    this.syncUrl();
    this.deathTimer = 0;
    this.simulation = new GameSimulation(state);
    if (this.renderer) this.renderer.setState(state);
    else this.createRenderer(state);
    this.autoSaveSignature = this.createAutoSaveSignature();
    this.autoSaveLastWrite = Date.now();
    this.renderer?.setSaveSlot(this.saveSlot, t('game.save.autorestored'));
    this.renderer?.draw();
    trackGameStart(state, this.currentCommunityId ? 'community' : 'built_in');
    return { ok: true, message: t('game.save.autorestored'), slot: this.saveSlot };
  }

  private async startNewGame(): Promise<SaveActionResult> {
    if (this.loadingLevel) return { ok: false, message: t('game.save.loading') };
    clearGameSave();
    this.saveSlot = null;
    this.autoSaveSignature = '';
    this.autoSaveLastWrite = 0;
    this.renderer?.setSaveSlot(null, t('game.save.clearedStarting'));
    await this.loadLevel(FIRST_LEVEL);
    this.renderer?.setSaveSlot(this.saveSlot, t('game.save.newStarted'));
    return { ok: true, message: t('game.save.newStarted'), slot: this.saveSlot };
  }

  private async restartCurrentLevel(): Promise<SaveActionResult> {
    if (this.loadingLevel) return { ok: false, message: t('game.save.loading') };
    await this.reloadCurrentLevel();
    return { ok: true, message: t('game.restart.currentStarted'), slot: this.saveSlot };
  }

  private tick = (now: number) => {
    const dt = Math.min((now - this.lastFrameTime) / 1000, 0.05);
    this.lastFrameTime = now;

    if (this.simulation && !this.renderer?.isDialogOpen()) {
      if (this.simulation.status() === 'dead') {
        this.deathTimer += dt;
        this.simulation.state.animation.deathElapsed = this.deathTimer;
        this.renderer?.setDeathOverlayVisible(this.deathTimer >= DEATH_ANIMATION_SECONDS);
        if (this.deathTimer > DEATH_RESTART_DELAY_SECONDS) {
          void this.reloadCurrentLevel();
        }
      } else if (this.simulation.status() === 'playing') {
        this.renderer?.setDeathOverlayVisible(false);
        const joystickDirection = this.joystick?.consumeDirection(this.simulation.isMoving());
        if (joystickDirection) this.simulation.dispatch({ type: 'move', direction: joystickDirection });

        const moving = this.simulation.isMoving();
        const step = this.simulation.update(dt);
        if (moving && !this.simulation.isMoving() && step.status === 'playing') {
          audio.play('move');
        }
        for (const event of step.events) {
          const sound = soundForGameEvent(event);
          if (sound) audio.play(sound);
          this.trackSimulationEvent(event);
        }
        if (this.simulation.status() === 'dead') {
          this.deathTimer = 0;
          this.simulation.state.animation.deathElapsed = 0;
          this.renderer?.setDeathOverlayVisible(false);
        }
        this.autoSaveCurrentGame();
      }

      this.renderer?.draw();
    }

    this.animationFrame = requestAnimationFrame(this.tick);
  };

  private trackSimulationEvent(event: string) {
    if (!this.simulation) return;
    if (event === 'Goal reached' || event === 'Level complete!') {
      trackGameWin(this.simulation.state);
    } else if (event === 'Hit trap') {
      trackGameOver(this.simulation.state);
    } else if (event === 'Conveyor button toggled') {
      trackAnalyticsEvent('game_conveyor_button');
    } else if (event === 'Stone button toggled') {
      trackAnalyticsEvent('game_stone_button');
    }
  }
}
