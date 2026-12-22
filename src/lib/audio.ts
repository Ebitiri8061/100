let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

export function playSfx(
  kind: 'grab' | 'correct' | 'foul' | 'start' | 'victory' | 'flip',
  enabled: boolean,
  volume = 0.7,
) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const gainScale = Math.max(0.05, Math.min(1, volume)) * 0.22;

  const tone = (
    freq: number,
    startOffset: number,
    duration: number,
    type: OscillatorType = 'triangle',
    vol = 1,
  ) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + startOffset);
    g.gain.setValueAtTime(0.0001, now + startOffset);
    g.gain.linearRampToValueAtTime(gainScale * vol, now + startOffset + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration + 0.02);
  };

  if (kind === 'flip') {
    tone(520, 0, 0.08, 'sine', 0.45);
  } else if (kind === 'grab' || kind === 'correct') {
    // Crisp koto-like pentatonic pluck (D5 -> A5)
    tone(587.33, 0, 0.16, 'triangle', 0.8);
    tone(880, 0.05, 0.22, 'sine', 0.65);
  } else if (kind === 'foul') {
    tone(185, 0, 0.18, 'sawtooth', 0.35);
    tone(146, 0.08, 0.24, 'triangle', 0.4);
  } else if (kind === 'start') {
    // Traditional wooden hyoshigi double clack feel
    tone(740, 0, 0.09, 'square', 0.35);
    tone(780, 0.16, 0.11, 'square', 0.4);
  } else if (kind === 'victory') {
    // Japanese Yo-scale celebration chord (D - E - G - A - D)
    tone(587.33, 0, 0.32, 'triangle', 0.7);
    tone(659.25, 0.1, 0.32, 'triangle', 0.65);
    tone(783.99, 0.2, 0.36, 'triangle', 0.75);
    tone(880.0, 0.32, 0.42, 'sine', 0.8);
    tone(1174.66, 0.46, 0.6, 'sine', 0.75);
  }
}

export function stopSpeech() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function speakJapanese(
  text: string,
  options: { volume?: number; rate?: number; onEnd?: () => void } = {},
) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options.onEnd?.();
    return;
  }
  stopSpeech();

  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'ja-JP';
  utter.volume = Math.max(0, Math.min(1, options.volume ?? 0.9));
  utter.rate = Math.max(0.6, Math.min(1.5, options.rate ?? 0.95));
  utter.pitch = 1.0;

  const voices = window.speechSynthesis.getVoices();
  const jaVoice = voices.find((v) => v.lang.startsWith('ja'));
  if (jaVoice) utter.voice = jaVoice;

  if (options.onEnd) {
    utter.onend = () => options.onEnd?.();
    utter.onerror = () => options.onEnd?.();
  }

  window.speechSynthesis.speak(utter);
}
