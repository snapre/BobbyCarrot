import type { GameState } from './types';
import { trackButtonClick, trackShareClick } from './analytics';
import { createShareCard, type ShareCardResult } from './shareCard';
import { MeadowScene } from './meadow/scene';
import { keyColor } from './meadow/mechanisms';
import type { MoveDirection } from './actions';
import { gameWordmark } from './meadow/lettering';
import './meadow/interface.css';
import { appUrl } from './paths';
import type { GameSaveSlot, SaveActionResult } from './saveSystem';
import { language, languageToggleLabel, languageToggleText, t, toggleLanguage } from './i18n';

type SaveActionHandler = () => SaveActionResult | Promise<SaveActionResult>;

interface RestartControls {
  initialSlot: GameSaveSlot | null;
  onRestartLevel: SaveActionHandler;
  onStartOver: SaveActionHandler;
}

interface RestartDialogElements {
  root: HTMLElement;
  title: HTMLElement;
  body: HTMLElement;
  currentButton: HTMLButtonElement;
  startOverButton: HTMLButtonElement;
}

interface DeathOverlayElements {
  root: HTMLElement;
  title: HTMLElement;
}

interface AudioControls {
  isMuted: () => boolean;
  onToggleMute: () => boolean;
  isMusicMuted: () => boolean;
  onToggleMusic: () => boolean;
  tap: () => void;
}

interface ShareDialogElements {
  root: HTMLElement;
  title: HTMLElement;
  close: HTMLButtonElement;
  image: HTMLImageElement;
  status: HTMLElement;
  download: HTMLAnchorElement;
  nativeShare: HTMLButtonElement;
  mobileHint: HTMLElement;
}

function icon(path: string) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS(svg.namespaceURI, 'path');
  shape.setAttribute('d', path);
  svg.append(shape);
  return svg;
}

// Original, loosely inked stamps with the same two inks as the lettering.
const stamps = {
  flag: '<path fill="#c44869" d="M15 10Q24 3 33 8T55 6L53 33Q45 38 34 34T15 36Z"/><path d="M14 7 12 56M6 57l17-2M16 17l7-3M44 29l5-2"/><circle cx="14" cy="6" r="3" fill="currentColor"/>',
  clock:
    '<path fill="#f3d9af" d="M30 11Q53 10 56 32T34 58Q10 61 8 38T30 11Z"/><path d="m25 5 13-1M32 6v4M48 15l6-6m-3-3 6 6"/><path fill="#fff2d8" d="M31 16Q50 16 50 35T32 53Q13 53 13 35T31 16Z" stroke-width="2"/><path d="m32 23-1 12 11 5"/><circle cx="31" cy="35" r="2.6" fill="#c44869"/>',
  restart:
    '<path fill="#ecd2ab" d="M16 23Q29 1 49 15C64 27 57 56 36 57Q13 59 9 40L19 37C26 57 55 44 43 25Q33 14 23 27L35 31 9 36 5 10Z"/><path d="m51 20 3 7M35 52l7-2" stroke-width="2"/>',
  share:
    '<path fill="#f2d8ae" d="M5 22 53 18 59 52 9 57Z"/><path fill="#ffefd3" d="m6 22 27 17 20-21Z"/><path d="m11 54 16-17M56 51 40 36"/><path fill="#c44869" d="M21 18Q27 7 40 10L42 3 57 14 36 23 38 17Q30 14 21 18Z"/>',
  carrot:
    '<path fill="#87a162" d="M37 23C19 9 31 3 37 15 45-5 55 3 45 16 67 5 65 24 43 24Z"/><path fill="#eb8b48" d="M5 57Q9 37 25 19C33 10 54 26 44 36 28 51 5 61 5 57Z"/><path d="m20 27 6 5m5 13-4-4m-15 2 4 3m20-24 4 4" stroke-width="2.7"/>',
  gear: '<path fill="currentColor" stroke-width="2" fill-rule="evenodd" d="M26 4h12l2 8 5 2 8-4 6 10-6 6 1 6 7 5-4 11-9-1-4 4-1 8-12 2-3-8-6-2-8 4-7-9 5-7-1-6-8-4 2-12 9 1 5-5V6Z M32 20C16 20 16 45 33 44S48 19 32 20Z"/>',
  arrow: '<path fill="currentColor" stroke-width="2" d="M5 32 35 6 35 21 58 21 57 42 35 43 36 58Z"/>',
};

