// Puts the bench together.
import { Mesh, Object3D, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createCable } from './cable';
import { createHands } from './controls';
import { createDeck, type Cassette, type Spot } from './deck';
import benchUrl from './models/bench.glb?url';
import { createLight, paintLabel, paintNote, paintPanel } from './print';
import { createScope, TIMES, VOLTS } from './scope';
import { startSound, unlockSound, type Noise, type Sound } from './sound';
import { createStage } from './stage';
import { firstTape, fromFile, testTones } from './tapes';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const status = $('status'), picker = $<HTMLInputElement>('song');

let hush = 0;
function say(text: string, stay = false) {
  status.textContent = text;
  clearTimeout(hush);
  if (!stay) hush = window.setTimeout(() => { status.textContent = ''; }, 3200);
}

// Sound starts with the first tap. On phones only the end of a tap counts, so ask at every one until it runs.
let sound: Promise<Sound> | null = null;
const wake = () => (sound ??= startSound().catch((e) => {
  say('Sound could not start. It needs an up-to-date browser and a secure (https) address.', true);
  throw e;
}));
for (const event of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(event, unlockSound);

async function open() {
  const stage = createStage($<HTMLCanvasElement>('view'));
  const { scene: world } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(benchUrl);
  world.traverse((o) => { if (o instanceof Mesh) o.castShadow = o.receiveShadow = true; });
  world.getObjectByName('door_glass')!.traverse((o) => { o.castShadow = false; });
  stage.scene.add(world);

  const hands = createHands(stage, stage.scene, $('controls'), say);
  const player = hands.find('player'), scopeBody = hands.find('scope'), note = hands.find('note'), plug = hands.find('plug');
  const deck = createDeck(stage, hands, say, wake, createLight(hands.find('player_led')));
  const click = (name: Noise) => { void sound?.then((s) => s.noise(name)); };

  // Three tapes: one in the player and two on the bench. The second and third are copies of the first.
  const first = hands.find('tape'), spots: Spot[] = [0, 1].map(() => ({ position: new Vector3(), quaternion: new Quaternion() }));
  const cassette = (node: Object3D, title: string, stripes: string[], home = spots[0]): Cassette => {
    paintLabel(node, title, stripes);
    return { node, home, recording: null, at: 0 };
  };
  const spare = () => { const copy = first.clone(true); stage.scene.add(copy); return copy; };
  const tones = cassette(spare(), 'test tones', ['#27406b', '#3c7a78', '#8fb3a0']);
  const plain = ['#8f8571', '#b9ab8c', '#d8cdb0'];
  const own = cassette(spare(), '', plain, spots[1]);
  const tune = cassette(first, 'press play', ['#d9541e', '#e8a33d', '#3c7a78']);
  tune.make = firstTape;
  tones.make = testTones;
  [tones, own].forEach(deck.reels);
  deck.insert(tune);

  hands.tap([tune.node], 'Tape: press play', () => deck.swap(tune));
  hands.tap([tones.node], 'Tape: test tones', () => deck.swap(tones));
  hands.tap([own.node], 'Blank tape: choose a song of your own', () => {
    if (own.recording && deck.inside !== own) void deck.swap(own); else picker.click();
  });
  picker.addEventListener('change', async () => {
    const file = picker.files?.[0];
    picker.value = '';
    if (!file) return;
    say('Recording your song onto the tape…', true);
    try {
      const recording = await fromFile(file);
      paintLabel(own.node, recording.title, plain);
      if (deck.inside === own) deck.refill(recording);
      else { Object.assign(own, { recording, at: 0 }); await deck.swap(own); }
      say('Your tape is in. Press play.');
    } catch (e) { say((e as Error).message); }
  });

  // Oscilloscope
  const scope = createScope(stage, hands.find('scope_screen'));
  paintPanel(scopeBody,
    { knob_volts: 'VOLTS / DIV', knob_time: 'TIME / DIV', knob_position: 'POSITION', knob_trigger: 'TRIGGER' },
    { knob_intensity: 'INTENSITY', switch_collar: 'POWER', jack_in: 'INPUT' });
  const turn = (fn: () => string) => { click('detent'); return fn(); };
  hands.knob('knob_volts', 'Height', VOLTS.length, 2, (i) => turn(() => { scope.knobs.volts = VOLTS[i]; return `${VOLTS[i]} per square`; }));
  hands.knob('knob_time', 'Time', TIMES.length, 2, (i) => turn(() => { scope.knobs.time = TIMES[i]; return `${TIMES[i]} ms per square`; }));
  hands.knob('knob_position', 'Move the line up or down', 25, 12, (i) => { scope.knobs.position = (i - 12) / 4; return `${(i - 12) / 4} squares`; });
  hands.knob('knob_trigger', 'Trigger: where the picture starts', 25, 12, (i) => { scope.knobs.trigger = (i - 12) / 4; return `${(i - 12) / 4} squares`; });
  hands.knob('knob_intensity', 'Brightness', 11, 7, (i) => { scope.knobs.bright = i / 10; return `${i * 10}%`; });
  hands.knob('knob_volume', 'Volume', 21, 14, (i) => {
    void sound?.then((s) => s.volume.gain.setTargetAtTime((i / 20) ** 2 * 1.4, s.ctx.currentTime, 0.02));
    return `${i * 5}%`;
  });
  const lever = hands.find('switch_power'), led = createLight(hands.find('scope_led'));
  const flip = () => {
    scope.power(!scope.on);
    lever.rotation.x += scope.on ? -0.7 : 0.7;
    led(scope.on);
    click('toggle');
    say(scope.on ? 'Power on' : 'Power off');
  };
  lever.rotation.x -= 0.35;                                    // up is on
  led(true);
  hands.tap([lever, hands.find('switch_collar')], 'Power switch', flip);

  // Cable
  const ear = hands.find('jack_ear'), input = hands.find('jack_in');
  const cable = createCable(stage, plug, input, ear, async (plugged) => {
    click('plug');
    scope.listen(plugged ? (await wake()).ear : null);
    say(plugged ? 'Connected. Play something and watch the screen.' : 'Disconnected');
  });
  hands.tap([plug, cable.line, ear, input], 'Cable: connect the player to the oscilloscope', () => void cable.toggle());

  paintNote(note);

  /** Side by side on wide screens, one behind the other on tall ones. */
  function arrange() {
    stage.resize();
    const tall = stage.camera.aspect < 0.95;
    const put = (node: Object3D, x: number, z: number, turned = 0) => { node.position.set(x, 0, z); node.rotation.set(0, turned, 0); };
    const mark = (spot: Spot, x: number, z: number, turned: number) => {
      spot.position.set(x, 0, z);
      spot.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), turned);
    };
    put(player, tall ? -5.2 : -9.5, tall ? 13.5 : 4);
    put(scopeBody, tall ? 0 : 9.5, tall ? -15 : -5);
    put(note, tall ? 7.4 : -21.5, tall ? 30 : 8, tall ? -0.06 : 0.12);
    mark(spots[0], tall ? 7.6 : 7, tall ? 14.8 : 12, 0.05);
    mark(spots[1], tall ? 7.6 : 18.2, tall ? 22.2 : 12, -0.07);
    for (const c of [tune, tones, own]) if (deck.inside !== c) {
      c.node.position.copy(c.home.position);
      c.node.quaternion.copy(c.home.quaternion);
    }
    world.updateMatrixWorld(true);
    cable.place(new Vector3(tall ? 6 : 1.5, 0.42, tall ? 1 : 5), new Vector3(-1, 0, 0.35));
    if (tall) stage.frame(28, stage.camera.aspect > 0.6 ? 66 : 56, new Vector3(0, 3.5, 5), 0.96);
    else stage.frame(60, 37, new Vector3(-0.8, 4.6, 1), 0.68);
  }
  arrange();
  addEventListener('resize', arrange);
  say('');
  document.documentElement.dataset.ready = 'true';
}

open().catch((e) => {
  console.error(e);
  say('The bench could not be set up. This page needs a browser with 3D graphics (WebGL) switched on.', true);
});
