import * as THREE from 'three';

export type SmartGraphicsTier = 'low' | 'medium' | 'high' | 'ultra';

/**
 * Detects an optimal starting graphics tier upfront based on device hardware,
 * touch/mobile form factor, and WebGL renderer string so phones & laptops
 * start smooth on Frame 1 without waiting for a slow downstep.
 */
export function detectInitialSmartTier(
  isSoftwareGl: boolean,
  rendererStr: string
): SmartGraphicsTier {
  if (isSoftwareGl) return 'low';
  if (typeof window === 'undefined') return 'medium';

  const isTouch =
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
    window.innerWidth <= 900;
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  const memGb =
    typeof navigator !== 'undefined' && typeof (navigator as any).deviceMemory === 'number'
      ? Number((navigator as any).deviceMemory)
      : 4;
  const lowerGpu = (rendererStr || '').toLowerCase();
  const isDiscreteDesktopGpu =
    !isTouch &&
    /rtx|gtx|radeon rx|apple m[1-9]|arc a|quadro|geforce/i.test(lowerGpu) &&
    cores >= 6 &&
    memGb >= 8;
  const isLowPowerGpu =
    /mali-4|mali-t|adreno \(tm\) [345]|powervr|intel\(r\) hd graphics [45]|uhd graphics 600|swiftshader|llvmpipe/i.test(
      lowerGpu
    );

  if (isLowPowerGpu || (isTouch && (cores <= 4 || memGb <= 3))) {
    return 'low';
  }
  if (isTouch) {
    return 'medium';
  }
  if (isDiscreteDesktopGpu) {
    return 'high';
  }
  return 'medium';
}

interface ActiveParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  baseScale: number;
  gravity: number;
}

interface PooledShockwave {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

/**
 * Zero-GC GPU-instanced & pooled combat VFX engine for Hamster Paintball.
 * Consolidates all projectiles, muzzle flashes, paint burst droplets, ground
 * paint splat decals, and shockwave rings into fixed pre-allocated GPU pools.
 */
export class PaintballVfxPool {
  private scene: THREE.Scene;

  // 1. Instanced Particles (Muzzle bursts, projectile trails, impact droplets) -> 1 draw call
  private readonly maxParticles: number;
  private particleMesh: THREE.InstancedMesh;
  private particleGeom: THREE.SphereGeometry;
  private particleMat: THREE.MeshBasicMaterial;
  private particleSlots: ActiveParticleSlot[] = [];
  private activeParticleCount = 0;
  private nextParticleCursor = 0;

  // 2. Instanced Ground Splat Decals (Ring buffer: maxSplats * 4 discs) -> 1 draw call
  private readonly maxSplats: number;
  private readonly discsPerSplat = 4;
  private splatMesh: THREE.InstancedMesh;
  private splatGeom: THREE.CircleGeometry;
  private splatMat: THREE.MeshStandardMaterial;
  private splatRingCursor = 0;
  private splatHighWater = 0;

  // 3. Pooled Shockwave Rings (20 reusable meshes, 0 runtime material alloc/dispose)
  private readonly maxShockwaves = 20;
  private shockwaveGeom: THREE.RingGeometry;
  private shockwaves: PooledShockwave[] = [];
  private shockwaveCursor = 0;

  // 4. Pooled Paintball Projectiles (52 reusable 3-mesh groups, shadow-free, cached glossy mats)
  private readonly maxProjectiles = 52;
  private projCoreGeom: THREE.SphereGeometry;
  private projHaloGeom: THREE.SphereGeometry;
  private projTailGeom: THREE.ConeGeometry;
  private projCoreMats = new Map<number, THREE.MeshStandardMaterial>();
  private projHaloMats = new Map<number, THREE.MeshBasicMaterial>();
  private projTailMats = new Map<number, THREE.MeshBasicMaterial>();
  private projPool: THREE.Group[] = [];

  // Pre-allocated math scratch objects (zero per-frame allocations)
  private readonly _dummy = new THREE.Object3D();
  private readonly _zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly _color = new THREE.Color();

