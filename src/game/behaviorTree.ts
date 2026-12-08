import {
  AIR_DRAG,
  BALL_RADIUS,
  COURT_HALF_LENGTH,
  COURT_HALF_WIDTH,
  GRAVITY,
  MAGNUS_COEFF,
  MAX_TOUCHES_PER_SIDE,
  NET_HEIGHT,
} from './constants';
import { predictBallTrajectory } from './physics';
import {
  BallActionType,
  BallState,
  MatchPhase,
  PlayerRuntime,
  TeamId,
  Vec3,
} from '../types/game';

export interface MatchBlackboard {
  ball: BallState;
  players: PlayerRuntime[];
  phase: MatchPhase;
  servingTeam: TeamId;
  serverId: string;
  touchesA: number;
  touchesB: number;
  lastHitterId: string | null;
  dt: number;
  elapsed: number;
  onBallStrike: (
    player: PlayerRuntime,
    action: BallActionType,
    speedKmh: number,
    contactY: number,
    hardDeflect?: boolean
  ) => void;
  onDiveStart: (player: PlayerRuntime) => void;
  onJumpStart: (player: PlayerRuntime) => void;
}

type BTStatus = 'SUCCESS' | 'FAILURE' | 'RUNNING';

interface BTNode {
  tick(player: PlayerRuntime, bb: MatchBlackboard): BTStatus;
}

class Selector implements BTNode {
  constructor(private children: BTNode[]) {}
  tick(player: PlayerRuntime, bb: MatchBlackboard): BTStatus {
    for (const child of this.children) {
      const res = child.tick(player, bb);
      if (res !== 'FAILURE') return res;
    }
    return 'FAILURE';
  }
}

class Sequence implements BTNode {
  constructor(private children: BTNode[]) {}
  tick(player: PlayerRuntime, bb: MatchBlackboard): BTStatus {
    for (const child of this.children) {
      const res = child.tick(player, bb);
      if (res !== 'SUCCESS') return res;
    }
    return 'SUCCESS';
  }
}

class Condition implements BTNode {
  constructor(private pred: (player: PlayerRuntime, bb: MatchBlackboard) => boolean) {}
  tick(player: PlayerRuntime, bb: MatchBlackboard): BTStatus {
    return this.pred(player, bb) ? 'SUCCESS' : 'FAILURE';
  }
}

class Action implements BTNode {
  constructor(private fn: (player: PlayerRuntime, bb: MatchBlackboard) => BTStatus) {}
  tick(player: PlayerRuntime, bb: MatchBlackboard): BTStatus {
    return this.fn(player, bb);
  }
}

// ============================================================================
// Physical Helpers, Stamina Multipliers & True 3D Hand Reach Geometry
// ============================================================================
function getSideSign(team: TeamId): number {
  return team === 'A' ? -1 : 1;
}

function getTeamTouches(team: TeamId, bb: MatchBlackboard): number {
  return team === 'A' ? bb.touchesA : bb.touchesB;
}

function getTeammate(player: PlayerRuntime, bb: MatchBlackboard): PlayerRuntime {
  return bb.players.find(
    (p) => p.profile.team === player.profile.team && p.profile.id !== player.profile.id
  )!;
}

function getOpponents(player: PlayerRuntime, bb: MatchBlackboard): PlayerRuntime[] {
  return bb.players.filter((p) => p.profile.team !== player.profile.team);
}

function speedFactor(player: PlayerRuntime): number {
  return 0.74 + (player.energy / 100) * 0.26;
}

function powerFactor(player: PlayerRuntime): number {
  return 0.64 + (player.energy / 100) * 0.36;
}

function jumpFactor(player: PlayerRuntime): number {
  return 0.78 + (player.energy / 100) * 0.22;
}

export function statNorm(val: number): number {
  return Math.max(0, Math.min(1, (val - 1) / 89));
}

function getMaxRunSpeed(player: PlayerRuntime): number {
  const base = 4.75 + statNorm(player.profile.stats.speed) * 2.15;
  return base * speedFactor(player);
}

function drainEnergy(player: PlayerRuntime, amount: number): void {
  if (player.isExhausted) return;
  const staminaResilience = 1.26 - statNorm(player.profile.stats.stamina) * 0.5;
  player.energy = Math.max(0, player.energy - amount * staminaResilience);
  if (player.energy <= 1.5) {
    player.energy = 0;
    player.isExhausted = true;
    player.isDiving = false;
    player.pose = 'exhausted';
    player.vel.x *= 0.2;
    player.vel.z *= 0.2;
    player.lastBehavior = 'Kiệt sức! Nằm hồi thể lực';
  }
}

/**
 * Exact approximate 3D world coordinate of the player's hands/forearm platform
 * matching `characterRig.ts` skeleton proportions so hand-ball contact aligns visually!
 */
function getContactPointWorld(
  player: PlayerRuntime,
  mode: 'bump' | 'set' | 'spike' | 'block' | 'dive'
): Vec3 {
  const scale = player.profile.height / 1.85;
  const fwdX = Math.sin(player.facingYaw);
  const fwdZ = Math.cos(player.facingYaw);

  if (mode === 'dive') {
    return {
      x: player.pos.x + player.diveDirX * 0.85,
      y: 0.28,
      z: player.pos.z + player.diveDirZ * 0.85,
    };
  }
  if (mode === 'bump') {
    return {
      x: player.pos.x + fwdX * 0.34,
      y: player.pos.y + 0.98 * scale,
      z: player.pos.z + fwdZ * 0.34,
    };
  }
  if (mode === 'set') {
    return {
      x: player.pos.x + fwdX * 0.22,
      y: player.pos.y + 1.78 * scale,
      z: player.pos.z + fwdZ * 0.22,
    };
  }
  if (mode === 'block') {
    return {
      x: player.pos.x + fwdX * 0.2,
      y: player.pos.y + 1.98 * scale,
      z: player.pos.z + fwdZ * 0.2,
    };
  }
  // 'spike' overhead extended striking hand
  return {
    x: player.pos.x + fwdX * 0.25,
    y: player.pos.y + 1.96 * scale,
    z: player.pos.z + fwdZ * 0.25,
  };
}

/**
 * Human-like ball trajectory reading ("bắt bài" without omniscient telepathy):
 * introduces a realistic reaction window & slight read offset scaled by defense, ball speed & stamina.
 */
function getPerceivedBallLanding(
  player: PlayerRuntime,
  bb: MatchBlackboard,
  targetY: number,
  exactForDive = false
): { x: number; z: number; timeToHit: number; peakY: number } {
  const pred = predictBallTrajectory(bb.ball, targetY, 2.4);
  const isFromOpponent = bb.ball.lastTouchTeam !== player.profile.team;
  if (!isFromOpponent) {
    return pred;
  }

  const sig = `${bb.ball.hitCountThisRally}:${bb.ball.lastActionType}:${bb.ball.lastTouchPlayerId ?? ''}`;
  if (player.lastReadSignature !== sig) {
    player.lastReadSignature = sig;
    const defNorm = statNorm(player.profile.stats.defense);
    const fatigue = 1 - speedFactor(player);
    // Pro athletic split-step reaction: ~55ms (elite fresh) to ~210ms (tired)
    player.readTimer = 0.055 + (1 - defNorm) * 0.085 + fatigue * 0.07;

    // Realistic reading variance scaled by ball speed, float serve flutter, defense & fatigue
    const speedUncertainty = Math.max(0, (bb.ball.speedKmh - 56) / 58);
    const floatNoise = bb.ball.lastActionType === 'serve' && !bb.ball.isSpikeActive ? 0.24 : 0;
    const maxErr =
      (0.12 + speedUncertainty * 0.34 + floatNoise) *
      (1.18 - defNorm * 0.52) *
      (1 + fatigue * 0.65);
    player.readErrX = (Math.random() * 2 - 1) * maxErr;
    player.readErrZ = (Math.random() * 2 - 1) * maxErr;
  }

  const errScale = exactForDive ? 0.42 : player.readTimer > 0 ? 1.25 : 0.85;
  return {
    x: pred.x + player.readErrX * errScale,
    z: pred.z + player.readErrZ * errScale,
    timeToHit: pred.timeToHit,
    peakY: pred.peakY,
  };
}

function moveToward(
  player: PlayerRuntime,
  tx: number,
  tz: number,
  bb: MatchBlackboard,
  sprintBoost = 1.0
): void {
  const side = getSideSign(player.profile.team);
  const clampedX =
    side < 0
      ? Math.max(-COURT_HALF_LENGTH - 1.5, Math.min(-0.42, tx))
      : Math.min(COURT_HALF_LENGTH + 1.5, Math.max(0.42, tx));
  const clampedZ = Math.max(-COURT_HALF_WIDTH - 1.3, Math.min(COURT_HALF_WIDTH + 1.3, tz));

  player.targetX = clampedX;
  player.targetZ = clampedZ;

  const dx = clampedX - player.pos.x;
  const dz = clampedZ - player.pos.z;
  const dist = Math.sqrt(dx * dx + dz * dz);

  if (dist < 0.12) {
    player.vel.x *= 0.55;
    player.vel.z *= 0.55;
    player.facingYaw = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    return;
  }

  const maxSpd = getMaxRunSpeed(player) * sprintBoost;
  const dirX = dx / dist;
  const dirZ = dz / dist;

  const desiredVx = dirX * Math.min(maxSpd, dist * 13.5);
  const desiredVz = dirZ * Math.min(maxSpd, dist * 13.5);

  const accel = 24.0 * bb.dt;
  player.vel.x += (desiredVx - player.vel.x) * Math.min(1, accel);
  player.vel.z += (desiredVz - player.vel.z) * Math.min(1, accel);

  const curSpd = Math.sqrt(player.vel.x * player.vel.x + player.vel.z * player.vel.z);
  if (curSpd > 1.35) {
    player.facingYaw = Math.atan2(player.vel.x, player.vel.z);
    if (player.isGrounded && player.actionLockTimer <= 0) {
      player.pose = 'run';
      player.animPhase += bb.dt * curSpd * 2.5;
    }
    drainEnergy(player, bb.dt * (sprintBoost > 1.05 ? 2.2 : 0.95));
  }
}

interface ShotSimResult {
  landX: number;
  landZ: number;
  landT: number;
  netY: number | null;
  tNet: number;
}

/**
 * Forward-simulates the exact AIR_DRAG + MAGNUS_COEFF + spinDecay physics
 * from `physics.ts` so spikers & servers predict exact landing spots.
 */
