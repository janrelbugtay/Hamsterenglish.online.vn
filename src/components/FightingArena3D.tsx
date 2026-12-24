import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  SumoCharacterType,
  SumoFighterKey,
  NormalizedFighterInstance,
  resolveSumoFighterKey,
  loadFighterGlbAsset,
  buildNormalizedFighterInstance,
  playNormalizedFighterClip,
  detectSoftwareWebGL,
} from './Sumo3DCharacter';
import {
  playFighterBattleCry,
  playFighterSignatureVoice,
  playFightingSFX,
  preloadCustomFighterVoices,
} from '../utils/fightingAudio';
import {
  ClassroomPropKind,
  CLASSROOM_PROP_KINDS,
  CLASSROOM_PROP_LABELS,
  createClassroomPropRig,
  createKamehamehaRig,
  createShrimpkenFlightRig,
  createLaserEyesRig,
} from './FightingArenaProps3D';
import {
  createLimbMotionTrailRig,
  createCharacterCinematicVfxRig,
} from './FightingArenaVFX3D';
import { buildProceduralFighterAsset } from './ProceduralFighters3D';
import {
  getGraphicsPerfProfile,
  subscribeGraphicsPerfProfile,
  reportArenaFrameDeltaMs,
  reportWebGLContextLost,
  pauseFpsSamplingFor,
  GraphicsPerfProfile,
} from '../utils/mobileGraphicsPerf';
import { FightingArena2DFallback } from './FightingArena2DFallback';

export type FightingStrikeStyle = 'punch' | 'kick' | 'jump_kick' | 'super_combo';
export type FightingProjectileType =
  | 'none'
  | 'soccer_ball'
  | 'shuriken'
  | 'katana_wave'
  | 'classroom_prop'
  | 'kamehameha'
  | 'sky_dash'
  | 'laser_eyes'
  | 'hamster_tackle'
  | 'hamster_lift_throw';

export interface FightingAttackEvent {
  id: number;
  attacker: 'left' | 'right';
  move: 'Attack' | 'Kick';
  strikeStyle?: FightingStrikeStyle;
  damage: number;
  comboCount?: number;
  isCrit?: boolean;
  isRageArt?: boolean;
  defenderGuarded?: boolean;
  parriedDamage?: number;
  isRoundKO?: boolean;
  targetDefeated?: boolean;
}

export interface ArenaTeamMember {
  id: string;
  name: string;
  character: SumoCharacterType;
  isBot?: boolean;
}

export interface FightingArena3DProps {
  leftCharacter?: SumoCharacterType;
  rightCharacter?: SumoCharacterType;
  leftTeamMembers?: ArenaTeamMember[];
  rightTeamMembers?: ArenaTeamMember[];
  attackEvent?: FightingAttackEvent | null;
  leftStunned?: boolean;
  rightStunned?: boolean;
  leftFrozen?: boolean;
  rightFrozen?: boolean;
  leftShield?: boolean;
  rightShield?: boolean;
  leftRage?: number;
  rightRage?: number;
  leftRageActive?: boolean;
  rightRageActive?: boolean;
  roundWinnerSide?: 'left' | 'right' | null;
  leftHp?: number;
  rightHp?: number;
  leftStreak?: number;
  rightStreak?: number;
  winner?: string | null;
  leftName?: string;
  rightName?: string;
  compact?: boolean;
  mini?: boolean;
}

interface FloatingHitPopup {
  id: string;
  side: 'left' | 'right';
  text: string;
  sublabel?: string;
  comboTier: number;
  isKO: boolean;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  spin: number;
}

interface DustParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface ActiveAttackSequence {
  event: FightingAttackEvent;
  strikeStyle: FightingStrikeStyle;
  comboTier: 1 | 2 | 3;
  projectileType: FightingProjectileType;
  classroomPropKind?: ClassroomPropKind;
  ballLaunched: boolean;
  kameChargeStarted?: boolean;
  skyLaunchSfxFired?: boolean;
  liftSfxFired?: boolean;
  throwSfxFired?: boolean;
  stage1Started: boolean;
  stage2Started: boolean;
  stage3Started: boolean;
  elapsed: number;
  startX: number;
  strikeX: number;
  homeX: number;
  hit1Fired: boolean;
  hit2Fired: boolean;
  hit3Fired: boolean;
  lastDustTime: number;
  runEnd: number;
  stage1End: number;
  stage2End: number;
  strikeEnd: number;
  returnEnd: number;
  stage1TimeScale: number;
  stage2TimeScale: number;
  stage3TimeScale: number;
  ballLaunchAt: number;
  ballFlightDur: number;
}

// Heroic home stance & larger fighter scale with clean headroom so jumps & attacks never clip
const LEFT_HOME_X = -2.18;
const RIGHT_HOME_X = 2.18;
const FIGHTER_TARGET_HEIGHT = 3.42;

// Staggered team formation offsets for supporting teammates standing on their team's side (supports up to 6 per side, e.g. 4v4)
const SQUAD_SUPPORT_OFFSETS: Array<{ x: number; z: number; scale: number }> = [
  { x: 3.15, z: -0.58, scale: 0.94 }, // Teammate #2 (upper wing)
  { x: 3.30, z: 0.78, scale: 0.96 },  // Teammate #3 (lower wing)
  { x: 4.30, z: -0.10, scale: 0.90 }, // Teammate #4 (back anchor)
  { x: 4.55, z: -0.96, scale: 0.86 }, // Teammate #5 (far upper)
  { x: 4.68, z: 0.68, scale: 0.88 },  // Teammate #6 (far lower)
];
const MAX_RENDERED_SQUAD_PER_SIDE = 6;

function easeOutCubic(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - u, 3);
}

function easeInOutQuad(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 12, 64, 64, 60);
    grad.addColorStop(0, 'rgba(54, 34, 16, 0.58)');
    grad.addColorStop(0.55, 'rgba(54, 34, 16, 0.28)');
    grad.addColorStop(1, 'rgba(54, 34, 16, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(canvas);
}

function createSlashArcTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    ctx.save();
    ctx.translate(128, 128);
    const grad = ctx.createRadialGradient(0, 0, 44, 0, 0, 124);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    grad.addColorStop(0.42, 'rgba(255, 244, 195, 0.62)');
    grad.addColorStop(0.74, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.9, 'rgba(255, 185, 70, 0.85)');
    grad.addColorStop(1, 'rgba(255, 100, 30, 0)');

    ctx.beginPath();
    ctx.arc(0, 0, 122, -Math.PI * 0.72, Math.PI * 0.46, false);
    ctx.arc(-15, 6, 84, Math.PI * 0.46, -Math.PI * 0.72, true);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAuraRingTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    const grad = ctx.createRadialGradient(128, 128, 42, 128, 128, 122);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.55, 'rgba(255,215,90,0.22)');
    grad.addColorStop(0.78, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.92, 'rgba(255,140,40,0.65)');
    grad.addColorStop(1, 'rgba(255,120,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLightningBoltGeometry(seed: number): THREE.BufferGeometry {
  const points: THREE.Vector3[] = [];
  const segs = 7;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const jitterX = i === 0 || i === segs ? 0 : Math.sin(seed * 7.3 + i * 3.9) * 0.34;
    const jitterZ = i === 0 || i === segs ? 0 : Math.cos(seed * 5.1 + i * 4.7) * 0.24;
    points.push(new THREE.Vector3(jitterX, t * 2.55, jitterZ));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.TubeGeometry(curve, 14, 0.042, 5, false);
}

