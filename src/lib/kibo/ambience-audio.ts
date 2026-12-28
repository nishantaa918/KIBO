export type AmbienceMode = "off" | "rain" | "hearth" | "chimes";

class SanctuaryAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeMode: AmbienceMode = "off";
  private stopTimer: ReturnType<typeof setInterval> | null = null;
  private activeNodes: AudioNode[] = [];

  private ensureContext() {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.25;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public stop() {
    if (this.stopTimer) {
      clearInterval(this.stopTimer);
      this.stopTimer = null;
    }
    for (const node of this.activeNodes) {
      try {
        if ("stop" in node && typeof (node as AudioBufferSourceNode).stop === "function") {
          (node as AudioBufferSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.activeNodes = [];
    this.activeMode = "off";
  }

  public setVolume(volume: number) {
    if (this.masterGain && this.ctx) {
      const clamped = Math.max(0, Math.min(1, volume));
      this.masterGain.gain.setTargetAtTime(clamped * 0.45, this.ctx.currentTime, 0.08);
    }
  }

  public start(mode: AmbienceMode, volume = 0.35) {
    if (mode === "off") {
      this.stop();
      return;
    }
    if (this.activeMode === mode) {
      this.setVolume(volume);
      return;
    }

    this.stop();
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.activeMode = mode;
    this.setVolume(volume);

    if (mode === "rain" || mode === "hearth") {
      // Filtered brown/pink-ish noise buffer
      const bufferSize = ctx.sampleRate * 3;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.03 * white) / 1.03;
        lastOut = data[i];
        data[i] *= mode === "rain" ? 2.4 : 1.9;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = mode === "rain" ? "bandpass" : "lowpass";
      filter.frequency.value = mode === "rain" ? 950 : 320;
      filter.Q.value = mode === "rain" ? 0.6 : 1.0;

      const subGain = ctx.createGain();
      subGain.gain.value = mode === "rain" ? 0.55 : 0.7;

      noise.connect(filter);
      filter.connect(subGain);
      subGain.connect(this.masterGain);
      noise.start();
      this.activeNodes.push(noise, filter, subGain);

      if (mode === "hearth") {
        // Soft subtle crackle ticks
        this.stopTimer = setInterval(() => {
          if (!this.ctx || !this.masterGain || this.activeMode !== "hearth") return;
          if (Math.random() > 0.55) return;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = "triangle";
          osc.frequency.value = 180 + Math.random() * 480;
          g.gain.setValueAtTime(0.06, this.ctx.currentTime);
          g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.05);
          osc.connect(g);
          g.connect(this.masterGain);
          osc.start();
          osc.stop(this.ctx.currentTime + 0.06);
        }, 650);
      }
    } else if (mode === "chimes") {
      // Gentle pentatonic sine pad chimes
      const pentatonic = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
      const playNote = () => {
        if (!this.ctx || !this.masterGain || this.activeMode !== "chimes") return;
        const freq = pentatonic[Math.floor(Math.random() * pentatonic.length)];
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        const t = this.ctx.currentTime;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.18, t + 0.45);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 3.3);
      };
      playNote();
      this.stopTimer = setInterval(playNote, 2600);
    }
  }
}

export const sanctuaryAudio = new SanctuaryAudioEngine();
