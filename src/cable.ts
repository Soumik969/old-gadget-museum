// The cable between the oscilloscope and the player's EAR socket. Tap the plug to connect or disconnect.
import { CatmullRomCurve3, CubicBezierCurve3, Mesh, MeshStandardMaterial, Object3D, Quaternion, TubeGeometry, Vector3 } from 'three';
import type { Stage } from './stage';

const UP = new Vector3(0, 1, 0), THICK = 0.17;
const upOf = (node: Object3D) => UP.clone().applyQuaternion(node.getWorldQuaternion(new Quaternion()));

export function createCable(stage: Stage, plug: Object3D, from: Object3D, socket: Object3D, changed: (on: boolean) => void) {
  const line = new Mesh(new TubeGeometry(), new MeshStandardMaterial({ color: '#1b1a1c', roughness: 0.6 }));
  line.castShadow = line.receiveShadow = true;
  stage.scene.add(line);
  const rest = { position: new Vector3(), quaternion: new Quaternion() };
  let plugged = false, busy = false;

  function draw() {
    plug.updateWorldMatrix(true, false);
    const a = from.getWorldPosition(new Vector3()).addScaledVector(upOf(from), 0.6);
    const b = plug.localToWorld(new Vector3(0, -2.5, 0)), away = upOf(plug).multiplyScalar(-1);
    const bend = new CubicBezierCurve3(a, a.clone().addScaledVector(upOf(from), 9).setY(-3),
      b.clone().addScaledVector(away, 9).setY(-3), b);
    const points = bend.getPoints(36).map((p) => p.setY(Math.max(THICK, p.y)));      // it lies on the bench instead of sinking in
    line.geometry.dispose();
    line.geometry = new TubeGeometry(new CatmullRomCurve3(points), 90, THICK, 8);
    stage.redraw();
  }

  /** The plug's place in the socket: its up axis points the opposite way to the socket's. */
  function seat() {
    const quaternion = new Quaternion().setFromUnitVectors(UP, upOf(socket).multiplyScalar(-1));
    return { position: socket.getWorldPosition(new Vector3()), quaternion };
  }

  return {
    line,
    get plugged() { return plugged; },
    place(position: Vector3, pointing: Vector3) {
      rest.position.copy(position);
      rest.quaternion.setFromUnitVectors(UP, pointing.clone().normalize());
      const spot = plugged ? seat() : rest;
      plug.position.copy(spot.position);
      plug.quaternion.copy(spot.quaternion);
      draw();
    },
    async toggle() {
      if (busy) return;
      busy = true;
      if (plugged) changed(plugged = false);
      const going = plug.position.distanceTo(rest.position) < 0.01, end = seat(), last = going ? end : rest;
      const outside = end.position.clone().addScaledVector(upOf(socket), 4);          // line up first, then push in
      await stage.animate(0.75, (t) => {
        const s = going ? t : 1 - t, near = Math.min(1, s / 0.75), push = Math.max(0, (s - 0.75) / 0.25);
        plug.position.lerpVectors(rest.position, outside, near).lerp(end.position, push);
        plug.position.y += Math.sin(near * Math.PI) * 3;
        plug.quaternion.slerpQuaternions(rest.quaternion, end.quaternion, near);
        draw();
      });
      plug.position.copy(last.position);
      plug.quaternion.copy(last.quaternion);
      draw();
      busy = false;
      if (going) changed(plugged = true);
    },
  };
}
