import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BALL_RADIUS,
  COURT_HALF_LENGTH,
  DEFAULT_TEAM_META_A,
  DEFAULT_TEAM_META_B,
  INITIAL_PLAYER_PROFILES,
  MAX_TOUCHES_PER_SIDE,
  QUICK_MATCH_RULES,
  randomizeBalancedMatchStats,
} from './constants';
import {
  BallActionType,
  BallScreenTracker,
  BallState,
  CameraMode,
  HudSnapshot,
  MatchPhase,
  MatchRulesConfig,
  PlayerProfile,
  PlayerRuntime,
  SetResult,
  TeamId,
  TeamMeta,
} from '../types/game';
import { VolleyballAudio } from './audio';
import { MatchBlackboard, statNorm, tickPlayerAI } from './behaviorTree';
import {
  ArticulatedCharacter,
  buildArticulatedCharacter,
  updateCharacterPose,
} from './characterRig';
import { buildVolleyballArena, CourtObjects } from './courtBuilder';
import { isPointInCourt, PhysicsEvent, stepBallPhysics } from './physics';
import { ReplaySystem } from './replaySystem';
import { VolleyballVFX } from './vfx';

// Reusable math objects (zero GC in render loop)
const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _curCamLook = new THREE.Vector3(0, 1.3, 0);
const _ballProjVec = new THREE.Vector3();

export interface CustomMatchSetup {
  rules: MatchRulesConfig;
  teamMetaA: TeamMeta;
  teamMetaB: TeamMeta;
  playersA: [PlayerProfile, PlayerProfile];
  playersB: [PlayerProfile, PlayerProfile];
}

export class VolleyballEngine {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;
  private envTexture: THREE.Texture;
  private maxAniso = 1;

  private court: CourtObjects;
  private vfx: VolleyballVFX;
  private audio = new VolleyballAudio();
  private replay = new ReplaySystem();

  private players: PlayerRuntime[] = [];
  private rigs = new Map<string, ArticulatedCharacter>();
  private teamMetaA: TeamMeta = { ...DEFAULT_TEAM_META_A };
  private teamMetaB: TeamMeta = { ...DEFAULT_TEAM_META_B };
  private matchRules: MatchRulesConfig = { ...QUICK_MATCH_RULES };
  private isCustomRosterLocked = false;

  private ball: BallState = {
    pos: { x: -8.5, y: 1.5, z: -1.8 },
    vel: { x: 0, y: 0, z: 0 },
    spin: { x: 0, y: 0, z: 0 },
    lastTouchTeam: null,
    lastTouchPlayerId: null,
    lastActionType: 'none',
    lastStrikePowerStat: 75,
    inPlay: false,
    hasBounced: false,
    speedKmh: 0,
    isSpikeActive: false,
    hitCountThisRally: 0,
  };

  private cheerTeam: TeamId | null = null;
  private cheerTimer = 0;

  // Match State
  private setNumber = 1;
  private setsWonA = 0;
  private setsWonB = 0;
  private scoreA = 0;
  private scoreB = 0;
  private setHistory: SetResult[] = [];
  private matchTimeSec = 0;
  private firstServerSet1: TeamId = 'A';
  private servingTeam: TeamId = 'A';
  private serveIdxA = 0;
  private serveIdxB = 0;
  private touchesA = 0;
  private touchesB = 0;
  private lastHitterId: string | null = null;
  private phase: MatchPhase = 'pre_serve';
  private phaseTimer = 0.8;
  private eventBanner: string | null = 'Bắt đầu Hiệp 1!';
  private winnerTeam: TeamId | null = null;

  private peakSpeedThisRally = 0;
  private peakSpeedMatch = 0;
  private lastShotSpeedByTeam: Record<TeamId, number> = { A: 0, B: 0 };
  private lastHeroStrikeKmh = 0;
  private lastHeroStrikeTeam: TeamId | null = null;
  private lastHighlightReason = 'Pha ghi điểm';
  private cameraShake = 0;

  // Controls & Loop
  private cameraMode: CameraMode = 'broadcast';
  private isPaused = false;
  private simSpeed = 1.0;
  private frameId = 0;
  private isDisposed = false;
  private lastTime = performance.now();
  private accumulator = 0;
  private elapsed = 0;
  private hudTimer = 0;
  private netRippleAmp = 0;
  private netRippleZ = 0;

  constructor(
    private container: HTMLElement,
    private onHudUpdate: (snapshot: HudSnapshot) => void,
    private onBallTrackerUpdate?: (tracker: BallScreenTracker) => void,
    private onMatchComplete?: (winner: TeamId, setHistory: SetResult[]) => void
  ) {
    // 1. Software WebGL Guard (only scales render cost)
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    // 2. Renderer Setup
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // WebGL context loss resilience
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    // 3. Scene, Atmospheric Fog & RoomEnvironment
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0c1526');
    this.scene.fog = new THREE.FogExp2('#0c1526', 0.018);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    pmrem.dispose();

    // 4. Camera & OrbitControls
    const aspect = Math.max(0.4, container.clientWidth / Math.max(1, container.clientHeight));
    this.camera = new THREE.PerspectiveCamera(aspect < 1 ? 58 : 44, aspect, 0.2, 180);
    this.camera.position.set(0, 6.2, 13.5);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 26;
    this.controls.enabled = false;
    this.controls.target.set(0, 1.3, 0);

    // 5. Three-Point Warm/Cool Studio Arena Lighting
    const hemi = new THREE.HemisphereLight('#bae6fd', '#334155', 0.72);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff5e4', 1.85);
    keyLight.position.set(8, 16, 10);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 40;
    keyLight.shadow.camera.left = -11;
    keyLight.shadow.camera.right = 11;
    keyLight.shadow.camera.top = 11;
    keyLight.shadow.camera.bottom = -11;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#38bdf8', 0.65);
    rimLight.position.set(-10, 9, -11);
    this.scene.add(rimLight);

    // 6. Arena, Ball, VFX, Characters
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.court = buildVolleyballArena(this.scene, this.maxAniso);
    this.vfx = new VolleyballVFX(this.scene);

    this.initPlayers(this.maxAniso);
    this.resetMatch();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    this.startLoop();
  }