function simulateShotLanding(
  from: Vec3,
  vel: Vec3,
  spinZ: number,
  targetY: number
): ShotSimResult {
  let px = from.x;
  let py = from.y;
  let pz = from.z;
  let vx = vel.x;
  let vy = vel.y;
  let vz = vel.z;
  let sz = spinZ;
  const dt = 0.012;
  const decay = Math.exp(-0.55 * dt);
  let netY: number | null = null;
  let tNet = 0.1;
  let t = 0;

  for (let i = 0; i < 240; i++) {
    const prevX = px;
    const prevY = py;
    const prevZ = pz;
    const sp = Math.hypot(vx, vy, vz);
    const drag = AIR_DRAG * sp;
    const ax = -drag * vx - sz * vy * MAGNUS_COEFF;
    const ay = GRAVITY - drag * vy + sz * vx * MAGNUS_COEFF;
    const az = -drag * vz;

    vx += ax * dt;
    vy += ay * dt;
    vz += az * dt;

    px += vx * dt;
    py += vy * dt;
    pz += vz * dt;
    sz *= decay;
    t += dt;

    if (netY === null && ((prevX < 0 && px >= 0) || (prevX > 0 && px <= 0))) {
      const frac = Math.abs(prevX) / Math.max(1e-5, Math.abs(px - prevX));
      netY = prevY + (py - prevY) * frac;
      tNet = Math.max(0.05, t - dt + dt * frac);
    }

    if (py <= targetY && vy < 0) {
      const frac = (prevY - targetY) / Math.max(1e-5, prevY - py);
      return {
        landX: prevX + (px - prevX) * frac,
        landZ: prevZ + (pz - prevZ) * frac,
        landT: Math.max(0.08, t - dt + dt * frac),
        netY,
        tNet,
      };
    }
  }

  return { landX: px, landZ: pz, landT: Math.max(0.1, t), netY, tNet };
}

/**
 * Exact iterative ballistic + Magnus + air-drag solver for spikes, dinks & serves.
 * Guarantees the simulated trajectory clears `NET_HEIGHT + aimMarginOverNet`
 * and lands right at `(to.x, to.z)` without overshooting OUT!
 */
function solveExactBallisticShot(
  from: { x: number; y: number; z: number },
  to: { x: number; y: number; z: number },
  flightTime: number,
  spinZ: number,
  aimMarginOverNet = 0
): { x: number; y: number; z: number } {
  const dragComp = 1.05 + AIR_DRAG * 1.25;
  let vx = ((to.x - from.x) / flightTime) * dragComp;
  let vz = ((to.z - from.z) / flightTime) * dragComp;
  const avgMagnusY = spinZ * vx * MAGNUS_COEFF * 0.85;
  const effG = GRAVITY + avgMagnusY;
  let vy = (to.y - from.y - 0.5 * effG * flightTime * flightTime) / flightTime;

  const crossesNet = (from.x < 0 && to.x > 0) || (from.x > 0 && to.x < 0);
  const desiredNetY = NET_HEIGHT + aimMarginOverNet;
  const dirSign = Math.sign(to.x - from.x) || 1;

  for (let iter = 0; iter < 8; iter++) {
    const sim = simulateShotLanding(from, { x: vx, y: vy, z: vz }, spinZ, to.y);

    // 1. Enforce net clearance constraint first so we never clip unintended nets
    if (crossesNet && aimMarginOverNet !== 0 && sim.netY !== null && sim.netY < desiredNetY) {
      vy += ((desiredNetY - sim.netY) / Math.max(0.06, sim.tNet)) * 0.96;
    }

    // 2. Simultaneously re-solve horizontal velocity against ACTUAL flight time
    const sim2 = simulateShotLanding(from, { x: vx, y: vy, z: vz }, spinZ, to.y);
    const errX = to.x - sim2.landX;
    const errZ = to.z - sim2.landZ;

    vx += (errX / Math.max(0.14, sim2.landT)) * 0.88;
    vz += (errZ / Math.max(0.14, sim2.landT)) * 0.88;

    // Prevent horizontal reversal on steep short shots
    if (dirSign > 0 && vx < 4.0) vx = 4.0;
    if (dirSign < 0 && vx > -4.0) vx = -4.0;

    if (
      Math.hypot(errX, errZ) < 0.05 &&
      (!crossesNet || sim2.netY === null || sim2.netY >= desiredNetY - 0.015)
    ) {
      break;
    }
  }

  return { x: vx, y: vy, z: vz };
}

function solveArcVelocity(
  from: { x: number; y: number; z: number },
  to: { x: number; y: number; z: number },
  flightTime: number,
  liftComp = 0.22
): { x: number; y: number; z: number } {
  const dragComp = 1.07;
  const vx = ((to.x - from.x) / flightTime) * dragComp;
  const vz = ((to.z - from.z) / flightTime) * dragComp;
  const vy = (to.y - from.y - 0.5 * GRAVITY * flightTime * flightTime) / flightTime + liftComp;
  return { x: vx, y: vy, z: vz };
}

/**
 * Body mass/weight factor derived from player height for realistic airborne momentum.
 */
function getBodyWeightFactor(player: PlayerRuntime): number {
  return 0.92 + ((player.profile.height - 1.78) / 0.16) * 0.16;
}

/**
 * Stat-driven vertical leap (0.96m to 1.62m+) with distinct standing vs approach momentum physics.
 * Prevents runaway horizontal velocity from launching players out of the arena!
 */
function triggerJump(
  player: PlayerRuntime,
  powerScale: number,
  jumpStyle: 'standing' | 'approach',
  bb: MatchBlackboard
): void {
  if (!player.isGrounded || player.isExhausted) return;
  const maxJumpHeight = 0.96 + statNorm(player.profile.stats.jump) * 0.64;
  const weight = getBodyWeightFactor(player);
  const h = maxJumpHeight * powerScale * jumpFactor(player);
  player.vel.y = Math.sqrt(2 * Math.abs(GRAVITY) * h);
  player.isGrounded = false;

  if (jumpStyle === 'standing') {
    // Standing vertical jump: convert forward momentum into clean upward lift
    player.vel.x *= 0.22;
    player.vel.z *= 0.22;
  } else {
    // Moving approach jump: cap horizontal carry proportionally to athlete body weight
    const horizSpd = Math.hypot(player.vel.x, player.vel.z);
    const maxCarry = 3.45 / weight;
    if (horizSpd > maxCarry) {
      const ratio = maxCarry / horizSpd;
      player.vel.x *= ratio;
      player.vel.z *= ratio;
    }
  }

  const extraEffortCost = powerScale > 0.96 ? 5.2 * powerScale : 3.8 * powerScale;
  drainEnergy(player, extraEffortCost);
  bb.onJumpStart(player);
}

/**
 * Role home base anchors: each of the 4 AIs has a dedicated court role and home position
 * they return to immediately after attacking or lifting support.
 */
function getRoleHomePosition(player: PlayerRuntime): { x: number; z: number } {
  const side = getSideSign(player.profile.team);
  if (player.profile.preferredRole === 'attacker') {
    return { x: side * 2.15, z: side < 0 ? -1.45 : 1.45 };
  }
  return { x: side * 5.05, z: side < 0 ? 1.45 : -1.45 };
}

// ============================================================================
// Behavior Tree Nodes
// ============================================================================

// 0. EXHAUSTION RECOVERY NODE
const exhaustionRecoveryNode = new Sequence([
  new Condition((p) => p.isExhausted),
  new Action((p, bb) => {
    p.vel.x *= 0.85;
    p.vel.z *= 0.85;
    p.pose = 'exhausted';
    p.animPhase += bb.dt * 2.5;
    p.lastBehavior = `Nằm hồi lực (${Math.round(p.energy)}%)`;

    const recRate = 19.0 + statNorm(p.profile.stats.stamina) * 6.5;
    p.energy = Math.min(100, p.energy + recRate * bb.dt);

    if (p.energy >= 28) {
      p.isExhausted = false;
      p.pose = 'idle';
      p.lastBehavior = 'Hồi sức! Đứng dậy thi đấu';
    }
    return 'SUCCESS';
  }),
]);

