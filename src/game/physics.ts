import {
  AIR_DRAG,
  ANTENNA_TOP,
  BALL_RADIUS,
  COURT_HALF_LENGTH,
  COURT_HALF_WIDTH,
  GRAVITY,
  MAGNUS_COEFF,
  NET_BOTTOM,
  NET_HEIGHT,
  POST_Z,
} from './constants';
import { BallState, Vec3 } from '../types/game';

export type PhysicsEventType =
  | 'floor_hit'
  | 'net_tape_cross'
  | 'net_tape_rebound'
  | 'net_mesh'
  | 'antenna_fault'
  | 'post_fault'
  | 'under_net';

export interface PhysicsEvent {
  type: PhysicsEventType;
  pos: Vec3;
  impactSpeed: number;
}

export function stepBallPhysics(
  ball: BallState,
  dt: number,
  tElapsed: number,
  onEvent: (evt: PhysicsEvent) => void
): void {
  if (!ball.inPlay) return;

  const subSteps = 4;
  const subDt = dt / subSteps;

  for (let s = 0; s < subSteps; s++) {
    const prevX = ball.pos.x;
    const prevY = ball.pos.y;
    const prevZ = ball.pos.z;

    const vx = ball.vel.x;
    const vy = ball.vel.y;
    const vz = ball.vel.z;
    const speed = Math.sqrt(vx * vx + vy * vy + vz * vz);

    // Quadratic air drag: a_drag = -k * |v| * v
    const dragFactor = AIR_DRAG * speed;
    let ax = -dragFactor * vx;
    let ay = GRAVITY - dragFactor * vy;
    let az = -dragFactor * vz;

    // Corrected Magnus effect: omega.z must be opposite sign of v.x so cross product y component is always negative (topspin pushes down for both teams)
    // a_magnus = k_m * (omega x v) -> y component: (omega.z * v.x - omega.x * v.z) * MAGNUS_COEFF
    // With omega.x = 0, omega.y = 0, a_magnus.y = omega.z * vx * MAGNUS_COEFF.
    // To ensure a_magnus.y < 0 when vx > 0 (Team B) and when vx < 0 (Team A), omega.z must be opposite sign of vx.
    const mx = (ball.spin.y * vz - ball.spin.z * vy) * MAGNUS_COEFF;
    const my = (ball.spin.z * vx - ball.spin.x * vz) * MAGNUS_COEFF;
    const mz = (ball.spin.x * vy - ball.spin.y * vx) * MAGNUS_COEFF;
    ax += mx;
    ay += my;
    az += mz;

    // Float-serve aerodynamic flutter
    const spinMag = Math.sqrt(
      ball.spin.x * ball.spin.x + ball.spin.y * ball.spin.y + ball.spin.z * ball.spin.z
    );
    if (spinMag < 2.0 && speed > 11.5 && ball.lastActionType === 'serve' && !ball.hasBounced) {
      az += Math.sin(tElapsed * 14.0) * 1.55;
      ay += Math.cos(tElapsed * 11.0) * 0.8;
    }

    ball.vel.x += ax * subDt;
    ball.vel.y += ay * subDt;
    ball.vel.z += az * subDt;

    ball.pos.x += ball.vel.x * subDt;
    ball.pos.y += ball.vel.y * subDt;
    ball.pos.z += ball.vel.z * subDt;

    const spinDecay = Math.exp(-0.55 * subDt);
    ball.spin.x *= spinDecay;
    ball.spin.y *= spinDecay;
    ball.spin.z *= spinDecay;

    // 1. Swept Check at Net Plane X = 0
    const crossesNet =
      (prevX < 0 && ball.pos.x >= 0) ||
      (prevX > 0 && ball.pos.x <= 0) ||
      (prevX !== ball.pos.x && prevX * ball.pos.x <= 0);

    if (crossesNet && prevX !== ball.pos.x) {
      const t = -prevX / (ball.pos.x - prevX);
      const yCross = prevY + (ball.pos.y - prevY) * t;
      const zCross = prevZ + (ball.pos.z - prevZ) * t;
      const absZ = Math.abs(zCross);

      // Post collision
      if (Math.abs(absZ - POST_Z) < BALL_RADIUS + 0.06 && yCross <= NET_HEIGHT + 0.12) {
        ball.vel.x *= -0.65;
        ball.vel.z += (zCross > 0 ? 1 : -1) * 2.0;
        ball.pos.x = prevX < 0 ? -BALL_RADIUS - 0.03 : BALL_RADIUS + 0.03;
        onEvent({ type: 'post_fault', pos: { ...ball.pos }, impactSpeed: speed });
        break;
      }

      // Antenna collision & out-of-antenna crossing at any height (absZ >= 4.0 - R)
      if (absZ >= COURT_HALF_WIDTH - BALL_RADIUS) {
        if (
          absZ <= COURT_HALF_WIDTH + BALL_RADIUS + 0.04 &&
          yCross <= ANTENNA_TOP + BALL_RADIUS
        ) {
          ball.vel.x *= -0.45;
          ball.vel.z *= -0.35;
          ball.pos.x = prevX < 0 ? -BALL_RADIUS - 0.02 : BALL_RADIUS + 0.02;
          onEvent({ type: 'antenna_fault', pos: { ...ball.pos }, impactSpeed: speed });
          break;
        }
        onEvent({
          type: 'antenna_fault',
          pos: { x: 0, y: yCross, z: zCross },
          impactSpeed: speed,
        });
        break;
      }

      // Chui dưới lưới: yCross + R < 1.43
      if (yCross + BALL_RADIUS < NET_BOTTOM && absZ <= COURT_HALF_WIDTH) {
        onEvent({ type: 'under_net', pos: { ...ball.pos }, impactSpeed: speed });
        break;
      }

      // Net contact by radius R at X = 0
      if (absZ <= COURT_HALF_WIDTH + BALL_RADIUS) {
        const intoNet = prevX < 0 ? ball.vel.x > 0 : ball.vel.x < 0;
        if (intoNet) {
          // Top tape: [2.37, 2.43]
          if (yCross >= NET_HEIGHT - 0.06 && yCross <= NET_HEIGHT + BALL_RADIUS) {
            if (yCross >= NET_HEIGHT - 0.01 && Math.abs(ball.vel.x) > 7.5) {
              ball.vel.x *= 0.45;
              ball.vel.y = Math.max(ball.vel.y * 0.32, 1.55);
              ball.pos.x = prevX < 0 ? BALL_RADIUS + 0.025 : -BALL_RADIUS - 0.025;
              ball.isSpikeActive = false;
              onEvent({ type: 'net_tape_cross', pos: { ...ball.pos }, impactSpeed: speed });
            } else {
              ball.vel.x *= -0.36;
              ball.vel.y = Math.max(1.2, Math.abs(ball.vel.y) * 0.42);
              ball.pos.x = prevX < 0 ? -BALL_RADIUS - 0.025 : BALL_RADIUS + 0.025;
              ball.isSpikeActive = false;
              onEvent({ type: 'net_tape_rebound', pos: { ...ball.pos }, impactSpeed: speed });
            }
          } else if (yCross >= NET_BOTTOM - BALL_RADIUS && yCross < NET_HEIGHT - 0.06) {
            // Net mesh: [1.43 - R, 2.37)
            ball.vel.x *= -0.24;
            ball.vel.y *= 0.48;
            ball.vel.z *= 0.65;
            ball.pos.x = prevX < 0 ? -BALL_RADIUS - 0.03 : BALL_RADIUS + 0.03;
            ball.isSpikeActive = false;
            onEvent({ type: 'net_mesh', pos: { ...ball.pos }, impactSpeed: speed });
          }
        }
      }
    }

    // 2. Swept Check at Floor Y = BALL_RADIUS
    const crossesFloor = prevY > BALL_RADIUS && ball.pos.y <= BALL_RADIUS && ball.vel.y < 0;
    if (crossesFloor && prevY !== ball.pos.y) {
      const t = (BALL_RADIUS - prevY) / (ball.pos.y - prevY);
      const xHit = prevX + (ball.pos.x - prevX) * t;
      const zHit = prevZ + (ball.pos.z - prevZ) * t;
      ball.pos.x = xHit;
      ball.pos.y = BALL_RADIUS;
      ball.pos.z = zHit;

      const impactVy = Math.abs(ball.vel.y);
      const totalSpeed = Math.sqrt(vx * vx + impactVy * impactVy + vz * vz);

      // Smooth resting threshold for point_end rolling/stopping
      if (impactVy < 0.35) {
        onEvent({ type: 'floor_hit', pos: { ...ball.pos }, impactSpeed: speed });
        ball.vel.y = 0;
        ball.pos.y = BALL_RADIUS;
        ball.vel.x *= 0.5;
        ball.vel.z *= 0.5;
        ball.spin.x = 0;
        ball.spin.z = 0;
        ball.isSpikeActive = false;
        break;
      } else {
        // Continuous smooth interpolation for restitution based on impactVy
        // Ranges from 0.52 (soft) to 0.78 (heavy slam)
        const restitution = Math.min(0.78, Math.max(0.52, 0.52 + (impactVy / 15.0) * 0.26));

        ball.vel.y = impactVy * restitution;
        // Corrected spin.z tangential influence (-omega.z * scale)
        ball.vel.x = ball.vel.x * 0.8 - ball.spin.z * 0.032;
        ball.vel.z *= 0.82;
        ball.spin.z *= 0.48;
        ball.isSpikeActive = false;

        onEvent({ type: 'floor_hit', pos: { ...ball.pos }, impactSpeed: totalSpeed });
        break;
      }
    } else if (ball.pos.y <= BALL_RADIUS) {
      ball.pos.y = BALL_RADIUS;
      const impactVy = Math.abs(ball.vel.y);
      const totalSpeed = Math.sqrt(vx * vx + impactVy * impactVy + vz * vz);

      if (impactVy < 0.35) {
        ball.vel.y = 0;
        const rollDecay = Math.exp(-3.2 * subDt);
        ball.vel.x *= rollDecay;
        ball.vel.z *= rollDecay;
      } else {
        const restitution = Math.min(0.78, Math.max(0.52, 0.52 + (impactVy / 15.0) * 0.26));
        ball.vel.y = impactVy * restitution;
        ball.vel.x = ball.vel.x * 0.8 - ball.spin.z * 0.032;
        ball.vel.z *= 0.82;
        ball.spin.z *= 0.48;
        ball.isSpikeActive = false;
        onEvent({ type: 'floor_hit', pos: { ...ball.pos }, impactSpeed: totalSpeed });
        break;
      }
    }
  }

  const sp = Math.sqrt(
    ball.vel.x * ball.vel.x + ball.vel.y * ball.vel.y + ball.vel.z * ball.vel.z
  );
  ball.speedKmh = sp * 3.6;
}

