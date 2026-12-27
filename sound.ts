export type SoundName =
  | "click"
  | "start"
  | "pause"
  | "complete"
  | "happy"
  | "treat"
  | "sleep"
  | "wake"
  | "levelup"
  | "error";

interface Note {
  freq: number;
  at: number;
  duration: number;
  type?: OscillatorType;
  gain?: number;
}

const SOUNDS: Record<SoundName, Note[]> = {
  click: [{ freq: 520, at: 0, duration: 0.06, type: "triangle", gain: 0.08 }],
  start: [
    { freq: 440, at: 0, duration: 0.12, type: "triangle", gain: 0.12 },
    { freq: 660, at: 0.1, duration: 0.18, type: "triangle", gain: 0.12 },
  ],
  pause: [
    { freq: 520, at: 0, duration: 0.1, type: "triangle", gain: 0.1 },
    { freq: 390, at: 0.1, duration: 0.16, type: "triangle", gain: 0.1 },
  ],
  complete: [
    { freq: 523.25, at: 0, duration: 0.18, type: "sine", gain: 0.16 },
    { freq: 659.25, at: 0.14, duration: 0.18, type: "sine", gain: 0.16 },
    { freq: 783.99, at: 0.28, duration: 0.3, type: "sine", gain: 0.16 },
    { freq: 1046.5, at: 0.46, duration: 0.5, type: "sine", gain: 0.14 },
  ],
  happy: [
    { freq: 740, at: 0, duration: 0.08, type: "square", gain: 0.04 },
    { freq: 988, at: 0.09, duration: 0.12, type: "square", gain: 0.04 },
  ],
  treat: [
    { freq: 300, at: 0, duration: 0.07, type: "sine", gain: 0.14 },
    { freq: 420, at: 0.08, duration: 0.1, type: "sine", gain: 0.12 },
  ],
  sleep: [
    { freq: 392, at: 0, duration: 0.2, type: "sine", gain: 0.1 },
    { freq: 294, at: 0.18, duration: 0.35, type: "sine", gain: 0.1 },
  ],
  wake: [
    { freq: 392, at: 0, duration: 0.1, type: "triangle", gain: 0.1 },
    { freq: 587, at: 0.1, duration: 0.18, type: "triangle", gain: 0.1 },
  ],
  levelup: [
    { freq: 523.25, at: 0, duration: 0.12, type: "triangle", gain: 0.12 },
    { freq: 659.25, at: 0.1, duration: 0.12, type: "triangle", gain: 0.12 },
    { freq: 783.99, at: 0.2, duration: 0.12, type: "triangle", gain: 0.12 },
    { freq: 1046.5, at: 0.3, duration: 0.4, type: "triangle", gain: 0.12 },
  ],
  error: [{ freq: 220, at: 0, duration: 0.16, type: "sawtooth", gain: 0.05 }],
};

let ctx: AudioContext | null = null;

function getContext(): AudioContext | null {
  try {
    if (!ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** Tiny synthesised sounds — no audio files, works offline. */
export function playSound(name: SoundName): void {
  try {
    const audio = getContext();
    if (!audio) return;
    const now = audio.currentTime;
    for (const note of SOUNDS[name] ?? []) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = note.type ?? "sine";
      osc.frequency.value = note.freq;
      const start = now + note.at;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(note.gain ?? 0.1, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + note.duration);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(start);
      osc.stop(start + note.duration + 0.05);
    }
  } catch {
    /* audio is optional */
  }
}