// 1. SERVE SEQUENCE (With true hand-ball strike alignment)
const serveSequence = new Sequence([
  new Condition((p, bb) => {
    return (
      (bb.phase === 'pre_serve' || bb.phase === 'serving') &&
      p.profile.id === bb.serverId
    );
  }),
  new Action((p, bb) => {
    const side = getSideSign(p.profile.team);
    const serveX = side * (COURT_HALF_LENGTH + 0.38);
    const serveZ = side < 0 ? -1.6 : 1.6;

    if (bb.phase === 'pre_serve') {
      moveToward(p, serveX, serveZ, bb);
      p.pose = 'idle';
      p.lastBehavior = 'Chuẩn bị giao bóng';
      return 'RUNNING';
    }

    p.serveTimer += bb.dt;
    if (!p.serveTossed) {
      moveToward(p, serveX, serveZ, bb);
      const dist = Math.hypot(p.pos.x - serveX, p.pos.z - serveZ);
      if (dist < 0.38 || p.serveTimer > 0.55) {
        p.serveTossed = true;
        p.serveTimer = 0;
        p.pose = 'serve_toss';
        p.poseTimer = 0.55;
        p.facingYaw = side < 0 ? Math.PI / 2 : -Math.PI / 2;

        const opps = getOpponents(p, bb);
        const oppExhausted = opps.some((o) => o.isExhausted);
        const r = Math.random();
        if (statNorm(p.profile.stats.power) >= 0.60 && p.energy > 52 && r < 0.52) {
          p.serveStrategy = 'jump';
        } else if (oppExhausted || r > 0.82) {
          p.serveStrategy = 'sky_lob';
        } else {
          p.serveStrategy = 'float';
        }

        const scale = p.profile.height / 1.85;
        bb.ball.pos.x = p.pos.x - side * 0.22;
        bb.ball.pos.y = 1.72 * scale;
        bb.ball.pos.z = p.pos.z;
        bb.ball.vel.x = -side * 0.08;
        bb.ball.vel.y = p.serveStrategy === 'jump' ? 6.2 : 5.0;
        bb.ball.vel.z = 0;
        bb.ball.spin = { x: 0, y: 0, z: 0 };
        bb.ball.inPlay = true;
        bb.ball.hasBounced = false;
      }
      p.lastBehavior = 'Tung bóng phát';
      return 'RUNNING';
    }

    if (p.serveStrategy === 'jump' && p.isGrounded && p.serveTimer > 0.22 && bb.ball.pos.y > 2.35) {
      triggerJump(p, 0.95, 'approach', bb);
      p.pose = 'jump_approach';
    }

    const handPt = getContactPointWorld(p, 'spike');
    const distToHand = Math.hypot(
      bb.ball.pos.x - handPt.x,
      bb.ball.pos.y - handPt.y,
      bb.ball.pos.z - handPt.z
    );

    const readyToStrike =
      (p.serveTimer > 0.34 && bb.ball.vel.y < 1.2 && distToHand < 0.56) ||
      (bb.ball.vel.y < 0 && bb.ball.pos.y <= handPt.y + 0.12 && Math.hypot(bb.ball.pos.x - handPt.x, bb.ball.pos.z - handPt.z) < 0.52) ||
      p.serveTimer > 1.15;

    if (readyToStrike) {
      const oppSide = -side;
      const opps = getOpponents(p, bb);
      // Aim toward weaker/open spot between defenders
      const openOpp = opps.reduce((a, b) => (a.energy < b.energy ? a : b));
      const accNorm = statNorm(p.profile.stats.accuracy);
      const serveSpread = (1 - accNorm) * 0.72 + (1 - speedFactor(p)) * 1.15;
      const targetX = oppSide * Math.min(8.25, Math.max(3.1, 4.7 + Math.random() * 2.25 + (Math.random() - 0.5) * serveSpread));
      const baseZ = openOpp.isExhausted ? openOpp.pos.z : (Math.random() * 2 - 1) * 2.75;
      const targetZ = Math.max(-4.2, Math.min(4.2, baseZ + (Math.random() - 0.5) * serveSpread));

      const powerNorm = statNorm(p.profile.stats.power);
      // Natural human net risk when tired or aggressive jump-serving
      const naturalMargin = p.energy < 35 ? 0.05 : p.serveStrategy === 'jump' ? 0.18 + accNorm * 0.08 : 0.40;

      if (p.serveStrategy === 'jump' && !p.isGrounded) {
        const flightTime = (0.72 - powerNorm * 0.11) / powerFactor(p);
        const spinZ = side * (22 + powerNorm * 10);
        bb.ball.vel = solveExactBallisticShot(
          bb.ball.pos,
          { x: targetX, y: BALL_RADIUS + 0.04, z: targetZ },
          flightTime,
          spinZ,
          naturalMargin
        );
        bb.ball.spin = { x: 0, y: 0, z: spinZ };
        bb.ball.isSpikeActive = true;
        p.lastBehavior = 'Nhảy phát bóng uy lực';
      } else if (p.serveStrategy === 'sky_lob') {
        const lobX = oppSide * (6.1 + Math.random() * 1.1);
        bb.ball.vel = solveExactBallisticShot(
          bb.ball.pos,
          { x: lobX, y: BALL_RADIUS + 0.04, z: targetZ * 0.85 },
          1.48,
          -side * 4,
          1.45
        );
        bb.ball.spin = { x: 0, y: 0, z: -side * 4 };
        bb.ball.isSpikeActive = false;
        p.lastBehavior = 'Ném bổng chiến thuật';
      } else {
        const flightTime = 1.05 - powerNorm * 0.12;
        bb.ball.vel = solveExactBallisticShot(
          bb.ball.pos,
          { x: targetX, y: BALL_RADIUS + 0.04, z: targetZ },
          flightTime,
          0,
          naturalMargin
        );
        bb.ball.spin = { x: 0, y: 0, z: 0 };
        bb.ball.isSpikeActive = false;
        p.lastBehavior = 'Phát bóng nổi';
      }

      p.pose = 'spike_whip';
      p.poseTimer = 0.45;
      p.actionLockTimer = 0.4;
      bb.ball.lastTouchTeam = p.profile.team;
      bb.ball.lastTouchPlayerId = p.profile.id;
      bb.ball.lastActionType = 'serve';
      bb.ball.lastStrikePowerStat = p.profile.stats.power * powerFactor(p);
      bb.ball.hitCountThisRally++;
      bb.lastHitterId = p.profile.id;
      if (p.profile.team === 'A') bb.touchesB = 0;
      else bb.touchesA = 0;
      bb.phase = 'rally';
      drainEnergy(p, p.serveStrategy === 'jump' ? 3.8 : 1.5);

      const sp = Math.hypot(bb.ball.vel.x, bb.ball.vel.y, bb.ball.vel.z) * 3.6;
      bb.ball.speedKmh = sp;
      bb.onBallStrike(p, 'serve', sp, bb.ball.pos.y);
      return 'SUCCESS';
    }

    p.lastBehavior = 'Canh điểm phát bóng';
    return 'RUNNING';
  }),
]);

// ============================================================================
// Helper: Active Ball Chaser (Strictly obeys max 3 touches & cannot chase own serve)
// ============================================================================
function isDesignatedChaser(player: PlayerRuntime, bb: MatchBlackboard): boolean {
  if (player.isExhausted) return false;
  if (getTeamTouches(player.profile.team, bb) >= MAX_TOUCHES_PER_SIDE) return false;
  // Never chase your own team's serve rebound off net
  if (bb.ball.lastActionType === 'serve' && bb.ball.lastTouchTeam === player.profile.team) {
    return false;
  }

  const side = getSideSign(player.profile.team);
  const oppTeam: TeamId = player.profile.team === 'A' ? 'B' : 'A';
  const oppTouches = getTeamTouches(oppTeam, bb);
  const ballOnOppCourt = side < 0 ? bb.ball.pos.x > 0.15 : bb.ball.pos.x < -0.15;

  // NEVER abandon defense to chase a ball while the opponent is still setting Touch 1/2 on their own side!
  if (bb.ball.lastTouchTeam === oppTeam && ballOnOppCourt) {
    const headingFastToUs = side < 0 ? bb.ball.vel.x < -2.4 : bb.ball.vel.x > 2.4;
    let uncontestedOverpass = false;
    if (headingFastToUs) {
      const predLand = predictBallTrajectory(bb.ball, 1.35, 1.4);
      const landsOnOurSide = side < 0 ? predLand.x < -0.25 : predLand.x > 0.25;
      if (landsOnOurSide) {
        const opps = getOpponents(player, bb);
        const oppCloseToBall = opps.some(
          (o) =>
            !o.isExhausted &&
            o.profile.id !== bb.lastHitterId &&
            Math.hypot(o.pos.x - bb.ball.pos.x, o.pos.z - bb.ball.pos.z) < 1.85
        );
        uncontestedOverpass = !oppCloseToBall;
      }
    }

    const oppCrossingShot =
      oppTouches >= MAX_TOUCHES_PER_SIDE ||
      bb.ball.lastActionType === 'serve' ||
      bb.ball.lastActionType === 'spike' ||
      (bb.ball.lastActionType === 'block' && (side < 0 ? bb.ball.vel.x < -0.5 : bb.ball.vel.x > 0.5)) ||
      uncontestedOverpass;
    if (!oppCrossingShot) return false;
  }

  const ballPhysicallyOnOurSide = side < 0 ? bb.ball.pos.x < 0.05 : bb.ball.pos.x > -0.05;
  const ballHeadingToUs =
    bb.ball.lastTouchTeam !== player.profile.team ||
    (side < 0 ? bb.ball.pos.x < 0.35 : bb.ball.pos.x > -0.35);

  if (!ballHeadingToUs) return false;

  const teammate = getTeammate(player, bb);
  if (
    bb.lastHitterId === player.profile.id &&
    bb.ball.lastTouchTeam === player.profile.team &&
    bb.ball.lastActionType !== 'block'
  ) {
    return false;
  }

  if (teammate.isExhausted || teammate.cooldownTimer > 0) {
    return true;
  }

  if (
    bb.lastHitterId === teammate.profile.id &&
    bb.ball.lastTouchTeam === player.profile.team &&
    bb.ball.lastActionType !== 'block'
  ) {
    return true;
  }

  const pred = predictBallTrajectory(bb.ball, 0.85);
  const onMySide =
    (side < 0 ? pred.x <= 0.35 : pred.x >= -0.35) ||
    (ballPhysicallyOnOurSide && bb.ball.lastTouchTeam !== player.profile.team);
  if (!onMySide) return false;

  const targetX = ballPhysicallyOnOurSide && (side < 0 ? pred.x > 0 : pred.x < 0) ? bb.ball.pos.x : pred.x;
  const targetZ = ballPhysicallyOnOurSide && (side < 0 ? pred.x > 0 : pred.x < 0) ? bb.ball.pos.z : pred.z;

  const myDist = Math.hypot(player.pos.x - targetX, player.pos.z - targetZ);
  const mateDist = Math.hypot(teammate.pos.x - targetX, teammate.pos.z - targetZ);

  // Role-aware Touch 1 priority: defender covers mid/deep court while attacker handles short net drops
  let myRoleBias = 0;
  let mateRoleBias = 0;
  if (getTeamTouches(player.profile.team, bb) === 0) {
    const absTargetX = Math.abs(targetX);
    if (absTargetX >= 2.45) {
      if (player.profile.preferredRole === 'defender') myRoleBias = -0.24;
      else mateRoleBias = -0.24;
    } else if (absTargetX < 2.15) {
      if (player.profile.preferredRole === 'attacker') myRoleBias = -0.22;
      else mateRoleBias = -0.22;
    }
  }

  const myAirPenalty = !player.isGrounded && player.pose === 'block' ? 0.24 : 0;
  const mateAirPenalty = !teammate.isGrounded && teammate.pose === 'block' ? 0.24 : 0;
  const myTime = myDist / Math.max(3.5, getMaxRunSpeed(player)) + myRoleBias + myAirPenalty;
  const mateTime = mateDist / Math.max(3.5, getMaxRunSpeed(teammate)) + mateRoleBias + mateAirPenalty;

  if (Math.abs(myTime - mateTime) < 0.04) {
    return myDist <= mateDist + 0.05;
  }
  return myTime < mateTime;
}

