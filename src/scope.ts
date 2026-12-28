// The oscilloscope: a glowing dot sweeps left to right while the sound pushes it up and down.
import { CanvasTexture, Color, MeshStandardMaterial, Object3D, PointLight, SRGBColorSpace } from 'three';
import { meshOf } from './print';
import type { Stage } from './stage';

const W = 640, H = 512, DIV = 64;                              // 10 x 8 squares on the screen
export const TIMES = [10, 5, 2, 1, 0.5, 0.2, 0.1];             // milliseconds per square
export const VOLTS = [1, 0.5, 0.2, 0.1, 0.05, 0.02];           // sound level per square

/**
 * Where should the sweep start? At the latest place the wave rises through `level` that still
 * leaves a full screen after it. Starting at the same point of the wave every time is what makes
 * the picture stand still. Returns a fraction, because whole samples would make it jitter.
 */
export function findTrigger(data: Float32Array, level: number, span: number) {
  for (let i = data.length - Math.ceil(span) - 2; i > 0; i--)
    if (data[i - 1] < level && data[i] >= level) return i - 1 + (level - data[i - 1]) / (data[i] - data[i - 1]);
  return data.length - span - 2;
}

export function createScope(stage: Stage, screen: Object3D) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d', { alpha: false })!;
  const map = new CanvasTexture(canvas);
  Object.assign(map, { flipY: false, colorSpace: SRGBColorSpace });
  meshOf(screen).material = new MeshStandardMaterial({ color: '#000000', roughness: 1, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 1.5 });
  const glow = new PointLight(new Color('#58ff9a'), 0, 60);
  screen.add(glow);
  glow.position.set(0, 3, 0);

  const knobs = { time: 2, volts: 0.2, position: 0, trigger: 0, bright: 0.7 };
  let on = true, warm = 0, wait = 0, input: AnalyserNode | null = null, data = new Float32Array(0);

  function grid() {
    c.strokeStyle = 'rgba(120, 200, 160, .16)';
    c.lineWidth = 1;
    c.beginPath();
    for (let x = 0; x <= W; x += DIV) { c.moveTo(x, 0); c.lineTo(x, H); }
    for (let y = 0; y <= H; y += DIV) { c.moveTo(0, y); c.lineTo(W, y); }
    for (let x = 0; x <= W; x += DIV / 5) { c.moveTo(x, H / 2 - 5); c.lineTo(x, H / 2 + 5); }
    for (let y = 0; y <= H; y += DIV / 5) { c.moveTo(W / 2 - 5, y); c.lineTo(W / 2 + 5, y); }
    c.stroke();
  }

  stage.jobs.add((dt) => {
    if (!on && warm < 0.004) return false;                     // switched off and cold: nothing to draw
    wait += dt;
    if (!input && warm > 0.98 && wait < 0.08) return false;    // nothing connected: a few pictures a second are enough
    dt = wait;
    wait = 0;
    warm += ((on ? 1 : 0) - warm) * Math.min(1, dt * (on ? 2.2 : 9));
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = `rgba(5, 14, 9, ${1 - Math.exp(-dt * 26)})`;  // old light fades instead of vanishing
    c.fillRect(0, 0, W, H);
    grid();

    let start = 0, span = W;
    if (input) {
      if (data.length !== input.fftSize) data = new Float32Array(input.fftSize);
      input.getFloatTimeDomainData(data);
      span = (knobs.time * 10 * input.context.sampleRate) / 1000;
      start = findTrigger(data, knobs.trigger * knobs.volts, span);
    }
    const middle = H / 2 - knobs.position * DIV, tall = (DIV / knobs.volts) * warm;
    c.beginPath();
    for (let x = 0; x <= W; x += 2) {
      let v = (Math.random() - 0.5) * 0.02 * knobs.volts;      // a whisper of noise keeps a flat line alive
      if (input) {
        const p = start + (x / W) * span, n = Math.max(0, Math.min(data.length - 2, p | 0));
        v += data[n] + (data[n + 1] - data[n]) * (p - n);
      }
      c.lineTo(W / 2 + (x - W / 2) * Math.min(1, warm * 1.6), middle - v * tall);
    }
    c.globalCompositeOperation = 'lighter';
    c.lineJoin = 'round';
    for (const [width, alpha] of [[16, 0.05], [7, 0.16], [2.6, 0.9]]) {
      c.strokeStyle = `rgba(110, 255, 165, ${alpha * knobs.bright * warm})`;
      c.lineWidth = width;
      c.stroke();
    }
    map.needsUpdate = true;
    glow.intensity = 260 * knobs.bright * warm;
    return true;
  });

  return { knobs, listen(to: AnalyserNode | null) { input = to; }, power(now: boolean) { on = now; stage.redraw(); }, get on() { return on; } };
}
