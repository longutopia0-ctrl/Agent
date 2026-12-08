import { Award, CheckCircle2, Crown, FastForward, Play, RotateCcw, Trophy, Users, X } from 'lucide-react';
import React, { useState } from 'react';
import { AI_TIERS, AiTier } from '../game/constants';
import { getTeamById } from '../game/tournament';
import { TournamentMatch, TournamentRoundKey, TournamentState } from '../types/game';

interface TournamentModalProps {
  open: boolean;
  tournament: TournamentState | null;
  simSpeed: number;
  onClose: () => void;
  onStartTournament: (tier: AiTier) => void;
  onExitTournament: () => void;
  onSimSpeed: (speed: number) => void;
}

const TIER_DESCRIPTIONS: Record<AiTier, string> = {
  'Tân binh': 'Tân binh vs Tân binh (1–30) · Tốc độ nhẹ, nhiều pha cứu hài hước & sai số tự nhiên',
  'Có kinh nghiệm': 'Kinh nghiệm vs Kinh nghiệm (31–50) · Nhịp bóng vừa phải, đỡ chuyền ổn định',
  'Chuyên nghiệp': 'Chuyên nghiệp vs Chuyên nghiệp (51–70) · Nhảy phát bóng uy lực, bám chắn lưới sắc',
  'Thiên tài': 'Thiên tài vs Thiên tài (71–90) · Đập sấm sét, trượt cứu siêu hạng & đấu trí đỉnh cao',
};

const ROUND_ORDER: { key: TournamentRoundKey; title: string; subtitle: string }[] = [
  { key: 'round1', title: 'Vòng 1 · 10 Đội', subtitle: '5 cặp đấu loại trực tiếp' },
  { key: 'quarter', title: 'Tứ Kết · 5 Đội', subtitle: '2 trận + 1 đội dư đặc cách vào Bán Kết' },
  { key: 'semi', title: 'Bán Kết · 3 Đội', subtitle: '1 trận + 1 đội dư đặc cách vào Chung Kết' },
  { key: 'final', title: 'Chung Kết · Tranh Cúp', subtitle: '2 đội mạnh nhất đối đầu vô địch' },
];