// 2. EMERGENCY LONG-RANGE DIVE ONLY (Close balls are popped easily; diving is ONLY for unreachable saves & drains heavy stamina!)
const emergencyDiveSequence = new Sequence([
  new Condition((p, bb) => {
    if (
      bb.phase !== 'rally' ||
      !p.isGrounded ||
      p.isDiving ||
      p.cooldownTimer > 0 ||
      p.isExhausted ||
      p.energy <= 14
    ) {
      return false;
    }
    if (!isDesignatedChaser(p, bb)) return false;

    const predFloor = getPerceivedBallLanding(p, bb, BALL_RADIUS + 0.22, true);
    const side = getSideSign(p.profile.team);
    const inCourtArea =
      (side < 0 ? predFloor.x < -0.15 : predFloor.x > 0.15) &&
      Math.abs(predFloor.x) < COURT_HALF_LENGTH + 1.45 &&
      Math.abs(predFloor.z) < COURT_HALF_WIDTH + 1.35;

    if (!inCourtArea) return false;

    const dist = Math.hypot(predFloor.x - p.pos.x, predFloor.z - p.pos.z);
    // If close enough to step & bump/pop easily, DO NOT dive!
    const runnableReach = getMaxRunSpeed(p) * Math.max(0.05, predFloor.timeToHit - 0.06) + 0.65;
    return (
      dist >= 1.98 &&
      dist > runnableReach &&
      dist <= 3.55 &&
      predFloor.timeToHit >= 0.10 &&
      predFloor.timeToHit <= 0.72 &&
      bb.ball.pos.y < 2.45
    );
  }),
  new Action((p, bb) => {
    const predFloor = getPerceivedBallLanding(p, bb, BALL_RADIUS + 0.22, true);
    const dx = predFloor.x - p.pos.x;
    const dz = predFloor.z - p.pos.z;
    const dist = Math.max(0.01, Math.hypot(dx, dz));

    const slideT = Math.min(0.60, Math.max(0.16, predFloor.timeToHit));
    const slideIntegral = (1 - Math.exp(-2.15 * slideT)) / 2.15;
    const maxDiveSpeed = (8.6 + statNorm(p.profile.stats.speed) * 2.1) * speedFactor(p);
    const neededDiveSpeed = Math.max(
      6.4,
      Math.min(maxDiveSpeed, (dist - 0.48) / Math.max(0.14, slideIntegral))
    );

    p.isDiving = true;
    p.diveDirX = dx / dist;
    p.diveDirZ = dz / dist;
    p.vel.x = p.diveDirX * neededDiveSpeed;
    p.vel.z = p.diveDirZ * neededDiveSpeed;
    p.facingYaw = Math.atan2(p.diveDirX, p.diveDirZ);
    p.pose = 'dive';
    p.poseTimer = 0.64;
    p.actionLockTimer = 0.62;
    // Emergency long dives drain stamina faster than normal touches
    drainEnergy(p, 8.5);
    bb.onDiveStart(p);
    p.lastBehavior = dist > 2.95 ? 'Trượt cứu bóng nguy cấp cực xa!' : 'Trượt cứu bóng nguy cấp!';
    return 'SUCCESS';
  }),
]);

// 3. ROLE-DRIVEN NET BLOCK SEQUENCE (Primary net blocker is the team's Chủ công, unless exhausted)
const blockSequence = new Sequence([
  new Condition((p, bb) => {
    if (bb.phase !== 'rally' || !p.isGrounded || p.isDiving || p.cooldownTimer > 0 || p.isExhausted) {
      return false;
    }
    const oppTeam: TeamId = p.profile.team === 'A' ? 'B' : 'A';
    const oppTouches = getTeamTouches(oppTeam, bb);
    const side = getSideSign(p.profile.team);
    const ballOnOppSide = side < 0 ? bb.ball.pos.x > 0.12 : bb.ball.pos.x < -0.12;
    if (!ballOnOppSide || bb.ball.lastTouchTeam !== oppTeam) return false;

    const teammate = getTeammate(p, bb);
    if (teammate.isExhausted) return false;

    const opps = getOpponents(p, bb);
    // Strictly keep the backcourt defender in deep defense; only Chủ công blocks at the net!
    return (
      p.profile.preferredRole === 'attacker' &&
      Math.abs(bb.ball.pos.x) < 4.4 &&
      (oppTouches >= 2 ||
        (oppTouches === 1 && opps.some((o) => !o.isGrounded && Math.abs(o.pos.x) < 2.2)))
    );
  }),
  new Action((p, bb) => {
    const side = getSideSign(p.profile.team);
    const pred = getPerceivedBallLanding(p, bb, 2.55);
    const oppAttacker = getOpponents(p, bb).find(
      (opp) =>
        !opp.isExhausted &&
        (!opp.isGrounded || Math.hypot(opp.pos.x - pred.x, opp.pos.z - pred.z) < 2.2)
    );

    const blockX = side * 0.58;
    const targetZ = oppAttacker ? pred.z * 0.65 + oppAttacker.pos.z * 0.35 : pred.z;
    const blockZ = Math.max(-COURT_HALF_WIDTH + 0.45, Math.min(COURT_HALF_WIDTH - 0.45, targetZ));

    moveToward(p, blockX, blockZ, bb, 1.22);
    p.facingYaw = side < 0 ? Math.PI / 2 : -Math.PI / 2;

    if (oppAttacker) {
      const attackSig = `${bb.ball.lastTouchTeam}_${bb.touchesA}_${bb.touchesB}_${oppAttacker.profile.id}`;
      if (p.lastBlockSig !== attackSig) {
        p.lastBlockSig = attackSig;
        const defNorm = statNorm(p.profile.stats.defense);
        const readChance = 0.54 + defNorm * 0.34;
        p.shouldBlockThisAttack = Math.random() < readChance;
      }
    }

    const attackerNearBall =
      oppAttacker &&
      Math.hypot(oppAttacker.pos.x - bb.ball.pos.x, oppAttacker.pos.z - bb.ball.pos.z) < 1.35;
    const isOppAttackWindow =
      oppAttacker &&
      ((!oppAttacker.isGrounded && oppAttacker.vel.y < 1.8 && bb.ball.pos.y < 3.55) ||
        (attackerNearBall &&
          pred.timeToHit <= 0.36 &&
          bb.ball.pos.y > 2.22 &&
          bb.ball.vel.y < 1.2));

    if (
      isOppAttackWindow &&
      p.shouldBlockThisAttack &&
      Math.abs(p.pos.x - blockX) < 0.78 &&
      Math.abs(p.pos.z - blockZ) < 0.92
    ) {
      triggerJump(p, 1.03, 'standing', bb);
      p.pose = 'block';
      p.poseTimer = 0.6;
      p.actionLockTimer = 0.42;
      p.lastBehavior = 'Nhảy tại chỗ chắn lưới';
      return 'SUCCESS';
    }

    p.lastBehavior = 'Bám chắn sát tay đập';
    return 'RUNNING';
  }),
]);