export const FightingArena3D: React.FC<FightingArena3DProps> = ({
  leftCharacter = 'messi',
  rightCharacter = 'ronaldo',
  leftTeamMembers,
  rightTeamMembers,
  attackEvent = null,
  leftStunned = false,
  rightStunned = false,
  leftFrozen = false,
  rightFrozen = false,
  leftShield = false,
  rightShield = false,
  leftRage = 0,
  rightRage = 0,
  leftRageActive = false,
  rightRageActive = false,
  roundWinnerSide = null,
  leftHp = 100,
  rightHp = 100,
  leftStreak = 0,
  rightStreak = 0,
  winner = null,
  leftName = 'Messi GOAT',
  rightName = 'Ronaldo',
  compact = false,
  mini = false,
}) => {
  const [perfProfile, setPerfProfile] = useState<GraphicsPerfProfile>(() =>
    getGraphicsPerfProfile()
  );
  const perfProfileRef = useRef<GraphicsPerfProfile>(perfProfile);
  perfProfileRef.current = perfProfile;

  useEffect(() => {
    return subscribeGraphicsPerfProfile((next) => {
      perfProfileRef.current = next;
      setPerfProfile(next);
    });
  }, []);

  const effectiveMaxSquad = Math.min(MAX_RENDERED_SQUAD_PER_SIDE, perfProfile.maxSquadPerSide);
  const leftSquadKeys: SumoFighterKey[] =
    Array.isArray(leftTeamMembers) && leftTeamMembers.length > 0
      ? leftTeamMembers
          .slice(0, effectiveMaxSquad)
          .map((m) => resolveSumoFighterKey(m.character, 'left'))
      : [resolveSumoFighterKey(leftCharacter, 'left')];
  const rightSquadKeys: SumoFighterKey[] =
    Array.isArray(rightTeamMembers) && rightTeamMembers.length > 0
      ? rightTeamMembers
          .slice(0, effectiveMaxSquad)
          .map((m) => resolveSumoFighterKey(m.character, 'right'))
      : [resolveSumoFighterKey(rightCharacter, 'right')];

  const leftKey: SumoFighterKey = leftSquadKeys[0];
  const rightKey: SumoFighterKey = rightSquadKeys[0];
  const leftSquadSig = leftSquadKeys.join(',');
  const rightSquadSig = rightSquadKeys.join(',');

  const mountRef = useRef<HTMLDivElement | null>(null);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [popups, setPopups] = useState<FloatingHitPopup[]>([]);
  const [koSlowMoActive, setKoSlowMoActive] = useState(false);
  const [impactBurst, setImpactBurst] = useState<{
    tier: 2 | 3 | 4;
    label: string;
    key: number;
  } | null>(null);

  const propsRef = useRef({
    leftStunned,
    rightStunned,
    leftFrozen,
    rightFrozen,
    leftShield,
    rightShield,
    leftRage,
    rightRage,
    leftRageActive,
    rightRageActive,
    roundWinnerSide,
    leftHp,
    rightHp,
    winner,
    leftName,
    rightName,
  });

  useEffect(() => {
    propsRef.current = {
      leftStunned,
      rightStunned,
      leftFrozen,
      rightFrozen,
      leftShield,
      rightShield,
      leftRage,
      rightRage,
      leftRageActive,
      rightRageActive,
      roundWinnerSide,
      leftHp,
      rightHp,
      winner,
      leftName,
      rightName,
    };
  }, [
    leftStunned,
    rightStunned,
    leftFrozen,
    rightFrozen,
    leftShield,
    rightShield,
    leftRage,
    rightRage,
    leftRageActive,
    rightRageActive,
    roundWinnerSide,
    leftHp,
    rightHp,
    winner,
    leftName,
    rightName,
  ]);

  const attackQueueRef = useRef<FightingAttackEvent[]>([]);
  const lastQueuedAttackIdRef = useRef<number>(-1);

  useEffect(() => {
    if (attackEvent && attackEvent.id !== lastQueuedAttackIdRef.current) {
      lastQueuedAttackIdRef.current = attackEvent.id;
      // Queue incoming attacks so an ongoing kick or close-combat strike always finishes cleanly
      attackQueueRef.current = [...attackQueueRef.current.slice(-3), attackEvent];
    }
  }, [attackEvent]);

  const use2DFallback = perfProfile.use2DArena;

  useEffect(() => {
    if (use2DFallback) return;
    const container = mountRef.current;
    if (!container) return;

    const initialPerf = perfProfileRef.current;
    pauseFpsSamplingFor(2400);
    setModelsLoaded(false);
    const isSoftwareGl = detectSoftwareWebGL() || initialPerf.isSoftwareGl;
    const w = Math.max(200, container.clientWidth || 640);
    const h = Math.max(100, container.clientHeight || 240);

    const leftKeysForScene = leftSquadSig.split(',').filter(Boolean) as SumoFighterKey[];
    const rightKeysForScene = rightSquadSig.split(',').filter(Boolean) as SumoFighterKey[];
    const primaryKeys = Array.from(new Set([leftKeysForScene[0], rightKeysForScene[0]]));
    const supportKeys = Array.from(
      new Set([...leftKeysForScene.slice(1), ...rightKeysForScene.slice(1)])
    ).filter((k) => !primaryKeys.includes(k));
    const uniqueKeys = Array.from(new Set([...primaryKeys, ...supportKeys]));
    // Preload any custom user-uploaded / recorded voice clips for active fighters
    preloadCustomFighterVoices(uniqueKeys);
    // Load the 2 primary duelists FIRST at high priority so the 3D arena renders immediately
    // without blocking on extra squad teammates!
    const primaryAssetsPromise = Promise.all(
      primaryKeys.map((k, idx) =>
        loadFighterGlbAsset(k, { priority: 'high' })
          .catch((err) => {
            console.warn(`Fighter GLB "${k}" failed to load, using instant 3D fallback:`, err);
            return buildProceduralFighterAsset(idx % 2 === 0 ? 'cyber_bot' : 'dragon_knight');
          })
          .then((asset) => [k, asset] as const)
      )
    );

    const maxSideCount = Math.max(leftKeysForScene.length, rightKeysForScene.length, 1);
    const isSquadBattle = maxSideCount > 1;
    const squadCamExtraZ = isSquadBattle ? Math.min(2.85, (maxSideCount - 1) * 0.78) : 0;
    const squadBaseHeight =
      FIGHTER_TARGET_HEIGHT *
      (maxSideCount >= 4 ? 0.85 : maxSideCount === 3 ? 0.90 : maxSideCount === 2 ? 0.95 : 1.0);

    const scene = new THREE.Scene();
    const initialAspect = w / h;
    const computeBaseCamZ = (aspect: number) =>
      (7.58 + squadCamExtraZ) * Math.max(1, Math.min(1.56, 1.55 / Math.max(0.68, aspect)));
    const camera = new THREE.PerspectiveCamera(36, initialAspect, 0.1, 60);
    const baseCamPos = new THREE.Vector3(0, isSquadBattle ? 2.10 : 1.98, computeBaseCamZ(initialAspect));
    const baseLookAt = new THREE.Vector3(0, isSquadBattle ? 1.56 : 1.68, 0);
    const curCamPos = baseCamPos.clone();
    const curLookAt = baseLookAt.clone();
    const targetCamPos = baseCamPos.clone();
    const targetLookAt = baseLookAt.clone();
    camera.position.copy(baseCamPos);
    camera.lookAt(baseLookAt);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: initialPerf.antialias && !isSoftwareGl,
        alpha: true,
        powerPreference: initialPerf.isMobile ? 'default' : 'high-performance',
      });
    } catch {
      reportWebGLContextLost();
      setModelsLoaded(true);
      return;
    }

    renderer.setSize(w, h, false);
    renderer.domElement.style.position = 'absolute';
    renderer.domElement.style.inset = '0';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    let appliedPixelRatioCap = initialPerf.pixelRatioCap;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, appliedPixelRatioCap)
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    const enableShadows = initialPerf.shadowsEnabled && !isSoftwareGl;
    renderer.shadowMap.enabled = enableShadows;
    if (enableShadows) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    let frameId = 0;
    let disposed = false;

    const onContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      reportWebGLContextLost();
    };
    const onContextRestored = () => {
      if (!disposed && leftInst && rightInst && !document.hidden) {
        pauseFpsSamplingFor(1800);
        clock.getDelta();
        lastPerfFrameMs = performance.now();
        tick();
      }
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // =========================================================================
    // LIGHTING + ADAPTIVE ROOM ENVIRONMENT IBL (Tropical Sunlight + Crisp Ocean Rim)
    // =========================================================================
    let envRT: THREE.WebGLRenderTarget | null = null;
    if (initialPerf.envMapEnabled) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      const roomEnv = new RoomEnvironment();
      envRT = pmrem.fromScene(roomEnv, 0.04);
      roomEnv.dispose();
      pmrem.dispose();
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.94;
    }

    const hemiLight = new THREE.HemisphereLight(
      '#f0f8ff',
      '#d4a373',
      initialPerf.envMapEnabled ? 1.05 : 1.38
    );
    hemiLight.position.set(0, 10, 0);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(
      '#fffaf0',
      initialPerf.envMapEnabled ? 1.85 : 2.15
    );
    sunLight.position.set(4.5, 9.6, 6.2);
    sunLight.castShadow = enableShadows;
    if (enableShadows) {
      const sSize = initialPerf.shadowMapSize || 1024;
      sunLight.shadow.mapSize.set(sSize, sSize);
      sunLight.shadow.camera.near = 1;
      sunLight.shadow.camera.far = 28;
      sunLight.shadow.camera.left = isSquadBattle ? -7.6 : -6.0;
      sunLight.shadow.camera.right = isSquadBattle ? 7.6 : 6.0;
      sunLight.shadow.camera.top = 5.6;
      sunLight.shadow.camera.bottom = -2.4;
      sunLight.shadow.bias = -0.0004;
      sunLight.shadow.normalBias = 0.025;
    }
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#cbd5e1', initialPerf.envMapEnabled ? 0.42 : 0.65);
    rimLight.position.set(-5.2, 4.2, -4.5);
    scene.add(rimLight);

    // =========================================================================
    // TRANSPARENT SHADOW CATCHER + CONTACT SHADOWS
    // =========================================================================
    const disposables: {
      geometries: THREE.BufferGeometry[];
      materials: THREE.Material[];
      textures: THREE.Texture[];
    } = { geometries: [], materials: [], textures: [] };

    const shadowPlaneGeo = new THREE.PlaneGeometry(24, 11);
    const shadowPlaneMat = new THREE.ShadowMaterial({
      opacity: 0.3,
      transparent: true,
    });
    disposables.geometries.push(shadowPlaneGeo);
    disposables.materials.push(shadowPlaneMat);

    const shadowFloor = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowFloor.rotation.x = -Math.PI / 2;
    shadowFloor.position.set(0, 0.0, 0);
    shadowFloor.receiveShadow = true;
    scene.add(shadowFloor);

    const contactTex = createContactShadowTexture();
    disposables.textures.push(contactTex);

    const createFootShadow = (initX: number, initZ = 0, scaleMul = 1) => {
      const geo = new THREE.PlaneGeometry(2.75 * scaleMul, 1.65 * scaleMul);
      const mat = new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.85,
      });
      disposables.geometries.push(geo);
      disposables.materials.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(initX, 0.015, initZ);
      scene.add(mesh);
      return mesh;
    };

    const leftShadow = createFootShadow(LEFT_HOME_X);
    const rightShadow = createFootShadow(RIGHT_HOME_X);

    // =========================================================================
    // POOLED 3D COMBAT & COMBO SPECIAL VFX (Zero Runtime Allocations)
    // =========================================================================
    const vfxGroup = new THREE.Group();
    scene.add(vfxGroup);

    const slashTex = createSlashArcTexture();
    const auraTex = createAuraRingTexture();
    disposables.textures.push(slashTex, auraTex);

    // Primary Slash Ribbon (proportioned to stay 100% inside the arena frustum)
    const slashGeo = new THREE.PlaneGeometry(2.85, 2.85);
    const slashMat = new THREE.MeshBasicMaterial({
      map: slashTex,
      color: new THREE.Color('#ffaa22'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const slashMesh = new THREE.Mesh(slashGeo, slashMat);
    slashMesh.visible = false;
    vfxGroup.add(slashMesh);

    // Secondary X-Cross Slash Ribbon (for Jump Kick / 2x / 3x+ combos!)
    const crossSlashGeo = new THREE.PlaneGeometry(2.7, 2.7);
    const crossSlashMat = new THREE.MeshBasicMaterial({
      map: slashTex,
      color: new THREE.Color('#38bdf8'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const crossSlashMesh = new THREE.Mesh(crossSlashGeo, crossSlashMat);
    crossSlashMesh.visible = false;
    vfxGroup.add(crossSlashMesh);

    // White-Hot Inner Core Slash
    const slashCoreGeo = new THREE.PlaneGeometry(2.15, 2.15);
    const slashCoreMat = new THREE.MeshBasicMaterial({
      map: slashTex,
      color: new THREE.Color('#ffffff'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const slashCoreMesh = new THREE.Mesh(slashCoreGeo, slashCoreMat);
    slashCoreMesh.visible = false;
    vfxGroup.add(slashCoreMesh);

    // Impact Vertical Shockwave Ring
    const shockGeo = new THREE.RingGeometry(0.5, 0.88, 40);
    const shockMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fde047'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const shockRing = new THREE.Mesh(shockGeo, shockMat);
    shockRing.visible = false;
    vfxGroup.add(shockRing);

    // Twin Aerial Wind Vortex Rings (for Flying Jump Kick & Aerial Finishers!)
    const vortexGeo = new THREE.RingGeometry(0.65, 1.08, 36);
    const vortexMat1 = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#38bdf8'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const vortexMat2 = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#a7f3d0'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const aerialVortexRing1 = new THREE.Mesh(vortexGeo, vortexMat1);
    const aerialVortexRing2 = new THREE.Mesh(vortexGeo, vortexMat2);
    aerialVortexRing1.rotation.y = Math.PI * 0.35;
    aerialVortexRing2.rotation.x = Math.PI * 0.42;
    aerialVortexRing1.visible = false;
    aerialVortexRing2.visible = false;
    vfxGroup.add(aerialVortexRing1, aerialVortexRing2);

    // Ground Impact Shockwave Ring
    const groundRingGeo = new THREE.RingGeometry(0.55, 0.95, 40);
    const groundRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fb923c'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const groundRing = new THREE.Mesh(groundRingGeo, groundRingMat);
    groundRing.rotation.x = -Math.PI / 2;
    groundRing.visible = false;
    vfxGroup.add(groundRing);

    // Expanding 3D Plasma Energy Dome (for Jump Kick Slam, 2x/3x+ Combo Finishers & K.O.)
    const domeGeo = new THREE.SphereGeometry(0.92, 20, 16);
    const domeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#f97316'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      wireframe: false,
      depthWrite: false,
    });
    const energyDome = new THREE.Mesh(domeGeo, domeMat);
    energyDome.visible = false;
    vfxGroup.add(energyDome);

    // Bright Impact Flash Core
    const flashGeo = new THREE.SphereGeometry(0.65, 14, 14);
    const flashMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fffbeb'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flashMesh = new THREE.Mesh(flashGeo, flashMat);
    flashMesh.visible = false;
    vfxGroup.add(flashMesh);

    // Attacker Blazing Combo Foot Aura Ring
    const auraGeo = new THREE.PlaneGeometry(3.2, 3.2);
    const auraMat = new THREE.MeshBasicMaterial({
      map: auraTex,
      color: new THREE.Color('#facc15'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const attackerAuraMesh = new THREE.Mesh(auraGeo, auraMat);
    attackerAuraMesh.rotation.x = -Math.PI / 2;
    attackerAuraMesh.position.y = 0.05;
    attackerAuraMesh.visible = false;
    vfxGroup.add(attackerAuraMesh);

    // 6 Jagged 3D Electric Lightning Bolts for 2x/3x+ Combo & K.O. Impacts
    const lightningGroup = new THREE.Group();
    lightningGroup.visible = false;
    vfxGroup.add(lightningGroup);
    const lightningMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#7dd3fc'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposables.materials.push(lightningMat);
    for (let i = 0; i < 6; i++) {
      const boltGeo = createLightningBoltGeometry(i + 1.4);
      disposables.geometries.push(boltGeo);
      const boltMesh = new THREE.Mesh(boltGeo, lightningMat);
      boltMesh.rotation.z = (i / 6) * Math.PI * 2;
      boltMesh.rotation.x = (i % 2 === 0 ? 1 : -1) * 0.35;
      lightningGroup.add(boltMesh);
    }

    // =========================================================================
    // 3D SOCCER BALL PROJECTILE FOR RONALDO & MESSI STRIKE ATTACKS
    // =========================================================================
    const soccerCanvas = document.createElement('canvas');
    soccerCanvas.width = 256;
    soccerCanvas.height = 128;
    const sctx = soccerCanvas.getContext('2d');
    if (sctx) {
      sctx.fillStyle = '#f8fafc';
      sctx.fillRect(0, 0, 256, 128);
      // Draw classic black pentagon patches & seam lines across equirectangular UV
      sctx.strokeStyle = '#334155';
      sctx.lineWidth = 2.5;
      const patchCenters = [
        [32, 32],
        [96, 32],
        [160, 32],
        [224, 32],
        [64, 64],
        [128, 64],
        [192, 64],
        [32, 96],
        [96, 96],
        [160, 96],
        [224, 96],
      ];
      patchCenters.forEach(([cx, cy]) => {
        sctx.fillStyle = '#0f172a';
        sctx.beginPath();
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
          const px = cx + Math.cos(a) * 14;
          const py = cy + Math.sin(a) * 14;
          if (k === 0) sctx.moveTo(px, py);
          else sctx.lineTo(px, py);
        }
        sctx.closePath();
        sctx.fill();
        sctx.stroke();
      });
    }
    const soccerBallTex = new THREE.CanvasTexture(soccerCanvas);
    soccerBallTex.colorSpace = THREE.SRGBColorSpace;
    disposables.textures.push(soccerBallTex);

    const soccerBallGroup = new THREE.Group();
    soccerBallGroup.visible = false;
    vfxGroup.add(soccerBallGroup);

    const soccerSphereGeo = new THREE.SphereGeometry(0.36, 24, 18);
    const soccerSphereMat = new THREE.MeshStandardMaterial({
      map: soccerBallTex,
      roughness: 0.25,
      metalness: 0.12,
      emissive: new THREE.Color('#38bdf8'),
      emissiveIntensity: 0.18,
    });
    const soccerBallMesh = new THREE.Mesh(soccerSphereGeo, soccerSphereMat);
    soccerBallMesh.castShadow = !isSoftwareGl;
    soccerBallGroup.add(soccerBallMesh);

    const soccerAuraRingGeo = new THREE.TorusGeometry(0.46, 0.045, 10, 28);
    const soccerAuraRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#facc15'),
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const soccerAuraRingMesh = new THREE.Mesh(soccerAuraRingGeo, soccerAuraRingMat);
    soccerBallGroup.add(soccerAuraRingMesh);

    const soccerWakeConeGeo = new THREE.ConeGeometry(0.36, 1.45, 16, 1, true);
    const soccerWakeConeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#f97316'),
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const soccerWakeConeMesh = new THREE.Mesh(soccerWakeConeGeo, soccerWakeConeMat);
    soccerBallGroup.add(soccerWakeConeMesh);

    // =========================================================================
    // 3D SIGNATURE PROJECTILES FOR WARRIOR MOUSE (SHURIKEN) & FIGHTER (KATANA WAVE)
    // =========================================================================
    const shurikenGroup = new THREE.Group();
    shurikenGroup.visible = false;
    vfxGroup.add(shurikenGroup);

    const shurikenBladeGeo = new THREE.ConeGeometry(0.14, 0.56, 4);
    const shurikenBladeMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      metalness: 0.88,
      roughness: 0.18,
      emissive: new THREE.Color('#ef4444'),
      emissiveIntensity: 0.45,
    });
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(shurikenBladeGeo, shurikenBladeMat);
      const angle = (b / 4) * Math.PI * 2;
      blade.position.set(Math.cos(angle) * 0.24, Math.sin(angle) * 0.24, 0);
      blade.rotation.z = angle - Math.PI / 2;
      shurikenGroup.add(blade);
    }
    const shurikenRingGeo = new THREE.TorusGeometry(0.42, 0.04, 10, 24);
    const shurikenRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#f43f5e'),
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const shurikenRingMesh = new THREE.Mesh(shurikenRingGeo, shurikenRingMat);
    shurikenGroup.add(shurikenRingMesh);

    const katanaWaveGroup = new THREE.Group();
    katanaWaveGroup.visible = false;
    vfxGroup.add(katanaWaveGroup);

    const katanaWaveGeo = new THREE.PlaneGeometry(2.6, 2.6);
    const katanaWaveMat = new THREE.MeshBasicMaterial({
      map: slashTex,
      color: new THREE.Color('#fbbf24'),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const katanaWaveMesh = new THREE.Mesh(katanaWaveGeo, katanaWaveMat);
    const katanaWaveCoreGeo = new THREE.PlaneGeometry(2.0, 2.0);
    const katanaWaveCoreMat = new THREE.MeshBasicMaterial({
      map: slashTex,
      color: new THREE.Color('#ffffff'),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const katanaWaveCoreMesh = new THREE.Mesh(katanaWaveCoreGeo, katanaWaveCoreMat);
    katanaWaveCoreMesh.position.z = 0.03;
    katanaWaveGroup.add(katanaWaveMesh, katanaWaveCoreMesh);

    // =========================================================================
    // 3D REFLEX GUARD SHIELDS, COUNTER-PARRY BARRIER & RAGE FLAME AURA RINGS
    // =========================================================================
    const guardHexGeo = new THREE.RingGeometry(0.82, 1.05, 6);
    const leftGuardMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#34d399'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const rightGuardMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#34d399'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const leftGuardMesh = new THREE.Mesh(guardHexGeo, leftGuardMat);
    const rightGuardMesh = new THREE.Mesh(guardHexGeo, rightGuardMat);
    leftGuardMesh.visible = false;
    rightGuardMesh.visible = false;
    vfxGroup.add(leftGuardMesh, rightGuardMesh);

    const parryBarrierGeo = new THREE.CylinderGeometry(1.08, 1.08, 2.5, 6, 1, true);
    const parryBarrierMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fde047'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const parryBarrierMesh = new THREE.Mesh(parryBarrierGeo, parryBarrierMat);
    parryBarrierMesh.visible = false;
    vfxGroup.add(parryBarrierMesh);

    const rageFlameRingGeo = new THREE.PlaneGeometry(3.1, 3.1);
    const leftRageMat = new THREE.MeshBasicMaterial({
      map: auraTex,
      color: new THREE.Color('#ef4444'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const rightRageMat = new THREE.MeshBasicMaterial({
      map: auraTex,
      color: new THREE.Color('#ef4444'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const leftRageMesh = new THREE.Mesh(rageFlameRingGeo, leftRageMat);
    const rightRageMesh = new THREE.Mesh(rageFlameRingGeo, rightRageMat);
    leftRageMesh.rotation.x = -Math.PI / 2;
    rightRageMesh.rotation.x = -Math.PI / 2;
    leftRageMesh.visible = false;
    rightRageMesh.visible = false;
    vfxGroup.add(leftRageMesh, rightRageMesh);

    // Dedicated 3D Seismic Ground-Slam Shockwave Rig (Hamster English Lift-and-Throw Finisher)
    const seismicGroup = new THREE.Group();
    seismicGroup.visible = false;
    vfxGroup.add(seismicGroup);

    const seismicInnerRingGeo = new THREE.TorusGeometry(0.95, 0.14, 10, 36);
    const seismicInnerRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fde047'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const seismicInnerRing = new THREE.Mesh(seismicInnerRingGeo, seismicInnerRingMat);
    seismicInnerRing.rotation.x = Math.PI / 2;
    seismicInnerRing.position.y = 0.12;
    seismicGroup.add(seismicInnerRing);

    const seismicOuterRingGeo = new THREE.TorusGeometry(1.15, 0.1, 10, 42);
    const seismicOuterRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#38bdf8'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const seismicOuterRing = new THREE.Mesh(seismicOuterRingGeo, seismicOuterRingMat);
    seismicOuterRing.rotation.x = Math.PI / 2;
    seismicOuterRing.position.y = 0.08;
    seismicGroup.add(seismicOuterRing);

    const seismicCraterGeo = new THREE.PlaneGeometry(3.4, 3.4);
    const seismicCraterMat = new THREE.MeshBasicMaterial({
      map: auraTex,
      color: new THREE.Color('#f97316'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const seismicCraterMesh = new THREE.Mesh(seismicCraterGeo, seismicCraterMat);
    seismicCraterMesh.rotation.x = -Math.PI / 2;
    seismicCraterMesh.position.y = 0.05;
    seismicGroup.add(seismicCraterMesh);

    const seismicPillarGeo = new THREE.CylinderGeometry(0.65, 1.35, 3.6, 18, 1, true);
    const seismicPillarMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fef08a'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const seismicPillarMesh = new THREE.Mesh(seismicPillarGeo, seismicPillarMat);
    seismicPillarMesh.position.y = 1.8;
    seismicGroup.add(seismicPillarMesh);

    // Modular 3D Special Attack Rigs: Classroom Props (Mia/Annie/Mike), Kamehameha (Finn), Sky-Dash (Shrimpken), Laser Eyes (AI Fighters)
    const classroomPropRig = createClassroomPropRig();
    const kamehamehaRig = createKamehamehaRig();
    const shrimpkenFlightRig = createShrimpkenFlightRig();
    const laserEyesRig = createLaserEyesRig();
    const limbTrailRig = createLimbMotionTrailRig();
    const cinematicVfxRig = createCharacterCinematicVfxRig(scene);
    vfxGroup.add(
      classroomPropRig.group,
      kamehamehaRig.group,
      shrimpkenFlightRig.group,
      laserEyesRig.group,
      limbTrailRig.group
    );

    disposables.geometries.push(
      slashGeo,
      crossSlashGeo,
      slashCoreGeo,
      shockGeo,
      vortexGeo,
      groundRingGeo,
      domeGeo,
      flashGeo,
      auraGeo,
      soccerSphereGeo,
      soccerAuraRingGeo,
      soccerWakeConeGeo,
      shurikenBladeGeo,
      shurikenRingGeo,
      katanaWaveGeo,
      katanaWaveCoreGeo,
      guardHexGeo,
      parryBarrierGeo,
      rageFlameRingGeo,
      seismicInnerRingGeo,
      seismicOuterRingGeo,
      seismicCraterGeo,
      seismicPillarGeo
    );
    disposables.materials.push(
      slashMat,
      crossSlashMat,
      slashCoreMat,
      shockMat,
      vortexMat1,
      vortexMat2,
      groundRingMat,
      domeMat,
      flashMat,
      auraMat,
      soccerSphereMat,
      soccerAuraRingMat,
      soccerWakeConeMat,
      shurikenBladeMat,
      shurikenRingMat,
      katanaWaveMat,
      katanaWaveCoreMat,
      leftGuardMat,
      rightGuardMat,
      parryBarrierMat,
      leftRageMat,
      rightRageMat,
      seismicInnerRingMat,
      seismicOuterRingMat,
      seismicCraterMat,
      seismicPillarMat
    );

    // 42 High-Velocity Glowing Spark Shards
    const sparkGeo = new THREE.OctahedronGeometry(0.11, 0);
    disposables.geometries.push(sparkGeo);
    const sparks: SparkParticle[] = [];
    for (let i = 0; i < 42; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color:
          i % 4 === 0
            ? '#ffffff'
            : i % 4 === 1
              ? '#fde047'
              : i % 4 === 2
                ? '#f97316'
                : '#38bdf8',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      disposables.materials.push(mat);
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.visible = false;
      vfxGroup.add(mesh);
      sparks.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.48,
        spin: (i % 2 === 0 ? 1 : -1) * (5 + (i % 6)),
      });
    }

    // 22 Beach Sand Dust Puffs
    const dustGeo = new THREE.DodecahedronGeometry(0.2, 1);
    disposables.geometries.push(dustGeo);
    const dusts: DustParticle[] = [];
    for (let i = 0; i < 22; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: '#e7cfa8',
        roughness: 1,
        metalness: 0,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      disposables.materials.push(mat);
      const mesh = new THREE.Mesh(dustGeo, mat);
      mesh.visible = false;
      vfxGroup.add(mesh);
      dusts.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.5,
        baseScale: 0.75 + (i % 4) * 0.24,
      });
    }

    // Pre-allocated animation state variables
    let dustCursor = 0;
    let slashTimer = 0;
    let slashDuration = 0.36;
    let slashDirection = 1;
    let slashStrikeStyle: FightingStrikeStyle = 'punch';
    let slashShowCross = false;
    let slashShowDome = false;
    let slashShowVortex = false;
    let lightningTimer = 0;

    // Active 3D Signature Projectile flight state (Soccer Ball, Shuriken, Katana Wave, Classroom Props)
    let activeProjectileKind: FightingProjectileType = 'none';
    let activeClassroomProp: ClassroomPropKind = 'book';
    let classroomPropCursor = 0;
    let soccerShotTimer = 0;
    let soccerShotDuration = 0.22;
    let soccerShotStartX = 0;
    let soccerShotStartY = 0.45;
    let soccerShotTargetX = 0;
    let soccerShotTargetY = 1.55;
    let soccerShotDir: 1 | -1 = 1;
    let parryBarrierTimer = 0;
    let koSlowMoTimer = 0;
    let rageStageDimTimer = 0;
    let rageSpotlightX = 0;
    let rageSpotlightColor = '#fde047';
    let bloomBoostPulse = 0;
    let victoryCelebratedSide: 'left' | 'right' | null = null;
    let victoryOrbitElapsed = 0;
    let lastSpotlightUiState = false;
    let cameraRollZ = 0;
    let seismicTimer = 0;
    let seismicDuration = 0.72;
    let seismicIsMega = false;

    const triggerSeismicSlamVFX = (slamX: number, isMega: boolean) => {
      seismicDuration = isMega ? 0.85 : 0.68;
      seismicTimer = seismicDuration;
      seismicIsMega = isMega;
      seismicGroup.position.set(slamX, 0, 0);
      seismicGroup.visible = true;
      seismicInnerRing.scale.setScalar(0.35);
      seismicOuterRing.scale.setScalar(0.45);
      seismicCraterMesh.scale.setScalar(0.4);
      seismicPillarMesh.scale.set(0.65, 0.2, 0.65);
      seismicInnerRingMat.color.set(isMega ? '#fef08a' : '#fbbf24');
      seismicOuterRingMat.color.set(isMega ? '#ef4444' : '#38bdf8');
      seismicCraterMat.color.set(isMega ? '#f97316' : '#f59e0b');
      seismicInnerRingMat.opacity = 1;
      seismicOuterRingMat.opacity = 0.95;
      seismicCraterMat.opacity = 0.95;
      seismicPillarMat.opacity = 0.85;

      // Erupt a radial ground dust geyser around the slam crater
      const puffCount = isMega ? 14 : 10;
      for (let i = 0; i < puffCount; i++) {
        const angle = (i / puffCount) * Math.PI * 2;
        const speed = (isMega ? 3.8 : 2.9) + Math.random() * 1.8;
        spawnDustPuff(
          slamX + Math.cos(angle) * 0.35,
          0.18,
          Math.sin(angle) * 0.35,
          Math.cos(angle) * speed,
          2.2 + Math.random() * 2.1,
          isMega ? 1.85 : 1.45
        );
      }
    };

    const launchSignatureProjectile = (
      kind: FightingProjectileType,
      startX: number,
      startY: number,
      targetX: number,
      targetY: number,
      dir: 1 | -1,
      attackerKey: SumoFighterKey,
      isSuper: boolean,
      customDuration?: number,
      propKind?: ClassroomPropKind
    ) => {
      activeProjectileKind = kind;
      soccerShotDuration = customDuration ?? (isSuper ? 0.25 : 0.22);
      soccerShotTimer = soccerShotDuration;
      soccerShotStartX = startX;
      soccerShotStartY = startY;
      soccerShotTargetX = targetX;
      soccerShotTargetY = targetY;
      soccerShotDir = dir;

      soccerBallGroup.visible = kind === 'soccer_ball';
      shurikenGroup.visible = kind === 'shuriken';
      katanaWaveGroup.visible = kind === 'katana_wave';
      classroomPropRig.setActiveProp(kind === 'classroom_prop' ? (propKind || 'book') : null);

      if (kind === 'classroom_prop' && propKind) {
        activeClassroomProp = propKind;
        classroomPropRig.group.position.set(startX, startY, 0.44);
        classroomPropRig.group.rotation.set(0, dir === 1 ? 0 : Math.PI, 0);
        classroomPropRig.group.scale.setScalar(propKind === 'table' || propKind === 'chair' ? 1.12 : 1.18);
      } else if (kind === 'soccer_ball') {
        const primary =
          isSuper
            ? '#f97316'
            : attackerKey === 'messi'
              ? '#38bdf8'
              : attackerKey === 'mike'
                ? '#f97316'
                : attackerKey === 'annie'
                  ? '#a855f7'
                  : '#10b981';
        const secondary =
          isSuper
            ? '#fde047'
            : attackerKey === 'messi'
              ? '#fde047'
              : attackerKey === 'mike'
                ? '#38bdf8'
                : attackerKey === 'annie'
                  ? '#f472b6'
                  : '#34d399';
        soccerSphereMat.emissive.set(primary);
        soccerSphereMat.emissiveIntensity = isSuper ? 0.58 : 0.36;
        soccerAuraRingMat.color.set(secondary);
        soccerWakeConeMat.color.set(primary);

        soccerWakeConeMesh.rotation.z = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
        soccerWakeConeMesh.position.set(-dir * 0.68, 0, 0);
        soccerBallGroup.position.set(startX, startY, 0.34);
        soccerBallGroup.scale.setScalar(isSuper ? 1.32 : 1.14);
      } else if (kind === 'shuriken') {
        shurikenGroup.position.set(startX, startY, 0.38);
        shurikenGroup.scale.setScalar(1.22);
      } else if (kind === 'katana_wave') {
        katanaWaveMat.color.set(
          attackerKey === 'mia'
            ? '#ec4899'
            : attackerKey === 'cyber_bot' || attackerKey === 'hamster_blue' || attackerKey === 'finn'
              ? '#38bdf8'
              : attackerKey === 'dragon_knight' || attackerKey === 'red_shooter'
                ? '#ef4444'
                : attackerKey === 'green_shooter'
                  ? '#22c55e'
                  : attackerKey === 'shrimpken'
                    ? '#fb923c'
                    : attackerKey === 'hamster_english'
                      ? '#38bdf8'
                      : '#fbbf24'
        );
        katanaWaveGroup.position.set(startX, startY, 0.38);
        katanaWaveGroup.scale.set(dir * 1.18, 1.18, 1);
      }
    };

    let shakeTime = 0;
    let shakeIntensity = 0;
    let hitStopRemaining = 0;
    let zoomPulse = 0;
    let zoomFocusX = 0;

    let leftHurtTimer = 0;
    let rightHurtTimer = 0;
    let leftHitMode: 'none' | 'step_back' | 'fall' = 'none';
    let rightHitMode: 'none' | 'step_back' | 'fall' = 'none';
    let leftHitDuration = 0.72;
    let rightHitDuration = 0.72;
    let leftHitForceRestart = false;
    let rightHitForceRestart = false;
    let leftFallThudPlayed = false;
    let rightFallThudPlayed = false;
    let leftHitCounter = 0;
    let rightHitCounter = 0;
    let leftRecoilX = 0;
    let rightRecoilX = 0;
    let leftDefeated = false;
    let rightDefeated = false;
    let leftLastAttackWasProjectile = false;
    let rightLastAttackWasProjectile = false;
    let activeAttack: ActiveAttackSequence | null = null;

    const getClipDuration = (inst: NormalizedFighterInstance, clipName: string, fallback = 1.0) => {
      const act = inst.actions.get(clipName);
      const dur = act?.getClip()?.duration;
      return dur && dur > 0.2 ? dur : fallback;
    };

    const spawnDustPuff = (x: number, y: number, z: number, vx: number, vy: number, scale = 1) => {
      const d = dusts[dustCursor % dusts.length];
      dustCursor++;
      d.life = d.maxLife;
      d.baseScale = scale;
      d.mesh.position.set(x, y, z);
      d.mesh.scale.setScalar(0.4 * scale);
      d.mesh.visible = true;
      d.vel.set(vx, vy, (Math.random() - 0.5) * 1.1);
    };

    const triggerImpactVFX = (
      impactX: number,
      dir: 1 | -1,
      style: FightingStrikeStyle,
      comboTier: 1 | 2 | 3,
      isFinisher: boolean,
      isKO: boolean,
      attackerKey: SumoFighterKey
    ) => {
      const impactY =
        style === 'jump_kick'
          ? 1.72
          : style === 'kick'
            ? 1.36
            : 1.54;
      const impactZ = 0.38;

      const isMega = isKO || (comboTier >= 3 && isFinisher) || (style === 'super_combo' && isFinisher);
      const isDouble = (comboTier === 2 && isFinisher) || style === 'jump_kick';

      slashDuration = isMega ? 0.56 : isDouble ? 0.45 : 0.36;
      slashTimer = slashDuration;
      slashDirection = dir;
      slashStrikeStyle = style;
      slashShowCross = isMega || isDouble;
      slashShowDome = isMega || isDouble;
      slashShowVortex = style === 'jump_kick' || isMega;

      // Distinct visual color signature per strike style!
      const primaryColor = isKO
        ? '#ef4444'
        : isMega
          ? '#f97316'
          : style === 'jump_kick'
            ? '#38bdf8'
            : style === 'kick'
              ? '#10b981'
              : attackerKey === 'warrior_mouse'
                ? '#fb7185'
                : attackerKey === 'ronaldo' || attackerKey === 'green_shooter'
                  ? '#22c55e'
                  : attackerKey === 'messi' || attackerKey === 'cyber_bot' || attackerKey === 'hamster_blue' || attackerKey === 'finn'
                    ? '#38bdf8'
                    : attackerKey === 'mia'
                      ? '#ec4899'
                      : attackerKey === 'mike' || attackerKey === 'shrimpken'
                        ? '#f97316'
                        : attackerKey === 'annie' || attackerKey === 'shadow_ninja'
                          ? '#a855f7'
                          : attackerKey === 'dragon_knight' || attackerKey === 'red_shooter'
                            ? '#ef4444'
                            : attackerKey === 'hamster_english'
                              ? '#f59e0b'
                              : '#fbbf24';
      const secondaryColor = isKO
        ? '#fde047'
        : isMega
          ? '#38bdf8'
          : style === 'jump_kick'
            ? '#a7f3d0'
            : style === 'kick'
              ? '#fde047'
              : '#fb923c';

      slashMat.color.set(primaryColor);
      crossSlashMat.color.set(secondaryColor);
      shockMat.color.set(secondaryColor);
      groundRingMat.color.set(primaryColor);
      domeMat.color.set(isMega ? '#38bdf8' : primaryColor);
      vortexMat1.color.set(primaryColor);
      vortexMat2.color.set(secondaryColor);
      lightningMat.color.set(isKO ? '#fef08a' : isMega ? '#38bdf8' : '#fde047');

      slashMesh.position.set(impactX, impactY, impactZ);
      crossSlashMesh.position.set(impactX, impactY, impactZ + 0.03);
      slashCoreMesh.position.set(impactX, impactY, impactZ + 0.06);
      slashMesh.visible = true;
      crossSlashMesh.visible = slashShowCross;
      slashCoreMesh.visible = true;

      shockRing.position.set(impactX, impactY, impactZ + 0.08);
      shockRing.scale.setScalar(0.45);
      shockRing.visible = true;

      aerialVortexRing1.position.set(impactX - dir * 0.25, impactY + 0.1, impactZ);
      aerialVortexRing2.position.set(impactX, impactY - 0.1, impactZ + 0.05);
      aerialVortexRing1.scale.setScalar(0.5);
      aerialVortexRing2.scale.setScalar(0.5);
      aerialVortexRing1.visible = slashShowVortex;
      aerialVortexRing2.visible = slashShowVortex;

      groundRing.position.set(impactX + dir * 0.2, 0.08, 0);
      groundRing.scale.setScalar(0.5);
      groundRing.visible = true;

      energyDome.position.set(impactX, impactY, impactZ);
      energyDome.scale.setScalar(0.4);
      energyDome.visible = slashShowDome;

      flashMesh.position.set(impactX, impactY, impactZ + 0.1);
      flashMesh.scale.setScalar(isMega ? 1.9 : isDouble ? 1.5 : 1.1);
      flashMesh.visible = true;

      if (isMega || isDouble) {
        lightningGroup.position.set(impactX, impactY - 0.1, impactZ + 0.05);
        lightningGroup.rotation.z = Math.random() * Math.PI * 2;
        lightningGroup.visible = true;
        lightningTimer = isMega ? 0.46 : 0.32;
      }

      const sparkCount = isMega ? 42 : isDouble ? 34 : 24;
      for (let i = 0; i < sparks.length; i++) {
        const sp = sparks[i];
        if (i >= sparkCount) {
          sp.life = 0;
          sp.mesh.visible = false;
          continue;
        }
        const spreadAngle = (Math.random() - 0.5) * Math.PI * 1.4;
        const elev =
          style === 'jump_kick'
            ? (Math.random() - 0.45) * 5.2
            : style === 'kick'
              ? (Math.random() + 0.1) * 5.0
              : (Math.random() - 0.2) * 4.6;
        const speed = (isMega ? 9.8 : isDouble ? 8.2 : 6.2) + Math.random() * 4.8;
        sp.maxLife = (isMega ? 0.65 : isDouble ? 0.52 : 0.42) + Math.random() * 0.2;
        sp.life = sp.maxLife;
        sp.mesh.position.set(
          impactX + (Math.random() - 0.5) * 0.3,
          impactY + (Math.random() - 0.5) * 0.3,
          impactZ + (Math.random() - 0.5) * 0.25
        );
        sp.vel.set(
          dir * Math.cos(spreadAngle) * speed,
          elev + 2.6,
          Math.sin(spreadAngle) * speed * 0.72
        );
        sp.mesh.scale.set(0.75, 2.5, 0.75);
        sp.mesh.visible = true;
      }

      const dustCount = isMega ? 10 : isDouble ? 8 : 5;
      for (let i = 0; i < dustCount; i++) {
        spawnDustPuff(
          impactX + dir * (0.2 + Math.random() * 0.55),
          0.22,
          (Math.random() - 0.5) * 0.65,
          dir * (2.2 + Math.random() * 2.8),
          1.4 + Math.random() * 1.8,
          isMega ? 1.75 : isDouble ? 1.4 : 1.2
        );
      }

      shakeTime = isMega ? 0.54 : isDouble ? 0.38 : 0.26;
      shakeIntensity = isMega ? 0.42 : isDouble ? 0.26 : 0.15;
      hitStopRemaining = isKO ? 0.115 : isMega ? 0.092 : isDouble ? 0.062 : 0.036;
      zoomPulse = isKO ? 1.55 : isMega ? 1.38 : isDouble ? 0.94 : 0.54;
      zoomFocusX = impactX * 0.48;
      cameraRollZ = dir * (isKO ? 0.065 : isMega ? 0.05 : isDouble ? 0.028 : 0.015);
      bloomBoostPulse = Math.max(bloomBoostPulse, isKO ? 1.35 : isMega ? 1.05 : isDouble ? 0.65 : 0.38);

      // Character-specific signature 3D burst particles (stars/petals/plasma shards + camera flashes)
      cinematicVfxRig.triggerCharacterImpactBurst(
        attackerKey,
        impactX,
        impactY,
        dir,
        isKO || isMega || isDouble
      );

      // Trigger signature voice catchphrase (e.g. Ronaldo "SIUUU!") + stadium crowd roar on big moments
      if (isKO) {
        playFighterSignatureVoice(attackerKey, 'victory', { withCrowdRoar: true });
      } else if (isMega) {
        playFighterSignatureVoice(attackerKey, 'super', { withCrowdRoar: true });
        rageStageDimTimer = Math.max(rageStageDimTimer, 0.95);
        rageSpotlightX = impactX * 0.65;
        rageSpotlightColor = primaryColor;
      }

      if (isKO) {
        koSlowMoTimer = 1.15;
        rageStageDimTimer = Math.max(rageStageDimTimer, 2.2);
        rageSpotlightX = dir === 1 ? -1.05 : 1.05;
        rageSpotlightColor = primaryColor;
        setKoSlowMoActive(true);
        window.setTimeout(() => setKoSlowMoActive(false), 1150);
      }
    };

    const pushHitPopup = (
      idSuffix: string,
      targetSide: 'left' | 'right',
      text: string,
      sublabel: string | undefined,
      comboTier: number,
      isKO: boolean
    ) => {
      const popup: FloatingHitPopup = {
        id: `${Date.now()}-${idSuffix}-${Math.random().toString(36).slice(2, 6)}`,
        side: targetSide,
        text,
        sublabel,
        comboTier,
        isKO,
      };
      setPopups((prev) => [...prev.slice(-4), popup]);
      window.setTimeout(() => {
        setPopups((prev) => prev.filter((p) => p.id !== popup.id));
      }, isKO ? 2000 : comboTier >= 2 ? 1250 : 950);
    };

    const triggerComboBannerOverlay = (tier: 2 | 3 | 4, label: string) => {
      const key = Date.now() + Math.floor(Math.random() * 1000);
      setImpactBurst({ tier, label, key });
      window.setTimeout(() => {
        setImpactBurst((cur) => (cur && cur.key === key ? null : cur));
      }, tier === 4 ? 1200 : 750);
    };

    const resizeObserver = new ResizeObserver(() => {
      if (!container || disposed) return;
      const nw = Math.max(160, container.clientWidth);
      const nh = Math.max(100, container.clientHeight);
      const nextAspect = nw / nh;
      baseCamPos.z = computeBaseCamZ(nextAspect);
      camera.aspect = nextAspect;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh, false);
    });
    resizeObserver.observe(container);

    let leftInst: NormalizedFighterInstance | null = null;
    let rightInst: NormalizedFighterInstance | null = null;
    interface SquadSupportMember {
      inst: NormalizedFighterInstance;
      shadow: THREE.Mesh;
      baseX: number;
      baseZ: number;
      baseYaw: number;
    }
    const leftSupportMembers: SquadSupportMember[] = [];
    const rightSupportMembers: SquadSupportMember[] = [];

    const clock = new THREE.Clock();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || !gl.fenceSync) {
        frameId = window.setTimeout(cb, 55);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 55);
        }
      };
      frameId = window.setTimeout(poll, 6);
    };

    let lastPerfFrameMs = performance.now();

    const onVisibilityChange = () => {
      if (disposed) return;
      if (document.hidden) {
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        frameId = 0;
      } else if (leftInst && rightInst && frameId === 0) {
        pauseFpsSamplingFor(1500);
        clock.getDelta();
        lastPerfFrameMs = performance.now();
        tick();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const tick = () => {
      if (disposed || document.hidden) {
        frameId = 0;
        return;
      }
      const nowFrameMs = performance.now();
      const measuredDtMs = nowFrameMs - lastPerfFrameMs;
      lastPerfFrameMs = nowFrameMs;
      reportArenaFrameDeltaMs(measuredDtMs);

      const livePerf = perfProfileRef.current;
      if (!isSoftwareGl && livePerf.pixelRatioCap !== appliedPixelRatioCap) {
        appliedPixelRatioCap = livePerf.pixelRatioCap;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, appliedPixelRatioCap));
        if (renderer.shadowMap.enabled && !livePerf.shadowsEnabled) {
          renderer.shadowMap.enabled = false;
          sunLight.castShadow = false;
        }
      }

      const rawDt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();

      let dt = rawDt;
      if (hitStopRemaining > 0) {
        hitStopRemaining = Math.max(0, hitStopRemaining - rawDt);
        dt = rawDt * 0.12;
      } else if (koSlowMoTimer > 0) {
        koSlowMoTimer = Math.max(0, koSlowMoTimer - rawDt);
        const slowFactor = 0.22 + (1 - koSlowMoTimer / 1.15) * 0.78;
        dt = rawDt * slowFactor;
      }

      const p = propsRef.current;
      const leftWon = Boolean(
        p.roundWinnerSide === 'left' ||
          (p.winner && (p.winner === 'Blue Team' || p.winner === p.leftName))
      );
      const rightWon = Boolean(
        p.roundWinnerSide === 'right' ||
          (p.winner && (p.winner === 'Red Team' || p.winner === p.rightName))
      );

      // Trigger one-shot Victory 3D Confetti, Stadium Camera Flashes & Signature Shout when a round winner locks in
      const curWinSide: 'left' | 'right' | null = leftWon ? 'left' : rightWon ? 'right' : null;
      if (curWinSide && victoryCelebratedSide !== curWinSide) {
        victoryCelebratedSide = curWinSide;
        victoryOrbitElapsed = 0;
        const winKey = curWinSide === 'left' ? leftKey : rightKey;
        const winCenterX = curWinSide === 'left' ? -1.05 : 1.05;
        cinematicVfxRig.triggerVictoryCelebration(winKey, winCenterX);
        rageSpotlightX = winCenterX;
        rageSpotlightColor =
          winKey === 'ronaldo'
            ? '#facc15'
            : winKey === 'messi'
              ? '#38bdf8'
              : curWinSide === 'left'
                ? '#38bdf8'
                : '#fbbf24';
        if (koSlowMoTimer <= 0.01) {
          // Time-out or non-KO win still plays victory celebration shout & stadium crowd roar!
          playFighterSignatureVoice(winKey, 'victory', { withCrowdRoar: true });
        }
      } else if (!curWinSide && victoryCelebratedSide !== null) {
        victoryCelebratedSide = null;
        victoryOrbitElapsed = 0;
      }

      if (curWinSide) {
        victoryOrbitElapsed += rawDt;
      }

      // Clean steady daylight illumination (no distracting glowing spotlights or sudden dimming)
      if (rageStageDimTimer > 0) {
        rageStageDimTimer = Math.max(0, rageStageDimTimer - rawDt);
      }
      sunLight.intensity = THREE.MathUtils.damp(sunLight.intensity, 1.85, 6, rawDt);
      hemiLight.intensity = THREE.MathUtils.damp(hemiLight.intensity, 1.05, 6, rawDt);
      rimLight.intensity = THREE.MathUtils.damp(rimLight.intensity, 0.42, 6, rawDt);
      cinematicVfxRig.setSpotlightFocus(false, 0, '#fde68a', 0);

      if (p.leftHp > 0 && !rightWon) leftDefeated = false;
      if (p.rightHp > 0 && !leftWon) rightDefeated = false;
      if (rightWon || p.leftHp <= 0) leftDefeated = true;
      if (leftWon || p.rightHp <= 0) rightDefeated = true;

      // Consume next queued attack only after current attack finishes its full projectile / close-combat animation
      if (!activeAttack && attackQueueRef.current.length > 0 && leftInst && rightInst) {
        const nextEv = attackQueueRef.current.shift()!;

        const isLeftAttacker = nextEv.attacker === 'left';
        const attackerInst = isLeftAttacker ? leftInst : rightInst;
        const attackerKey = isLeftAttacker ? leftKey : rightKey;
        const attackerHomeX = isLeftAttacker ? LEFT_HOME_X : RIGHT_HOME_X;
        const defenderHomeX = isLeftAttacker ? RIGHT_HOME_X : LEFT_HOME_X;
        const dir: 1 | -1 = isLeftAttacker ? 1 : -1;

        const rawCombo = nextEv.comboCount ?? (nextEv.isCrit ? 2 : 1);
        const isSoccerStriker = attackerKey === 'ronaldo' || attackerKey === 'messi';
        const isClassroomThrower =
          attackerKey === 'mia' || attackerKey === 'annie' || attackerKey === 'mike';
        const isPureBrawler = attackerKey === 'warrior_mouse' || attackerKey === 'fighter';
        const isAiLaserFighter =
          attackerKey === 'cyber_bot' ||
          attackerKey === 'shadow_ninja' ||
          attackerKey === 'dragon_knight';
        const rawStyle: FightingStrikeStyle =
          nextEv.isRageArt || nextEv.strikeStyle === 'super_combo' || rawCombo >= 3
            ? 'super_combo'
            : nextEv.strikeStyle ||
              (nextEv.id % 3 === 0
                ? 'jump_kick'
                : nextEv.move === 'Kick'
                  ? 'kick'
                  : 'punch');

        const comboTier: 1 | 2 | 3 =
          nextEv.isRageArt || rawStyle === 'super_combo' || rawCombo >= 3
            ? 3
            : rawCombo === 2
              ? 2
              : 1;

        // Character-Specific Choreography:
        // - Warrior Mouse & Fighter: Pure close-combat kicking & punching!
        // - Ronaldo & Messi: Alternate Soccer Ball kicks + close-combat kicking & punching!
        // - Mia, Annie & Mike: Alternate throwing Books, Bags, Pens, Pencils, Chairs & Tables + close-combat kicking & punching!
        // - Finn: Dragon Ball Kamehameha energy beam (on alternating hits & 3x/Rage supers) + karate chops & kicks!
        // - Shrimpken: Flies high into the sky & rocket-dashes into opponent (on alternating hits & 3x/Rage supers) + boxing & kicks!
        // - AI Fighters (Cyber Mech, Shadow Ninja, Dragon Knight): Glowing Twin Laser Eyes beams + articulated kicks & punches!
        let projectileType: FightingProjectileType = 'none';
        let classroomPropKind: ClassroomPropKind | undefined;

        if (attackerKey === 'hamster_english') {
          // Hamster English Signature Grappling Moveset:
          // - Normal single hits (1x, non-KO): Heavy Tackle Push shoving the opponent across the arena
          // - Combos (2x/3x+), Rage Arts & K.O. Finishers: Overhead Lift-and-Throw with cinematic seismic ground slam
          const useLiftThrow =
            comboTier >= 2 || Boolean(nextEv.isRageArt) || Boolean(nextEv.targetDefeated);
          projectileType = useLiftThrow ? 'hamster_lift_throw' : 'hamster_tackle';
          if (isLeftAttacker) leftLastAttackWasProjectile = false;
          else rightLastAttackWasProjectile = false;
        } else if (attackerKey === 'finn' && (comboTier >= 3 || nextEv.isRageArt)) {
          projectileType = 'kamehameha';
          if (isLeftAttacker) leftLastAttackWasProjectile = true;
          else rightLastAttackWasProjectile = true;
        } else if (attackerKey === 'shrimpken' && (comboTier >= 3 || nextEv.isRageArt)) {
          projectileType = 'sky_dash';
          if (isLeftAttacker) leftLastAttackWasProjectile = true;
          else rightLastAttackWasProjectile = true;
        } else if (isAiLaserFighter && (comboTier >= 3 || nextEv.isRageArt)) {
          projectileType = 'laser_eyes';
          if (isLeftAttacker) leftLastAttackWasProjectile = true;
          else rightLastAttackWasProjectile = true;
        } else if (isPureBrawler || comboTier >= 2 || nextEv.isRageArt) {
          projectileType = 'none';
          if (isLeftAttacker) leftLastAttackWasProjectile = false;
          else rightLastAttackWasProjectile = false;
        } else {
          const lastWasProj = isLeftAttacker
            ? leftLastAttackWasProjectile
            : rightLastAttackWasProjectile;
          const useProjectileNow = !lastWasProj;
          if (isLeftAttacker) leftLastAttackWasProjectile = useProjectileNow;
          else rightLastAttackWasProjectile = useProjectileNow;

          if (useProjectileNow) {
            if (isSoccerStriker) {
              projectileType = 'soccer_ball';
            } else if (isClassroomThrower) {
              projectileType = 'classroom_prop';
              classroomPropKind =
                CLASSROOM_PROP_KINDS[classroomPropCursor % CLASSROOM_PROP_KINDS.length];
              classroomPropCursor++;
            } else if (attackerKey === 'finn') {
              projectileType = 'kamehameha';
            } else if (attackerKey === 'shrimpken') {
              projectileType = 'sky_dash';
            } else if (isAiLaserFighter) {
              projectileType = 'laser_eyes';
            } else {
              projectileType = 'katana_wave';
            }
          }
        }

        const isProjectileAttack = projectileType !== 'none';
        const isHamsterGrapple =
          projectileType === 'hamster_tackle' || projectileType === 'hamster_lift_throw';
        const resolvedStyle: FightingStrikeStyle =
          projectileType === 'soccer_ball'
            ? 'kick'
            : projectileType === 'sky_dash'
              ? 'jump_kick'
              : projectileType === 'hamster_lift_throw'
                ? 'super_combo'
                : isProjectileAttack
                  ? 'punch'
                  : rawStyle;

        // Measure actual GLB clip lengths so every special, projectile, and close-combat attack completes cleanly!
        const atkClipDur = getClipDuration(attackerInst, 'Attack', 0.96);
        const kickClipDur = getClipDuration(attackerInst, 'Kick', 1.04);

        const runEnd = isProjectileAttack
          ? 0
          : comboTier === 3
            ? 0.28
            : comboTier === 2
              ? 0.31
              : 0.34;

        let stage1Dur = 0.85;
        let stage2Dur = 0;
        let stage3Dur = 0;
        let stage1TimeScale = 1.1;
        let stage2TimeScale = 1.1;
        let stage3TimeScale = 1.1;
        let ballLaunchAt = 0.28;
        let ballFlightDur = 0.25;

        if (projectileType === 'hamster_tackle') {
          // Hamster English Heavy Tackle Push: 0.36s low-stance sprint -> 0.48s body-check shove across the arena!
          ballLaunchAt = 0.36;
          ballFlightDur = 0.48;
          stage1TimeScale = 1.35;
          stage1Dur = ballLaunchAt + ballFlightDur + 0.14;
        } else if (projectileType === 'hamster_lift_throw') {
          // Hamster English Overhead Lift-and-Throw:
          // 0.00-0.30s dash clinch -> 0.30-0.68s overhead lift -> 0.68-0.86s heave -> 0.86-1.38s aerial throw -> 1.38s seismic slam!
          ballLaunchAt = 0.86;
          ballFlightDur = 0.52;
          stage1TimeScale = 1.25;
          stage1Dur = ballLaunchAt + ballFlightDur + 0.34;
        } else if (projectileType === 'kamehameha') {
          // Dragon Ball Kamehameha: 0.56s energy charge-up -> 0.78s full-arena plasma beam blast!
          ballLaunchAt = 0.56;
          ballFlightDur = 0.78;
          stage1TimeScale = 1.1;
          stage1Dur = ballLaunchAt + ballFlightDur + 0.12;
        } else if (projectileType === 'laser_eyes') {
          // AI Glowing Laser Eyes: 0.34s optic lock-on charge -> 0.72s twin searing eye-laser beam blast!
          ballLaunchAt = 0.34;
          ballFlightDur = 0.72;
          stage1TimeScale = 1.0;
          stage1Dur = ballLaunchAt + ballFlightDur + 0.1;
        } else if (projectileType === 'sky_dash') {
          // Shrimpken Sky-Dash: 0.44s fly high up -> 0.14s apex lock-on -> 0.34s meteor dive straight into opponent!
          ballLaunchAt = 0.58;
          ballFlightDur = 0.34;
          stage1TimeScale = 1.25;
          stage1Dur = ballLaunchAt + ballFlightDur + 0.24;
        } else if (isProjectileAttack) {
          const nativeProjClip =
            projectileType === 'soccer_ball'
              ? 'Kick'
              : projectileType === 'classroom_prop'
                ? 'Attack'
                : 'Attack';
          const projClipDur = getClipDuration(
            attackerInst,
            nativeProjClip,
            projectileType === 'soccer_ball' ? kickClipDur : atkClipDur
          );
          stage1TimeScale = Math.max(1.0, Math.min(1.85, projClipDur / 0.86));
          const fullAnimDur = projClipDur / stage1TimeScale;
          ballLaunchAt = Math.max(0.22, Math.min(0.36, fullAnimDur * 0.34));
          ballFlightDur = projectileType === 'classroom_prop' ? 0.34 : 0.25;
          stage1Dur = Math.max(fullAnimDur + 0.08, ballLaunchAt + ballFlightDur + 0.32);
        } else if (comboTier === 1) {
          const primaryDur = resolvedStyle === 'punch' ? atkClipDur : kickClipDur;
          stage1TimeScale = Math.max(1.0, Math.min(1.85, primaryDur / 0.84));
          stage1Dur = primaryDur / stage1TimeScale + 0.08;
        } else if (comboTier === 2) {
          stage1TimeScale = Math.max(1.15, Math.min(2.15, atkClipDur / 0.56));
          stage2TimeScale = Math.max(1.0, Math.min(1.85, kickClipDur / 0.8));
          stage1Dur = atkClipDur / stage1TimeScale;
          stage2Dur = kickClipDur / stage2TimeScale + 0.08;
        } else {
          stage1TimeScale = Math.max(1.2, Math.min(2.2, atkClipDur / 0.5));
          stage2TimeScale = Math.max(1.15, Math.min(2.1, kickClipDur / 0.54));
          stage3TimeScale = Math.max(1.0, Math.min(1.85, kickClipDur / 0.82));
          stage1Dur = atkClipDur / stage1TimeScale;
          stage2Dur = kickClipDur / stage2TimeScale;
          stage3Dur = kickClipDur / stage3TimeScale + 0.08;
        }

        const stage1End = runEnd + stage1Dur;
        const stage2End = stage1End + stage2Dur;
        const strikeEnd = stage2End + stage3Dur;
        const returnEnd =
          isProjectileAttack && projectileType !== 'sky_dash' && !isHamsterGrapple
            ? strikeEnd
            : strikeEnd + 0.38;

        const computedStrikeX =
          projectileType === 'hamster_tackle'
            ? Math.max(-3.55, Math.min(3.55, defenderHomeX - dir * 0.1))
            : projectileType === 'hamster_lift_throw'
              ? defenderHomeX - dir * 0.82
              : isProjectileAttack && projectileType !== 'sky_dash'
                ? attackerHomeX
                : defenderHomeX - dir * 1.54;

        activeAttack = {
          event: nextEv,
          strikeStyle: resolvedStyle,
          comboTier,
          projectileType,
          classroomPropKind,
          ballLaunched: false,
          kameChargeStarted: false,
          skyLaunchSfxFired: false,
          liftSfxFired: false,
          throwSfxFired: false,
          stage1Started: false,
          stage2Started: false,
          stage3Started: false,
          elapsed: 0,
          startX: attackerInst.root.position.x,
          strikeX: computedStrikeX,
          homeX: attackerHomeX,
          hit1Fired: false,
          hit2Fired: false,
          hit3Fired: false,
          lastDustTime: 0,
          runEnd,
          stage1End,
          stage2End,
          strikeEnd,
          returnEnd,
          stage1TimeScale,
          stage2TimeScale,
          stage3TimeScale,
          ballLaunchAt,
          ballFlightDur,
        };

        if (nextEv.isRageArt) {
          rageStageDimTimer = 1.85;
          rageSpotlightX = attackerHomeX * 0.55;
          rageSpotlightColor =
            attackerKey === 'ronaldo'
              ? '#10b981'
              : attackerKey === 'messi'
                ? '#38bdf8'
                : '#ef4444';
          bloomBoostPulse = Math.max(bloomBoostPulse, 1.25);
          playFightingSFX('rage_art');
          playFighterSignatureVoice(attackerKey, 'rage', { withCrowdRoar: true });
          zoomPulse = 1.45;
          zoomFocusX = attackerHomeX * 0.52;
        }
        limbTrailRig.clearChannel(0);
        limbTrailRig.clearChannel(1);

        if (!isProjectileAttack) {
          soccerBallGroup.visible = false;
          shurikenGroup.visible = false;
          katanaWaveGroup.visible = false;
          classroomPropRig.setActiveProp(null);
          kamehamehaRig.hide();
          shrimpkenFlightRig.hide();
          laserEyesRig.hide();
          playFightingSFX('dash');
        }
      }

      const smoothFast = 1 - Math.exp(-15 * dt);
      const smoothMed = 1 - Math.exp(-9 * dt);

      if (leftInst && rightInst) {
        const leftHasFallClip = leftInst.hasNativeFallClip;
        const rightHasFallClip = rightInst.hasNativeFallClip;

        let leftTargetX = leftWon ? -1.05 : leftDefeated ? LEFT_HOME_X - 0.72 : LEFT_HOME_X;
        let rightTargetX = rightWon ? 1.05 : rightDefeated ? RIGHT_HOME_X + 0.72 : RIGHT_HOME_X;
        // Relax pose grooves rhythmically while dancing instead of standing stiff!
        const leftGrooveY =
          !leftDefeated && !leftWon && !p.leftStunned && !p.leftFrozen && leftHurtTimer <= 0
            ? Math.abs(Math.sin(elapsed * 5.2)) * 0.055
            : 0;
        const rightGrooveY =
          !rightDefeated && !rightWon && !p.rightStunned && !p.rightFrozen && rightHurtTimer <= 0
            ? Math.abs(Math.sin(elapsed * 5.2 + 1.1)) * 0.055
            : 0;
        let leftTargetY = leftDefeated && !leftHasFallClip ? 0.34 : leftGrooveY;
        let rightTargetY = rightDefeated && !rightHasFallClip ? 0.34 : rightGrooveY;
        let leftTargetYaw = leftWon ? 0.22 : Math.PI * 0.48;
        let rightTargetYaw = rightWon ? -0.22 : -Math.PI * 0.48;
        let leftTargetRotZ = leftDefeated && !leftHasFallClip ? 1.48 : 0;
        let rightTargetRotZ = rightDefeated && !rightHasFallClip ? -1.48 : 0;

        let leftDesiredClip = leftDefeated
          ? leftHasFallClip
            ? 'Fall'
            : 'Hurt'
          : leftWon
            ? 'Victory'
            : p.leftStunned
              ? 'Hurt'
              : 'Dance';
        let rightDesiredClip = rightDefeated
          ? rightHasFallClip
            ? 'Fall'
            : 'Hurt'
          : rightWon
            ? 'Victory'
            : p.rightStunned
              ? 'Hurt'
              : 'Dance';

        let leftClipOptions: {
          fadeDuration?: number;
          loopOnce?: boolean;
          timeScale?: number;
          forceRestart?: boolean;
        } = { fadeDuration: 0.14, loopOnce: leftDefeated, timeScale: leftDesiredClip === 'Dance' ? 1.05 : 1 };
        let rightClipOptions: {
          fadeDuration?: number;
          loopOnce?: boolean;
          timeScale?: number;
          forceRestart?: boolean;
        } = { fadeDuration: 0.14, loopOnce: rightDefeated, timeScale: rightDesiredClip === 'Dance' ? 1.05 : 1 };

        attackerAuraMesh.visible = false;

        // Synchronized defender grapple/tackle override (driven frame-by-frame during Hamster English's Tackle Push & Lift-and-Throw)
        let defenderGrappleSide: 'left' | 'right' | null = null;
        let defenderGrappleX = 0;
        let defenderGrappleY = 0;
        let defenderGrappleRotZ = 0;
        let defenderGrappleClip: string | null = null;

        // =====================================================================
        // ATTACK CHOREOGRAPHY:
        // - Single attacks alternate per fighter:
        //   (1) Stationary 3D Signature Projectile (Soccer Ball / Ninja Shuriken / Katana Crescent Wave)
        //   (2) Close Combat Dash Forward -> full attack/kick -> Dash Back
        // - Hamster English: Heavy Tackle Push on normal hits, Overhead Lift-and-Throw on combos/K.O.s
        // - 2x, 3x+, and Rage Art Super Finishers are ALWAYS Close Combat ONLY
        // =====================================================================
        if (activeAttack) {
          activeAttack.elapsed += dt;
          const t = activeAttack.elapsed;
          const isLeft = activeAttack.event.attacker === 'left';
          const dir: 1 | -1 = isLeft ? 1 : -1;
          const attackerKey = isLeft ? leftKey : rightKey;
          const defenderKey = isLeft ? rightKey : leftKey;
          const defenderHomeX = isLeft ? RIGHT_HOME_X : LEFT_HOME_X;
          const defenderSide: 'left' | 'right' = isLeft ? 'right' : 'left';
          const comboCount = activeAttack.event.comboCount ?? activeAttack.comboTier;
          const style = activeAttack.strikeStyle;
          const projType = activeAttack.projectileType;
          const isProjectileAttack = projType !== 'none';
          const isRageArt = Boolean(activeAttack.event.isRageArt);
          const defenderGuarded = Boolean(activeAttack.event.defenderGuarded);

          // Glow energy ring under attacker during Jump Kick, Projectile Shot, or 2x/3x+/Rage Art combos
          if (
            (activeAttack.comboTier >= 2 || style === 'jump_kick' || isProjectileAttack || isRageArt) &&
            t < activeAttack.strikeEnd
          ) {
            const attackerCurX = isLeft ? leftInst.root.position.x : rightInst.root.position.x;
            attackerAuraMesh.visible = true;
            attackerAuraMesh.position.set(attackerCurX, 0.06, 0);
            attackerAuraMesh.rotation.z = elapsed * (isRageArt ? 9.5 : activeAttack.comboTier >= 3 ? 6.5 : 4.5);
            const pulse = 1 + Math.sin(elapsed * 18) * 0.12;
            attackerAuraMesh.scale.setScalar((isRageArt ? 1.45 : activeAttack.comboTier >= 3 ? 1.28 : 1.05) * pulse);
            auraMat.color.set(
              isRageArt
                ? '#ef4444'
                : activeAttack.comboTier >= 3
                  ? '#38bdf8'
                  : style === 'jump_kick'
                    ? '#34d399'
                    : '#facc15'
            );
            auraMat.opacity = 0.9;
          }

          const applyDefenderImpactReaction = (
            isKO: boolean,
            baseHurtTime: number,
            baseRecoil: number,
            koRecoil: number,
            forceFall = false
          ) => {
            if (defenderGuarded && !isKO) {
              playFightingSFX('parry');
              parryBarrierMesh.visible = true;
              parryBarrierMesh.position.set(defenderHomeX - dir * 0.55, 1.38, 0.25);
              parryBarrierMesh.scale.setScalar(1.0);
              parryBarrierMat.opacity = 0.92;
              parryBarrierTimer = 0.42;

              // Guarded hit: crisp hit animation + short step-back
              if (isLeft) {
                rightHitMode = 'step_back';
                rightHitDuration = 0.42;
                rightHurtTimer = 0.42;
                rightHitForceRestart = true;
                rightRecoilX = baseRecoil * 0.52;
              } else {
                leftHitMode = 'step_back';
                leftHitDuration = 0.42;
                leftHurtTimer = 0.42;
                leftHitForceRestart = true;
                leftRecoilX = -baseRecoil * 0.52;
              }
              return;
            }

            // Decide whether this hit causes a dramatic Knockdown Fall or a crisp Hurt + Step Back
            const nextCount = isLeft ? ++rightHitCounter : ++leftHitCounter;
            const shouldFall =
              !isKO &&
              (forceFall ||
                activeAttack.comboTier >= 2 ||
                style === 'jump_kick' ||
                nextCount % 3 === 0);

            // Kick up sand dust around the defender's feet as they stumble back or fall!
            for (let dIdx = 0; dIdx < (shouldFall ? 4 : 2); dIdx++) {
              spawnDustPuff(
                defenderHomeX + dir * (0.1 + dIdx * 0.18),
                0.16,
                (Math.random() - 0.5) * 0.45,
                dir * (1.2 + Math.random() * 1.4),
                0.75 + Math.random() * 0.55,
                shouldFall ? 1.2 : 0.9
              );
            }

            if (isLeft) {
              if (isKO) {
                rightDefeated = true;
                rightHitMode = 'fall';
                rightHitDuration = 2.6;
                rightHurtTimer = 2.6;
                rightHitForceRestart = true;
                rightRecoilX = koRecoil * 1.25;
              } else if (shouldFall) {
                rightHitMode = 'fall';
                rightHitDuration = 1.28;
                rightHurtTimer = 1.28;
                rightHitForceRestart = true;
                rightFallThudPlayed = false;
                rightRecoilX = Math.max(baseRecoil * 1.65, 1.38);
              } else {
                rightHitMode = 'step_back';
                rightHitDuration = Math.max(baseHurtTime + 0.24, 0.76);
                rightHurtTimer = rightHitDuration;
                rightHitForceRestart = true;
                rightRecoilX = Math.max(baseRecoil * 1.5, 1.05);
              }
            } else {
              if (isKO) {
                leftDefeated = true;
                leftHitMode = 'fall';
                leftHitDuration = 2.6;
                leftHurtTimer = 2.6;
                leftHitForceRestart = true;
                leftRecoilX = -koRecoil * 1.25;
              } else if (shouldFall) {
                leftHitMode = 'fall';
                leftHitDuration = 1.28;
                leftHurtTimer = 1.28;
                leftHitForceRestart = true;
                leftFallThudPlayed = false;
                leftRecoilX = -Math.max(baseRecoil * 1.65, 1.38);
              } else {
                leftHitMode = 'step_back';
                leftHitDuration = Math.max(baseHurtTime + 0.24, 0.76);
                leftHurtTimer = leftHitDuration;
                leftHitForceRestart = true;
                leftRecoilX = -Math.max(baseRecoil * 1.5, 1.05);
              }
            }
          };

          if (t < activeAttack.runEnd) {
            // PHASE 1: Dash forward toward opponent (close-combat attacks & all combos)
            const u = easeInOutQuad(t / activeAttack.runEnd);
            const curX = activeAttack.startX + (activeAttack.strikeX - activeAttack.startX) * u;
            const hopY = Math.sin(u * Math.PI * 3) * 0.08;

            if (isLeft) {
              leftTargetX = curX;
              leftTargetY = Math.max(0, hopY);
              leftTargetYaw = Math.PI * 0.48;
              leftDesiredClip = 'Run';
              leftClipOptions = { fadeDuration: 0.06, timeScale: 1.75 };
            } else {
              rightTargetX = curX;
              rightTargetY = Math.max(0, hopY);
              rightTargetYaw = -Math.PI * 0.48;
              rightDesiredClip = 'Run';
              rightClipOptions = { fadeDuration: 0.06, timeScale: 1.75 };
            }

            if (t - activeAttack.lastDustTime >= 0.055) {
              activeAttack.lastDustTime = t;
              spawnDustPuff(
                curX - dir * 0.42,
                0.18,
                (Math.random() - 0.5) * 0.4,
                -dir * (1.5 + Math.random() * 1.1),
                0.9 + Math.random() * 0.6,
                activeAttack.comboTier >= 2 ? 1.25 : 0.95
              );
            }
          } else if (t < activeAttack.strikeEnd) {
            // PHASE 2: Execute complete, uninterrupted strike or signature projectile animation
            const strikeTime = t - activeAttack.runEnd;
            const impactX = defenderHomeX - dir * 0.38;

            const signatureRangedClip =
              projType === 'soccer_ball'
                ? 'Kick'
                : projType === 'kamehameha'
                  ? 'CastSpell'
                  : projType === 'laser_eyes'
                    ? 'LaserEyes'
                    : projType === 'sky_dash'
                      ? 'Flip'
                      : projType === 'classroom_prop'
                        ? 'Attack'
                        : 'Attack';

            let moveClip: string = isProjectileAttack
              ? signatureRangedClip
              : activeAttack.event.move;
            let clipTimeScale = activeAttack.stage1TimeScale;
            let forceRestartClip = false;
            let lunge = 0;
            let hopY = 0;
            let bodyTiltZ = 0;
            let customAttackerX: number | null = null;

            if (!activeAttack.stage1Started) {
              activeAttack.stage1Started = true;
              forceRestartClip = true;
            }

            if (projType === 'hamster_tackle') {
              // ===============================================================
              // HAMSTER ENGLISH SIGNATURE (NORMAL HIT): HEAVY TACKLE PUSH!
              // Low shoulder charge -> body-check collision -> shoves opponent sliding back across the arena!
              // ===============================================================
              const chargeDur = activeAttack.ballLaunchAt; // 0.36s
              const shoveDur = activeAttack.ballFlightDur; // 0.48s
              const contactX = defenderHomeX - dir * 1.15;
              const shoveEndX = activeAttack.strikeX;
              const defenderPushedX = Math.max(-3.95, Math.min(3.95, defenderHomeX + dir * 1.55));

              if (strikeTime < chargeDur) {
                // Phase A: Explosive low-stance sumo tackle sprint!
                const cU = easeInOutQuad(Math.max(0, Math.min(1, strikeTime / chargeDur)));
                moveClip = 'Run';
                clipTimeScale = 2.05;
                customAttackerX = activeAttack.startX + (contactX - activeAttack.startX) * cU;
                hopY = Math.sin(cU * Math.PI * 2.5) * 0.06;
                bodyTiltZ = -dir * (0.18 + 0.2 * cU);

                if (!activeAttack.skyLaunchSfxFired) {
                  activeAttack.skyLaunchSfxFired = true;
                  playFightingSFX('dash');
                  playFighterBattleCry('hamster_english', 'attack');
                }

                if (t - activeAttack.lastDustTime >= 0.05) {
                  activeAttack.lastDustTime = t;
                  spawnDustPuff(
                    customAttackerX - dir * 0.45,
                    0.18,
                    (Math.random() - 0.5) * 0.45,
                    -dir * (1.8 + Math.random() * 1.2),
                    0.9 + Math.random() * 0.6,
                    1.15
                  );
                }
              } else if (strikeTime < chargeDur + shoveDur) {
                // Phase B: Heavy shoulder collision & sustained floor push shoving the opponent far back!
                const sU = easeOutCubic(
                  Math.max(0, Math.min(1, (strikeTime - chargeDur) / shoveDur))
                );
                moveClip = 'Attack';
                clipTimeScale = 1.2;
                customAttackerX = contactX + (shoveEndX - contactX) * sU;
                hopY = 0.04 * (1 - sU);
                bodyTiltZ = -dir * (0.34 - 0.14 * sU);

                // Drive the opponent backward in lockstep with Hamster English's shove!
                defenderGrappleSide = defenderSide;
                defenderGrappleX = defenderHomeX + (defenderPushedX - defenderHomeX) * sU;
                defenderGrappleY = Math.sin(sU * Math.PI) * 0.14;
                defenderGrappleRotZ = -dir * (0.36 * (1 - sU * 0.35));
                defenderGrappleClip = 'Hurt';

                if (!activeAttack.hit1Fired) {
                  activeAttack.hit1Fired = true;
                  const isKO = Boolean(activeAttack.event.targetDefeated);
                  playFighterBattleCry('hamster_english', 'punch');
                  playFightingSFX(isKO ? 'ko' : defenderGuarded ? 'parry' : 'tackle_push');
                  window.setTimeout(
                    () => playFighterBattleCry(defenderKey, isKO ? 'ko' : 'hurt'),
                    55
                  );

                  triggerImpactVFX(
                    contactX + dir * 0.48,
                    dir,
                    'punch',
                    1,
                    true,
                    isKO,
                    'hamster_english'
                  );
                  pushHitPopup(
                    'hamster-tackle',
                    defenderSide,
                    isKO
                      ? 'K.O.!'
                      : defenderGuarded
                        ? `PARRY! -${activeAttack.event.damage}`
                        : `-${activeAttack.event.damage}`,
                    isKO
                      ? 'TACKLE PUSH K.O.!'
                      : defenderGuarded
                        ? 'TACKLE GUARDED!'
                        : 'HAMSTER TACKLE PUSH!',
                    1,
                    isKO
                  );
                  if (isKO) triggerComboBannerOverlay(4, 'K.O.!');
                }

                // Continuous sand-skid dust billowing under the shoved opponent's feet!
                if (t - activeAttack.lastDustTime >= 0.055) {
                  activeAttack.lastDustTime = t;
                  spawnDustPuff(
                    defenderGrappleX - dir * 0.25,
                    0.16,
                    (Math.random() - 0.5) * 0.5,
                    dir * (2.2 + Math.random() * 1.4),
                    0.85 + Math.random() * 0.55,
                    1.35
                  );
                }

                // Hand off seamlessly to recoil/stagger at the end of the shove (zero snap!)
                if (!activeAttack.hit2Fired && sU >= 0.88) {
                  activeAttack.hit2Fired = true;
                  const isKO = Boolean(activeAttack.event.targetDefeated);
                  applyDefenderImpactReaction(isKO, 0.52, 1.45, 1.55, false);
                  if (isLeft) {
                    rightRecoilX = defenderPushedX - RIGHT_HOME_X;
                  } else {
                    leftRecoilX = defenderPushedX - LEFT_HOME_X;
                  }
                }
              } else {
                // Brief follow-through settle before sprinting home
                moveClip = 'Attack';
                clipTimeScale = 1.0;
                customAttackerX = shoveEndX;
                hopY = 0;
                bodyTiltZ = 0;
              }
            } else if (projType === 'hamster_lift_throw') {
              // ===============================================================
              // HAMSTER ENGLISH SIGNATURE (COMBOS / RAGE ART / K.O.):
              // OVERHEAD LIFT-AND-THROW + CINEMATIC SEISMIC GROUND SLAM SHOCKWAVE!
              // ===============================================================
              const dashEnd = 0.3;
              const liftEnd = 0.68;
              const heaveEnd = activeAttack.ballLaunchAt; // 0.86s
              const slamTime = activeAttack.ballLaunchAt + activeAttack.ballFlightDur; // 1.38s
              const clinchX = activeAttack.strikeX; // defenderHomeX - dir * 0.82
              const slamX = Math.max(-3.9, Math.min(3.9, defenderHomeX + dir * 1.48));
              const isMegaThrow =
                Boolean(activeAttack.event.targetDefeated) || isRageArt || activeAttack.comboTier >= 3;

              if (strikeTime < dashEnd) {
                // Beat 1: High-speed rush right into grappling range!
                const dU = easeInOutQuad(Math.max(0, Math.min(1, strikeTime / dashEnd)));
                moveClip = 'Run';
                clipTimeScale = 2.0;
                customAttackerX = activeAttack.startX + (clinchX - activeAttack.startX) * dU;
                hopY = Math.sin(dU * Math.PI * 2) * 0.06;
                bodyTiltZ = -dir * 0.22 * dU;

                if (!activeAttack.skyLaunchSfxFired) {
                  activeAttack.skyLaunchSfxFired = true;
                  playFightingSFX('dash');
                  playFighterBattleCry('hamster_english', 'attack');
                }
                if (t - activeAttack.lastDustTime >= 0.05) {
                  activeAttack.lastDustTime = t;
                  spawnDustPuff(
                    customAttackerX - dir * 0.35,
                    0.16,
                    (Math.random() - 0.5) * 0.4,
                    -dir * 2.0,
                    0.85,
                    1.2
                  );
                }
              } else if (strikeTime < liftEnd) {
                // Beat 2: Clinch & hoist the opponent high overhead!
                const lU = easeOutCubic(
                  Math.max(0, Math.min(1, (strikeTime - dashEnd) / (liftEnd - dashEnd)))
                );
                const holdX = clinchX + dir * 0.14;
                moveClip = 'Jump';
                clipTimeScale = 0.9;
                customAttackerX = clinchX + dir * 0.14 * lU;
                hopY = Math.sin(lU * Math.PI) * 0.1;
                bodyTiltZ = dir * 0.16 * lU;

                // Lift opponent cleanly above Hamster English's head and rotate horizontally!
                defenderGrappleSide = defenderSide;
                defenderGrappleX = defenderHomeX + (holdX - defenderHomeX) * lU;
                defenderGrappleY = lU * 2.68;
                defenderGrappleRotZ = -dir * Math.PI * 0.48 * lU;
                defenderGrappleClip = 'Hurt';

                if (!activeAttack.liftSfxFired) {
                  activeAttack.liftSfxFired = true;
                  playFightingSFX('lift_heave');
                  zoomPulse = 0.85;
                  zoomFocusX = holdX * 0.45;
                }
                if (t - activeAttack.lastDustTime >= 0.075) {
                  activeAttack.lastDustTime = t;
                  spawnDustPuff(
                    holdX + (Math.random() - 0.5) * 0.8,
                    0.14,
                    (Math.random() - 0.5) * 0.5,
                    (Math.random() - 0.5) * 1.4,
                    1.4 + Math.random() * 0.8,
                    1.1
                  );
                }
              } else if (strikeTime < heaveEnd) {
                // Beat 3: Powerful back-arch wind-up & forward overhead heave!
                const hU = Math.max(0, Math.min(1, (strikeTime - liftEnd) / (heaveEnd - liftEnd)));
                const holdX = clinchX + dir * 0.14;
                moveClip = 'Attack';
                clipTimeScale = 1.45;
                customAttackerX = holdX + dir * 0.18 * hU;
                hopY = 0;
                // Arch back then whip violently forward to hurl!
                bodyTiltZ = hU < 0.45 ? dir * (0.16 + hU * 0.35) : -dir * ((hU - 0.45) / 0.55) * 0.38;

                defenderGrappleSide = defenderSide;
                defenderGrappleX =
                  hU < 0.45
                    ? holdX - dir * 0.24 * (hU / 0.45)
                    : holdX - dir * 0.24 + dir * 0.65 * ((hU - 0.45) / 0.55);
                defenderGrappleY = 2.68 + Math.sin(hU * Math.PI) * 0.32;
                defenderGrappleRotZ = -dir * (Math.PI * 0.48 + hU * 0.45);
                defenderGrappleClip = 'Hurt';

                if (!activeAttack.throwSfxFired && hU >= 0.4) {
                  activeAttack.throwSfxFired = true;
                  forceRestartClip = true;
                  playFightingSFX('sky_launch');
                  playFighterBattleCry('hamster_english', 'heavy');
                  zoomPulse = 1.1;
                  zoomFocusX = (holdX + slamX) * 0.35;
                }
              } else if (strikeTime < slamTime) {
                // Beat 4: Opponent soars across the arena in a dramatic parabolic aerial arc & plunges to the floor!
                const tU = Math.max(
                  0,
                  Math.min(1, (strikeTime - heaveEnd) / Math.max(0.01, slamTime - heaveEnd))
                );
                const launchStartX = clinchX + dir * 0.55;
                moveClip = 'Victory';
                clipTimeScale = 1.15;
                customAttackerX = clinchX + dir * 0.24 * (1 - tU * 0.5);
                hopY = 0;
                bodyTiltZ = -dir * 0.24 * (1 - tU);

                defenderGrappleSide = defenderSide;
                defenderGrappleX = launchStartX + (slamX - launchStartX) * tU;
                // Soars high up to ~3.55 units then accelerates steeply down to ground impact!
                defenderGrappleY = Math.max(
                  0.18,
                  2.68 * (1 - Math.pow(tU, 1.35)) + Math.sin(tU * Math.PI) * 1.65
                );
                // Dramatic mid-air tumble spin
                defenderGrappleRotZ = -dir * (Math.PI * 0.62 + tU * Math.PI * 1.35);
                defenderGrappleClip = 'Fall';

                zoomFocusX = defenderGrappleX * 0.42;
              } else {
                // Beat 5: CINEMATIC GROUND SLAM + 3D SEISMIC SHOCKWAVE!
                moveClip = 'Victory';
                clipTimeScale = 1.05;
                customAttackerX = clinchX;
                hopY = 0;
                bodyTiltZ = 0;

                if (!activeAttack.hit1Fired) {
                  activeAttack.hit1Fired = true;
                  const isKO = Boolean(activeAttack.event.targetDefeated);
                  playFightingSFX('ground_slam');
                  if (isKO) {
                    window.setTimeout(() => playFightingSFX('ko'), 70);
                  }
                  window.setTimeout(
                    () => playFighterBattleCry(defenderKey, isKO ? 'ko' : 'hurt'),
                    50
                  );

                  // Fire dedicated 3D multi-ring seismic shockwave crater + impact bursts + heavy camera shake!
                  triggerSeismicSlamVFX(slamX, isMegaThrow);
                  triggerImpactVFX(
                    slamX,
                    dir,
                    'super_combo',
                    isMegaThrow ? 3 : 2,
                    true,
                    isKO,
                    'hamster_english'
                  );
                  shakeTime = Math.max(shakeTime, isMegaThrow ? 0.62 : 0.46);
                  shakeIntensity = Math.max(shakeIntensity, isMegaThrow ? 0.48 : 0.34);

                  const slamSublabel = isKO
                    ? 'MEGA LIFT & THROW K.O.!!'
                    : isRageArt
                      ? 'RAGE LIFT & THROW SLAM!!'
                      : activeAttack.comboTier >= 3
                        ? 'SUPER LIFT & THROW SLAM!!'
                        : 'OVERHEAD LIFT & THROW!!';

                  pushHitPopup(
                    'hamster-lift-throw',
                    defenderSide,
                    isKO
                      ? 'K.O.!'
                      : defenderGuarded
                        ? `PARRY! -${activeAttack.event.damage}`
                        : `-${activeAttack.event.damage}`,
                    slamSublabel,
                    isMegaThrow ? 3 : 2,
                    isKO
                  );
                  triggerComboBannerOverlay(
                    isKO ? 4 : 3,
                    isKO ? 'MEGA SLAM K.O.!' : 'LIFT & THROW SLAM!!'
                  );

                  // Crash defender into the sand right inside the seismic shockwave crater!
                  applyDefenderImpactReaction(isKO, 0.72, 1.38, 1.48, true);
                  if (isLeft) {
                    rightRecoilX = slamX - RIGHT_HOME_X;
                  } else {
                    leftRecoilX = slamX - LEFT_HOME_X;
                  }
                }
              }
            } else if (projType === 'laser_eyes') {
              // ===============================================================
              // AI FIGHTERS SIGNATURE: GLOWING LASER EYES DUAL-BEAM STRIKE!
              // ===============================================================
              const chargeDur = activeAttack.ballLaunchAt;
              const beamDur = activeAttack.ballFlightDur;
              const eyeY = attackerKey === 'dragon_knight' ? 2.34 : 2.28;
              const eyeOriginX = activeAttack.homeX + dir * 0.18;
              const isSuperLaser = activeAttack.comboTier >= 2 || isRageArt;
              const laserColor =
                attackerKey === 'cyber_bot'
                  ? '#38bdf8'
                  : attackerKey === 'shadow_ninja'
                    ? '#facc15'
                    : '#ef4444';
              const laserTitle =
                attackerKey === 'cyber_bot'
                  ? 'CYBER LASER EYES!!'
                  : attackerKey === 'shadow_ninja'
                    ? 'SHADOW LASER EYES!!'
                    : 'DRAGON LASER EYES!!';

              moveClip = 'LaserEyes';
              clipTimeScale = 1.0;

              if (strikeTime < chargeDur) {
                // Phase A: Eyes flare up with intense optic lock-on glow!
                const cProg = Math.max(0, Math.min(1, strikeTime / chargeDur));
                bodyTiltZ = dir * 0.1 * cProg;
                lunge = -0.1 * cProg;

                if (!activeAttack.kameChargeStarted) {
                  activeAttack.kameChargeStarted = true;
                  playFightingSFX('kamehameha_charge');
                  playFighterBattleCry(attackerKey, 'attack');
                  zoomPulse = 0.65;
                  zoomFocusX = activeAttack.homeX * 0.55;
                }

                laserEyesRig.updateCharge(eyeOriginX, eyeY, dir, laserColor, cProg, elapsed);
                shakeTime = Math.max(shakeTime, 0.06);
                shakeIntensity = Math.max(shakeIntensity, 0.06 * cProg);
              } else {
                // Phase B: Fire twin searing laser beams directly from both glowing eyes!
                const bProg = Math.max(0, Math.min(1, (strikeTime - chargeDur) / beamDur));
                lunge = 0.22;
                bodyTiltZ = -dir * 0.08;

                if (!activeAttack.ballLaunched) {
                  activeAttack.ballLaunched = true;
                  playFightingSFX('laser_eyes');
                  playFighterBattleCry(attackerKey, 'heavy');
                  zoomPulse = 1.05;
                  zoomFocusX = (activeAttack.homeX + defenderHomeX) * 0.5;
                }

                laserEyesRig.updateBeams(
                  eyeOriginX + dir * 0.18,
                  eyeY,
                  defenderHomeX,
                  1.52,
                  dir,
                  laserColor,
                  bProg,
                  elapsed,
                  isSuperLaser
                );
                shakeTime = Math.max(shakeTime, 0.1);
                shakeIntensity = Math.max(shakeIntensity, isSuperLaser ? 0.22 : 0.14);

                if (!activeAttack.hit1Fired && bProg >= 0.14) {
                  activeAttack.hit1Fired = true;
                  const isKO = Boolean(activeAttack.event.targetDefeated);
                  playFightingSFX(isKO ? 'ko' : defenderGuarded ? 'parry' : 'combo3_super');
                  window.setTimeout(
                    () => playFighterBattleCry(defenderKey, isKO ? 'ko' : 'hurt'),
                    55
                  );

                  triggerImpactVFX(
                    impactX,
                    dir,
                    'super_combo',
                    isSuperLaser ? 3 : 2,
                    true,
                    isKO,
                    attackerKey
                  );
                  pushHitPopup(
                    'laser-eyes-hit',
                    defenderSide,
                    isKO
                      ? 'K.O.!'
                      : defenderGuarded
                        ? `PARRY! -${activeAttack.event.damage}`
                        : `-${activeAttack.event.damage}`,
                    isKO
                      ? `${laserTitle.replace('!!', '')} K.O.!!`
                      : defenderGuarded
                        ? 'LASER EYES GUARDED!'
                        : laserTitle,
                    isSuperLaser ? 3 : 2,
                    isKO
                  );
                  if (isKO) triggerComboBannerOverlay(4, 'K.O.!');
                  else if (isSuperLaser) triggerComboBannerOverlay(3, laserTitle);

                  applyDefenderImpactReaction(isKO, 0.62, 0.88, 1.15, true);
                }
              }
            } else if (projType === 'kamehameha') {
              // ===============================================================
              // FINN SIGNATURE: DRAGON BALL KAMEHAMEHA CHARGE + PLASMA BEAM!
              // ===============================================================
              const chargeDur = activeAttack.ballLaunchAt;
              const beamDur = activeAttack.ballFlightDur;
              const handX = activeAttack.homeX + dir * 0.58;
              const handY = 1.44;
              const isSuperKame = activeAttack.comboTier >= 2 || isRageArt;

              if (strikeTime < chargeDur) {
                // Phase A: Pull hands back, gather glowing blue-white Kamehameha energy sphere!
                const cProg = Math.max(0, Math.min(1, strikeTime / chargeDur));
                moveClip = 'WarmUp';
                clipTimeScale = 1.15;
                bodyTiltZ = dir * 0.14 * cProg;
                lunge = -0.18 * cProg;

                if (!activeAttack.kameChargeStarted) {
                  activeAttack.kameChargeStarted = true;
                  playFightingSFX('kamehameha_charge');
                  playFighterBattleCry('finn', 'attack');
                  zoomPulse = 0.72;
                  zoomFocusX = activeAttack.homeX * 0.55;
                }

                kamehamehaRig.updateCharge(activeAttack.homeX - dir * 0.12, 1.32, cProg, elapsed);
                shakeTime = Math.max(shakeTime, 0.08);
                shakeIntensity = Math.max(shakeIntensity, 0.07 * cProg);

                if (t - activeAttack.lastDustTime >= 0.08) {
                  activeAttack.lastDustTime = t;
                  spawnDustPuff(
                    activeAttack.homeX + (Math.random() - 0.5) * 0.9,
                    0.16,
                    (Math.random() - 0.5) * 0.5,
                    -dir * (0.8 + Math.random() * 0.9),
                    1.1 + Math.random() * 0.7,
                    0.95
                  );
                }
              } else {
                // Phase B: Unleash full-arena roaring Dragon Ball Kamehameha energy beam!
                const bProg = Math.max(0, Math.min(1, (strikeTime - chargeDur) / beamDur));
                moveClip = 'CastSpell';
                clipTimeScale = 1.1;
                lunge = 0.34;
                bodyTiltZ = -dir * 0.12;

                if (!activeAttack.ballLaunched) {
                  activeAttack.ballLaunched = true;
                  forceRestartClip = true;
                  playFightingSFX('kamehameha_beam');
                  playFighterBattleCry('finn', 'heavy');
                  zoomPulse = 1.1;
                  zoomFocusX = (activeAttack.homeX + defenderHomeX) * 0.5;
                }

                kamehamehaRig.updateBeam(
                  handX + dir * 0.25,
                  handY,
                  defenderHomeX,
                  dir,
                  bProg,
                  elapsed,
                  isSuperKame
                );
                shakeTime = Math.max(shakeTime, 0.12);
                shakeIntensity = Math.max(shakeIntensity, isSuperKame ? 0.24 : 0.16);

                if (!activeAttack.hit1Fired && bProg >= 0.2) {
                  activeAttack.hit1Fired = true;
                  const isKO = Boolean(activeAttack.event.targetDefeated);
                  playFightingSFX(isKO ? 'ko' : defenderGuarded ? 'parry' : 'combo3_super');
                  window.setTimeout(
                    () => playFighterBattleCry(defenderKey, isKO ? 'ko' : 'hurt'),
                    55
                  );

                  triggerImpactVFX(
                    impactX,
                    dir,
                    'super_combo',
                    isSuperKame ? 3 : 2,
                    true,
                    isKO,
                    'finn'
                  );
                  pushHitPopup(
                    'kamehameha-hit',
                    defenderSide,
                    isKO
                      ? 'K.O.!'
                      : defenderGuarded
                        ? `PARRY! -${activeAttack.event.damage}`
                        : `-${activeAttack.event.damage}`,
                    isKO
                      ? 'KAMEHAMEHA K.O.!!'
                      : defenderGuarded
                        ? 'KAMEHAMEHA GUARDED!'
                        : isSuperKame
                          ? 'SUPER KAMEHAMEHA!!'
                          : 'KAMEHAMEHA WAVE!!',
                    isSuperKame ? 3 : 2,
                    isKO
                  );
                  if (isKO) triggerComboBannerOverlay(4, 'K.O.!');
                  else if (isSuperKame) triggerComboBannerOverlay(3, 'KAMEHAMEHA!!');

                  // Kamehameha blasts the opponent off their feet into a knockdown fall!
                  applyDefenderImpactReaction(isKO, 0.65, 0.92, 1.18, true);
                }
              }
            } else if (projType === 'sky_dash') {
              // ===============================================================
              // SHRIMPKEN SIGNATURE: FLY HIGH UP INTO THE SKY -> METEOR DASH TO OPPONENT!
              // ===============================================================
              const ascendDur = 0.44;
              const apexHoldEnd = activeAttack.ballLaunchAt; // 0.58s
              const diveDur = activeAttack.ballFlightDur; // 0.34s
              const apexY = 2.68;
              const apexX = activeAttack.homeX - dir * 0.28;
              const diveEndX = defenderHomeX - dir * 1.32;

              if (strikeTime < ascendDur) {
                // Phase A: Launch high into the sky with Flip animation + jet boost rings!
                const aU = easeOutCubic(Math.max(0, Math.min(1, strikeTime / ascendDur)));
                moveClip = 'Flip';
                clipTimeScale = 1.45;
                customAttackerX = activeAttack.homeX + (apexX - activeAttack.homeX) * aU;
                hopY = apexY * aU;
                bodyTiltZ = dir * 0.24 * aU;

                if (!activeAttack.skyLaunchSfxFired) {
                  activeAttack.skyLaunchSfxFired = true;
                  playFightingSFX('sky_launch');
                  playFighterBattleCry('shrimpken', 'jump_kick');
                  for (let k = 0; k < 5; k++) {
                    spawnDustPuff(
                      activeAttack.homeX + (Math.random() - 0.5) * 0.8,
                      0.14,
                      (Math.random() - 0.5) * 0.5,
                      (Math.random() - 0.5) * 2.2,
                      1.1 + Math.random() * 0.8,
                      1.1
                    );
                  }
                }
                shrimpkenFlightRig.updateAscend(customAttackerX, hopY, elapsed);
              } else if (strikeTime < apexHoldEnd) {
                // Phase B: Brief airborne hover & lock-on at high apex!
                const hU = (strikeTime - ascendDur) / Math.max(0.01, apexHoldEnd - ascendDur);
                moveClip = 'Jump';
                clipTimeScale = 1.0;
                customAttackerX = apexX;
                hopY = apexY + Math.sin(hU * Math.PI) * 0.16;
                bodyTiltZ = -dir * 0.42 * hU;
                shrimpkenFlightRig.updateAscend(customAttackerX, hopY, elapsed);
              } else if (strikeTime < apexHoldEnd + diveDur) {
                // Phase C: Rocket diagonal meteor-dash straight into the opponent!
                const dU = easeInOutQuad(
                  Math.max(0, Math.min(1, (strikeTime - apexHoldEnd) / diveDur))
                );
                moveClip = 'Kick';
                clipTimeScale = 1.4;
                customAttackerX = apexX + (diveEndX - apexX) * dU;
                hopY = apexY * (1 - dU) + 0.14 * dU;
                bodyTiltZ = -dir * 0.68;

                if (!activeAttack.ballLaunched) {
                  activeAttack.ballLaunched = true;
                  forceRestartClip = true;
                  playFightingSFX('dash');
                  zoomPulse = 0.85;
                  zoomFocusX = (apexX + diveEndX) * 0.5;
                }

                shrimpkenFlightRig.updateDive(
                  customAttackerX,
                  hopY,
                  diveEndX - apexX,
                  -apexY,
                  elapsed
                );

                if (!activeAttack.hit1Fired && dU >= 0.78) {
                  activeAttack.hit1Fired = true;
                  const isKO = Boolean(activeAttack.event.targetDefeated);
                  playFighterBattleCry('shrimpken', isKO ? 'heavy' : 'jump_kick');
                  playFightingSFX(isKO ? 'ko' : defenderGuarded ? 'parry' : 'jump_kick');
                  window.setTimeout(
                    () => playFighterBattleCry(defenderKey, isKO ? 'ko' : 'hurt'),
                    55
                  );

                  triggerImpactVFX(
                    impactX,
                    dir,
                    'jump_kick',
                    activeAttack.comboTier >= 2 ? 3 : 2,
                    true,
                    isKO,
                    'shrimpken'
                  );
                  pushHitPopup(
                    'sky-dash-hit',
                    defenderSide,
                    isKO
                      ? 'K.O.!'
                      : defenderGuarded
                        ? `PARRY! -${activeAttack.event.damage}`
                        : `-${activeAttack.event.damage}`,
                    isKO
                      ? 'SKY DASH K.O.!!'
                      : defenderGuarded
                        ? 'SKY DASH PARRIED!'
                        : 'SHRIMPKEN SKY DASH!!',
                    2,
                    isKO
                  );
                  if (isKO) triggerComboBannerOverlay(4, 'K.O.!');

                  // High-speed aerial dive-dash sends opponent crashing to the ground!
                  applyDefenderImpactReaction(isKO, 0.62, 0.88, 1.15, true);
                }
              } else {
                // Brief landing follow-through before sprinting back
                shrimpkenFlightRig.hide();
                moveClip = 'Kick';
                customAttackerX = diveEndX;
                hopY = 0;
                bodyTiltZ = 0;
              }
            } else if (isProjectileAttack) {
              // STATIONARY 3D SIGNATURE PROJECTILE (Soccer Ball / Classroom Objects / Shuriken / Wave)
              moveClip = signatureRangedClip;
              clipTimeScale = activeAttack.stage1TimeScale;
              lunge = projType === 'classroom_prop' ? Math.sin(Math.min(1, strikeTime / 0.45) * Math.PI) * 0.24 : 0;
              hopY = 0;

              if (
                projType === 'soccer_ball' &&
                !activeAttack.ballLaunched &&
                strikeTime < activeAttack.ballLaunchAt
              ) {
                soccerBallGroup.visible = true;
                soccerWakeConeMesh.visible = false;
                soccerAuraRingMesh.visible = true;
                soccerAuraRingMat.opacity = 0.8;
                soccerBallGroup.position.set(activeAttack.strikeX + dir * 0.66, 0.36, 0.38);
                soccerBallGroup.scale.setScalar(1.0);
              }

              // Launch 3D signature projectile across the arena!
              if (!activeAttack.ballLaunched && strikeTime >= activeAttack.ballLaunchAt) {
                activeAttack.ballLaunched = true;
                if (projType === 'soccer_ball') {
                  soccerWakeConeMesh.visible = true;
                  playFightingSFX('kick');
                } else if (projType === 'classroom_prop') {
                  playFightingSFX('prop_throw');
                } else if (projType === 'shuriken') {
                  playFightingSFX('shuriken');
                } else {
                  playFightingSFX('katana_wave');
                }

                launchSignatureProjectile(
                  projType,
                  activeAttack.strikeX + dir * 0.68,
                  projType === 'soccer_ball' ? 0.44 : projType === 'classroom_prop' ? 1.52 : 1.38,
                  impactX,
                  1.46,
                  dir,
                  attackerKey,
                  false,
                  activeAttack.ballFlightDur,
                  activeAttack.classroomPropKind
                );
              }

              // Projectile arrives at opponent -> impact VFX, parry check, damage popup & hit/fall reaction!
              const ballImpactAt = activeAttack.ballLaunchAt + activeAttack.ballFlightDur;
              if (!activeAttack.hit1Fired && strikeTime >= ballImpactAt) {
                activeAttack.hit1Fired = true;
                const isKO = Boolean(activeAttack.event.targetDefeated);
                playFighterBattleCry(
                  attackerKey,
                  isKO ? 'heavy' : projType === 'soccer_ball' ? 'kick' : 'punch'
                );
                playFightingSFX(
                  isKO
                    ? 'ko'
                    : defenderGuarded
                      ? 'parry'
                      : projType === 'soccer_ball'
                        ? 'kick'
                        : projType === 'classroom_prop'
                          ? 'prop_smash'
                          : projType === 'shuriken'
                            ? 'shuriken'
                            : 'slash'
                );
                window.setTimeout(
                  () => playFighterBattleCry(defenderKey, isKO ? 'ko' : 'hurt'),
                  55
                );

                triggerImpactVFX(
                  impactX,
                  dir,
                  projType === 'soccer_ball' ? 'kick' : 'punch',
                  1,
                  true,
                  isKO,
                  attackerKey
                );

                const propMeta = activeAttack.classroomPropKind
                  ? CLASSROOM_PROP_LABELS[activeAttack.classroomPropKind]
                  : null;
                const isHeavyProp =
                  activeAttack.classroomPropKind === 'chair' ||
                  activeAttack.classroomPropKind === 'table';

                const sigSublabel = isKO
                  ? projType === 'soccer_ball'
                    ? 'GOAL STRIKE K.O.!'
                    : projType === 'classroom_prop' && propMeta
                      ? propMeta.ko
                      : projType === 'shuriken'
                        ? 'SHADOW SHURIKEN K.O.!'
                        : attackerKey === 'cyber_bot'
                          ? 'PLASMA BEAM K.O.!'
                          : attackerKey === 'dragon_knight'
                            ? 'DRAGON FLAME K.O.!'
                            : 'ENERGY WAVE K.O.!'
                  : defenderGuarded
                    ? 'PARRY DEFLECTED 60%!'
                    : projType === 'soccer_ball'
                      ? attackerKey === 'ronaldo'
                        ? 'CR7 POWER SHOT!'
                        : 'MESSI TOP-CORNER SHOT!'
                      : projType === 'classroom_prop' && propMeta
                        ? `${attackerKey.toUpperCase()} ${propMeta.hit}`
                        : projType === 'shuriken'
                          ? 'SHADOW SHURIKEN STORM!'
                          : attackerKey === 'cyber_bot'
                            ? 'CYBER PLASMA WAVE!'
                            : attackerKey === 'dragon_knight'
                              ? 'DRAGON FLAME WAVE!'
                              : 'CRESCENT BLADE WAVE!';

                pushHitPopup(
                  'proj-shot',
                  defenderSide,
                  isKO
                    ? 'K.O.!'
                    : defenderGuarded
                      ? `PARRY! -${activeAttack.event.damage}`
                      : `-${activeAttack.event.damage}`,
                  sigSublabel,
                  defenderGuarded ? 2 : isHeavyProp ? 2 : 1,
                  isKO
                );
                if (isKO) triggerComboBannerOverlay(4, 'K.O.!');

                // Heavy classroom furniture (Chair/Table) knocks the opponent flat on the ground!
                applyDefenderImpactReaction(isKO, 0.56, 0.72, 0.96, isHeavyProp);
              }
            } else if (activeAttack.comboTier === 1) {
              // SINGLE CLOSE-COMBAT ATTACK (Punch/Slash, Power Kick, or Aerial Jump Kick)
              const stageDur = Math.max(0.4, activeAttack.stage1End - activeAttack.runEnd - 0.08);
              const stageU = Math.max(0, Math.min(1, strikeTime / stageDur));
              clipTimeScale = activeAttack.stage1TimeScale;

              if (style === 'jump_kick') {
                moveClip = 'Kick';
                lunge = Math.sin(stageU * Math.PI) * 0.42;
                hopY = Math.sin(stageU * Math.PI) * 0.42;
                bodyTiltZ = -dir * Math.sin(stageU * Math.PI) * 0.18;

                if (!activeAttack.hit1Fired && strikeTime >= stageDur * 0.4) {
                  activeAttack.hit1Fired = true;
                  const isKO = Boolean(activeAttack.event.targetDefeated);
                  playFighterBattleCry(attackerKey, isKO ? 'heavy' : 'jump_kick');
                  playFightingSFX(isKO ? 'ko' : defenderGuarded ? 'parry' : 'jump_kick');
                  window.setTimeout(() => playFighterBattleCry(defenderKey, isKO ? 'ko' : 'hurt'), 55);

                  triggerImpactVFX(impactX, dir, 'jump_kick', 1, true, isKO, attackerKey);
                  pushHitPopup(
                    'jump-kick',
                    defenderSide,
                    isKO
                      ? 'K.O.!'
                      : defenderGuarded
                        ? `PARRY! -${activeAttack.event.damage}`
                        : `-${activeAttack.event.damage}`,
                    isKO
                      ? 'FLYING KICK K.O.!'
                      : defenderGuarded
                        ? 'COUNTER-PARRY 60%!'
                        : 'FLYING JUMP KICK!',
                    2,
                    isKO
                  );
                  if (isKO) triggerComboBannerOverlay(4, 'K.O.!');

                  applyDefenderImpactReaction(isKO, 0.52, 0.72, 0.92);
                }
              } else if (style === 'kick') {
                moveClip = 'Kick';
                lunge = Math.sin(stageU * Math.PI) * 0.36;
                hopY = Math.sin(stageU * Math.PI) * 0.16;

                if (!activeAttack.hit1Fired && strikeTime >= stageDur * 0.4) {
                  activeAttack.hit1Fired = true;
                  const isKO = Boolean(activeAttack.event.targetDefeated);
                  playFighterBattleCry(attackerKey, isKO ? 'heavy' : 'kick');
                  playFightingSFX(isKO ? 'ko' : defenderGuarded ? 'parry' : 'kick');
                  window.setTimeout(() => playFighterBattleCry(defenderKey, isKO ? 'ko' : 'hurt'), 55);

                  triggerImpactVFX(impactX, dir, 'kick', 1, true, isKO, attackerKey);
                  pushHitPopup(
                    'power-kick',
                    defenderSide,
                    isKO
                      ? 'K.O.!'
                      : defenderGuarded
                        ? `PARRY! -${activeAttack.event.damage}`
                        : `-${activeAttack.event.damage}`,
                    isKO
                      ? 'POWER KICK K.O.!'
                      : defenderGuarded
                        ? 'COUNTER-PARRY 60%!'
                        : attackerKey === 'mia'
                          ? 'MIA BOXING COMBO!'
                          : attackerKey === 'mike'
                            ? 'MIKE POWER FRONT KICK!'
                            : attackerKey === 'finn'
                              ? 'FINN FLYING FRONT KICK!'
                              : attackerKey === 'shrimpken'
                                ? 'SHRIMPKEN SNAP KICK!'
                                : attackerKey === 'red_shooter'
                                  ? 'RED SHOOTER POWER KICK!'
                                  : attackerKey === 'green_shooter'
                                    ? 'GREEN SHOOTER SNAP KICK!'
                                    : attackerKey === 'hamster_english'
                                      ? 'HAMSTER ENGLISH FRONT KICK!'
                                      : 'HIGH POWER KICK!',
                    defenderGuarded ? 2 : 1,
                    isKO
                  );
                  if (isKO) triggerComboBannerOverlay(4, 'K.O.!');

                  applyDefenderImpactReaction(isKO, 0.48, 0.65, 0.88);
                }
              } else {
                moveClip =
                  attackerKey === 'finn'
                    ? 'Chop'
                    : attackerKey === 'hamster_english'
                      ? activeAttack.event.id % 2 === 0
                        ? 'Slash'
                        : 'Attack'
                      : 'Attack';
                lunge = Math.sin(stageU * Math.PI) * 0.36;
                hopY = Math.sin(stageU * Math.PI) * 0.06;

                if (!activeAttack.hit1Fired && strikeTime >= stageDur * 0.4) {
                  activeAttack.hit1Fired = true;
                  const isKO = Boolean(activeAttack.event.targetDefeated);
                  playFighterBattleCry(attackerKey, isKO ? 'heavy' : 'punch');
                  playFightingSFX(
                    isKO
                      ? 'ko'
                      : defenderGuarded
                        ? 'parry'
                        : attackerKey === 'fighter'
                          ? 'slash'
                          : 'punch'
                  );
                  window.setTimeout(() => playFighterBattleCry(defenderKey, isKO ? 'ko' : 'hurt'), 55);

                  triggerImpactVFX(impactX, dir, 'punch', 1, true, isKO, attackerKey);
                  pushHitPopup(
                    'power-punch',
                    defenderSide,
                    isKO
                      ? 'K.O.!'
                      : defenderGuarded
                        ? `PARRY! -${activeAttack.event.damage}`
                        : `-${activeAttack.event.damage}`,
                    isKO
                      ? 'POWER STRIKE K.O.!'
                      : defenderGuarded
                        ? 'COUNTER-PARRY 60%!'
                        : attackerKey === 'fighter'
                          ? 'KATANA SLASH!'
                          : attackerKey === 'mia'
                            ? 'MIA RAPID BOXING!'
                            : attackerKey === 'mike'
                              ? 'MIKE SNAP KICK!'
                              : attackerKey === 'annie'
                                ? 'ANNIE FRONT KICK!'
                                : attackerKey === 'cyber_bot'
                                  ? 'MECH PLASMA PUNCH!'
                                  : attackerKey === 'shadow_ninja'
                                    ? 'SHADOW PALM STRIKE!'
                                    : attackerKey === 'dragon_knight'
                                      ? 'DRAGON GAUNTLET SLAM!'
                                      : attackerKey === 'finn'
                                        ? 'FINN KARATE CHOP!'
                                        : attackerKey === 'shrimpken'
                                          ? 'SHRIMPKEN BOXING FURY!'
                                          : attackerKey === 'red_shooter'
                                            ? 'RED SHOOTER UPPERCUT!'
                                            : attackerKey === 'green_shooter'
                                              ? 'GREEN SHOOTER CHOP!'
                                              : attackerKey === 'hamster_english'
                                                ? 'HAMSTER ENGLISH SUPER STRIKE!'
                                                : attackerKey === 'hamster_blue' || attackerKey === 'hamster_red'
                                                  ? 'SUMO HAMSTER SLAM!'
                                                  : 'POWER STRIKE!',
                    defenderGuarded ? 2 : 1,
                    isKO
                  );
                  if (isKO) triggerComboBannerOverlay(4, 'K.O.!');

                  applyDefenderImpactReaction(isKO, 0.45, 0.6, 0.85);
                }
              }
            } else if (activeAttack.comboTier === 2) {
              // 2x DOUBLE COMBO (CLOSE COMBAT ONLY for ALL fighters): Full Attack -> Full Kick Finisher
              const s1Dur = Math.max(0.35, activeAttack.stage1End - activeAttack.runEnd);
              const s2Dur = Math.max(0.45, activeAttack.stage2End - activeAttack.stage1End - 0.08);
              const inStage2 = t >= activeAttack.stage1End;

              if (!inStage2) {
                const u1 = Math.max(0, Math.min(1, strikeTime / s1Dur));
                moveClip = 'Attack';
                clipTimeScale = activeAttack.stage1TimeScale;
                lunge = Math.sin(u1 * Math.PI) * 0.28;
                hopY = Math.sin(u1 * Math.PI) * 0.06;

                if (!activeAttack.hit1Fired && strikeTime >= s1Dur * 0.42) {
                  activeAttack.hit1Fired = true;
                  playFighterBattleCry(attackerKey, 'punch');
                  playFightingSFX('combo2_hit1');
                  triggerImpactVFX(impactX, dir, 'punch', 1, false, false, attackerKey);
                  pushHitPopup('c2-1', defenderSide, 'HIT 1!', 'STRIKE COMBO', 2, false);
                  if (isLeft) {
                    rightHurtTimer = 0.28;
                    rightRecoilX = 0.34;
                  } else {
                    leftHurtTimer = 0.28;
                    leftRecoilX = -0.34;
                  }
                }
              } else {
                const s2Time = t - activeAttack.stage1End;
                const u2 = Math.max(0, Math.min(1, s2Time / s2Dur));
                moveClip = 'Kick';
                clipTimeScale = activeAttack.stage2TimeScale;
                lunge = Math.sin(u2 * Math.PI) * 0.46;
                hopY = Math.sin(u2 * Math.PI) * 0.38;
                bodyTiltZ = -dir * Math.sin(u2 * Math.PI) * 0.14;

                if (!activeAttack.stage2Started) {
                  activeAttack.stage2Started = true;
                  forceRestartClip = true;
                }

                if (!activeAttack.hit2Fired && s2Time >= s2Dur * 0.42) {
                  activeAttack.hit2Fired = true;
                  const isKO = Boolean(activeAttack.event.targetDefeated);
                  playFighterBattleCry(attackerKey, isKO ? 'heavy' : 'kick');
                  playFightingSFX(isKO ? 'ko' : defenderGuarded ? 'parry' : 'combo2_finisher');
                  window.setTimeout(() => playFighterBattleCry(defenderKey, isKO ? 'ko' : 'hurt'), 55);

                  triggerImpactVFX(impactX, dir, 'kick', 2, true, isKO, attackerKey);
                  pushHitPopup(
                    'c2-2',
                    defenderSide,
                    isKO
                      ? 'K.O.!'
                      : defenderGuarded
                        ? `PARRY! -${activeAttack.event.damage}`
                        : `-${activeAttack.event.damage}`,
                    isKO
                      ? '2x COMBO K.O.!'
                      : defenderGuarded
                        ? 'GUARD DEFLECTED 60%!'
                        : '2x KICK FINISHER!',
                    2,
                    isKO
                  );
                  triggerComboBannerOverlay(isKO ? 4 : 2, isKO ? 'K.O.!' : '2x DOUBLE COMBO!');

                  applyDefenderImpactReaction(isKO, 0.56, 0.8, 0.94);
                }
              }
            } else {
              // 3x+ SUPER COMBO / RAGE ART ULTIMATE FINISHER (CLOSE COMBAT ONLY for ALL fighters)
              const s1Dur = Math.max(0.32, activeAttack.stage1End - activeAttack.runEnd);
              const s2Dur = Math.max(0.36, activeAttack.stage2End - activeAttack.stage1End);
              const s3Dur = Math.max(0.48, activeAttack.strikeEnd - activeAttack.stage2End - 0.08);

              if (t < activeAttack.stage1End) {
                const u1 = Math.max(0, Math.min(1, strikeTime / s1Dur));
                moveClip = 'Attack';
                clipTimeScale = activeAttack.stage1TimeScale;
                lunge = Math.sin(u1 * Math.PI) * 0.28;
                hopY = Math.sin(u1 * Math.PI) * 0.06;

                if (!activeAttack.hit1Fired && strikeTime >= s1Dur * 0.42) {
                  activeAttack.hit1Fired = true;
                  playFighterBattleCry(attackerKey, 'punch');
                  playFightingSFX('combo2_hit1');
                  triggerImpactVFX(impactX, dir, 'punch', 1, false, false, attackerKey);
                  pushHitPopup(
                    'c3-1',
                    defenderSide,
                    '1 HIT!',
                    isRageArt ? 'RAGE ART RUSH!' : 'POWER STRIKE',
                    2,
                    false
                  );
                  if (isLeft) {
                    rightHurtTimer = 0.24;
                    rightRecoilX = 0.28;
                  } else {
                    leftHurtTimer = 0.24;
                    leftRecoilX = -0.28;
                  }
                }
              } else if (t < activeAttack.stage2End) {
                const s2Time = t - activeAttack.stage1End;
                const u2 = Math.max(0, Math.min(1, s2Time / s2Dur));
                moveClip = 'Kick';
                clipTimeScale = activeAttack.stage2TimeScale;
                lunge = Math.sin(u2 * Math.PI) * 0.36;
                hopY = Math.sin(u2 * Math.PI) * 0.24;

                if (!activeAttack.stage2Started) {
                  activeAttack.stage2Started = true;
                  forceRestartClip = true;
                }

                if (!activeAttack.hit2Fired && s2Time >= s2Dur * 0.42) {
                  activeAttack.hit2Fired = true;
                  playFighterBattleCry(attackerKey, 'kick');
                  playFightingSFX('kick');
                  triggerImpactVFX(impactX, dir, 'kick', 2, false, false, attackerKey);
                  pushHitPopup(
                    'c3-2',
                    defenderSide,
                    '2 HITS!',
                    isRageArt ? 'RAGE BREAKER!' : 'ROUNDHOUSE KICK',
                    2,
                    false
                  );
                  if (isLeft) {
                    rightHurtTimer = 0.28;
                    rightRecoilX = 0.46;
                  } else {
                    leftHurtTimer = 0.28;
                    leftRecoilX = -0.46;
                  }
                }
              } else {
                const s3Time = t - activeAttack.stage2End;
                const u3 = Math.max(0, Math.min(1, s3Time / s3Dur));
                moveClip = 'Kick';
                clipTimeScale = activeAttack.stage3TimeScale;
                lunge = Math.sin(u3 * Math.PI) * 0.48;
                hopY = Math.sin(u3 * Math.PI) * 0.44;
                bodyTiltZ = -dir * Math.sin(u3 * Math.PI) * 0.2;

                if (!activeAttack.stage3Started) {
                  activeAttack.stage3Started = true;
                  forceRestartClip = true;
                }

                if (!activeAttack.hit3Fired && s3Time >= s3Dur * 0.44) {
                  activeAttack.hit3Fired = true;
                  const isKO = Boolean(activeAttack.event.targetDefeated);
                  const superTitle = isRageArt
                    ? 'RAGE ART ULTIMATE!'
                    : comboCount >= 4
                      ? `${comboCount}x ULTRA COMBO!`
                      : '3x SUPER COMBO!';
                  playFighterBattleCry(attackerKey, 'heavy');
                  playFightingSFX(
                    isKO ? 'ko' : isRageArt ? 'rage_art' : defenderGuarded ? 'parry' : 'combo3_super'
                  );
                  window.setTimeout(() => playFighterBattleCry(defenderKey, isKO ? 'ko' : 'hurt'), 55);

                  triggerImpactVFX(impactX, dir, 'super_combo', 3, true, isKO, attackerKey);
                  pushHitPopup(
                    'c3-3',
                    defenderSide,
                    isKO
                      ? 'K.O.!'
                      : defenderGuarded
                        ? `PARRY! -${activeAttack.event.damage}`
                        : `-${activeAttack.event.damage}`,
                    isKO
                      ? `${superTitle} K.O.!`
                      : defenderGuarded
                        ? 'PARRY ABSORBED 60%!'
                        : superTitle,
                    3,
                    isKO
                  );
                  triggerComboBannerOverlay(isKO ? 4 : 3, isKO ? 'K.O.!' : superTitle);

                  applyDefenderImpactReaction(isKO, 0.65, 0.94, 1.08);
                }
              }
            }

            const strikePosX =
              customAttackerX !== null ? customAttackerX : activeAttack.strikeX + dir * lunge;
            if (isLeft) {
              leftTargetX = strikePosX;
              leftTargetY = Math.max(0, hopY);
              leftTargetYaw = Math.PI * 0.48;
              leftTargetRotZ = bodyTiltZ;
              leftDesiredClip = moveClip;
              leftClipOptions = {
                fadeDuration: 0.05,
                loopOnce: projType !== 'kamehameha' || strikeTime >= activeAttack.ballLaunchAt,
                timeScale: clipTimeScale,
                forceRestart: forceRestartClip,
              };
            } else {
              rightTargetX = strikePosX;
              rightTargetY = Math.max(0, hopY);
              rightTargetYaw = -Math.PI * 0.48;
              rightTargetRotZ = bodyTiltZ;
              rightDesiredClip = moveClip;
              rightClipOptions = {
                fadeDuration: 0.05,
                loopOnce: projType !== 'kamehameha' || strikeTime >= activeAttack.ballLaunchAt,
                timeScale: clipTimeScale,
                forceRestart: forceRestartClip,
              };
            }
          } else if (t < activeAttack.returnEnd) {
            // PHASE 3: Turn & sprint back to home stance (close-combat, sky-dash & combos)
            kamehamehaRig.hide();
            shrimpkenFlightRig.hide();
            laserEyesRig.hide();
            if (soccerShotTimer <= 0) {
              soccerBallGroup.visible = false;
              shurikenGroup.visible = false;
              katanaWaveGroup.visible = false;
              classroomPropRig.setActiveProp(null);
            }
            if (activeAttack.event.targetDefeated) {
              activeAttack = null;
            } else {
              const u = easeInOutQuad(
                (t - activeAttack.strikeEnd) / (activeAttack.returnEnd - activeAttack.strikeEnd)
              );
              const curX = activeAttack.strikeX + (activeAttack.homeX - activeAttack.strikeX) * u;
              const hopY = Math.sin(u * Math.PI * 3) * 0.06;

              if (isLeft) {
                leftTargetX = curX;
                leftTargetY = Math.max(0, hopY);
                leftTargetYaw = u < 0.85 ? -Math.PI * 0.48 : Math.PI * 0.48;
                leftDesiredClip = 'Run';
                leftClipOptions = { fadeDuration: 0.06, timeScale: 1.65 };
              } else {
                rightTargetX = curX;
                rightTargetY = Math.max(0, hopY);
                rightTargetYaw = u < 0.85 ? Math.PI * 0.48 : -Math.PI * 0.48;
                rightDesiredClip = 'Run';
                rightClipOptions = { fadeDuration: 0.06, timeScale: 1.65 };
              }

              if (t - activeAttack.lastDustTime >= 0.075) {
                activeAttack.lastDustTime = t;
                spawnDustPuff(
                  curX + dir * 0.35,
                  0.18,
                  (Math.random() - 0.5) * 0.35,
                  dir * (1.2 + Math.random() * 0.8),
                  0.7 + Math.random() * 0.45,
                  0.85
                );
              }
            }
          } else {
            kamehamehaRig.hide();
            shrimpkenFlightRig.hide();
            laserEyesRig.hide();
            if (soccerShotTimer <= 0) {
              soccerBallGroup.visible = false;
              shurikenGroup.visible = false;
              katanaWaveGroup.visible = false;
              classroomPropRig.setActiveProp(null);
            }
            activeAttack = null;
          }
        } else {
          kamehamehaRig.hide();
          shrimpkenFlightRig.hide();
          laserEyesRig.hide();
          if (soccerShotTimer <= 0) {
            soccerBallGroup.visible = false;
            shurikenGroup.visible = false;
            katanaWaveGroup.visible = false;
            classroomPropRig.setActiveProp(null);
          }
        }

        // =====================================================================
        // UPGRADED DEFENDER HIT REACTION:
        // - Step-Back Hit: Crisp 'Hurt' clip restart + backward stagger/slide + lean + step back
        // - Knockdown Fall: Airborne knockback -> floor impact ('Fall' clip or 90deg knockdown) -> scramble up!
        // =====================================================================
        if (leftHurtTimer > 0) {
          leftHurtTimer = Math.max(0, leftHurtTimer - dt);
          if (!leftDefeated) {
            const prog = 1 - leftHurtTimer / Math.max(0.01, leftHitDuration);
            if (leftHitMode === 'fall') {
              if (prog < 0.24) {
                // Knocked off feet flying backward!
                const airU = prog / 0.24;
                leftTargetY = Math.sin(airU * Math.PI) * 0.56 + (leftHasFallClip ? 0 : 0.26 * airU);
                leftTargetRotZ = leftHasFallClip ? 0.14 * airU : 1.44 * airU;
                leftDesiredClip = leftHasFallClip ? 'Fall' : 'Hurt';
                leftClipOptions = {
                  fadeDuration: 0.04,
                  loopOnce: true,
                  timeScale: 1.15,
                  forceRestart: leftHitForceRestart,
                };
              } else if (prog < 0.78) {
                // Crashed onto the arena floor!
                if (!leftFallThudPlayed) {
                  leftFallThudPlayed = true;
                  playFightingSFX('knockdown');
                  for (let dk = 0; dk < 4; dk++) {
                    spawnDustPuff(
                      leftInst.root.position.x + (Math.random() - 0.5) * 0.9,
                      0.14,
                      (Math.random() - 0.5) * 0.5,
                      (Math.random() - 0.5) * 1.8,
                      0.65 + Math.random() * 0.5,
                      1.15
                    );
                  }
                }
                const bounce = prog < 0.34 ? Math.sin(((prog - 0.24) / 0.1) * Math.PI) * 0.16 : 0;
                leftTargetY = (leftHasFallClip ? 0 : 0.34) + bounce;
                leftTargetRotZ = leftHasFallClip ? 0 : 1.44;
                leftDesiredClip = leftHasFallClip ? 'Fall' : 'Hurt';
                leftClipOptions = { fadeDuration: 0.06, loopOnce: true, timeScale: 1.0 };
              } else {
                // Recovering and scrambling back up to fighting stance!
                const upU = (prog - 0.78) / 0.22;
                leftTargetY = (leftHasFallClip ? 0 : 0.34 * (1 - upU)) + Math.sin(upU * Math.PI) * 0.18;
                leftTargetRotZ = leftHasFallClip ? 0 : 1.44 * (1 - upU);
                leftDesiredClip = 'Jump';
                leftClipOptions = { fadeDuration: 0.08, loopOnce: true, timeScale: 1.35 };
              }
            } else {
              // Crisp Hit Animation + Backward Step-Back Stagger
              const lean = Math.sin(prog * Math.PI) * 0.22;
              leftTargetRotZ = lean;
              leftDesiredClip = 'Hurt';
              leftClipOptions = {
                fadeDuration: 0.04,
                loopOnce: false,
                timeScale: 1.28,
                forceRestart: leftHitForceRestart,
              };
            }
            leftHitForceRestart = false;
            if (leftHurtTimer <= 0) {
              leftHitMode = 'none';
            }
          }
        }

        if (rightHurtTimer > 0) {
          rightHurtTimer = Math.max(0, rightHurtTimer - dt);
          if (!rightDefeated) {
            const prog = 1 - rightHurtTimer / Math.max(0.01, rightHitDuration);
            if (rightHitMode === 'fall') {
              if (prog < 0.24) {
                const airU = prog / 0.24;
                rightTargetY = Math.sin(airU * Math.PI) * 0.56 + (rightHasFallClip ? 0 : 0.26 * airU);
                rightTargetRotZ = rightHasFallClip ? -0.14 * airU : -1.44 * airU;
                rightDesiredClip = rightHasFallClip ? 'Fall' : 'Hurt';
                rightClipOptions = {
                  fadeDuration: 0.04,
                  loopOnce: true,
                  timeScale: 1.15,
                  forceRestart: rightHitForceRestart,
                };
              } else if (prog < 0.78) {
                if (!rightFallThudPlayed) {
                  rightFallThudPlayed = true;
                  playFightingSFX('knockdown');
                  for (let dk = 0; dk < 4; dk++) {
                    spawnDustPuff(
                      rightInst.root.position.x + (Math.random() - 0.5) * 0.9,
                      0.14,
                      (Math.random() - 0.5) * 0.5,
                      (Math.random() - 0.5) * 1.8,
                      0.65 + Math.random() * 0.5,
                      1.15
                    );
                  }
                }
                const bounce = prog < 0.34 ? Math.sin(((prog - 0.24) / 0.1) * Math.PI) * 0.16 : 0;
                rightTargetY = (rightHasFallClip ? 0 : 0.34) + bounce;
                rightTargetRotZ = rightHasFallClip ? 0 : -1.44;
                rightDesiredClip = rightHasFallClip ? 'Fall' : 'Hurt';
                rightClipOptions = { fadeDuration: 0.06, loopOnce: true, timeScale: 1.0 };
              } else {
                const upU = (prog - 0.78) / 0.22;
                rightTargetY = (rightHasFallClip ? 0 : 0.34 * (1 - upU)) + Math.sin(upU * Math.PI) * 0.18;
                rightTargetRotZ = rightHasFallClip ? 0 : -1.44 * (1 - upU);
                rightDesiredClip = 'Jump';
                rightClipOptions = { fadeDuration: 0.08, loopOnce: true, timeScale: 1.35 };
              }
            } else {
              const lean = -Math.sin(prog * Math.PI) * 0.22;
              rightTargetRotZ = lean;
              rightDesiredClip = 'Hurt';
              rightClipOptions = {
                fadeDuration: 0.04,
                loopOnce: false,
                timeScale: 1.28,
                forceRestart: rightHitForceRestart,
              };
            }
            rightHitForceRestart = false;
            if (rightHurtTimer <= 0) {
              rightHitMode = 'none';
            }
          }
        }

        // Hold knockback further back while stunned/fallen, then step smoothly back to stance
        if (!leftDefeated) {
          const decay = leftHitMode === 'fall' && leftHurtTimer > 0.3 ? 1.8 : 4.2;
          leftRecoilX *= Math.exp(-decay * dt);
        }
        if (!rightDefeated) {
          const decay = rightHitMode === 'fall' && rightHurtTimer > 0.3 ? 1.8 : 4.2;
          rightRecoilX *= Math.exp(-decay * dt);
        }

        leftTargetX += leftDefeated ? 0 : leftRecoilX;
        rightTargetX += rightDefeated ? 0 : rightRecoilX;

        // Apply synchronized grapple/tackle transforms directly to the defender during Hamster English's Tackle Push & Lift-and-Throw!
        if (defenderGrappleSide === 'left' && !leftDefeated) {
          leftTargetX = defenderGrappleX;
          leftTargetY = Math.max(0, defenderGrappleY);
          leftTargetRotZ = defenderGrappleRotZ;
          if (defenderGrappleClip) {
            leftDesiredClip = defenderGrappleClip;
            leftClipOptions = { fadeDuration: 0.04, loopOnce: false, timeScale: 1.25 };
          }
        } else if (defenderGrappleSide === 'right' && !rightDefeated) {
          rightTargetX = defenderGrappleX;
          rightTargetY = Math.max(0, defenderGrappleY);
          rightTargetRotZ = defenderGrappleRotZ;
          if (defenderGrappleClip) {
            rightDesiredClip = defenderGrappleClip;
            rightClipOptions = { fadeDuration: 0.04, loopOnce: false, timeScale: 1.25 };
          }
        }

        playNormalizedFighterClip(leftInst, leftDesiredClip, leftClipOptions);
        playNormalizedFighterClip(rightInst, rightDesiredClip, rightClipOptions);

        leftInst.mixer?.update(p.leftFrozen ? 0 : dt);
        rightInst.mixer?.update(p.rightFrozen ? 0 : dt);

        const leftIsMovingFast =
          (activeAttack && activeAttack.event.attacker === 'left' && activeAttack.elapsed < activeAttack.returnEnd) ||
          defenderGrappleSide === 'left';
        const rightIsMovingFast =
          (activeAttack && activeAttack.event.attacker === 'right' && activeAttack.elapsed < activeAttack.returnEnd) ||
          defenderGrappleSide === 'right';

        leftInst.root.position.x +=
          (leftTargetX - leftInst.root.position.x) * (leftIsMovingFast ? 0.78 : smoothFast);
        leftInst.root.position.y +=
          (leftTargetY - leftInst.root.position.y) * (leftIsMovingFast ? 0.78 : smoothFast);
        leftInst.root.rotation.y += (leftTargetYaw - leftInst.root.rotation.y) * smoothFast;
        leftInst.root.rotation.z +=
          (leftTargetRotZ - leftInst.root.rotation.z) * (defenderGrappleSide === 'left' ? 0.72 : smoothMed);

        rightInst.root.position.x +=
          (rightTargetX - rightInst.root.position.x) * (rightIsMovingFast ? 0.78 : smoothFast);
        rightInst.root.position.y +=
          (rightTargetY - rightInst.root.position.y) * (rightIsMovingFast ? 0.78 : smoothFast);
        rightInst.root.rotation.y += (rightTargetYaw - rightInst.root.rotation.y) * smoothFast;
        rightInst.root.rotation.z +=
          (rightTargetRotZ - rightInst.root.rotation.z) * (defenderGrappleSide === 'right' ? 0.72 : smoothMed);

        // Emit Glowing 3D Limb & Weapon Motion Ribbon Trails during active strikes & jumps!
        if (activeAttack && activeAttack.elapsed < activeAttack.strikeEnd) {
          const isLeftAtk = activeAttack.event.attacker === 'left';
          const atkInst = isLeftAtk ? leftInst : rightInst;
          const atkKey = isLeftAtk ? leftKey : rightKey;
          const atkDir: 1 | -1 = isLeftAtk ? 1 : -1;
          const trailColor =
            activeAttack.event.isRageArt
              ? '#ef4444'
              : atkKey === 'ronaldo'
                ? '#22c55e'
                : atkKey === 'messi' || atkKey === 'finn' || atkKey === 'cyber_bot'
                  ? '#38bdf8'
                  : atkKey === 'mia' || atkKey === 'shadow_ninja'
                    ? '#f472b6'
                    : atkKey === 'annie'
                      ? '#a855f7'
                      : '#facc15';
          const ax = atkInst.root.position.x;
          const ay = atkInst.root.position.y;
          const swingPhase = activeAttack.elapsed * 18;
          // Channel 0: Primary striking fist / weapon sweeping arc
          const armX = ax + atkDir * (0.62 + Math.sin(swingPhase) * 0.45);
          const armY = ay + 1.52 + Math.cos(swingPhase) * 0.48;
          limbTrailRig.emitSample(0, armX, armY, 0.36, activeAttack.comboTier >= 2 ? 0.32 : 0.22, trailColor);
          // Channel 1: Secondary kick / aerial foot arc during kicks, jump kicks, or combos
          if (
            activeAttack.strikeStyle === 'kick' ||
            activeAttack.strikeStyle === 'jump_kick' ||
            activeAttack.comboTier >= 2 ||
            activeAttack.projectileType === 'soccer_ball'
          ) {
            const footX = ax + atkDir * (0.55 + Math.cos(swingPhase * 0.9) * 0.58);
            const footY = ay + 0.85 + Math.abs(Math.sin(swingPhase * 0.9)) * 0.95;
            limbTrailRig.emitSample(1, footX, footY, 0.3, 0.28, '#fde047');
          }
        }
        // Also emit blazing neon wake ribbon behind flying projectiles (soccer ball, shuriken, etc.)
        if (soccerShotTimer > 0 && activeProjectileKind === 'soccer_ball') {
          limbTrailRig.emitSample(
            1,
            soccerBallGroup.position.x,
            soccerBallGroup.position.y,
            soccerBallGroup.position.z,
            0.38,
            '#facc15'
          );
        }

        // Update embedded 3D Frozen (ground ice spikes + frost aura) & Dizzy (tilted 5-star halo + groggy sway)
        leftInst.updateStatusVFX(
          p.leftFrozen && !leftDefeated,
          p.leftStunned && !p.leftFrozen && !leftDefeated,
          elapsed
        );
        rightInst.updateStatusVFX(
          p.rightFrozen && !rightDefeated,
          p.rightStunned && !p.rightFrozen && !rightDefeated,
          elapsed
        );

        // Update 3D Reflex Guard Hexagonal Rings & Rage Flame Auras
        leftGuardMesh.visible = Boolean(p.leftShield && !leftDefeated);
        if (leftGuardMesh.visible) {
          leftGuardMesh.position.set(leftInst.root.position.x, 0.08, 0);
          leftGuardMesh.rotation.z = elapsed * 2.8;
          leftGuardMat.opacity = 0.55 + Math.sin(elapsed * 8) * 0.22;
        }
        rightGuardMesh.visible = Boolean(p.rightShield && !rightDefeated);
        if (rightGuardMesh.visible) {
          rightGuardMesh.position.set(rightInst.root.position.x, 0.08, 0);
          rightGuardMesh.rotation.z = -elapsed * 2.8;
          rightGuardMat.opacity = 0.55 + Math.sin(elapsed * 8) * 0.22;
        }

        const leftInRage = Boolean((p.leftRageActive || p.leftHp <= 25) && !leftDefeated && p.leftHp > 0);
        leftRageMesh.visible = leftInRage;
        if (leftInRage) {
          leftRageMesh.position.set(leftInst.root.position.x, 0.1, 0);
          leftRageMesh.rotation.z = -elapsed * 5.2;
          const rScale = 1 + Math.sin(elapsed * 14) * 0.12;
          leftRageMesh.scale.setScalar(rScale);
          leftRageMat.opacity = 0.68 + Math.sin(elapsed * 14) * 0.22;
        }

        const rightInRage = Boolean((p.rightRageActive || p.rightHp <= 25) && !rightDefeated && p.rightHp > 0);
        rightRageMesh.visible = rightInRage;
        if (rightInRage) {
          rightRageMesh.position.set(rightInst.root.position.x, 0.1, 0);
          rightRageMesh.rotation.z = elapsed * 5.2;
          const rScale = 1 + Math.sin(elapsed * 14) * 0.12;
          rightRageMesh.scale.setScalar(rScale);
          rightRageMat.opacity = 0.68 + Math.sin(elapsed * 14) * 0.22;
        }

        // Dynamic foot contact shadows
        leftShadow.position.x = leftInst.root.position.x;
        const leftShadowScale = Math.max(0.55, 1 - leftInst.root.position.y * 0.38);
        leftShadow.scale.set(
          leftDefeated ? 1.5 : leftShadowScale,
          leftDefeated ? 0.95 : leftShadowScale,
          1
        );

        rightShadow.position.x = rightInst.root.position.x;
        const rightShadowScale = Math.max(0.55, 1 - rightInst.root.position.y * 0.38);
        rightShadow.scale.set(
          rightDefeated ? 1.5 : rightShadowScale,
          rightDefeated ? 0.95 : rightShadowScale,
          1
        );

        // Animate supporting teammates standing on the Left & Right sides in Team Mode!
        const leftTeamAttacking = Boolean(activeAttack && activeAttack.event.attacker === 'left');
        const rightTeamAttacking = Boolean(activeAttack && activeAttack.event.attacker === 'right');

        for (let i = 0; i < leftSupportMembers.length; i++) {
          const m = leftSupportMembers[i];
          const hasFall = m.inst.hasNativeFallClip;
          const tX = leftDefeated
            ? m.baseX - (0.48 + i * 0.08)
            : leftTeamAttacking
              ? m.baseX + 0.32
              : leftHurtTimer > 0
                ? m.baseX - 0.24
                : m.baseX;
          const tY = leftDefeated && !hasFall ? 0.32 : 0;
          const tYaw = leftWon ? 0.28 : m.baseYaw;
          const tRotZ = leftDefeated && !hasFall ? 1.46 + (i % 2) * 0.05 : 0;

          m.inst.root.position.x += (tX - m.inst.root.position.x) * smoothMed;
          m.inst.root.position.y += (tY - m.inst.root.position.y) * smoothFast;
          m.inst.root.rotation.y += (tYaw - m.inst.root.rotation.y) * smoothMed;
          m.inst.root.rotation.z += (tRotZ - m.inst.root.rotation.z) * smoothMed;
          m.shadow.position.x = m.inst.root.position.x;
          m.shadow.scale.set(leftDefeated ? 1.38 : 1, leftDefeated ? 0.92 : 1, 1);
          m.inst.updateStatusVFX(false, false, elapsed);

          const desiredClip = leftDefeated
            ? hasFall
              ? 'Fall'
              : 'Hurt'
            : leftWon
              ? 'Victory'
              : leftHurtTimer > 0
                ? 'Hurt'
                : leftTeamAttacking
                  ? i % 2 === 0
                    ? 'Attack'
                    : 'Victory'
                  : 'Dance';
          playNormalizedFighterClip(m.inst, desiredClip, {
            fadeDuration: leftDefeated ? 0.1 : 0.16,
            loopOnce: leftDefeated,
            timeScale: leftTeamAttacking ? 1.15 : 1.05,
          });
          m.inst.mixer?.update(dt);
        }

        for (let i = 0; i < rightSupportMembers.length; i++) {
          const m = rightSupportMembers[i];
          const hasFall = m.inst.hasNativeFallClip;
          const tX = rightDefeated
            ? m.baseX + (0.48 + i * 0.08)
            : rightTeamAttacking
              ? m.baseX - 0.32
              : rightHurtTimer > 0
                ? m.baseX + 0.24
                : m.baseX;
          const tY = rightDefeated && !hasFall ? 0.32 : 0;
          const tYaw = rightWon ? -0.28 : m.baseYaw;
          const tRotZ = rightDefeated && !hasFall ? -(1.46 + (i % 2) * 0.05) : 0;

          m.inst.root.position.x += (tX - m.inst.root.position.x) * smoothMed;
          m.inst.root.position.y += (tY - m.inst.root.position.y) * smoothFast;
          m.inst.root.rotation.y += (tYaw - m.inst.root.rotation.y) * smoothMed;
          m.inst.root.rotation.z += (tRotZ - m.inst.root.rotation.z) * smoothMed;
          m.shadow.position.x = m.inst.root.position.x;
          m.shadow.scale.set(rightDefeated ? 1.38 : 1, rightDefeated ? 0.92 : 1, 1);
          m.inst.updateStatusVFX(false, false, elapsed);

          const desiredClip = rightDefeated
            ? hasFall
              ? 'Fall'
              : 'Hurt'
            : rightWon
              ? 'Victory'
              : rightHurtTimer > 0
                ? 'Hurt'
                : rightTeamAttacking
                  ? i % 2 === 0
                    ? 'Attack'
                    : 'Victory'
                  : 'Dance';
          playNormalizedFighterClip(m.inst, desiredClip, {
            fadeDuration: rightDefeated ? 0.1 : 0.16,
            loopOnce: rightDefeated,
            timeScale: rightTeamAttacking ? 1.15 : 1.05,
          });
          m.inst.mixer?.update(dt);
        }
      }

      if (parryBarrierTimer > 0) {
        parryBarrierTimer = Math.max(0, parryBarrierTimer - rawDt);
        const pProg = 1 - parryBarrierTimer / 0.42;
        parryBarrierMesh.scale.setScalar(0.85 + pProg * 0.55);
        parryBarrierMesh.rotation.y += rawDt * 8;
        parryBarrierMat.opacity = Math.max(0, (1 - pProg) * 0.92);
        if (parryBarrierTimer <= 0) {
          parryBarrierMesh.visible = false;
        }
      }

      // =======================================================================
      // UPDATE 3D SPECIAL VFX (Signature Projectiles, Punch Slashes, Kick Waves, Lightning)
      // =======================================================================
      if (soccerShotTimer > 0) {
        soccerShotTimer = Math.max(0, soccerShotTimer - rawDt);
        const progress = 1 - soccerShotTimer / soccerShotDuration;
        const curProjX =
          soccerShotStartX + (soccerShotTargetX - soccerShotStartX) * progress;
        const arcHeight =
          activeProjectileKind === 'soccer_ball'
            ? 0.42
            : activeProjectileKind === 'classroom_prop'
              ? 0.68
              : 0.16;
        const curProjY =
          soccerShotStartY +
          (soccerShotTargetY - soccerShotStartY) * progress +
          Math.sin(progress * Math.PI) * arcHeight;

        if (activeProjectileKind === 'classroom_prop') {
          classroomPropRig.group.position.set(curProjX, curProjY, 0.44);
          // Pens & pencils fly like supersonic darts; books/bags/chairs/tables tumble wildly end-over-end!
          if (activeClassroomProp === 'pen' || activeClassroomProp === 'pencil') {
            classroomPropRig.group.rotation.x += rawDt * 26;
            classroomPropRig.group.rotation.z = soccerShotDir === 1 ? -0.15 + (0.5 - progress) * 0.4 : Math.PI + 0.15 - (0.5 - progress) * 0.4;
          } else {
            classroomPropRig.group.rotation.z -= rawDt * 18 * soccerShotDir;
            classroomPropRig.group.rotation.x += rawDt * 12;
            classroomPropRig.group.rotation.y += rawDt * 8;
          }
          classroomPropRig.trailRing.rotation.x += rawDt * 16;
          classroomPropRig.trailRing.rotation.y += rawDt * 14;
          classroomPropRig.trailMat.opacity = Math.max(0, 1 - progress * 0.25) * 0.85;
        } else if (activeProjectileKind === 'soccer_ball') {
          soccerBallGroup.position.set(curProjX, curProjY, 0.38);
          soccerBallMesh.rotation.z -= rawDt * 36 * soccerShotDir;
          soccerBallMesh.rotation.x += rawDt * 18;
          soccerAuraRingMesh.rotation.x += rawDt * 24;
          soccerAuraRingMesh.rotation.y += rawDt * 20;
          soccerAuraRingMat.opacity = Math.max(0, 1 - progress * 0.3) * 0.95;
          soccerWakeConeMat.opacity = Math.max(0, 1 - progress * 0.35) * 0.82;
        } else if (activeProjectileKind === 'shuriken') {
          shurikenGroup.position.set(curProjX, curProjY, 0.42);
          shurikenGroup.rotation.z -= rawDt * 48 * soccerShotDir;
          shurikenRingMat.opacity = Math.max(0, 1 - progress * 0.25) * 0.92;
        } else if (activeProjectileKind === 'katana_wave') {
          katanaWaveGroup.position.set(curProjX, curProjY, 0.42);
          katanaWaveGroup.scale.set(
            soccerShotDir * (1.05 + progress * 0.45),
            1.05 + progress * 0.35,
            1
          );
          katanaWaveMat.opacity = Math.max(0, 1 - progress * 0.2) * 0.96;
        }

        if (soccerShotTimer <= 0) {
          soccerBallGroup.visible = false;
          shurikenGroup.visible = false;
          katanaWaveGroup.visible = false;
          classroomPropRig.setActiveProp(null);
          activeProjectileKind = 'none';
        }
      }

      if (slashTimer > 0) {
        slashTimer = Math.max(0, slashTimer - rawDt);
        const progress = 1 - slashTimer / slashDuration;
        const ease = easeOutCubic(progress);
        const fade = Math.max(0, 1 - Math.pow(progress, 1.5));

        const scale = 0.62 + ease * 1.08;
        slashMesh.scale.set(slashDirection * scale, scale, 1);
        slashCoreMesh.scale.set(slashDirection * scale * 0.88, scale * 0.88, 1);

        // Distinct 3D geometry orientation per strike style (Punch diagonal slash vs Kick horizontal wave vs Jump Kick downward slam)
        const baseRoll =
          slashStrikeStyle === 'kick'
            ? 0.08
            : slashStrikeStyle === 'jump_kick'
              ? -1.05
              : -0.62;
        const sweepRot = baseRoll + slashDirection * (progress * 1.65);
        const tiltX =
          slashStrikeStyle === 'kick'
            ? 0.72
            : slashStrikeStyle === 'jump_kick'
              ? -0.35
              : 0.14;
        slashMesh.rotation.set(tiltX, 0, sweepRot);
        slashCoreMesh.rotation.copy(slashMesh.rotation);

        slashMat.opacity = fade * 0.98;
        slashCoreMat.opacity = Math.max(0, 1 - progress * 2.0) * 0.95;

        if (slashShowCross) {
          crossSlashMesh.scale.set(-slashDirection * scale * 1.02, scale * 1.02, 1);
          crossSlashMesh.rotation.set(-0.22, 0, -sweepRot + 0.65);
          crossSlashMat.opacity = fade * 0.92;
        }

        if (slashShowVortex) {
          const vortexScale = 0.55 + ease * 1.45;
          aerialVortexRing1.scale.setScalar(vortexScale);
          aerialVortexRing2.scale.setScalar(vortexScale * 1.12);
          aerialVortexRing1.rotation.z += rawDt * 14;
          aerialVortexRing2.rotation.z -= rawDt * 16;
          vortexMat1.opacity = fade * 0.9;
          vortexMat2.opacity = fade * 0.85;
        }

        const ringScale = 0.45 + ease * 1.85;
        shockRing.scale.setScalar(ringScale);
        shockMat.opacity = fade * 0.88;

        groundRing.scale.setScalar(0.5 + ease * 2.2);
        groundRingMat.opacity = fade * 0.8;

        if (slashShowDome) {
          energyDome.scale.setScalar(0.45 + ease * 1.6);
          domeMat.opacity = Math.max(0, 1 - progress * 1.65) * 0.44;
        }

        const flashFade = Math.max(0, 1 - progress * 3.2);
        flashMesh.scale.setScalar(0.65 + (1 - flashFade) * 1.15);
        flashMat.opacity = flashFade * 0.98;

        if (slashTimer <= 0) {
          slashMesh.visible = false;
          crossSlashMesh.visible = false;
          slashCoreMesh.visible = false;
          shockRing.visible = false;
          aerialVortexRing1.visible = false;
          aerialVortexRing2.visible = false;
          groundRing.visible = false;
          energyDome.visible = false;
          flashMesh.visible = false;
        }
      }

      if (seismicTimer > 0) {
        seismicTimer = Math.max(0, seismicTimer - rawDt);
        const sProg = 1 - seismicTimer / Math.max(0.01, seismicDuration);
        const ease = easeOutCubic(sProg);
        const fade = Math.max(0, 1 - Math.pow(sProg, 1.35));

        const innerScale = 0.4 + ease * (seismicIsMega ? 3.8 : 2.9);
        const outerScale = 0.55 + ease * (seismicIsMega ? 5.2 : 4.1);
        seismicInnerRing.scale.set(innerScale, innerScale, 1 + (1 - ease) * 0.6);
        seismicOuterRing.scale.set(outerScale, outerScale, 1);
        seismicCraterMesh.scale.setScalar(0.6 + ease * (seismicIsMega ? 2.4 : 1.9));
        seismicCraterMesh.rotation.z += rawDt * 2.5;

        const pillarH = 0.25 + ease * (seismicIsMega ? 1.55 : 1.15);
        const pillarW = 0.7 + ease * (seismicIsMega ? 1.85 : 1.35);
        seismicPillarMesh.scale.set(pillarW, pillarH, pillarW);
        seismicPillarMesh.position.y = 1.8 * pillarH * 0.5;
        seismicPillarMesh.rotation.y += rawDt * 7.5;

        seismicInnerRingMat.opacity = fade * 0.96;
        seismicOuterRingMat.opacity = fade * 0.88;
        seismicCraterMat.opacity = Math.max(0, 1 - sProg * 1.15) * 0.9;
        seismicPillarMat.opacity = Math.max(0, 1 - sProg * 1.9) * 0.72;

        if (seismicTimer <= 0) {
          seismicGroup.visible = false;
        }
      }

      if (lightningTimer > 0) {
        lightningTimer = Math.max(0, lightningTimer - rawDt);
        lightningGroup.rotation.z += rawDt * 18;
        const flicker = Math.sin(elapsed * 95) > -0.25 ? 1 : 0.35;
        const scale = 0.8 + (1 - lightningTimer / 0.44) * 0.85;
        lightningGroup.scale.setScalar(scale);
        lightningMat.opacity = Math.min(1, (lightningTimer / 0.32) * flicker);
        if (lightningTimer <= 0) {
          lightningGroup.visible = false;
        }
      }

      for (let i = 0; i < sparks.length; i++) {
        const sp = sparks[i];
        if (sp.life <= 0) continue;
        sp.life -= rawDt;
        if (sp.life <= 0) {
          sp.mesh.visible = false;
          continue;
        }
        sp.vel.y -= 14.5 * rawDt;
        sp.mesh.position.addScaledVector(sp.vel, rawDt);
        sp.mesh.rotation.z += sp.spin * rawDt;
        sp.mesh.rotation.x += sp.spin * 0.7 * rawDt;
        const ratio = sp.life / sp.maxLife;
        (sp.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, ratio * 1.4);
        sp.mesh.scale.set(0.65 * ratio, 2.2 * ratio + 0.4, 0.65 * ratio);
      }

      for (let i = 0; i < dusts.length; i++) {
        const d = dusts[i];
        if (d.life <= 0) continue;
        d.life -= rawDt;
        if (d.life <= 0) {
          d.mesh.visible = false;
          continue;
        }
        d.vel.multiplyScalar(Math.exp(-4.0 * rawDt));
        d.vel.y += 0.5 * rawDt;
        d.mesh.position.addScaledVector(d.vel, rawDt);
        const progress = 1 - d.life / d.maxLife;
        const sc = (0.48 + progress * 1.7) * d.baseScale;
        d.mesh.scale.setScalar(sc);
        (d.mesh.material as THREE.MeshStandardMaterial).opacity = (1 - progress) * 0.62;
      }

      if (perfProfileRef.current.vfxDensity > 0.25) {
        limbTrailRig.update(rawDt);
        cinematicVfxRig.update(rawDt, elapsed);
      }
      bloomBoostPulse *= Math.exp(-3.4 * rawDt);

      // =======================================================================
      // DYNAMIC FIGHTING CAMERA (Heroic Zoom Punch + Victory Close-Up Orbit + Roll Tilt + Damped Shake)
      // =======================================================================
      zoomPulse *= Math.exp(-5.2 * rawDt);
      cameraRollZ *= Math.exp(-6.5 * rawDt);

      if (curWinSide && !isSquadBattle) {
        // Dramatic close-up victory showcase orbiting subtly around the winning fighter!
        const winX = curWinSide === 'left' ? -1.05 : 1.05;
        const orbitAngle = Math.sin(victoryOrbitElapsed * 0.85) * 0.24;
        const zoomInDist = Math.min(1.85, victoryOrbitElapsed * 1.45);
        targetCamPos.set(
          winX * 0.62 + Math.sin(orbitAngle) * 1.35,
          baseCamPos.y - 0.14,
          baseCamPos.z - zoomInDist
        );
        targetLookAt.set(winX * 0.82, baseLookAt.y + 0.08, 0);
      } else {
        const cappedZoom = Math.min(0.92, zoomPulse * 0.48);
        targetCamPos.set(
          zoomFocusX * cappedZoom * 0.36,
          baseCamPos.y - cappedZoom * 0.12,
          baseCamPos.z - cappedZoom
        );
        targetLookAt.set(zoomFocusX * cappedZoom * 0.42, baseLookAt.y, 0);
      }

      curCamPos.lerp(targetCamPos, 1 - Math.exp(-8.5 * rawDt));
      curLookAt.lerp(targetLookAt, 1 - Math.exp(-9.5 * rawDt));

      let sx = 0;
      let sy = 0;
      if (shakeTime > 0) {
        shakeTime = Math.max(0, shakeTime - rawDt);
        const mag = shakeIntensity * (shakeTime / 0.38);
        sx = (Math.random() - 0.5) * 2 * mag;
        sy = (Math.random() - 0.5) * 2 * mag;
      }

      camera.position.set(curCamPos.x + sx, curCamPos.y + sy, curCamPos.z);
      camera.lookAt(curLookAt.x + sx * 0.3, curLookAt.y + sy * 0.3, curLookAt.z);
      camera.rotation.z += cameraRollZ;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const maxAniso = Math.min(
      renderer.capabilities.getMaxAnisotropy(),
      initialPerf.maxAnisotropy
    );

    primaryAssetsPromise
      .then((entries) => {
        if (disposed) return;
        const assetMap = new Map(entries);
        const leftAsset = assetMap.get(leftKeysForScene[0])!;
        const rightAsset = assetMap.get(rightKeysForScene[0])!;

        const builtLeft = buildNormalizedFighterInstance(
          leftAsset,
          maxAniso,
          isSoftwareGl,
          squadBaseHeight
        );
        const builtRight = buildNormalizedFighterInstance(
          rightAsset,
          maxAniso,
          isSoftwareGl,
          squadBaseHeight
        );

        builtLeft.root.position.set(LEFT_HOME_X, 0, isSquadBattle ? 0.22 : 0);
        builtLeft.root.rotation.y = Math.PI * 0.48;
        leftShadow.position.set(LEFT_HOME_X, 0.015, isSquadBattle ? 0.22 : 0);

        builtRight.root.position.set(RIGHT_HOME_X, 0, isSquadBattle ? 0.22 : 0);
        builtRight.root.rotation.y = -Math.PI * 0.48;
        rightShadow.position.set(RIGHT_HOME_X, 0.015, isSquadBattle ? 0.22 : 0);

        leftInst = builtLeft;
        rightInst = builtRight;

        scene.add(builtLeft.root);
        scene.add(builtRight.root);

        const attachSupportMembers = (resolvedMap: Map<SumoFighterKey, any>) => {
          if (disposed) return;
          for (let i = 1; i < leftKeysForScene.length; i++) {
            const offset = SQUAD_SUPPORT_OFFSETS[i - 1];
            const asset = resolvedMap.get(leftKeysForScene[i]);
            if (!offset || !asset) continue;
            const sup = buildNormalizedFighterInstance(
              asset,
              maxAniso,
              isSoftwareGl,
              squadBaseHeight * offset.scale
            );
            const baseX = -offset.x;
            const baseZ = offset.z;
            const baseYaw = Math.PI * 0.46;
            sup.root.position.set(baseX, 0, baseZ);
            sup.root.rotation.y = baseYaw;
            sup.mixer?.update(i * 0.37);
            scene.add(sup.root);
            const supShadow = createFootShadow(baseX, baseZ, offset.scale * 0.85);
            leftSupportMembers.push({ inst: sup, shadow: supShadow, baseX, baseZ, baseYaw });
          }

          for (let i = 1; i < rightKeysForScene.length; i++) {
            const offset = SQUAD_SUPPORT_OFFSETS[i - 1];
            const asset = resolvedMap.get(rightKeysForScene[i]);
            if (!offset || !asset) continue;
            const sup = buildNormalizedFighterInstance(
              asset,
              maxAniso,
              isSoftwareGl,
              squadBaseHeight * offset.scale
            );
            const baseX = offset.x;
            const baseZ = offset.z;
            const baseYaw = -Math.PI * 0.46;
            sup.root.position.set(baseX, 0, baseZ);
            sup.root.rotation.y = baseYaw;
            sup.mixer?.update(i * 0.43 + 0.19);
            scene.add(sup.root);
            const supShadow = createFootShadow(baseX, baseZ, offset.scale * 0.85);
            rightSupportMembers.push({ inst: sup, shadow: supShadow, baseX, baseZ, baseYaw });
          }
        };

        // Start rendering primary duelists IMMEDIATELY!
        setModelsLoaded(true);
        tick();

        // Stream any additional squad teammates right after primary fighters are live
        if (leftKeysForScene.length > 1 || rightKeysForScene.length > 1) {
          if (supportKeys.length === 0) {
            attachSupportMembers(assetMap);
          } else {
            Promise.all(
              supportKeys.map((k, idx) =>
                loadFighterGlbAsset(k, { priority: 'high' })
                  .catch(() => buildProceduralFighterAsset(idx % 2 === 0 ? 'cyber_bot' : 'dragon_knight'))
                  .then((asset) => [k, asset] as const)
              )
            ).then((supEntries) => {
              if (disposed) return;
              supEntries.forEach(([k, a]) => assetMap.set(k, a));
              attachSupportMembers(assetMap);
            });
          }
        }
      })
      .catch((err) => {
        console.error('Failed to load 3D fighting arena fighters:', err);
        if (!disposed) {
          setModelsLoaded(true);
        }
      });

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      [
        leftInst,
        rightInst,
        ...leftSupportMembers.map((m) => m.inst),
        ...rightSupportMembers.map((m) => m.inst),
      ].forEach((inst) => {
        if (!inst) return;
        inst.mixer?.stopAllAction();
        inst.disposables.geometries.forEach((g) => g.dispose());
        inst.disposables.materials.forEach((m) => m.dispose());
      });

      document.removeEventListener('visibilitychange', onVisibilityChange);
      classroomPropRig.dispose();
      kamehamehaRig.dispose();
      shrimpkenFlightRig.dispose();
      laserEyesRig.dispose();
      limbTrailRig.dispose();
      cinematicVfxRig.dispose();
      disposables.geometries.forEach((g) => g.dispose());
      disposables.materials.forEach((m) => m.dispose());
      disposables.textures.forEach((t) => t.dispose());
      envRT?.dispose();
      renderer.dispose();
    };
  }, [leftSquadSig, rightSquadSig, use2DFallback]);

  if (use2DFallback) {
    return (
      <FightingArena2DFallback
        leftKey={leftKey}
        rightKey={rightKey}
        leftName={leftName}
        rightName={rightName}
        leftTeamMembers={leftTeamMembers}
        rightTeamMembers={rightTeamMembers}
        attackEvent={attackEvent}
        leftStunned={leftStunned}
        rightStunned={rightStunned}
        leftFrozen={leftFrozen}
        rightFrozen={rightFrozen}
        leftShield={leftShield}
        rightShield={rightShield}
        roundWinnerSide={roundWinnerSide}
        winner={winner}
        compact={compact}
        mini={mini}
      />
    );
  }

  return (
    <div
      className={`w-full max-w-[1440px] mx-auto relative flex items-center justify-center overflow-visible z-10 ${
        mini
          ? 'h-[135px] sm:h-[175px] md:h-[205px]'
          : compact
            ? 'h-full min-h-[100px] max-h-full sm:max-h-[325px]'
            : 'h-full min-h-[120px] max-h-full sm:max-h-[460px] lg:max-h-[535px]'
      }`}
    >
      {/* Unified 3D Fighting Arena Canvas */}
      <div ref={mountRef} className="w-full h-full relative z-10 overflow-hidden" />

      {/* Dramatic K.O. Slow-Motion Vignette Banner */}
      {koSlowMoActive && (
        <div className="absolute top-[4%] left-1/2 -translate-x-1/2 z-30 pointer-events-none animate-in fade-in zoom-in-90 duration-150">
          <span className="px-4 py-1 rounded-md bg-gradient-to-r from-red-700 via-amber-500 to-red-700 text-white font-black italic text-xs sm:text-sm tracking-[0.2em] uppercase border-2 border-white shadow-[0_0_24px_rgba(239,68,68,0.9)]">
            ⚡ SLOW-MO K.O. FINISH! ⚡
          </span>
        </div>
      )}

      {/* Dramatic Arcade Radial Speed-Lines Burst on 2x / 3x+ Combos & K.O. */}
      {impactBurst && (
        <div
          key={impactBurst.key}
          className="absolute inset-0 z-20 pointer-events-none overflow-hidden flex items-center justify-center animate-in fade-in zoom-in-95 duration-150"
        >
          <svg
            viewBox="0 0 1200 500"
            preserveAspectRatio="none"
            className="w-full h-full opacity-55"
          >
            {Array.from({ length: 24 }).map((_, i) => {
              const angle = (i / 24) * Math.PI * 2;
              const x1 = 600 + Math.cos(angle) * 260;
              const y1 = 250 + Math.sin(angle) * 120;
              const x2 = 600 + Math.cos(angle) * 760;
              const y2 = 250 + Math.sin(angle) * 420;
              return (
                <line
                  key={`ray-${i}`}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={
                    impactBurst.tier === 4
                      ? '#ef4444'
                      : impactBurst.tier === 3
                        ? '#38bdf8'
                        : '#facc15'
                  }
                  strokeWidth={i % 2 === 0 ? 5 : 2.5}
                  strokeLinecap="round"
                />
              );
            })}
          </svg>
        </div>
      )}

      {/* Initial Loading Indicator */}
      {!modelsLoaded && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 pointer-events-none">
          <div className="w-10 h-10 rounded-full border-4 border-amber-300/40 border-t-amber-400 animate-spin" />
          <span className="text-xs font-black uppercase tracking-widest text-slate-900 bg-white/90 px-3 py-1 rounded-lg shadow">
            Loading 3D Fighters...
          </span>
        </div>
      )}

      {/* Clean 3D Arena — unnecessary floating Rage/Guard HUD badges removed */}

      {/* Frozen & Dizzy Pedestal Status Badges (Positioned at Foot Level so Fighter Body is Unobstructed) */}
      {!winner && leftFrozen && !mini && (
        <div className="absolute bottom-[4%] left-[24%] -translate-x-1/2 z-30 pointer-events-none">
          <span className="px-3 py-1 rounded-lg bg-cyan-950/95 border-2 border-cyan-300 text-cyan-100 font-black italic text-xs tracking-wider uppercase shadow-[0_0_16px_rgba(34,211,238,0.85)]">
            ❄️ FROZEN
          </span>
        </div>
      )}
      {!winner && rightFrozen && !mini && (
        <div className="absolute bottom-[4%] right-[24%] translate-x-1/2 z-30 pointer-events-none">
          <span className="px-3 py-1 rounded-lg bg-cyan-950/95 border-2 border-cyan-300 text-cyan-100 font-black italic text-xs tracking-wider uppercase shadow-[0_0_16px_rgba(34,211,238,0.85)]">
            ❄️ FROZEN
          </span>
        </div>
      )}
      {!winner && leftStunned && !leftFrozen && !mini && (
        <div className="absolute bottom-[4%] left-[24%] -translate-x-1/2 z-30 pointer-events-none">
          <span className="px-3 py-1 rounded-lg bg-amber-950/95 border-2 border-amber-300 text-amber-200 font-black italic text-xs tracking-wider uppercase shadow-[0_0_16px_rgba(250,204,21,0.85)]">
            💫 DIZZY!
          </span>
        </div>
      )}
      {!winner && rightStunned && !rightFrozen && !mini && (
        <div className="absolute bottom-[4%] right-[24%] translate-x-1/2 z-30 pointer-events-none">
          <span className="px-3 py-1 rounded-lg bg-amber-950/95 border-2 border-amber-300 text-amber-200 font-black italic text-xs tracking-wider uppercase shadow-[0_0_16px_rgba(250,204,21,0.85)]">
            💫 DIZZY!
          </span>
        </div>
      )}

      {/* Team Mode Side Roster Strips (Left Side vs Right Side Players) */}
      {!mini && Array.isArray(leftTeamMembers) && leftTeamMembers.length > 1 && (
        <div className="absolute bottom-1.5 left-2 z-25 pointer-events-none flex flex-wrap items-center gap-1 max-w-[44%]">
          {leftTeamMembers.slice(0, MAX_RENDERED_SQUAD_PER_SIDE).map((m) => (
            <span
              key={m.id}
              className="px-2 py-0.5 rounded-md bg-blue-950/90 border border-sky-400/80 text-white font-black text-[10px] sm:text-[11px] truncate max-w-[96px] shadow"
            >
              {m.name}
            </span>
          ))}
          {leftTeamMembers.length > MAX_RENDERED_SQUAD_PER_SIDE && (
            <span className="px-1.5 py-0.5 rounded-md bg-sky-500 text-slate-950 font-black text-[10px] shadow">
              +{leftTeamMembers.length - MAX_RENDERED_SQUAD_PER_SIDE}
            </span>
          )}
        </div>
      )}
      {!mini && Array.isArray(rightTeamMembers) && rightTeamMembers.length > 1 && (
        <div className="absolute bottom-1.5 right-2 z-25 pointer-events-none flex flex-wrap items-center justify-end gap-1 max-w-[44%]">
          {rightTeamMembers.slice(0, MAX_RENDERED_SQUAD_PER_SIDE).map((m) => (
            <span
              key={m.id}
              className="px-2 py-0.5 rounded-md bg-red-950/90 border border-rose-400/80 text-white font-black text-[10px] sm:text-[11px] truncate max-w-[96px] shadow"
            >
              {m.name}
            </span>
          ))}
          {rightTeamMembers.length > MAX_RENDERED_SQUAD_PER_SIDE && (
            <span className="px-1.5 py-0.5 rounded-md bg-rose-400 text-slate-950 font-black text-[10px] shadow">
              +{rightTeamMembers.length - MAX_RENDERED_SQUAD_PER_SIDE}
            </span>
          )}
        </div>
      )}

      {/* Floating Arcade Damage, Combo & K.O. Popups */}
      {popups.map((popup) => (
        <div
          key={popup.id}
          className={`absolute z-40 pointer-events-none flex flex-col items-center animate-in fade-in zoom-in-75 duration-150 ${
            popup.isKO
              ? 'top-[14%] left-1/2 -translate-x-1/2'
              : popup.side === 'left'
                ? 'top-[14%] left-[27%] -translate-x-1/2'
                : 'top-[14%] right-[27%] translate-x-1/2'
          }`}
        >
          <div
            className={`font-black italic tracking-tight tabular-nums leading-none drop-shadow-[0_5px_0_rgba(15,23,42,0.95)] ${
              popup.isKO
                ? 'text-6xl sm:text-8xl text-amber-300'
                : popup.comboTier >= 3
                  ? 'text-4xl sm:text-6xl text-cyan-300'
                  : popup.comboTier === 2
                    ? 'text-4xl sm:text-5xl text-amber-300'
                    : 'text-3xl sm:text-4xl text-white'
            }`}
            style={{
              WebkitTextStroke: popup.isKO ? '3.5px #991b1b' : '2.5px #0f172a',
            }}
          >
            {popup.text}
          </div>
          {popup.sublabel && (
            <span
              className={`mt-1 px-3 py-0.5 rounded font-black text-[10px] sm:text-xs uppercase tracking-widest border-2 shadow-xl whitespace-nowrap ${
                popup.isKO
                  ? 'bg-red-600 text-white border-amber-300'
                  : popup.comboTier >= 3
                    ? 'bg-gradient-to-r from-blue-600 via-indigo-600 to-fuchsia-600 text-white border-cyan-300'
                    : popup.comboTier === 2
                      ? 'bg-gradient-to-r from-amber-500 to-orange-600 text-white border-amber-200'
                      : 'bg-slate-950/90 text-amber-300 border-amber-400/60'
              }`}
            >
              {popup.sublabel}
            </span>
          )}
        </div>
      ))}
    </div>
  );
};
