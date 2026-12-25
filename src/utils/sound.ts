let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtx) {
      audioCtx = new AudioCtx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  volume = 0.055,
  delay = 0
) {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);

    gain.gain.setValueAtTime(0.0001, ctx.currentTime + delay);
    gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + delay + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + delay);
    osc.stop(ctx.currentTime + delay + duration + 0.02);
  } catch {
    // Ignore audio errors on restricted devices
  }
}

export const sfx = {
  click() {
    playTone(620, 0.06, 'triangle', 0.065);
  },
  toggle() {
    playTone(540, 0.055, 'sine', 0.055, 0);
    playTone(720, 0.06, 'sine', 0.05, 0.035);
  },
  placeStation() {
    // Crisp ascending transit chime
    playTone(587.33, 0.16, 'sine', 0.085, 0); // D5
    playTone(880, 0.24, 'sine', 0.075, 0.07); // A5
  },
  interchange() {
    // Warm triple harmonic hub chime
    playTone(523.25, 0.16, 'sine', 0.08, 0); // C5
    playTone(659.25, 0.17, 'sine', 0.08, 0.065); // E5
    playTone(783.99, 0.28, 'sine', 0.085, 0.13); // G5
  },
  waypoint() {
    playTone(740, 0.06, 'sine', 0.06);
  },
  dispatch() {
    // Soft metro departure chime
    playTone(440, 0.18, 'sine', 0.085, 0);
    playTone(554.37, 0.24, 'sine', 0.085, 0.095);
  },
  boardOpen() {
    // Subtle airport/rail PID board wake chime
    playTone(659.25, 0.12, 'sine', 0.07, 0); // E5
    playTone(987.77, 0.18, 'sine', 0.065, 0.06); // B5
  },
  follow() {
    // Crisp lock-on confirmation chime
    playTone(523.25, 0.09, 'triangle', 0.07, 0);
    playTone(783.99, 0.14, 'sine', 0.075, 0.055);
  },
  syncOk() {
    // Warm 2-note cloud sync success chime
    playTone(587.33, 0.13, 'sine', 0.075, 0); // D5
    playTone(783.99, 0.22, 'sine', 0.08, 0.075); // G5
  },
  delete() {
    playTone(240, 0.12, 'triangle', 0.075);
  },
  undo() {
    playTone(480, 0.08, 'sine', 0.065, 0);
    playTone(360, 0.1, 'sine', 0.06, 0.05);
  },
  redo() {
    playTone(360, 0.08, 'sine', 0.06, 0);
    playTone(520, 0.1, 'sine', 0.065, 0.05);
  },
};