// 4. HIGH-ALTITUDE SPIKE / 3-TOUCH ATTACK SEQUENCE (Only 2-touch when Touch 1 is genuinely high at the net!)
const spikeAttackSequence = new Sequence([
  new Condition((p, bb) => {
    if (bb.phase !== 'rally' || p.isDiving || p.cooldownTimer > 0 || p.isExhausted) return false;
    if (!isDesignatedChaser(p, bb)) return false;
    const touches = getTeamTouches(p.profile.team, bb);
    if (touches === 2) return true;
    const horiz = Math.hypot(bb.ball.pos.x - p.pos.x, bb.ball.pos.z - p.pos.z);
    // Allow 2-touch attack ONLY when Touch 1 overpass is truly high (>= 2.88m) right near the net
    if (
      touches === 1 &&
      bb.ball.pos.y >= 2.88 &&
      bb.ball.vel.y < 1.1 &&
      Math.abs(bb.ball.pos.x) < 1.25 &&
      horiz < 1.15
    ) {
      return true;
    }
    return false;
  }),
  new Action((p, bb) => {
    const side = getSideSign(p.profile.team);
    const scale = p.profile.height / 1.85;
    const effectiveMaxJump = (0.96 + statNorm(p.profile.stats.jump) * 0.64) * jumpFactor(p);
    const maxArmReachY = effectiveMaxJump * 1.08 + 1.94 * scale;

    // Inspect the actual high-set arc so spiker leaps aggressively to smash at peak height!
    const peakProbe = predictBallTrajectory(bb.ball, 1.35 * scale, 1.65);
    const isLowTouch3 = peakProbe.peakY < 2.28 && bb.ball.pos.y < 2.28;
    const rawContactY = isLowTouch3
      ? Math.max(1.12 * scale, Math.min(2.05, peakProbe.peakY - 0.1))
      : Math.min(maxArmReachY, Math.max(2.58, peakProbe.peakY - 0.30));
    const matchedContactY = Math.min(rawContactY, peakProbe.peakY - 0.08);

    const predPeak = predictBallTrajectory(bb.ball, matchedContactY, 1.75);
    const strikeX =
      side < 0
        ? Math.max(-COURT_HALF_LENGTH + 0.45, Math.min(-0.52, predPeak.x))
        : Math.min(COURT_HALF_LENGTH - 0.45, Math.max(0.52, predPeak.x));
    const strikeZ = Math.max(-COURT_HALF_WIDTH + 0.38, Math.min(COURT_HALF_WIDTH - 0.38, predPeak.z));

    const horizDist = Math.hypot(p.pos.x - strikeX, p.pos.z - strikeZ);
    if (p.isGrounded) {
      if (horizDist >= 0.34) {
        moveToward(p, strikeX, strikeZ, bb, 1.30);
      } else {
        // Hold poised athletic stance under rising high set
        p.vel.x *= 0.62;
        p.vel.z *= 0.62;
        p.facingYaw = side < 0 ? Math.PI / 2 : -Math.PI / 2;
        if (p.actionLockTimer <= 0) {
          p.pose = 'idle';
        }
      }
    } else {
      // Weighted airborne drift alignment toward descending set
      const weight = getBodyWeightFactor(p);
      const airErrX = strikeX - p.pos.x;
      const airErrZ = strikeZ - p.pos.z;
      const airErrMag = Math.hypot(airErrX, airErrZ);
      if (airErrMag > 0.14) {
        const steerMax = 2.2 / weight;
        const steerX = (airErrX / airErrMag) * Math.min(steerMax, airErrMag * 3.8);
        const steerZ = (airErrZ / airErrMag) * Math.min(steerMax, airErrMag * 3.8);
        p.vel.x += (steerX - p.vel.x) * Math.min(1, 4.2 * bb.dt);
        p.vel.z += (steerZ - p.vel.z) * Math.min(1, 4.2 * bb.dt);
      }
    }

    const curRunSpd = Math.hypot(p.vel.x, p.vel.z);
    const desiredJumpH = Math.max(
      0.52,
      Math.min(effectiveMaxJump * 1.12, matchedContactY - 1.88 * scale)
    );
    const jumpPowerScale = Math.max(0.62, Math.min(1.10, desiredJumpH / effectiveMaxJump));
    const timeToApex = Math.sqrt((2 * desiredJumpH) / Math.abs(GRAVITY));

    if (
      p.isGrounded &&
      horizDist < 0.88 &&
      (predPeak.timeToHit <= timeToApex + 0.10 ||
        (bb.ball.vel.y < 0.7 && bb.ball.pos.y <= matchedContactY + 0.52)) &&
      bb.ball.pos.y > 2.08 &&
      bb.ball.pos.y < 5.35
    ) {
      const isApproach = horizDist >= 0.36 || curRunSpd >= 1.35;
      triggerJump(p, jumpPowerScale, isApproach ? 'approach' : 'standing', bb);
      p.pose = isApproach ? 'jump_approach' : 'jump_windup';
      p.poseTimer = 0.56;
      p.facingYaw = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      p.lastBehavior = isApproach
        ? Math.abs(p.pos.x) > 3.1
          ? 'Lao lên đập trên cao sau 3m!'
          : 'Chạy đà nhảy cao đập bóng!'
        : 'Bật cao tại chỗ đập bóng!';
      return 'RUNNING';
    }

    const spikeHand = getContactPointWorld(p, 'spike');
    const swingMinY = p.pos.y + 1.32 * scale;
    const swingMaxY = p.pos.y + 2.14 * scale;
    const clampedArmY = Math.max(swingMinY, Math.min(swingMaxY, bb.ball.pos.y));
    const horizToHand = Math.hypot(bb.ball.pos.x - spikeHand.x, bb.ball.pos.z - spikeHand.z);
    const vertArmGap = Math.abs(bb.ball.pos.y - clampedArmY);

    if (!p.isGrounded && horizToHand < 0.95 && p.pose !== 'spike_whip') {
      p.pose = Math.hypot(p.vel.x, p.vel.z) >= 1.25 ? 'jump_approach' : 'jump_windup';
      const toBallX = bb.ball.pos.x - p.pos.x;
      const toBallZ = bb.ball.pos.z - p.pos.z;
      if (Math.hypot(toBallX, toBallZ) > 0.2) {
        p.facingYaw = Math.atan2(toBallX, toBallZ);
      } else {
        p.facingYaw = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      }
    }

    const airContactReady =
      !p.isGrounded && horizToHand <= 0.68 && vertArmGap <= 0.28 && bb.ball.vel.y < 2.2;
    const groundContactReady =
      p.isGrounded &&
      bb.ball.pos.y < 2.34 &&
      bb.ball.vel.y < 0.85 &&
      Math.hypot(bb.ball.pos.x - p.pos.x, bb.ball.pos.z - p.pos.z) <= 0.82;

    if (airContactReady || groundContactReady) {
      const oppSide = -side;
      if (p.isGrounded && bb.ball.pos.y < NET_HEIGHT - 0.04) {
        const safeAction: 'bump' | 'set' = bb.ball.pos.y < 1.72 * scale ? 'bump' : 'set';
        const safeX = oppSide * (4.6 + Math.random() * 1.4);
        const safeZ = (Math.random() - 0.5) * 4.4;
        bb.ball.vel = solveExactBallisticShot(
          bb.ball.pos,
          { x: safeX, y: BALL_RADIUS + 0.05, z: safeZ },
          safeAction === 'bump' ? 1.22 : 1.12,
          0,
          0.62
        );
        bb.ball.spin = { x: 0, y: 0, z: 0 };
        bb.ball.isSpikeActive = false;
        p.pose = safeAction;
        p.poseTimer = 0.42;
        p.actionLockTimer = 0.34;
        p.cooldownTimer = 0.35;
        p.facingYaw = side < 0 ? Math.PI / 2 : -Math.PI / 2;
        p.lastBehavior =
          safeAction === 'bump' ? 'Cứu bóng chạm 3 qua lưới!' : 'Đẩy bóng bổng an toàn qua lưới!';

        bb.ball.lastTouchTeam = p.profile.team;
        bb.ball.lastTouchPlayerId = p.profile.id;
        bb.ball.lastActionType = safeAction;
        bb.ball.lastStrikePowerStat = p.profile.stats.power * powerFactor(p);
        bb.ball.hitCountThisRally++;
        bb.lastHitterId = p.profile.id;
        if (p.profile.team === 'A') {
          bb.touchesA++;
          bb.touchesB = 0;
        } else {
          bb.touchesB++;
          bb.touchesA = 0;
        }

        drainEnergy(p, 2.2);
        const sp = Math.hypot(bb.ball.vel.x, bb.ball.vel.y, bb.ball.vel.z) * 3.6;
        bb.ball.speedKmh = sp;
        bb.onBallStrike(p, safeAction, sp, bb.ball.pos.y);
        return 'SUCCESS';
      }
      const opps = getOpponents(p, bb);
      const activeBlockers = opps.filter((o) => !o.isExhausted && Math.abs(o.pos.x) < 1.45);
      const blockerInFront = activeBlockers.some(
        (o) => !o.isGrounded && Math.abs(o.pos.z - p.pos.z) < 0.95
      );
      const lowEnergyOpp = opps.find((o) => o.isExhausted || o.energy < 38);

      // Mistake detection: did BOTH opponents crowd front row leaving deep backcourt empty?
      const maxOppDepth = Math.max(Math.abs(opps[0].pos.x), Math.abs(opps[1].pos.x));
      const bothOppsFront = maxOppDepth < 4.35;

      const isBackRowAttack = Math.abs(bb.ball.pos.x) >= 2.85;
      const highAngleAvailable = !isBackRowAttack && bb.ball.pos.y >= 2.82 && Math.abs(bb.ball.pos.x) < 2.25;
      const spikerSideZ = p.pos.z >= 0 ? 1 : -1;
      const midOppX = (opps[0].pos.x + opps[1].pos.x) * 0.5;
      const midOppZ = (opps[0].pos.z + opps[1].pos.z) * 0.5;
      const accNorm = statNorm(p.profile.stats.accuracy);
      const cleanHitQuality = bb.ball.pos.y >= 2.65 && p.energy >= 45 && !isBackRowAttack;

      // Balanced realistic attack zones: high-percentage cross/seam shots vs high-risk dead corners
      const candidates: { x: number; z: number; bonus: number }[] = [
        // Safe bread-and-butter deep cross & mid-line drives
        { x: oppSide * 5.95, z: -spikerSideZ * 2.25, bonus: 0.45 },
        { x: oppSide * 5.85, z: spikerSideZ * 2.20, bonus: 0.38 },
        { x: oppSide * 4.90, z: -spikerSideZ * 2.65, bonus: 0.36 },
        { x: oppSide * 6.15, z: 0, bonus: 0.28 },
        {
          x: oppSide * Math.max(4.4, Math.min(6.4, Math.abs(midOppX) + 0.95)),
          z: Math.max(-2.6, Math.min(2.6, midOppZ)),
          bonus: 0.34,
        },
        // High-risk tight baseline / sideline dead-corner shots
        { x: oppSide * 7.10, z: -spikerSideZ * 3.12, bonus: 0.10 },
        { x: oppSide * 7.12, z: spikerSideZ * 3.08, bonus: 0.08 },
      ];

      if (highAngleAvailable) {
        candidates.push({ x: oppSide * 4.05, z: -spikerSideZ * 3.05, bonus: 0.48 });
      }
      if (bothOppsFront) {
        // Exploit opponent positioning mistake when nobody guards the backcourt!
        candidates.push({ x: oppSide * 6.95, z: -spikerSideZ * 2.15, bonus: 2.15 });
        candidates.push({ x: oppSide * 6.95, z: spikerSideZ * 2.15, bonus: 2.05 });
      }
      if (lowEnergyOpp) {
        candidates.push({
          x: oppSide * Math.min(6.75, Math.max(3.8, Math.abs(lowEnergyOpp.pos.x) + 1.05)),
          z: Math.max(-2.85, Math.min(2.85, lowEnergyOpp.pos.z + (lowEnergyOpp.pos.z > 0 ? -0.9 : 0.9))),
          bonus: lowEnergyOpp.isExhausted ? 1.85 : 0.72,
        });
      }

      let bestTarget = candidates[0];
      let bestScore = -999;
      for (const c of candidates) {
        let minOppEffDist = 99;
        let gazeExploitBonus = 0;

        for (const o of opps) {
          if (o.isExhausted) continue;
          const predOx = o.pos.x + o.vel.x * 0.22;
          const predOz = o.pos.z + o.vel.z * 0.22;
          const dx = c.x - predOx;
          const dz = c.z - predOz;
          const d = Math.hypot(dx, dz);

          // Observe opponent's eye/gaze orientation (facingYaw): exploit blind spots!
          const eyeX = Math.sin(o.facingYaw);
          const eyeZ = Math.cos(o.facingYaw);
          const gazeDot = (eyeX * dx + eyeZ * dz) / Math.max(0.25, d);
          if (gazeDot < 0.12) {
            gazeExploitBonus += 0.65;
          }
          const posturePenalty =
            (o.isDiving ? 1.8 : 0) +
            (o.cooldownTimer > 0.05 ? 1.1 : 0) +
            (!o.isGrounded && Math.abs(o.pos.x) > 1.5 ? 0.7 : 0);

          const effD = d + (1 - speedFactor(o)) * 0.85 + posturePenalty;
          if (effD < minOppEffDist) minOppEffDist = effD;
        }

        // Defenders anticipate if spiker tries to spam the exact same spot repeatedly
        const repeatingLastSpot =
          p.lastSpikeTargetX !== 0 &&
          Math.hypot(c.x - p.lastSpikeTargetX, c.z - p.lastSpikeTargetZ) < 1.65;
        if (repeatingLastSpot) {
          minOppEffDist -= 0.45;
        }

        let blockPenalty = 0;
        const fracNet = Math.abs(bb.ball.pos.x) / Math.max(0.2, Math.abs(c.x - bb.ball.pos.x));
        const zAtNet = bb.ball.pos.z + (c.z - bb.ball.pos.z) * fracNet;
        for (const b of activeBlockers) {
          const zGap = Math.abs(b.pos.z - zAtNet);
          if (!b.isGrounded && zGap < 0.85) {
            blockPenalty += 2.4;
          } else if (zGap < 0.72) {
            blockPenalty += 0.9;
          }
        }

        // Realistic risk penalty for trying tight dead-corner / baseline edge shots!
        const isTightCorner = Math.abs(c.x) >= 6.75 && Math.abs(c.z) >= 2.85;
        const isDeepEdge = Math.abs(c.x) >= 6.85 || Math.abs(c.z) >= 3.0;
        let edgeRiskPenalty = isTightCorner
          ? 1.65 - accNorm * 0.95
          : isDeepEdge
            ? 0.95 - accNorm * 0.55
            : 0;
        if (isTightCorner && !cleanHitQuality) {
          edgeRiskPenalty += 0.95; // Off-balance / low set / back-row shouldn't spam dead corners
        }
        const antiSpamPenalty = repeatingLastSpot ? 1.25 : 0;

        const score =
          minOppEffDist +
          c.bonus +
          gazeExploitBonus * 0.45 -
          blockPenalty -
          edgeRiskPenalty -
          antiSpamPenalty +
          Math.random() * 0.42;
        if (score > bestScore) {
          bestScore = score;
          bestTarget = c;
        }
      }

      p.lastSpikeTargetX = bestTarget.x;
      p.lastSpikeTargetZ = bestTarget.z;

      // Bell-shaped natural physical dispersion driven by `accuracy`, shot difficulty & fatigue
      // Crucial: DO NOT clamp dispersed shots back inside 7.52/3.62 so edge shots carry real OUT risk!
      const bellRand = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.12;
      const baseSpread = 0.68 - accNorm * 0.42; // ~0.44m at 80 acc, ~0.26m at rare 95 acc
      const edgeDifficulty =
        (Math.max(0, Math.abs(bestTarget.x) - 5.75) * 0.16 +
          Math.max(0, Math.abs(bestTarget.z) - 2.25) * 0.22) *
        (1.15 - accNorm * 0.65);
      const situationNoise =
        (bb.ball.pos.y < 2.48 ? 0.16 : 0) + (isBackRowAttack ? 0.15 : 0);
      const fatigueScale = 1 + (1 - speedFactor(p)) * 0.58;

      const spreadX = (baseSpread + edgeDifficulty + situationNoise) * fatigueScale;
      const spreadZ = (baseSpread * 0.88 + edgeDifficulty * 0.92 + situationNoise * 0.85) * fatigueScale;

      const targetX =
        oppSide * Math.max(2.6, Math.min(9.1, Math.abs(bestTarget.x) + bellRand() * spreadX));
      const targetZ = Math.max(-4.85, Math.min(4.85, bestTarget.z + bellRand() * spreadZ));

      const isAimedOutLong = Math.abs(targetX) > COURT_HALF_LENGTH + BALL_RADIUS;
      const isAimedOutWide = Math.abs(targetZ) > COURT_HALF_WIDTH + BALL_RADIUS;
      const isShotOut = isAimedOutLong || isAimedOutWide;

      const backOpp = opps.reduce((a, b) => (Math.abs(a.pos.x) > Math.abs(b.pos.x) ? a : b));
      const shortOpen = Math.abs(backOpp.pos.x) > 4.2;
      if (blockerInFront && shortOpen && !isBackRowAttack && !isShotOut && Math.random() < 0.34) {
        const dinkX = oppSide * (2.25 + Math.random() * 1.15);
        const dinkZ = Math.max(-3.1, Math.min(3.1, backOpp.pos.z > 0 ? -2.1 : 2.1));
        bb.ball.vel = solveExactBallisticShot(
          bb.ball.pos,
          { x: dinkX, y: BALL_RADIUS + 0.05, z: dinkZ },
          0.74,
          side * 6,
          0.3
        );
        bb.ball.spin = { x: 0, y: 0, z: side * 6 };
        bb.ball.isSpikeActive = false;
        p.pose = 'set';
        p.lastBehavior = 'Bỏ nhỏ thông minh qua chắn!';
      } else {
        const powerNorm = statNorm(p.profile.stats.power);
        const pFactor = powerFactor(p);
        // High-altitude contact unlocks steeper, faster & heavier overhead slams!
        const heightAdvantage = Math.max(0, Math.min(1.0, (bb.ball.pos.y - 2.62) / 0.88));
        const spikeFlight =
          ((isBackRowAttack ? 0.42 : 0.37) - powerNorm * 0.085 - heightAdvantage * 0.048) /
          pFactor;
        const spinZ = side * (30 + powerNorm * 18 + heightAdvantage * 9) * pFactor;
        const netNoise = (Math.random() - 0.5) * (0.14 - accNorm * 0.08);
        const baseNetMargin = isBackRowAttack
          ? 0.18
          : bb.ball.pos.y >= 2.95
            ? 0.13
            : bb.ball.pos.y > 2.72
              ? 0.16
              : p.energy < 42
                ? 0.06
                : 0.14;
        const naturalNetMargin = baseNetMargin + netNoise;

        bb.ball.vel = solveExactBallisticShot(
          bb.ball.pos,
          { x: targetX, y: BALL_RADIUS, z: targetZ },
          spikeFlight,
          spinZ,
          naturalNetMargin
        );
        bb.ball.spin = { x: 0, y: 0, z: spinZ };
        bb.ball.isSpikeActive = true;
        p.pose = 'spike_whip';
        p.lastBehavior = isAimedOutWide
          ? 'Đập góc hẹp chệch biên!'
          : isAimedOutLong
            ? 'Đập cuối sân hơi dư lực!'
            : bothOppsFront
              ? 'Tận dụng sân sau trống!'
              : heightAdvantage > 0.45 && pFactor > 0.85
                ? 'Đập trên cao sấm sét!'
                : isBackRowAttack
                  ? 'Đập sau vạch 3m uy lực!'
                  : 'Đập bóng xé góc!';
      }

      p.poseTimer = 0.44;
      p.actionLockTimer = 0.4;
      p.cooldownTimer = 0.35;
      p.facingYaw = side < 0 ? Math.PI / 2 : -Math.PI / 2;

      bb.ball.lastTouchTeam = p.profile.team;
      bb.ball.lastTouchPlayerId = p.profile.id;
      bb.ball.lastActionType = 'spike';
      bb.ball.lastStrikePowerStat = p.profile.stats.power * powerFactor(p);
      bb.ball.hitCountThisRally++;
      bb.lastHitterId = p.profile.id;
      if (p.profile.team === 'A') {
        bb.touchesA++;
        bb.touchesB = 0;
      } else {
        bb.touchesB++;
        bb.touchesA = 0;
      }

      drainEnergy(p, 5.0);
      const sp = Math.hypot(bb.ball.vel.x, bb.ball.vel.y, bb.ball.vel.z) * 3.6;
      bb.ball.speedKmh = sp;
      bb.onBallStrike(p, 'spike', sp, bb.ball.pos.y);
      return 'SUCCESS';
    }

    p.lastBehavior = 'Áp sát điểm đập';
    return 'RUNNING';
  }),
]);

