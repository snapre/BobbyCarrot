import {
  EIGHTH, makeSample, playEffect, playEighth, SAMPLE_RATE,
  type Play, type SoundEffect, type Voice,
} from './meadow/soundscape';

export type { SoundEffect } from './meadow/soundscape';

const MUTE_STORAGE_KEY = 'bobby-carrot.audio-muted';
const MUSIC_STORAGE_KEY = 'bobby-carrot.music-muted';

function readMute(key: string, fallback = false) {
  try {
    const value = window.localStorage.getItem(key);
    return value === null ? fallback : value === 'true';
  } catch {
    return fallback;
  }
}

function storeMute(key: string, muted: boolean) {
  try {
    window.localStorage.setItem(key, String(muted));
  } catch {
    // Private browsing may only allow session-local settings.
  }
}

function createMixer() {
  const Context = window.AudioContext ?? (window as Window & {
    webkitAudioContext?: typeof AudioContext;
  }).webkitAudioContext;
  if (!Context) return;
  const ctx = new Context();
  const music = ctx.createGain();
  const effects = ctx.createGain();
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -10;
  compressor.knee.value = 8;
  compressor.ratio.value = 4;
  music.connect(compressor);
  effects.connect(compressor);
  compressor.connect(ctx.destination);

  const bank = new Map<Voice, AudioBuffer>();
  function schedule(bus: GainNode, start: number): Play {
    return (voice, delay, gain, rate = 1, pan = 0) => {
      let buffer = bank.get(voice);
      if (!buffer) {
        const pcm = makeSample(voice);
        buffer = ctx.createBuffer(1, pcm.length, SAMPLE_RATE);
        buffer.getChannelData(0).set(pcm);
        bank.set(voice, buffer);
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      const volume = ctx.createGain();
      volume.gain.value = gain;
      source.connect(volume);
      if (pan && ctx.createStereoPanner) {
        const panner = ctx.createStereoPanner();
        panner.pan.value = pan;
        volume.connect(panner);
        panner.connect(bus);
      } else {
        volume.connect(bus);
      }
      source.start(start + delay);
    };
  }
  return { ctx, music, effects, schedule };
}

class AudioManager {
  private mixer?: ReturnType<typeof createMixer>;
  private muted = readMute(MUTE_STORAGE_KEY);
  private musicMuted = readMute(MUSIC_STORAGE_KEY, this.muted);
  private requested = false;
  private held = false;
  private resumeAfter = 0;
  private timer?: number;
  private eighth = 0;
  private nextBeat = 0;
  private counts = new Map<SoundEffect, number>();

  constructor() {
    if (typeof window === 'undefined') return;
    // iOS may interrupt a previously unlocked context. Retry on the next gesture.
    for (const event of ['pointerdown', 'keydown', 'touchend', 'click']) {
      window.addEventListener(event, this.unlock, { passive: true, capture: true });
    }
    document.addEventListener('visibilitychange', () => {
      const ctx = this.mixer?.ctx;
      if (!ctx) return;
      if (document.hidden) {
        this.syncMusic();
        void ctx.suspend().catch(() => {});
      } else {
        this.unlock();
      }
    });
  }

  private unlock = () => {
    if (document.hidden) return;
    if (!this.mixer) {
      try {
        this.mixer = createMixer();
      } catch {
        // Unsupported device or resource limit. Gameplay can continue silently.
        return;
      }
      if (!this.mixer) return;
      this.mixer.ctx.onstatechange = () => this.syncMusic();
      this.syncMusic();
    }
    const { ctx } = this.mixer;
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
  };

  play(effect: SoundEffect, muted = this.muted) {
    if (muted || !this.mixer || document.hidden) return;
    const { ctx, effects, schedule } = this.mixer;
    if ((effect === 'win' || effect === 'die') && this.requested) {
      this.held = true;
      this.resumeAfter = ctx.currentTime + (effect === 'win' ? 1.5 : 1.2);
      this.syncMusic();
    }
    const count = this.counts.get(effect) ?? 0;
    playEffect(effect, schedule(effects, ctx.currentTime + 0.008), count);
    this.counts.set(effect, count + 1);
  }

  playBgMusic() {
    this.requested = true;
    this.syncMusic();
  }

  resumeBgMusic() {
    this.held = false;
    this.syncMusic();
  }

  stopBgMusic() {
    this.requested = this.held = false;
    this.eighth = this.resumeAfter = 0;
    this.syncMusic();
  }

  isMuted() {
    return this.muted;
  }

  toggleMute() {
    this.muted = !this.muted;
    storeMute(MUTE_STORAGE_KEY, this.muted);
    // The old setting applied to both tracks until the first independent change.
    storeMute(MUSIC_STORAGE_KEY, this.musicMuted);
    if (this.mixer) {
      const { ctx, effects } = this.mixer;
      effects.gain.setTargetAtTime(this.muted ? 0 : 1, ctx.currentTime, 0.01);
    }
    return this.muted;
  }

  isMusicMuted() {
    return this.musicMuted;
  }

  toggleMusicMute() {
    this.musicMuted = !this.musicMuted;
    storeMute(MUSIC_STORAGE_KEY, this.musicMuted);
    this.syncMusic();
    return this.musicMuted;
  }

  private syncMusic() {
    if (!this.mixer) return;
    const { ctx, music } = this.mixer;
    if (!this.requested || this.held || this.musicMuted || document.hidden || ctx.state !== 'running') {
      window.clearInterval(this.timer);
      this.timer = undefined;
      music.gain.cancelScheduledValues(ctx.currentTime);
      music.gain.setTargetAtTime(0, ctx.currentTime, 0.034);
      return;
    }
    if (this.timer !== undefined) return;
    this.nextBeat = Math.max(ctx.currentTime + 0.025, this.resumeAfter);
    music.gain.setTargetAtTime(1, this.nextBeat, 0.06);
    // Timers only fill a short queue. AudioContext provides the actual clock.
    const queue = () => {
      if (!this.mixer) return;
      if (this.nextBeat < ctx.currentTime) this.nextBeat = ctx.currentTime + 0.025;
      if (this.nextBeat > ctx.currentTime + 0.18) return;
      playEighth(this.eighth++, this.mixer.schedule(music, this.nextBeat));
      this.nextBeat += EIGHTH;
    };
    queue();
    this.timer = window.setInterval(queue, 80);
  }
}

export const audio = new AudioManager();
