import * as THREE from 'three';
import {
  ANTENNA_TOP,
  BALL_RADIUS,
  COURT_HALF_LENGTH,
  COURT_HALF_WIDTH,
  LINE_WIDTH,
  NET_BAND_HEIGHT,
  NET_BOTTOM,
  NET_HEIGHT,
  POST_Z,
} from './constants';
import { TeamId } from '../types/game';

interface SpectatorData {
  baseX: number;
  baseY: number;
  baseZ: number;
  team: TeamId;
  phase: number;
  scale: number;
}

export interface CourtObjects {
  ballMesh: THREE.Mesh;
  ballShadow: THREE.Mesh;
  triggerNetRipple: (zHit: number, strength: number) => void;
  updateNetRipple: (dt: number) => void;
  updateSpectators: (elapsed: number, cheerTeam: TeamId | null, cheerIntensity: number) => void;
  dispose: () => void;
}

function createCourtSurfaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1b4d7a';
  ctx.fillRect(0, 0, 1024, 512);

  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 1024;
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.035)';
    ctx.fillRect(x, y, 2, 2);
  }

  const mapX = (mx: number) => ((mx + 12) / 24) * 1024;
  const mapZ = (mz: number) => ((mz + 7) / 14) * 512;

  const cx0 = mapX(-COURT_HALF_LENGTH);
  const cz0 = mapZ(-COURT_HALF_WIDTH);
  const cw = mapX(COURT_HALF_LENGTH) - cx0;
  const ch = mapZ(COURT_HALF_WIDTH) - cz0;

  ctx.fillStyle = '#d96b38';
  ctx.fillRect(cx0, cz0, cw, ch);

  const grad = ctx.createLinearGradient(cx0, 0, cx0 + cw, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0.04)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0.05)');
  grad.addColorStop(1, 'rgba(255,255,255,0.04)');
  ctx.fillStyle = grad;
  ctx.fillRect(cx0, cz0, cw, ch);

  ctx.strokeStyle = '#f8fafc';
  const linePx = (LINE_WIDTH / 24) * 1024 + 2;
  ctx.lineWidth = linePx;
  ctx.strokeRect(cx0, cz0, cw, ch);

  ctx.beginPath();
  ctx.moveTo(mapX(0), cz0);
  ctx.lineTo(mapX(0), cz0 + ch);
  ctx.stroke();

  ctx.save();
  ctx.setLineDash([8, 8]);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.35)';
  ctx.beginPath();
  ctx.moveTo(mapX(-3), cz0);
  ctx.lineTo(mapX(-3), cz0 + ch);
  ctx.moveTo(mapX(3), cz0);
  ctx.lineTo(mapX(3), cz0 + ch);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNetMeshTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 128);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
  ctx.lineWidth = 2.5;
  const step = 16;
  for (let x = 0; x <= 512; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }
  for (let y = 0; y <= 128; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

function createVolleyballTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = '#1d4ed8';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 128, 0);
    ctx.bezierCurveTo(i * 128 + 60, 80, i * 128 + 20, 175, i * 128 + 85, 256);
    ctx.lineTo(i * 128 + 128, 256);
    ctx.bezierCurveTo(i * 128 + 64, 175, i * 128 + 104, 80, i * 128 + 44, 0);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 128 + 44, 0);
    ctx.bezierCurveTo(i * 128 + 104, 80, i * 128 + 64, 175, i * 128 + 128, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAntennaTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const stripes = 16;
  const sh = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#ef4444' : '#f8fafc';
    ctx.fillRect(0, i * sh, 16, sh);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildVolleyballArena(
  scene: THREE.Scene,
  maxAnisotropy: number
): CourtObjects {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // 1. Extended Stadium Floor
  const outerFloorGeo = track(new THREE.PlaneGeometry(140, 140));
  const outerFloorMat = track(
    new THREE.MeshStandardMaterial({
      color: '#101929',
      roughness: 0.9,
      metalness: 0.05,
    })
  );
  const outerFloor = new THREE.Mesh(outerFloorGeo, outerFloorMat);
  outerFloor.rotation.x = -Math.PI / 2;
  outerFloor.position.y = -0.02;
  outerFloor.receiveShadow = true;
  scene.add(outerFloor);

  const courtTex = track(createCourtSurfaceTexture());
  courtTex.anisotropy = maxAnisotropy;
  const courtGeo = track(new THREE.PlaneGeometry(24, 14));
  const courtMat = track(
    new THREE.MeshStandardMaterial({
      map: courtTex,
      roughness: 0.62,
      metalness: 0.04,
    })
  );
  const courtMesh = new THREE.Mesh(courtGeo, courtMat);
  courtMesh.rotation.x = -Math.PI / 2;
  courtMesh.receiveShadow = true;
  scene.add(courtMesh);

  // 2. Perimeter LED Advertising Boards & Spectator Stands
  const barrierMat = track(
    new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.55,
      metalness: 0.25,
    })
  );
  const trimAccentMat = track(
    new THREE.MeshStandardMaterial({
      color: '#0284c7',
      emissive: '#0369a1',
      emissiveIntensity: 0.35,
      roughness: 0.35,
      metalness: 0.3,
    })
  );

  const spectators: SpectatorData[] = [];
  for (const zSign of [-1, 1]) {
    const board = new THREE.Mesh(track(new THREE.BoxGeometry(24, 0.72, 0.25)), barrierMat);
    board.position.set(0, 0.36, zSign * 7.4);
    board.receiveShadow = true;
    scene.add(board);

    const ledStrip = new THREE.Mesh(track(new THREE.BoxGeometry(23.8, 0.08, 0.28)), trimAccentMat);
    ledStrip.position.set(0, 0.62, zSign * 7.4);
    scene.add(ledStrip);

    // 3-tier stadium bleachers + 3D spectator seat coordinates
    for (let tier = 0; tier < 3; tier++) {
      const benchY = 0.5 + tier * 0.62;
      const benchZ = zSign * (9.0 + tier * 1.25);
      const bench = new THREE.Mesh(track(new THREE.BoxGeometry(26, 0.45, 1.15)), barrierMat);
      bench.position.set(0, benchY, benchZ);
      scene.add(bench);

      // Populate fans along the tier (Team A Blue fans on X < 0, Team B Red/Amber fans on X > 0)
      for (let sx = -11.5; sx <= 11.5; sx += 1.15) {
        if (Math.random() < 0.12) continue; // natural sparse gaps
        const team: TeamId = sx < 0 ? 'A' : 'B';
        spectators.push({
          baseX: sx + (Math.random() - 0.5) * 0.25,
          baseY: benchY + 0.23,
          baseZ: benchZ + (Math.random() - 0.5) * 0.14,
          team,
          phase: Math.random() * Math.PI * 2,
          scale: 0.88 + Math.random() * 0.24,
        });
      }
    }
  }

  // Build InstancedMesh 3D Spectators (Torso + Head) for blazing performance on Honor X50
  const specCount = spectators.length;
  const specTorsoGeo = track(new THREE.CylinderGeometry(0.16, 0.14, 0.54, 8));
  const specTorsoMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.8,
      metalness: 0.05,
    })
  );
  const specHeadGeo = track(new THREE.SphereGeometry(0.13, 10, 8));
  const specHeadMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.65,
      metalness: 0.02,
    })
  );

  const specTorsoInst = new THREE.InstancedMesh(specTorsoGeo, specTorsoMat, specCount);
  const specHeadInst = new THREE.InstancedMesh(specHeadGeo, specHeadMat, specCount);
  specTorsoInst.frustumCulled = false;
  specHeadInst.frustumCulled = false;

  const teamAColors = ['#0284c7', '#38bdf8', '#0ea5e9', '#1d4ed8'];
  const teamBColors = ['#dc2626', '#f97316', '#ef4444', '#fbbf24'];
  const skinTones = ['#f0c4a0', '#dca47c', '#b97b56', '#e8b992'];
  const tmpColor = new THREE.Color();

  for (let i = 0; i < specCount; i++) {
    const s = spectators[i];
    const palette = s.team === 'A' ? teamAColors : teamBColors;
    tmpColor.set(palette[i % palette.length]);
    specTorsoInst.setColorAt(i, tmpColor);

    tmpColor.set(skinTones[i % skinTones.length]);
    specHeadInst.setColorAt(i, tmpColor);
  }
  if (specTorsoInst.instanceColor) specTorsoInst.instanceColor.needsUpdate = true;
  if (specHeadInst.instanceColor) specHeadInst.instanceColor.needsUpdate = true;
  scene.add(specTorsoInst);
  scene.add(specHeadInst);

  // East & West baseline boards
  for (const xSign of [-1, 1]) {
    const board = new THREE.Mesh(track(new THREE.BoxGeometry(0.25, 0.72, 14.8)), barrierMat);
    board.position.set(xSign * 12.2, 0.36, 0);
    scene.add(board);
  }

  // Overhead Arena Light Trusses
  const trussMat = track(
    new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.35,
      metalness: 0.85,
    })
  );
  for (const zPos of [-7.5, 7.5]) {
    const beam = new THREE.Mesh(track(new THREE.BoxGeometry(26, 0.25, 0.25)), trussMat);
    beam.position.set(0, 8.8, zPos);
    scene.add(beam);
  }

  // 3. Net Assembly
  const postMat = track(
    new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.3,
      metalness: 0.8,
    })
  );
  const padMat = track(
    new THREE.MeshStandardMaterial({
      color: '#0284c7',
      roughness: 0.72,
      metalness: 0.05,
    })
  );
  for (const zSign of [-1, 1]) {
    const post = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.055, 0.055, NET_HEIGHT + 0.18, 12)),
      postMat
    );
    post.position.set(0, (NET_HEIGHT + 0.18) / 2, zSign * POST_Z);
    post.castShadow = true;
    scene.add(post);

    const pad = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.095, 0.095, 1.85, 12)),
      padMat
    );
    pad.position.set(0, 0.95, zSign * POST_Z);
    pad.castShadow = true;
    scene.add(pad);
  }

  const refStand = new THREE.Mesh(track(new THREE.BoxGeometry(0.65, 1.45, 0.65)), postMat);
  refStand.position.set(0, 0.725, -POST_Z - 0.52);
  refStand.castShadow = true;
  scene.add(refStand);

  const netWidth = COURT_HALF_WIDTH * 2 + 0.2;
  const netHeight = NET_HEIGHT - NET_BOTTOM;
  const netGeo = track(new THREE.PlaneGeometry(netWidth, netHeight, 28, 8));
  const netTex = track(createNetMeshTexture());
  netTex.anisotropy = maxAnisotropy;
  const netMat = track(
    new THREE.MeshStandardMaterial({
      map: netTex,
      transparent: true,
      alphaTest: 0.15,
      side: THREE.DoubleSide,
      roughness: 0.85,
    })
  );
  const netMesh = new THREE.Mesh(netGeo, netMat);
  netMesh.rotation.y = Math.PI / 2;
  netMesh.position.set(0, NET_BOTTOM + netHeight / 2, 0);
  scene.add(netMesh);

  const tapeMat = track(
    new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.65,
      metalness: 0.02,
    })
  );
  const topTape = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.025, NET_BAND_HEIGHT, POST_Z * 2)),
    tapeMat
  );
  topTape.position.set(0, NET_HEIGHT - NET_BAND_HEIGHT * 0.35, 0);
  topTape.castShadow = true;
  scene.add(topTape);

  const bottomTape = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.02, 0.05, POST_Z * 2)),
    tapeMat
  );
  bottomTape.position.set(0, NET_BOTTOM, 0);
  scene.add(bottomTape);

  const antennaTex = track(createAntennaTexture());
  const antennaMat = track(
    new THREE.MeshStandardMaterial({
      map: antennaTex,
      roughness: 0.4,
      metalness: 0.1,
    })
  );
  const antennaLen = ANTENNA_TOP - NET_BOTTOM;
  for (const zSign of [-1, 1]) {
    const antenna = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.012, 0.012, antennaLen, 8)),
      antennaMat
    );
    antenna.position.set(0, NET_BOTTOM + antennaLen / 2, zSign * COURT_HALF_WIDTH);
    scene.add(antenna);
  }

  // 4. Procedural Volleyball Mesh + Dedicated Ground Target Shadow
  const ballTex = track(createVolleyballTexture());
  ballTex.anisotropy = maxAnisotropy;
  const ballGeo = track(new THREE.SphereGeometry(BALL_RADIUS, 24, 20));
  const ballMat = track(
    new THREE.MeshStandardMaterial({
      map: ballTex,
      roughness: 0.48,
      metalness: 0.04,
    })
  );
  const ballMesh = new THREE.Mesh(ballGeo, ballMat);
  ballMesh.castShadow = true;
  ballMesh.position.set(0, 2.0, 0);
  scene.add(ballMesh);

  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      color: '#000000',
      transparent: true,
      depthWrite: false,
      opacity: 0.4,
    })
  );
  const ballShadow = new THREE.Mesh(track(new THREE.CircleGeometry(BALL_RADIUS * 1.4, 20)), shadowMat);
  ballShadow.rotation.x = -Math.PI / 2;
  ballShadow.position.y = 0.016;
  scene.add(ballShadow);

  const specDummy = new THREE.Object3D();
  const updateSpectators = (elapsed: number, cheerTeam: TeamId | null, cheerIntensity: number) => {
    for (let i = 0; i < specCount; i++) {
      const s = spectators[i];
      const isCheeringFan = cheerTeam === s.team && cheerIntensity > 0.05;
      const bounce = isCheeringFan
        ? Math.abs(Math.sin(elapsed * 12.5 + s.phase)) * 0.34 * cheerIntensity
        : Math.sin(elapsed * 1.8 + s.phase) * 0.025;
      const sway = Math.sin(elapsed * (isCheeringFan ? 9 : 1.4) + s.phase) * (isCheeringFan ? 0.12 : 0.03);

      // Torso
      specDummy.position.set(s.baseX, s.baseY + 0.27 * s.scale + bounce, s.baseZ);
      specDummy.rotation.set(0, s.baseZ > 0 ? Math.PI : 0, sway);
      specDummy.scale.setScalar(s.scale);
      specDummy.updateMatrix();
      specTorsoInst.setMatrixAt(i, specDummy.matrix);

      // Head
      specDummy.position.set(s.baseX, s.baseY + 0.67 * s.scale + bounce, s.baseZ);
      specDummy.rotation.set(0, 0, sway * 0.6);
      specDummy.updateMatrix();
      specHeadInst.setMatrixAt(i, specDummy.matrix);
    }
    specTorsoInst.instanceMatrix.needsUpdate = true;
    specHeadInst.instanceMatrix.needsUpdate = true;
  };
  updateSpectators(0, null, 0);

  // Dynamic Net Ripple State
  const baseNetPos = (netGeo.attributes.position.array as Float32Array).slice();
  let rippleAmp = 0;
  let rippleZ = 0;
  let ripplePhase = 0;

  const triggerNetRipple = (zHit: number, strength: number) => {
    rippleAmp = Math.min(0.18, strength * 0.012);
    rippleZ = zHit;
    ripplePhase = 0;
  };

  const updateNetRipple = (dt: number) => {
    if (rippleAmp < 0.001) {
      if (rippleAmp !== 0) {
        rippleAmp = 0;
        const posAttr = netGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < posAttr.count; i++) {
          posAttr.setZ(i, 0);
        }
        posAttr.needsUpdate = true;
      }
      return;
    }

    ripplePhase += dt * 28.0;
    rippleAmp *= Math.exp(-4.8 * dt);

    const posAttr = netGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const localX = baseNetPos[i * 3];
      const dist = Math.abs(localX - rippleZ);
      const wave = Math.sin(ripplePhase - dist * 1.8) * Math.exp(-dist * 0.55);
      posAttr.setZ(i, wave * rippleAmp);
    }
    posAttr.needsUpdate = true;
  };

  return {
    ballMesh,
    ballShadow,
    triggerNetRipple,
    updateNetRipple,
    updateSpectators,
    dispose: () => {
      specTorsoInst.dispose();
      specHeadInst.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}
