// Everything printed or handwritten on the bench. Drawn here, so it costs nothing to download.
import { Box3, CanvasTexture, Color, Mesh, MeshStandardMaterial, Object3D, SRGBColorSpace, Vector3 } from 'three';

const INK = '#2a2622', PAPER = '#f1e6cc', PEN = '#27406b';
const PRINT = '"Helvetica Neue", Arial, sans-serif', HAND = '"Bradley Hand", "Segoe Print", "Chalkboard SE", cursive';

export const meshOf = (node: Object3D) => node.getObjectByProperty('isMesh', true) as Mesh;

/** A small lamp that can be lit and put out. */
export function createLight(node: Object3D) {
  const mesh = meshOf(node), material = (mesh.material as MeshStandardMaterial).clone();
  material.emissive = new Color('#ff2408');
  material.emissiveIntensity = 0;
  mesh.material = material;
  return (on: boolean) => { material.emissiveIntensity = on ? 1.6 : 0; };
}

/** Put a drawing on a part. The part gets its own material, so its neighbours keep theirs. */
function paint(node: Object3D, width: number, height: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const map = new CanvasTexture(canvas);
  Object.assign(map, { flipY: false, colorSpace: SRGBColorSpace, anisotropy: 8 });
  const mesh = meshOf(node), old = mesh.material as MeshStandardMaterial;
  const material = old.clone();
  material.color.set('#ffffff');
  material.map?.dispose();
  material.map = map;
  mesh.material = material;
}

export function paintLabel(tape: Object3D, title: string, stripes: string[]) {
  paint(tape.getObjectByName('tape_label')!, 910, 430, (c) => {
    c.fillStyle = PAPER;
    c.fillRect(0, 0, 910, 430);
    stripes.forEach((color, i) => { c.fillStyle = color; c.fillRect(0, 312 + i * 30, 910, 23); });
    c.fillStyle = '#b9ab8c';
    c.fillRect(120, 92, 740, 2);
    c.fillStyle = INK;
    c.font = `700 74px ${PRINT}`;
    c.fillText('A', 42, 92);
    c.font = `600 20px ${PRINT}`;
    c.textAlign = 'center';
    c.fillText('10 MINUTES A SIDE', 455, 421);
    c.textAlign = 'left';
    c.fillStyle = PEN;
    c.font = `700 54px ${HAND}`;
    c.fillText(title, 134, 80, 720);
  });
}

export function paintNote(note: Object3D) {
  paint(note, 512, 512, (c) => {
    c.fillStyle = '#f0dc82';
    c.fillRect(0, 0, 512, 512);
    c.fillStyle = PEN;
    c.font = `700 50px ${HAND}`;
    ['1. press play', '2. plug in the', '    cable', '3. tap the blank', '    tape to hear', '    your own song'].forEach((line, i) => c.fillText(line, 34, 88 + i * 74, 450));
  });
}

/** The scope's front. Scales and names are placed from the knobs themselves, so they always line up. */
export function paintPanel(scope: Object3D, above: Record<string, string>, beside: Record<string, string>) {
  const sizeOf = (node: Object3D) => new Box3().setFromObject(meshOf(node)).getSize(new Vector3());
  const panel = scope.getObjectByName('scope_panel')!, size = sizeOf(panel), k = 64;       // 64 pixels per cm
  paint(panel, Math.round(size.x * k), Math.round(size.y * k), (c) => {
    c.fillStyle = '#c9ccc6';
    c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    c.fillStyle = c.strokeStyle = INK;
    c.lineWidth = 4;
    c.font = `700 30px ${PRINT}`;
    for (const [part, name] of Object.entries({ ...above, ...beside })) {
      const node = scope.getObjectByName(part)!, radius = sizeOf(node).x / 2;
      const x = (node.position.x / size.x + 0.5) * c.canvas.width;
      const y = (1 - (node.position.y - panel.position.y) / size.y) * c.canvas.height;
      if (part.startsWith('knob_')) for (let i = 0; i <= 10; i++) {
        const a = (-0.75 + (1.5 * i) / 10) * Math.PI, r1 = (radius + 0.12) * k, r2 = (radius + 0.32) * k;
        c.beginPath();
        c.moveTo(x + r1 * Math.sin(a), y - r1 * Math.cos(a));
        c.lineTo(x + r2 * Math.sin(a), y - r2 * Math.cos(a));
        c.stroke();
      }
      c.textAlign = part in above ? 'center' : 'left';          // never below: seen from above, a knob hides what is under it
      if (part in above) c.fillText(name, x, y - (radius + (part.startsWith('knob_') ? 0.5 : 0.35)) * k);
      else c.fillText(name, x + (radius + 0.5) * k, y + 11);
    }
  });
}
