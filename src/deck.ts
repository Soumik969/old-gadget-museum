// The cassette player: what each key does, the lid, the reels and swapping tapes.
import { Object3D, Quaternion, Vector3 } from 'three';
import type { createHands } from './controls';
import type { Noise, Sound } from './sound';
import type { Stage } from './stage';
import type { Recording } from './tapes';

export interface Spot { position: Vector3; quaternion: Quaternion }
export interface Cassette {
  node: Object3D;
  home: Spot;                                                  // its place on the bench
  recording: Recording | null;
  make?: () => Recording | Promise<Recording>;                 // fills the tape the first time it is needed
  at: number;
}
type Mode = 'stop' | 'play' | 'ffwd' | 'rewind';

const SPEED: Record<Mode, number> = { stop: 0, play: 1, ffwd: 14, rewind: -14 };
const EMPTY = 1.15, FULL = 2.45;                               // radius of an empty and a full reel, cm
const TAPE_PACE = 4.76;                                        // real cassettes run at 4.76 cm per second
const TOP_SPIN = 26;                                           // faster than this, six-toothed hubs seem to turn backwards on screen
const LID_OPEN = 0.62;                                         // radians
const SEAT = new Vector3(0, -1.57, 4.05);                      // where a tape sits, measured from the lid's hinge