// 5. RECEIVE (TOUCH 1 + SPIKE DEFLECTION) OR TOUCH 2 SET (DYNAMICALLY ADAPTS HEIGHT!)
const receiveOrSetSequence = new Sequence([
  new Condition((p, bb) => {
    if (bb.phase !== 'rally' || p.cooldownTimer > 0 || p.isExhausted) return false;
    if (!p.isGrounded && p.pose === 'block') return false;
    return isDesignatedChaser(p, bb);
  }),
  new Action((p, bb) => {
    const side = getSideSign(p.profile.team);
    const scale = p.profile.height / 1.85;
    const touches = getTeamTouches(p.profile.team, bb);
    // Use adaptive height: overhead set if high, forearm bump-set if ball drops below 1.48*scale!
    const useOverhead = !p.isDiving && bb.ball.pos.y >= 1.48 * scale;
    const targetContactY = p.isDiving ? 0.36 : useOverhead ? 1.74 * scale : 1.04 * scale;
    const pred = getPerceivedBallLanding(p, bb, targetContactY);

    if (!p.isDiving && p.isGrounded) {
      moveToward(p, pred.x, pred.z, bb, touches === 0 ? 1.28 : 1.18);
      // Face the incoming ball smoothly while positioning under it so arms always align forward!
      const toBallX = bb.ball.pos.x - p.pos.x;
      const toBallZ = bb.ball.pos.z - p.pos.z;
      if (Math.hypot(toBallX, toBallZ) > 0.14) {
        p.facingYaw = Math.atan2(toBallX, toBallZ);
      }
    }

    // Jump straight in place to catch/set high balls instead of letting them sail over!
    const horizDistToBall = Math.hypot(bb.ball.pos.x - p.pos.x, bb.ball.pos.z - p.pos.z);
    if (
      !p.isDiving &&
      p.isGrounded &&
      horizDistToBall < 0.92 &&
      bb.ball.pos.y > 2.32 &&
      bb.ball.pos.y < 3.6 &&
      bb.ball.vel.y < 0.8 &&
      pred.timeToHit < 0.34
    ) {
      triggerJump(p, bb.ball.pos.y > 2.9 ? 1.04 : 0.82, 'standing', bb);
      p.pose = 'set';
      p.poseTimer = 0.45;
      p.lastBehavior = 'Bật nhảy tại chỗ bắt bóng cao';
      return 'RUNNING';
    }

    // Compute adaptive 3D hand/forearm contact position matching actual ball height
    const mode: 'bump' | 'set' | 'dive' = p.isDiving
      ? 'dive'
      : bb.ball.pos.y < 1.48 * scale
        ? 'bump'
        : 'set';

    let reachCenterX: number;
    let reachCenterZ: number;
    let adaptiveHandY: number;
    let vertToHand: number;

    if (mode === 'dive') {
      const bx = bb.ball.pos.x - p.pos.x;
      const bz = bb.ball.pos.z - p.pos.z;
      const proj = Math.max(0.20, Math.min(1.15, bx * p.diveDirX + bz * p.diveDirZ));
      reachCenterX = p.pos.x + p.diveDirX * proj;
      reachCenterZ = p.pos.z + p.diveDirZ * proj;
      adaptiveHandY = Math.max(0.12, Math.min(0.95, bb.ball.pos.y));
      vertToHand = Math.abs(bb.ball.pos.y - 0.32);
    } else {
      const handPt = getContactPointWorld(p, mode);
      reachCenterX = handPt.x;
      reachCenterZ = handPt.z;
      adaptiveHandY = Math.max(p.pos.y + 0.72 * scale, Math.min(p.pos.y + 1.92 * scale, bb.ball.pos.y));
      vertToHand = Math.abs(bb.ball.pos.y - handPt.y);
    }

    const horizToHand = Math.hypot(bb.ball.pos.x - reachCenterX, bb.ball.pos.z - reachCenterZ);
    const distToAdaptiveReach = Math.hypot(
      bb.ball.pos.x - reachCenterX,
      bb.ball.pos.y - adaptiveHandY,
      bb.ball.pos.z - reachCenterZ
    );

    if (!p.isDiving && p.isGrounded && horizToHand < 1.15 && p.actionLockTimer <= 0) {
      p.pose = mode;
    }

    const hitRadius = p.isDiving ? 0.64 : 0.58;
    if (
      distToAdaptiveReach <= hitRadius &&
      (vertToHand <= 0.70 || Math.abs(bb.ball.pos.y - adaptiveHandY) <= 0.34) &&
      bb.ball.vel.y < 3.6
    ) {
      const teammate = getTeammate(p, bb);
      const acc = statNorm(p.profile.stats.defense);
      const jitter = (0.92 - acc * 0.65) * (1.2 - speedFactor(p) * 0.2);
      const isVeryCloseBall = !p.isDiving && horizDistToBall <= 1.05;
      let hardDeflect = false;

      if (touches === 0) {
        const incomingSpeed = bb.ball.speedKmh;
        const defenderControl = p.profile.stats.defense * speedFactor(p) * (isVeryCloseBall ? 1.10 : 1.0);
        const overwhelmRatio = bb.ball.lastStrikePowerStat / Math.max(42, defenderControl);
        const deflectChance = Math.min(
          0.46,
          Math.max(0, (incomingSpeed - 80) * 0.011 + Math.max(0, overwhelmRatio - 0.96) * 0.42)
        );
        if (
          bb.ball.isSpikeActive &&
          !isVeryCloseBall &&
          incomingSpeed >= 84 &&
          (overwhelmRatio > 1.02 || incomingSpeed >= 98) &&
          Math.random() < deflectChance
        ) {
          hardDeflect = true;
          const wildX = side * (3.2 + Math.random() * 4.5);
          const wildZ = (Math.random() * 2 - 1) * 4.2;
          bb.ball.vel = solveArcVelocity(bb.ball.pos, { x: wildX, y: 0.5, z: wildZ }, 1.25);
          bb.ball.spin = { x: (Math.random() - 0.5) * 12, y: 0, z: -side * 10 };
          p.lastBehavior = 'Bị tưng banh mạnh!';
        } else if (isVeryCloseBall) {
          // Touch 1 (close): soft low-arc transition pass so Touch 2 lifts high above the 2.43m net!
          const targetX = side * (2.55 + (Math.random() - 0.5) * 0.32 * jitter);
          const targetZ = Math.max(-1.6, Math.min(1.6, teammate.pos.z * 0.42));
          bb.ball.vel = solveArcVelocity(bb.ball.pos, { x: targetX, y: 1.56, z: targetZ }, 0.92, 0.18);
          bb.ball.spin = { x: 0, y: 0, z: -side * 2.0 };
          p.lastBehavior = 'Đỡ bước 1 thấp gọn';
        } else if (p.isDiving || p.energy < 38 || (bb.ball.isSpikeActive && overwhelmRatio > 1.05)) {
          // Diving / heavy spike defense: low wobbly save requiring Touch 2 sky-lift rescue!
          const targetX = side * (2.65 + (Math.random() - 0.5) * 0.55);
          const targetZ = Math.max(-1.75, Math.min(1.75, teammate.pos.z * 0.48));
          bb.ball.vel = solveArcVelocity(bb.ball.pos, { x: targetX, y: 1.48, z: targetZ }, 0.98, 0.16);
          bb.ball.spin = { x: 0, y: 0, z: -side * 2.5 };
          p.lastBehavior = p.isDiving ? 'Trượt cứu bóng thấp!' : 'Đỡ thủ bóng yếu bật lên!';
        } else {
          // Standard Touch 1 pass: realistic soft-low arc toward mid-court transition zone
          const targetX = side * (2.68 + (Math.random() - 0.5) * 0.38 * jitter);
          const targetZ = Math.max(-1.65, Math.min(1.65, teammate.pos.z * 0.45 + (Math.random() - 0.5) * 0.48 * jitter));
          bb.ball.vel = solveArcVelocity(bb.ball.pos, { x: targetX, y: 1.54, z: targetZ }, 0.94, 0.18);
          bb.ball.spin = { x: 0, y: 0, z: -side * 2.8 };
          p.lastBehavior = 'Đỡ bước 1 chuyền nhẹ';
        }
        bb.ball.isSpikeActive = false;
        bb.ball.lastActionType = 'bump';
        p.pose = p.isDiving ? 'dive' : mode;
      } else {
        if (touches >= 2 || teammate.isExhausted) {
          const oppSide = -side;
          bb.ball.vel = solveExactBallisticShot(
            bb.ball.pos,
            { x: oppSide * 5.2, y: BALL_RADIUS + 0.05, z: (Math.random() - 0.5) * 3.0 },
            1.28,
            0,
            0.85
          );
          p.lastBehavior = touches >= 2 ? 'Cứu bóng chạm 3 qua lưới!' : 'Chuyền cao qua sân bạn';
        } else {
          // Touch 2 HIGH SKY-LIFT SET ("hất banh cao"): arcs well above the 2.43m net (~3.8–4.4m peak)
          // so the spiker can sprint in, jump high, and smash down cleanly!
          const mateIsAttacker = teammate.profile.preferredRole === 'attacker';
          const setX = side * ((mateIsAttacker ? 1.32 : 2.38) + (Math.random() - 0.5) * 0.24 * jitter);
          let setZ = Math.max(-2.35, Math.min(2.35, mateIsAttacker ? teammate.pos.z * 0.65 + (side < 0 ? -0.55 : 0.55) : teammate.pos.z));
          if (Math.abs(setZ - p.pos.z) < 0.85) {
            const openShift = p.pos.z >= 0 ? -1.05 : 1.05;
            setZ = Math.max(-2.45, Math.min(2.45, p.pos.z + openShift));
          }
          const isLowRescueSet = bb.ball.pos.y < 1.25 || p.isDiving;
          const setFlight = isLowRescueSet ? 1.42 : 1.34;
          const setArriveY = isLowRescueSet ? 3.08 : 3.24;
          bb.ball.vel = solveArcVelocity(bb.ball.pos, { x: setX, y: setArriveY, z: setZ }, setFlight, 0.34);
          p.lastBehavior = isLowRescueSet || mode === 'bump' ? 'Hất banh cao cứu bóng cho chủ công!' : 'Hất banh cao cho chủ công đập!';
        }
        bb.ball.spin = { x: 0, y: 0, z: 0 };
        bb.ball.isSpikeActive = false;
        bb.ball.lastActionType = touches >= 2 ? 'bump' : 'set';
        p.pose = p.isDiving ? 'dive' : touches >= 2 ? 'bump' : mode;
      }

      p.poseTimer = 0.42;
      p.actionLockTimer = 0.34;
      p.cooldownTimer = 0.34;
      p.facingYaw = side < 0 ? Math.PI / 2 : -Math.PI / 2;

      bb.ball.lastTouchTeam = p.profile.team;
      bb.ball.lastTouchPlayerId = p.profile.id;
      bb.ball.hitCountThisRally++;
      bb.lastHitterId = p.profile.id;
      if (p.profile.team === 'A') {
        bb.touchesA++;
        bb.touchesB = 0;
      } else {
        bb.touchesB++;
        bb.touchesA = 0;
      }

      drainEnergy(p, touches === 0 ? (hardDeflect ? 3.8 : isVeryCloseBall ? 1.4 : 2.4) : 1.8);
      const sp = Math.hypot(bb.ball.vel.x, bb.ball.vel.y, bb.ball.vel.z) * 3.6;
      bb.ball.speedKmh = sp;
      bb.onBallStrike(p, bb.ball.lastActionType, sp, bb.ball.pos.y, hardDeflect);
      return 'SUCCESS';
    }

    p.lastBehavior = touches === 0 ? 'Bắt bước 1' : 'Di chuyển chuyền 2';
    return 'RUNNING';
  }),
]);

