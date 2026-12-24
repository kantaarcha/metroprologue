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
    playTone(620, 0.055, 'triangle', 0.035);
  },
  placeStation() {
    // Crisp ascending transit chime
    playTone(587.33, 0.14, 'sine', 0.05, 0); // D5
    playTone(880, 0.2, 'sine', 0.045, 0.065); // A5
  },
  interchange() {
    // Warm triple harmonic hub chime
    playTone(523.25, 0.14, 'sine', 0.05, 0); // C5
    playTone(659.25, 0.15, 'sine', 0.05, 0.06); // E5
    playTone(783.99, 0.24, 'sine', 0.05, 0.12); // G5
  },
  waypoint() {
    playTone(740, 0.05, 'sine', 0.03);
  },
  dispatch() {
    // Soft metro departure chime
    playTone(440, 0.16, 'sine', 0.05, 0);
    playTone(554.37, 0.22, 'sine', 0.05, 0.09);
  },
  delete() {
    playTone(220, 0.11, 'triangle', 0.04);
  },
  undo() {
    playTone(480, 0.07, 'sine', 0.035, 0);
    playTone(360, 0.09, 'sine', 0.03, 0.045);
  },
};
