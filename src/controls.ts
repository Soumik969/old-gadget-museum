// Turns named 3D parts into keys, knobs and things you can tap. Mouse, touch, keyboard and screen readers all work.
import { Object3D, Quaternion, Raycaster, Vector2, Vector3 } from 'three';
import type { Stage } from './stage';

const UP = new Vector3(0, 1, 0);
interface Part { down?(): void; move?(dx: number, dy: number): void; up?(): void; tap?(): void }

export function createHands(stage: Stage, world: Object3D, list: HTMLElement, say: (text: string) => void) {
  const { canvas, camera, orbit } = stage;
  const parts = new Map<Object3D, Part>();
  const ray = new Raycaster();
  let held: { part: Part; x: number; y: number; slack: number; moved: boolean } | null = null, tapped: Part | null = null;

  const find = (name: string) => {
    const node = world.getObjectByName(name);
    if (!node) throw new Error(`The model has no part called "${name}"`);
    return node;
  };

  /** What is under the finger? Fingers are wide, so also try a ring of points around the touch. */
  function pick(e: PointerEvent): Part | null {
    const box = canvas.getBoundingClientRect(), reach = e.pointerType === 'touch' ? 14 : 0;
    for (let i = 0; i < (reach ? 9 : 1); i++) {
      const a = (i * Math.PI) / 4, r = i ? reach : 0;
      const x = e.clientX - box.left + r * Math.cos(a), y = e.clientY - box.top + r * Math.sin(a);
      ray.setFromCamera(new Vector2((x / box.width) * 2 - 1, 1 - (y / box.height) * 2), camera);
      for (let node: Object3D | null = ray.intersectObject(world, true)[0]?.object ?? null; node; node = node.parent) {
        const part = parts.get(node);
        if (part) return part;
      }
    }
    return null;
  }

  canvas.addEventListener('pointerdown', (e) => {
    const part = pick(e);
    if (!part || held) return;
    orbit.enabled = false;                                    // this drag belongs to the part, not to the camera
    held = { part, x: e.clientX, y: e.clientY, slack: e.pointerType === 'touch' ? 11 : 5, moved: false };
    canvas.setPointerCapture(e.pointerId);
    part.down?.();
  }, { capture: true });
  canvas.addEventListener('pointermove', (e) => {
    if (!held) {
      if (e.pointerType === 'mouse' && !e.buttons) canvas.style.cursor = pick(e) ? 'pointer' : '';
      return;
    }
    const dx = e.clientX - held.x, dy = e.clientY - held.y;
    if (Math.hypot(dx, dy) > held.slack) held.moved = true;
    held.part.move?.(dx, dy);
  });
  const release = () => {
    if (!held) return;
    held.part.up?.();
    tapped = held.moved ? null : held.part;
    held = null;
    orbit.enabled = true;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', () => { release(); tapped = null; });
  canvas.addEventListener('click', () => { tapped?.tap?.(); tapped = null; });   // browsers trust a click to open the file picker

  /** A real, invisible page element for every part, for keyboards and screen readers. */
  function twin<T extends HTMLElement>(el: T, label: string) {
    el.setAttribute('aria-label', label);
    el.addEventListener('focus', () => say(label));
    list.append(el);
    return el;
  }

  return {
    find,

    /** A piano key. It goes down when touched and stays part-way down while latched. */
    key(name: string, label: string, press: () => void) {
      const node = find(name), top = node.position.y;
      let depth = 0, wanted = 0, latched = false, touching = false;
      const settle = () => { wanted = touching ? 0.62 : latched ? 0.4 : 0; };
      stage.jobs.add((dt) => {
        if (Math.abs(depth - wanted) < 0.001) return false;
        depth += (wanted - depth) * Math.min(1, dt * 38);
        node.position.y = top - depth;
        return true;
      });
      parts.set(node, { down() { touching = true; settle(); press(); }, up() { touching = false; settle(); } });
      twin(document.createElement('button'), label).addEventListener('click', press);
      return { latch(on: boolean) { latched = on; settle(); } };
    },

    /** A knob with a pointer. Drag right or up to turn it clockwise. */
    knob(name: string, label: string, steps: number, start: number, turned: (step: number) => string) {
      const node = find(name), base = node.quaternion.clone(), turn = new Quaternion();
      const slider = twin(document.createElement('input'), label);
      Object.assign(slider, { type: 'range', min: '0', max: String(steps - 1), step: '1' });
      let value = start, from = start;
      const set = (step: number, tell = true) => {
        value = Math.max(0, Math.min(steps - 1, step));
        const angle = (0.5 - value / (steps - 1)) * Math.PI * 1.5;
        node.quaternion.copy(base).multiply(turn.setFromAxisAngle(UP, angle));
        slider.value = String(value);
        const text = turned(value);
        slider.setAttribute('aria-valuetext', text);
        if (tell) say(`${label}: ${text}`);
        stage.redraw();
      };
      const travel = Math.max(6, 240 / steps);                // finger distance for one step, in pixels
      parts.set(node, {
        down() { from = value; say(`${label}: ${turned(value)}`); },
        move(dx, dy) { const next = from + Math.round((dx - dy) / travel); if (next !== value) set(next); },
      });
      slider.addEventListener('input', () => set(Number(slider.value)));
      set(start, false);
    },

    /** Anything you simply tap. Several parts can share one job. */
    tap(nodes: Object3D[], label: string, job: () => void) {
      for (const node of nodes) parts.set(node, { tap: job });
      twin(document.createElement('button'), label).addEventListener('click', job);
    },
  };
}
