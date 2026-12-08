/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { GameBookModal } from './components/GameBookModal';
import { GameHUD } from './components/GameHUD';
import { VolleyballEngine } from './game/VolleyballEngine';
import { CameraMode, HudSnapshot } from './types/game';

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
  replayClips: [],
  cameraMode: 'broadcast',
  isPaused: false,
  simSpeed: 1.0,
  isMuted: false,
  players: [],
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<VolleyballEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [bookOpen, setBookOpen] = useState(false);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const engine = new VolleyballEngine(mountEl, (snapshot) => {
      setHud(snapshot);
    });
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
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0b101b]">
      {/* Dedicated isolated WebGL canvas container */}
      <div ref={canvasMountRef} className="h-full w-full" />

      {/* Minimal Honor X50 Spectator HUD */}
      <GameHUD
        hud={hud}
        onCameraChange={(mode: CameraMode) => engineRef.current?.setCameraMode(mode)}
        onTogglePause={() => engineRef.current?.togglePause()}
        onToggleMute={() => engineRef.current?.toggleMute()}
        onPlayReplay={(clipId?: string) => engineRef.current?.playReplay(clipId)}
        onStopReplay={() => engineRef.current?.stopReplay()}
        onReplaySpeed={(spd: number) => engineRef.current?.setReplaySpeed(spd)}
        onResetMatch={() => engineRef.current?.resetMatch()}
        onOpenBook={() => setBookOpen(true)}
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
