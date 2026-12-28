// Camera, lamp, floor and the drawing loop.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export type Stage = ReturnType<typeof createStage>;
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createStage(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#17130f');
  scene.fog = new THREE.Fog('#17130f', 95, 230);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environmentIntensity = 0.32;

  const lamp = new THREE.SpotLight('#ffdcb0', 17000, 0, 0.62, 0.7);
  lamp.position.set(-30, 62, 26);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  lamp.shadow.camera.near = 30;
  lamp.shadow.camera.far = 130;
  lamp.shadow.bias = -0.0006;
  lamp.shadow.normalBias = 0.16;                             // stops thin stripes on flat surfaces
  lamp.shadow.radius = 5;
  scene.add(lamp, lamp.target);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: '#5c4c3f', roughness: 0.85 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const camera = new THREE.PerspectiveCamera(28, 1, 5, 400);
  const orbit = new OrbitControls(camera, canvas);
  Object.assign(orbit, { enableDamping: true, enablePan: false, minPolarAngle: 0.25, maxPolarAngle: 1.4, minAzimuthAngle: -0.9, maxAzimuthAngle: 0.9 });

  const jobs = new Set<(dt: number) => boolean | void>();
  let dirty = true, last = 0;

  /** Point the camera so an area of this width and height fits any screen shape. */
  function frame(width: number, height: number, target: THREE.Vector3, tilt: number) {
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const distance = Math.max(height / 2 / half, width / 2 / (half * camera.aspect));
    orbit.target.copy(target);
    camera.position.set(0, Math.sin(tilt), Math.cos(tilt)).multiplyScalar(distance).add(target);
    orbit.minDistance = distance * 0.35;
    orbit.maxDistance = distance * 1.25;
    orbit.update();
    dirty = true;
  }

  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));   // sharper than 2x costs phones a lot and shows little
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    camera.updateProjectionMatrix();
    dirty = true;
  }

  /** Run `step` with 0..1 over the given time. */
  function animate(seconds: number, step: (t: number) => void) {
    return new Promise<void>((done) => {
      let t = 0;
      const job = (dt: number) => {
        t = calm ? 1 : Math.min(1, t + dt / seconds);
        step(t * t * (3 - 2 * t));
        if (t === 1) { jobs.delete(job); done(); }
        return true;
      };
      jobs.add(job);
    });
  }

  renderer.setAnimationLoop((now) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    let busy = dirty;
    dirty = false;
    for (const job of jobs) if (job(dt)) busy = true;
    if (orbit.update()) busy = true;
    if (busy) renderer.render(scene, camera);                 // nothing moving means nothing drawn, which saves batteries
  });

  return { renderer, scene, camera, orbit, canvas, jobs, frame, resize, animate, redraw: () => { dirty = true; } };
}