export interface LandingPrediction {
  x: number;
  z: number;
  timeToHit: number;
  peakY: number;
}

/**
 * Predicts where the ball will cross `targetY` using ballistic + Magnus integration.
 */
export function predictBallTrajectory(
  ball: BallState,
  targetY: number = 0.95,
  maxLookahead: number = 2.6
): LandingPrediction {
  let px = ball.pos.x;
  let py = ball.pos.y;
  let pz = ball.pos.z;
  let vx = ball.vel.x;
  let vy = ball.vel.y;
  let vz = ball.vel.z;
  const sx = ball.spin.x;
  const sy = ball.spin.y;
  const sz = ball.spin.z;
  let peakY = py;

  const dt = 0.03;
  let t = 0;

  while (t < maxLookahead) {
    const sp = Math.sqrt(vx * vx + vy * vy + vz * vz);
    const drag = AIR_DRAG * sp;
    const ax = -drag * vx + (sy * vz - sz * vy) * MAGNUS_COEFF;
    const ay = GRAVITY - drag * vy + (sz * vx - sx * vz) * MAGNUS_COEFF;
    const az = -drag * vz + (sx * vy - sy * vx) * MAGNUS_COEFF;

    vx += ax * dt;
    vy += ay * dt;
    vz += az * dt;

    px += vx * dt;
    py += vy * dt;
    pz += vz * dt;

    if (py > peakY) peakY = py;
    t += dt;

    if (Math.abs(px) < 0.12 && py < NET_HEIGHT - 0.05 && py > NET_BOTTOM && Math.abs(pz) < COURT_HALF_WIDTH) {
      vx *= -0.24;
      vy *= 0.48;
    }

    if (py <= targetY && vy <= 0) {
      return { x: px, z: pz, timeToHit: t, peakY };
    }
    if (py <= BALL_RADIUS) {
      return { x: px, z: pz, timeToHit: t, peakY };
    }
  }

  return { x: px, z: pz, timeToHit: maxLookahead, peakY };
}

export function isPointInCourt(x: number, z: number): boolean {
  // FIVB rule: ball is IN if the distance from (x, z) to the rectangular court [-8, 8] x [-4, 4] is <= R
  const dx = Math.max(0, Math.abs(x) - COURT_HALF_LENGTH);
  const dz = Math.max(0, Math.abs(z) - COURT_HALF_WIDTH);
  return (dx * dx + dz * dz) <= (BALL_RADIUS * BALL_RADIUS);
}
