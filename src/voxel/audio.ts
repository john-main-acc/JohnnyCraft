import { BiomeId, BlockId } from './constants';

export class VoxelAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public enabled = true;

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {
        // Ignore autoplay restrictions before user gesture
      });
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.25);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private playFilteredBurst(
    freq: number,
    q: number,
    duration: number,
    gainLevel: number,
    type: BiquadFilterType = 'bandpass',
  ): void {
    if (!this.enabled || !this.ctx || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.setValueAtTime(q, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainLevel, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    src.start(now, Math.random() * 0.1, duration);
    src.stop(now + duration + 0.01);
  }

  private playThud(startFreq: number, endFreq: number, duration: number, gainLevel: number): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainLevel, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playBreak(blockId: BlockId, biome: BiomeId): void {
    if (blockId === BlockId.Stone) {
      this.playFilteredBurst(980 + Math.random() * 240, 1.8, 0.11, 0.16);
      this.playThud(160, 62, 0.08, 0.11);
    } else if (blockId === BlockId.StonyGrass) {
      this.playFilteredBurst(860 + Math.random() * 190, 1.4, 0.11, 0.15);
      this.playThud(145, 58, 0.08, 0.1);
    } else if (blockId === BlockId.Log || blockId === BlockId.Wood) {
      this.playThud(220, 88, 0.085, 0.14);
      this.playFilteredBurst(560 + Math.random() * 160, 1.7, 0.08, 0.12);
    } else if (blockId === BlockId.Leaves) {
      this.playFilteredBurst(1400 + Math.random() * 420, 0.7, 0.1, 0.1);
    } else if (blockId === BlockId.Sand || biome === BiomeId.Sand) {
      this.playFilteredBurst(1900 + Math.random() * 350, 0.9, 0.12, 0.12);
    } else if (blockId === BlockId.Dirt) {
      this.playFilteredBurst(620 + Math.random() * 170, 1.0, 0.11, 0.13);
      this.playThud(120, 52, 0.07, 0.09);
    } else {
      this.playFilteredBurst(740 + Math.random() * 200, 1.1, 0.11, 0.13);
      this.playThud(135, 58, 0.07, 0.09);
    }
  }

  playPlace(blockId: BlockId, biome: BiomeId): void {
    if (blockId === BlockId.Stone) {
      this.playThud(190, 95, 0.07, 0.13);
      this.playFilteredBurst(1250, 2.2, 0.06, 0.08);
    } else if (blockId === BlockId.Log || blockId === BlockId.Wood) {
      this.playThud(240, 108, 0.075, 0.13);
      this.playFilteredBurst(620, 1.8, 0.055, 0.08);
    } else if (blockId === BlockId.StonyGrass) {
      this.playThud(178, 84, 0.07, 0.12);
      this.playFilteredBurst(980, 1.5, 0.06, 0.08);
    } else if (blockId === BlockId.Sand || biome === BiomeId.Sand) {
      this.playFilteredBurst(1700, 1.0, 0.07, 0.08);
      this.playThud(150, 82, 0.06, 0.08);
    } else {
      this.playThud(170, 78, 0.07, 0.12);
      this.playFilteredBurst(860, 1.3, 0.055, 0.07);
    }
  }

  playStep(blockId: BlockId, biome: BiomeId): void {
    const jitter = 0.88 + Math.random() * 0.24;
    if (blockId === BlockId.Stone) {
      this.playFilteredBurst(1100 * jitter, 2.2, 0.055, 0.045);
    } else if (blockId === BlockId.Log || blockId === BlockId.Wood) {
      this.playThud(190 * jitter, 90 * jitter, 0.045, 0.045);
    } else if (blockId === BlockId.Leaves) {
      this.playFilteredBurst(1600 * jitter, 0.75, 0.06, 0.032);
    } else if (blockId === BlockId.StonyGrass) {
      this.playFilteredBurst(920 * jitter, 1.4, 0.06, 0.042);
    } else if (blockId === BlockId.Sand || biome === BiomeId.Sand) {
      this.playFilteredBurst(2100 * jitter, 0.85, 0.075, 0.038);
    } else if (blockId === BlockId.Dirt) {
      this.playFilteredBurst(540 * jitter, 1.0, 0.065, 0.04);
    } else {
      this.playFilteredBurst(640 * jitter, 1.1, 0.065, 0.04);
    }
  }

  playJump(): void {
    this.playThud(120, 210, 0.09, 0.055);
  }

  playPickup(): void {
    this.playThud(440, 760, 0.065, 0.06);
  }

  playHit(blockId: BlockId, biome: BiomeId): void {
    if (blockId === BlockId.Stone || blockId === BlockId.StonyGrass) {
      this.playFilteredBurst(1050 + Math.random() * 200, 2.0, 0.045, 0.055);
    } else if (blockId === BlockId.Log || blockId === BlockId.Wood || blockId === BlockId.CraftingTable || blockId === BlockId.Sign) {
      this.playThud(210, 120, 0.04, 0.055);
    } else if (blockId === BlockId.Sand || biome === BiomeId.Sand) {
      this.playFilteredBurst(1800, 0.9, 0.045, 0.04);
    } else {
      this.playFilteredBurst(700 + Math.random() * 140, 1.2, 0.045, 0.05);
    }
  }

  playToolBreak(): void {
    this.playFilteredBurst(1400, 1.1, 0.14, 0.16);
    this.playThud(260, 68, 0.16, 0.15);
  }

  playLand(blockId: BlockId, biome: BiomeId): void {
    if (blockId === BlockId.Stone || blockId === BlockId.StonyGrass) {
      this.playThud(125, 48, 0.09, 0.09);
      this.playFilteredBurst(900, 1.6, 0.07, 0.06);
    } else if (blockId === BlockId.Log || blockId === BlockId.Wood || blockId === BlockId.CraftingTable) {
      this.playThud(165, 62, 0.08, 0.09);
    } else if (blockId === BlockId.Sand || biome === BiomeId.Sand) {
      this.playFilteredBurst(1550, 0.75, 0.1, 0.065);
    } else {
      this.playThud(110, 44, 0.09, 0.08);
      this.playFilteredBurst(520, 1.0, 0.075, 0.06);
    }
  }

  playHurt(): void {
    this.playThud(180, 62, 0.14, 0.16);
    this.playFilteredBurst(520, 1.2, 0.09, 0.12);
  }

  playDoorToggle(open: boolean): void {
    this.playThud(open ? 180 : 250, open ? 280 : 120, 0.095, 0.12);
    this.playFilteredBurst(open ? 680 : 520, 2.0, 0.07, 0.08);
  }

  playBounce(): void {
    this.playThud(110, 240, 0.14, 0.12);
    this.playFilteredBurst(380, 0.8, 0.08, 0.05);
  }

  playTill(): void {
    this.playFilteredBurst(620 + Math.random() * 140, 1.1, 0.09, 0.11);
    this.playThud(145, 70, 0.06, 0.08);
  }

  playCartMount(): void {
    this.playFilteredBurst(1350, 2.4, 0.08, 0.09);
    this.playThud(220, 160, 0.07, 0.08);
  }

  dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
