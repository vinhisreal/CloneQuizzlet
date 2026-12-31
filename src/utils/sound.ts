let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) {
    sharedCtx = new Ctor();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function playTone(freq: number, durationSec: number, startOffsetSec = 0, gainVal = 0.08, type: OscillatorType = 'sine'): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime + startOffsetSec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    // Ignore audio context restriction errors
  }
}

export function playCorrectSound(): void {
  playTone(587.33, 0.12, 0, 0.07, 'triangle'); // D5
  playTone(880.0, 0.18, 0.08, 0.07, 'triangle'); // A5
}

export function playFuzzySound(): void {
  playTone(523.25, 0.14, 0, 0.06, 'sine'); // C5
  playTone(659.25, 0.16, 0.09, 0.05, 'sine'); // E5
}

export function playWrongSound(): void {
  playTone(240, 0.16, 0, 0.06, 'triangle');
  playTone(190, 0.2, 0.1, 0.05, 'triangle');
}