  private initPlayers(maxAniso: number, customProfiles?: PlayerProfile[]): void {
    // Clean up existing rigs when switching tournament teams
    this.rigs.forEach((rig) => {
      this.scene.remove(rig.root);
      rig.dispose();
    });
    this.rigs.clear();

    const baseList = customProfiles ?? INITIAL_PLAYER_PROFILES;
    const balancedRoster = customProfiles
      ? null
      : randomizeBalancedMatchStats(
          baseList.map((p) => ({ team: p.team, preferredRole: p.preferredRole }))
        );

    this.players = baseList.map((p, idx) => {
      const side = p.team === 'A' ? -1 : 1;
      const startX = p.preferredRole === 'attacker' ? side * 2.6 : side * 5.3;
      const startZ = p.preferredRole === 'attacker' ? -1.6 : 1.6;
      const profile = balancedRoster
        ? {
            ...p,
            stats: balancedRoster[idx].stats,
            tierName: balancedRoster[idx].tierName,
          }
        : { ...p };
      const rig = buildArticulatedCharacter(profile, maxAniso);
      rig.root.position.set(startX, 0, startZ);
      this.scene.add(rig.root);
      this.rigs.set(profile.id, rig);

      return {
        profile,
        pos: { x: startX, y: 0, z: startZ },
        vel: { x: 0, y: 0, z: 0 },
        facingYaw: side < 0 ? Math.PI / 2 : -Math.PI / 2,
        pose: 'idle',
        poseTimer: 0,
        actionLockTimer: 0,
        landingTimer: 0,
        animPhase: Math.random() * Math.PI * 2,
        energy: 100,
        isExhausted: false,
        isGrounded: true,
        isDiving: false,
        diveDirX: 0,
        diveDirZ: 0,
        targetX: startX,
        targetZ: startZ,
        lastBehavior: 'Sẵn sàng',
        cooldownTimer: 0,
        spikePlanReady: false,
        serveTossed: false,
        serveTimer: 0,
        serveStrategy: 'float',
        readTimer: 0,
        readErrX: 0,
        readErrZ: 0,
        lastReadSignature: '',
        lastSpikeTargetX: 0,
        lastSpikeTargetZ: 0,
        lastBlockSig: '',
        shouldBlockThisAttack: false,
      };
    });
  }

  public unlockAudio(): void {
    this.audio.unlock();
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.controls.enabled = mode === 'free';
    this.emitHud();
  }

  public togglePause(): void {
    this.isPaused = !this.isPaused;
    this.emitHud();
  }

  public setSimSpeed(speed: number): void {
    this.simSpeed = speed;
    this.emitHud();
  }

  public toggleMute(): void {
    this.audio.setMuted(!this.audio.muted);
    this.emitHud();
  }

  public playReplay(clipId?: string): void {
    this.audio.unlock();
    if (this.replay.startReplay(clipId)) {
      this.vfx.clearTrail();
      this.emitHud();
    }
  }

  public stopReplay(): void {
    this.replay.stopReplay();
    this.vfx.clearTrail();
    this.emitHud();
  }

  public setReplaySpeed(spd: number): void {
    this.replay.playbackSpeed = spd;
    this.emitHud();
  }

  public startQuickMatch(): void {
    this.isCustomRosterLocked = false;
    this.matchRules = { ...QUICK_MATCH_RULES };
    this.teamMetaA = { ...DEFAULT_TEAM_META_A };
    this.teamMetaB = { ...DEFAULT_TEAM_META_B };
    this.initPlayers(this.maxAniso);
    this.resetMatch();
  }

  public startCustomMatch(setup: CustomMatchSetup): void {
    this.isCustomRosterLocked = true;
    this.matchRules = { ...setup.rules };
    this.teamMetaA = { ...setup.teamMetaA };
    this.teamMetaB = { ...setup.teamMetaB };
    const customProfiles: PlayerProfile[] = [
      { ...setup.playersA[0], id: 'A1', team: 'A' },
      { ...setup.playersA[1], id: 'A2', team: 'A' },
      { ...setup.playersB[0], id: 'B1', team: 'B' },
      { ...setup.playersB[1], id: 'B2', team: 'B' },
    ];
    this.initPlayers(this.maxAniso, customProfiles);
    this.resetMatch(`${setup.teamMetaA.name} vs ${setup.teamMetaB.name}`);
  }

