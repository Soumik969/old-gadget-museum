// The audio chain and the small mechanical noises.
import processorUrl from './tape-processor.js?url';

export type Sound = Awaited<ReturnType<typeof startSound>>;

let ctx: AudioContext | null = null;

/** Browsers keep sound off until a tap, and iPhones only listen while the tap is happening. So this must not wait for anything. */
export function unlockSound() {
  if (ctx && ctx.state !== 'running') void ctx.resume();
}

/** Call this from a tap or key press. */
export async function startSound() {
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = 'playback';                     // otherwise an iPhone on silent plays nothing
  ctx = new AudioContext();
  return build(ctx);
}

async function build(ctx: AudioContext) {
  await ctx.audioWorklet.addModule(processorUrl);
  const tape = new AudioWorkletNode(ctx, 'tape', { numberOfInputs: 0, outputChannelCount: [1] });

  // Small speaker: no deep bass, soft treble, a bit of box.
  const filter = (type: BiquadFilterType, frequency: number, gain = 0) => new BiquadFilterNode(ctx, { type, frequency, gain, Q: 0.7 });
  const volume = new GainNode(ctx, { gain: 0.7 });
  const chain: AudioNode[] = [tape, filter('highpass', 140), filter('peaking', 900, 3), filter('lowpass', 8500), volume, ctx.destination];
  chain.reduce((from, to) => (from.connect(to), to));

  // The EAR socket. The oscilloscope listens here, before the volume knob.
  const ear = new AnalyserNode(ctx, { fftSize: 8192, smoothingTimeConstant: 0 });
  tape.connect(ear);

  // Recordings in src/noises are used as soon as they have loaded. Until then, and without them, knock() fills in.
  const clips = new Map<string, AudioBuffer>();
  for (const [path, url] of Object.entries(RECORDED))
    void fetch(url).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)).then((clip) => clips.set(path.slice('./noises/'.length, -4), clip));

  /** pitch in Hz, length in seconds, level 0..1, grit = how much is click rather than thump. */
  function knock(pitch: number, length: number, level: number, grit: number) {
    const buffer = new AudioBuffer({ length: Math.ceil(ctx.sampleRate * length * 4), sampleRate: ctx.sampleRate });
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / ctx.sampleRate;
      data[i] = level * ((1 - grit) * Math.sin(2 * Math.PI * pitch * t * (1 - t)) * Math.exp(-t / length)
        + grit * (Math.random() * 2 - 1) * Math.exp(-t / (length * 0.16)));
    }
    return buffer;
  }

  function noise(name: Noise) {
    const source = new AudioBufferSourceNode(ctx, { buffer: clips.get(name) ?? knock(...NOISES[name]) });
    source.connect(ctx.destination);
    source.start();
  }

  return { ctx, tape, volume, ear, noise };
}

export type Noise = keyof typeof NOISES;
const RECORDED = import.meta.glob<string>('./noises/*.wav', { query: '?url', import: 'default', eager: true });

/** Placeholders. Put recordings called keyDown.wav, keyUp.wav and so on in src/noises to replace them. */
const NOISES = {
  keyDown: [150, 0.045, 0.5, 0.45], keyUp: [230, 0.035, 0.35, 0.5], lid: [95, 0.08, 0.5, 0.35], seat: [170, 0.05, 0.45, 0.4],
  detent: [1400, 0.006, 0.12, 0.6], toggle: [600, 0.016, 0.3, 0.6], plug: [320, 0.03, 0.4, 0.5],
} satisfies Record<string, [number, number, number, number]>;