  constructor(scene: THREE.Scene, maxParticles = 160, maxSplats = 100) {
    this.scene = scene;
    this.maxParticles = maxParticles;
    this.maxSplats = maxSplats;

    // --- Instanced Particles ---
    this.particleGeom = new THREE.SphereGeometry(0.11, 7, 7);
    this.particleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(
      this.particleGeom,
      this.particleMat,
      this.maxParticles
    );
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.count = 0;
    for (let i = 0; i < this.maxParticles; i++) {
      this.particleMesh.setMatrixAt(i, this._zeroMatrix);
      this.particleMesh.setColorAt(i, this._color.setHex(0xffffff));
      this.particleSlots.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.2,
        baseScale: 1,
        gravity: 18
      });
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    scene.add(this.particleMesh);

    // --- Instanced Ground Splat Decals ---
    const totalSplatDiscs = this.maxSplats * this.discsPerSplat;
    this.splatGeom = new THREE.CircleGeometry(1.0, 12);
    this.splatGeom.rotateX(-Math.PI / 2);
    this.splatMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.14,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    this.splatMesh = new THREE.InstancedMesh(this.splatGeom, this.splatMat, totalSplatDiscs);
    this.splatMesh.frustumCulled = false;
    this.splatMesh.receiveShadow = true;
    this.splatMesh.count = 0;
    for (let i = 0; i < totalSplatDiscs; i++) {
      this.splatMesh.setMatrixAt(i, this._zeroMatrix);
      this.splatMesh.setColorAt(i, this._color.setHex(0xffffff));
    }
    this.splatMesh.instanceMatrix.needsUpdate = true;
    if (this.splatMesh.instanceColor) this.splatMesh.instanceColor.needsUpdate = true;
    scene.add(this.splatMesh);

    // --- Pooled Shockwave Rings ---
    this.shockwaveGeom = new THREE.RingGeometry(0.62, 1.0, 20);
    for (let i = 0; i < this.maxShockwaves; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(this.shockwaveGeom, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.shockwaves.push({
        active: false,
        mesh,
        mat,
        life: 0,
        maxLife: 0.25,
        startScale: 0.3,
        endScale: 1.8
      });
    }

    // --- Pooled Paintball Projectiles ---
    this.projCoreGeom = new THREE.SphereGeometry(0.29, 10, 10);
    this.projHaloGeom = new THREE.SphereGeometry(0.38, 8, 8);
    this.projTailGeom = new THREE.ConeGeometry(0.22, 1.35, 8);
    const defaultColor = 0xf20d45;
    const defCore = this.getProjCoreMat(defaultColor);
    const defHalo = this.getProjHaloMat(defaultColor);
    const defTail = this.getProjTailMat(defaultColor);

    for (let i = 0; i < this.maxProjectiles; i++) {
      const g = new THREE.Group();
      const core = new THREE.Mesh(this.projCoreGeom, defCore);
      core.castShadow = false;
      const halo = new THREE.Mesh(this.projHaloGeom, defHalo);
      const tail = new THREE.Mesh(this.projTailGeom, defTail);
      tail.rotation.x = -Math.PI / 2;
      tail.position.z = -0.7;
      g.add(core, halo, tail);
      g.userData = { core, halo, tail, pooledProjectile: true };
      g.visible = false;
      scene.add(g);
      this.projPool.push(g);
    }
  }