  public resetMatch(bannerPrefix?: string): void {
    this.replay.stopReplay();
    this.replay.clips = [];
    this.setNumber = 1;
    this.setsWonA = 0;
    this.setsWonB = 0;
    this.scoreA = 0;
    this.scoreB = 0;
    this.setHistory = [];
    this.matchTimeSec = 0;
    this.firstServerSet1 = Math.random() < 0.5 ? 'A' : 'B';
    this.servingTeam = this.firstServerSet1;
    this.serveIdxA = 0;
    this.serveIdxB = 0;
    this.winnerTeam = null;
    this.peakSpeedMatch = 0;

    if (!this.isCustomRosterLocked) {
      // Randomize tier-based stats each quick match (balanced across teams)
      const balancedRoster = randomizeBalancedMatchStats(
        this.players.map((p) => ({
          team: p.profile.team,
          preferredRole: p.profile.preferredRole,
        }))
      );
      this.players.forEach((p, idx) => {
        const res = balancedRoster[idx];
        p.profile.stats = res.stats;
        p.profile.tierName = res.tierName;
      });
    }

    this.players.forEach((p) => {
      p.energy = 100;
      p.isExhausted = false;
      p.lastSpikeTargetX = 0;
      p.lastSpikeTargetZ = 0;
    });

    this.prepareNextRally(
      bannerPrefix ? `${bannerPrefix} · Giao bóng!` : 'Trận đấu mới · Giao bóng!'
    );
  }

  private getActiveServerId(): string {
    const teamPlayers = this.players.filter((p) => p.profile.team === this.servingTeam);
    const idx = this.servingTeam === 'A' ? this.serveIdxA : this.serveIdxB;
    return teamPlayers[idx % teamPlayers.length].profile.id;
  }

  private prepareNextRally(bannerText: string | null): void {
    this.touchesA = 0;
    this.touchesB = 0;
    this.lastHitterId = null;
    this.peakSpeedThisRally = 0;
    this.lastShotSpeedByTeam = { A: 0, B: 0 };
    this.lastHeroStrikeKmh = 0;
    this.lastHeroStrikeTeam = null;
    this.lastHighlightReason = 'Pha ghi điểm';
    this.phase = 'pre_serve';
    this.phaseTimer = 0.85;
    this.eventBanner = bannerText;
    this.replay.clearBuffer();
    this.vfx.clearTrail();

    const serverId = this.getActiveServerId();
    for (const p of this.players) {
      const side = p.profile.team === 'A' ? -1 : 1;
      const isServer = p.profile.id === serverId;
      p.pos.x = isServer
        ? side * (COURT_HALF_LENGTH + 0.55)
        : p.profile.preferredRole === 'attacker'
          ? side * 2.7
          : side * 5.2;
      p.pos.y = 0;
      p.pos.z = isServer ? (side < 0 ? -1.8 : 1.8) : p.profile.preferredRole === 'attacker' ? -1.5 : 1.5;
      p.vel = { x: 0, y: 0, z: 0 };
      p.isGrounded = true;
      p.isDiving = false;
      p.pose = p.isExhausted ? 'exhausted' : 'idle';
      p.poseTimer = 0;
      p.actionLockTimer = 0;
      p.landingTimer = 0;
      p.cooldownTimer = 0;
      p.serveTossed = false;
      p.serveTimer = 0;
      p.readTimer = 0;
      p.readErrX = 0;
      p.readErrZ = 0;
      p.lastReadSignature = '';
      p.lastBlockSig = '';
      p.shouldBlockThisAttack = false;
      p.facingYaw = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      if (p.isExhausted && p.energy >= 80) {
        p.isExhausted = false;
        p.pose = 'idle';
      }
    }

    const server = this.players.find((p) => p.profile.id === serverId)!;
    this.ball.pos = {
      x: server.pos.x - (server.profile.team === 'A' ? -0.35 : 0.35),
      y: 1.25,
      z: server.pos.z,
    };
    this.ball.vel = { x: 0, y: 0, z: 0 };
    this.ball.spin = { x: 0, y: 0, z: 0 };
    this.ball.inPlay = false;
    this.ball.hasBounced = false;
    this.ball.isSpikeActive = false;
    this.ball.speedKmh = 0;
    this.ball.hitCountThisRally = 0;
    this.ball.lastTouchTeam = null;
    this.ball.lastActionType = 'none';
    this.emitHud();
  }

