// One mono sample per instrument, generated on first use. All music and foley
// share this small palette. Playback speed retunes a sample for each note.
export const SAMPLE_RATE = 32000;
const TAU = Math.PI * 2;
const { sin, exp } = Math;

const instruments = {
  // A plucked string with a short pick transient and slightly stretched partials.
  string: [
    1.65,
    (t, noise) => {
      const p = TAU * 220 * t + 0.14 * (1 - exp(-60 * t));
      return (
        (0.59 * sin(p) + 0.13 * sin(1.002 * p)) * exp(-3.7 * t) +
        (0.19 * sin(2.001 * p) + 0.08 * sin(3.004 * p)) * exp(-8 * t) +
        0.15 * noise * exp(-95 * t)
      );
    },
  ],
  // A soft mallet striking a tuned tine. Upper modes die before the root.
  bell: [
    1.35,
    (t) => {
      const p = TAU * 523.251 * t;
      return (
        (0.52 * sin(p) + 0.18 * sin(1.003 * p)) * exp(-4.2 * t) +
        0.17 * sin(2.01 * p) * exp(-8 * t) +
        0.12 * sin(4.12 * p) * exp(-23 * t)
      );
    },
  ],
  flute: [
    1.25,
    (t, noise) => {
      const p = TAU * 440 * t + 0.4 * exp(-45 * t) + 0.22 * sin(TAU * 5 * t) * t;
      return (0.7 * sin(p) + 0.1 * sin(2 * p) + 0.13 * noise) * (1 - exp(-18 * t)) * exp(-2.8 * t * t);
    },
  ],
  pop: [0.19, (t) => sin(TAU * (175 * t + 3.3 * (1 - exp(-75 * t)))) * exp(-26 * t)],
  wood: [0.13, (t, noise) => (0.57 * sin(TAU * 380 * t) + 0.2 * sin(TAU * 594 * t) + 0.46 * noise) * exp(-38 * t)],
  leaves: [0.25, (t, noise) => noise * (0.8 + 0.4 * sin(86 * t) + 0.3 * sin(237 * t)) * exp(-13 * t)],
  bird: [0.19, (t) => sin(TAU * (1430 * t + 4300 * t * t) + 1.6 * sin(91 * t)) * sin((Math.PI * t) / 0.19) ** 2],
} satisfies Record<string, [number, (seconds: number, noise: number) => number]>;

export type Voice = keyof typeof instruments;
export type Play = (voice: Voice, delay: number, gain: number, rate?: number, pan?: number) => void;

export function makeSample(voice: Voice) {
  const [seconds, wave] = instruments[voice];
  const sample = new Float32Array(Math.ceil(seconds * SAMPLE_RATE));
  let noise = 0;
  for (let i = 0; i < sample.length; i++) {
    const t = i / SAMPLE_RATE;
    noise = noise * 0.77 + (Math.random() - 0.5) * 0.46;
    const fade = Math.min(1, t / 0.003, (seconds - t) / 0.025);
    sample[i] = wave(t, noise) * fade;
  }
  return sample;
}

export type SoundEffect =
  | 'move'
  | 'collect'
  | 'key'
  | 'unlock'
  | 'open'
  | 'button'
  | 'stone'
  | 'armed'
  | 'die'
  | 'win'
  | 'tap';

const pitch = (semitones: number) => 2 ** (semitones / 12);

