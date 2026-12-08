import { PlayerProfile, PlayerStats } from '../types/game';

// International 2v2 Volleyball Court Dimensions (meters)
export const COURT_HALF_LENGTH = 8.0; // Total 16.0m (-8 to +8 on X)
export const COURT_HALF_WIDTH = 4.0;  // Total 8.0m (-4 to +4 on Z)
export const LINE_WIDTH = 0.05;

export const NET_HEIGHT = 2.43;       // FIVB Men's / 2v2 standard top tape
export const NET_BAND_HEIGHT = 0.07;  // Top white canvas tape
export const NET_BOTTOM = 1.43;       // Bottom tape height (1.0m net depth)
export const ANTENNA_TOP = 3.23;      // Extends 0.80m above net
export const POST_Z = 4.55;           // Support posts outside sidelines

export const BALL_RADIUS = 0.105;     // ~66cm circumference FIVB ball
export const GRAVITY = -9.81;         // m/s^2
export const AIR_DRAG = 0.017;        // Quadratic air resistance
export const MAGNUS_COEFF = 0.0042;   // Topspin dip / backspin lift
export const FLOOR_RESTITUTION = 0.68;

// Match Rules: 2 main sets, 8 points to win a set (win by 2, cap at 12) + Set 3 Tie-break if 1-1
export const POINTS_TO_WIN_SET = 8;
export const MAX_SET_CAP = 12;
export const MAX_TOUCHES_PER_SIDE = 3;

export type AiTier = 'Tân binh' | 'Có kinh nghiệm' | 'Chuyên nghiệp' | 'Thiên tài';

export interface AiArchetype {
  name: AiTier;
  minVal: number;
  maxVal: number;
  weight: number;
}

export const AI_TIERS: AiArchetype[] = [
  { name: 'Tân binh', minVal: 1, maxVal: 30, weight: 0.25 },
  { name: 'Có kinh nghiệm', minVal: 31, maxVal: 50, weight: 0.40 },
  { name: 'Chuyên nghiệp', minVal: 51, maxVal: 70, weight: 0.25 },
  { name: 'Thiên tài', minVal: 71, maxVal: 90, weight: 0.10 },
];

export function rollAiArchetype(): AiArchetype {
  const r = Math.random();
  let cumulative = 0;
  for (const tier of AI_TIERS) {
    cumulative += tier.weight;
    if (r <= cumulative) return tier;
  }
  return AI_TIERS[1]; // default Có kinh nghiệm
}

export function rollTieredStat(tier: AiArchetype, isAttacker: boolean, statType: keyof PlayerStats): number {
  let val = Math.floor(Math.random() * (tier.maxVal - tier.minVal + 1)) + tier.minVal;

  // Role bias: Chủ công tối ưu lực tay & nhảy; Hậu vệ tối ưu thủ, sức bền & tốc độ
  if (isAttacker) {
    if (statType === 'power' || statType === 'jump') {
      val = Math.min(90, val + Math.floor(Math.random() * 5) + 2);
    } else if (statType === 'defense') {
      val = Math.max(1, val - 3);
    }
  } else {
    // Defender / Chuyền 2
    if (statType === 'defense' || statType === 'stamina' || statType === 'speed' || statType === 'accuracy') {
      val = Math.min(90, val + Math.floor(Math.random() * 5) + 2);
    } else if (statType === 'power') {
      val = Math.max(1, val - 4);
    }
  }

  return Math.max(1, Math.min(90, val));
}

export function randomizeMatchStats(preferredRole: 'attacker' | 'defender'): { stats: PlayerStats; tierName: AiTier } {
  const tier = rollAiArchetype();
  const isAttacker = preferredRole === 'attacker';
  return {
    tierName: tier.name,
    stats: {
      power: rollTieredStat(tier, isAttacker, 'power'),
      jump: rollTieredStat(tier, isAttacker, 'jump'),
      speed: rollTieredStat(tier, isAttacker, 'speed'),
      stamina: rollTieredStat(tier, isAttacker, 'stamina'),
      defense: rollTieredStat(tier, isAttacker, 'defense'),
      accuracy: rollTieredStat(tier, isAttacker, 'accuracy'),
    },
  };
}

export const INITIAL_PLAYER_PROFILES: PlayerProfile[] = [
  {
    id: 'A1',
    name: 'Minh Khôi',
    shortName: 'M. Khôi',
    team: 'A',
    number: 7,
    preferredRole: 'attacker',
    height: 1.91,
    skinColor: '#e2aa82',
    hairColor: '#1b1d24',
    hairStyle: 'spiky',
    hasSunglasses: false,
    jerseyPrimary: '#0284c7',
    jerseyAccent: '#38bdf8',
    baseStats: { power: 86, jump: 84, speed: 76, stamina: 76, defense: 69, accuracy: 76 },
    stats: { power: 86, jump: 84, speed: 76, stamina: 76, defense: 69, accuracy: 76 },
  },
  {
    id: 'A2',
    name: 'Hải Đăng',
    shortName: 'H. Đăng',
    team: 'A',
    number: 12,
    preferredRole: 'defender',
    height: 1.82,
    skinColor: '#d4956a',
    hairColor: '#14151a',
    hairStyle: 'headband',
    hasSunglasses: true,
    jerseyPrimary: '#0284c7',
    jerseyAccent: '#e0f2fe',
    baseStats: { power: 70, jump: 74, speed: 82, stamina: 82, defense: 86, accuracy: 78 },
    stats: { power: 70, jump: 74, speed: 82, stamina: 82, defense: 86, accuracy: 78 },
  },
  {
    id: 'B1',
    name: 'Tuấn Kiệt',
    shortName: 'T. Kiệt',
    team: 'B',
    number: 9,
    preferredRole: 'attacker',
    height: 1.93,
    skinColor: '#c6865c',
    hairColor: '#251c18',
    hairStyle: 'fade',
    hasSunglasses: true,
    jerseyPrimary: '#dc2626',
    jerseyAccent: '#fbbf24',
    baseStats: { power: 86, jump: 84, speed: 76, stamina: 76, defense: 69, accuracy: 76 },
    stats: { power: 86, jump: 84, speed: 76, stamina: 76, defense: 69, accuracy: 76 },
  },
  {
    id: 'B2',
    name: 'Gia Bảo',
    shortName: 'G. Bảo',
    team: 'B',
    number: 3,
    preferredRole: 'defender',
    height: 1.80,
    skinColor: '#eab892',
    hairColor: '#2e221b',
    hairStyle: 'ponytail',
    hasSunglasses: false,
    jerseyPrimary: '#dc2626',
    jerseyAccent: '#fef3c7',
    baseStats: { power: 70, jump: 74, speed: 82, stamina: 82, defense: 86, accuracy: 78 },
    stats: { power: 70, jump: 74, speed: 82, stamina: 82, defense: 86, accuracy: 78 },
  },
];