  private awardPoint(winner: TeamId, reason: string, fromFloorImpact = false): void {
    if (this.phase === 'point_end' || this.phase === 'set_end' || this.phase === 'match_end') {
      return;
    }

    // Keep ball.inPlay = true so post-impact floor bounces & net drops animate realistically!
    this.ball.isSpikeActive = false;

    if (winner === 'A') this.scoreA++;
    else this.scoreB++;

    // Service rotation on side-out
    if (this.servingTeam !== winner) {
      this.servingTeam = winner;
      if (winner === 'A') this.serveIdxA = (this.serveIdxA + 1) % 2;
      else this.serveIdxB = (this.serveIdxB + 1) % 2;
    }

    // Trigger 3D spectator cheering wave!
    this.cheerTeam = winner;
    this.cheerTimer = 2.1;

    // Stamina-scaled recovery for ALL 4 AIs after each point (10% to 18% based on individual stamina stat)
    for (const p of this.players) {
      const stamNorm = statNorm(p.profile.stats.stamina);
      const pointBonus = 10.0 + stamNorm * 8.0; // 10% (at min stam 1) to 18% (at max stam 90)
      p.energy = Math.min(100, p.energy + pointBonus);
      if (p.isExhausted && p.energy >= 28) {
        p.isExhausted = false;
        p.pose = 'idle';
      }
    }

    // Celebrate pose for scoring team (unless collapsed exhausted)
    for (const p of this.players) {
      if (p.profile.team === winner && p.isGrounded && !p.isExhausted) {
        p.pose = 'celebrate';
        p.poseTimer = 1.3;
      }
    }

    // Record the exact final impact frame before capturing highlight so replay shows the contact!
    this.replay.recordFrame(
      this.elapsed,
      this.ball,
      this.players,
      this.netRippleAmp,
      this.netRippleZ
    );

    const scoreStr = `${this.scoreA} - ${this.scoreB}`;
    // Compute exact speed of the scoring/final play (never pull an unrelated earlier hit from the rally!)
    const isDirectWinnerPlay =
      this.lastHeroStrikeTeam === winner &&
      this.lastHeroStrikeKmh > 0 &&
      (reason.includes('Đập') ||
        reason.includes('Chắn') ||
        reason.includes('Ace') ||
        reason === 'Bóng chạm sân');

    const scoringShotSpeed = isDirectWinnerPlay
      ? this.lastHeroStrikeKmh
      : this.ball.lastTouchTeam && this.lastShotSpeedByTeam[this.ball.lastTouchTeam] > 0
        ? this.lastShotSpeedByTeam[this.ball.lastTouchTeam]
        : this.lastShotSpeedByTeam[winner] || this.ball.speedKmh;

    const clipSpeed = Math.round(scoringShotSpeed);
    const clipReason =
      isDirectWinnerPlay && clipSpeed > 65 ? this.lastHighlightReason : reason;

    const clip = this.replay.captureHighlight(
      winner,
      clipReason,
      clipSpeed,
      scoreStr
    );

    // Check Set Win using active MatchRulesConfig (Quick 8/12 vs Tournament 15/21)
    const isTiebreakSet = this.setNumber >= 3;
    const ptsToWin = isTiebreakSet
      ? this.matchRules.tiebreakPoints
      : this.matchRules.pointsToWinSet;
    const maxCap = isTiebreakSet ? this.matchRules.tiebreakCap : this.matchRules.maxSetCap;

    const setWonA =
      (this.scoreA >= ptsToWin && this.scoreA - this.scoreB >= 2) ||
      this.scoreA >= maxCap;
    const setWonB =
      (this.scoreB >= ptsToWin && this.scoreB - this.scoreA >= 2) ||
      this.scoreB >= maxCap;

    const whistleDelay = fromFloorImpact ? 0.24 : 0;
    const cheerDelay = fromFloorImpact ? 0.28 : 0;
    const teamAName = this.teamMetaA.name;
    const teamBName = this.teamMetaB.name;

    if (setWonA || setWonB) {
      const setWinner: TeamId = setWonA ? 'A' : 'B';
      if (setWinner === 'A') this.setsWonA++;
      else this.setsWonB++;

      this.setHistory.push({
        setNumber: this.setNumber,
        scoreA: this.scoreA,
        scoreB: this.scoreB,
        winner: setWinner,
      });

      this.audio.playWhistle('set_win', whistleDelay);
      const isMatchFinal =
        this.setsWonA >= this.matchRules.setsToWin ||
        this.setsWonB >= this.matchRules.setsToWin ||
        (this.setNumber === 2 && this.setsWonA !== this.setsWonB);
      this.audio.playTeamFanCheer(setWinner, isMatchFinal ? 'match_win' : 'set_win', cheerDelay);

      if (isMatchFinal) {
        this.winnerTeam = this.setsWonA > this.setsWonB ? 'A' : 'B';
        this.phase = 'match_end';
        this.phaseTimer = 5.5;
        this.eventBanner = `${this.winnerTeam === 'A' ? teamAName : teamBName} thắng chung cuộc!`;
        this.onMatchComplete?.(this.winnerTeam, [...this.setHistory]);
      } else {
        this.phase = 'set_end';
        this.phaseTimer = 2.6;
        this.eventBanner = `Hiệp ${this.setNumber} thuộc về ${setWinner === 'A' ? teamAName : teamBName}!`;
      }
    } else {
      this.phase = 'point_end';
      this.phaseTimer = 1.55;
      this.eventBanner = `${reason} · +1 ${winner === 'A' ? teamAName : teamBName}`;
      this.audio.playWhistle('point', whistleDelay);
      const isImpressive =
        clipSpeed >= 76 ||
        reason.includes('Đập') ||
        reason.includes('Chắn') ||
        reason.includes('Ace');
      this.audio.playTeamFanCheer(winner, isImpressive ? 'impressive' : 'normal', cheerDelay);

      // Auto-trigger brief slow-mo replay on monster spikes (>= 88 km/h) in Quick mode!
      if (clip && clipSpeed >= 88 && !this.replay.isPlaying) {
        this.replay.startReplay(clip.id);
      }
    }

    this.emitHud();
  }

