export interface RadioStation {
  id: number;
  name: string;
  genre: string;
  frequency: string;
  bpm: number;
}

export const RADIO_STATIONS: RadioStation[] = [
  {
    id: 0,
    name: 'VICE FM',
    genre: 'Outrun Synthwave',
    frequency: '88.5 FM',
    bpm: 118,
  },
  {
    id: 1,
    name: 'PALM BASS',
    genre: 'Miami Electro Groove',
    frequency: '94.1 FM',
    bpm: 126,
  },
  {
    id: 2,
    name: 'BAYOU LOUNGE',
    genre: 'Sunset Chillwave',
    frequency: '101.9 FM',
    bpm: 96,
  },
  {
    id: 3,
    name: 'RADIO OFF',
    genre: 'Engine Audio Only',
    frequency: '--.-',
    bpm: 0,
  },
];

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private volume = 0.75;
  private currentStation = 0;
  private isDriving = false;
  private stepIndex = 0;
  private stepTimer = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        try {
          this.ctx = new AudioCtx();
          this.masterGain = this.ctx.createGain();
          this.masterGain.gain.value = this.muted ? 0 : this.volume * 0.35;
          this.masterGain.connect(this.ctx.destination);
        } catch {
          this.ctx = null;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume * 0.35,
        this.ctx.currentTime,
        0.03,
      );
    }
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume * 0.35,
        this.ctx.currentTime,
        0.03,
      );
    }
  }

  public setStation(stationId: number) {
    this.currentStation = stationId % RADIO_STATIONS.length;
    this.stepIndex = 0;
  }

  public setDriving(driving: boolean) {
    this.isDriving = driving;
  }

  public updateRadio(dt: number) {
    if (this.muted || !this.isDriving || this.currentStation === 3) return;
    const station = RADIO_STATIONS[this.currentStation];
    if (!station || station.bpm <= 0) return;

    const sixteenthNoteTime = 60 / station.bpm / 4;
    this.stepTimer += dt;
    if (this.stepTimer >= sixteenthNoteTime) {
      this.stepTimer -= sixteenthNoteTime;
      this.playRadioStep(this.currentStation, this.stepIndex);
      this.stepIndex = (this.stepIndex + 1) % 16;
    }
  }

  private playRadioStep(stationId: number, step: number) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    if (stationId === 0) {
      // VICE FM: Synthwave A-minor / F-major / G-major bass + arp
      const bassNotes = [110, 110, 220, 110, 87.31, 87.31, 174.61, 87.31, 98, 98, 196, 98, 130.81, 130.81, 196, 164.81];
      const arpNotes = [440, 523.25, 659.25, 880, 349.23, 440, 523.25, 698.46, 392, 493.88, 587.33, 783.99, 523.25, 659.25, 783.99, 659.25];
      this.playSynthTone(bassNotes[step], 'sawtooth', 0.12, 0.14, 900);
      if (step % 2 === 0) {
        this.playSynthTone(arpNotes[step], 'triangle', 0.16, 0.08, 2200);
      }
      if (step % 4 === 0) this.playDrumKick(now);
    } else if (stationId === 1) {
      // PALM BASS: Electro 808 bass & funk lead
      const bassNotes = [65.41, 0, 65.41, 130.81, 77.78, 0, 77.78, 155.56, 87.31, 0, 98.0, 0, 116.54, 98.0, 77.78, 65.41];
      const leadNotes = [523.25, 0, 622.25, 523.25, 0, 698.46, 0, 783.99, 622.25, 0, 523.25, 0, 466.16, 523.25, 0, 392.0];
      if (bassNotes[step] > 0) {
        this.playSynthTone(bassNotes[step], 'square', 0.11, 0.14, 700);
      }
      if (leadNotes[step] > 0) {
        this.playSynthTone(leadNotes[step], 'sawtooth', 0.13, 0.07, 1800);
      }
      if (step === 0 || step === 6 || step === 8 || step === 14) {
        this.playDrumKick(now);
      }
    } else if (stationId === 2) {
      // BAYOU LOUNGE: Warm chillwave chords & marimba plucks
      const pluckNotes = [293.66, 349.23, 440, 523.25, 587.33, 523.25, 440, 349.23, 261.63, 329.63, 392, 493.88, 523.25, 493.88, 392, 329.63];
      if (step % 2 === 0) {
        this.playSynthTone(pluckNotes[step], 'sine', 0.24, 0.11, 1200);
      }
      if (step === 0 || step === 8) {
        this.playSynthTone(pluckNotes[step] * 0.5, 'triangle', 0.45, 0.09, 600);
      }
    }
  }

  private playSynthTone(
    freq: number,
    type: OscillatorType,
    duration: number,
    gainVal: number,
    filterCutoff = 1600,
  ) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterCutoff, now);

    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + duration);
  }

  private playDrumKick(now: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.11);

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playHorn() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    this.playSynthTone(370, 'sawtooth', 0.28, 0.22, 1800);
    this.playSynthTone(466.16, 'sawtooth', 0.28, 0.22, 1800);
  }

  public playJump() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const jitter = 0.94 + Math.random() * 0.12;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(180 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(420 * jitter, now + 0.14);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playCrash(heavy = false) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    // Comedic boing + crunch
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    const base = heavy ? 110 : 165;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.linearRampToValueAtTime(base * 2.1, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.28);

    gain.gain.setValueAtTime(heavy ? 0.35 : 0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playCheckpoint() {
    this.playSynthTone(587.33, 'triangle', 0.14, 0.25, 2600);
    setTimeout(() => {
      this.playSynthTone(880, 'triangle', 0.22, 0.25, 2800);
    }, 85);
  }

  public playMissionSuccess() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => {
        this.playSynthTone(n, 'triangle', 0.28, 0.26, 3000);
      }, idx * 100);
    });
  }

  public playMissionFail() {
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((n, idx) => {
      setTimeout(() => {
        this.playSynthTone(n, 'sawtooth', 0.28, 0.22, 1100);
      }, idx * 120);
    });
  }

  public playSirenBlip() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.linearRampToValueAtTime(920, now + 0.16);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }
}
