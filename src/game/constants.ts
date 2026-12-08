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

// Authentic match-day form variance with rarity scaling:
// - Normal baseline sits in balanced range (accuracy averages <= 80 across all 4 AIs).
// - Higher rolls above normal cap toward 95 become progressively rarer across all stats.
function rollStatWithRarity(base: number, normalCap: number): number {
  const triangularJitter = Math.round((Math.random() + Math.random() - 1) * 6); // -6 to +6
  const normalVal = Math.max(60, Math.min(normalCap, base + triangularJitter));
  // Rare peak form surge (only ~11% chance, steeper curve as it climbs toward 95)
  if (Math.random() < 0.11 && normalVal >= normalCap - 5) {
    const surge = Math.round(Math.pow(Math.random(), 2.6) * (95 - normalCap));
    return Math.min(95, normalCap + Math.max(1, surge));
  }
  return normalVal;
}

export function randomizeMatchStats(base: PlayerStats): PlayerStats {
  return {
    power: rollStatWithRarity(base.power, 88),
    jump: rollStatWithRarity(base.jump, 85),
    speed: rollStatWithRarity(base.speed, 84),
    stamina: rollStatWithRarity(base.stamina, 84),
    defense: rollStatWithRarity(base.defense, 87),
    accuracy: rollStatWithRarity(base.accuracy, 80),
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