  private handlePhysicsEvent = (evt: PhysicsEvent): void => {
    const evtPanX = Math.max(-0.72, Math.min(0.72, evt.pos.x / 8.5));

    // Subsequent floor bounces & net touches AFTER point already ended: animate/sound realistically without re-scoring
    if (this.phase === 'point_end' || this.phase === 'set_end' || this.phase === 'match_end') {
      if (evt.type === 'floor_hit') {
        if (evt.impactSpeed > 1.15) {
          this.audio.playFloorBounce(evt.impactSpeed, false, evtPanX, false);
        }
        if (evt.impactSpeed > 4.2) {
          this.vfx.spawnCourtDust(evt.pos.x, evt.pos.z, 7);
        }
      } else if (evt.type === 'net_mesh' || evt.type === 'net_tape_rebound' || evt.type === 'net_tape_cross') {
        this.audio.playNetHit(evt.impactSpeed / 16, evt.type !== 'net_mesh', evtPanX);
        this.court.triggerNetRipple(evt.pos.z, evt.impactSpeed);
      }
      return;
    }

    // Safety: if serve toss accidentally hits floor during serving phase, fault & continue match
    if (this.phase === 'serving' && evt.type === 'floor_hit') {
      this.ball.hasBounced = true;
      this.audio.playFloorBounce(evt.impactSpeed, false, evtPanX, false);
      const winner: TeamId = this.servingTeam === 'A' ? 'B' : 'A';
      this.awardPoint(winner, 'Lỗi phát bóng', true);
      return;
    }

    if (this.phase !== 'rally') return;

    if (evt.type === 'net_tape_cross') {
      this.audio.playNetHit(evt.impactSpeed / 15, true, evtPanX);
      this.netRippleAmp = Math.min(0.18, evt.impactSpeed * 0.012);
      this.netRippleZ = evt.pos.z;
      this.court.triggerNetRipple(evt.pos.z, evt.impactSpeed);
      return;
    }

    if (evt.type === 'net_mesh' || evt.type === 'net_tape_rebound') {
      this.audio.playNetHit(evt.impactSpeed / 14, evt.type !== 'net_mesh', evtPanX);
      this.netRippleAmp = Math.min(0.18, evt.impactSpeed * 0.012);
      this.netRippleZ = evt.pos.z;
      this.court.triggerNetRipple(evt.pos.z, evt.impactSpeed);

      const faultTeam = this.ball.lastTouchTeam || this.servingTeam;
      const activeTouches = this.ball.lastTouchTeam === 'A' ? this.touchesA : this.touchesB;
      const isServeFault = this.ball.lastActionType === 'serve';

      if (isServeFault || activeTouches >= MAX_TOUCHES_PER_SIDE) {
        const winner: TeamId = faultTeam === 'A' ? 'B' : 'A';
        this.awardPoint(winner, isServeFault ? 'Phát bóng chạm lưới' : 'Lỗi bóng chạm lưới');
      }
      return;
    }

    if (evt.type === 'antenna_fault') {
      this.audio.playNetHit(1.0, true, evtPanX);
      const faultTeam = this.ball.lastTouchTeam || this.servingTeam;
      const winner: TeamId = faultTeam === 'A' ? 'B' : 'A';
      this.awardPoint(winner, 'Lỗi chạm ăng-ten');
      return;
    }

    if (evt.type === 'post_fault') {
      this.audio.playNetHit(1.0, true, evtPanX);
      const faultTeam = this.ball.lastTouchTeam || this.servingTeam;
      const winner: TeamId = faultTeam === 'A' ? 'B' : 'A';
      this.awardPoint(winner, 'Lỗi chạm cột lưới');
      return;
    }

    if (evt.type === 'under_net') {
      const faultTeam = this.ball.lastTouchTeam || this.servingTeam;
      const winner: TeamId = faultTeam === 'A' ? 'B' : 'A';
      this.awardPoint(winner, 'Bóng chui dưới lưới');
      return;
    }

    if (evt.type === 'floor_hit') {
      this.ball.hasBounced = true;
      const inBounds = isPointInCourt(evt.pos.x, evt.pos.z);
      const trueImpactSpeed = evt.impactSpeed;
      const isMonsterPowerSlam =
        inBounds &&
        this.ball.lastActionType === 'spike' &&
        this.ball.isSpikeActive &&
        this.ball.lastStrikePowerStat >= 62 &&
        trueImpactSpeed >= 22.8;

      this.audio.playFloorBounce(trueImpactSpeed, isMonsterPowerSlam, evtPanX, true);

      if (isMonsterPowerSlam) {
        this.vfx.spawnSpikeImpact(evt.pos.x, 0.16, evt.pos.z, 98);
        this.vfx.spawnCourtDust(evt.pos.x, evt.pos.z, 26);
        this.cameraShake = 0.28;
      } else if (evt.impactSpeed > 3.0) {
        this.vfx.spawnCourtDust(evt.pos.x, evt.pos.z, 12);
      }

      if (inBounds) {
        const winner: TeamId = evt.pos.x < 0 ? 'B' : 'A';
        const isAce =
          this.ball.lastActionType === 'serve' && this.touchesA + this.touchesB === 0;
        const reason = isAce
          ? 'Ace Giao Bóng!'
          : isMonsterPowerSlam
            ? 'Đập Bóng Sấm Sét!'
            : this.ball.lastActionType === 'spike'
              ? 'Đập bóng ghi điểm!'
              : this.ball.lastActionType === 'block'
                ? 'Chắn bóng ghi điểm!'
                : 'Bóng chạm sân';
        this.awardPoint(winner, reason, true);
      } else {
        const lastTeam = this.ball.lastTouchTeam || this.servingTeam;
        const winner: TeamId = lastTeam === 'A' ? 'B' : 'A';
        this.awardPoint(winner, 'Bóng ra ngoài', true);
      }
    }
  };