function stamp(name: keyof typeof stamps) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'game-stamp');
  svg.innerHTML = stamps[name];
  return svg;
}

export class Renderer {
  private readonly world: MeadowScene;
  private readonly keys = document.createElement('div');
  private readonly hint = document.createElement('div');
  private readonly musicButton = document.createElement('button');
  private readonly menu = document.createElement('details');
  private readonly viewObserver = new ResizeObserver(() => this.resize());
  private readonly escape = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      this.closeShareDialog();
      this.closeRestartDialog();
      this.menu.open = false;
    }
  };
  private readonly audioControls?: AudioControls;
  private readonly restartControls?: RestartControls;
  private restartDialog?: RestartDialogElements;
  private saveSlot: GameSaveSlot | null = null;
  private restartBusy = false;
  private readonly handleResize = () => this.resize();
  private readonly stage: HTMLDivElement;
  private readonly hudTimeLabel: HTMLElement;
  private readonly hudTime: HTMLElement;
  private readonly hudLevelLabel: HTMLElement;
  private readonly hudLevel: HTMLElement;
  private readonly hudRemainLabel: HTMLElement;
  private readonly hudRemain: HTMLElement;
  private readonly winTitle: HTMLElement;
  private readonly winTimeLabel: HTMLElement;
  private readonly winTime: HTMLElement;
  private readonly winStepsLabel: HTMLElement;
  private readonly winSteps: HTMLElement;
  private readonly winButton: HTMLButtonElement;
  private readonly deathTitle: HTMLElement;
  private readonly editorLink?: HTMLAnchorElement;
  private readonly languageButton?: HTMLButtonElement;
  private readonly restartButton?: HTMLButtonElement;
  private readonly shareButton?: HTMLButtonElement;
  private readonly soundButton?: HTMLButtonElement;
  private shareDialog?: ShareDialogElements;
  private shareCard?: ShareCardResult;
  private shareBusy = false;
  private renderedLanguage = language();
  private deathOverlayVisible = false;
  public readonly canvas: HTMLCanvasElement;

  constructor(
    private state: GameState,
    container: HTMLElement,
    private readonly onAdvance: () => void,
    options: {
      onMove?: (direction: MoveDirection) => void;
      savePanel?: RestartControls;
      audioControls?: AudioControls;
    } = {},
  ) {
    this.audioControls = options.audioControls;
    this.restartControls = options.savePanel;
    this.saveSlot = options.savePanel?.initialSlot ?? null;
    this.stage = document.createElement('div');
    this.stage.className = 'game-stage';

    this.canvas = document.createElement('canvas');
    this.world = new MeadowScene(this.canvas);
    this.world.load(state);
    this.canvas.setAttribute('aria-label', t('game.canvas'));

    const hud = document.createElement('div');
    hud.className = 'game-hud';
    hud.setAttribute('aria-label', t('game.status'));

    const timePill = this.createHudPill('game.hud.time', 'time');
    const levelPill = this.createHudPill('game.hud.level', 'level');
    const remainPill = this.createHudPill('game.hud.remain', 'remain');
    this.hudTimeLabel = timePill.label;
    this.hudTime = timePill.value;
    this.hudLevelLabel = levelPill.label;
    this.hudLevel = levelPill.value;
    this.hudRemainLabel = remainPill.label;
    this.hudRemain = remainPill.value;
    levelPill.root.prepend(stamp('flag'));
    timePill.root.prepend(stamp('clock'));
    remainPill.root.prepend(stamp('carrot'));
    hud.append(levelPill.root, timePill.root);
    this.keys.className = 'game-keys';
    this.hint.className = 'game-hint';

    const winOverlay = this.createWinOverlay();
    this.winTitle = winOverlay.title;
    this.winTimeLabel = winOverlay.time.label;
    this.winTime = winOverlay.time.value;
    this.winStepsLabel = winOverlay.steps.label;
    this.winSteps = winOverlay.steps.value;
    this.winButton = winOverlay.button;
    const deathOverlay = this.createDeathOverlay();
    this.deathTitle = deathOverlay.title;
    const restartOverlay = this.restartControls ? this.createRestartDialog(this.restartControls) : null;

    this.stage.append(this.canvas, hud, this.keys, winOverlay.root, deathOverlay.root);
    if (restartOverlay) this.stage.append(restartOverlay.root);
    if (options.onMove) {
      const favicon = document.createElement('link');
      favicon.rel = 'icon';
      favicon.href = this.world.icon;
      document.head.append(favicon);
      const brand = document.createElement('div');
      brand.className = 'game-brand';
      brand.append(gameWordmark());
      const actions = this.createSceneActions();
      actions.root.prepend(remainPill.root);
      hud.append(this.createMoveCard(options.onMove), actions.restartButton, actions.shareButton);
      this.editorLink = actions.editorLink;
      this.languageButton = actions.languageButton;
      this.restartButton = actions.restartButton;
      this.shareButton = actions.shareButton;
      this.soundButton = actions.soundButton;
      this.stage.append(brand, actions.root, this.hint, this.createShareDialog().root);
      this.stage.addEventListener('click', (event) => {
        if (event.target instanceof Element && event.target.closest('button, summary')) this.audioControls?.tap();
        if (event.target instanceof Node && !this.menu.contains(event.target)) this.menu.open = false;
      });
      this.bindMovement(options.onMove);
    } else {
      hud.append(remainPill.root);
    }
    container.replaceChildren(this.stage);
    this.updateLanguage();
    this.resize();
    this.viewObserver.observe(this.stage);
    window.addEventListener('keydown', this.escape);
    window.visualViewport?.addEventListener('resize', this.handleResize);
  }

  private createMoveCard(move: (direction: MoveDirection) => void) {
    const card = document.createElement('div');
    card.className = 'game-movement';
    const arrows = document.createElement('div');
    for (const direction of ['left', 'up', 'down', 'right'] as const) {
      const key = document.createElement('button');
      key.type = 'button';
      key.dataset.move = direction;
      key.append(stamp('arrow'));
      key.addEventListener('click', () => move(direction));
      arrows.append(key);
    }
    const caption = document.createElement('span');
    caption.textContent = 'W A S D';
    card.append(arrows, caption);
    return card;
  }

  private bindMovement(move: (direction: MoveDirection) => void) {
    let origin: { x: number; y: number; id: number } | undefined;
    this.canvas.addEventListener('pointerdown', (event) => {
      if (event.button || !event.isPrimary || this.menu.open) return;
      origin = { x: event.clientX, y: event.clientY, id: event.pointerId };
      this.canvas.setPointerCapture(event.pointerId);
    });
    this.canvas.addEventListener('pointercancel', () => {
      origin = undefined;
    });
    this.canvas.addEventListener('pointerup', (event) => {
      if (!origin || origin.id !== event.pointerId) return;
      let dx = event.clientX - origin.x,
        dy = event.clientY - origin.y;
      origin = undefined;
      if (Math.hypot(dx, dy) < 14) {
        const player = this.world.playerPosition(this.state);
        dx = event.clientX - player.x;
        dy = event.clientY - player.y;
        if (Math.hypot(dx, dy) < 10) return;
      }
      move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
    });
  }

  dispose() {
    this.viewObserver.disconnect();
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.escape);
    this.world.dispose();
  }

  isDialogOpen() {
    return (
      this.menu.open ||
      this.stage.classList.contains('game-stage--restart-open') ||
      !!this.shareDialog?.root.classList.contains('game-share--open')
    );
  }

  setState(state: GameState) {
    this.state = state;
    this.deathOverlayVisible = false;
    this.world.load(state);
    this.resize();
  }

  setDeathOverlayVisible(visible: boolean) {
    this.deathOverlayVisible = visible;
  }

  resize() {
    const controls = document.querySelector('body > .touch-dpad')?.getBoundingClientRect();
    const width = this.stage.clientWidth,
      height = this.stage.clientHeight;
    const side = controls && controls.width && controls.left > width * 0.6;
    this.world.resize(
      this.state,
      width,
      height,
      !side && controls?.height ? height - controls.top + 8 : 0,
      side ? width - controls.left + 5 : 0,
    );
    this.world.draw();
  }

  private createSceneActions() {
    const actions = document.createElement('nav');
    actions.className = 'game-scene-actions';
    actions.setAttribute('aria-label', t('game.tools'));

    const soundButton = this.audioControls ? this.createSoundButton() : undefined;

    const editorLink = document.createElement('a');
    editorLink.className = 'game-scene-link game-scene-link--editor';
    editorLink.href = appUrl('editor');
    editorLink.textContent = t('game.editor');
    editorLink.setAttribute('aria-label', t('game.editor'));
    editorLink.addEventListener('click', () => trackButtonClick('editor'));

    const languageButton = document.createElement('button');
    languageButton.type = 'button';
    languageButton.className = 'game-scene-link game-scene-link--language';
    languageButton.textContent = languageToggleText();
    languageButton.setAttribute('aria-label', languageToggleLabel());
    languageButton.addEventListener('click', () => {
      trackButtonClick('language');
      toggleLanguage();
      this.updateLanguage();
    });

    const restartButton = document.createElement('button');
    restartButton.type = 'button';
    restartButton.className = 'game-scene-link game-scene-link--restart';
    restartButton.append(stamp('restart'), document.createElement('span'));
    restartButton.setAttribute('aria-label', t('game.restart.open'));
    restartButton.addEventListener('click', () => {
      trackButtonClick('restart_open');
      this.openRestartDialog();
    });

    const shareButton = document.createElement('button');
    shareButton.type = 'button';
    shareButton.className = 'game-scene-link game-scene-link--share';
    shareButton.setAttribute('aria-label', t('game.share.open'));
    shareButton.append(stamp('share'), document.createElement('span'));
    shareButton.addEventListener('click', () => {
      trackShareClick();
      this.menu.open = false;
      this.openShareDialog();
    });

    const githubLink = document.createElement('a');
    githubLink.className = 'game-scene-link game-scene-link--github';
    githubLink.href = 'https://github.com/bobbygame/bobbygame.github.io';
    githubLink.target = '_blank';
    githubLink.rel = 'noopener noreferrer';
    githubLink.setAttribute('aria-label', t('game.github'));
    githubLink.addEventListener('click', () => trackButtonClick('github'));
    githubLink.append(this.createGithubIcon(), document.createTextNode('GitHub'));

    const more = document.createElement('summary');
    more.setAttribute('aria-label', t('game.tools'));
    more.append(stamp('gear'));
    const popup = document.createElement('div');
    popup.className = 'game-menu';
    this.menu.append(more, popup);
    this.musicButton.type = 'button';
    this.musicButton.className = 'game-scene-link game-scene-link--music';
    this.musicButton.append(
      icon(
        'M9 17V5l11-3v12M9 9l11-3M9 17a3.5 2.7 0 1 1-7 0 3.5 2.7 0 1 1 7 0M20 14a3.5 2.7 0 1 1-7 0 3.5 2.7 0 1 1 7 0',
      ),
    );
    this.musicButton.addEventListener('click', () => {
      this.audioControls?.onToggleMusic();
      this.updateSoundButton();
    });
    popup.append(this.musicButton);
    if (soundButton) popup.append(soundButton);
    popup.append(languageButton, editorLink, githubLink);
    actions.append(this.menu);
    return { root: actions, editorLink, languageButton, restartButton, shareButton, soundButton };
  }

  private createSoundButton() {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'game-scene-link game-scene-link--sound';
    button.append(this.createSoundIcon());
    button.addEventListener('click', () => {
      trackButtonClick('sound');
      this.audioControls?.onToggleMute();
      this.updateSoundButton();
    });
    return button;
  }

  private createSoundIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'game-scene-link__icon game-scene-link__icon--stroke');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');

    const speaker = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    speaker.setAttribute('d', 'M4 9v6h4l5 4V5L8 9H4Z');

    const waves = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    waves.setAttribute('class', 'game-sound-icon__wave');
    waves.setAttribute('d', 'M16.5 8.5a5 5 0 0 1 0 7M19.2 5.8a8.8 8.8 0 0 1 0 12.4');

    const slash = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    slash.setAttribute('class', 'game-sound-icon__slash');
    slash.setAttribute('d', 'M4 4l16 16');

    svg.append(speaker, waves, slash);
    return svg;
  }

  private createGithubIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'game-scene-link__icon');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute(
      'd',
      'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82A7.67 7.67 0 0 1 8 3.87c.68 0 1.36.09 2 .26 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z',
    );
    svg.append(path);
    return svg;
  }

  private createShareDialog(): ShareDialogElements {
    const root = document.createElement('div');
    root.className = 'game-share';
    root.setAttribute('aria-live', 'polite');
    root.addEventListener('click', (event) => {
      if (event.target === root) this.closeShareDialog();
    });
    root.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.key === 'Escape') this.closeShareDialog();
    });

    const panel = document.createElement('div');
    panel.className = 'game-share__panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'game-share-title');

    const header = document.createElement('div');
    header.className = 'game-share__header';
    const title = document.createElement('strong');
    title.id = 'game-share-title';
    title.className = 'game-share__title';
    title.textContent = t('game.share.title');
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'game-share__close';
    close.setAttribute('aria-label', t('game.share.close'));
    close.append(icon('M5 5l14 14M19 5 5 19'));
    close.addEventListener('click', () => {
      trackButtonClick('share_close');
      this.closeShareDialog();
    });
    header.append(title, close);

    const preview = document.createElement('div');
    preview.className = 'game-share__preview';
    const image = document.createElement('img');
    image.className = 'game-share__image';
    image.alt = t('game.share.imageAlt');
    image.draggable = false;
    image.tabIndex = -1;
    const status = document.createElement('p');
    status.className = 'game-share__status';
    status.textContent = t('game.share.loading');
    preview.append(image, status);

    const actions = document.createElement('div');
    actions.className = 'game-share__actions';
    const download = document.createElement('a');
    download.className = 'game-share__button game-share__button--primary';
    download.textContent = t('game.share.save');
    download.setAttribute('role', 'button');
    download.addEventListener('click', () => trackButtonClick('share_save'));

    const nativeShare = document.createElement('button');
    nativeShare.type = 'button';
    nativeShare.className = 'game-share__button game-share__button--ghost';
    nativeShare.textContent = t('game.share.native');
    nativeShare.disabled = true;
    nativeShare.addEventListener('click', () => {
      void this.shareNative();
    });
    actions.append(download, nativeShare);

    const mobileHint = document.createElement('p');
    mobileHint.className = 'game-share__hint';
    mobileHint.textContent = t('game.share.mobileHint');

    panel.append(header, preview, actions, mobileHint);
    root.append(panel);
    this.shareDialog = { root, title, close, image, status, download, nativeShare, mobileHint };
    return this.shareDialog;
  }

  private openShareDialog() {
    if (!this.shareDialog) return;
    document.body.classList.add('game-share-modal-open');
    this.shareDialog.root.classList.add('game-share--open');
    this.shareDialog.status.textContent = t('game.share.loading');
    this.shareDialog.nativeShare.disabled = true;
    this.shareDialog.close.focus();
    this.shareDialog.download.removeAttribute('href');
    this.shareDialog.download.removeAttribute('download');
    this.shareDialog.image.removeAttribute('src');
    void this.ensureShareCard();
  }

  private closeShareDialog() {
    document.body.classList.remove('game-share-modal-open');
    this.shareDialog?.root.classList.remove('game-share--open');
  }

  private async ensureShareCard() {
    if (!this.shareDialog || this.shareBusy) return;

    this.shareBusy = true;
    this.shareDialog.status.textContent = t('game.share.loading');
    try {
      this.world.draw();
      const card = await createShareCard(this.canvas);
      this.shareCard = card;
      this.renderShareCard(card);
    } catch {
      this.shareDialog.status.textContent = t('game.share.error');
    } finally {
      this.shareBusy = false;
    }
  }

  private renderShareCard(card: ShareCardResult) {
    if (!this.shareDialog) return;
    this.shareDialog.image.src = card.dataUrl;
    this.shareDialog.status.textContent = t('game.share.ready');
    this.shareDialog.download.href = card.dataUrl;
    this.shareDialog.download.download = card.filename;
    this.shareDialog.nativeShare.disabled = !this.canNativeShare(card);
  }

  private canNativeShare(card: ShareCardResult): boolean {
    if (!navigator.share || typeof File === 'undefined') return false;
    const file = new File([card.blob], card.filename, { type: card.blob.type });
    return !navigator.canShare || navigator.canShare({ files: [file] });
  }

  private async shareNative() {
    if (!this.shareCard || !this.canNativeShare(this.shareCard)) return;
    trackButtonClick('share_native');
    const file = new File([this.shareCard.blob], this.shareCard.filename, { type: this.shareCard.blob.type });
    await navigator.share({
      files: [file],
      title: t('game.share.cardTitle'),
      text: t('game.share.cardSubtitle'),
      url: this.shareCard.siteUrl,
    });
  }

  setSaveSlot(slot: GameSaveSlot | null, message = '') {
    this.saveSlot = slot;
    void message;
    this.updateRestartDialog();
  }

  private createRestartDialog(controls: RestartControls) {
    const root = document.createElement('div');
    root.className = 'game-restart';
    root.setAttribute('aria-live', 'polite');
    root.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.key === 'Escape') this.closeRestartDialog();
    });
    root.addEventListener('click', (event) => {
      if (event.target === root) this.closeRestartDialog();
    });

    const panel = document.createElement('div');
    panel.className = 'game-restart__panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'game-restart-title');

    const title = document.createElement('strong');
    title.id = 'game-restart-title';
    title.className = 'game-restart__title';
    title.textContent = t('game.restart.title');

    const body = document.createElement('p');
    body.className = 'game-restart__body';
    body.textContent = t('game.restart.body');

    const actions = document.createElement('div');
    actions.className = 'game-restart__actions';

    const currentButton = this.createRestartButton(t('game.restart.current'), 'primary');
    const startOverButton = this.createRestartButton(t('game.restart.startOver'), 'ghost');
    currentButton.addEventListener('click', () => {
      trackButtonClick('restart_level');
      this.runRestartAction(controls.onRestartLevel);
    });
    startOverButton.addEventListener('click', () => {
      trackButtonClick('start_over');
      this.runRestartAction(controls.onStartOver);
    });
    actions.append(currentButton, startOverButton);
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'game-share__close';
    cancel.setAttribute('aria-label', t('game.restart.cancel'));
    cancel.append(icon('M5 5l14 14M19 5 5 19'));
    cancel.addEventListener('click', () => this.closeRestartDialog());
    panel.append(cancel, title, body, actions);
    root.append(panel);

    this.restartDialog = {
      root,
      title,
      body,
      currentButton,
      startOverButton,
    };
    this.updateRestartDialog();
    return { root, title, body, currentButton, startOverButton };
  }

  private createRestartButton(label: string, variant: 'primary' | 'ghost' = 'primary') {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `game-restart__button game-restart__button--${variant}`;
    button.textContent = label;
    return button;
  }

  private openRestartDialog() {
    if (!this.restartDialog) return;
    this.stage.classList.add('game-stage--restart-open');
    this.restartDialog.currentButton.focus();
  }

  private closeRestartDialog() {
    this.stage.classList.remove('game-stage--restart-open');
  }

  private runRestartAction(handler: SaveActionHandler) {
    if (this.restartBusy) return;
    this.restartBusy = true;
    this.updateRestartDialog();
    this.closeRestartDialog();
    Promise.resolve(handler())
      .then((result) => {
        if (Object.prototype.hasOwnProperty.call(result, 'slot')) this.saveSlot = result.slot ?? null;
        void result.message;
      })
      .catch(() => {
        return undefined;
      })
      .finally(() => {
        this.restartBusy = false;
        this.updateRestartDialog();
      });
  }

  private updateRestartDialog() {
    if (!this.restartDialog) return;
    this.restartDialog.currentButton.disabled = this.restartBusy;
    this.restartDialog.startOverButton.disabled = this.restartBusy;
  }

  draw() {
    if (this.renderedLanguage !== language()) this.updateLanguage();
    this.world.draw();
    this.drawHud();
    this.drawOverlay();
  }

  private drawHud() {
    const { state } = this;
    const remain = Math.max(0, state.requiredCarrots - state.inventory.carrots);
    const time = Math.floor(state.stats.timeElapsed);
    const level = state.mapName.replace(/^map(?=\d+$)/, '');

    this.updateHudText(this.hudTime, Math.floor(time / 60) + ':' + String(time % 60).padStart(2, '0'));
    this.hint.hidden = state.won || !!state.player.dead || !state.channelOpen;
    this.updateHudText(this.hint, t('game.home'));
    this.updateHudText(this.hudLevel, String(level));
    this.updateHudText(this.hudRemain, String(remain));
    this.drawInventoryKeys();
  }

  private createHudPill(labelKey: string, modifier: string) {
    const root = document.createElement('div');
    root.className = `game-hud__pill game-hud__pill--${modifier}`;

    const labelEl = document.createElement('span');
    labelEl.className = 'game-hud__label';
    labelEl.textContent = t(labelKey);

    const value = document.createElement('strong');
    value.className = 'game-hud__value';
    value.textContent = '0';

    root.append(labelEl, value);
    return { root, label: labelEl, value };
  }

  private updateHudText(target: HTMLElement, value: string) {
    if (target.textContent !== value) target.textContent = value;
  }

  private drawInventoryKeys() {
    const activeKeys = Object.keys(this.state.inventory.keys)
      .filter((key) => this.state.inventory.keys[key])
      .sort((a, b) => Number(a) - Number(b));
    const signature = activeKeys.join(',');
    if (signature === this.keys.dataset.keys) return;
    this.keys.dataset.keys = signature;
    this.keys.replaceChildren(
      ...activeKeys.map((sign) => {
        const key = icon('M12 8a5 5 0 1 1-10 0 5 5 0 1 1 10 0M11 11l10 10m-5-5 3-3m0 6 3-3');
        key.style.color = keyColor(sign);
        return key;
      }),
    );
  }

  private drawOverlay() {
    const { state } = this;

    if (state.won) {
      this.stage.classList.add('game-stage--won');
      this.winButton.disabled = false;
      this.updateHudText(this.winTitle, t('game.win.title'));
      this.updateHudText(this.winTime, String(Math.floor(state.stats.timeElapsed)));
      this.updateHudText(this.winSteps, String(state.stats.steps));
    } else {
      this.stage.classList.remove('game-stage--won');
      this.winButton.disabled = true;
    }

    if (state.player.dead && this.deathOverlayVisible) {
      this.stage.classList.add('game-stage--dead');
      this.updateHudText(this.deathTitle, t('game.tryAgain'));
    } else {
      this.stage.classList.remove('game-stage--dead');
    }
  }

  private createWinOverlay() {
    const root = document.createElement('div');
    root.className = 'game-win';
    root.setAttribute('aria-live', 'polite');

    const panel = document.createElement('div');
    panel.className = 'game-win__panel';

    const title = document.createElement('strong');
    title.className = 'game-win__title';

    const stats = document.createElement('div');
    stats.className = 'game-win__stats';
    const time = this.createWinStat('game.win.timeUsed');
    const steps = this.createWinStat('game.win.steps');
    stats.append(time.root, steps.root);

    const button = document.createElement('button');
    button.className = 'game-win__continue';
    button.type = 'button';
    button.textContent = t('game.win.continue');
    button.disabled = true;
    button.addEventListener('click', () => {
      trackButtonClick('continue');
      this.onAdvance();
    });

    panel.append(title, stats, button);
    root.append(panel);

    return { root, title, time, steps, button };
  }

  private createDeathOverlay(): DeathOverlayElements {
    const root = document.createElement('div');
    root.className = 'game-death';
    root.setAttribute('aria-live', 'polite');

    const panel = document.createElement('div');
    panel.className = 'game-death__panel';

    const title = document.createElement('strong');
    title.className = 'game-death__title';
    title.textContent = t('game.tryAgain');

    panel.append(title);
    root.append(panel);

    return { root, title };
  }

  private createWinStat(labelKey: string) {
    const root = document.createElement('div');
    root.className = 'game-win__stat';

    const labelEl = document.createElement('span');
    labelEl.textContent = t(labelKey);

    const value = document.createElement('strong');
    value.textContent = '0';

    root.append(labelEl, value);
    return { root, label: labelEl, value };
  }

  private updateLanguage() {
    this.renderedLanguage = language();
    this.menu.querySelector('summary')?.setAttribute('aria-label', t('game.tools'));
    this.stage.querySelectorAll<HTMLButtonElement>('[data-move]').forEach((key) => {
      key.title = t('game.touch.' + key.dataset.move);
      key.setAttribute('aria-label', key.title);
    });
    this.canvas.setAttribute('aria-label', t('game.canvas'));
    this.stage.querySelector('.game-hud')?.setAttribute('aria-label', t('game.status'));
    this.stage.querySelector('nav')?.setAttribute('aria-label', t('game.tools'));
    this.hudTimeLabel.textContent = t('game.hud.time');
    this.hudLevelLabel.textContent = t('game.hud.level');
    this.hudRemainLabel.textContent = t('game.hud.remain');
    this.winTimeLabel.textContent = t('game.win.timeUsed');
    this.winStepsLabel.textContent = t('game.win.steps');
    this.winButton.textContent = t('game.win.continue');
    this.deathTitle.textContent = t('game.tryAgain');
    if (this.editorLink) {
      this.editorLink.replaceChildren(icon('m4 16 13-13 4 4-13 13-6 2zM14 6l4 4M5 16l3 3'), t('game.editor'));
      this.editorLink.setAttribute('aria-label', t('game.editor'));
    }
    if (this.languageButton) {
      this.languageButton.replaceChildren(
        icon('M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20M2 12h20M12 2q-9 10 0 20 9-10 0-20'),
        languageToggleText(),
      );
      this.languageButton.setAttribute('aria-label', languageToggleLabel());
    }
    if (this.restartButton) {
      this.restartButton.title = t('game.restart.open');
      this.restartButton.lastElementChild!.textContent = t('game.restart.open');
      this.restartButton.setAttribute('aria-label', t('game.restart.open'));
    }
    if (this.shareButton) {
      this.shareButton.lastElementChild!.textContent = t('game.share.open');
      this.shareButton.setAttribute('aria-label', t('game.share.open'));
    }
    this.updateSoundButton();
    if (this.restartDialog) {
      this.restartDialog.root.querySelector('.game-share__close')?.setAttribute('aria-label', t('game.restart.cancel'));
      this.restartDialog.title.textContent = t('game.restart.title');
      this.restartDialog.body.textContent = t('game.restart.body');
      this.restartDialog.currentButton.textContent = t('game.restart.current');
      this.restartDialog.startOverButton.textContent = t('game.restart.startOver');
      this.updateRestartDialog();
    }
    if (this.shareDialog) {
      this.shareDialog.title.textContent = t('game.share.title');
      this.shareDialog.close.setAttribute('aria-label', t('game.share.close'));
      this.shareDialog.status.textContent = this.shareCard ? t('game.share.ready') : t('game.share.loading');
      this.shareDialog.download.textContent = t('game.share.save');
      this.shareDialog.nativeShare.textContent = t('game.share.native');
      this.shareDialog.mobileHint.textContent = t('game.share.mobileHint');
      this.shareDialog.image.alt = t('game.share.imageAlt');
    }
  }

  private updateSoundButton() {
    if (!this.soundButton || !this.audioControls) return;
    const musicOff = this.audioControls.isMusicMuted();
    this.musicButton.title = t(musicOff ? 'game.music.unmute' : 'game.music.mute');
    this.musicButton.setAttribute('aria-label', this.musicButton.title);
    this.musicButton.setAttribute('aria-pressed', String(musicOff));
    this.musicButton.replaceChildren(this.musicButton.firstElementChild!, this.musicButton.title);
    const muted = this.audioControls.isMuted();
    const label = t(muted ? 'game.audio.unmute' : 'game.audio.mute');
    this.soundButton.classList.toggle('game-scene-link--muted', muted);
    this.soundButton.setAttribute('aria-pressed', String(muted));
    this.soundButton.setAttribute('aria-label', label);
    this.soundButton.setAttribute('title', label);
    this.soundButton.replaceChildren(this.soundButton.firstElementChild!, label);
  }
}
