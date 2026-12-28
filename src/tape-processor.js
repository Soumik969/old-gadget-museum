// Runs on the browser's audio thread. Plays a tape at any speed, forwards or backwards,
// so starting, stopping and winding sound like a motor pulling real tape.
class TapeProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = null;
    this.step = 1;         // tape samples per output sample at normal speed
    this.at = 0;           // position on the tape, in tape samples
    this.speed = 0;        // 1 = normal playing speed
    this.target = 0;
    this.time = 0;
    this.quiet = 0;
    this.blocks = 0;
    this.done = false;
    this.still = false;
    this.port.onmessage = ({ data }) => {
      if ('samples' in data) {
        this.samples = data.samples;
        this.step = data.rate / sampleRate;
        this.at = data.at;
      }
      if ('speed' in data) this.target = data.speed;
      this.done = false;
    };
  }

  process(_inputs, [[out]]) {
    const { samples } = this, end = samples ? samples.length - 2 : 0;
    const ramp = 1 - Math.exp(-1 / (sampleRate * (this.target ? 0.07 : 0.05)));
    for (let i = 0; i < out.length; i++) {
      this.speed += (this.target - this.speed) * ramp;
      const t = (this.time += 1 / sampleRate);
      const wobble = 1 + 0.0011 * Math.sin(5.2 * t) + 0.0005 * Math.sin(41 * t);   // motors are never perfectly steady
      const move = this.speed * wobble * this.step;
      let sound = 0;
      if (samples && this.at >= 0 && this.at < end) {
        const width = Math.min(12, Math.max(1, Math.round(Math.abs(move))));       // average when winding fast
        for (let k = 0; k < width; k++) {
          const p = Math.min(end, Math.max(0, this.at + (move * k) / width)), n = p | 0;
          sound += samples[n] + (samples[n + 1] - samples[n]) * (p - n);
        }
        sound /= width * 32768;
        this.at += move;
      }
      const pace = Math.min(1, Math.abs(this.speed));
      const loud = Math.abs(this.speed) > 1.5 ? 0.22 : 1;                          // winding is a quiet chirp
      this.quiet += (loud - this.quiet) * 0.001;
      out[i] = (sound * this.quiet + (Math.random() - 0.5) * 0.006) * pace;        // music plus tape hiss
    }
    if (samples) this.at = Math.min(end, Math.max(0, this.at));
    const ended = !!samples && !this.done && ((this.target > 0 && this.at >= end) || (this.target < 0 && this.at <= 0));
    if (ended) this.done = true;
    const still = !this.target && Math.abs(this.speed) < 0.0005;
    if (still) this.speed = 0;
    if (ended || (still ? !this.still : ++this.blocks % 8 === 0)) this.port.postMessage({ at: this.at, speed: this.speed, ended });
    this.still = still;
    return true;
  }
}
registerProcessor('tape', TapeProcessor);
