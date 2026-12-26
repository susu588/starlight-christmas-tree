// Pure Web Audio API dreamy Christmas music-box + multi-layer firework synthesizer
// Zero external MP3 dependencies; firework audio works on user bursts or when music is active.

const NOTE_FREQ = {
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.00, B5: 987.77,
  C6: 1046.50,
};

const MELODY = [
  ['G4', 1], ['C5', 1], ['C5', 0.5], ['D5', 0.5], ['C5', 0.5], ['B4', 0.5],
  ['A4', 1], ['A4', 1], ['A4', 1],
  ['D5', 1], ['D5', 0.5], ['E5', 0.5], ['D5', 0.5], ['C5', 0.5],
  ['B4', 1], ['G4', 1], ['G4', 1],
  ['E5', 1], ['E5', 0.5], ['F5', 0.5], ['E5', 0.5], ['D5', 0.5],
  ['C5', 1], ['A4', 1], ['G4', 0.5], ['G4', 0.5],
  ['A4', 1], ['D5', 1], ['B4', 1], ['C5', 2.5],
  [null, 0.5],
  ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 2.5],
  ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 2.5],
  ['D5', 2], ['D5', 1], ['B4', 2.5],
  ['C5', 2], ['C5', 1], ['G4', 2.5],
  [null, 1],
];

export class MusicBox {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxGain = null;
    this.playing = false;
    this.sfxUnlocked = false;
    this.stepIdx = 0;
    this.timer = null;
    this.beatMs = 430;
    this._lastSfxAt = 0;
  }

  _init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.22;

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.28;

    const delay = this.ctx.createDelay();
    delay.delayTime.value = 0.34;
    const feedback = this.ctx.createGain();
    feedback.gain.value = 0.32;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2600;

    this.master.connect(this.ctx.destination);
    this.master.connect(delay);
    delay.connect(filter);
    filter.connect(feedback);
    feedback.connect(delay);
    filter.connect(this.ctx.destination);

    this.sfxGain.connect(this.ctx.destination);
    this.sfxGain.connect(delay);
  }

  unlockSfx() {
    this._init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.sfxUnlocked = true;
  }

  _playBell(noteName, durationSec) {
    if (!this.ctx || !noteName) return;
    const freq = NOTE_FREQ[noteName];
    if (!freq) return;
    const now = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, now);

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.16;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.36, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(1.2, durationSec * 2.2));

    osc1.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    gain.connect(this.master);

    osc1.start(now);
    osc2.start(now);
    const stopAt = now + Math.max(1.3, durationSec * 2.3);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
  }

  _scheduleNext() {
    if (!this.playing) return;
    const [note, beats] = MELODY[this.stepIdx % MELODY.length];
    this.stepIdx = (this.stepIdx + 1) % MELODY.length;
    const durSec = (beats * this.beatMs) / 1000;
    if (note) {
      this._playBell(note, durSec);
    }
    this.timer = window.setTimeout(() => this._scheduleNext(), beats * this.beatMs);
  }

  toggle() {
    if (this.playing) {
      this.stop();
      return false;
    }
    this.start();
    return true;
  }

  start() {
    this._init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.sfxUnlocked = true;
    if (this.playing) return;
    this.playing = true;
    this._scheduleNext();
  }

  stop() {
    this.playing = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  // Realistic 3-layer firework sound: warm distant bass boom + bloom whoosh + crisp crackle pops
  playFireworkSound(type = 'willow', userTriggered = false) {
    if (!this.playing && !(userTriggered && this.sfxUnlocked)) return;
    if (!this.ctx || this.ctx.state !== 'running') return;

    const nowMs = performance.now();
    if (nowMs - this._lastSfxAt < 110) return;
    this._lastSfxAt = nowMs;

    const now = this.ctx.currentTime;

    // 1) Distant warm bass thump (low-frequency boom)
    const boomOsc = this.ctx.createOscillator();
    const boomGain = this.ctx.createGain();
    boomOsc.type = 'sine';
    boomOsc.frequency.setValueAtTime(92, now);
    boomOsc.frequency.exponentialRampToValueAtTime(34, now + 0.24);
    boomGain.gain.setValueAtTime(0.0001, now);
    boomGain.gain.exponentialRampToValueAtTime(0.28, now + 0.012);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    boomOsc.connect(boomGain);
    boomGain.connect(this.sfxGain);
    boomOsc.start(now);
    boomOsc.stop(now + 0.3);

    // 2) Airy starburst bloom noise
    const dur = type === 'willow' || type === 'crackle' ? 0.65 : 0.48;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.pow(1 - t, 2.2);
      // Add subtle crackle spikes on crackle/willow tails
      const crackle = (type === 'crackle' || type === 'willow') && t > 0.25 && Math.random() < 0.004 ? 2.4 : 1.0;
      data[i] = (Math.random() * 2 - 1) * env * crackle;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(type === 'chrysanthemum' || type === 'crackle' ? 1250 : 720, now);
    filter.Q.value = 0.75;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.22, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(now);
  }
}