  private getProjCoreMat(colorHex: number): THREE.MeshStandardMaterial {
    let mat = this.projCoreMats.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.45,
        roughness: 0.1,
        metalness: 0.12
      });
      this.projCoreMats.set(colorHex, mat);
    }
    return mat;
  }

  private getProjHaloMat(colorHex: number): THREE.MeshBasicMaterial {
    let mat = this.projHaloMats.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.38
      });
      this.projHaloMats.set(colorHex, mat);
    }
    return mat;
  }

  private getProjTailMat(colorHex: number): THREE.MeshBasicMaterial {
    let mat = this.projTailMats.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.78
      });
      this.projTailMats.set(colorHex, mat);
    }
    return mat;
  }

  public acquireProjectile(colorHex: number): THREE.Group {
    const g = this.projPool.pop();
    const coreMat = this.getProjCoreMat(colorHex);
    const haloMat = this.getProjHaloMat(colorHex);
    const tailMat = this.getProjTailMat(colorHex);
    if (g) {
      g.userData.core.material = coreMat;
      g.userData.halo.material = haloMat;
      g.userData.tail.material = tailMat;
      g.visible = true;
      return g;
    }
    // Overflow fallback (still shadow-free & shared geoms/mats)
    const overflow = new THREE.Group();
    const core = new THREE.Mesh(this.projCoreGeom, coreMat);
    const halo = new THREE.Mesh(this.projHaloGeom, haloMat);
    const tail = new THREE.Mesh(this.projTailGeom, tailMat);
    tail.rotation.x = -Math.PI / 2;
    tail.position.z = -0.7;
    overflow.add(core, halo, tail);
    overflow.userData = { core, halo, tail, pooledProjectile: false };
    this.scene.add(overflow);
    return overflow;
  }

  public releaseProjectile(g: THREE.Group) {
    g.visible = false;
    g.position.set(0, -999, 0);
    if (g.userData?.pooledProjectile && this.projPool.length < this.maxProjectiles) {
      this.projPool.push(g);
    } else {
      this.scene.remove(g);
    }
  }

  public getActiveParticleCount() {
    return this.activeParticleCount;
  }

  public spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    maxLife: number,
    baseScale = 1.0,
    gravity = 18
  ) {
    // Find an inactive slot quickly, or overwrite oldest ring cursor
    let idx = -1;
    for (let step = 0; step < this.maxParticles; step++) {
      const candidate = (this.nextParticleCursor + step) % this.maxParticles;
      if (!this.particleSlots[candidate].active) {
        idx = candidate;
        this.nextParticleCursor = (candidate + 1) % this.maxParticles;
        break;
      }
    }
    if (idx === -1) {
      idx = this.nextParticleCursor;
      this.nextParticleCursor = (this.nextParticleCursor + 1) % this.maxParticles;
    } else {
      this.activeParticleCount++;
    }

    const slot = this.particleSlots[idx];
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.life = 0;
    slot.maxLife = maxLife;
    slot.baseScale = baseScale;
    slot.gravity = gravity;

    this._color.setHex(colorHex);
    this.particleMesh.setColorAt(idx, this._color);
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;

    this._dummy.position.set(x, y, z);
    this._dummy.rotation.set(0, 0, 0);
    this._dummy.scale.setScalar(baseScale);
    this._dummy.updateMatrix();
    this.particleMesh.setMatrixAt(idx, this._dummy.matrix);
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (idx + 1 > this.particleMesh.count) {
      this.particleMesh.count = idx + 1;
    }
  }

  public spawnMuzzleBurst(
    x: number,
    y: number,
    z: number,
    shotAngle: number,
    paintColor: number,
    count = 5
  ) {
    this.spawnShockwave(x, y, z, paintColor, 0.16, 0.72, 0.14, false, shotAngle);
    for (let i = 0; i < count; i++) {
      const isPaintDrop = i % 2 === 0;
      const spread = (Math.random() - 0.5) * 0.36;
      const speed = 11 + Math.random() * 14;
      this.spawnParticle(
        x,
        y,
        z,
        Math.sin(shotAngle + spread) * speed,
        1.0 + (Math.random() - 0.3) * 3.0,
        Math.cos(shotAngle + spread) * speed,
        isPaintDrop ? paintColor : 0xfef08a,
        0.15 + Math.random() * 0.08,
        isPaintDrop ? 0.85 : 1.05,
        14
      );
    }
  }

  public spawnPaintSplat(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    particleBudgetCount = 7
  ) {
    if (y <= 1.2) {
      const baseIdx = this.splatRingCursor * this.discsPerSplat;
      this.splatRingCursor = (this.splatRingCursor + 1) % this.maxSplats;
      if (baseIdx + this.discsPerSplat > this.splatHighWater) {
        this.splatHighWater = baseIdx + this.discsPerSplat;
      }

      const mainRadius = 0.72 + Math.random() * 0.34;
      const rotY = Math.random() * Math.PI * 2;
      this._color.setHex(colorHex);

      // Center splat disc
      this._dummy.position.set(x, 0.032, z);
      this._dummy.rotation.set(0, rotY, 0);
      this._dummy.scale.set(mainRadius, 1, mainRadius);
      this._dummy.updateMatrix();
      this.splatMesh.setMatrixAt(baseIdx, this._dummy.matrix);
      this.splatMesh.setColorAt(baseIdx, this._color);

      // 3 surrounding paint droplets
      for (let d = 1; d < this.discsPerSplat; d++) {
        const ang = rotY + ((d - 1) / 3) * Math.PI * 2 + Math.random() * 0.55;
        const dist = mainRadius * (0.85 + Math.random() * 0.58);
        const dropR = mainRadius * (0.2 + Math.random() * 0.22);
        this._dummy.position.set(x + Math.cos(ang) * dist, 0.036, z + Math.sin(ang) * dist);
        this._dummy.rotation.set(0, ang, 0);
        this._dummy.scale.set(dropR, 1, dropR);
        this._dummy.updateMatrix();
        this.splatMesh.setMatrixAt(baseIdx + d, this._dummy.matrix);
        this.splatMesh.setColorAt(baseIdx + d, this._color);
      }

      this.splatMesh.count = this.splatHighWater;
      this.splatMesh.instanceMatrix.needsUpdate = true;
      if (this.splatMesh.instanceColor) this.splatMesh.instanceColor.needsUpdate = true;
    }

    this.spawnShockwave(
      x,
      Math.max(0.08, y <= 1.2 ? 0.07 : y),
      z,
      colorHex,
      0.32,
      y <= 1.2 ? 1.85 : 2.35,
      0.24,
      true,
      0
    );

    const safeY = Math.max(0.25, y);
    for (let i = 0; i < particleBudgetCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const spd = 2.6 + Math.random() * 8.2;
      this.spawnParticle(
        x,
        safeY,
        z,
        Math.cos(theta) * spd,
        3.2 + Math.random() * 6.0,
        Math.sin(theta) * spd,
        colorHex,
        0.36 + Math.random() * 0.2,
        1.0,
        18
      );
    }
  }

  public spawnShockwave(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    startScale = 0.35,
    endScale = 2.1,
    maxLife = 0.26,
    horizontal = true,
    facingYaw = 0
  ) {
    let slot: PooledShockwave | null = null;
    for (let i = 0; i < this.maxShockwaves; i++) {
      const idx = (this.shockwaveCursor + i) % this.maxShockwaves;
      if (!this.shockwaves[idx].active) {
        slot = this.shockwaves[idx];
        this.shockwaveCursor = (idx + 1) % this.maxShockwaves;
        break;
      }
    }
    if (!slot) {
      slot = this.shockwaves[this.shockwaveCursor];
      this.shockwaveCursor = (this.shockwaveCursor + 1) % this.maxShockwaves;
    }

    slot.active = true;
    slot.life = 0;
    slot.maxLife = maxLife;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 0.86;
    slot.mesh.position.set(x, y, z);
    if (horizontal) {
      slot.mesh.rotation.set(-Math.PI / 2, 0, 0);
    } else {
      slot.mesh.rotation.set(0, facingYaw, 0);
    }
    slot.mesh.scale.setScalar(startScale);
    slot.mesh.visible = true;
  }

  public update(dt: number) {
    // 1. Update Instanced Particles
    if (this.activeParticleCount > 0) {
      let dirty = false;
      let highestActive = 0;
      for (let i = 0; i < this.particleMesh.count; i++) {
        const slot = this.particleSlots[i];
        if (!slot.active) continue;
        dirty = true;
        slot.life += dt;
        slot.vy -= slot.gravity * dt;
        slot.x += slot.vx * dt;
        slot.y += slot.vy * dt;
        slot.z += slot.vz * dt;
        if (slot.life >= slot.maxLife || slot.y < 0) {
          slot.active = false;
          this.activeParticleCount = Math.max(0, this.activeParticleCount - 1);
          this.particleMesh.setMatrixAt(i, this._zeroMatrix);
        } else {
          const s = Math.max(0.01, (1 - slot.life / slot.maxLife) * slot.baseScale);
          this._dummy.position.set(slot.x, slot.y, slot.z);
          this._dummy.rotation.set(0, 0, 0);
          this._dummy.scale.setScalar(s);
          this._dummy.updateMatrix();
          this.particleMesh.setMatrixAt(i, this._dummy.matrix);
          highestActive = i + 1;
        }
      }
      if (dirty) {
        this.particleMesh.count = highestActive;
        this.particleMesh.instanceMatrix.needsUpdate = true;
      }
    }

    // 2. Update Pooled Shockwave Rings
    for (let i = 0; i < this.maxShockwaves; i++) {
      const sw = this.shockwaves[i];
      if (!sw.active) continue;
      sw.life += dt;
      if (sw.life >= sw.maxLife) {
        sw.active = false;
        sw.mesh.visible = false;
      } else {
        const t = Math.min(1, sw.life / sw.maxLife);
        const eased = 1 - Math.pow(1 - t, 3);
        sw.mesh.scale.setScalar(sw.startScale + (sw.endScale - sw.startScale) * eased);
        sw.mat.opacity = Math.max(0, (1 - t) * 0.85);
      }
    }
  }

  public clearSplatsAndTransient() {
    this.splatRingCursor = 0;
    this.splatHighWater = 0;
    this.splatMesh.count = 0;
    for (let i = 0; i < this.maxSplats * this.discsPerSplat; i++) {
      this.splatMesh.setMatrixAt(i, this._zeroMatrix);
    }
    this.splatMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.maxParticles; i++) {
      this.particleSlots[i].active = false;
      this.particleMesh.setMatrixAt(i, this._zeroMatrix);
    }
    this.activeParticleCount = 0;
    this.particleMesh.count = 0;
    this.particleMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.maxShockwaves; i++) {
      this.shockwaves[i].active = false;
      this.shockwaves[i].mesh.visible = false;
    }
  }

  public dispose() {
    this.scene.remove(this.particleMesh);
    this.particleGeom.dispose();
    this.particleMat.dispose();

    this.scene.remove(this.splatMesh);
    this.splatGeom.dispose();
    this.splatMat.dispose();

    this.shockwaves.forEach((sw) => {
      this.scene.remove(sw.mesh);
      sw.mat.dispose();
    });
    this.shockwaveGeom.dispose();

    this.projPool.forEach((g) => this.scene.remove(g));
    this.projPool = [];
    this.projCoreGeom.dispose();
    this.projHaloGeom.dispose();
    this.projTailGeom.dispose();
    this.projCoreMats.forEach((m) => m.dispose());
    this.projCoreMats.clear();
    this.projHaloMats.forEach((m) => m.dispose());
    this.projHaloMats.clear();
    this.projTailMats.forEach((m) => m.dispose());
    this.projTailMats.clear();
  }
}