  private stepSimulation(dt: number): void {
    if (this.isPaused) return;

    // If playing back a highlight replay
    if (this.replay.isPlaying) {
      const rep = this.replay.stepReplay(dt);
      if (rep) {
        const f = rep.frame;
        this.court.ballMesh.position.set(f.ballPos.x, f.ballPos.y, f.ballPos.z);
        this.ball.pos = { ...f.ballPos };
        this.ball.speedKmh = f.speedKmh;
        this.ball.isSpikeActive = f.isSpikeActive;

        this.vfx.pushTrail(
          f.ballPos.x,
          f.ballPos.y,
          f.ballPos.z,
          f.speedKmh,
          f.isSpikeActive
        );

        for (const rp of f.players) {
          const rig = this.rigs.get(rp.id);
          const runtime = this.players.find((p) => p.profile.id === rp.id);
          if (rig && runtime) {
            rig.root.position.set(rp.x, rp.y, rp.z);
            const horiz = Math.hypot(f.ballPos.x - rp.x, f.ballPos.z - rp.z);
            updateCharacterPose(
              rig,
              rp.pose,
              rp.poseTimer,
              rp.animPhase,
              rp.y <= 0.02,
              runtime.profile.height,
              rp.y,
              rp.yaw,
              f.ballPos.y,
              horiz,
              rp.landingTimer ?? 0,
              rp.horizSpeed ?? 0,
              rp.velY ?? 0,
              dt * this.replay.playbackSpeed
            );
          }
        }
        this.updateBallShadow(f.ballPos.x, f.ballPos.y, f.ballPos.z);
      } else {
        this.vfx.clearTrail();
      }
      this.vfx.update(dt);
      this.court.updateNetRipple(dt);
      this.court.updateSpectators(this.elapsed, this.cheerTeam, Math.min(1, this.cheerTimer));
      return;
    }

    const scaledDt = dt * this.simSpeed;
    this.elapsed += scaledDt;
    if (this.cheerTimer > 0) {
      this.cheerTimer = Math.max(0, this.cheerTimer - dt);
    }
    this.court.updateSpectators(this.elapsed, this.cheerTeam, Math.min(1, this.cheerTimer));

    if (this.phase === 'rally') {
      this.matchTimeSec += scaledDt;
    }

    // Phase Transitions
    if (this.phase === 'pre_serve') {
      this.phaseTimer -= scaledDt;
      if (this.phaseTimer <= 0) {
        this.phase = 'serving';
        this.eventBanner = null;
      }
    } else if (this.phase === 'point_end') {
      this.phaseTimer -= scaledDt;
      if (this.phaseTimer <= 0) {
        this.prepareNextRally(null);
      }
    } else if (this.phase === 'set_end') {
      this.phaseTimer -= scaledDt;
      if (this.phaseTimer <= 0) {
        this.setNumber++;
        this.scoreA = 0;
        this.scoreB = 0;

        // Inter-set rest recovery: strong stamina boost (+40%, min 85%) and clear exhaustion
        for (const p of this.players) {
          p.energy = Math.min(100, Math.max(85, p.energy + 40));
          p.isExhausted = false;
          p.pose = 'idle';
        }

        // Alternate opening serve across sets (Set 2 opposite of Set 1, Set 3 coin-toss)
        this.servingTeam =
          this.setNumber === 2
            ? this.firstServerSet1 === 'A'
              ? 'B'
              : 'A'
            : Math.random() < 0.5
              ? 'A'
              : 'B';
        const label =
          this.setNumber === 3 ? 'Hiệp Quyết Thắng (Tie-break)!' : `Bắt đầu Hiệp ${this.setNumber}!`;
        this.prepareNextRally(label);
      }
    }

    // Blackboard for Behavior Trees
    const serverId = this.getActiveServerId();
    const bb: MatchBlackboard = {
      ball: this.ball,
      players: this.players,
      phase: this.phase,
      servingTeam: this.servingTeam,
      serverId,
      touchesA: this.touchesA,
      touchesB: this.touchesB,
      lastHitterId: this.lastHitterId,
      dt: scaledDt,
      elapsed: this.elapsed,
      onBallStrike: (player, action: BallActionType, speedKmh, contactY, hardDeflect = false) => {
        if (player.profile.team === 'A') {
          this.touchesB = 0;
          bb.touchesB = 0;
        } else {
          this.touchesA = 0;
          bb.touchesA = 0;
        }
        this.touchesA = bb.touchesA;
        this.touchesB = bb.touchesB;
        this.lastHitterId = bb.lastHitterId;

        if (speedKmh > this.peakSpeedThisRally) this.peakSpeedThisRally = speedKmh;
        if (speedKmh > this.peakSpeedMatch) this.peakSpeedMatch = speedKmh;
        this.ball.speedKmh = speedKmh;
        this.lastShotSpeedByTeam[player.profile.team] = speedKmh;

        const panX = Math.max(-0.72, Math.min(0.72, this.ball.pos.x / 8.5));

        if ((action === 'spike' && this.ball.isSpikeActive) || (action === 'serve' && speedKmh > 68)) {
          this.lastHeroStrikeKmh = speedKmh;
          this.lastHeroStrikeTeam = player.profile.team;
          this.audio.playSpike(speedKmh, panX);
          this.vfx.spawnSpikeImpact(this.ball.pos.x, contactY, this.ball.pos.z, speedKmh);
          this.lastHighlightReason =
            action === 'serve' ? 'Ace Nhảy Phát Bóng' : `${player.profile.shortName} Đập Bóng`;
          if (speedKmh > 78) {
            this.cameraShake = Math.min(0.22, (speedKmh - 75) * 0.005);
            this.audio.playCrowdOoh();
          }
        } else if (action === 'block') {
          this.lastHeroStrikeKmh = speedKmh;
          this.lastHeroStrikeTeam = player.profile.team;
          this.audio.playBlock(panX);
          this.vfx.spawnSpikeImpact(this.ball.pos.x, contactY, this.ball.pos.z, 75);
          this.lastHighlightReason = `${player.profile.shortName} Chắn Lưới`;
          this.audio.playCrowdOoh();
        } else if (action === 'serve') {
          this.lastHeroStrikeKmh = speedKmh;
          this.lastHeroStrikeTeam = player.profile.team;
          this.audio.playSet(panX);
        } else if (action === 'set' || action === 'spike') {
          if (action === 'spike') {
            this.lastHeroStrikeKmh = speedKmh;
            this.lastHeroStrikeTeam = player.profile.team;
            this.lastHighlightReason = `${player.profile.shortName} Bỏ Nhỏ`;
          }
          this.audio.playSet(panX);
        } else {
          this.audio.playBump(hardDeflect, panX);
          if (hardDeflect) this.audio.playCrowdOoh();
        }

        const activeTouches = player.profile.team === 'A' ? bb.touchesA : bb.touchesB;
        if (activeTouches > MAX_TOUCHES_PER_SIDE) {
          const winner: TeamId = player.profile.team === 'A' ? 'B' : 'A';
          this.awardPoint(winner, 'Lỗi chạm bóng quá 3 lần');
        }
      },
      onDiveStart: (player) => {
        const panX = Math.max(-0.72, Math.min(0.72, player.pos.x / 8.5));
        this.audio.playDiveSlide(panX);
        this.audio.playCrowdOoh();
        this.vfx.spawnCourtDust(player.pos.x, player.pos.z, 14);
      },
      onJumpStart: (player) => {
        this.vfx.spawnCourtDust(player.pos.x, player.pos.z, 7);
      },
    };

    // Update 4 AI Athletes
    for (const p of this.players) {
      tickPlayerAI(p, bb);
      const rig = this.rigs.get(p.profile.id);
      if (rig) {
        rig.root.position.set(p.pos.x, p.pos.y, p.pos.z);
        const horiz = Math.hypot(this.ball.pos.x - p.pos.x, this.ball.pos.z - p.pos.z);
        updateCharacterPose(
          rig,
          p.pose,
          p.poseTimer,
          p.animPhase,
          p.isGrounded,
          p.profile.height,
          p.pos.y,
          p.facingYaw,
          this.ball.pos.y,
          horiz,
          p.landingTimer,
          Math.hypot(p.vel.x, p.vel.z),
          p.vel.y,
          scaledDt
        );
      }
    }

    // Sync AI touch counts & serve-to-rally transition BEFORE stepBallPhysics
    this.touchesA = bb.touchesA;
    this.touchesB = bb.touchesB;
    this.lastHitterId = bb.lastHitterId;
    if (this.phase === 'serving' && bb.phase === 'rally') {
      this.phase = 'rally';
    }

    // Update Ball Physics (handlePhysicsEvent may transition phase to point_end/set_end/match_end)
    stepBallPhysics(this.ball, scaledDt, this.elapsed, this.handlePhysicsEvent);

    // Update Ball 3D Mesh + Spin rotation
    this.court.ballMesh.position.set(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z);
    if (this.ball.inPlay) {
      this.court.ballMesh.rotation.z += this.ball.spin.z * scaledDt * 0.45;
      this.court.ballMesh.rotation.x += this.ball.vel.z * scaledDt * 1.4;
      this.court.ballMesh.rotation.y += this.ball.vel.x * scaledDt * 1.1;
    }

    this.updateBallShadow(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z);
    this.vfx.pushTrail(
      this.ball.pos.x,
      this.ball.pos.y,
      this.ball.pos.z,
      this.ball.speedKmh,
      this.ball.isSpikeActive
    );
    this.vfx.update(scaledDt);
    this.court.updateNetRipple(scaledDt);
    this.netRippleAmp *= Math.exp(-4.8 * scaledDt);

    // Record frame for Highlight Replay during active rally/serving
    if (this.phase === 'rally' || this.phase === 'serving') {
      this.replay.recordFrame(
        this.elapsed,
        this.ball,
        this.players,
        this.netRippleAmp,
        this.netRippleZ
      );
    }
  }

