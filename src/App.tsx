/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { GameBookModal } from './components/GameBookModal';
import { GameHUD } from './components/GameHUD';
import { TournamentModal } from './components/TournamentModal';
import { VolleyballEngine } from './game/VolleyballEngine';
import {
  AiTier,
  DEFAULT_TEAM_META_A,
  DEFAULT_TEAM_META_B,
  QUICK_MATCH_RULES,
  TOURNAMENT_MATCH_RULES,
} from './game/constants';
import {
  completeTournamentMatch,
  createTournament,
  getMatchTeamProfiles,
  getTeamById,
  getTeamMeta,
} from './game/tournament';
import {
  BallScreenTracker,
  CameraMode,
  HudSnapshot,
  SetResult,
  TeamId,
  TournamentState,
} from './types/game';

const INITIAL_HUD: HudSnapshot = {
  setNumber: 1,
  setsWonA: 0,
  setsWonB: 0,
  scoreA: 0,
  scoreB: 0,
  setHistory: [],
  matchTimeSec: 0,
  ballSpeedKmh: 0,
  peakSpeedKmh: 0,
  servingTeam: 'A',
  touchesA: 0,
  touchesB: 0,
  phase: 'pre_serve',
  eventBanner: 'Đang khởi tạo sân đấu...',
  winnerTeam: null,
  isReplaying: false,
  replayProgress: 0,
  replaySpeed: 0.42,
  activeReplayLabel: null,
  activeReplayPeakKmh: null,
  replayClips: [],
  cameraMode: 'broadcast',
  isPaused: false,
  simSpeed: 1.0,
  isMuted: false,
  players: [],
  teamMetaA: DEFAULT_TEAM_META_A,
  teamMetaB: DEFAULT_TEAM_META_B,
  matchRules: QUICK_MATCH_RULES,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<VolleyballEngine | null>(null);
  const ballTrackerRef = useRef<HTMLDivElement | null>(null);
  const ballValueRef = useRef<HTMLSpanElement | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [bookOpen, setBookOpen] = useState(false);
  const [tournamentOpen, setTournamentOpen] = useState(false);
  const [tournament, setTournament] = useState<TournamentState | null>(null);
  const [autoAdvanceSec, setAutoAdvanceSec] = useState<number | null>(null);

  const tournamentRef = useRef<TournamentState | null>(null);
  tournamentRef.current = tournament;

  const launchTournamentMatch = useCallback((state: TournamentState) => {
    const engine = engineRef.current;
    if (!engine || !state.currentMatchId) return;
    const match = state.matches.find((m) => m.id === state.currentMatchId);
    if (!match) return;
    const teamA = getTeamById(state, match.teamAId);
    const teamB = getTeamById(state, match.teamBId);
    if (!teamA || !teamB) return;

    engine.startCustomMatch({
      rules: TOURNAMENT_MATCH_RULES,
      teamMetaA: getTeamMeta(teamA),
      teamMetaB: getTeamMeta(teamB),
      playersA: getMatchTeamProfiles(teamA, 'A'),
      playersB: getMatchTeamProfiles(teamB, 'B'),
    });
  }, []);

  const handleBallTrackerUpdate = useCallback((tracker: BallScreenTracker) => {
    const box = ballTrackerRef.current;
    const val = ballValueRef.current;
    if (!box || !val) return;

    if (!tracker.visible) {
      box.style.display = 'none';
      return;
    }

    box.style.display = 'flex';
    box.style.transform = `translate3d(${tracker.x.toFixed(1)}px, ${tracker.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
    val.textContent = String(tracker.speedKmh);

    if (tracker.speedKmh >= 80 || tracker.isSpikeActive) {
      val.className = 'font-mono-num text-[12px] font-extrabold leading-none text-orange-300 tabular-nums';
      box.style.borderColor = 'rgba(251, 146, 60, 0.55)';
    } else if (tracker.speedKmh >= 55) {
      val.className = 'font-mono-num text-[12px] font-extrabold leading-none text-amber-200 tabular-nums';
      box.style.borderColor = 'rgba(251, 191, 36, 0.35)';
    } else {
      val.className = 'font-mono-num text-[12px] font-extrabold leading-none text-sky-200 tabular-nums';
      box.style.borderColor = 'rgba(255, 255, 255, 0.2)';
    }
  }, []);

  const handleMatchComplete = useCallback((winner: TeamId, setHistory: SetResult[]) => {
    const cur = tournamentRef.current;
    if (!cur || !cur.currentMatchId) return;

    const updated = completeTournamentMatch(cur, cur.currentMatchId, winner, setHistory);
    setTournament(updated);

    if (updated.currentMatchId && !updated.championId) {
      setAutoAdvanceSec(4);
    } else {
      setAutoAdvanceSec(null);
    }
  }, []);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const engine = new VolleyballEngine(
      mountEl,
      (snapshot) => {
        setHud(snapshot);
      },
      handleBallTrackerUpdate,
      handleMatchComplete
    );
    engineRef.current = engine;

    const unlock = () => {
      engine.unlockAudio();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('touchstart', unlock);
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleBallTrackerUpdate, handleMatchComplete]);

  // Smooth countdown to advance to next tournament match automatically
  useEffect(() => {
    if (autoAdvanceSec === null) return;
    if (autoAdvanceSec <= 0) {
      setAutoAdvanceSec(null);
      if (tournamentRef.current && tournamentRef.current.currentMatchId) {
        launchTournamentMatch(tournamentRef.current);
      }
      return;
    }
    const timer = window.setTimeout(() => {
      setAutoAdvanceSec((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [autoAdvanceSec, launchTournamentMatch]);

  const handleStartTournament = (tier: AiTier) => {
    setAutoAdvanceSec(null);
    const nextTour = createTournament(tier);
    setTournament(nextTour);
    launchTournamentMatch(nextTour);
  };

  const handleExitTournament = () => {
    setAutoAdvanceSec(null);
    setTournament(null);
    engineRef.current?.setSimSpeed(1.0);
    engineRef.current?.startQuickMatch();
  };

  const handleAdvanceTournamentMatch = () => {
    setAutoAdvanceSec(null);
    if (tournament && tournament.currentMatchId) {
      launchTournamentMatch(tournament);
    }
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0b101b]">
      {/* Dedicated isolated WebGL canvas container */}
      <div ref={canvasMountRef} className="h-full w-full" />

      {/* Minimal Honor X50 Spectator HUD */}
      <GameHUD
        hud={hud}
        ballTrackerRef={ballTrackerRef}
        ballValueRef={ballValueRef}
        tournament={tournament}
        autoAdvanceSec={autoAdvanceSec}
        onCameraChange={(mode: CameraMode) => engineRef.current?.setCameraMode(mode)}
        onTogglePause={() => engineRef.current?.togglePause()}
        onToggleMute={() => engineRef.current?.toggleMute()}
        onSimSpeed={(spd: number) => engineRef.current?.setSimSpeed(spd)}
        onPlayReplay={(clipId?: string) => engineRef.current?.playReplay(clipId)}
        onStopReplay={() => engineRef.current?.stopReplay()}
        onReplaySpeed={(spd: number) => engineRef.current?.setReplaySpeed(spd)}
        onResetMatch={() => engineRef.current?.resetMatch()}
        onOpenBook={() => setBookOpen(true)}
        onOpenTournament={() => setTournamentOpen(true)}
        onAdvanceTournamentMatch={handleAdvanceTournamentMatch}
      />

      {/* Tier-Selectable 10-Team Championship Tournament Modal */}
      <TournamentModal
        open={tournamentOpen}
        tournament={tournament}
        simSpeed={hud.simSpeed}
        onClose={() => setTournamentOpen(false)}
        onStartTournament={handleStartTournament}
        onExitTournament={handleExitTournament}
        onSimSpeed={(spd: number) => engineRef.current?.setSimSpeed(spd)}
      />

      {/* Feature Book / Rules / AI Stats / Highlights Modal */}
      <GameBookModal
        open={bookOpen}
        hud={hud}
        onClose={() => setBookOpen(false)}
        onPlayReplay={(clipId: string) => engineRef.current?.playReplay(clipId)}
      />
    </div>
  );
}
