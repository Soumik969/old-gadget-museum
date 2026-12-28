// What is on the tapes: two made by the page itself, plus the visitor's own song.
export interface Recording { title: string; samples: Int16Array; rate: number }
const RATE = 32000;           // plenty for a cassette, and easy on a phone's memory
export const MAX_MINUTES = 10;  // longer songs can run a phone out of memory while they are being read

/** Half the memory of the browser's own format, which matters on phones. */
function pcm(wave: Float32Array) {
  const out = new Int16Array(wave.length);
  for (let i = 0; i < out.length; i++) out[i] = Math.max(-1, Math.min(1, wave[i])) * 32767;
  return out;
}
const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);

/** A placeholder tune, so the player works with nothing to download. Swap in a real track before launch. */
function demoTune(): Recording {
  const beat = 60 / 82, chords = [[50, 57, 60, 65, 69], [43, 53, 57, 59, 64], [48, 55, 59, 64, 67], [45, 55, 60, 64, 67]];
  const rate = 24000, bars = 16, wave = new Float32Array(Math.ceil(rate * (bars * 4 * beat + 3)));
  const made = new Map<string, Float32Array>();                // the same notes come round again, so work each one out once
  const add = (at: number, key: string, seconds: number, shape: (t: number) => number) => {
    let sound = made.get(key);
    if (!sound) made.set(key, sound = Float32Array.from({ length: Math.round(seconds * rate) }, (_, i) => shape(i / rate)));
    const from = Math.round(at * rate);
    for (let i = 0; i < sound.length && from + i < wave.length; i++) wave[from + i] += sound[i];
  };
  const note = (at: number, f: number, length: number, level: number, bell: number) =>
    add(at, [f, length, level].join(), length * 4, (t) => {
      const w = 2 * Math.PI * f * t;
      return level * Math.min(1, t * 250) * Math.exp(-t / length) * Math.sin(w + bell * Math.exp(-t * 7) * Math.sin(w * 2));
    });
  const brush = (at: number, length: number, level: number) =>
    add(at, `brush ${length} ${level}`, length * 6, (t) => level * Math.exp(-t / length) * (Math.random() - Math.random()));
  for (let bar = 0; bar < bars; bar++) {
    const t = 0.4 + bar * 4 * beat, [bass, ...upper] = chords[bar % 4];
    note(t, hz(bass - 12), 0.55, 0.3, 0.3);
    note(t + 2.5 * beat, hz(bass - 12), 0.35, 0.24, 0.3);
    upper.forEach((n, i) => { note(t + i * 0.018, hz(n), 0.9, 0.085, 1.1); note(t + 1.5 * beat + i * 0.018, hz(n), 0.6, 0.06, 0.9); });
    if (bar >= 4) for (let i = 0; i < 8; i++) if (i % 3 !== 1) note(t + i * 0.5 * beat, hz(upper[(i * 3 + bar) % 4] + 12), 0.4, 0.075, 1.6);
    if (bar >= 2) for (let b = 0; b < 4; b++) {
      if (b % 2) brush(t + b * beat, 0.05, 0.16); else note(t + b * beat, 52, 0.09, 0.5, 2.2);
      brush(t + b * beat, 0.012, 0.05);
      brush(t + (b + 0.56) * beat, 0.012, 0.035);
    }
  }
  return { title: 'press play', samples: pcm(wave), rate };
}

/** Pure shapes, seven seconds each. These look best on the oscilloscope. */
export function testTones(): Recording {
  const sine = (p: number) => Math.sin(2 * Math.PI * p);
  const shapes = [sine, (p: number) => (p < 0.5 ? 0.7 : -0.7), (p: number) => 1 - 4 * Math.abs(p - 0.5), (p: number) => 2 * p - 1,
    (p: number) => 0.55 * sine(p) + 0.45 * sine(3 * p), sine].map((f) => Float32Array.from({ length: 1024 }, (_, i) => f(i / 1024)));
  const each = 7, wave = new Float32Array(RATE * each * shapes.length);
  for (let i = 0; i < wave.length; i++) {
    const part = Math.floor(i / RATE / each), t = i / RATE - part * each, edge = Math.min(1, t * 40, (each - 0.3 - t) * 40);
    const swell = part === shapes.length - 1 ? 0.55 + 0.45 * Math.sin(12 * t) : 1;      // the last one slowly breathes
    if (edge > 0) wave[i] = 0.45 * edge * swell * shapes[part][Math.floor(((220 * t) % 1) * 1024)];
  }
  return { title: 'test tones', samples: pcm(wave), rate: RATE };
}

/** The visitor's own file. It is decoded in their browser and never leaves it. */
export async function fromFile(file: File): Promise<Recording> {
  const url = URL.createObjectURL(file), probe = new Audio();
  const seconds = await new Promise<number>((done) => {
    probe.onloadedmetadata = () => done(probe.duration);
    probe.onerror = () => done(NaN);
    probe.src = url;
  });
  URL.revokeObjectURL(url);
  if (seconds > MAX_MINUTES * 60) throw new Error(`That is longer than this tape. ${MAX_MINUTES} minutes is the most it holds.`);
  return decode(await file.arrayBuffer(), file.name.replace(/\.[^.]+$/, ''));
}

async function decode(bytes: ArrayBuffer, title: string): Promise<Recording> {
  const audio = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(bytes)
    .catch(() => { throw new Error('This file could not be read. Try an MP3, M4A or WAV.'); });
  const mono = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const channel = audio.getChannelData(c);
    for (let i = 0; i < mono.length; i++) mono[i] += channel[i] / audio.numberOfChannels;
  }
  return { title, samples: pcm(mono), rate: audio.sampleRate };
}

/** The first tape: src/music/press-play.mp3 (or .m4a) if there is one, otherwise the placeholder tune. */
const TRACK = Object.values(import.meta.glob<string>('./music/press-play.{mp3,m4a}', { query: '?url', import: 'default', eager: true }))[0];
const placeholder = TRACK ? null : new Promise<Recording>((done) => setTimeout(() => done(demoTune()), 800));   // made while nobody is waiting
export const firstTape = async () => placeholder ?? decode(await (await fetch(TRACK)).arrayBuffer(), 'press play');
