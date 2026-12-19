import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SumoFighterKey } from './Sumo3DCharacter';

// ============================================================================
// 1. ALPHA-PRESERVING GPU SELECTIVE BLOOM PIPELINE
// Radiates authentic WebGL UnrealBloomPass glow around bright fireballs, lasers,
// motion trails, lightning & sparks while preserving 100% transparent beach backdrop.
// Skipped cleanly when isSoftwareGl === true.
// ============================================================================

export interface AlphaSafeBloomPipeline {
  render: (bloomBoost: number) => void;
  setSize: (width: number, height: number, pixelRatio: number) => void;
  dispose: () => void;
}

const CopyTextureShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tSource: { value: null as THREE.Texture | null },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tSource;
    varying vec2 vUv;
    void main() {
      gl_FragColor = texture2D(tSource, vUv);
    }
  `,
};

const AlphaBloomCompositeShader = {
  uniforms: {
    tBase: { value: null as THREE.Texture | null },
    tBloomed: { value: null as THREE.Texture | null },
    uBloomBoost: { value: 0.72 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tBase;
    uniform sampler2D tBloomed;
    uniform float uBloomBoost;
    varying vec2 vUv;
    void main() {
      vec4 base = texture2D(tBase, vUv);
      vec4 bloomed = texture2D(tBloomed, vUv);
      vec3 pureBloom = max(vec3(0.0), bloomed.rgb - base.rgb) * uBloomBoost;
      float bloomLum = max(max(pureBloom.r, pureBloom.g), pureBloom.b);
      float outAlpha = clamp(max(base.a, bloomLum * 0.28), 0.0, 1.0);
      gl_FragColor = vec4(base.rgb + pureBloom, outAlpha);
    }
  `,
};

export function createAlphaSafeBloomPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  width: number,
  height: number,
  pixelRatio: number
): AlphaSafeBloomPipeline | null {
  try {
    const rtW = Math.max(2, Math.floor(width * pixelRatio));
    const rtH = Math.max(2, Math.floor(height * pixelRatio));

    const baseTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
    });
    if (renderer.capabilities.isWebGL2) {
      baseTarget.samples = 4;
    }

    const bloomRT = new THREE.WebGLRenderTarget(
      Math.max(2, Math.floor(rtW * 0.5)),
      Math.max(2, Math.floor(rtH * 0.5)),
      {
        type: THREE.HalfFloatType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
      }
    );

    const bloomComposer = new EffectComposer(renderer, bloomRT);
    bloomComposer.renderToScreen = false;

    const copyPass = new ShaderPass(CopyTextureShader);
    copyPass.uniforms.tSource.value = baseTarget.texture;
    bloomComposer.addPass(copyPass);

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(2, Math.floor(width * 0.5)), Math.max(2, Math.floor(height * 0.5))),
      0.85, // strength
      0.55, // radius
      0.78  // threshold — only bright glowing VFX, lasers, fireballs, lightning & rim highlights bloom
    );
    bloomComposer.addPass(bloomPass);

    // Fullscreen composite quad rendered straight to the transparent WebGL canvas
    const compScene = new THREE.Scene();
    const compCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const compGeo = new THREE.PlaneGeometry(2, 2);
    const compMat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(AlphaBloomCompositeShader.uniforms),
      vertexShader: AlphaBloomCompositeShader.vertexShader,
      fragmentShader: AlphaBloomCompositeShader.fragmentShader,
      transparent: false,
      depthTest: false,
      depthWrite: false,
    });
    const compQuad = new THREE.Mesh(compGeo, compMat);
    compScene.add(compQuad);

    const render = (bloomBoost: number) => {
      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(baseTarget);
      renderer.clear(true, true, false);
      renderer.render(scene, camera);

      copyPass.uniforms.tSource.value = baseTarget.texture;
      bloomComposer.render();

      compMat.uniforms.tBase.value = baseTarget.texture;
      compMat.uniforms.tBloomed.value = bloomComposer.readBuffer.texture;
      compMat.uniforms.uBloomBoost.value = bloomBoost;

      renderer.setRenderTarget(null);
      renderer.clear(true, true, false);
      renderer.render(compScene, compCamera);
    };

    const setSize = (w: number, h: number, pr: number) => {
      const nw = Math.max(2, Math.floor(w * pr));
      const nh = Math.max(2, Math.floor(h * pr));
      baseTarget.setSize(nw, nh);
      bloomComposer.setSize(Math.max(2, Math.floor(w * 0.5)), Math.max(2, Math.floor(h * 0.5)));
      bloomPass.resolution.set(Math.max(2, Math.floor(w * 0.5)), Math.max(2, Math.floor(h * 0.5)));
    };

    const dispose = () => {
      baseTarget.dispose();
      bloomRT.dispose();
      bloomPass.dispose();
      bloomComposer.dispose();
      compGeo.dispose();
      compMat.dispose();
    };

    return { render, setSize, dispose };
  } catch (err) {
    console.warn('AlphaSafeBloomPipeline unavailable, falling back to direct renderer:', err);
    return null;
  }
}

