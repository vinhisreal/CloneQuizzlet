let activePromise: Promise<void> = Promise.resolve();
let activeResolve: (() => void) | null = null;
let activeTimer: number | null = null;

function resolveActive(): void {
  if (activeTimer !== null) {
    window.clearTimeout(activeTimer);
    activeTimer = null;
  }
  if (activeResolve) {
    const done = activeResolve;
    activeResolve = null;
    done();
  }
  activePromise = Promise.resolve();
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function isSpeaking(): boolean {
  if (!isSpeechSupported()) return false;
  try {
    return window.speechSynthesis.speaking || window.speechSynthesis.pending;
  } catch {
    return false;
  }
}

export function stopSpeech(): void {
  if (isSpeechSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
  resolveActive();
}

export function speakEnglish(text: string, rate = 0.95): Promise<void> {
  const cleaned = text.trim();
  if (!isSpeechSupported() || !cleaned) {
    resolveActive();
    return Promise.resolve();
  }

  stopSpeech();

  activePromise = new Promise<void>((resolve) => {
    activeResolve = resolve;
    const maxWaitMs = Math.min(4500, Math.max(1400, cleaned.length * 180));
    activeTimer = window.setTimeout(() => {
      resolveActive();
    }, maxWaitMs);

    try {
      const utterance = new SpeechSynthesisUtterance(cleaned);
      utterance.lang = 'en-US';
      utterance.rate = rate;

      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find((v) => v.lang === 'en-US' && /natural|google|microsoft/i.test(v.name)) ||
        voices.find((v) => v.lang.startsWith('en-US')) ||
        voices.find((v) => v.lang.startsWith('en'));

      if (preferred) {
        utterance.voice = preferred;
      }

      utterance.onend = () => resolveActive();
      utterance.onerror = () => resolveActive();

      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
      window.speechSynthesis.speak(utterance);
    } catch {
      resolveActive();
    }
  });

  return activePromise;
}

export function waitForSpeechFinish(maxWaitMs = 4500): Promise<void> {
  if (!isSpeechSupported() || !isSpeaking()) {
    return Promise.resolve();
  }
  return Promise.race([
    activePromise,
    new Promise<void>((resolve) => {
      window.setTimeout(resolve, maxWaitMs);
    }),
  ]);
}
