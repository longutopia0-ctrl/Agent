import {
  PlayerProfile,
  SetResult,
  TeamId,
  TeamMeta,
  TournamentMatch,
  TournamentState,
  TournamentTeam,
} from '../types/game';
import { AiTier, getTierByName, randomizeMatchStats } from './constants';

interface TeamTemplate {
  id: string;
  name: string;
  shortName: string;
  primaryColor: string;
  accentColor: string;
  attacker: {
    name: string;
    shortName: string;
    number: number;
    height: number;
    skinColor: string;
    hairColor: string;
    hairStyle: PlayerProfile['hairStyle'];
    hasSunglasses: boolean;
  };
  defender: {
    name: string;
    shortName: string;
    number: number;
    height: number;
    skinColor: string;
    hairColor: string;
    hairStyle: PlayerProfile['hairStyle'];
    hasSunglasses: boolean;
  };
}

const TEAM_TEMPLATES: TeamTemplate[] = [
  {
    id: 'lam_hai',
    name: 'Lam Hải',
    shortName: 'LAM',
    primaryColor: '#0284c7',
    accentColor: '#38bdf8',
    attacker: {
      name: 'Minh Khôi',
      shortName: 'M. Khôi',
      number: 7,
      height: 1.91,
      skinColor: '#e2aa82',
      hairColor: '#1b1d24',
      hairStyle: 'spiky',
      hasSunglasses: false,
    },
    defender: {
      name: 'Hải Đăng',
      shortName: 'H. Đăng',
      number: 12,
      height: 1.82,
      skinColor: '#d4956a',
      hairColor: '#14151a',
      hairStyle: 'headband',
      hasSunglasses: true,
    },
  },
  {
    id: 'hoang_hon',
    name: 'Hoàng Hôn',
    shortName: 'HHO',
    primaryColor: '#dc2626',
    accentColor: '#fbbf24',
    attacker: {
      name: 'Tuấn Kiệt',
      shortName: 'T. Kiệt',
      number: 9,
      height: 1.93,
      skinColor: '#c6865c',
      hairColor: '#251c18',
      hairStyle: 'fade',
      hasSunglasses: true,
    },
    defender: {
      name: 'Gia Bảo',
      shortName: 'G. Bảo',
      number: 3,
      height: 1.80,
      skinColor: '#eab892',
      hairColor: '#2e221b',
      hairStyle: 'ponytail',
      hasSunglasses: false,
    },
  },
  {
    id: 'bao_to',
    name: 'Bão Tố',
    shortName: 'BÃO',
    primaryColor: '#059669',
    accentColor: '#6ee7b7',
    attacker: {
      name: 'Quốc Anh',
      shortName: 'Q. Anh',
      number: 11,
      height: 1.92,
      skinColor: '#d89b72',
      hairColor: '#171717',
      hairStyle: 'spiky',
      hasSunglasses: true,
    },
    defender: {
      name: 'Đức Thịnh',
      shortName: 'Đ. Thịnh',
      number: 4,
      height: 1.81,
      skinColor: '#e5b38c',
      hairColor: '#26201c',
      hairStyle: 'fade',
      hasSunglasses: false,
    },
  },
  {
    id: 'hoa_long',
    name: 'Hỏa Long',
    shortName: 'HLO',
    primaryColor: '#ea580c',
    accentColor: '#fde047',
    attacker: {
      name: 'Hoàng Nam',
      shortName: 'H. Nam',
      number: 10,
      height: 1.90,
      skinColor: '#c98a62',
      hairColor: '#1f1612',
      hairStyle: 'headband',
      hasSunglasses: false,
    },
    defender: {
      name: 'Nhật Minh',
      shortName: 'N. Minh',
      number: 5,
      height: 1.79,
      skinColor: '#dfa780',
      hairColor: '#191a20',
      hairStyle: 'spiky',
      hasSunglasses: true,
    },
  },
  {
    id: 'tia_chop',
    name: 'Tia Chớp',
    shortName: 'TCH',
    primaryColor: '#7c3aed',
    accentColor: '#c4b5fd',
    attacker: {
      name: 'Bảo Long',
      shortName: 'B. Long',
      number: 8,
      height: 1.94,
      skinColor: '#e4ae86',
      hairColor: '#221c26',
      hairStyle: 'ponytail',
      hasSunglasses: true,
    },
    defender: {
      name: 'Thành Đạt',
      shortName: 'T. Đạt',
      number: 2,
      height: 1.80,
      skinColor: '#cf9068',
      hairColor: '#18181b',
      hairStyle: 'headband',
      hasSunglasses: false,
    },
  },
  {
    id: 'bang_gia',
    name: 'Băng Giá',
    shortName: 'BGI',
    primaryColor: '#0891b2',
    accentColor: '#a5f3fc',
    attacker: {
      name: 'Khánh Duy',
      shortName: 'K. Duy',
      number: 14,
      height: 1.89,
      skinColor: '#edd0b4',
      hairColor: '#2c303a',
      hairStyle: 'fade',
      hasSunglasses: false,
    },
    defender: {
      name: 'Trung Kiên',
      shortName: 'T. Kiên',
      number: 6,
      height: 1.82,
      skinColor: '#dcb08b',
      hairColor: '#1c1d22',
      hairStyle: 'spiky',
      hasSunglasses: false,
    },
  },
  {
    id: 'thep_xanh',
    name: 'Thép Xanh',
    shortName: 'THÉ',
    primaryColor: '#334155',
    accentColor: '#94a3b8',
    attacker: {
      name: 'Việt Hoàng',
      shortName: 'V. Hoàng',
      number: 18,
      height: 1.93,
      skinColor: '#c88c66',
      hairColor: '#141418',
      hairStyle: 'spiky',
      hasSunglasses: true,
    },
    defender: {
      name: 'Phúc Lâm',
      shortName: 'P. Lâm',
      number: 1,
      height: 1.81,
      skinColor: '#dfab85',
      hairColor: '#26211c',
      hairStyle: 'fade',
      hasSunglasses: true,
    },
  },
  {
    id: 'anh_duong',
    name: 'Ánh Dương',
    shortName: 'ÁNH',
    primaryColor: '#ca8a04',
    accentColor: '#fef08a',
    attacker: {
      name: 'Anh Tú',
      shortName: 'A. Tú',
      number: 15,
      height: 1.90,
      skinColor: '#d99e74',
      hairColor: '#2b1e16',
      hairStyle: 'headband',
      hasSunglasses: false,
    },
    defender: {
      name: 'Hữu Phước',
      shortName: 'H. Phước',
      number: 16,
      height: 1.79,
      skinColor: '#e8bc96',
      hairColor: '#1d1b1a',
      hairStyle: 'ponytail',
      hasSunglasses: false,
    },
  },
  {
    id: 'phuong_hoang',
    name: 'Phượng Hoàng',
    shortName: 'PHG',
    primaryColor: '#be185d',
    accentColor: '#fbcfe8',
    attacker: {
      name: 'Gia Huy',
      shortName: 'G. Huy',
      number: 21,
      height: 1.92,
      skinColor: '#e0a982',
      hairColor: '#20181d',
      hairStyle: 'ponytail',
      hasSunglasses: true,
    },
    defender: {
      name: 'Minh Quân',
      shortName: 'M. Quân',
      number: 13,
      height: 1.83,
      skinColor: '#cf936c',
      hairColor: '#15161b',
      hairStyle: 'headband',
      hasSunglasses: false,
    },
  },
  {
    id: 'song_than',
    name: 'Sóng Thần',
    shortName: 'SÓN',
    primaryColor: '#4338ca',
    accentColor: '#a5b4fc',
    attacker: {
      name: 'Đăng Khoa',
      shortName: 'Đ. Khoa',
      number: 19,
      height: 1.91,
      skinColor: '#d59970',
      hairColor: '#181a24',
      hairStyle: 'fade',
      hasSunglasses: false,
    },
    defender: {
      name: 'Tấn Phát',
      shortName: 'T. Phát',
      number: 22,
      height: 1.80,
      skinColor: '#e6b790',
      hairColor: '#26201b',
      hairStyle: 'spiky',
      hasSunglasses: true,
    },
  },
];

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createTournament(tier: AiTier): TournamentState {
  const archetype = getTierByName(tier);
  const shuffled = shuffleArray(TEAM_TEMPLATES);

  const teams: TournamentTeam[] = shuffled.map((tpl, idx) => {
    const atkRoll = randomizeMatchStats('attacker', archetype);
    const defRoll = randomizeMatchStats('defender', archetype);

    const attackerProfile: PlayerProfile = {
      id: `${tpl.id}_1`,
      name: tpl.attacker.name,
      shortName: tpl.attacker.shortName,
      team: 'A',
      number: tpl.attacker.number,
      preferredRole: 'attacker',
      height: tpl.attacker.height,
      skinColor: tpl.attacker.skinColor,
      hairColor: tpl.attacker.hairColor,
      hairStyle: tpl.attacker.hairStyle,
      hasSunglasses: tpl.attacker.hasSunglasses,
      jerseyPrimary: tpl.primaryColor,
      jerseyAccent: tpl.accentColor,
      baseStats: atkRoll.stats,
      stats: atkRoll.stats,
      tierName: atkRoll.tierName,
    };

    const defenderProfile: PlayerProfile = {
      id: `${tpl.id}_2`,
      name: tpl.defender.name,
      shortName: tpl.defender.shortName,
      team: 'A',
      number: tpl.defender.number,
      preferredRole: 'defender',
      height: tpl.defender.height,
      skinColor: tpl.defender.skinColor,
      hairColor: tpl.defender.hairColor,
      hairStyle: tpl.defender.hairStyle,
      hasSunglasses: tpl.defender.hasSunglasses,
      jerseyPrimary: tpl.primaryColor,
      jerseyAccent: tpl.accentColor,
      baseStats: defRoll.stats,
      stats: defRoll.stats,
      tierName: defRoll.tierName,
    };

    return {
      id: tpl.id,
      seed: idx + 1,
      name: tpl.name,
      shortName: tpl.shortName,
      primaryColor: tpl.primaryColor,
      accentColor: tpl.accentColor,
      tier,
      players: [attackerProfile, defenderProfile],
      eliminated: false,
      wins: 0,
    };
  });

  // 10 Teams Knockout Bracket (Single Elimination with Odd-Team Bye):
  // Round 1 (5 matches, 10 teams) -> 5 winners
  // Quarterfinal (2 matches + 1 odd bye team kept & advanced to Semi) -> 3 remaining teams
  // Semifinal (1 match pitting the R2 bye team vs QF1 winner + QF2 winner gets Bye to Final) -> 2 finalists
  // Final (1 match) -> Champion!
  const matches: TournamentMatch[] = [
    {
      id: 'R1_M1',
      round: 'round1',
      roundLabel: 'Vòng 1 · 10 Đội',
      matchLabel: 'Trận 1',
      teamAId: teams[0].id,
      teamBId: teams[1].id,
      winnerId: null,
      loserId: null,
      setHistory: [],
      status: 'playing',
    },
    {
      id: 'R1_M2',
      round: 'round1',
      roundLabel: 'Vòng 1 · 10 Đội',
      matchLabel: 'Trận 2',
      teamAId: teams[2].id,
      teamBId: teams[3].id,
      winnerId: null,
      loserId: null,
      setHistory: [],
      status: 'pending',
    },
    {
      id: 'R1_M3',
      round: 'round1',
      roundLabel: 'Vòng 1 · 10 Đội',
      matchLabel: 'Trận 3',
      teamAId: teams[4].id,
      teamBId: teams[5].id,
      winnerId: null,
      loserId: null,
      setHistory: [],
      status: 'pending',
    },
    {
      id: 'R1_M4',
      round: 'round1',
      roundLabel: 'Vòng 1 · 10 Đội',
      matchLabel: 'Trận 4',
      teamAId: teams[6].id,
      teamBId: teams[7].id,
      winnerId: null,
      loserId: null,
      setHistory: [],
      status: 'pending',
    },
    {
      id: 'R1_M5',
      round: 'round1',
      roundLabel: 'Vòng 1 · 10 Đội',
      matchLabel: 'Trận 5',
      teamAId: teams[8].id,
      teamBId: teams[9].id,
      winnerId: null,
      loserId: null,
      setHistory: [],
      status: 'pending',
    },
    {
      id: 'QF_M1',
      round: 'quarter',
      roundLabel: 'Tứ Kết · 5 Đội (+1 Đặc cách)',
      matchLabel: 'Tứ Kết 1',
      teamAId: null,
      teamBId: null,
      winnerId: null,
      loserId: null,
      setHistory: [],
      status: 'pending',
    },
    {
      id: 'QF_M2',
      round: 'quarter',
      roundLabel: 'Tứ Kết · 5 Đội (+1 Đặc cách)',
      matchLabel: 'Tứ Kết 2',
      teamAId: null,
      teamBId: null,
      winnerId: null,
      loserId: null,
      setHistory: [],
      status: 'pending',
    },
    {
      id: 'SF_M1',
      round: 'semi',
      roundLabel: 'Bán Kết · 3 Đội (+1 Đặc cách)',
      matchLabel: 'Bán Kết',
      teamAId: null,
      teamBId: null,
      winnerId: null,
      loserId: null,
      setHistory: [],
      status: 'pending',
    },
    {
      id: 'FINAL',
      round: 'final',
      roundLabel: 'Chung Kết Tranh Cúp',
      matchLabel: 'Chung Kết',
      teamAId: null,
      teamBId: null,
      winnerId: null,
      loserId: null,
      setHistory: [],
      status: 'pending',
    },
  ];

  return {
    id: `tour_${Date.now()}`,
    tier,
    teams,
    matches,
    round1ByeTeamId: null,
    quarterByeTeamId: null,
    semiByeTeamId: null,
    currentMatchId: 'R1_M1',
    championId: null,
  };
}

