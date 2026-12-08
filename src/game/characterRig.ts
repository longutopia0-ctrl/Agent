import * as THREE from 'three';
import { PlayerProfile, PoseType } from '../types/game';

export interface ArticulatedCharacter {
  root: THREE.Group;
  pelvis: THREE.Group;
  waist: THREE.Group;
  torso: THREE.Group;
  neck: THREE.Group;
  headGroup: THREE.Group;
  clavicleL: THREE.Group;
  armL: THREE.Group;
  forearmL: THREE.Group;
  handL: THREE.Group;
  clavicleR: THREE.Group;
  armR: THREE.Group;
  forearmR: THREE.Group;
  handR: THREE.Group;
  thighL: THREE.Group;
  shinL: THREE.Group;
  footL: THREE.Group;
  thighR: THREE.Group;
  shinR: THREE.Group;
  footR: THREE.Group;
  contactShadow: THREE.Mesh;
  dispose: () => void;
}

function createJerseyTexture(
  primary: string,
  accent: string,
  number: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(0, 172);
  ctx.lineTo(256, 112);
  ctx.lineTo(256, 145);
  ctx.lineTo(0, 205);
  ctx.closePath();
  ctx.fill();

  // Collar trim & side athletic stripes
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 256, 16);
  ctx.fillRect(58, 0, 10, 256);
  ctx.fillRect(188, 0, 10, 256);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 84px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(number), 128, 108);
  ctx.fillText(String(number), 20, 108);
  ctx.fillText(String(number), 236, 108);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.54)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildArticulatedCharacter(
  profile: PlayerProfile,
  maxAnisotropy: number
): ArticulatedCharacter {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const scale = profile.height / 1.85;
  const root = new THREE.Group();

  const shadowTex = track(createContactShadowTexture());
  const shadowGeo = track(new THREE.PlaneGeometry(0.96, 0.96));
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    })
  );
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.014;
  root.add(contactShadow);

  const skinMat = track(
    new THREE.MeshStandardMaterial({
      color: profile.skinColor,
      roughness: 0.62,
      metalness: 0.02,
    })
  );
  const jerseyTex = track(
    createJerseyTexture(profile.jerseyPrimary, profile.jerseyAccent, profile.number)
  );
  jerseyTex.anisotropy = maxAnisotropy;
  const jerseyMat = track(
    new THREE.MeshStandardMaterial({
      map: jerseyTex,
      roughness: 0.85,
      metalness: 0.0,
    })
  );
  const shortsMat = track(
    new THREE.MeshStandardMaterial({
      color: '#111827',
      roughness: 0.8,
      metalness: 0.04,
    })
  );
  const accentMat = track(
    new THREE.MeshStandardMaterial({
      color: profile.jerseyAccent,
      roughness: 0.42,
      metalness: 0.14,
    })
  );
  const hairMat = track(
    new THREE.MeshStandardMaterial({
      color: profile.hairColor,
      roughness: 0.76,
      metalness: 0.05,
    })
  );
  const shoeMat = track(
    new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.4,
      metalness: 0.08,
    })
  );
  const kneePadMat = track(
    new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.7,
      metalness: 0.05,
    })
  );

  // 1. Pelvis (Higher-poly contoured hip & athletic shorts base)
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.94 * scale, 0);
  root.add(pelvis);

  const pelvisMesh = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.155 * scale, 0.168 * scale, 0.14 * scale, 20)),
    shortsMat
  );
  pelvisMesh.scale.set(1.06, 1, 0.72);
  pelvisMesh.castShadow = true;
  pelvis.add(pelvisMesh);

  // 2. Waist / Abdomen Spine Bone
  const waist = new THREE.Group();
  waist.position.set(0, 0.07 * scale, 0);
  pelvis.add(waist);

  const abdomenMesh = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.16 * scale, 0.148 * scale, 0.21 * scale, 20)),
    jerseyMat
  );
  abdomenMesh.position.y = 0.095 * scale;
  abdomenMesh.scale.set(1.05, 1, 0.72);
  abdomenMesh.rotation.y = Math.PI;
  abdomenMesh.castShadow = true;
  waist.add(abdomenMesh);

  // 3. Upper Chest Torso Bone (Athletic V-taper + Shoulder Collar)
  const torso = new THREE.Group();
  torso.position.set(0, 0.18 * scale, 0);
  waist.add(torso);

  const chestGeo = track(
    new THREE.CylinderGeometry(0.195 * scale, 0.16 * scale, 0.30 * scale, 22)
  );
  const chestMesh = new THREE.Mesh(chestGeo, jerseyMat);
  chestMesh.position.y = 0.145 * scale;
  chestMesh.scale.set(1.14, 1, 0.74);
  chestMesh.rotation.y = Math.PI;
  chestMesh.castShadow = true;
  torso.add(chestMesh);

  const collarRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.088 * scale, 0.014 * scale, 10, 20)),
    accentMat
  );
  collarRing.position.set(0, 0.295 * scale, 0.01 * scale);
  collarRing.rotation.x = Math.PI / 2;
  torso.add(collarRing);

  // 4. Articulated Neck + High-Poly Sculpted Head
  const neck = new THREE.Group();
  neck.position.set(0, 0.295 * scale, 0);
  torso.add(neck);

  const neckMesh = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.056 * scale, 0.068 * scale, 0.105 * scale, 16)),
    skinMat
  );
  neckMesh.position.y = 0.048 * scale;
  neck.add(neckMesh);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.095 * scale, 0);
  neck.add(headGroup);

  const headMesh = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.122 * scale, 22, 18)),
    skinMat
  );
  headMesh.position.y = 0.105 * scale;
  headMesh.scale.set(0.91, 1.08, 0.96);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Jaw/chin & subtle nose bridge & ears for athletic silhouette
  const noseMesh = new THREE.Mesh(
    track(new THREE.ConeGeometry(0.022 * scale, 0.048 * scale, 10)),
    skinMat
  );
  noseMesh.position.set(0, 0.102 * scale, 0.118 * scale);
  noseMesh.rotation.x = Math.PI * 0.42;
  headGroup.add(noseMesh);

  for (const eSign of [-1, 1]) {
    const ear = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.024 * scale, 10, 8)),
      skinMat
    );
    ear.scale.set(0.55, 1.15, 0.8);
    ear.position.set(eSign * 0.112 * scale, 0.102 * scale, 0);
    headGroup.add(ear);
  }

  const hairCap = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.128 * scale, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56)),
    hairMat
  );
  hairCap.position.y = 0.112 * scale;
  hairCap.rotation.x = -0.18;
  headGroup.add(hairCap);

  if (profile.hairStyle === 'spiky') {
    for (let i = -2; i <= 2; i++) {
      const spike = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.038 * scale, 0.095 * scale, 10)),
        hairMat
      );
      spike.position.set(i * 0.032 * scale, 0.23 * scale, 0.03 * scale);
      spike.rotation.x = 0.34;
      spike.rotation.z = -i * 0.16;
      headGroup.add(spike);
    }
  } else if (profile.hairStyle === 'ponytail') {
    const tail = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.036 * scale, 0.15 * scale, 8, 12)),
      hairMat
    );
    tail.position.set(0, 0.095 * scale, -0.135 * scale);
    tail.rotation.x = 0.55;
    headGroup.add(tail);
  } else if (profile.hairStyle === 'headband') {
    const band = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.123 * scale, 0.017 * scale, 10, 24)),
      accentMat
    );
    band.position.y = 0.145 * scale;
    band.rotation.x = Math.PI / 2 - 0.15;
    headGroup.add(band);
  }

  if (profile.hasSunglasses) {
    const glassesMat = track(
      new THREE.MeshStandardMaterial({
        color: '#0f172a',
        roughness: 0.1,
        metalness: 0.8,
      })
    );
    const visor = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.185 * scale, 0.044 * scale, 0.048 * scale)),
      glassesMat
    );
    visor.position.set(0, 0.12 * scale, 0.11 * scale);
    headGroup.add(visor);
  }

  // 5. 4-Bone Articulated Arm Chain (Clavicle -> UpperArm -> Forearm -> Sculpted Hand)
  const buildArm = (sideSign: number) => {
    const clavicle = new THREE.Group();
    clavicle.position.set(sideSign * 0.11 * scale, 0.265 * scale, 0);
    torso.add(clavicle);

    const shoulder = new THREE.Group();
    shoulder.position.set(sideSign * 0.125 * scale, -0.015 * scale, 0);
    clavicle.add(shoulder);

    // Deltoid shoulder muscle cap + jersey sleeve trim
    const deltoid = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.056 * scale, 14, 12)),
      jerseyMat
    );
    deltoid.castShadow = true;
    shoulder.add(deltoid);

    const upperArm = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.044 * scale, 0.21 * scale, 8, 14)),
      skinMat
    );
    upperArm.position.y = -0.13 * scale;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.042 * scale, 12, 10)),
      skinMat
    );
    elbow.position.y = -0.255 * scale;
    shoulder.add(elbow);

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.26 * scale, 0);
    shoulder.add(forearm);

    const lowerArm = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.037 * scale, 0.195 * scale, 8, 14)),
      skinMat
    );
    lowerArm.position.y = -0.12 * scale;
    lowerArm.castShadow = true;
    forearm.add(lowerArm);

    const wristBand = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.039 * scale, 0.038 * scale, 0.045 * scale, 14)),
      accentMat
    );
    wristBand.position.y = -0.22 * scale;
    forearm.add(wristBand);

    // Sculpted Articulated Hand (Palm + Fingers + Thumb)
    const hand = new THREE.Group();
    hand.position.set(0, -0.25 * scale, 0);
    forearm.add(hand);

    const palm = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.068 * scale, 0.062 * scale, 0.028 * scale)),
      skinMat
    );
    palm.position.y = -0.03 * scale;
    hand.add(palm);

    const fingers = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.066 * scale, 0.052 * scale, 0.022 * scale)),
      skinMat
    );
    fingers.position.y = -0.08 * scale;
    hand.add(fingers);

    const thumb = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.011 * scale, 0.035 * scale, 6, 8)),
      skinMat
    );
    thumb.position.set(-sideSign * 0.042 * scale, -0.035 * scale, 0.012 * scale);
    thumb.rotation.z = sideSign * 0.45;
    hand.add(thumb);

    return { clavicle, shoulder, forearm, hand };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // 6. 3-Bone Articulated Leg Chain (Thigh -> Shin -> Articulated Foot/Sneaker)
  const buildLeg = (sideSign: number) => {
    const hip = new THREE.Group();
    hip.position.set(sideSign * 0.105 * scale, -0.04 * scale, 0);
    pelvis.add(hip);

    const hipJoint = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.072 * scale, 14, 12)),
      shortsMat
    );
    hip.add(hipJoint);

    const shortSleeve = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.078 * scale, 0.071 * scale, 0.18 * scale, 16)),
      shortsMat
    );
    shortSleeve.position.y = -0.09 * scale;
    shortSleeve.castShadow = true;
    hip.add(shortSleeve);

    const thigh = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.060 * scale, 0.25 * scale, 8, 14)),
      skinMat
    );
    thigh.position.y = -0.20 * scale;
    thigh.castShadow = true;
    hip.add(thigh);

    const shin = new THREE.Group();
    shin.position.set(0, -0.40 * scale, 0);
    hip.add(shin);

    const kneePad = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.063 * scale, 14, 12)),
      kneePadMat
    );
    kneePad.position.set(0, 0.01 * scale, 0.016 * scale);
    shin.add(kneePad);

    const calf = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.047 * scale, 0.27 * scale, 8, 14)),
      skinMat
    );
    calf.position.y = -0.20 * scale;
    calf.castShadow = true;
    shin.add(calf);

    const ankle = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.040 * scale, 12, 10)),
      accentMat
    );
    ankle.position.y = -0.39 * scale;
    shin.add(ankle);

    // Articulated Foot & Sculpted Sneaker
    const foot = new THREE.Group();
    foot.position.set(0, -0.40 * scale, 0);
    shin.add(foot);

    const shoeUpper = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.046 * scale, 0.11 * scale, 8, 12)),
      shoeMat
    );
    shoeUpper.rotation.x = Math.PI / 2;
    shoeUpper.position.set(0, -0.032 * scale, 0.052 * scale);
    shoeUpper.castShadow = true;
    foot.add(shoeUpper);

    const sole = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.096 * scale, 0.025 * scale, 0.22 * scale)),
      accentMat
    );
    sole.position.set(0, -0.062 * scale, 0.05 * scale);
    foot.add(sole);

    return { hip, shin, foot };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  return {
    root,
    pelvis,
    waist,
    torso,
    neck,
    headGroup,
    clavicleL: leftArm.clavicle,
    armL: leftArm.shoulder,
    forearmL: leftArm.forearm,
    handL: leftArm.hand,
    clavicleR: rightArm.clavicle,
    armR: rightArm.shoulder,
    forearmR: rightArm.forearm,
    handR: rightArm.hand,
    thighL: leftLeg.hip,
    shinL: leftLeg.shin,
    footL: leftLeg.foot,
    thighR: rightLeg.hip,
    shinR: rightLeg.shin,
    footR: rightLeg.foot,
    contactShadow,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

function smoothStep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * High-poly multi-bone smooth animation with smoothstep ball-entry tracking,
 * articulated spine/waist, clavicles, wrists, and ankles.
 */
export function updateCharacterPose(
  rig: ArticulatedCharacter,
  pose: PoseType,
  poseTimer: number,
  animPhase: number,
  isGrounded: boolean,
  playerHeight: number,
  playerY: number,
  targetYaw: number,
  ballY: number,
  ballHorizDist: number,
  landingTimer: number,
  horizSpeed: number,
  velY: number,
  dt: number
): void {
  const scale = playerHeight / 1.85;
  rig.root.rotation.y = dampAngle(rig.root.rotation.y, targetYaw, 14, dt);

  const dampLambda =
    pose === 'spike_whip'
      ? 24
      : pose === 'dive'
        ? 15
        : pose === 'jump_approach' || pose === 'jump_windup' || pose === 'block'
          ? 16
          : pose === 'exhausted'
            ? 7.5
            : 13.5;
  const k = 1 - Math.exp(-dampLambda * dt);

  let pelvisY = 0.94 * scale;
  let pelvisRotX = 0;
  let pelvisRotZ = 0;

  let waistRotX = 0.04;
  let waistRotY = 0;
  let torsoRotX = 0.06;
  let torsoRotY = 0;
  let torsoRotZ = 0;
  let neckRotX = 0;
  let headRotX = 0;

  let clavLX = 0, clavLZ = 0;
  let armLX = -0.15, armLY = 0, armLZ = -0.18;
  let foreLX = -0.35;
  let handLX = 0;

  let clavRX = 0, clavRZ = 0;
  let armRX = -0.15, armRY = 0, armRZ = 0.18;
  let foreRX = -0.35;
  let handRX = 0;

  let thighLX = -0.08, shinLX = 0.16, footLX = 0;
  let thighRX = -0.08, shinRX = 0.16, footRX = 0;

  const shoulderWorldY = playerY + 1.46 * scale;
  const ballRelY = ballY - shoulderWorldY;
  // Smooth S-curve hand entry blend as the ball glides within 1.45m -> 0.30m
  const ballEntry = smoothStep01(1 - (ballHorizDist - 0.30) / 1.15);

  if (pose === 'idle') {
    const breath = Math.sin(animPhase * 1.4) * 0.03;
    pelvisY = (0.89 + breath * 0.25) * scale;
    waistRotX = 0.10 + breath * 0.5;
    torsoRotX = 0.12 + breath * 0.5;
    thighLX = -0.28; shinLX = 0.5; footLX = -0.22;
    thighRX = -0.28; shinRX = 0.5; footRX = -0.22;
    armLX = -0.44; armLZ = -0.24; foreLX = -0.84;
    armRX = -0.44; armRZ = 0.24; foreRX = -0.84;
    neckRotX = -THREE.MathUtils.clamp((ballY - 1.5) * 0.1, -0.08, 0.25);
    headRotX = -THREE.MathUtils.clamp((ballY - 1.5) * 0.14, -0.1, 0.32);
  } else if (pose === 'run') {
    const runAmp = THREE.MathUtils.clamp(horizSpeed / 3.8, 0.42, 1.08);
    const s = Math.sin(animPhase) * runAmp;
    const c = Math.cos(animPhase) * runAmp;
    pelvisY = (0.88 + Math.abs(c) * 0.055) * scale;
    waistRotX = 0.12 * runAmp;
    waistRotY = s * 0.08;
    torsoRotX = 0.14 * runAmp;
    torsoRotY = s * 0.10;
    thighLX = s * 0.72 - 0.14;
    shinLX = Math.max(0.18, -c * 0.85 + 0.48);
    footLX = -s * 0.28;
    thighRX = -s * 0.72 - 0.14;
    shinRX = Math.max(0.18, c * 0.85 + 0.48);
    footRX = s * 0.28;
    armLX = -s * 0.62 - 0.14; foreLX = -1.02;
    armRX = s * 0.62 - 0.14; foreRX = -1.02;
    neckRotX = -0.12;
    headRotX = -THREE.MathUtils.clamp((ballY - 1.5) * 0.14, -0.08, 0.34);
  } else if (pose === 'bump') {
    // Fluid hand & clavicle arrival onto ball height with smooth recoil cushion
    const aimOffset = THREE.MathUtils.clamp(ballRelY * 0.55, -0.4, 0.42) * ballEntry;
    const cushion = poseTimer > 0.28 ? smoothStep01((0.42 - poseTimer) / 0.14) * 0.14 : 0;
    pelvisY = (0.72 + cushion * 0.25) * scale;
    waistRotX = 0.22 - aimOffset * 0.15;
    torsoRotX = 0.22 - aimOffset * 0.15;
    thighLX = -0.58; shinLX = 1.05; footLX = -0.45;
    thighRX = -0.52; shinRX = 0.96; footRX = -0.42;
    clavLX = -0.22 * ballEntry; clavLZ = 0.15;
    clavRX = -0.22 * ballEntry; clavRZ = -0.15;
    armLX = -1.16 - aimOffset - cushion; armLY = 0.32; armLZ = 0.24; foreLX = -0.04; handLX = -0.26;
    armRX = -1.16 - aimOffset - cushion; armRY = -0.32; armRZ = -0.24; foreRX = -0.04; handRX = -0.26;
    neckRotX = -0.16;
    headRotX = -0.22;
  } else if (pose === 'set') {
    const aimReach = THREE.MathUtils.clamp(ballRelY * 0.42, -0.3, 0.34) * ballEntry;
    const pushUp = poseTimer > 0.2 ? smoothStep01((0.4 - poseTimer) / 0.2) * 0.18 : 0;
    pelvisY = (0.96 + pushUp * 0.12) * scale;
    waistRotX = -0.04;
    torsoRotX = -0.06;
    thighLX = -0.15; shinLX = 0.28; footLX = -0.12;
    thighRX = -0.15; shinRX = 0.28; footRX = -0.12;
    clavLX = -0.15; armLX = -2.40 - aimReach - pushUp; armLZ = -0.18; foreLX = -0.54 + pushUp; handLX = 0.38 - pushUp * 1.4;
    clavRX = -0.15; armRX = -2.40 - aimReach - pushUp; armRZ = 0.18; foreRX = -0.54 + pushUp; handRX = 0.38 - pushUp * 1.4;
    neckRotX = -0.22;
    headRotX = -0.28;
  } else if (pose === 'serve_toss') {
    pelvisY = 0.94 * scale;
    waistRotX = -0.05;
    torsoRotX = -0.05;
    armLX = -2.25; armLZ = -0.1; foreLX = -0.2; handLX = 0.15;
    armRX = -0.7; armRZ = 0.22; foreRX = -1.15;
    headRotX = -0.45;
  } else if (pose === 'jump_windup') {
    // 1. STANDING VERTICAL JUMP (Nhảy tại chỗ: thân thẳng cân đối, 2 chân co đều theo trọng lực)
    const riseFactor = THREE.MathUtils.clamp(velY / 5.2, -1, 1);
    const kneeTuck = riseFactor > 0 ? 0.52 * riseFactor : 0.14;
    pelvisY = 0.94 * scale;
    pelvisRotX = 0.03;
    waistRotX = -0.08;
    waistRotY = -0.10;
    torsoRotX = -0.10;
    torsoRotY = -0.12;
    thighLX = -0.22 - kneeTuck * 0.35;
    shinLX = 0.44 + kneeTuck * 0.85;
    footLX = 0.32;
    thighRX = -0.22 - kneeTuck * 0.35;
    shinRX = 0.44 + kneeTuck * 0.85;
    footRX = 0.32;
    clavRX = 0.12;
    armLX = -2.18; armLZ = -0.18; foreLX = -0.30;
    armRX = -2.75; armRZ = 0.36; foreRX = -1.25; handRX = 0.30;
    headRotX = -0.32;
  } else if (pose === 'jump_approach') {
    // 2. MOVING APPROACH JUMP (Nhảy di chuyển lấy đà: chúi người cân bằng trọng lượng & quán tính)
    const speedNorm = THREE.MathUtils.clamp(horizSpeed / 3.8, 0.25, 1.0);
    const risePhase = THREE.MathUtils.clamp(velY / 5.2, -1, 1);
    const bodyWeightFactor = THREE.MathUtils.clamp(scale, 0.92, 1.08);
    pelvisY = 0.95 * scale;
    pelvisRotX = 0.16 * speedNorm * bodyWeightFactor;
    waistRotX = -0.18 + 0.12 * speedNorm;
    waistRotY = -0.24;
    torsoRotX = -0.20 + 0.10 * speedNorm;
    torsoRotY = -0.28;
    // Asymmetrical weighted stride: lead thigh pulls up, trail leg sweeps back under gravity
    thighLX = -0.42 * speedNorm + (risePhase < 0 ? 0.2 : 0);
    shinLX = 0.88 + 0.22 * speedNorm;
    footLX = 0.42;
    thighRX = 0.46 * speedNorm - (risePhase < 0 ? 0.22 : 0);
    shinRX = 1.08 - 0.18 * Math.max(0, -risePhase);
    footRX = 0.50;
    clavRX = 0.18;
    armLX = -2.30; armLZ = -0.14; foreLX = -0.24;
    armRX = -2.92; armRZ = 0.46; foreRX = -1.38; handRX = 0.36;
    headRotX = -0.36;
  } else if (pose === 'spike_whip') {
    const swing = smoothStep01(1 - poseTimer * 2.25);
    pelvisY = 0.94 * scale;
    pelvisRotX = THREE.MathUtils.lerp(0.10, -0.08, swing);
    waistRotX = THREE.MathUtils.lerp(-0.16, 0.28, swing);
    waistRotY = THREE.MathUtils.lerp(-0.18, 0.22, swing);
    torsoRotX = THREE.MathUtils.lerp(-0.16, 0.30, swing);
    torsoRotY = THREE.MathUtils.lerp(-0.18, 0.24, swing);
    thighLX = THREE.MathUtils.lerp(0.10, -0.18, swing);
    shinLX = 0.46;
    footLX = 0.42;
    thighRX = THREE.MathUtils.lerp(0.24, -0.12, swing);
    shinRX = 0.52;
    footRX = 0.42;
    armLX = -0.9; armLZ = -0.32; foreLX = -0.85;
    clavRX = THREE.MathUtils.lerp(0.1, -0.22, swing);
    armRX = THREE.MathUtils.lerp(-2.78, -0.68, swing);
    armRZ = 0.08;
    foreRX = -0.06;
    handRX = THREE.MathUtils.lerp(0.32, -0.78, swing); // Wrist whip snap!
  } else if (pose === 'block') {
    const hangTilt = THREE.MathUtils.clamp(horizSpeed * 0.05, 0, 0.12);
    pelvisY = 0.96 * scale;
    pelvisRotX = hangTilt * 0.5;
    waistRotX = 0.04 + hangTilt;
    torsoRotX = 0.06 + hangTilt;
    thighLX = -0.12; shinLX = 0.32; footLX = 0.42;
    thighRX = -0.12; shinRX = 0.32; footRX = 0.42;
    clavLX = -0.18; clavRX = -0.18;
    armLX = -2.94; armLZ = -0.1; foreLX = -0.05; handLX = -0.42;
    armRX = -2.94; armRZ = 0.1; foreRX = -0.05; handRX = -0.42;
  } else if (pose === 'dive') {
    pelvisY = 0.23 * scale;
    pelvisRotX = 1.15;
    waistRotX = -0.12;
    torsoRotX = -0.14;
    neckRotX = -0.22;
    headRotX = -0.24;
    thighLX = -0.88; shinLX = 1.48; footLX = 0.35;
    thighRX = 0.24; shinRX = 0.34; footRX = 0.45;
    clavLX = -0.2; clavRX = -0.2;
    armLX = -2.28; armLZ = -0.12; foreLX = -0.1; handLX = 0.25;
    armRX = -2.28; armRZ = 0.12; foreRX = -0.1; handRX = 0.25;
  } else if (pose === 'celebrate') {
    const bounce = Math.abs(Math.sin(animPhase * 3.8)) * 0.2;
    pelvisY = (0.94 + bounce) * scale;
    torsoRotX = -0.14;
    armLX = -2.7; armLZ = -0.46; foreLX = -0.25;
    armRX = -2.7; armRZ = 0.46; foreRX = -0.25;
  } else if (pose === 'exhausted') {
    const pant = Math.sin(animPhase * 3.2) * 0.045;
    pelvisY = 0.14 * scale;
    pelvisRotX = 1.48;
    pelvisRotZ = 0.18;
    waistRotX = 0.04 + pant * 0.5;
    torsoRotX = 0.05 + pant * 0.5;
    headRotX = -0.35;
    thighLX = 0.08; shinLX = 0.25;
    thighRX = -0.1; shinRX = 0.35;
    armLX = -0.8; armLZ = -0.55; foreLX = -0.4;
    armRX = -0.6; armRZ = 0.55; foreRX = -0.5;
  }

  if (landingTimer > 0 && isGrounded && pose !== 'dive' && pose !== 'exhausted') {
    const cushion = Math.sin((landingTimer / 0.22) * Math.PI) * Math.min(1.15, scale * 1.02);
    pelvisY -= 0.20 * cushion * scale;
    thighLX -= 0.36 * cushion;
    shinLX += 0.64 * cushion;
    footLX -= 0.28 * cushion;
    thighRX -= 0.36 * cushion;
    shinRX += 0.64 * cushion;
    footRX -= 0.28 * cushion;
    waistRotX += 0.12 * cushion;
    torsoRotX += 0.12 * cushion;
  }

  const damp = (cur: number, tgt: number) => cur + (tgt - cur) * k;
  rig.pelvis.position.y = damp(rig.pelvis.position.y, pelvisY);
  rig.pelvis.rotation.x = damp(rig.pelvis.rotation.x, pelvisRotX);
  rig.pelvis.rotation.z = damp(rig.pelvis.rotation.z, pelvisRotZ);

  rig.waist.rotation.x = damp(rig.waist.rotation.x, waistRotX);
  rig.waist.rotation.y = damp(rig.waist.rotation.y, waistRotY);
  rig.torso.rotation.x = damp(rig.torso.rotation.x, torsoRotX);
  rig.torso.rotation.y = damp(rig.torso.rotation.y, torsoRotY);
  rig.torso.rotation.z = damp(rig.torso.rotation.z, torsoRotZ);
  rig.neck.rotation.x = damp(rig.neck.rotation.x, neckRotX);
  rig.headGroup.rotation.x = damp(rig.headGroup.rotation.x, headRotX);

  rig.clavicleL.rotation.x = damp(rig.clavicleL.rotation.x, clavLX);
  rig.clavicleL.rotation.z = damp(rig.clavicleL.rotation.z, clavLZ);
  rig.armL.rotation.x = damp(rig.armL.rotation.x, armLX);
  rig.armL.rotation.y = damp(rig.armL.rotation.y, armLY);
  rig.armL.rotation.z = damp(rig.armL.rotation.z, armLZ);
  rig.forearmL.rotation.x = damp(rig.forearmL.rotation.x, foreLX);
  rig.handL.rotation.x = damp(rig.handL.rotation.x, handLX);

  rig.clavicleR.rotation.x = damp(rig.clavicleR.rotation.x, clavRX);
  rig.clavicleR.rotation.z = damp(rig.clavicleR.rotation.z, clavRZ);
  rig.armR.rotation.x = damp(rig.armR.rotation.x, armRX);
  rig.armR.rotation.y = damp(rig.armR.rotation.y, armRY);
  rig.armR.rotation.z = damp(rig.armR.rotation.z, armRZ);
  rig.forearmR.rotation.x = damp(rig.forearmR.rotation.x, foreRX);
  rig.handR.rotation.x = damp(rig.handR.rotation.x, handRX);

  rig.thighL.rotation.x = damp(rig.thighL.rotation.x, thighLX);
  rig.shinL.rotation.x = damp(rig.shinL.rotation.x, shinLX);
  rig.footL.rotation.x = damp(rig.footL.rotation.x, footLX);
  rig.thighR.rotation.x = damp(rig.thighR.rotation.x, thighRX);
  rig.shinR.rotation.x = damp(rig.shinR.rotation.x, shinRX);
  rig.footR.rotation.x = damp(rig.footR.rotation.x, footRX);

  rig.contactShadow.position.y = -playerY + 0.014;
  const shadowFade = Math.max(0.22, 1 - playerY * 0.42);
  rig.contactShadow.scale.setScalar(pose === 'exhausted' ? 1.45 : isGrounded ? 1.0 : shadowFade);
  (rig.contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.6 * shadowFade;
}
