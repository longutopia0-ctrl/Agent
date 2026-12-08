import {
  BookOpen,
  Camera,
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  Volume2,
  VolumeX,
} from 'lucide-react';
import React, { useState } from 'react';
import { CameraMode, HudSnapshot } from '../types/game';

interface GameHUDProps {
  hud: HudSnapshot;
  onCameraChange: (mode: CameraMode) => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onPlayReplay: (clipId?: string) => void;
  onStopReplay: () => void;
  onReplaySpeed: (spd: number) => void;
  onResetMatch: () => void;
  onOpenBook: () => void;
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
  onCameraChange,
  onTogglePause,
  onToggleMute,
  onPlayReplay,
  onStopReplay,
  onReplaySpeed,
  onResetMatch,
  onOpenBook,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const nextCamera = () => {
    const idx = CAMERA_MODES.findIndex((c) => c.id === hud.cameraMode);
    const next = CAMERA_MODES[(idx + 1) % CAMERA_MODES.length];
    onCameraChange(next.id);
  };

  const activeCamLabel =
    CAMERA_MODES.find((c) => c.id === hud.cameraMode)?.label || 'Sân Rộng';

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-4">
      {/* TOP HEADER CLUSTER: Scoreboard + Speed/Book + Aligned Team Stamina Bars */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-start justify-between gap-2">
          {/* Left: Minimal Match Scoreboard */}
          <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-slate-700/70 bg-[#0d1526]/90 px-2.5 py-1.5 shadow-lg">
            {/* Team A */}
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-sky-400" />
              <span className="text-xs font-semibold tracking-tight text-sky-100">
                LAM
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
              <span className="text-xs font-semibold tracking-tight text-rose-100">
                ĐỎ
              </span>
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
            </div>
          </div>

          {/* Center/Right Compact Cluster: Small Ball Speed + Book Icon */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            {/* Small, crisp Ball Speed indicator */}
            <div
              className="flex items-baseline gap-1 rounded-xl border border-slate-700/70 bg-[#0d1526]/90 px-2.5 py-1.5 shadow-lg"
              title="Tốc độ bóng hiện tại"
            >
              <span
                className={`font-mono-num text-sm font-bold ${
                  hud.ballSpeedKmh >= 80
                    ? 'text-orange-400'
                    : hud.ballSpeedKmh >= 55
                      ? 'text-amber-300'
                      : 'text-sky-300'
                }`}
              >
                {hud.ballSpeedKmh}
              </span>
              <span className="text-[10px] font-medium text-slate-400">km/h</span>
            </div>

            {/* Small Book Icon Button (Features, Rules & AI Stats) */}
            <button
              type="button"
              onClick={onOpenBook}
              aria-label="Sổ tay tính năng & luật chơi"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-700/80 bg-[#0d1526]/90 text-amber-300 shadow-lg transition-colors active:scale-95 hover:bg-slate-800"
            >
              <BookOpen className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* COMPACT 4-AI LIVE STAMINA STRIP (Aligned cleanly to Left=LAM / Right=ĐỎ right under Top Bar) */}
        {hud.players.length > 0 && (
          <div className="flex items-start justify-between gap-2">
            {(['A', 'B'] as const).map((team) => {
              const teamPlayers = hud.players.filter((p) => p.team === team);
              return (
                <div
                  key={team}
                  className={`pointer-events-none flex w-[120px] flex-col gap-1 rounded-lg border bg-[#0d1526]/86 px-2 py-1 shadow-md sm:w-[140px] ${
                    team === 'A' ? 'border-sky-500/35' : 'border-rose-500/35'
                  }`}
                >
                  <div
                    className={`flex items-center gap-1 text-[9px] font-bold tracking-wider ${
                      team === 'A' ? 'text-sky-300' : 'justify-end text-rose-300'
                    }`}
                  >
                    {team === 'A' && <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />}
                    <span>{team === 'A' ? 'ĐỘI LAM' : 'ĐỘI ĐỎ'}</span>
                    {team === 'B' && <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />}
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
                        <span
                          className={`font-mono-num w-5 text-[10px] font-bold ${
                            team === 'A' ? 'text-sky-300' : 'text-rose-300'
                          }`}
                        >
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
      </div>

      {/* CENTER-TOP TRANSIENT EVENT / REPLAY / MATCH END BANNER */}
      <div className="pointer-events-none flex flex-col items-center gap-2">
        {hud.isReplaying && (
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-amber-500/60 bg-[#0d1526]/95 px-3 py-1.5 shadow-xl">
            <span className="text-xs font-bold tracking-wider text-amber-400">
              REPLAY
            </span>
            <span className="max-w-[160px] truncate text-xs text-slate-200">
              {hud.activeReplayLabel}
            </span>
            <button
              type="button"
              onClick={() => onReplaySpeed(hud.replaySpeed < 0.5 ? 0.65 : 0.35)}
              className="font-mono-num min-h-[32px] rounded-lg bg-slate-800 px-2 text-xs font-semibold text-amber-300 active:scale-95"
            >
              {hud.replaySpeed.toFixed(2)}x
            </button>
            <button
              type="button"
              onClick={onStopReplay}
              className="min-h-[32px] rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white active:scale-95"
            >
              Thoát
            </button>
          </div>
        )}

        {!hud.isReplaying && hud.eventBanner && hud.phase !== 'match_end' && (
          <div className="rounded-lg border border-slate-700/60 bg-[#0d1526]/88 px-3 py-1 text-xs font-semibold text-slate-100 shadow-md">
            {hud.eventBanner}
          </div>
        )}

        {hud.phase === 'match_end' && (
          <div className="pointer-events-auto flex flex-col items-center gap-2 rounded-2xl border border-amber-400/50 bg-[#0d1526]/95 px-5 py-3.5 text-center shadow-2xl">
            <div className="font-display text-xl font-extrabold tracking-wide text-amber-300">
              {hud.winnerTeam === 'A' ? 'ĐỘI LAM HẢI CHIẾN THẮNG!' : 'ĐỘI HOÀNG HÔN CHIẾN THẮNG!'}
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-300 tabular-nums">
              {hud.setHistory.map((s) => (
                <span key={s.setNumber}>
                  H{s.setNumber}: {s.scoreA}-{s.scoreB}
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={onResetMatch}
              className="mt-1 flex min-h-[44px] items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 transition-transform active:scale-95"
            >
              <RotateCcw className="h-4 w-4" />
              Đấu Trận Mới
            </button>
          </div>
        )}
      </div>

      {/* BOTTOM DOCK: Collapsible Thumb-Zone Controls for Honor X50 */}
      <div className="flex flex-col items-center">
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
              aria-label="Trận mới"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-slate-800/90 text-slate-200 active:scale-95 hover:bg-slate-700"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