export const TournamentModal: React.FC<TournamentModalProps> = ({
  open,
  tournament,
  simSpeed,
  onClose,
  onStartTournament,
  onExitTournament,
  onSimSpeed,
}) => {
  const [selectedTier, setSelectedTier] = useState<AiTier>('Thiên tài');
  const [showSetup, setShowSetup] = useState(false);

  if (!open) return null;

  const isSetupView = !tournament || showSetup;
  const champion = tournament?.championId
    ? getTeamById(tournament, tournament.championId)
    : undefined;
  const r2ByeTeam = tournament?.quarterByeTeamId
    ? getTeamById(tournament, tournament.quarterByeTeamId)
    : undefined;
  const sfByeTeam = tournament?.semiByeTeamId
    ? getTeamById(tournament, tournament.semiByeTeamId)
    : undefined;

  const renderMatchCard = (match: TournamentMatch) => {
    if (!tournament) return null;
    const teamA = getTeamById(tournament, match.teamAId);
    const teamB = getTeamById(tournament, match.teamBId);
    const isPlaying = match.status === 'playing';
    const isDone = match.status === 'completed';

    const renderSide = (
      team: ReturnType<typeof getTeamById>,
      side: 'A' | 'B'
    ) => {
      const isWinner = isDone && team && match.winnerId === team.id;
      const isLoser = isDone && team && match.loserId === team.id;

      return (
        <div
          className={`flex items-center justify-between gap-2 py-1 ${
            isLoser ? 'opacity-45' : ''
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="h-3 w-3 shrink-0 rounded-sm"
              style={{
                backgroundColor: team ? team.primaryColor : '#334155',
              }}
            />
            <span
              className={`truncate text-xs font-semibold ${
                isWinner ? 'text-amber-300' : team ? 'text-white' : 'text-slate-500'
              }`}
            >
              {team ? `${team.name} (${team.shortName})` : 'Chờ đội thắng...'}
            </span>
          </div>
          <div className="font-mono-num flex shrink-0 items-center gap-1.5 text-[11px] tabular-nums">
            {isDone &&
              match.setHistory.map((s) => (
                <span
                  key={s.setNumber}
                  className={
                    isWinner ? 'font-bold text-amber-300' : 'text-slate-400'
                  }
                >
                  {side === 'A' ? s.scoreA : s.scoreB}
                </span>
              ))}
            {isWinner && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
          </div>
        </div>
      );
    };

    return (
      <div
        key={match.id}
        className={`rounded-xl border p-2.5 transition-colors ${
          isPlaying
            ? 'border-amber-400/70 bg-amber-500/10'
            : 'border-slate-800 bg-slate-900/80'
        }`}
      >
        <div className="mb-1 flex items-center justify-between text-[10px] font-semibold">
          <span className={isPlaying ? 'text-amber-300' : 'text-slate-400'}>
            {match.matchLabel}
          </span>
          <span
            className={
              isPlaying
                ? 'text-amber-300'
                : isDone
                  ? 'text-emerald-400'
                  : 'text-slate-500'
            }
          >
            {isPlaying ? 'Đang thi đấu' : isDone ? 'Đã xong' : 'Chờ đấu'}
          </span>
        </div>
        <div className="divide-y divide-slate-800/80">
          {renderSide(teamA, 'A')}
          {renderSide(teamB, 'B')}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-2 sm:items-center sm:p-4">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-[#0d1526] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="font-display text-lg font-bold tracking-wide text-white">
                {isSetupView
                  ? 'Giải Đấu Vô Địch 10 Đội'
                  : `Nhánh Đấu · Hạng ${tournament?.tier}`}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowSetup(false);
              onClose();
            }}
            aria-label="Đóng giải đấu"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-slate-800 text-slate-300 active:scale-95 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="book-scroll flex-1 space-y-4 overflow-y-auto p-4 text-xs">
          {isSetupView ? (
            <div className="space-y-4">
              {/* Rules Summary */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3 leading-relaxed text-slate-300">
                <div className="mb-1 flex items-center gap-1.5 font-bold text-amber-300">
                  <Users className="h-4 w-4" />
                  <span>Thể Thức Giải Đấu Chuyên Nghiệp (10 Đội)</span>
                </div>
                <p>
                  Chọn 1 trong 4 cấp bậc đặc điểm để tất cả 10 đội thi đấu cân tài (ví dụ{' '}
                  <strong className="text-white">Thiên tài vs Thiên tài</strong>). Thắng 2 hiệp,
                  mỗi hiệp chạm <strong className="text-white">15 điểm</strong> (cách biệt 2 điểm,
                  kéo dài tối đa <strong className="text-white">21 điểm</strong>). Đội thắng đi
                  tiếp và nghỉ ngơi chuyển qua cặp khác; đội thua bị loại; đội dư ở vòng lẻ được
                  giữ lại và đặc cách vào thẳng vòng trong cho đến khi tìm ra Nhà Vô Địch!
                </p>
              </div>

              {/* 4 Tiers Selection */}
              <div className="space-y-2">
                <div className="font-bold text-white">Chọn 4 Đặc Điểm Giải Đấu</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {AI_TIERS.map((tier) => {
                    const active = selectedTier === tier.name;
                    return (
                      <button
                        key={tier.name}
                        type="button"
                        onClick={() => setSelectedTier(tier.name)}
                        className={`flex min-h-[72px] flex-col items-start justify-between rounded-xl border p-3 text-left transition-all active:scale-[0.99] ${
                          active
                            ? 'border-amber-400 bg-amber-500/15 shadow-md'
                            : 'border-slate-800 bg-slate-900/80 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between">
                          <span
                            className={`font-display text-base font-bold ${
                              active ? 'text-amber-300' : 'text-white'
                            }`}
                          >
                            {tier.name}
                          </span>
                          <span className="font-mono-num text-[11px] font-semibold text-slate-400">
                            {tier.minVal}–{tier.maxVal}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-slate-300">
                          {TIER_DESCRIPTIONS[tier.name]}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowSetup(false);
                    onStartTournament(selectedTier);
                    onClose();
                  }}
                  className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 text-sm font-extrabold text-slate-950 shadow-lg transition-transform active:scale-[0.98]"
                >
                  <Trophy className="h-4 w-4" />
                  Khởi Tranh Giải {selectedTier} (10 Đội)
                </button>
                {tournament && (
                  <button
                    type="button"
                    onClick={() => setShowSetup(false)}
                    className="min-h-[48px] rounded-xl bg-slate-800 px-4 text-xs font-bold text-slate-200 active:scale-95"
                  >
                    Quay Lại Nhánh
                  </button>
                )}
              </div>
            </div>
          ) : (
            tournament && (
              <div className="space-y-4">
                {/* Champion Celebration Banner */}
                {champion && (
                  <div className="flex flex-col items-center gap-2 rounded-2xl border border-amber-400/70 bg-gradient-to-b from-amber-500/20 to-slate-900/90 p-4 text-center shadow-lg">
                    <Crown className="h-8 w-8 text-amber-300" />
                    <div className="font-display text-2xl font-extrabold tracking-wide text-amber-300">
                      VÔ ĐỊCH: {champion.name.toUpperCase()} ({champion.shortName})
                    </div>
                    <div className="text-xs text-slate-200">
                      {champion.players[0].name} #{champion.players[0].number} ·{' '}
                      {champion.players[1].name} #{champion.players[1].number} · Hạng{' '}
                      {tournament.tier}
                    </div>
                  </div>
                )}

                {/* Quick Controls Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/75 p-2.5">
                  <div className="flex items-center gap-1.5">
                    <FastForward className="h-4 w-4 text-sky-400" />
                    <span className="text-[11px] font-semibold text-slate-300">Tốc độ:</span>
                    {[1.0, 1.5, 2.0].map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => onSimSpeed(spd)}
                        className={`font-mono-num min-h-[36px] rounded-lg px-2.5 text-xs font-bold ${
                          Math.abs(simSpeed - spd) < 0.05
                            ? 'bg-sky-500 text-slate-950'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {spd.toFixed(1).replace('.0', '')}x
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowSetup(true)}
                      className="flex min-h-[36px] items-center gap-1 rounded-lg bg-slate-800 px-3 text-xs font-semibold text-amber-300 hover:bg-slate-700"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Giải Mới
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onExitTournament();
                        onClose();
                      }}
                      className="min-h-[36px] rounded-lg bg-slate-800 px-3 text-xs font-semibold text-slate-300 hover:bg-slate-700"
                    >
                      Đấu Nhanh
                    </button>
                  </div>
                </div>

                {/* 4 Stages Bracket Grid */}
                <div className="space-y-3">
                  {ROUND_ORDER.map((roundMeta) => {
                    const roundMatches = tournament.matches.filter(
                      (m) => m.round === roundMeta.key
                    );
                    const byeTeam =
                      roundMeta.key === 'quarter'
                        ? r2ByeTeam
                        : roundMeta.key === 'semi'
                          ? sfByeTeam
                          : undefined;

                    return (
                      <div
                        key={roundMeta.key}
                        className="rounded-xl border border-slate-800/90 bg-slate-950/55 p-3"
                      >
                        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-1">
                          <span className="font-display text-sm font-bold tracking-wide text-white">
                            {roundMeta.title}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {roundMeta.subtitle}
                          </span>
                        </div>

                        {byeTeam && (
                          <div className="mb-2 flex items-center justify-between rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-1.5 text-[11px]">
                            <div className="flex items-center gap-2 font-semibold text-sky-200">
                              <Award className="h-3.5 w-3.5 text-sky-400" />
                              <span>
                                Đội dư đặc cách nghỉ ngơi: {byeTeam.name} ({byeTeam.shortName})
                              </span>
                            </div>
                            <span className="text-[10px] font-bold text-sky-300">
                              {roundMeta.key === 'quarter'
                                ? 'Vào thẳng Bán Kết'
                                : 'Vào thẳng Chung Kết'}
                            </span>
                          </div>
                        )}

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {roundMatches.map(renderMatchCard)}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 10 Participating Teams Summary */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                  <div className="mb-2 font-bold text-slate-200">
                    10 Đội Tham Dự (Hạng {tournament.tier})
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                    {tournament.teams.map((t) => (
                      <div
                        key={t.id}
                        className={`flex items-center gap-1.5 rounded-lg border border-slate-800 px-2 py-1.5 ${
                          t.eliminated ? 'opacity-40' : 'bg-slate-900/90'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-sm"
                          style={{ backgroundColor: t.primaryColor }}
                        />
                        <span className="truncate text-[11px] font-semibold text-slate-200">
                          {t.shortName}
                        </span>
                        <span className="font-mono-num ml-auto text-[10px] text-slate-400">
                          {t.wins}T
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-sky-500 text-xs font-extrabold text-slate-950 active:scale-[0.99]"
                >
                  <Play className="h-4 w-4" />
                  Xem Sân Thi Đấu
                </button>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
};
