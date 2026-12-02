// Sound with no files: a WebAudio engine hum that follows the car's speed, a filtered
// noise skid while drifting, countdown beeps and a small finish jingle. Everything is
// guarded: no audio context, no sound, never a crash.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let skidSrc = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx !== null) return ctx !== false;
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) {
        ctx = false;
        return false;
      }
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = noise;
      skidSrc.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 900;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(ctx.destination);
      skidSrc.start();
    } catch {
      ctx = false;
      return false;
    }
    return true;
  }

  /** Call from a user gesture so the browser lets audio start. */
  function unlock() {
    if (!ensure() || ctx === false) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
    } catch {
      // Audio stays off; the game plays on silently.
    }
  }

  function beep(freq, when, duration) {
    if (!ensure() || ctx === false || muted) return;
    try {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + when);
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + when + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + when + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + when);
      osc.stop(ctx.currentTime + when + duration + 0.05);
    } catch {
      // A missed beep is not worth stopping the race for.
    }
  }

  return {
    unlock,
    toggleMute() {
      muted = !muted;
      return muted;
    },
    /** Engine pitch follows speed; skid noise follows drifting. Call every frame. */
    update(speed, drift, racing) {
      if (!ensure() || ctx === false) return;
      try {
        const target = !racing || muted ? 0 : 0.045 + Math.min(0.05, Math.abs(speed) / 640 * 0.05);
        engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
        engineOsc.frequency.setTargetAtTime(55 + Math.abs(speed) * 0.24, ctx.currentTime, 0.08);
        const skid = !racing || muted ? 0 : Math.min(0.12, drift * 0.14);
        skidGain.gain.setTargetAtTime(skid, ctx.currentTime, 0.05);
      } catch {
        // Keep driving; sound is garnish.
      }
    },
    count() {
      beep(440, 0, 0.12);
    },
    go() {
      beep(880, 0, 0.3);
    },
    finish() {
      beep(523, 0, 0.16);
      beep(659, 0.16, 0.16);
      beep(784, 0.32, 0.16);
      beep(1046, 0.48, 0.4);
    },
  };
}
