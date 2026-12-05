// Synthesized sound for FARLIGHT: everything is built with WebAudio, no
// audio files. The context is created lazily on the first user gesture, so
// importing this module (or running headless) never touches audio hardware.
export function createAudio() {
  const audio = {
    enabled: true,
    ctx: null,
    master: null,
    thrustNodes: null,
    scanOsc: null,
    lastAlarm: 0,
  };

  function ensure() {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    audio.ctx = new AC();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = 0.35;
    audio.master.connect(audio.ctx.destination);
    return true;
  }

  function tone(freq, dur, type = 'sine', vol = 0.2, when = 0) {
    if (!audio.enabled || !ensure()) return;
    const t0 = audio.ctx.currentTime + when;
    const osc = audio.ctx.createOscillator();
    const g = audio.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(audio.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  // Thrust hum: a looped, filtered noise buffer plus a low oscillator.
  audio.setThrust = function setThrust(on) {
    if (!audio.enabled) {
      audio.setThrustOff();
      return;
    }
    if (on && !audio.thrustNodes) {
      if (!ensure()) return;
      const len = audio.ctx.sampleRate * 1;
      const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const src = audio.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = audio.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      const g = audio.ctx.createGain();
      g.gain.value = 0.06;
      const osc = audio.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 55;
      const og = audio.ctx.createGain();
      og.gain.value = 0.05;
      src.connect(filter);
      filter.connect(g);
      g.connect(audio.master);
      osc.connect(og);
      og.connect(audio.master);
      src.start();
      osc.start();
      audio.thrustNodes = { src, osc, g, og };
    } else if (!on && audio.thrustNodes) {
      audio.setThrustOff();
    }
  };

  audio.setThrustOff = function setThrustOff() {
    if (!audio.thrustNodes) return;
    try {
      audio.thrustNodes.src.stop();
      audio.thrustNodes.osc.stop();
    } catch { /* already stopped */ }
    audio.thrustNodes = null;
  };

  // A short rising blip while scanning; the caller re-triggers it.
  audio.scanBlip = function scanBlip(progress) {
    tone(520 + progress * 420, 0.09, 'sine', 0.08);
  };

  audio.scanDone = function scanDone() {
    tone(660, 0.12, 'sine', 0.18);
    tone(880, 0.18, 'sine', 0.18, 0.1);
  };

  audio.beacon = function beacon() {
    tone(523, 0.16, 'sine', 0.2);
    tone(659, 0.16, 'sine', 0.2, 0.12);
    tone(784, 0.3, 'sine', 0.22, 0.24);
  };

  audio.dock = function dock() {
    tone(392, 0.25, 'triangle', 0.16);
    tone(523, 0.4, 'triangle', 0.16, 0.15);
  };

  audio.alarm = function alarm(now) {
    if (now - audio.lastAlarm < 1.2) return;
    audio.lastAlarm = now;
    tone(220, 0.18, 'square', 0.07);
  };

  audio.toggle = function toggle() {
    audio.enabled = !audio.enabled;
    if (!audio.enabled) audio.setThrustOff();
    return audio.enabled;
  };

  return audio;
}