// 6. ROLE-BASED FORMATION & IMMEDIATE RETURN-TO-HOME SUPPORT (4 AI distinct roles!)
const tacticalPositionAction = new Action((p, bb) => {
  if (!p.isGrounded || p.isDiving || p.isExhausted) return 'RUNNING';
  const side = getSideSign(p.profile.team);

  if (bb.phase === 'point_end' || bb.phase === 'set_end' || bb.phase === 'match_end') {
    p.vel.x *= 0.85;
    p.vel.z *= 0.85;
    return 'SUCCESS';
  }

  const anchor = getRoleHomePosition(p);
  let homeX = anchor.x;
  let homeZ = anchor.z;
  let readyDigStance = false;

  if (bb.phase === 'rally') {
    const teammate = getTeammate(p, bb);
    const touches = getTeamTouches(p.profile.team, bb);
    const ballInOurCourt = side < 0 ? bb.ball.pos.x < 0.15 : bb.ball.pos.x > -0.15;
    const ballHeadingBackToUs = side < 0 ? bb.ball.vel.x <= 0.5 : bb.ball.vel.x >= -0.5;
    const ballOnOurSide =
      touches < MAX_TOUCHES_PER_SIDE &&
      (ballInOurCourt || (bb.ball.lastTouchTeam === p.profile.team && ballHeadingBackToUs));
    const isAttacker = p.profile.preferredRole === 'attacker';

    if (teammate.isExhausted) {
      homeX = side * 4.4;
      homeZ = 0;
      p.lastBehavior = 'Bọc lót sân một mình';
    } else if (ballOnOurSide && touches >= 2) {
      // Touch 2 set already up: Hậu vệ ALWAYS immediately returns to deep backcourt defense when Chủ công attacks;
      // if Hậu vệ is running up to spike a front set, Chủ công drops to backcourt cover!
      if (!isAttacker) {
        homeX = side * 5.05;
        homeZ = Math.max(-2.4, Math.min(2.4, teammate.pos.z > 0 ? -1.25 : 1.25));
        readyDigStance = true;
        p.lastBehavior = 'Hậu vệ lùi ngay về thủ sân dưới';
      } else {
        const setPred = predictBallTrajectory(bb.ball, 2.2);
        const setIsFront = Math.abs(setPred.x) < 3.35;
        homeX = setIsFront ? side * 4.85 : side * 2.05;
        homeZ = Math.max(-2.4, Math.min(2.4, teammate.pos.z > 0 ? -1.25 : 1.25));
        readyDigStance = setIsFront;
        p.lastBehavior = setIsFront ? 'Chủ công bọc lót sân dưới' : 'Chủ công giữ hàng trên';
      }
    } else if (ballOnOurSide && touches === 1) {
      // Touch 1 done: if Chủ công hit Touch 1, hold approach ready to smash Hậu vệ's Touch 2 high lift!
      // If Hậu vệ hit Touch 1, Hậu vệ recovers straight to deep backcourt while Chủ công lifts Touch 2.
      if (isAttacker) {
        homeX = side * 2.55;
        const mateZ = teammate.pos.z;
        const preferredLane = p.pos.z >= 0 ? 1.75 : -1.75;
        homeZ = Math.abs(preferredLane - mateZ) > 1.1 ? preferredLane : mateZ > 0 ? -1.75 : 1.75;
        p.lastBehavior = 'Chủ công sẵn sàng đợi hất banh!';
      } else {
        homeX = side * 5.05;
        homeZ = teammate.pos.z > 0 ? -1.45 : 1.45;
        readyDigStance = true;
        p.lastBehavior = 'Hậu vệ giữ phòng thủ sân dưới';
      }
    } else if (ballOnOurSide && touches === 0) {
      // Waiting while partner takes Touch 1: strictly maintain 1 Front + 1 Back court coverage!
      const ballPred = predictBallTrajectory(bb.ball, 1.0);
      if (isAttacker) {
        homeX = side * 2.05;
        homeZ = ballPred.z > 0 ? -1.45 : 1.45;
        p.lastBehavior = 'Chủ công giữ hàng trên';
      } else {
        homeX = side * 5.05;
        homeZ = ballPred.z > 0 ? -1.55 : 1.55;
        readyDigStance = true;
        p.lastBehavior = 'Hậu vệ giữ sân dưới';
      }
    } else {
      // Ball on opponent's side OR after our 3rd touch: STRICT 1 Front + 1 Back Defense!
      // NEVER leave either the net front or deep backcourt open for opponents to exploit!
      const oppTeam: TeamId = p.profile.team === 'A' ? 'B' : 'A';
      const oppTouches = getTeamTouches(oppTeam, bb);
      if (isAttacker) {
        homeX = side * (oppTouches >= 1 ? 1.05 : 2.05);
        homeZ = Math.max(-2.45, Math.min(2.45, bb.ball.pos.z * 0.72));
        p.lastBehavior = oppTouches >= 1 ? 'Chủ công thủ trên chắn lưới' : 'Chủ công giữ vị trí trên';
      } else {
        const defNorm = statNorm(p.profile.stats.defense);
        const opps = getOpponents(p, bb);
        const oppAirborne = opps.some((o) => !o.isGrounded);
        const blockerAnchorZ = Math.abs(teammate.pos.x) < 2.4 ? teammate.pos.z : bb.ball.pos.z;
        const oppHighHit = bb.ball.pos.y > 2.5 || oppAirborne;
        homeX = side * (oppHighHit ? 5.35 + (1 - defNorm) * 0.40 : 5.05);
        homeZ = -Math.sign(blockerAnchorZ || 1) * (1.45 + defNorm * 0.35);
        readyDigStance = oppAirborne;
        p.lastBehavior = oppAirborne ? 'Hậu vệ thủ sâu chờ đập!' : 'Hậu vệ giữ phòng thủ dưới';
      }
    }

    // Anti-stacking separation: never overlap directly on top of teammate
    const sepX = homeX - teammate.pos.x;
    const sepZ = homeZ - teammate.pos.z;
    if (Math.hypot(sepX, sepZ) < 1.15 && !teammate.isExhausted) {
      homeZ = Math.max(-3.1, Math.min(3.1, homeZ + (homeZ >= teammate.pos.z ? 1.15 : -1.15)));
    }
  } else {
    homeX = anchor.x;
    homeZ = anchor.z;
    p.lastBehavior = p.profile.preferredRole === 'attacker' ? 'Chủ công về vị trí' : 'Hậu vệ về vị trí';
  }

  const returnSprint = Math.abs(p.pos.x) > 6.5 ? 1.26 : 1.14;
  moveToward(p, homeX, homeZ, bb, returnSprint);
  if (Math.hypot(p.vel.x, p.vel.z) < 1.2 && p.actionLockTimer <= 0) {
    p.pose = readyDigStance ? 'bump' : 'idle';
  }
  return 'SUCCESS';
});

