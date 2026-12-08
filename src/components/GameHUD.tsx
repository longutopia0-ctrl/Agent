import {
  BookOpen,
  Camera,
  ChevronDown,
  ChevronUp,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import React, { useState } from 'react';
import { CameraMode, HudSnapshot, TournamentState } from '../types/game';
import { getTeamById } from '../game/tournament';

interface GameHUDProps {
  hud: HudSnapshot;
  ballTrackerRef: React.RefObject<HTMLDivElement | null>;
  ballValueRef: React.RefObject<HTMLSpanElement | null>;
  tournament: TournamentState | null;
  autoAdvanceSec: number | null;
  onCameraChange: (mode: CameraMode) => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onSimSpeed: (speed: number) => void;
  onPlayReplay: (clipId?: string) => void;
  onStopReplay: () => void;
  onReplaySpeed: (spd: number) => void;
  onResetMatch: () => void;
  onOpenBook: () => void;
  onOpenTournament: () => void;
  onAdvanceTournamentMatch: () => void;
}

const CAMERA_MODES: { id: CameraMode; label: string }[] = [
  { id: 'broadcast', label: 'Sân Rộng' },
  { id: 'ball', label: 'Theo Bóng' },
  { id: 'tactical', label: 'Trên Cao' },
  { id: 'court_end', label: 'Cuối Sân' },
  { id: 'free', label: 'Tự Do' },
];

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  ballTrackerRef,
  ballValueRef,
  tournament,
  autoAdvanceSec,
  onCameraChange,
  onTogglePause,
  onToggleMute,
  onSimSpeed,
  onPlayReplay,
  onStopReplay,
  onReplaySpeed,
  onResetMatch,
  onOpenBook,
  onOpenTournament,
  onAdvanceTournamentMatch,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const nextCamera = () => {
    const idx = CAMERA_MODES.findIndex((c) => c.id === hud.cameraMode);
    const next = CAMERA_MODES[(idx + 1) % CAMERA_MODES.length];
    onCameraChange(next.id);
  };

  const activeCamLabel =
    CAMERA_MODES.find((c) => c.id === hud.cameraMode)?.label || 'Sân Rộng';

  const currentTourMatch = tournament?.matches.find(
    (m) => m.id === tournament.currentMatchId
  );
  const championTeam = tournament?.championId
    ? getTeamById(tournament, tournament.championId)
    : undefined;

  return (
    <>
      {/* 60FPS BALL-ATTACHED SPEED READOUT (Projected directly onto 3D ball screen coords) */}
      <div
        ref={ballTrackerRef}
        className="pointer-events-none fixed top-0 left-0 z-10 hidden -translate-x-1/2 -translate-y-full items-baseline gap-0.5 rounded-md border border-white/20 bg-[#0b1220]/82 px-1.5 py-0.5 shadow-sm backdrop-blur-[2px] will-change-transform"
      >
        <span
          ref={ballValueRef}
          className="font-mono-num text-[12px] leading-none font-extrabold text-sky-200 tabular-nums"
        >
          0
        </span>
        <span className="text-[9px] leading-none font-semibold text-slate-300">
          km/h
        </span>
      </div>

      <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-4">
        {/* TOP HEADER CLUSTER: Scoreboard + Tournament/Book + Aligned Team Stamina Bars */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-start justify-between gap-2">
            {/* Left: Minimal Match Scoreboard */}
            <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-slate-700/70 bg-[#0d1526]/90 px-2.5 py-1.5 shadow-lg">
              {/* Team A */}
              <div className="flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: hud.teamMetaA.primaryColor }}
                />
                <span className="text-xs font-semibold tracking-tight text-slate-100">
                  {hud.teamMetaA.shortName}
                </span>
                {hud.servingTeam === 'A' && (
                  <span className="text-[10px] font-bold text-amber-300" title="Giao bóng">
                    ●
                  </span>
                )}
                <span className="font-display min-w-[22px] text-center text-2xl leading-none font-extrabold text-white tabular-nums">
                  {hud.scoreA}
                </span>
              </div>

              {/* Center Set & Time */}
              <div className="flex flex-col items-center border-x border-slate-700/70 px-2">
                <span className="text-[10px] font-semibold tracking-wide text-slate-300 tabular-nums">
                  H{hud.setNumber} · {hud.setsWonA}-{hud.setsWonB}
                </span>
                <span className="font-mono-num text-[10px] text-slate-400">
                  {formatTime(hud.matchTimeSec)}
                </span>
              </div>

              {/* Team B */}
              <div className="flex items-center gap-1.5">
                <span className="font-display min-w-[22px] text-center text-2xl leading-none font-extrabold text-white tabular-nums">
                  {hud.scoreB}
                </span>
                {hud.servingTeam === 'B' && (
                  <span className="text-[10px] font-bold text-amber-300" title="Giao bóng">
                    ●
                  </span>
                )}
                <span className="text-xs font-semibold tracking-tight text-slate-100">
                  {hud.teamMetaB.shortName}
                </span>
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: hud.teamMetaB.primaryColor }}
                />
              </div>
            </div>

            {/* Right Compact Cluster: Sim Speed (in Tournament) + Tournament Trophy + Book */}
            <div className="pointer-events-auto flex items-center gap-1.5">
              {tournament && (
                <button
                  type="button"
                  onClick={() =>
                    onSimSpeed(hud.simSpeed >= 1.9 ? 1.0 : hud.simSpeed >= 1.4 ? 2.0 : 1.5)
                  }
                  aria-label="Tốc độ trận giải đấu"
                  className="font-mono-num flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-700/80 bg-[#0d1526]/90 px-2.5 text-xs font-bold text-sky-300 shadow-lg active:scale-95 hover:bg-slate-800"
                >
                  <FastForward className="h-3.5 w-3.5" />
                  <span>{hud.simSpeed.toFixed(1).replace('.0', '')}x</span>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenTournament}
                aria-label="Giải đấu vô địch 10 đội"
                className={`flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border px-2.5 shadow-lg transition-colors active:scale-95 ${
                  tournament
                    ? 'border-amber-400/70 bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                    : 'border-slate-700/80 bg-[#0d1526]/90 text-amber-300 hover:bg-slate-800'
                }`}
              >
                <Trophy className="h-5 w-5 shrink-0" />
                <span className="hidden text-xs font-bold sm:inline">
                  {tournament ? 'Nhánh Đấu' : 'Giải Đấu'}
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenBook}
                aria-label="Sổ tay tính năng & luật chơi"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-700/80 bg-[#0d1526]/90 text-slate-200 shadow-lg transition-colors active:scale-95 hover:bg-slate-800"
              >
                <BookOpen className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* COMPACT 4-AI LIVE STAMINA STRIP + Optional Active Tournament Match Caption */}
          {hud.players.length > 0 && (
            <div className="flex items-start justify-between gap-2">
              {(['A', 'B'] as const).map((team) => {
                const teamPlayers = hud.players.filter((p) => p.team === team);
                const meta = team === 'A' ? hud.teamMetaA : hud.teamMetaB;
                return (
                  <div
                    key={team}
                    className="pointer-events-none flex w-[122px] flex-col gap-1 rounded-lg border border-slate-700/50 bg-[#0d1526]/86 px-2 py-1 shadow-md sm:w-[144px]"
                  >
                    <div
                      className={`flex items-center gap-1 text-[9px] font-bold tracking-wider text-slate-200 ${
                        team === 'B' ? 'justify-end' : ''
                      }`}
                    >
                      {team === 'A' && (
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: meta.primaryColor }}
                        />
                      )}
                      <span className="truncate uppercase">{meta.name}</span>
                      {team === 'B' && (
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: meta.primaryColor }}
                        />
                      )}
                    </div>
                    {teamPlayers.map((p) => {
                      const pct = Math.max(0, Math.min(100, Math.round(p.energy)));
                      const barColor = p.isExhausted
                        ? 'bg-rose-500'
                        : pct > 60
                          ? 'bg-emerald-400'
                          : pct > 32
                            ? 'bg-amber-400'
                            : 'bg-rose-500';
                      return (
                        <div key={p.id} className="flex items-center gap-1.5">
                          <span className="font-mono-num w-5 text-[10px] font-bold text-slate-300">
                            #{p.number}
                          </span>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-slate-800">
                            <div
                              className={`h-full transition-all duration-150 ${barColor}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span
                            className={`font-mono-num w-7 text-right text-[10px] font-semibold ${
                              p.isExhausted ? 'text-rose-400' : 'text-slate-200'
                            }`}
                          >
                            {p.isExhausted ? 'NGẤT' : `${pct}%`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}

          {/* Compact Tournament Stage Indicator (Unboxed metadata line, tappable to view bracket) */}
          {tournament && currentTourMatch && !hud.isReplaying && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={onOpenTournament}
                className="pointer-events-auto rounded-lg bg-[#0d1526]/78 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300/95 backdrop-blur-xs transition-colors hover:bg-slate-800/90"
              >
                Giải {tournament.tier} · {currentTourMatch.roundLabel} · {currentTourMatch.matchLabel} · Chạm {hud.matchRules.pointsToWinSet}đ
              </button>
            </div>
          )}
        </div>

        {/* CENTER-TOP TRANSIENT EVENT & MATCH END (Never renders Replay box in center!) */}
        <div className="pointer-events-none flex flex-col items-center gap-2">
          {!hud.isReplaying && hud.eventBanner && hud.phase !== 'match_end' && (
            <div className="rounded-lg border border-slate-700/60 bg-[#0d1526]/86 px-2.5 py-1 text-[11px] font-semibold text-slate-100 shadow-md">
              {hud.eventBanner}
            </div>
          )}

          {hud.phase === 'match_end' && (
            <div className="pointer-events-auto flex flex-col items-center gap-2 rounded-2xl border border-amber-400/50 bg-[#0d1526]/95 px-5 py-3.5 text-center shadow-2xl">
              <div className="font-display text-xl font-extrabold tracking-wide text-amber-300">
                {championTeam
                  ? `CÚP VÔ ĐỊCH: ${championTeam.name.toUpperCase()}!`
                  : `${hud.winnerTeam === 'A' ? hud.teamMetaA.name.toUpperCase() : hud.teamMetaB.name.toUpperCase()} CHIẾN THẮNG!`}
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-300 tabular-nums">
                {hud.setHistory.map((s) => (
                  <span key={s.setNumber}>
                    H{s.setNumber}: {s.scoreA}-{s.scoreB}
                  </span>
                ))}
              </div>

              {tournament ? (
                <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                  {tournament.currentMatchId && !tournament.championId ? (
                    <button
                      type="button"
                      onClick={onAdvanceTournamentMatch}
                      className="flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 transition-transform active:scale-95"
                    >
                      <Play className="h-4 w-4" />
                      Trận Tiếp Theo{autoAdvanceSec !== null ? ` (${autoAdvanceSec}s)` : ''}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={onOpenTournament}
                    className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-amber-300 transition-colors active:scale-95 hover:bg-slate-700"
                  >
                    <Trophy className="h-4 w-4" />
                    Xem Nhánh Đấu
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onResetMatch}
                  className="mt-1 flex min-h-[44px] items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 transition-transform active:scale-95"
                >
                  <RotateCcw className="h-4 w-4" />
                  Đấu Trận Mới
                </button>
              )}
            </div>
          )}
        </div>

        {/* BOTTOM STACK: Slim Non-Obstructive Replay Strip + Collapsible Thumb-Zone Controls */}
        <div className="flex flex-col items-center">
          {/* Compact Replay Strip tucked neatly at the bottom edge so the court stays 100% clear */}
          {hud.isReplaying && (
            <div className="pointer-events-auto mb-1.5 w-full max-w-sm overflow-hidden rounded-xl border border-amber-500/55 bg-[#0d1526]/92 shadow-lg backdrop-blur-sm">
              <div className="flex items-center justify-between gap-2 px-2.5 py-1">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="shrink-0 text-[10px] font-extrabold tracking-wider text-amber-400">
                    REPLAY
                  </span>
                  <span className="text-slate-500">·</span>
                  <span className="truncate text-[11px] font-medium text-slate-100">
                    {hud.activeReplayLabel}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onReplaySpeed(hud.replaySpeed < 0.5 ? 0.65 : 0.35)}
                    className="font-mono-num min-h-[32px] rounded-lg bg-slate-800 px-2 text-[11px] font-semibold text-amber-300 active:scale-95"
                  >
                    {hud.replaySpeed.toFixed(2)}x
                  </button>
                  <button
                    type="button"
                    onClick={onStopReplay}
                    className="min-h-[32px] rounded-lg bg-rose-600 px-2 text-[11px] font-semibold text-white active:scale-95"
                  >
                    Thoát
                  </button>
                </div>
              </div>
              <div className="h-0.5 w-full bg-slate-800">
                <div
                  className="h-full bg-amber-400 transition-all duration-75"
                  style={{ width: `${Math.min(100, Math.max(0, hud.replayProgress * 100))}%` }}
                />
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            aria-label={dockCollapsed ? 'Mở thanh điều khiển' : 'Thu gọn thanh điều khiển'}
            className="pointer-events-auto mb-1 flex h-7 min-w-[44px] items-center justify-center rounded-t-lg border border-b-0 border-slate-700/70 bg-[#0d1526]/90 px-3 text-slate-300 active:scale-95"
          >
            {dockCollapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {!dockCollapsed && (
            <div className="pointer-events-auto flex w-full max-w-md items-center justify-between gap-1 rounded-2xl border border-slate-700/75 bg-[#0d1526]/92 p-1.5 shadow-xl">
              {/* Camera Mode Toggle */}
              <button
                type="button"
                onClick={nextCamera}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-800/90 px-2.5 text-xs font-semibold text-sky-200 transition-colors active:scale-95 hover:bg-slate-700"
              >
                <Camera className="h-4 w-4 shrink-0 text-sky-400" />
                <span className="truncate whitespace-nowrap">{activeCamLabel}</span>
              </button>

              {/* Replay Trigger */}
              <button
                type="button"
                onClick={() => (hud.isReplaying ? onStopReplay() : onPlayReplay())}
                disabled={!hud.isReplaying && hud.replayClips.length === 0}
                className={`flex min-h-[44px] items-center justify-center gap-1 rounded-xl px-3 text-xs font-semibold transition-colors active:scale-95 ${
                  hud.isReplaying
                    ? 'bg-amber-500 text-slate-950'
                    : hud.replayClips.length > 0
                      ? 'bg-slate-800/90 text-amber-300 hover:bg-slate-700'
                      : 'bg-slate-900/60 text-slate-600'
                }`}
              >
                <SkipBack className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">Replay</span>
              </button>

              {/* Pause / Play */}
              <button
                type="button"
                onClick={onTogglePause}
                aria-label={hud.isPaused ? 'Tiếp tục' : 'Tạm dừng'}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-slate-800/90 text-slate-100 active:scale-95 hover:bg-slate-700"
              >
                {hud.isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>

              {/* Sound Mute Toggle */}
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={hud.isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-slate-800/90 text-slate-100 active:scale-95 hover:bg-slate-700"
              >
                {hud.isMuted ? (
                  <VolumeX className="h-4 w-4 text-rose-400" />
                ) : (
                  <Volume2 className="h-4 w-4 text-emerald-400" />
                )}
              </button>

              {/* New Match */}
              <button
                type="button"
                onClick={onResetMatch}
                aria-label={tournament ? 'Đấu lại trận này' : 'Trận mới'}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-slate-800/90 text-slate-200 active:scale-95 hover:bg-slate-700"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
};