// ============================================================================
// 2. GLOWING 3D LIMB & WEAPON MOTION RIBBON TRAILS (Zero Per-Frame Allocations)
// Sweeps luminous additive light arcs behind punches, kicks, jumps & soccer shots.
// ============================================================================

const TRAIL_SEGMENTS = 16;

interface SingleRibbonTrail {
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshBasicMaterial;
  positions: Float32Array;
  pointsA: THREE.Vector3[];
  pointsB: THREE.Vector3[];
  activeCount: number;
  fadeTimer: number;
  maxFade: number;
}

export interface LimbMotionTrailRig {
  group: THREE.Group;
  emitSample: (
    channel: 0 | 1,
    x: number,
    y: number,
    z: number,
    width: number,
    colorHex: string
  ) => void;
  clearChannel: (channel: 0 | 1) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

function createRibbonGradientTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Horizontal fade: head (u=0) bright white-hot -> tail (u=1) transparent
    const hGrad = ctx.createLinearGradient(0, 0, 128, 0);
    hGrad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
    hGrad.addColorStop(0.28, 'rgba(255, 255, 255, 0.88)');
    hGrad.addColorStop(0.7, 'rgba(255, 255, 255, 0.35)');
    hGrad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, 128, 64);

    // Soften vertical edges with destination-in gradient
    ctx.globalCompositeOperation = 'destination-in';
    const vGrad = ctx.createLinearGradient(0, 0, 0, 64);
    vGrad.addColorStop(0, 'rgba(255, 255, 255, 0.0)');
    vGrad.addColorStop(0.25, 'rgba(255, 255, 255, 0.95)');
    vGrad.addColorStop(0.5, 'rgba(255, 255, 255, 1.0)');
    vGrad.addColorStop(0.75, 'rgba(255, 255, 255, 0.95)');
    vGrad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, 128, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLimbMotionTrailRig(): LimbMotionTrailRig {
  const group = new THREE.Group();
  const ribbonTex = createRibbonGradientTexture();

  const buildRibbon = (): SingleRibbonTrail => {
    const vertCount = TRAIL_SEGMENTS * 2;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    for (let i = 0; i < TRAIL_SEGMENTS; i++) {
      const u = i / (TRAIL_SEGMENTS - 1);
      uvs[i * 4 + 0] = u;
      uvs[i * 4 + 1] = 0;
      uvs[i * 4 + 2] = u;
      uvs[i * 4 + 3] = 1;
      if (i < TRAIL_SEGMENTS - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(indices);

    const material = new THREE.MeshBasicMaterial({
      map: ribbonTex,
      color: new THREE.Color('#38bdf8'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = false;
    mesh.frustumCulled = false;
    group.add(mesh);

    const pointsA: THREE.Vector3[] = [];
    const pointsB: THREE.Vector3[] = [];
    for (let i = 0; i < TRAIL_SEGMENTS; i++) {
      pointsA.push(new THREE.Vector3());
      pointsB.push(new THREE.Vector3());
    }

    return {
      mesh,
      geometry,
      material,
      positions,
      pointsA,
      pointsB,
      activeCount: 0,
      fadeTimer: 0,
      maxFade: 0.28,
    };
  };

  const ribbons: [SingleRibbonTrail, SingleRibbonTrail] = [buildRibbon(), buildRibbon()];

  const syncRibbonGeometry = (r: SingleRibbonTrail) => {
    const posAttr = r.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < TRAIL_SEGMENTS; i++) {
      const idx = Math.min(i, Math.max(0, r.activeCount - 1));
      const a = r.pointsA[idx];
      const b = r.pointsB[idx];
      const off = i * 6;
      r.positions[off + 0] = a.x;
      r.positions[off + 1] = a.y;
      r.positions[off + 2] = a.z;
      r.positions[off + 3] = b.x;
      r.positions[off + 4] = b.y;
      r.positions[off + 5] = b.z;
    }
    posAttr.needsUpdate = true;
  };

  const emitSample = (
    channel: 0 | 1,
    x: number,
    y: number,
    z: number,
    width: number,
    colorHex: string
  ) => {
    const r = ribbons[channel];
    r.material.color.set(colorHex);

    // Shift existing history backward
    for (let i = TRAIL_SEGMENTS - 1; i > 0; i--) {
      r.pointsA[i].copy(r.pointsA[i - 1]);
      r.pointsB[i].copy(r.pointsB[i - 1]);
    }
    r.pointsA[0].set(x, y + width * 0.5, z + 0.04);
    r.pointsB[0].set(x, y - width * 0.5, z - 0.04);

    if (r.activeCount === 0) {
      for (let i = 1; i < TRAIL_SEGMENTS; i++) {
        r.pointsA[i].copy(r.pointsA[0]);
        r.pointsB[i].copy(r.pointsB[0]);
      }
    }
    r.activeCount = Math.min(TRAIL_SEGMENTS, r.activeCount + 1);
    r.fadeTimer = r.maxFade;
    r.mesh.visible = true;
    r.material.opacity = 0.92;
    syncRibbonGeometry(r);
  };

  const clearChannel = (channel: 0 | 1) => {
    const r = ribbons[channel];
    r.activeCount = 0;
  };

  const update = (dt: number) => {
    for (let c = 0; c < 2; c++) {
      const r = ribbons[c];
      if (!r.mesh.visible) continue;
      r.fadeTimer = Math.max(0, r.fadeTimer - dt);
      r.material.opacity = (r.fadeTimer / r.maxFade) * 0.9;
      if (r.fadeTimer <= 0) {
        r.mesh.visible = false;
        r.activeCount = 0;
      }
    }
  };

  const dispose = () => {
    ribbonTex.dispose();
    ribbons.forEach((r) => {
      r.geometry.dispose();
      r.material.dispose();
    });
  };

  return { group, emitSample, clearChannel, update, dispose };
}

// ============================================================================
// 3. CHARACTER-SPECIFIC 3D VFX RIG (Confetti, Petals, Embers, Stadium Flashes
//    & Dramatic Finisher Spotlights) — InstancedMesh & Zero Per-Frame GC
// ============================================================================

const CONFETTI_COUNT = 64;
const SIGNATURE_PARTICLE_COUNT = 32;
const FLASH_SPRITE_COUNT = 6;

interface InstancedParticleState {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  scale: number;
  life: number;
  maxLife: number;
  gravity: number;
  drag: number;
}

interface FlashSpriteState {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  baseScale: number;
}

export interface CharacterCinematicVfxRig {
  group: THREE.Group;
  spotlight: THREE.SpotLight;
  triggerCharacterImpactBurst: (
    fighterKey: SumoFighterKey,
    x: number,
    y: number,
    dir: 1 | -1,
    isHeavyOrKO: boolean
  ) => void;
  triggerVictoryCelebration: (
    fighterKey: SumoFighterKey,
    centerX: number
  ) => void;
  setSpotlightFocus: (
    active: boolean,
    targetX: number,
    colorHex: string,
    intensityFactor: number
  ) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

const FIGHTER_CONFETTI_PALETTES: Record<string, string[]> = {
  ronaldo: ['#10b981', '#facc15', '#ef4444', '#ffffff'],
  messi: ['#38bdf8', '#ffffff', '#facc15', '#60a5fa'],
  warrior_mouse: ['#ef4444', '#f8fafc', '#fb7185', '#facc15'],
  fighter: ['#f59e0b', '#fef08a', '#dc2626', '#ffffff'],
  finn: ['#38bdf8', '#22c55e', '#facc15', '#ffffff'],
  shrimpken: ['#fb923c', '#fde047', '#ef4444', '#ffffff'],
  hamster_english: ['#f59e0b', '#38bdf8', '#ef4444', '#fde047'],
  mia: ['#ec4899', '#f472b6', '#fde047', '#ffffff'],
  mike: ['#f97316', '#38bdf8', '#facc15', '#ffffff'],
  annie: ['#a855f7', '#f472b6', '#38bdf8', '#ffffff'],
  cyber_bot: ['#22d3ee', '#38bdf8', '#ffffff', '#818cf8'],
  shadow_ninja: ['#f472b6', '#a855f7', '#fb7185', '#ffffff'],
  dragon_knight: ['#ef4444', '#f97316', '#facc15', '#ffffff'],
};

function createStarFlashTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    // Soft radial bloom core
    const rad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    rad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    rad.addColorStop(0.25, 'rgba(255, 248, 210, 0.82)');
    rad.addColorStop(0.6, 'rgba(255, 220, 120, 0.22)');
    rad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, 128, 128);

    // Crisp 4-point stadium camera lens-flare cross
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.beginPath();
    ctx.moveTo(64, 4);
    ctx.lineTo(69, 59);
    ctx.lineTo(124, 64);
    ctx.lineTo(69, 69);
    ctx.lineTo(64, 124);
    ctx.lineTo(59, 69);
    ctx.lineTo(4, 64);
    ctx.lineTo(59, 59);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSpotlightConeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
    grad.addColorStop(0.55, 'rgba(255, 250, 220, 0.16)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCharacterCinematicVfxRig(
  scene: THREE.Scene
): CharacterCinematicVfxRig {
  const group = new THREE.Group();
  scene.add(group);

  // Reusable scratch objects (zero per-frame allocations)
  const _dummy = new THREE.Object3D();
  const _color = new THREE.Color();

  // 1. Dramatic Theatrical Spotlight (real SpotLight + volumetric beam cone)
  const spotlight = new THREE.SpotLight('#fff4d6', 0, 22, Math.PI * 0.24, 0.65, 1.2);
  spotlight.position.set(0, 8.6, 3.2);
  spotlight.target.position.set(0, 1.2, 0);
  scene.add(spotlight);
  scene.add(spotlight.target);

  const coneTex = createSpotlightConeTexture();
  const coneGeo = new THREE.ConeGeometry(2.35, 7.6, 24, 1, true);
  const coneMat = new THREE.MeshBasicMaterial({
    map: coneTex,
    color: new THREE.Color('#fde68a'),
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const coneMesh = new THREE.Mesh(coneGeo, coneMat);
  coneMesh.position.set(0, 3.8, 0.15);
  coneMesh.visible = false;
  group.add(coneMesh);

  // 2. 64-Piece 3D Tumbling Stadium Victory Confetti (InstancedMesh)
  const confettiGeo = new THREE.PlaneGeometry(0.22, 0.12);
  const confettiMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const confettiInst = new THREE.InstancedMesh(confettiGeo, confettiMat, CONFETTI_COUNT);
  confettiInst.frustumCulled = false;
  confettiInst.visible = false;
  group.add(confettiInst);

  const confettiStates: InstancedParticleState[] = [];
  for (let i = 0; i < CONFETTI_COUNT; i++) {
    confettiStates.push({
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      rot: new THREE.Euler(),
      rotVel: new THREE.Vector3(),
      scale: 1,
      life: 0,
      maxLife: 1.8,
      gravity: 4.2,
      drag: 1.6,
    });
    _dummy.scale.setScalar(0);
    _dummy.updateMatrix();
    confettiInst.setMatrixAt(i, _dummy.matrix);
    confettiInst.setColorAt(i, _color.set('#ffffff'));
  }
  confettiInst.instanceMatrix.needsUpdate = true;
  if (confettiInst.instanceColor) confettiInst.instanceColor.needsUpdate = true;

  // 3. 32-Piece Character Signature Particles (Petals / Stars / Plasma Shards)
  const sigGeo = new THREE.OctahedronGeometry(0.14, 0);
  const sigMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sigInst = new THREE.InstancedMesh(sigGeo, sigMat, SIGNATURE_PARTICLE_COUNT);
  sigInst.frustumCulled = false;
  sigInst.visible = false;
  group.add(sigInst);

  const sigStates: InstancedParticleState[] = [];
  for (let i = 0; i < SIGNATURE_PARTICLE_COUNT; i++) {
    sigStates.push({
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      rot: new THREE.Euler(),
      rotVel: new THREE.Vector3(),
      scale: 1,
      life: 0,
      maxLife: 0.85,
      gravity: 2.2,
      drag: 1.8,
    });
    _dummy.scale.setScalar(0);
    _dummy.updateMatrix();
    sigInst.setMatrixAt(i, _dummy.matrix);
    sigInst.setColorAt(i, _color.set('#ffffff'));
  }
  sigInst.instanceMatrix.needsUpdate = true;
  if (sigInst.instanceColor) sigInst.instanceColor.needsUpdate = true;

  // 4. 6 Stadium Camera Flash Lens-Flare Sprites
  const flashTex = createStarFlashTexture();
  const flashGeo = new THREE.PlaneGeometry(1.1, 1.1);
  const flashSprites: FlashSpriteState[] = [];
  for (let i = 0; i < FLASH_SPRITE_COUNT; i++) {
    const mat = new THREE.MeshBasicMaterial({
      map: flashTex,
      color: new THREE.Color('#fffbeb'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(flashGeo, mat);
    mesh.visible = false;
    group.add(mesh);
    flashSprites.push({
      mesh,
      mat,
      life: 0,
      maxLife: 0.28,
      baseScale: 1,
    });
  }

  let flashBurstTimer = 0;
  let flashBurstCenterX = 0;
  let nextFlashSpawnIn = 0;
  let flashCursor = 0;

  const spawnCameraFlash = (x: number, y: number, scale: number, colorHex = '#fffbeb') => {
    const fs = flashSprites[flashCursor % flashSprites.length];
    flashCursor++;
    fs.maxLife = 0.22 + Math.random() * 0.14;
    fs.life = fs.maxLife;
    fs.baseScale = scale;
    fs.mat.color.set(colorHex);
    fs.mat.opacity = 1;
    fs.mesh.position.set(x, y, 0.72 + Math.random() * 0.35);
    fs.mesh.rotation.z = Math.random() * Math.PI;
    fs.mesh.scale.setScalar(scale * 0.5);
    fs.mesh.visible = true;
  };

  const triggerCharacterImpactBurst = (
    fighterKey: SumoFighterKey,
    x: number,
    y: number,
    dir: 1 | -1,
    isHeavyOrKO: boolean
  ) => {
    const palette = FIGHTER_CONFETTI_PALETTES[fighterKey] || FIGHTER_CONFETTI_PALETTES.ronaldo;
    const isPetalStyle =
      fighterKey === 'shadow_ninja' || fighterKey === 'fighter' || fighterKey === 'warrior_mouse';
    const isElectricStyle =
      fighterKey === 'cyber_bot' || fighterKey === 'finn' || fighterKey === 'dragon_knight';

    const count = isHeavyOrKO ? SIGNATURE_PARTICLE_COUNT : 18;
    sigInst.visible = true;

    for (let i = 0; i < count; i++) {
      const s = sigStates[i];
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const speed = (isHeavyOrKO ? 5.6 : 3.8) + Math.random() * 3.8;
      s.maxLife = (isPetalStyle ? 1.05 : 0.72) + Math.random() * 0.35;
      s.life = s.maxLife;
      s.pos.set(
        x + (Math.random() - 0.5) * 0.45,
        y + (Math.random() - 0.5) * 0.45,
        0.35 + (Math.random() - 0.5) * 0.4
      );
      s.vel.set(
        Math.cos(angle) * speed * 0.85 + dir * 2.1,
        Math.sin(angle) * speed * 0.75 + (isPetalStyle ? 2.4 : 1.6),
        (Math.random() - 0.5) * 2.4
      );
      s.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      s.rotVel.set(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14
      );
      s.scale = isPetalStyle ? 1.15 : isElectricStyle ? 1.35 : 1.05;
      s.gravity = isPetalStyle ? 1.6 : isElectricStyle ? 6.2 : 4.2;
      s.drag = isPetalStyle ? 2.4 : 1.3;

      _color.set(palette[i % palette.length]);
      sigInst.setColorAt(i, _color);
    }
    if (sigInst.instanceColor) sigInst.instanceColor.needsUpdate = true;

    // Pop stadium camera flashes on Ronaldo / Messi big strikes or any K.O.
    if (isHeavyOrKO || fighterKey === 'ronaldo' || fighterKey === 'messi') {
      spawnCameraFlash(x, y + 0.25, isHeavyOrKO ? 2.1 : 1.35, palette[1] || '#fde047');
      if (isHeavyOrKO) {
        flashBurstTimer = 1.45;
        flashBurstCenterX = x;
        nextFlashSpawnIn = 0.08;
      }
    }
  };

  const triggerVictoryCelebration = (fighterKey: SumoFighterKey, centerX: number) => {
    const palette = FIGHTER_CONFETTI_PALETTES[fighterKey] || FIGHTER_CONFETTI_PALETTES.ronaldo;
    confettiInst.visible = true;

    for (let i = 0; i < CONFETTI_COUNT; i++) {
      const c = confettiStates[i];
      const spread = (Math.random() - 0.5) * 5.6;
      c.maxLife = 2.4 + Math.random() * 1.4;
      c.life = c.maxLife;
      c.pos.set(
        centerX + (Math.random() - 0.5) * 1.6,
        3.9 + Math.random() * 1.5,
        (Math.random() - 0.5) * 1.8
      );
      c.vel.set(
        spread * 0.72,
        1.2 + Math.random() * 2.8,
        (Math.random() - 0.5) * 2.0
      );
      c.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      c.rotVel.set(
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 12,
        (Math.random() - 0.5) * 10
      );
      c.scale = 0.85 + Math.random() * 0.8;
      c.gravity = 2.6 + Math.random() * 1.4;
      c.drag = 1.8;

      _color.set(palette[i % palette.length]);
      confettiInst.setColorAt(i, _color);
    }
    if (confettiInst.instanceColor) confettiInst.instanceColor.needsUpdate = true;

    // Trigger rapid stadium paparazzi flashes around the champion!
    flashBurstTimer = 2.2;
    flashBurstCenterX = centerX;
    nextFlashSpawnIn = 0.04;
    spawnCameraFlash(centerX - 0.8, 2.5, 1.85, '#ffffff');
    spawnCameraFlash(centerX + 0.85, 2.2, 1.65, palette[1] || '#fde047');
  };

  let targetSpotX = 0;
  let currentSpotX = 0;
  let targetSpotIntensity = 0;
  let currentSpotIntensity = 0;
  let currentConeOpacity = 0;

  const setSpotlightFocus = (
    active: boolean,
    targetX: number,
    colorHex: string,
    intensityFactor: number
  ) => {
    targetSpotX = targetX;
    targetSpotIntensity = active ? intensityFactor : 0;
    if (active) {
      spotlight.color.set(colorHex);
      coneMat.color.set(colorHex);
    }
  };

  const update = (dt: number, elapsed: number) => {
    // 1. Smoothly damp theatrical spotlight position & intensity
    currentSpotX = THREE.MathUtils.damp(currentSpotX, targetSpotX, 7.5, dt);
    currentSpotIntensity = THREE.MathUtils.damp(currentSpotIntensity, targetSpotIntensity, 6.5, dt);

    spotlight.position.x = currentSpotX;
    spotlight.target.position.x = currentSpotX;
    spotlight.target.updateMatrixWorld();
    spotlight.intensity = currentSpotIntensity * 58;

    currentConeOpacity = currentSpotIntensity * (0.48 + Math.sin(elapsed * 8) * 0.05);
    coneMesh.visible = currentConeOpacity > 0.015;
    if (coneMesh.visible) {
      coneMesh.position.x = currentSpotX;
      coneMat.opacity = currentConeOpacity;
    }

    // 2. Update 3D Confetti
    if (confettiInst.visible) {
      let anyAlive = false;
      for (let i = 0; i < CONFETTI_COUNT; i++) {
        const c = confettiStates[i];
        if (c.life <= 0) {
          _dummy.scale.setScalar(0);
          _dummy.updateMatrix();
          confettiInst.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        anyAlive = true;
        c.life -= dt;
        const dragMul = Math.exp(-c.drag * dt);
        c.vel.x *= dragMul;
        c.vel.z *= dragMul;
        c.vel.y -= c.gravity * dt;
        c.vel.x += Math.sin(elapsed * 5 + i) * 0.9 * dt;
        c.pos.addScaledVector(c.vel, dt);
        if (c.pos.y < 0.04) {
          c.pos.y = 0.04;
          c.vel.set(0, 0, 0);
        } else {
          c.rot.x += c.rotVel.x * dt;
          c.rot.y += c.rotVel.y * dt;
          c.rot.z += c.rotVel.z * dt;
        }
        const fadeScale = Math.min(1, c.life / 0.45) * c.scale;
        _dummy.position.copy(c.pos);
        _dummy.rotation.copy(c.rot);
        _dummy.scale.set(fadeScale, fadeScale, fadeScale);
        _dummy.updateMatrix();
        confettiInst.setMatrixAt(i, _dummy.matrix);
      }
      confettiInst.instanceMatrix.needsUpdate = true;
      if (!anyAlive) confettiInst.visible = false;
    }

    // 3. Update Character Signature Specialty Particles
    if (sigInst.visible) {
      let anyAlive = false;
      for (let i = 0; i < SIGNATURE_PARTICLE_COUNT; i++) {
        const s = sigStates[i];
        if (s.life <= 0) {
          _dummy.scale.setScalar(0);
          _dummy.updateMatrix();
          sigInst.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        anyAlive = true;
        s.life -= dt;
        const dragMul = Math.exp(-s.drag * dt);
        s.vel.x *= dragMul;
        s.vel.z *= dragMul;
        s.vel.y -= s.gravity * dt;
        s.pos.addScaledVector(s.vel, dt);
        s.rot.x += s.rotVel.x * dt;
        s.rot.y += s.rotVel.y * dt;
        s.rot.z += s.rotVel.z * dt;
        const ratio = Math.max(0, s.life / s.maxLife);
        _dummy.position.copy(s.pos);
        _dummy.rotation.copy(s.rot);
        _dummy.scale.set(s.scale * ratio * 0.9, s.scale * ratio * 1.45, s.scale * ratio * 0.45);
        _dummy.updateMatrix();
        sigInst.setMatrixAt(i, _dummy.matrix);
      }
      sigInst.instanceMatrix.needsUpdate = true;
      if (!anyAlive) sigInst.visible = false;
    }

    // 4. Update Stadium Camera Flash Sprites
    if (flashBurstTimer > 0) {
      flashBurstTimer = Math.max(0, flashBurstTimer - dt);
      nextFlashSpawnIn -= dt;
      if (nextFlashSpawnIn <= 0) {
        nextFlashSpawnIn = 0.14 + Math.random() * 0.18;
        spawnCameraFlash(
          flashBurstCenterX + (Math.random() - 0.5) * 3.6,
          1.2 + Math.random() * 2.2,
          1.15 + Math.random() * 0.95,
          Math.random() > 0.4 ? '#ffffff' : '#fef08a'
        );
      }
    }

    for (let i = 0; i < flashSprites.length; i++) {
      const fs = flashSprites[i];
      if (fs.life <= 0) continue;
      fs.life = Math.max(0, fs.life - dt);
      const prog = 1 - fs.life / fs.maxLife;
      const sc = fs.baseScale * (0.55 + Math.sin(prog * Math.PI) * 0.9);
      fs.mesh.scale.setScalar(sc);
      fs.mesh.rotation.z += dt * 4.5;
      fs.mat.opacity = Math.max(0, 1 - prog * prog);
      if (fs.life <= 0) {
        fs.mesh.visible = false;
      }
    }
  };

  const dispose = () => {
    scene.remove(spotlight);
    scene.remove(spotlight.target);
    scene.remove(group);
    coneTex.dispose();
    coneGeo.dispose();
    coneMat.dispose();
    confettiGeo.dispose();
    confettiMat.dispose();
    sigGeo.dispose();
    sigMat.dispose();
    flashTex.dispose();
    flashGeo.dispose();
    flashSprites.forEach((f) => f.mat.dispose());
  };

  return {
    group,
    spotlight,
    triggerCharacterImpactBurst,
    triggerVictoryCelebration,
    setSpotlightFocus,
    update,
    dispose,
  };
}