const rootBehaviorTree = new Selector([
  exhaustionRecoveryNode,
  serveSequence,
  emergencyDiveSequence,
  blockSequence,
  spikeAttackSequence,
  receiveOrSetSequence,
  tacticalPositionAction,
]);

export function tickPlayerAI(player: PlayerRuntime, bb: MatchBlackboard): void {
  if (player.cooldownTimer > 0) player.cooldownTimer -= bb.dt;
  if (player.actionLockTimer > 0) player.actionLockTimer -= bb.dt;
  if (player.readTimer > 0) player.readTimer = Math.max(0, player.readTimer - bb.dt);
  if (player.landingTimer > 0) player.landingTimer = Math.max(0, player.landingTimer - bb.dt);
  if (player.poseTimer > 0) {
    player.poseTimer -= bb.dt;
    if (player.poseTimer <= 0 && player.isGrounded && !player.isDiving && !player.isExhausted) {
      player.pose = 'idle';
    }
  }

  // Continuous time-based stamina recovery during the match
  if (player.isGrounded && !player.isDiving && !player.isExhausted) {
    const speedMag = Math.hypot(player.vel.x, player.vel.z);
    const stamNorm = statNorm(player.profile.stats.stamina);
    let regenRate = 0;
    if (bb.phase !== 'rally') {
      regenRate = 9.5 + stamNorm * 4.0;
    } else if (speedMag < 1.1) {
      regenRate = 7.5 + stamNorm * 4.5;
    } else if (speedMag < 3.8) {
      regenRate = 2.6 + stamNorm * 1.8;
    }
    if (regenRate > 0) {
      player.energy = Math.min(100, player.energy + regenRate * bb.dt);
    }
  }

  rootBehaviorTree.tick(player, bb);

  if (!player.isGrounded) {
    const weight = getBodyWeightFactor(player);
    player.vel.y += GRAVITY * weight * bb.dt;
    // Aerodynamic inertia keeps jump arcs grounded inside court rather than gliding endlessly
    player.vel.x *= Math.exp(-1.65 * bb.dt);
    player.vel.z *= Math.exp(-1.65 * bb.dt);
  }

  player.pos.x += player.vel.x * bb.dt;
  player.pos.y += player.vel.y * bb.dt;
  player.pos.z += player.vel.z * bb.dt;

  if (player.isDiving) {
    player.vel.x *= Math.exp(-2.15 * bb.dt);
    player.vel.z *= Math.exp(-2.15 * bb.dt);
    if (player.actionLockTimer <= 0) {
      player.isDiving = false;
      player.pose = 'idle';
    }
  }

  const wasGrounded = player.isGrounded;
  if (player.pos.y <= 0) {
    player.pos.y = 0;
    player.vel.y = 0;
    player.isGrounded = true;
    if (!wasGrounded) {
      player.landingTimer = 0.22;
    }
  }

  // Hard court + arena perimeter bounds so jumping/diving NEVER flies out of the arena!
  const side = getSideSign(player.profile.team);
  const maxOuterX = COURT_HALF_LENGTH + 1.35;
  const maxOuterZ = COURT_HALF_WIDTH + 1.15;
  if (side < 0) {
    if (player.pos.x > -0.38) {
      player.pos.x = -0.38;
      player.vel.x = Math.min(0, player.vel.x);
    } else if (player.pos.x < -maxOuterX) {
      player.pos.x = -maxOuterX;
      player.vel.x = Math.max(0, player.vel.x);
    }
  } else {
    if (player.pos.x < 0.38) {
      player.pos.x = 0.38;
      player.vel.x = Math.max(0, player.vel.x);
    } else if (player.pos.x > maxOuterX) {
      player.pos.x = maxOuterX;
      player.vel.x = Math.min(0, player.vel.x);
    }
  }
  if (player.pos.z > maxOuterZ) {
    player.pos.z = maxOuterZ;
    player.vel.z = Math.min(0, player.vel.z);
  } else if (player.pos.z < -maxOuterZ) {
    player.pos.z = -maxOuterZ;
    player.vel.z = Math.max(0, player.vel.z);
  }

  // Physical Aerial Block Contact (true 3D hand reach check)
  if (
    bb.phase === 'rally' &&
    !player.isGrounded &&
    !player.isExhausted &&
    player.pose === 'block' &&
    bb.ball.lastTouchTeam !== player.profile.team &&
    player.cooldownTimer <= 0
  ) {
    const blockHand = getContactPointWorld(player, 'block');
    const dist = Math.hypot(
      bb.ball.pos.x - blockHand.x,
      bb.ball.pos.y - blockHand.y,
      bb.ball.pos.z - blockHand.z
    );
    if (dist < 0.68) {
      const oppSide = -side;
      const stuffPower = (statNorm(player.profile.stats.jump) + statNorm(player.profile.stats.power)) * 0.5;
      const isStuffBlock = Math.random() < 0.18 + 0.30 * stuffPower;

      if (isStuffBlock) {
        bb.ball.vel.x = oppSide * (7.2 + Math.random() * 3.8);
        bb.ball.vel.y = -4.5 - Math.random() * 2.5;
        bb.ball.vel.z += (Math.random() - 0.5) * 3.0;
        bb.ball.isSpikeActive = true;
        pLastActionBlock(player, bb, 'Chắn bóng ghi điểm!');
      } else {
        bb.ball.vel.x = side * (2.15 + Math.random() * 1.2);
        bb.ball.vel.y = 5.65;
        bb.ball.vel.z *= 0.45;
        bb.ball.isSpikeActive = false;
        pLastActionBlock(player, bb, 'Chắn chạm hãm lực!');
      }
      drainEnergy(player, 2.2);
    }
  }
}

function pLastActionBlock(
  player: PlayerRuntime,
  bb: MatchBlackboard,
  label: string
): void {
  player.cooldownTimer = 0.45;
  player.lastBehavior = label;
  bb.ball.lastTouchTeam = player.profile.team;
  bb.ball.lastTouchPlayerId = player.profile.id;
  bb.ball.lastActionType = 'block';
  bb.ball.lastStrikePowerStat = player.profile.stats.power * powerFactor(player);
  bb.ball.hitCountThisRally++;
  bb.lastHitterId = player.profile.id;
  if (player.profile.team === 'A') {
    bb.touchesA = 1;
    bb.touchesB = 0;
  } else {
    bb.touchesB = 1;
    bb.touchesA = 0;
  }

  const sp = Math.hypot(bb.ball.vel.x, bb.ball.vel.y, bb.ball.vel.z) * 3.6;
  bb.ball.speedKmh = sp;
  bb.onBallStrike(player, 'block', sp, bb.ball.pos.y);
}