export function playEffect(effect: SoundEffect, play: Play, count: number) {
  const variation = 0.95 + Math.random() * 0.1;
  const ring = (note: number, delay: number, gain = 0.16) => play('bell', delay, gain, pitch(note));
  switch (effect) {
    case 'move':
      play('leaves', 0, 0.043, variation);
      play('pop', 0, 0.064, variation * (count % 2 ? 0.91 : 0.8));
      break;
    case 'collect': {
      const note = [0, 4, 7, 9, 7, 4][count % 6];
      play('leaves', 0, 0.078, 1.3);
      ring(note, 0, 0.136);
      ring(note + 7, 0.075, 0.093);
      break;
    }
    case 'key':
      ring(7, 0);
      ring(12, 0.065);
      ring(16, 0.15, 0.1);
      break;
    case 'unlock':
      play('wood', 0, 0.18, 1.75);
      play('wood', 0.085, 0.22, 0.67);
      ring(7, 0.105, 0.11);
      break;
    case 'open':
      [0, 4, 7, 12].forEach((note, i) => ring(note, 0.19 + i * 0.095, 0.13));
      play('flute', 0.32, 0.095, pitch(3));
      break;
    case 'tap':
      play('pop', 0, 0.11, 2.2);
      break;
    case 'button':
      play('wood', 0, 0.18, 0.85);
      play('pop', 0.075, 0.125, 2);
      break;
    case 'stone':
      play('leaves', 0, 0.1, 0.53);
      play('wood', 0.04, 0.076, 0.7);
      play('wood', 0.12, 0.16, 0.58);
      break;
    case 'armed':
      play('wood', 0, 0.14, 1.8);
      play('wood', 0.047, 0.16, 2.4);
      break;
    case 'die':
      play('leaves', 0, 0.14, 0.7);
      [1.85, 1.55, 1.16, 0.77].forEach((rate, i) => play('pop', i * 0.128, 0.21, rate));
      play('string', 0.44, 0.16, pitch(-2));
      break;
    case 'win':
      [0, 4, 7, 9, 7, 12].forEach((note, i) => ring(note, i * 0.115));
      [3, 7, 10].forEach((note, i) => play('string', 0.56 + i * 0.043, 0.11, pitch(note)));
      play('flute', 0.57, 0.12, pitch(3));
  }
}

// Eight bars of fingerpicking. Two different answering phrases leave rests
// for footsteps and the garden birds. Pitches in this score are MIDI notes.
export const EIGHTH = 0.36;
const chords = [
  [48, 55, 64, 67],
  [45, 57, 60, 64],
  [41, 53, 60, 69],
  [43, 55, 59, 62],
  [40, 52, 59, 67],
  [45, 57, 60, 64],
  [41, 53, 57, 65],
  [43, 55, 62, 67],
];
const melody = [
  [0, 0, 76, 0, 79, 0, 0, 76],
  [72, 0, 0, 0, 69],
  [0, 0, 0, 72, 74, 0, 76],
  [74],
  [0, 0, 67, 0, 71, 0, 72],
  [0, 0, 69],
  [65, 0, 69, 0, 72, 0, 0, 69],
  [67],
  [0, 0, 0, 67, 72, 0, 76],
  [0, 0, 79, 0, 81, 0, 0, 79],
  [76, 0, 0, 0, 72],
  [],
  [71, 0, 74, 0, 79, 0, 0, 76],
  [72, 0, 0, 69, 0, 0, 67],
  [69, 0, 0, 0, 65],
  [67, 0, 0, 0, 0, 0, 62],
];

export function playEighth(index: number, play: Play) {
  const bar = Math.floor(index / 8) % melody.length;
  const beat = index % 8;
  const chord = chords[bar % chords.length];
  const picking = bar % 2 ? [0, -1, 2, 1, -1, 3, 2] : [0, -1, 1, 2, -1, 3, 1];
  const string = chord[picking[beat]];
  if (string) play('string', (beat % 2) * 0.026, beat ? 0.04 : 0.068, pitch(string - 57), -0.23);
  const note = melody[bar][beat];
  if (note && bar < 8) play('flute', 0.01, 0.04, pitch(note - 69), 0.2);
  if (note && bar >= 8) play('bell', 0.01, 0.04, pitch(note - 72), 0.2);
  if (beat === 3 && (bar === 3 || bar === 11)) {
    const side = bar === 3 ? 0.66 : -0.66;
    const rate = 0.93 + Math.random() * 0.16;
    play('bird', 0, 0.013, rate, side);
    play('bird', 0.21, 0.009, rate * 1.13, side);
  }
}
