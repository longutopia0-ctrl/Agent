import { AiTier } from '../game/constants';

export type TeamId = 'A' | 'B';

export type PoseType =
  | 'idle'
  | 'run'
  | 'bump'
  | 'set'
  | 'jump_windup'
  | 'jump_approach'
  | 'spike_whip'
  | 'block'
  | 'dive'
  | 'serve_toss'
  | 'celebrate'
  | 'exhausted';

export type CameraMode = 'broadcast' | 'ball' | 'tactical' | 'court_end' | 'free';

export type MatchPhase =
  | 'pre_serve'
  | 'serving'
  | 'rally'
  | 'point_end'
  | 'set_end'
  | 'match_end';

export type BallActionType = 'serve' | 'bump' | 'set' | 'spike' | 'block' | 'none';

export type ServeStrategy = 'jump' | 'float' | 'sky_lob';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface PlayerStats {
  power: number;    // 60 - 95: Lực tay (tốc độ đập & uy lực gầm sàn)
  jump: number;     // 60 - 95: Bật nhảy (độ cao bật nhảy trực tiếp của chủ thể AI)
  speed: number;    // 60 - 95: Tốc độ di chuyển & tầm trượt
  stamina: number;  // 60 - 95: Sức bền (tốc độ hao & hồi thể lực)
  defense: number;  // 60 - 95: Phản xạ & khống chế bóng mạnh (tránh tưng banh)
  accuracy: number; // 60 - 95: Chính xác (tb max 80, hiếm lên tới 95)
}

export interface PlayerProfile {
  id: string;
  name: string;
  shortName: string;
  team: TeamId;
  number: number;
  preferredRole: 'attacker' | 'defender';
  height: number; // meters, ~1.78 - 1.94
  skinColor: string;
  hairColor: string;
  hairStyle: 'spiky' | 'ponytail' | 'fade' | 'headband';
  hasSunglasses: boolean;
  jerseyPrimary: string;
  jerseyAccent: string;
  baseStats: PlayerStats;
  stats: PlayerStats;
  tierName?: AiTier;
}

export interface PlayerRuntime {
  profile: PlayerProfile;
  pos: Vec3;
  vel: Vec3;
  facingYaw: number;
  pose: PoseType;
  poseTimer: number;
  actionLockTimer: number;
  landingTimer: number;
  animPhase: number;
  energy: number; // 0 - 100
  isExhausted: boolean;
  isGrounded: boolean;
  isDiving: boolean;
  diveDirX: number;
  diveDirZ: number;
  targetX: number;
  targetZ: number;
  lastBehavior: string;
  cooldownTimer: number;
  spikePlanReady: boolean;
  serveTossed: boolean;
  serveTimer: number;
  serveStrategy: ServeStrategy;
  readTimer: number;
  readErrX: number;
  readErrZ: number;
  lastReadSignature: string;
  lastSpikeTargetX: number;
  lastSpikeTargetZ: number;
}

export interface BallState {
  pos: Vec3;
  vel: Vec3;
  spin: Vec3;
  lastTouchTeam: TeamId | null;
  lastTouchPlayerId: string | null;
  lastActionType: BallActionType;
  lastStrikePowerStat: number;
  inPlay: boolean;
  hasBounced: boolean;
  speedKmh: number;
  isSpikeActive: boolean;
  hitCountThisRally: number;
}

export interface ReplayPlayerFrame {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pose: PoseType;
  poseTimer: number;
  animPhase: number;
  diveDirX: number;
  diveDirZ: number;
  horizSpeed: number;
  velY: number;
}

export interface ReplayFrame {
  t: number;
  ballPos: Vec3;
  ballVel: Vec3;
  ballSpin: Vec3;
  isSpikeActive: boolean;
  speedKmh: number;
  netRippleAmp: number;
  netRippleZ: number;
  players: ReplayPlayerFrame[];
}

export interface ReplayClip {
  id: string;
  label: string;
  reason: string;
  scorerTeam: TeamId;
  peakSpeedKmh: number;
  scoreLabel: string;
  frames: ReplayFrame[];
}

export interface SetResult {
  setNumber: number;
  scoreA: number;
  scoreB: number;
  winner: TeamId | null;
}

export interface PlayerHudInfo {
  id: string;
  shortName: string;
  number: number;
  team: TeamId;
  energy: number;
  isExhausted: boolean;
  lastBehavior: string;
  stats: PlayerStats;
  tierName?: AiTier;
}

export interface HudSnapshot {
  setNumber: number;
  setsWonA: number;
  setsWonB: number;
  scoreA: number;
  scoreB: number;
  setHistory: SetResult[];
  matchTimeSec: number;
  ballSpeedKmh: number;
  peakSpeedKmh: number;
  servingTeam: TeamId;
  touchesA: number;
  touchesB: number;
  phase: MatchPhase;
  eventBanner: string | null;
  winnerTeam: TeamId | null;
  isReplaying: boolean;
  replayProgress: number;
  replaySpeed: number;
  activeReplayLabel: string | null;
  replayClips: { id: string; label: string; peakSpeedKmh: number; scorerTeam: TeamId; scoreLabel: string }[];
  cameraMode: CameraMode;
  isPaused: boolean;
  simSpeed: number;
  isMuted: boolean;
  players: PlayerHudInfo[];
}
