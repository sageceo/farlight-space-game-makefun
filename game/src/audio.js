// Sound, synthesized live with WebAudio — no audio files, nothing to load. Every
// effect is a few oscillators or a noise buffer through a gain, so the whole
// soundtrack is a handful of functions. Audio starts only after a user gesture.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let thrustNodes = null;
  let scanNodes = null;
  let lastAlarm = 0;

  function ensure() {
    if (ctx !== null) return true;
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  /** Call from a key or pointer gesture: browsers need one before sound plays. */
  function unlock() {
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function setMuted(value) {
    muted = value;
    if (master !== null) master.gain.value = muted ? 0 : 0.5;
    if (muted) {
      stopThrust();
      stopScan();
    }
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noiseBurst(dur, vol, lowpass) {
    if (!ensure() || muted) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start();
  }

  function startThrust() {
    if (!ensure() || muted || thrustNodes !== null) return;
    const len = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.linearRampToValueAtTime(0.16, ctx.currentTime + 0.08);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start();
    thrustNodes = { src, gain };
  }

  function stopThrust() {
    if (thrustNodes === null) return;
    const { src, gain } = thrustNodes;
    thrustNodes = null;
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.1);
    src.stop(ctx.currentTime + 0.15);
  }

  function setThrust(on) {
    if (!ensure()) return;
    if (on && !muted) startThrust();
    else stopThrust();
  }

  function startScan() {
    if (!ensure() || muted || scanNodes !== null) return;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 520;
    const gain = ctx.createGain();
    gain.gain.value = 0.05;
    osc.connect(gain);
    gain.connect(master);
    osc.start();
    scanNodes = { osc, gain };
  }

  function setScan(progress) {
    // progress < 0 stops the scan tone; 0..1 raises its pitch as the ring fills.
    if (!ensure()) return;
    if (progress < 0 || muted) {
      if (scanNodes !== null) {
        const { osc, gain } = scanNodes;
        scanNodes = null;
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.05);
        osc.stop(ctx.currentTime + 0.08);
      }
      return;
    }
    if (scanNodes === null) startScan();
    if (scanNodes !== null) {
      scanNodes.osc.frequency.setTargetAtTime(520 + progress * 620, ctx.currentTime, 0.05);
    }
  }

  return {
    unlock,
    setMuted,
    isMuted: () => muted,
    setThrust,
    setScan,
    click() { tone(880, 0.06, 'square', 0.06); },
    chime() {
      tone(523.25, 0.18, 'sine', 0.12);
      tone(659.25, 0.18, 'sine', 0.12, 0.09);
      tone(783.99, 0.3, 'sine', 0.12, 0.18);
    },
    beacon() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, 0.22, 'sine', 0.11, i * 0.09));
    },
    hit() {
      noiseBurst(0.18, 0.22, 900);
      tone(90, 0.22, 'sawtooth', 0.14, 0, 45);
    },
    flare() {
      tone(220, 0.5, 'sawtooth', 0.08, 0, 440);
      noiseBurst(0.4, 0.1, 2400);
    },
    dock() {
      tone(392, 0.14, 'sine', 0.1);
      tone(523.25, 0.22, 'sine', 0.1, 0.12);
    },
    cache() {
      tone(659.25, 0.12, 'sine', 0.1);
      tone(987.77, 0.2, 'sine', 0.1, 0.08);
    },
    win() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.4, 'triangle', 0.12, i * 0.13));
    },
    lose() {
      [392, 311.13, 233.08].forEach((f, i) => tone(f, 0.5, 'triangle', 0.11, i * 0.22));
    },
    alarm() {
      const now = performance.now();
      if (now - lastAlarm < 1400) return;
      lastAlarm = now;
      tone(440, 0.12, 'square', 0.05);
      tone(440, 0.12, 'square', 0.05, 0.18);
    },
  };
}