export interface CrowdInstanceSpec {
  x: number;
  baseY: number;
  z: number;
  phase: number;
  colorHex: number;
}

/**
 * Renders the entire cheering stadium crowd (~320+ spectators across all 6 grandstands)
 * as a single GPU InstancedMesh (1 draw call instead of 320+).
 */
export class InstancedStadiumCrowd {
  public readonly mesh: THREE.InstancedMesh;
  private readonly specs: CrowdInstanceSpec[];
  private readonly geom: THREE.CapsuleGeometry;
  private readonly mat: THREE.MeshStandardMaterial;
  private readonly _dummy = new THREE.Object3D();
  private lastUpdatedAt = 0;

  constructor(specs: CrowdInstanceSpec[]) {
    this.specs = specs;
    this.geom = new THREE.CapsuleGeometry(0.38, 0.55, 4, 8);
    this.mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.45,
      metalness: 0.04
    });
    this.mesh = new THREE.InstancedMesh(this.geom, this.mat, Math.max(1, specs.length));
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    const c = new THREE.Color();
    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      this._dummy.position.set(s.x, s.baseY, s.z);
      this._dummy.rotation.set(0, 0, 0);
      this._dummy.scale.setScalar(1);
      this._dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this._dummy.matrix);
      this.mesh.setColorAt(i, c.setHex(s.colorHex));
    }
    this.mesh.count = specs.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public update(nowMs: number, minIntervalMs = 33) {
    if (this.specs.length === 0) return;
    if (nowMs - this.lastUpdatedAt < minIntervalMs) return;
    this.lastUpdatedAt = nowMs;

    const t = nowMs * 0.0042;
    for (let i = 0; i < this.specs.length; i++) {
      const s = this.specs[i];
      const bounce = Math.abs(Math.sin(t + s.phase)) * 0.36;
      this._dummy.position.set(s.x, s.baseY + bounce, s.z);
      this._dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this._dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public dispose() {
    this.geom.dispose();
    this.mat.dispose();
  }
}

/**
 * Shared geometry & grounded contact-shadow library for hamster characters so
 * 20–40 joined students reuse identical GPU vertex buffers and shadow-blob textures.
 */
export interface SharedHamsterResourceLibrary {
  geoms: {
    thigh: THREE.CapsuleGeometry;
    foot: THREE.SphereGeometry;
    sole: THREE.CylinderGeometry;
    torso: THREE.SphereGeometry;
    belly: THREE.SphereGeometry;
    tail: THREE.SphereGeometry;
    teeShirt: THREE.CylinderGeometry;
    overallsBottom: THREE.CylinderGeometry;
    bibFront: THREE.BoxGeometry;
    bibPocket: THREE.BoxGeometry;
    strap: THREE.BoxGeometry;
    brassBtn: THREE.CylinderGeometry;
    garmentShell: THREE.CylinderGeometry;
    placket: THREE.BoxGeometry;
    cardiganBtn: THREE.CylinderGeometry;
    crest: THREE.BoxGeometry;
    vTrim: THREE.TorusGeometry;
    hBar: THREE.BoxGeometry;
    hCross: THREE.BoxGeometry;
    lapel: THREE.BoxGeometry;
    blazerBtn: THREE.CylinderGeometry;
    hoodCollar: THREE.TorusGeometry;
    hoodCord: THREE.CylinderGeometry;
    collarScarf: THREE.TorusGeometry;
    packBelt: THREE.BoxGeometry;
    podTube: THREE.CylinderGeometry;
    head: THREE.SphereGeometry;
    cheek: THREE.SphereGeometry;
    blaze: THREE.SphereGeometry;
    blush: THREE.SphereGeometry;
    outerEar: THREE.CylinderGeometry;
    earRim: THREE.TorusGeometry;
    innerEar: THREE.CylinderGeometry;
    eye: THREE.SphereGeometry;
    catchlightBig: THREE.SphereGeometry;
    catchlightSmall: THREE.SphereGeometry;
    browShort: THREE.CapsuleGeometry;
    browLong: THREE.CapsuleGeometry;
    goggleStrap: THREE.TorusGeometry;
    goggleFrame: THREE.TorusGeometry;
    goggleLens: THREE.CircleGeometry;
    goggleBridge: THREE.BoxGeometry;
    snout: THREE.SphereGeometry;
    nose: THREE.SphereGeometry;
    buckTooth: THREE.BoxGeometry;
    whisker: THREE.CylinderGeometry;
    leftArm: THREE.CapsuleGeometry;
    rightArm: THREE.CapsuleGeometry;
    paw: THREE.SphereGeometry;
    heldCan: THREE.CylinderGeometry;
    receiver: THREE.BoxGeometry;
    receiverStripe: THREE.BoxGeometry;
    feedneckCollar: THREE.CylinderGeometry;
    bolt: THREE.CylinderGeometry;
    chamberBall: THREE.SphereGeometry;
    barrelBack: THREE.CylinderGeometry;
    barrelTip: THREE.CylinderGeometry;
    muzzleBrake: THREE.CylinderGeometry;
    barrelBore: THREE.CylinderGeometry;
    flashCore: THREE.SphereGeometry;
    flashCone: THREE.ConeGeometry;
    flashRing: THREE.TorusGeometry;
    pistolGrip: THREE.BoxGeometry;
    triggerGuard: THREE.TorusGeometry;
    foreGrip: THREE.CylinderGeometry;
    macroline: THREE.CylinderGeometry;
    hpaBottle: THREE.CapsuleGeometry;
    regulatorNeck: THREE.CylinderGeometry;
    hopperShell: THREE.SphereGeometry;
    hopperBall: THREE.SphereGeometry;
    speedFeed: THREE.TorusGeometry;
    teamGroundRing: THREE.RingGeometry;
    canAuraRing: THREE.RingGeometry;
    immunityBubble: THREE.SphereGeometry;
    immunityInnerCore: THREE.SphereGeometry;
    immunityRing: THREE.TorusGeometry;
    contactShadow: THREE.CircleGeometry;
  };
  contactShadowTex: THREE.CanvasTexture;
  contactShadowMat: THREE.MeshBasicMaterial;
  sharedGeomsSet: Set<THREE.BufferGeometry>;
  sharedMatsSet: Set<THREE.Material>;
  sharedTexsSet: Set<THREE.Texture>;
  matCache: Map<string, THREE.Material>;
  getStdMat: (key: string, params: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
  getBasicMat: (key: string, params: THREE.MeshBasicMaterialParameters) => THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createSharedHamsterResourceLibrary(): SharedHamsterResourceLibrary {
  const geoms = {
    thigh: new THREE.CapsuleGeometry(0.22, 0.2, 5, 10),
    foot: new THREE.SphereGeometry(0.22, 10, 8),
    sole: new THREE.CylinderGeometry(0.2, 0.21, 0.05, 10),
    torso: new THREE.SphereGeometry(0.92, 18, 16),
    belly: new THREE.SphereGeometry(0.76, 16, 14),
    tail: new THREE.SphereGeometry(0.23, 10, 10),
    teeShirt: new THREE.CylinderGeometry(0.91, 0.95, 0.54, 18),
    overallsBottom: new THREE.CylinderGeometry(0.96, 0.92, 0.56, 18),
    bibFront: new THREE.BoxGeometry(0.82, 0.48, 0.24),
    bibPocket: new THREE.BoxGeometry(0.46, 0.26, 0.06),
    strap: new THREE.BoxGeometry(0.14, 0.42, 0.92),
    brassBtn: new THREE.CylinderGeometry(0.065, 0.065, 0.05, 10),
    garmentShell: new THREE.CylinderGeometry(0.91, 0.98, 0.78, 18),
    placket: new THREE.BoxGeometry(0.12, 0.62, 0.08),
    cardiganBtn: new THREE.CylinderGeometry(0.06, 0.06, 0.04, 10),
    crest: new THREE.BoxGeometry(0.18, 0.2, 0.05),
    vTrim: new THREE.TorusGeometry(0.46, 0.05, 6, 14),
    hBar: new THREE.BoxGeometry(0.08, 0.34, 0.05),
    hCross: new THREE.BoxGeometry(0.24, 0.08, 0.05),
    lapel: new THREE.BoxGeometry(0.16, 0.38, 0.06),
    blazerBtn: new THREE.CylinderGeometry(0.055, 0.055, 0.04, 10),
    hoodCollar: new THREE.TorusGeometry(0.68, 0.16, 8, 16),
    hoodCord: new THREE.CylinderGeometry(0.028, 0.028, 0.34, 6),
    collarScarf: new THREE.TorusGeometry(0.64, 0.1, 8, 18),
    packBelt: new THREE.BoxGeometry(0.76, 0.28, 0.22),
    podTube: new THREE.CylinderGeometry(0.075, 0.075, 0.44, 10),
    head: new THREE.SphereGeometry(0.78, 20, 16),
    cheek: new THREE.SphereGeometry(0.44, 14, 12),
    blaze: new THREE.SphereGeometry(0.32, 12, 10),
    blush: new THREE.SphereGeometry(0.14, 8, 8),
    outerEar: new THREE.CylinderGeometry(0.28, 0.28, 0.14, 14),
    earRim: new THREE.TorusGeometry(0.26, 0.055, 8, 14),
    innerEar: new THREE.CylinderGeometry(0.19, 0.19, 0.15, 12),
    eye: new THREE.SphereGeometry(0.145, 12, 10),
    catchlightBig: new THREE.SphereGeometry(0.045, 8, 8),
    catchlightSmall: new THREE.SphereGeometry(0.024, 6, 6),
    browShort: new THREE.CapsuleGeometry(0.032, 0.09, 4, 8),
    browLong: new THREE.CapsuleGeometry(0.032, 0.12, 4, 8),
    goggleStrap: new THREE.TorusGeometry(0.64, 0.055, 6, 18),
    goggleFrame: new THREE.TorusGeometry(0.16, 0.042, 8, 14),
    goggleLens: new THREE.CircleGeometry(0.14, 12),
    goggleBridge: new THREE.BoxGeometry(0.16, 0.075, 0.06),
    snout: new THREE.SphereGeometry(0.25, 12, 10),
    nose: new THREE.SphereGeometry(0.09, 10, 8),
    buckTooth: new THREE.BoxGeometry(0.11, 0.11, 0.04),
    whisker: new THREE.CylinderGeometry(0.008, 0.008, 0.36, 5),
    leftArm: new THREE.CapsuleGeometry(0.18, 0.48, 6, 10),
    rightArm: new THREE.CapsuleGeometry(0.18, 0.42, 6, 10),
    paw: new THREE.SphereGeometry(0.175, 10, 8),
    heldCan: new THREE.CylinderGeometry(0.14, 0.14, 0.38, 10),
    receiver: new THREE.BoxGeometry(0.24, 0.3, 1.02),
    receiverStripe: new THREE.BoxGeometry(0.252, 0.1, 0.48),
    feedneckCollar: new THREE.CylinderGeometry(0.095, 0.105, 0.18, 12),
    bolt: new THREE.CylinderGeometry(0.072, 0.072, 0.46, 10),
    chamberBall: new THREE.SphereGeometry(0.085, 8, 8),
    barrelBack: new THREE.CylinderGeometry(0.078, 0.086, 0.68, 12),
    barrelTip: new THREE.CylinderGeometry(0.068, 0.076, 0.72, 12),
    muzzleBrake: new THREE.CylinderGeometry(0.086, 0.076, 0.18, 12),
    barrelBore: new THREE.CylinderGeometry(0.054, 0.054, 0.06, 10),
    flashCore: new THREE.SphereGeometry(0.22, 8, 8),
    flashCone: new THREE.ConeGeometry(0.19, 0.58, 8),
    flashRing: new THREE.TorusGeometry(0.24, 0.035, 6, 12),
    pistolGrip: new THREE.BoxGeometry(0.17, 0.4, 0.22),
    triggerGuard: new THREE.TorusGeometry(0.11, 0.024, 6, 12),
    foreGrip: new THREE.CylinderGeometry(0.078, 0.088, 0.38, 10),
    macroline: new THREE.CylinderGeometry(0.02, 0.02, 0.48, 6),
    hpaBottle: new THREE.CapsuleGeometry(0.18, 0.38, 6, 12),
    regulatorNeck: new THREE.CylinderGeometry(0.08, 0.1, 0.18, 10),
    hopperShell: new THREE.SphereGeometry(0.29, 12, 10),
    hopperBall: new THREE.SphereGeometry(0.075, 8, 8),
    speedFeed: new THREE.TorusGeometry(0.16, 0.034, 8, 14),
    teamGroundRing: new THREE.RingGeometry(0.92, 1.18, 22),
    canAuraRing: new THREE.RingGeometry(0.95, 1.35, 22),
    immunityBubble: new THREE.SphereGeometry(1.68, 16, 14),
    immunityInnerCore: new THREE.SphereGeometry(1.42, 14, 12),
    immunityRing: new THREE.TorusGeometry(1.65, 0.075, 8, 24),
    contactShadow: new THREE.CircleGeometry(1.08, 18)
  };

  // Soft radial grounded contact shadow disc (keeps hamsters anchored with 0 shadow-pass draw calls!)
  const sc = document.createElement('canvas');
  sc.width = 64;
  sc.height = 64;
  const sctx = sc.getContext('2d')!;
  const grad = sctx.createRadialGradient(32, 32, 4, 32, 32, 31);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.42)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.2)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 64, 64);
  const contactShadowTex = new THREE.CanvasTexture(sc);
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1
  });

  const sharedGeomsSet = new Set<THREE.BufferGeometry>(Object.values(geoms));
  const sharedMatsSet = new Set<THREE.Material>([contactShadowMat]);
  const sharedTexsSet = new Set<THREE.Texture>([contactShadowTex]);
  const matCache = new Map<string, THREE.Material>();

  const getStdMat = (
    key: string,
    params: THREE.MeshStandardMaterialParameters
  ): THREE.MeshStandardMaterial => {
    const existing = matCache.get(key);
    if (existing) return existing as THREE.MeshStandardMaterial;
    const mat = new THREE.MeshStandardMaterial(params);
    matCache.set(key, mat);
    sharedMatsSet.add(mat);
    return mat;
  };

  const getBasicMat = (
    key: string,
    params: THREE.MeshBasicMaterialParameters
  ): THREE.MeshBasicMaterial => {
    const existing = matCache.get(key);
    if (existing) return existing as THREE.MeshBasicMaterial;
    const mat = new THREE.MeshBasicMaterial(params);
    matCache.set(key, mat);
    sharedMatsSet.add(mat);
    return mat;
  };

  const dispose = () => {
    sharedGeomsSet.forEach((g) => g.dispose());
    sharedMatsSet.forEach((m) => m.dispose());
    sharedTexsSet.forEach((t) => t.dispose());
    matCache.clear();
  };

  return {
    geoms,
    contactShadowTex,
    contactShadowMat,
    sharedGeomsSet,
    sharedMatsSet,
    sharedTexsSet,
    matCache,
    getStdMat,
    getBasicMat,
    dispose
  };
}