export function getTeamById(state: TournamentState, id: string | null): TournamentTeam | undefined {
  if (!id) return undefined;
  return state.teams.find((t) => t.id === id);
}

export function getMatchTeamProfiles(
  team: TournamentTeam,
  side: TeamId
): [PlayerProfile, PlayerProfile] {
  return [
    { ...team.players[0], id: `${side}1`, team: side },
    { ...team.players[1], id: `${side}2`, team: side },
  ];
}

export function getTeamMeta(team: TournamentTeam): TeamMeta {
  return {
    name: team.name,
    shortName: team.shortName,
    primaryColor: team.primaryColor,
    accentColor: team.accentColor,
  };
}

export function completeTournamentMatch(
  prev: TournamentState,
  matchId: string,
  winnerSide: TeamId,
  setHistory: SetResult[]
): TournamentState {
  const matchIdx = prev.matches.findIndex((m) => m.id === matchId);
  if (matchIdx < 0) return prev;
  const targetMatch = prev.matches[matchIdx];
  if (targetMatch.status === 'completed') return prev;
  if (!targetMatch.teamAId || !targetMatch.teamBId) return prev;

  const winnerId = winnerSide === 'A' ? targetMatch.teamAId : targetMatch.teamBId;
  const loserId = winnerSide === 'A' ? targetMatch.teamBId : targetMatch.teamAId;

  const matches = prev.matches.map((m) => ({ ...m }));
  matches[matchIdx] = {
    ...targetMatch,
    winnerId,
    loserId,
    setHistory: [...setHistory],
    status: 'completed',
  };

  const teams = prev.teams.map((t) => {
    if (t.id === winnerId) return { ...t, wins: t.wins + 1 };
    if (t.id === loserId) return { ...t, eliminated: true };
    return t;
  });

  let quarterByeTeamId = prev.quarterByeTeamId;
  let semiByeTeamId = prev.semiByeTeamId;
  let championId = prev.championId;

  const getWinner = (id: string) => matches.find((m) => m.id === id)?.winnerId ?? null;

  // Wire Round 1 winners -> Quarterfinals + 1 odd Bye team kept for Semifinal
  if (matchId === 'R1_M1') {
    matches[5].teamAId = winnerId;
  } else if (matchId === 'R1_M2') {
    matches[5].teamBId = winnerId;
  } else if (matchId === 'R1_M3') {
    matches[6].teamAId = winnerId;
  } else if (matchId === 'R1_M4') {
    matches[6].teamBId = winnerId;
  } else if (matchId === 'R1_M5') {
    // 5th winner is the odd leftover team -> rests & receives direct bye into Semifinal
    quarterByeTeamId = winnerId;
    matches[7].teamAId = winnerId;
  } else if (matchId === 'QF_M1') {
    // QF1 winner faces the resting R1_M5 bye team in Semifinal
    matches[7].teamBId = winnerId;
  } else if (matchId === 'QF_M2') {
    // 3 teams remain (bye team + QF1 winner + QF2 winner): QF2 winner (2 match wins) gets odd bye to Final
    semiByeTeamId = winnerId;
    matches[8].teamBId = winnerId;
  } else if (matchId === 'SF_M1') {
    matches[8].teamAId = winnerId;
  } else if (matchId === 'FINAL') {
    championId = winnerId;
  }

  // Pick next playable match in bracket order
  let nextMatchId: string | null = null;
  if (!championId) {
    const nextMatch = matches.find(
      (m) => m.status === 'pending' && m.teamAId !== null && m.teamBId !== null
    );
    if (nextMatch) {
      nextMatch.status = 'playing';
      nextMatchId = nextMatch.id;
    } else {
      // Fallback check using getWinner if order was unusual
      const qf1 = matches[5];
      if (qf1.status === 'pending' && getWinner('R1_M1') && getWinner('R1_M2')) {
        qf1.status = 'playing';
        nextMatchId = qf1.id;
      }
    }
  }

  return {
    ...prev,
    teams,
    matches,
    quarterByeTeamId,
    semiByeTeamId,
    currentMatchId: nextMatchId,
    championId,
  };
}