  private updateBallShadow(bx: number, by: number, bz: number): void {
    this.court.ballShadow.position.set(bx, 0.016, bz);
    const scale = Math.max(0.45, 1.25 - by * 0.14);
    this.court.ballShadow.scale.setScalar(scale);
    (this.court.ballShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(
      0.14,
      0.46 - by * 0.055
    );
  }

  private updateCamera(dt: number): void {
    if (this.cameraMode === 'free' && !this.replay.isPlaying) {
      this.controls.update();
      return;
    }

    const aspect = this.camera.aspect;
    const isPortrait = aspect < 0.95; // Honor X50 portrait optimization!

    if (this.replay.isPlaying) {
      // Dynamic cinematic close-up tracking ball in replay!
      _camTargetPos.set(
        THREE.MathUtils.clamp(this.ball.pos.x * 0.55, -6, 6),
        3.4 + this.ball.pos.y * 0.35,
        isPortrait ? 8.8 : 6.4
      );
      _camTargetLook.set(this.ball.pos.x, Math.max(1.0, this.ball.pos.y * 0.7), this.ball.pos.z);
    } else if (this.cameraMode === 'broadcast') {
      const zDist = isPortrait ? 17.5 : 12.6;
      const yHeight = isPortrait ? 7.4 : 5.6;
      _camTargetPos.set(this.ball.pos.x * 0.16, yHeight, zDist);
      _camTargetLook.set(this.ball.pos.x * 0.25, 1.35, 0);
    } else if (this.cameraMode === 'ball') {
      const followX = THREE.MathUtils.clamp(this.ball.pos.x * 0.72, -6.8, 6.8);
      const zDist = isPortrait ? 11.2 : 8.2;
      _camTargetPos.set(followX, 3.8 + this.ball.pos.y * 0.25, zDist);
      _camTargetLook.set(this.ball.pos.x, Math.max(1.1, this.ball.pos.y * 0.65), this.ball.pos.z * 0.5);
    } else if (this.cameraMode === 'tactical') {
      _camTargetPos.set(0, isPortrait ? 18.0 : 14.0, isPortrait ? 10.5 : 7.8);
      _camTargetLook.set(0, 0.5, 0);
    } else if (this.cameraMode === 'court_end') {
      _camTargetPos.set(isPortrait ? -15.5 : -12.8, 3.6, 0.4);
      _camTargetLook.set(1.5, 1.6, this.ball.pos.z * 0.35);
    }

    // Apply subtle spike impact camera shake
    if (this.cameraShake > 0.002) {
      _camTargetPos.x += (Math.random() - 0.5) * this.cameraShake;
      _camTargetPos.y += (Math.random() - 0.5) * this.cameraShake;
      this.cameraShake *= Math.exp(-10 * dt);
    }

    const dampK = 1 - Math.exp(-5.5 * dt);
    this.camera.position.lerp(_camTargetPos, dampK);
    _curCamLook.lerp(_camTargetLook, dampK);
    this.camera.lookAt(_curCamLook);
  }

  private emitHud(): void {
    this.onHudUpdate({
      setNumber: this.setNumber,
      setsWonA: this.setsWonA,
      setsWonB: this.setsWonB,
      scoreA: this.scoreA,
      scoreB: this.scoreB,
      setHistory: [...this.setHistory],
      matchTimeSec: this.matchTimeSec,
      ballSpeedKmh: Math.round(this.ball.speedKmh),
      peakSpeedKmh: Math.round(this.peakSpeedMatch),
      servingTeam: this.servingTeam,
      touchesA: this.touchesA,
      touchesB: this.touchesB,
      phase: this.phase,
      eventBanner: this.eventBanner,
      winnerTeam: this.winnerTeam,
      isReplaying: this.replay.isPlaying,
      replayProgress:
        this.replay.activeClip && this.replay.activeClip.frames.length > 1
          ? this.replay.playheadIndex / (this.replay.activeClip.frames.length - 1)
          : 0,
      replaySpeed: this.replay.playbackSpeed,
      activeReplayLabel: this.replay.activeClip?.label || null,
      activeReplayPeakKmh: this.replay.activeClip
        ? Math.round(this.replay.activeClip.peakSpeedKmh)
        : null,
      replayClips: this.replay.clips.map((c) => ({
        id: c.id,
        label: c.label,
        peakSpeedKmh: Math.round(c.peakSpeedKmh),
        scorerTeam: c.scorerTeam,
        scoreLabel: c.scoreLabel,
      })),
      cameraMode: this.cameraMode,
      isPaused: this.isPaused,
      simSpeed: this.simSpeed,
      isMuted: this.audio.muted,
      players: this.players.map((p) => ({
        id: p.profile.id,
        shortName: p.profile.shortName,
        number: p.profile.number,
        team: p.profile.team,
        energy: Math.round(p.energy),
        isExhausted: p.isExhausted,
        lastBehavior: p.lastBehavior,
        stats: p.profile.stats,
        tierName: p.profile.tierName,
      })),
      teamMetaA: { ...this.teamMetaA },
      teamMetaB: { ...this.teamMetaB },
      matchRules: { ...this.matchRules },
    });
  }

  private emitBallScreenPosition(): void {
    if (!this.onBallTrackerUpdate) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w <= 0 || h <= 0) return;

    const showBall = this.ball.inPlay || this.replay.isPlaying;
    if (!showBall) {
      this.onBallTrackerUpdate({
        x: 0,
        y: 0,
        visible: false,
        speedKmh: 0,
        isSpikeActive: false,
        isReplaying: false,
      });
      return;
    }

    _ballProjVec.set(this.ball.pos.x, this.ball.pos.y + 0.34, this.ball.pos.z);
    _ballProjVec.project(this.camera);

    const screenX = (_ballProjVec.x * 0.5 + 0.5) * w;
    const screenY = (-_ballProjVec.y * 0.5 + 0.5) * h;
    const inFront = _ballProjVec.z >= -1 && _ballProjVec.z <= 1;
    const visible =
      inFront &&
      screenX >= 14 &&
      screenX <= w - 14 &&
      screenY >= 24 &&
      screenY <= h - 24;

    this.onBallTrackerUpdate({
      x: screenX,
      y: screenY,
      visible,
      speedKmh: Math.round(this.ball.speedKmh),
      isSpikeActive: this.ball.isSpikeActive,
      isReplaying: this.replay.isPlaying,
    });
  }

  private startLoop(): void {
    const fixedStep = 1 / 60;

    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.isDisposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (this.isDisposed) return;
      const now = performance.now();
      const rawDt = Math.min(0.08, (now - this.lastTime) / 1000);
      this.lastTime = now;

      this.accumulator += rawDt;
      let steps = 0;
      while (this.accumulator >= fixedStep && steps < 4) {
        this.stepSimulation(fixedStep);
        this.accumulator -= fixedStep;
        steps++;
      }

      this.updateCamera(rawDt);
      this.renderer.render(this.scene, this.camera);
      this.emitBallScreenPosition();

      this.hudTimer += rawDt;
      if (this.hudTimer >= 0.08) {
        this.hudTimer = 0;
        this.emitHud();
      }

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth;
    const h = Math.max(1, this.container.clientHeight);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1 ? 58 : 44; // Adaptive FOV for Honor X50 portrait vs landscape!
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  public dispose(): void {
    this.isDisposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.controls.dispose();
    this.court.dispose();
    this.vfx.dispose();
    this.rigs.forEach((rig) => rig.dispose());
    this.envTexture.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