export function createDeck(stage: Stage, hands: ReturnType<typeof createHands>, say: (text: string) => void,
  wake: () => Promise<Sound>, light: (on: boolean) => void) {
  const door = hands.find('player_door'), spindles = [hands.find('spindle_L'), hands.find('spindle_R')];
  let mode: Mode = 'stop', paused = false, inside: Cassette | null = null, busy = false, next: Mode | null = null;
  let lid = 0, lidWanted = 0, speed = 0, sound: Sound | null = null;
  const spin = [0, 0];

  const noise = (name: Noise) => sound?.noise(name);
  const drive = () => sound?.tape.port.postMessage({ speed: paused ? 0 : SPEED[mode] });
  const post = (r: Recording | null, at: number) => sound?.tape.port.postMessage({ samples: r?.samples ?? null, rate: r?.rate ?? 1, at });
  const thread = async () => {                                 // hand the tape in the machine to the audio thread
    const tape = inside;
    if (tape && !tape.recording && tape.make) {
      post(null, 0);                                           // hiss, like the blank start of a tape, until the music has arrived
      tape.recording = await tape.make();
      if (inside !== tape) return;
    }
    post(tape?.recording ?? null, tape?.at ?? 0);
  };

  async function ready() {
    if (sound) return;
    sound = await wake();
    sound.tape.port.onmessage = ({ data }) => {
      speed = data.speed;
      if (inside?.recording) inside.at = data.at;
      if (data.ended) { set('stop'); noise('lid'); say(data.at ? 'End of the tape. Rewind it, or put in another one.' : 'Back at the start.'); }
    };
    void thread();
    drive();
  }

  function set(wanted: Mode) {
    mode = wanted;
    if (mode === 'stop') paused = false;
    for (const name of ['play', 'ffwd', 'rewind'] as const) keys[name].latch(mode === name);
    keys.pause.latch(paused);
    light(mode !== 'stop');
    drive();
  }

  async function run(wanted: Mode) {
    await ready();
    if (busy) { next = wanted; return; }                       // a tape is still going in: do it straight afterwards
    noise('keyDown');
    lidWanted = 0;
    set(wanted);
  }

  const keys = {
    rewind: hands.key('key_rewind', 'Rewind', () => run('rewind')),
    play: hands.key('key_play', 'Play', () => run('play')),
    ffwd: hands.key('key_ffwd', 'Fast forward', () => run('ffwd')),
    stop: hands.key('key_stop', 'Stop, then open the lid', async () => {
      await ready();
      if (busy) return;
      noise(mode === 'stop' ? 'lid' : 'keyUp');
      if (mode === 'stop') lidWanted = lidWanted ? 0 : LID_OPEN;
      set('stop');
    }),
    pause: hands.key('key_pause', 'Pause', async () => {
      await ready();
      noise(paused ? 'keyUp' : 'keyDown');
      paused = !paused;
      keys.pause.latch(paused);
      drive();
    }),
  };

  function reels(c: Cassette) {
    const played = c.recording ? c.at / c.recording.samples.length : 0;
    const area = (full: number) => Math.sqrt(EMPTY ** 2 + full * (FULL ** 2 - EMPTY ** 2));    // areas add up, not radii
    const size = [area(1 - played), area(played)];
    ['pack_L', 'pack_R'].forEach((name, i) => c.node.getObjectByName(name)!.scale.set(size[i], 1, size[i]));
    return size;
  }

  stage.jobs.add((dt) => {
    let moving = false;
    if (Math.abs(lid - lidWanted) > 0.001) {
      lid += (lidWanted - lid) * Math.min(1, dt * 11);
      door.rotation.x = -lid;
      moving = true;
    }
    if (Math.abs(speed) > 0.003) {
      const size = inside ? reels(inside) : [1.8, 1.8];
      size.forEach((r, i) => {
        spin[i] += Math.max(-TOP_SPIN, Math.min(TOP_SPIN, (TAPE_PACE * speed) / r)) * dt;
        spindles[i].rotation.y = spin[i];
        const hub = inside?.node.getObjectByName(i ? 'hub_R' : 'hub_L');
        if (hub) hub.rotation.y = spin[i];
      });
      moving = true;
    }
    return moving;
  });

  /** Carry a tape between a spot and the open lid. */
  async function carry(c: Cassette, spot: Spot, goingIn: boolean) {
    door.updateWorldMatrix(true, false);
    const seat = door.localToWorld(SEAT.clone()), mouth = door.localToWorld(SEAT.clone().add(new Vector3(0, 0, 9)));
    const tilt = door.getWorldQuaternion(new Quaternion());
    stage.scene.attach(c.node);
    const slide = (t: number) => c.node.position.lerpVectors(mouth, seat, t);
    const swing = (t: number) => {
      c.node.position.lerpVectors(spot.position, mouth, t).y += Math.sin(t * Math.PI) * 4;
      c.node.quaternion.slerpQuaternions(spot.quaternion, tilt, t);
    };
    if (goingIn) {
      await stage.animate(0.5, swing);
      await stage.animate(0.28, slide);
      door.attach(c.node);
      noise('seat');
    } else {
      await stage.animate(0.22, (t) => slide(1 - t));
      await stage.animate(0.45, (t) => swing(1 - t));
    }
  }

  return {
    get inside() { return inside; },
    get speed() { return speed; },
    reels,
    /** Put a tape in without any fuss, for the moment the page opens. */
    insert(c: Cassette) {
      door.add(c.node);
      c.node.position.copy(SEAT);
      c.node.quaternion.identity();
      inside = c;
      reels(c);
    },
    /** Same tape, new recording on it. */
    refill(recording: Recording) {
      set('stop');
      Object.assign(inside!, { recording, at: 0 });
      reels(inside!);
      void thread();
      stage.redraw();
    },
    async swap(tape: Cassette) {
      await ready();
      while (busy) await stage.animate(0.1, () => {});         // another tape is still on its way
      if (tape === inside) return;
      busy = true;
      set('stop');
      lidWanted = LID_OPEN;
      noise('lid');
      const old = inside, spot = tape.home, hover = { ...spot, position: spot.position.clone().add(new Vector3(0, 11, 0)) };
      inside = null;
      await stage.animate(0.4, (t) => { tape.node.position.lerpVectors(spot.position, hover.position, t); });
      if (old) { old.home = spot; await carry(old, spot, false); }     // the old tape takes the new one's place on the bench
      await carry(tape, hover, true);
      inside = tape;
      reels(tape);
      void thread();
      lidWanted = 0;
      await stage.animate(0.3, () => {});
      noise('lid');
      busy = false;
      if (next) { void run(next); next = null; }
    },
  };
}
