// Sound, synthesised with WebAudio and nothing else: no audio files, no network. A
// kick is a falling sine, the whistle is two sharp tones, a goal is a swell of crowd
// noise, and a click is a short blip. The context is made on the first user gesture;
// every call is guarded, so a browser without audio still plays the game silently.

export function createAudio() {
  let context = null;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return context;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      return null;
    }
    return context;
  }

  function tone(freqStart, freqEnd, duration, type, gainValue, when) {
    const ctx = ensure();
    if (!ctx) return;
    try {
      const start = ctx.currentTime + (when ?? 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), start + duration);
      gain.gain.setValueAtTime(gainValue, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    } catch {
      // Audio is decoration; a failure here never stops the game.
    }
  }

  function noise(duration, gainValue) {
    const ctx = ensure();
    if (!ctx) return;
    try {
      const length = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      filter.Q.value = 0.6;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gainValue, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start();
    } catch {
      // Audio is decoration; a failure here never stops the game.
    }
  }

  return {
    /** Call from any user gesture so the browser lets audio start. */
    unlock() {
      ensure();
    },
    kick() {
      tone(170, 55, 0.09, 'sine', 0.5);
    },
    click() {
      tone(660, 660, 0.05, 'square', 0.12);
    },
    whistle(long) {
      tone(2350, 2250, 0.35, 'square', 0.22);
      tone(2350, 2250, long ? 1.1 : 0.35, 'square', 0.22, 0.4);
    },
    cheer() {
      noise(1.6, 0.5);
      tone(520, 780, 0.5, 'triangle', 0.12, 0.1);
    },
  };
}
