import * as THREE from 'three';

interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
}

interface ShockRing {
  mesh: THREE.Mesh;
  active: boolean;
  life: number;
  maxLife: number;
}

export class VolleyballVFX {
  private trailPoints: THREE.Vector3[] = [];
  private readonly maxTrail = 20;
  private trailMesh: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();
  private trailColor = new THREE.Color();

  private particles: Particle[] = [];
  private particleMesh: THREE.InstancedMesh;

  private rings: ShockRing[] = [];
  private disposables: { dispose: () => void }[] = [];

  constructor(private scene: THREE.Scene) {
    // 1. Ball Velocity Trail (Instanced spheres tapered along trajectory)
    const trailGeo = new THREE.SphereGeometry(0.085, 10, 8);
    const trailMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.disposables.push(trailGeo, trailMat);

    this.trailMesh = new THREE.InstancedMesh(trailGeo, trailMat, this.maxTrail);
    this.trailMesh.frustumCulled = false;
    this.trailMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < this.maxTrail; i++) {
      this.trailMesh.setColorAt(i, new THREE.Color('#f59e0b'));
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.trailMesh.setMatrixAt(i, this.dummy.matrix);
    }
    scene.add(this.trailMesh);

    // 2. Instanced Dust & Spike Spark Particles (64 pooled particles)
    const partGeo = new THREE.IcosahedronGeometry(0.065, 0);
    const partMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    });
    this.disposables.push(partGeo, partMat);

    const maxParticles = 64;
    this.particleMesh = new THREE.InstancedMesh(partGeo, partMat, maxParticles);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < maxParticles; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.5,
        size: 1,
        color: new THREE.Color('#ffffff'),
      });
      this.particleMesh.setColorAt(i, new THREE.Color('#ffffff'));
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.dummy.matrix);
    }
    scene.add(this.particleMesh);

    // 3. Spike Shockwave Rings (4 pooled rings)
    const ringGeo = new THREE.RingGeometry(0.18, 0.28, 28);
    for (let i = 0; i < 4; i++) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#fbbf24',
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.disposables.push(ringMat);
      const mesh = new THREE.Mesh(ringGeo, ringMat);
      mesh.visible = false;
      scene.add(mesh);
      this.rings.push({ mesh, active: false, life: 0, maxLife: 0.35 });
    }
    this.disposables.push(ringGeo);
  }

  public spawnSpikeImpact(x: number, y: number, z: number, speedKmh: number): void {
    // Shockwave ring facing direction of spike
    const ring = this.rings.find((r) => !r.active) || this.rings[0];
    ring.active = true;
    ring.life = 0;
    ring.maxLife = 0.34;
    ring.mesh.position.set(x, y, z);
    ring.mesh.rotation.set(0, Math.PI / 2, 0);
    ring.mesh.scale.setScalar(1);
    ring.mesh.visible = true;
    const mat = ring.mesh.material as THREE.MeshBasicMaterial;
    mat.color.set(speedKmh > 85 ? '#f97316' : '#facc15');
    mat.opacity = 0.9;

    // Radial sparks
    const count = speedKmh > 85 ? 18 : 11;
    for (let i = 0; i < count; i++) {
      const p = this.particles.find((pt) => !pt.active);
      if (!p) break;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.28 + Math.random() * 0.18;
      p.pos.set(x, y, z);
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * Math.PI;
      const spd = 2.8 + Math.random() * 4.2;
      p.vel.set(
        Math.cos(theta) * Math.cos(phi) * spd,
        Math.sin(phi) * spd,
        Math.sin(theta) * Math.cos(phi) * spd
      );
      p.size = 0.7 + Math.random() * 0.6;
      p.color.set(i % 2 === 0 ? '#fbbf24' : '#fb7185');
    }
  }

  public spawnCourtDust(x: number, z: number, count = 10): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles.find((pt) => !pt.active);
      if (!p) break;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.35 + Math.random() * 0.25;
      p.pos.set(x + (Math.random() - 0.5) * 0.35, 0.08, z + (Math.random() - 0.5) * 0.35);
      const angle = Math.random() * Math.PI * 2;
      const spd = 0.9 + Math.random() * 1.8;
      p.vel.set(Math.cos(angle) * spd, 0.8 + Math.random() * 1.2, Math.sin(angle) * spd);
      p.size = 1.0 + Math.random() * 0.9;
      p.color.set('#e2e8f0');
    }
  }

  public pushTrail(x: number, y: number, z: number, speedKmh: number, isSpike: boolean): void {
    if (speedKmh < 38) {
      if (this.trailPoints.length > 0) this.trailPoints.shift();
    } else {
      this.trailPoints.unshift(new THREE.Vector3(x, y, z));
      if (this.trailPoints.length > this.maxTrail) {
        this.trailPoints.pop();
      }
    }

    for (let i = 0; i < this.maxTrail; i++) {
      if (i < this.trailPoints.length && speedKmh >= 38) {
        const pt = this.trailPoints[i];
        const t = 1 - i / this.maxTrail;
        const radiusScale = t * (isSpike ? 1.15 : 0.62);
        this.dummy.position.copy(pt);
        this.dummy.scale.setScalar(radiusScale);
        this.dummy.updateMatrix();
        this.trailMesh.setMatrixAt(i, this.dummy.matrix);

        if (isSpike) {
          this.trailColor.set(speedKmh > 86 ? '#f97316' : '#fbbf24');
        } else {
          this.trailColor.set('#38bdf8');
        }
        this.trailMesh.setColorAt(i, this.trailColor);
      } else {
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.trailMesh.setMatrixAt(i, this.dummy.matrix);
      }
    }
    this.trailMesh.instanceMatrix.needsUpdate = true;
    if (this.trailMesh.instanceColor) this.trailMesh.instanceColor.needsUpdate = true;
  }

  public clearTrail(): void {
    this.trailPoints.length = 0;
    for (let i = 0; i < this.maxTrail; i++) {
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.trailMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.trailMesh.instanceMatrix.needsUpdate = true;
  }

  public update(dt: number): void {
    // Update shock rings
    for (const r of this.rings) {
      if (!r.active) continue;
      r.life += dt;
      const t = r.life / r.maxLife;
      if (t >= 1) {
        r.active = false;
        r.mesh.visible = false;
      } else {
        r.mesh.scale.setScalar(1 + t * 4.5);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
      }
    }

    // Update particles
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) {
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      p.life += dt;
      const t = p.life / p.maxLife;
      if (t >= 1) {
        p.active = false;
        this.dummy.scale.setScalar(0);
      } else {
        p.vel.y -= 4.5 * dt;
        p.pos.addScaledVector(p.vel, dt);
        this.dummy.position.copy(p.pos);
        this.dummy.scale.setScalar(p.size * (1 - t));
        this.particleMesh.setColorAt(i, p.color);
      }
      this.dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }

  public dispose(): void {
    this.scene.remove(this.trailMesh);
    this.scene.remove(this.particleMesh);
    this.rings.forEach((r) => this.scene.remove(r.mesh));
    this.trailMesh.dispose();
    this.particleMesh.dispose();
    this.disposables.forEach((d) => d.dispose());
  }
}
