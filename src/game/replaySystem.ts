import {
  BallState,
  PlayerRuntime,
  ReplayClip,
  ReplayFrame,
  TeamId,
} from '../types/game';

export class ReplaySystem {
  private ringBuffer: ReplayFrame[] = [];
  private readonly maxFrames = 260; // ~4.3s at 60Hz
  public clips: ReplayClip[] = [];
  private readonly maxClips = 6;

  public isPlaying = false;
  public activeClip: ReplayClip | null = null;
  public playheadIndex = 0; // float index for smooth slow-mo interpolation
  public playbackSpeed = 0.42;

  public recordFrame(
    t: number,
    ball: BallState,
    players: PlayerRuntime[],
    netRippleAmp: number,
    netRippleZ: number
  ): void {
    if (this.isPlaying) return;

    const frame: ReplayFrame = {
      t,
      ballPos: { ...ball.pos },
      ballVel: { ...ball.vel },
      ballSpin: { ...ball.spin },
      isSpikeActive: ball.isSpikeActive,
      speedKmh: ball.speedKmh,
      netRippleAmp,
      netRippleZ,
      players: players.map((p) => ({
        id: p.profile.id,
        x: p.pos.x,
        y: p.pos.y,
        z: p.pos.z,
        yaw: p.facingYaw,
        pose: p.pose,
        poseTimer: p.poseTimer,
        animPhase: p.animPhase,
        diveDirX: p.diveDirX,
        diveDirZ: p.diveDirZ,
        horizSpeed: Math.hypot(p.vel.x, p.vel.z),
        velY: p.vel.y,
        landingTimer: p.landingTimer,
      })),
    };

    this.ringBuffer.push(frame);
    if (this.ringBuffer.length > this.maxFrames) {
      this.ringBuffer.shift();
    }
  }

  public clearBuffer(): void {
    this.ringBuffer = [];
  }

  public captureHighlight(
    scorerTeam: TeamId,
    reason: string,
    peakSpeedKmh: number,
    scoreLabel: string
  ): ReplayClip | null {
    if (this.ringBuffer.length < 30) return null;

    // Take last ~3.4 seconds (approx 200 frames) for tight replay
    const startIdx = Math.max(0, this.ringBuffer.length - 200);
    const clonedFrames = this.ringBuffer.slice(startIdx).map((f) => ({
      ...f,
      ballPos: { ...f.ballPos },
      ballVel: { ...f.ballVel },
      ballSpin: { ...f.ballSpin },
      players: f.players.map((pl) => ({ ...pl })),
    }));

    const clip: ReplayClip = {
      id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: `${reason} (${Math.round(peakSpeedKmh)} km/h)`,
      reason,
      scorerTeam,
      peakSpeedKmh,
      scoreLabel,
      frames: clonedFrames,
    };

    this.clips.unshift(clip);
    if (this.clips.length > this.maxClips) {
      this.clips.pop();
    }
    return clip;
  }

  public startReplay(clipId?: string): boolean {
    const target = clipId
      ? this.clips.find((c) => c.id === clipId)
      : this.clips[0];
    if (!target || target.frames.length < 10) return false;

    this.activeClip = target;
    this.playheadIndex = 0;
    this.isPlaying = true;
    return true;
  }

  public stopReplay(): void {
    this.isPlaying = false;
    this.activeClip = null;
    this.playheadIndex = 0;
  }

  public stepReplay(dt: number): { frame: ReplayFrame; progress: number } | null {
    if (!this.isPlaying || !this.activeClip) return null;
    const frames = this.activeClip.frames;

    // Advance playhead at 60Hz * playbackSpeed
    this.playheadIndex += dt * 60 * this.playbackSpeed;
    if (this.playheadIndex >= frames.length - 1) {
      this.stopReplay();
      return null;
    }

    const i0 = Math.floor(this.playheadIndex);
    const i1 = Math.min(frames.length - 1, i0 + 1);
    const alpha = this.playheadIndex - i0;
    const f0 = frames[i0];
    const f1 = frames[i1];

    // Linearly interpolate ball & player positions for silky 120Hz Honor X50 slow-mo!
    const lerp = (a: number, b: number) => a + (b - a) * alpha;
    const lerpAngle = (a: number, b: number) => {
      const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
      return a + diff * alpha;
    };
    const interpFrame: ReplayFrame = {
      t: lerp(f0.t, f1.t),
      ballPos: {
        x: lerp(f0.ballPos.x, f1.ballPos.x),
        y: lerp(f0.ballPos.y, f1.ballPos.y),
        z: lerp(f0.ballPos.z, f1.ballPos.z),
      },
      ballVel: { ...f0.ballVel },
      ballSpin: { ...f0.ballSpin },
      isSpikeActive: f0.isSpikeActive,
      speedKmh: lerp(f0.speedKmh, f1.speedKmh),
      netRippleAmp: lerp(f0.netRippleAmp, f1.netRippleAmp),
      netRippleZ: f0.netRippleZ,
      players: f0.players.map((p0, idx) => {
        const p1 = f1.players[idx] || p0;
        return {
          ...p0,
          x: lerp(p0.x, p1.x),
          y: lerp(p0.y, p1.y),
          z: lerp(p0.z, p1.z),
          yaw: lerpAngle(p0.yaw, p1.yaw),
          poseTimer: p0.pose === p1.pose ? lerp(p0.poseTimer, p1.poseTimer) : p0.poseTimer,
          animPhase: lerp(p0.animPhase, p1.animPhase),
          horizSpeed: lerp(p0.horizSpeed, p1.horizSpeed),
          velY: lerp(p0.velY, p1.velY),
          landingTimer: lerp(p0.landingTimer ?? 0, p1.landingTimer ?? 0),
        };
      }),
    };

    return {
      frame: interpFrame,
      progress: this.playheadIndex / (frames.length - 1),
    };
  }
}
