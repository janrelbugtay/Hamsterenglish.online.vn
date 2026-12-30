import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  buildProceduralFighterAsset,
  createHamsterBodyClips,
  ProceduralFighterKey,
} from './ProceduralFighters3D';
import {
  getGraphicsPerfProfile,
  subscribeGraphicsPerfProfile,
  reportWebGLContextLost,
} from '../utils/mobileGraphicsPerf';

export type SumoCharacterType =
  | 'warrior_mouse'
  | 'ronaldo'
  | 'messi'
  | 'mia'
  | 'mike'
  | 'annie'
  | 'finn'
  | 'shrimpken'
  | 'hamster_english'
  | 'red_shooter'
  | 'green_shooter'
  | 'hamster_blue'
  | 'hamster_red'
  | 'cyber_bot'
  | 'shadow_ninja'
  | 'dragon_knight'
  | string;

export type SumoAnimPreset =
  | 'auto'
  | 'idle'
  | 'standing_relax'
  | 'wait'
  | 'agree'
  | 'walk'
  | 'run'
  | 'run_upstairs'
  | 'jump'
  | 'jump_down'
  | 'turn'
  | 'climb'
  | 'attack'
  | 'box_01'
  | 'box_02'
  | 'box_03'
  | 'kick'
  | 'front_kick_01'
  | 'front_kick_02'
  | 'slash'
  | 'chop'
  | 'shovel'
  | 'guard'
  | 'hurt'
  | 'hit_to_body_01'
  | 'hit_to_body_02'
  | 'hit_to_head'
  | 'fall'
  | 'defeat'
  | 'frightened'
  | 'afraid'
  | 'sob'
  | 'complain'
  | 'dance'
  | 'dance_04'
  | 'dance_05'
  | 'sing'
  | 'swagger'
  | 'greet'
  | 'heart_pose'
  | 'warm_up'
  | 'press_up'
  | 'scratch'
  | 'laugh'
  | 'football_save'
  | 'volleyball'
  | 'surf'
  | 'swim'
  | 'sit'
  | 'shoot'
  | 'fire'
  | 'cast_a_spell'
  | 'flip'
  | 'bow'
  | 'cheer'
  | 'angry'
  | 'angry_01'
  | 'angry_02'
  | 'angry_03'
  | 'basketball_shot'
  | 'pitch_baseball'
  | 'football_pass'
  | 'dribble'
  | 'hug'
  | 'wave_goodbye'
  | 'wave_goodbye_01'
  | 'wave_goodbye_02'
  | 'flee'
  | 'clap'
  | 'blink'
  | 'bounce'
  | 'stance'
  | 'push'
  | 'fight'
  | 'victory';

export type SumoFighterKey =
  | 'warrior_mouse'
  | 'ronaldo'
  | 'messi'
  | 'mia'
  | 'mike'
  | 'annie'
  | 'finn'
  | 'shrimpken'
  | 'hamster_english'
  | 'red_shooter'
  | 'green_shooter'
  | 'hamster_blue'
  | 'hamster_red'
  | 'cyber_bot'
  | 'shadow_ninja'
  | 'dragon_knight';

const PROCEDURAL_FIGHTER_KEYS = new Set<ProceduralFighterKey>([
  'cyber_bot',
  'shadow_ninja',
  'dragon_knight',
]);

export const SUMO_MODEL_URLS: Partial<Record<SumoFighterKey, string>> = {
  warrior_mouse: '/models/warrior-mouse.glb?v=10anims-opt1',
  ronaldo: '/models/ronaldo.glb?v=12anims-opt1',
  messi: '/models/messi-goat.glb?v=12anims-opt1',
  mia: '/models/mia.glb?v=14anims-opt1',
  mike: '/models/mike.glb?v=11anims-opt1',
  annie: '/models/annie.glb?v=12anims-opt1',
  finn: '/models/finn.glb?v=27anims-opt1',
  shrimpken: '/models/shrimpken.glb?v=17anims-opt1',
  hamster_english: '/models/hamster-english.glb?v=49anims-opt1',
  red_shooter: '/models/red-shooter.glb?v=26anims-opt1',
  green_shooter: '/models/green-shooter.glb?v=26anims-opt1',
  hamster_blue: '/models/sumo-hamster-blue.glb?v=opt1',
  hamster_red: '/models/sumo-hamster-red.glb?v=opt1',
};

export const FIGHTER_DISPLAY_NAMES: Record<SumoFighterKey, string> = {
  warrior_mouse: 'Warrior Mouse',
  ronaldo: 'Ronaldo',
  messi: 'Messi GOAT',
  mia: 'Mia',
  mike: 'Mike',
  annie: 'Annie',
  finn: 'Finn',
  shrimpken: 'Shrimpken',
  hamster_english: 'Hamster English',
  red_shooter: 'Red Shooter',
  green_shooter: 'Green Shooter',
  hamster_blue: 'Silver Hamster',
  hamster_red: 'Golden Hamster',
  cyber_bot: 'Cyber Mech',
  shadow_ninja: 'Shadow Ninja',
  dragon_knight: 'Dragon Knight',
};

// Target height in scene units matching the arena stage scale
const NORMALIZED_TARGET_HEIGHT = 2.42;
const NORMALIZED_MAX_HORIZONTAL = 2.45;

/**
 * Resolves any character ID (including legacy IDs from older saves or multiplayer rooms)
 * onto one of the animated 3D fighting characters.
 */
export function resolveSumoFighterKey(
  character?: SumoCharacterType,
  team: 'left' | 'right' = 'left'
): SumoFighterKey {
  if (character === 'warrior_mouse') return 'warrior_mouse';
  if (character === 'ronaldo') return 'ronaldo';
  if (character === 'messi') return 'messi';
  if (character === 'mia') return 'mia';
  if (character === 'mike') return 'mike';
  if (character === 'annie') return 'annie';
  if (character === 'finn') return 'finn';
  if (character === 'shrimpken') return 'shrimpken';
  if (
    character === 'hamster_english' ||
    character === 'hamster-english' ||
    character === 'hamsterenglish'
  ) {
    return 'hamster_english';
  }
  if (character === 'red_shooter' || character === 'red-shooter') return 'red_shooter';
  if (character === 'green_shooter' || character === 'green-shooter') return 'green_shooter';
  if (character === 'hamster_blue' || character === 'sumo_hamster_blue' || character === 'hamster') {
    return 'hamster_blue';
  }
  if (character === 'hamster_red' || character === 'sumo_hamster_red') {
    return 'hamster_red';
  }
  if (character === 'cyber_bot') return 'cyber_bot';
  if (character === 'shadow_ninja' || character === 'kitsune') return 'shadow_ninja';
  if (character === 'dragon_knight' || character === 'knight') return 'dragon_knight';
  if (character === 'rikishi' || character === 'shiba' || character === 'bear') {
    return 'warrior_mouse';
  }
  if (character === 'panda' || character === 'tiger') {
    return 'ronaldo';
  }
  return team === 'right' ? 'ronaldo' : 'warrior_mouse';
}

// ============================================================================
// SHARED PRIORITY GLTF MODEL CACHE + BROWSER CACHE API (Fast, non-blocking)
// ============================================================================
export interface CachedGlbAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

export type FighterLoadPriority = 'high' | 'low';

THREE.Cache.enabled = true;

const gltfLoader = new GLTFLoader();
const modelCachePromises = new Map<SumoFighterKey, Promise<CachedGlbAsset>>();
const modelCacheAccessOrder: SumoFighterKey[] = [];
const GLB_CACHE_STORAGE_NAME = 'sumo-glb-assets-v3';
if (typeof window !== 'undefined' && 'caches' in window) {
  window.caches.delete('sumo-glb-assets-v2').catch(() => {});
  window.caches.delete('sumo-glb-assets-v1').catch(() => {});
}
const inflightGlbFetches = new Map<string, Promise<ArrayBuffer>>();

function touchModelCacheKey(key: SumoFighterKey) {
  const idx = modelCacheAccessOrder.indexOf(key);
  if (idx !== -1) modelCacheAccessOrder.splice(idx, 1);
  modelCacheAccessOrder.push(key);

  const perf = getGraphicsPerfProfile();
  if (!perf.isMobile) return;
  const maxCached = Math.max(2, perf.maxCachedModels);
  while (modelCacheAccessOrder.length > maxCached) {
    const evictKey = modelCacheAccessOrder.shift();
    if (!evictKey || evictKey === key) continue;
    if (PROCEDURAL_FIGHTER_KEYS.has(evictKey as ProceduralFighterKey)) continue;
    modelCachePromises.delete(evictKey);
  }
}

function isValidGlbOrGltfBuffer(buffer: ArrayBuffer): boolean {
  if (!buffer || buffer.byteLength < 12) return false;
  const header = new Uint8Array(buffer, 0, Math.min(16, buffer.byteLength));
  // Binary GLB magic header: "glTF" (0x67, 0x6C, 0x54, 0x46)
  if (header[0] === 0x67 && header[1] === 0x6c && header[2] === 0x54 && header[3] === 0x46) {
    return true;
  }
  // ASCII glTF JSON starts with optional whitespace then '{'
  for (let i = 0; i < header.length; i++) {
    const b = header[i];
    if (b === 0x20 || b === 0x09 || b === 0x0a || b === 0x0d) continue;
    return b === 0x7b;
  }
  return false;
}

let activeHighPriorityLoads = 0;
let activeLowPriorityLoads = 0;
const MAX_CONCURRENT_LOW_PRIORITY_LOADS = 2;
interface QueuedLowPriorityTask {
  key: SumoFighterKey;
  start: () => void;
  promote: () => void;
}
const lowPriorityQueue: QueuedLowPriorityTask[] = [];
const lowPriorityByKey = new Map<SumoFighterKey, QueuedLowPriorityTask>();
const highPriorityWaiters: Array<() => void> = [];

function notifyHighPrioritySettled() {
  if (activeHighPriorityLoads <= 0) {
    while (highPriorityWaiters.length > 0) {
      const wake = highPriorityWaiters.shift();
      wake?.();
    }
    pumpLowPriorityQueue();
  }
}

function pumpLowPriorityQueue() {
  if (activeHighPriorityLoads > 0) return;
  while (
    activeLowPriorityLoads < MAX_CONCURRENT_LOW_PRIORITY_LOADS &&
    lowPriorityQueue.length > 0
  ) {
    const nextEntry = lowPriorityQueue.shift();
    if (nextEntry) {
      lowPriorityByKey.delete(nextEntry.key);
      nextEntry.start();
    }
  }
}

function runWithLowPrioritySlot<T>(
  key: SumoFighterKey,
  task: (priority: FighterLoadPriority) => Promise<T>
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let started = false;

    const runAsLow = () => {
      if (started) return;
      if (activeHighPriorityLoads > 0) {
        lowPriorityQueue.unshift(entry);
        lowPriorityByKey.set(key, entry);
        return;
      }
      started = true;
      lowPriorityByKey.delete(key);
      activeLowPriorityLoads++;
      task('low')
        .then(resolve, reject)
        .finally(() => {
          activeLowPriorityLoads = Math.max(0, activeLowPriorityLoads - 1);
          window.setTimeout(pumpLowPriorityQueue, 12);
        });
    };

    const promoteToHigh = () => {
      if (started) return;
      started = true;
      lowPriorityByKey.delete(key);
      const qIdx = lowPriorityQueue.indexOf(entry);
      if (qIdx !== -1) lowPriorityQueue.splice(qIdx, 1);
      activeHighPriorityLoads++;
      task('high')
        .then(resolve, reject)
        .finally(() => {
          activeHighPriorityLoads = Math.max(0, activeHighPriorityLoads - 1);
          notifyHighPrioritySettled();
        });
    };

    const entry: QueuedLowPriorityTask = {
      key,
      start: runAsLow,
      promote: promoteToHigh,
    };

    if (activeHighPriorityLoads === 0 && activeLowPriorityLoads < MAX_CONCURRENT_LOW_PRIORITY_LOADS) {
      runAsLow();
    } else {
      lowPriorityQueue.push(entry);
      lowPriorityByKey.set(key, entry);
    }
  });
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit & { priority?: string },
  timeoutMs = 22000
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export function fetchGlbArrayBuffer(
  url: string,
  priority: FighterLoadPriority = 'high'
): Promise<ArrayBuffer> {
  const inflight = inflightGlbFetches.get(url);
  if (inflight) return inflight;

  const task = (async (): Promise<ArrayBuffer> => {
    let cache: Cache | null = null;
    if (typeof window !== 'undefined' && 'caches' in window) {
      try {
        cache = await window.caches.open(GLB_CACHE_STORAGE_NAME);
        const cachedResp = await cache.match(url);
        if (cachedResp && cachedResp.ok) {
          const cachedBuf = await cachedResp.arrayBuffer();
          if (isValidGlbOrGltfBuffer(cachedBuf)) {
            return cachedBuf;
          }
          // Evict any corrupted or non-GLB cached entry
          await cache.delete(url).catch(() => {});
        }
      } catch {
        cache = null;
      }
    }

    let lastError: unknown = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const fetchInit: RequestInit & { priority?: string } = {
        cache: attempt === 0 ? 'default' : 'reload',
      };
      if (priority === 'high') fetchInit.priority = 'high';
      try {
        const resp = await fetchWithTimeout(url, fetchInit, attempt === 0 ? 20000 : 28000);
        if (!resp.ok) {
          lastError = new Error(`HTTP ${resp.status} loading GLB: ${url}`);
          continue;
        }
        const clonedForCache = cache ? resp.clone() : null;
        const buf = await resp.arrayBuffer();
        if (!isValidGlbOrGltfBuffer(buf)) {
          lastError = new Error(`Invalid GLB payload for ${url} (${buf.byteLength} bytes)`);
          continue;
        }
        if (cache && clonedForCache) {
          cache.put(url, clonedForCache).catch(() => {});
        }
        return buf;
      } catch (err) {
        lastError = err;
      }
    }

    throw lastError instanceof Error ? lastError : new Error(`Failed to fetch GLB: ${url}`);
  })().finally(() => {
    inflightGlbFetches.delete(url);
  });

  inflightGlbFetches.set(url, task);
  return task;
}

function parseGlbBuffer(buffer: ArrayBuffer, url: string, fighterKey: SumoFighterKey): Promise<CachedGlbAsset> {
  return new Promise<CachedGlbAsset>((resolve, reject) => {
    const baseUrl = url.slice(0, url.lastIndexOf('/') + 1);
    gltfLoader.parse(
      buffer,
      baseUrl,
      (gltf) => {
        const root = gltf.scene || gltf.scenes[0];
        if (!root) {
          reject(new Error(`Loaded GLB has no scene: ${url}`));
          return;
        }
        const rawAnims = gltf.animations || [];
        // Static sculpted Hamster GLBs get a named body wrapper + lively procedural combat AnimationClips
        if (rawAnims.length === 0 && (fighterKey === 'hamster_blue' || fighterKey === 'hamster_red')) {
          const wrapper = new THREE.Group();
          const hamsterBody = new THREE.Group();
          hamsterBody.name = 'hamsterBody';
          hamsterBody.add(root);
          wrapper.add(hamsterBody);
          resolve({
            scene: wrapper,
            animations: createHamsterBodyClips(),
          });
          return;
        }
        resolve({
          scene: root,
          animations: rawAnims,
        });
      },
      (err) => reject(err)
    );
  });
}

export function loadFighterGlbAsset(
  fighterKey: SumoFighterKey,
  options?: { priority?: FighterLoadPriority }
): Promise<CachedGlbAsset> {
  const priority: FighterLoadPriority = options?.priority ?? 'high';
  const existing = modelCachePromises.get(fighterKey);
  if (existing) {
    // If this fighter was waiting in the low-priority queue and is now needed urgently in-game, promote immediately!
    if (priority === 'high') {
      const queued = lowPriorityByKey.get(fighterKey);
      if (queued) {
        queued.promote();
      }
    }
    touchModelCacheKey(fighterKey);
    return existing;
  }

  // Articulated composite procedural 3D fighters (instant, zero network wait)
  if (PROCEDURAL_FIGHTER_KEYS.has(fighterKey as ProceduralFighterKey)) {
    const procPromise = Promise.resolve(
      buildProceduralFighterAsset(fighterKey as ProceduralFighterKey)
    );
    modelCachePromises.set(fighterKey, procPromise);
    touchModelCacheKey(fighterKey);
    return procPromise;
  }

  const url = SUMO_MODEL_URLS[fighterKey];
  if (!url) {
    return Promise.reject(new Error(`Missing model URL for fighter: ${fighterKey}`));
  }

  const executeFetchAndParse = async (runPriority: FighterLoadPriority): Promise<CachedGlbAsset> => {
    const buffer = await fetchGlbArrayBuffer(url, runPriority);
    return await parseGlbBuffer(buffer, url, fighterKey);
  };

  let promise: Promise<CachedGlbAsset>;
  if (priority === 'high') {
    activeHighPriorityLoads++;
    promise = executeFetchAndParse('high')
      .catch((err) => {
        modelCachePromises.delete(fighterKey);
        throw err;
      })
      .finally(() => {
        activeHighPriorityLoads = Math.max(0, activeHighPriorityLoads - 1);
        notifyHighPrioritySettled();
      });
  } else {
    promise = runWithLowPrioritySlot(fighterKey, executeFetchAndParse).catch((err) => {
      modelCachePromises.delete(fighterKey);
      throw err;
    });
  }

  modelCachePromises.set(fighterKey, promise);
  touchModelCacheKey(fighterKey);
  return promise;
}

/**
 * Preload ONLY priority/selected rigged 3D fighter models without saturating bandwidth or RAM.
 */
export function preloadSumoModels(
  priorityCharacters?: SumoCharacterType[],
  team: 'left' | 'right' = 'left'
): void {
  if (typeof window === 'undefined') return;
  warmSnapshotCacheFromIDB().catch(() => {});

  const perf = getGraphicsPerfProfile();
  if (perf.use2DArena) return;

  if (Array.isArray(priorityCharacters) && priorityCharacters.length > 0) {
    const uniquePriorityKeys = Array.from(
      new Set(priorityCharacters.map((c) => resolveSumoFighterKey(c, team)))
    ).slice(0, perf.isMobile ? 2 : 4);
    uniquePriorityKeys.forEach((k) => {
      loadFighterGlbAsset(k, { priority: 'high' }).catch(() => {});
    });
    return;
  }

  // Never blanket-download all 13 GLBs (~82 MB) on mount — only warm the 2 default starters so active fighters load fast!
  if (!perf.preloadAllModels) {
    return;
  }

  const starterKeys: SumoFighterKey[] = ['warrior_mouse', 'ronaldo'];
  starterKeys.forEach((k) => {
    loadFighterGlbAsset(k, { priority: 'low' }).catch(() => {});
  });
}

// ============================================================================
// AUTOMATIC BOUNDING-BOX NORMALIZATION & GROUND-PIVOT ALIGNMENT
// ============================================================================
export interface NormalizedFighterInstance {
  root: THREE.Group;
  pivot: THREE.Group;
  model: THREE.Object3D;
  normalizedHeight: number;
  normalizedRadius: number;
  mixer: THREE.AnimationMixer | null;
  actions: Map<string, THREE.AnimationAction>;
  hasNativeFallClip: boolean;
  activeClipName: string;
  stunGroup: THREE.Group;
  iceMesh: THREE.Group;
  updateStatusVFX: (isFrozen: boolean, isStunned: boolean, elapsed: number) => void;
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
  };
}

export function playNormalizedFighterClip(
  inst: NormalizedFighterInstance,
  clipName: string,
  options?: { fadeDuration?: number; loopOnce?: boolean; timeScale?: number; forceRestart?: boolean }
) {
  if (!inst.mixer || inst.actions.size === 0) return;
  const targetName = inst.actions.has(clipName)
    ? clipName
    : clipName === 'Fall' && inst.actions.has('Hurt')
      ? 'Hurt'
      : inst.actions.has('Idle')
        ? 'Idle'
        : Array.from(inst.actions.keys())[0];

  if (!targetName) return;
  const fade = options?.fadeDuration ?? 0.12;
  const loopOnce = options?.loopOnce ?? false;
  const timeScale = options?.timeScale ?? 1;

  const nextAction = inst.actions.get(targetName);
  if (!nextAction) return;

  if (inst.activeClipName === targetName && !options?.forceRestart) {
    nextAction.timeScale = timeScale;
    nextAction.setEffectiveTimeScale(timeScale);
    nextAction.setEffectiveWeight(1);
    if (!loopOnce && !nextAction.isRunning()) {
      nextAction.play();
    }
    return;
  }

  // Fade out / stop every other unique action (including clamped finished LoopOnce clips like Fall!)
  // Deduplicate by action instance because inst.actions stores aliases pointing to the same AnimationAction.
  const visitedActions = new Set<THREE.AnimationAction>();
  visitedActions.add(nextAction);
  inst.actions.forEach((action) => {
    if (visitedActions.has(action)) return;
    visitedActions.add(action);
    if (action.isRunning()) {
      action.clampWhenFinished = false;
      action.fadeOut(fade);
    } else if (action.enabled || action.getEffectiveWeight() > 0) {
      // Clamped LoopOnce actions (e.g. finished 'Fall') have isRunning() === false yet keep weight === 1!
      action.clampWhenFinished = false;
      action.stop();
    }
  });

  nextAction.enabled = true;
  nextAction.reset();
  nextAction.setLoop(loopOnce ? THREE.LoopOnce : THREE.LoopRepeat, loopOnce ? 1 : Infinity);
  nextAction.clampWhenFinished = loopOnce;
  nextAction.timeScale = timeScale;
  nextAction.setEffectiveTimeScale(timeScale);
  nextAction.setEffectiveWeight(1);
  if (fade > 0.01 && inst.activeClipName && inst.activeClipName !== targetName) {
    nextAction.fadeIn(fade);
  }
  nextAction.play();
  inst.activeClipName = targetName;
}

export function buildNormalizedFighterInstance(
  asset: CachedGlbAsset,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
  targetHeight = NORMALIZED_TARGET_HEIGHT,
  options?: { skipVfx?: boolean }
): NormalizedFighterInstance {
  const skipVfx = Boolean(options?.skipVfx);
  const clonedModel = SkeletonUtils.clone(asset.scene);
  clonedModel.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(clonedModel);
  const rawSize = new THREE.Vector3();
  rawBox.getSize(rawSize);

  const safeY = Math.max(rawSize.y, 1e-4);
  const safeMaxXZ = Math.max(rawSize.x, rawSize.z, 1e-4);
  const scale = Math.min(
    targetHeight / safeY,
    (targetHeight * (NORMALIZED_MAX_HORIZONTAL / NORMALIZED_TARGET_HEIGHT)) / safeMaxXZ
  );

  clonedModel.scale.multiplyScalar(scale);
  clonedModel.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(clonedModel);
  const scaledCenter = new THREE.Vector3();
  const scaledSize = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  scaledBox.getSize(scaledSize);

  clonedModel.position.x -= scaledCenter.x;
  clonedModel.position.y -= scaledBox.min.y;
  clonedModel.position.z -= scaledCenter.z;

  const disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
  } = { geometries: [], materials: [] };

  const characterMaterials: Array<{
    mat: THREE.MeshStandardMaterial;
    origEmissive: THREE.Color;
    origEmissiveIntensity: number;
  }> = [];

  const aniso = isSoftwareGl ? 1 : Math.min(maxAnisotropy || 4, 8);
  clonedModel.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
      mesh.frustumCulled = false;
    }
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = true;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const clonedMats = mats.map((mat) => {
      if (!mat) return mat;
      const clonedMat = mat.clone() as THREE.MeshStandardMaterial;
      disposables.materials.push(clonedMat);
      if (clonedMat.map) {
        clonedMat.map.anisotropy = aniso;
        clonedMat.map.colorSpace = THREE.SRGBColorSpace;
      }
      if (clonedMat.normalMap) clonedMat.normalMap.anisotropy = aniso;
      if (clonedMat.roughnessMap) clonedMat.roughnessMap.anisotropy = aniso;
      if (clonedMat.metalnessMap) clonedMat.metalnessMap.anisotropy = aniso;
      if (typeof clonedMat.envMapIntensity === 'number') {
        clonedMat.envMapIntensity = 0.95;
      }
      if (clonedMat.emissive) {
        characterMaterials.push({
          mat: clonedMat,
          origEmissive: clonedMat.emissive.clone(),
          origEmissiveIntensity:
            typeof clonedMat.emissiveIntensity === 'number' ? clonedMat.emissiveIntensity : 1,
        });
      }
      return clonedMat;
    });
    mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
  });

  const pivot = new THREE.Group();
  pivot.add(clonedModel);

  const root = new THREE.Group();
  root.add(pivot);

  const stunGroup = new THREE.Group();
  stunGroup.position.y = scaledSize.y + 0.14;
  stunGroup.visible = false;

  const iceMesh = new THREE.Group();
  iceMesh.visible = false;

  let updateStatusVFX = (_isFrozen: boolean, _isStunned: boolean, _elapsed: number) => {};

  if (!skipVfx) {
    // ============================================================================
    // UPGRADED 3D DIZZY / STUNNED HALO (Tilted 5-Star Orbit + Electric Ring)
    // ============================================================================
    const stunOrbitContainer = new THREE.Group();
    stunOrbitContainer.rotation.x = 0.22;
    stunOrbitContainer.rotation.z = -0.14;
    stunGroup.add(stunOrbitContainer);

    const stunRingGeo = new THREE.TorusGeometry(0.56, 0.02, 8, 36);
    const stunRingMat = new THREE.MeshBasicMaterial({
      color: '#fef08a',
      transparent: true,
      opacity: 0.72,
    });
    disposables.geometries.push(stunRingGeo);
    disposables.materials.push(stunRingMat);
    const stunRingMesh = new THREE.Mesh(stunRingGeo, stunRingMat);
    stunRingMesh.rotation.x = Math.PI / 2;
    stunOrbitContainer.add(stunRingMesh);

    const starGeo = new THREE.OctahedronGeometry(0.14, 0);
    const starMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 0.95,
      roughness: 0.18,
      metalness: 0.72,
    });
    const sparkStarGeo = new THREE.OctahedronGeometry(0.085, 0);
    const sparkStarMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
    });
    disposables.geometries.push(starGeo, sparkStarGeo);
    disposables.materials.push(starMat, sparkStarMat);

    const stunStarMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2;
      const star = new THREE.Mesh(starGeo, starMat);
      star.position.set(Math.cos(angle) * 0.56, Math.sin(angle * 2) * 0.07, Math.sin(angle) * 0.56);
      star.scale.set(1.2, 0.78, 1.2);
      stunOrbitContainer.add(star);
      stunStarMeshes.push(star);

      const spark = new THREE.Mesh(sparkStarGeo, sparkStarMat);
      const sparkAngle = angle + Math.PI / 5;
      spark.position.set(
        Math.cos(sparkAngle) * 0.46,
        -Math.sin(sparkAngle * 2) * 0.06,
        Math.sin(sparkAngle) * 0.46
      );
      stunOrbitContainer.add(spark);
      stunStarMeshes.push(spark);
    }
    root.add(stunGroup);

    // ============================================================================
    // UPGRADED 3D FROZEN EFFECT (NO OUTER BOX BOUNDARY! Ground Ice Spikes + Frost Aura)
    // ============================================================================
    const iceSpikeMat = new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      emissive: '#0284c7',
      emissiveIntensity: 0.42,
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.86,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const frostRingGeo = new THREE.RingGeometry(0.38, 1.02, 32);
    const frostRingMat = new THREE.MeshBasicMaterial({
      color: '#67e8f9',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const frostHexGeo = new THREE.RingGeometry(0.55, 0.68, 6);
    const frostHexMat = new THREE.MeshBasicMaterial({
      color: '#e0f2fe',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    disposables.geometries.push(frostRingGeo, frostHexGeo);
    disposables.materials.push(iceSpikeMat, frostRingMat, frostHexMat);

    const frostGroundRing = new THREE.Mesh(frostRingGeo, frostRingMat);
    frostGroundRing.rotation.x = -Math.PI / 2;
    frostGroundRing.position.y = 0.03;
    iceMesh.add(frostGroundRing);

    const frostHexRing = new THREE.Mesh(frostHexGeo, frostHexMat);
    frostHexRing.rotation.x = -Math.PI / 2;
    frostHexRing.position.y = 0.04;
    iceMesh.add(frostHexRing);

    // 8 jagged crystalline ground ice spikes erupting around the fighter's feet
    const spikeCount = 8;
    for (let i = 0; i < spikeCount; i++) {
      const angle = (i / spikeCount) * Math.PI * 2 + (i % 2 === 0 ? 0.12 : -0.08);
      const spikeHeight = i % 2 === 0 ? 0.92 : 0.66;
      const spikeRadius = i % 2 === 0 ? 0.19 : 0.14;
      const spikeGeo = new THREE.ConeGeometry(spikeRadius, spikeHeight, 5);
      disposables.geometries.push(spikeGeo);
      const spike = new THREE.Mesh(spikeGeo, iceSpikeMat);
      const dist = 0.56 + (i % 2) * 0.14;
      spike.position.set(
        Math.cos(angle) * dist,
        spikeHeight * 0.44,
        Math.sin(angle) * dist
      );
      // Tilt each ice crystal outward from the fighter's feet
      spike.rotation.z = -Math.cos(angle) * 0.36;
      spike.rotation.x = Math.sin(angle) * 0.36;
      spike.rotation.y = angle;
      iceMesh.add(spike);
    }

    // Orbiting floating ice crystal shards around torso
    const floatingCrystalGroup = new THREE.Group();
    floatingCrystalGroup.position.y = scaledSize.y * 0.48;
    const crystalShardGeo = new THREE.OctahedronGeometry(0.11, 0);
    disposables.geometries.push(crystalShardGeo);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const shard = new THREE.Mesh(crystalShardGeo, iceSpikeMat);
      shard.position.set(Math.cos(a) * 0.74, (i % 2 === 0 ? 0.18 : -0.16), Math.sin(a) * 0.74);
      shard.scale.set(0.75, 1.65, 0.75);
      floatingCrystalGroup.add(shard);
    }
    iceMesh.add(floatingCrystalGroup);
    root.add(iceMesh);

    let lastFrozenState = false;
    const icyEmissiveColor = new THREE.Color('#06b6d4');

    updateStatusVFX = (isFrozen: boolean, isStunned: boolean, elapsed: number) => {
      iceMesh.visible = isFrozen;
      stunGroup.visible = isStunned && !isFrozen;

      if (isFrozen !== lastFrozenState) {
        lastFrozenState = isFrozen;
        characterMaterials.forEach(({ mat, origEmissive, origEmissiveIntensity }) => {
          if (isFrozen) {
            mat.emissive.copy(icyEmissiveColor);
            mat.emissiveIntensity = 0.45;
          } else {
            mat.emissive.copy(origEmissive);
            mat.emissiveIntensity = origEmissiveIntensity;
          }
        });
      }

      if (isFrozen) {
        frostHexRing.rotation.z = elapsed * 1.8;
        const pulse = 1 + Math.sin(elapsed * 5.5) * 0.08;
        frostGroundRing.scale.setScalar(pulse);
        floatingCrystalGroup.rotation.y = -elapsed * 2.4;
        floatingCrystalGroup.position.y = scaledSize.y * 0.48 + Math.sin(elapsed * 4.2) * 0.07;
      }

      if (stunGroup.visible) {
        stunOrbitContainer.rotation.y = elapsed * 4.8;
        stunGroup.position.y = scaledSize.y + 0.14 + Math.sin(elapsed * 6.5) * 0.05;
        for (let i = 0; i < stunStarMeshes.length; i++) {
          stunStarMeshes[i].rotation.y = -elapsed * 7.5;
          stunStarMeshes[i].rotation.z = elapsed * 4.2;
        }
        // Expressive groggy dizzy sway on the character pivot
        pivot.rotation.z = Math.sin(elapsed * 5.2) * 0.09;
        pivot.rotation.x = Math.cos(elapsed * 5.2) * 0.06;
      } else {
        pivot.rotation.z = 0;
        pivot.rotation.x = 0;
      }
    };
  }

  // Wire all embedded skeletal AnimationClips + canonical fighting & preview aliases
  let mixer: THREE.AnimationMixer | null = null;
  const actions = new Map<string, THREE.AnimationAction>();
  let hasNativeFallClip = false;
  let activeClipName = '';
  if (asset.animations.length > 0) {
    mixer = new THREE.AnimationMixer(clonedModel);
    asset.animations.forEach((clip) => {
      const action = mixer!.clipAction(clip);
      action.loop = THREE.LoopRepeat;
      actions.set(clip.name, action);
      const baseName = clip.name.replace(/\.\d+$/, '');
      if (baseName && !actions.has(baseName)) {
        actions.set(baseName, action);
      }
    });

    // True lying-down native "Fall" clips (Ronaldo, Messi, Finn, Shrimpken, Procedural fighters) keep upright root rotation;
    // characters without a native Fall clip (Warrior Mouse, Fighter, Mia, Mike, Annie) use procedural knockdown/KO fall tilt!
    hasNativeFallClip = actions.has('Fall') || actions.has('fall.001') || actions.has('fall');

    const registerAlias = (canonical: string, candidates: string[]) => {
      if (actions.has(canonical)) return;
      for (const cand of candidates) {
        const found = actions.get(cand);
        if (found) {
          actions.set(canonical, found);
          return;
        }
      }
    };

    registerAlias('Idle', [
      'standing_relax.001',
      'standing_relax',
      'wait.001',
      'wait',
      'fold_arms.001',
      'fold_arms',
      'agree.001',
      'agree',
      'bow.001',
      'bow',
      'warm_up.001',
      'warm_up',
      'scratch.001',
      'scratch',
      'clap.001',
      'clap',
      'greet_04.001',
      'greet_04',
    ]);
    registerAlias('StandingRelax', ['standing_relax.001', 'standing_relax', 'wait.001', 'Idle']);
    registerAlias('Wait', ['wait.001', 'wait', 'standing_relax.001', 'Idle']);
    registerAlias('Agree', ['agree.001', 'agree', 'greet_04.001', 'Idle']);
    registerAlias('Walk', ['walk.001', 'walk', 'swagger.001', 'run.001', 'run']);
    registerAlias('Run', ['run.001', 'run', 'flee_02.001', 'walk.001']);
    registerAlias('RunUpstairs', ['run_upstairs.001', 'run_upstairs', 'run.001', 'Run']);
    registerAlias('Jump', [
      'jump.001',
      'jump',
      'flip.001',
      'flip',
      'jump_down.001',
      'jump_down',
      'run_upstairs.001',
      'run_upstairs',
      'dance_03.001',
      'front_kick_01.001',
    ]);
    registerAlias('JumpDown', ['jump_down.001', 'jump_down', 'jump.001', 'Jump']);
    registerAlias('Turn', ['turn.001', 'turn', 'swagger.001', 'Idle']);
    registerAlias('Climb', ['climb.001', 'climb', 'run_upstairs.001', 'Jump']);
    registerAlias('Attack', [
      'box_02.001',
      'box_02',
      'box_01.001',
      'box_01',
      'slash.001',
      'slash',
      'chop.001',
      'chop',
      'shoot.001',
      'shoot',
      'fire.001',
      'fire',
      'front_kick_02.001',
      'front_kick_02',
      'box_03.001',
    ]);
    registerAlias('Box1', ['box_01.001', 'box_01', 'Attack']);
    registerAlias('Box2', ['box_02.001', 'box_02', 'Attack']);
    registerAlias('Box3', ['box_03.001', 'box_03', 'Attack']);
    registerAlias('Kick', [
      'front_kick_02.001',
      'front_kick_02',
      'front_kick_01.001',
      'front_kick_01',
      'box_03.001',
      'box_03',
    ]);
    registerAlias('FrontKick1', ['front_kick_01.001', 'front_kick_01', 'Kick']);
    registerAlias('FrontKick2', ['front_kick_02.001', 'front_kick_02', 'Kick']);
    registerAlias('Slash', ['slash.001', 'slash', 'chop.001', 'Attack']);
    registerAlias('Shovel', ['shovel.001', 'shovel', 'chop.001', 'Attack']);
    registerAlias('Guard', [
      'football_save.001',
      'football_save',
      'football_catch.001',
      'football_catch',
      'fold_arms.001',
      'fold_arms',
      'bow.001',
      'bow',
      'afraid.001',
      'afraid',
    ]);
    registerAlias('Hurt', [
      'hit_to_body_01.001',
      'hit_to_body_01',
      'hit_to_body_02.001',
      'hit_to_body_02',
      'hit_to_head.001',
      'hit_to_head',
      'hit_to_side.001',
      'hit_to_side',
      'frightened.001',
      'frightened',
      'afraid.001',
      'afraid',
    ]);
    registerAlias('HitBody1', ['hit_to_body_01.001', 'hit_to_body_01', 'Hurt']);
    registerAlias('HitBody2', ['hit_to_body_02.001', 'hit_to_body_02', 'Hurt']);
    registerAlias('HitHead', ['hit_to_head.001', 'hit_to_head', 'Hurt']);
    registerAlias('Victory', [
      'cheer.001',
      'cheer',
      'heart_pose.001',
      'heart_pose',
      'laugh_02.001',
      'laugh_02',
      'clap.001',
      'clap',
      'hug.001',
      'hug',
      'dance_04.001',
      'dance_05.001',
      'dance_01.001',
      'agree.001',
      'greet_04.001',
    ]);
    registerAlias('Dance', [
      'dance_01.001',
      'dance_01',
      'dance_02.001',
      'dance_02',
      'dance_03.001',
      'dance_03',
      'dance_04.001',
      'dance_04',
      'dance_05.001',
      'dance_05',
      'dance_06.001',
      'dance_06',
      'warm_up.001',
      'warm_up',
    ]);
    registerAlias('Dance4', ['dance_04.001', 'dance_04', 'Dance']);
    registerAlias('Dance5', ['dance_05.001', 'dance_05', 'Dance']);
    registerAlias('Sing', ['sing_04.001', 'sing_04', 'cheer.001', 'Dance']);
    registerAlias('Fall', [
      'fall.001',
      'fall',
      'defeat_03.001',
      'defeat_03',
      'defeat_02.001',
      'defeat_02',
      'hit_to_head.001',
      'hit_to_side.001',
      'hit_to_body_01.001',
      'Hurt',
    ]);
    registerAlias('Defeat', ['defeat_02.001', 'defeat_02', 'defeat_03.001', 'Fall']);
    registerAlias('Frightened', ['frightened.001', 'frightened', 'afraid.001', 'afraid', 'Hurt']);
    registerAlias('Afraid', ['afraid.001', 'afraid', 'frightened.001', 'Frightened']);
    registerAlias('Sob', ['sob.001', 'sob', 'defeat_02.001', 'Hurt']);
    registerAlias('Complain', ['complain_01.001', 'complain_01', 'angry_01.001', 'Angry']);
    registerAlias('Swagger', ['swagger.001', 'swagger', 'fold_arms.001', 'dance_03.001', 'Walk', 'Dance']);
    registerAlias('Greet', ['greet_04.001', 'greet_04', 'bow.001', 'bow', 'agree.001', 'clap.001', 'Victory']);
    registerAlias('HeartPose', ['heart_pose.001', 'heart_pose', 'hug.001', 'laugh_02.001', 'Victory']);
    registerAlias('WarmUp', ['warm_up.001', 'warm_up', 'press-up.001', 'press-up', 'dance_03.001', 'Dance']);
    registerAlias('PressUp', ['press-up.001', 'press-up', 'warm_up.001', 'WarmUp']);
    registerAlias('Scratch', ['scratch.001', 'scratch', 'wait.001', 'Idle']);
    registerAlias('Laugh', ['laugh_02.001', 'laugh_02', 'cheer.001', 'heart_pose.001', 'Victory']);
    registerAlias('FootballSave', ['football_save.001', 'football_save', 'football_catch.001', 'Guard']);
    registerAlias('Volleyball', ['volleyball.001', 'volleyball', 'basketball_shot.001', 'Jump']);
    registerAlias('Surf', ['surf.001', 'surf', 'swim.001', 'Run']);
    registerAlias('Swim', ['swim.001', 'swim', 'Run']);
    registerAlias('Sit', ['sit.001', 'sit', 'Idle']);
    registerAlias('Shoot', ['shoot.001', 'shoot', 'fire.001', 'fire', 'cast_a_spell.001', 'Attack']);
    registerAlias('Fire', ['fire.001', 'fire', 'shoot.001', 'shoot', 'cast_a_spell.001', 'Attack']);
    registerAlias('CastSpell', ['cast_a_spell.001', 'cast_a_spell', 'shoot.001', 'Attack']);
    registerAlias('Chop', ['chop.001', 'chop', 'box_01.001', 'Attack']);
    registerAlias('Flip', ['flip.001', 'flip', 'jump.001', 'Jump']);
    registerAlias('Bow', ['bow.001', 'bow', 'greet_04.001', 'Greet']);
    registerAlias('Cheer', ['cheer.001', 'cheer', 'clap.001', 'Victory']);
    registerAlias('Angry', ['angry_01.001', 'angry_01', 'angry_02.001', 'angry_03.001', 'angry_03', 'Attack']);
    registerAlias('Angry1', ['angry_01.001', 'angry_01', 'Angry']);
    registerAlias('Angry2', ['angry_02.001', 'angry_02', 'Angry']);
    registerAlias('Angry3', ['angry_03.001', 'angry_03', 'Angry']);
    registerAlias('Basketball', ['basketball_shot.001', 'basketball_shot', 'pitch_baseball.001', 'Jump']);
    registerAlias('Pitch', ['pitch_baseball.001', 'pitch_baseball', 'football_pass.001', 'Attack']);
    registerAlias('FootballPass', ['football_pass.001', 'football_pass', 'pitch_baseball.001', 'Attack']);
    registerAlias('Dribble', ['dribble.001', 'dribble', 'run.001', 'Run']);
    registerAlias('Hug', ['hug.001', 'hug', 'heart_pose.001', 'Victory']);
    registerAlias('WaveGoodbye', ['wave_goodbye_02.001', 'wave_goodbye_02', 'wave_goodbye_01.001', 'greet_04.001', 'Greet']);
    registerAlias('WaveGoodbye1', ['wave_goodbye_01.001', 'wave_goodbye_01', 'WaveGoodbye']);
    registerAlias('WaveGoodbye2', ['wave_goodbye_02.001', 'wave_goodbye_02', 'WaveGoodbye']);
    registerAlias('Flee', ['flee_02.001', 'flee_02', 'run.001', 'Run']);
    registerAlias('Clap', ['clap.001', 'clap', 'cheer.001', 'Victory']);

    const initialName = actions.has('Idle') ? 'Idle' : asset.animations[0].name;
    const initAction = actions.get(initialName);
    if (initAction) {
      initAction.play();
      activeClipName = initialName;
    }
  }

  return {
    root,
    pivot,
    model: clonedModel,
    normalizedHeight: scaledSize.y,
    normalizedRadius: Math.max(scaledSize.x, scaledSize.z) * 0.5,
    mixer,
    actions,
    hasNativeFallClip,
    activeClipName,
    stunGroup,
    iceMesh,
    updateStatusVFX,
    disposables,
  };
}

// ============================================================================
// STUDIO PBR LIGHTING RIG (HemisphereLight + DirectionalLight + RoomEnvironment)
// ============================================================================
interface StudioPbrStage {
  envRenderTarget: THREE.WebGLRenderTarget | null;
  contactShadowTexture: THREE.CanvasTexture;
  contactShadowMesh: THREE.Mesh;
}

function setupStudioPbrLighting(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  includeContactShadow: boolean,
  useEnvMap = true,
  enableShadows = !isSoftwareGl
): StudioPbrStage {
  let envRenderTarget: THREE.WebGLRenderTarget | null = null;
  if (useEnvMap) {
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    pmremGenerator.dispose();

    scene.environment = envRenderTarget.texture;
    scene.environmentIntensity = 0.88;
  }

  const hemiLight = new THREE.HemisphereLight('#fffaf2', '#7d5f47', useEnvMap ? 1.0 : 1.35);
  hemiLight.position.set(0, 8, 0);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight('#fff8ef', useEnvMap ? 1.85 : 2.15);
  keyLight.position.set(3.2, 5.4, 4.8);
  keyLight.castShadow = enableShadows;
  if (enableShadows) {
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.camera.left = -2.2;
    keyLight.shadow.camera.right = 2.2;
    keyLight.shadow.camera.top = 2.8;
    keyLight.shadow.camera.bottom = -0.6;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
  }
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight('#dbeeff', useEnvMap ? 0.68 : 0.9);
  rimLight.position.set(-3.4, 2.8, -2.2);
  scene.add(rimLight);

  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sctx = shadowCanvas.getContext('2d');
  if (sctx) {
    const sg = sctx.createRadialGradient(64, 64, 10, 64, 64, 60);
    sg.addColorStop(0, 'rgba(38, 22, 10, 0.52)');
    sg.addColorStop(0.58, 'rgba(38, 22, 10, 0.22)');
    sg.addColorStop(1, 'rgba(38, 22, 10, 0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 128, 128);
  }
  const contactShadowTexture = new THREE.CanvasTexture(shadowCanvas);
  const contactShadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 1.25),
    new THREE.MeshBasicMaterial({
      map: contactShadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: includeContactShadow ? 0.85 : 0,
    })
  );
  contactShadowMesh.rotation.x = -Math.PI / 2;
  contactShadowMesh.position.y = 0.01;
  contactShadowMesh.visible = includeContactShadow;
  scene.add(contactShadowMesh);

  return {
    envRenderTarget,
    contactShadowTexture,
    contactShadowMesh,
  };
}

// ============================================================================
// STANDALONE PREVIEW / CARD ANIMATION ENGINE (Uses baked skeletal clips!)
// ============================================================================
interface CombatAnimState {
  isPushing: boolean;
  isOpponentPushing: boolean;
  isStunned: boolean;
  isFrozen: boolean;
  hasLost: boolean;
  isWinner: boolean;
  previewAnim: SumoAnimPreset;
  faceSide?: boolean;
  pushLatchUntil: number;
  kickLatchUntil: number;
  recoilLatchUntil: number;
}

function mapPresetToClipName(
  state: CombatAnimState,
  nowMs: number,
  viewMode: 'library' | 'side' | 'tekken_hero' | 'mascot',
  elapsed: number
): string {
  const inLatchPunch = nowMs < state.pushLatchUntil;
  const inLatchKick = !inLatchPunch && nowMs < state.kickLatchUntil;

  const activeAttack =
    state.isPushing ||
    inLatchPunch ||
    state.previewAnim === 'push' ||
    state.previewAnim === 'fight' ||
    state.previewAnim === 'attack';
  const activeHurt =
    !activeAttack && !inLatchKick && (state.isOpponentPushing || nowMs < state.recoilLatchUntil);

  if (state.hasLost || state.previewAnim === 'fall') return 'Fall';
  if (state.previewAnim === 'defeat') return 'Defeat';
  if (state.previewAnim === 'standing_relax') return 'StandingRelax';
  if (state.previewAnim === 'wait') return 'Wait';
  if (state.previewAnim === 'agree') return 'Agree';
  if (state.previewAnim === 'run_upstairs') return 'RunUpstairs';
  if (state.previewAnim === 'jump_down') return 'JumpDown';
  if (state.previewAnim === 'turn') return 'Turn';
  if (state.previewAnim === 'climb') return 'Climb';
  if (state.previewAnim === 'box_01') return 'Box1';
  if (state.previewAnim === 'box_02') return 'Box2';
  if (state.previewAnim === 'box_03') return 'Box3';
  if (state.previewAnim === 'front_kick_01') return 'FrontKick1';
  if (state.previewAnim === 'front_kick_02') return 'FrontKick2';
  if (state.previewAnim === 'slash') return 'Slash';
  if (state.previewAnim === 'shovel') return 'Shovel';
  if (state.previewAnim === 'hit_to_body_01') return 'HitBody1';
  if (state.previewAnim === 'hit_to_body_02') return 'HitBody2';
  if (state.previewAnim === 'hit_to_head') return 'HitHead';
  if (state.previewAnim === 'frightened') return 'Frightened';
  if (state.previewAnim === 'afraid') return 'Afraid';
  if (state.previewAnim === 'sob') return 'Sob';
  if (state.previewAnim === 'complain') return 'Complain';
  if (state.previewAnim === 'dance_04') return 'Dance4';
  if (state.previewAnim === 'dance_05') return 'Dance5';
  if (state.previewAnim === 'sing') return 'Sing';
  if (state.previewAnim === 'swagger') return 'Swagger';
  if (state.previewAnim === 'greet') return 'Greet';
  if (state.previewAnim === 'heart_pose') return 'HeartPose';
  if (state.previewAnim === 'warm_up') return 'WarmUp';
  if (state.previewAnim === 'press_up') return 'PressUp';
  if (state.previewAnim === 'scratch') return 'Scratch';
  if (state.previewAnim === 'laugh') return 'Laugh';
  if (state.previewAnim === 'football_save') return 'FootballSave';
  if (state.previewAnim === 'volleyball') return 'Volleyball';
  if (state.previewAnim === 'surf') return 'Surf';
  if (state.previewAnim === 'swim') return 'Swim';
  if (state.previewAnim === 'sit') return 'Sit';
  if (state.previewAnim === 'shoot') return 'Shoot';
  if (state.previewAnim === 'fire') return 'Fire';
  if (state.previewAnim === 'cast_a_spell') return 'CastSpell';
  if (state.previewAnim === 'chop') return 'Chop';
  if (state.previewAnim === 'flip') return 'Flip';
  if (state.previewAnim === 'bow') return 'Bow';
  if (state.previewAnim === 'cheer') return 'Cheer';
  if (state.previewAnim === 'angry') return 'Angry';
  if (state.previewAnim === 'angry_01') return 'Angry1';
  if (state.previewAnim === 'angry_02') return 'Angry2';
  if (state.previewAnim === 'angry_03') return 'Angry3';
  if (state.previewAnim === 'basketball_shot') return 'Basketball';
  if (state.previewAnim === 'pitch_baseball') return 'Pitch';
  if (state.previewAnim === 'football_pass') return 'FootballPass';
  if (state.previewAnim === 'dribble') return 'Dribble';
  if (state.previewAnim === 'hug') return 'Hug';
  if (state.previewAnim === 'wave_goodbye') return 'WaveGoodbye';
  if (state.previewAnim === 'wave_goodbye_01') return 'WaveGoodbye1';
  if (state.previewAnim === 'wave_goodbye_02') return 'WaveGoodbye2';
  if (state.previewAnim === 'flee') return 'Flee';
  if (state.previewAnim === 'clap') return 'Clap';
  if (state.isWinner || state.previewAnim === 'victory') return 'Victory';
  if (inLatchKick || state.previewAnim === 'kick') return 'Kick';
  if (state.previewAnim === 'run') return 'Run';
  if (state.previewAnim === 'walk') return 'Walk';
  if (state.previewAnim === 'jump' || state.previewAnim === 'bounce') return 'Jump';
  if (state.previewAnim === 'guard') return 'Guard';
  if (state.previewAnim === 'dance') return 'Dance';
  if (state.previewAnim === 'hurt' || state.isStunned || activeHurt) return 'Hurt';
  if (activeAttack) return 'Attack';

  // In Tekken Character Select showcase ('tekken_hero') with default 'auto' preset,
  // periodically perform signature Punch ('Attack'), Kick ('Kick'), and Victory actions so fighters showcase their moves!
  if (viewMode === 'tekken_hero' && state.previewAnim === 'auto') {
    const cycle = elapsed % 6.8;
    if (cycle < 1.1) return 'Attack';
    if (cycle >= 1.1 && cycle < 2.25) return 'Kick';
    if (cycle >= 3.8 && cycle < 5.1) return 'Victory';
  }

  return 'Idle';
}

function updateFighterPreviewPose(
  inst: NormalizedFighterInstance,
  team: 'left' | 'right',
  viewMode: 'library' | 'side' | 'tekken_hero' | 'mascot',
  state: CombatAnimState,
  elapsed: number,
  dt: number,
  nowMs: number
) {
  const desiredClip = mapPresetToClipName(state, nowMs, viewMode, elapsed);
  playNormalizedFighterClip(inst, desiredClip, {
    fadeDuration: 0.14,
    loopOnce: desiredClip === 'Fall',
    timeScale: desiredClip === 'Attack' || desiredClip === 'Kick' ? 1.22 : 1,
  });

  if (inst.mixer) {
    inst.mixer.update(state.isFrozen ? 0 : dt);
  }

  const dir = team === 'left' ? 1 : -1;
  const smooth = 1 - Math.exp(-10 * dt);
  const baseYaw = state.faceSide
    ? dir * (Math.PI * 0.42)
    : viewMode === 'tekken_hero'
      ? dir * 0.24
      : viewMode === 'mascot'
        ? dir * 0.2
        : viewMode === 'library'
          ? dir * 0.18
          : dir * (Math.PI * 0.44);

  let targetRotY = baseYaw;
  let targetRotZ = 0;
  let targetPosY = 0;

  inst.updateStatusVFX(state.isFrozen, state.isStunned && !state.hasLost, elapsed);

  if (state.hasLost || (state.previewAnim === 'fall' && !inst.hasNativeFallClip)) {
    targetRotZ = inst.hasNativeFallClip ? 0 : dir * 1.42;
    targetPosY = inst.hasNativeFallClip ? 0 : 0.28;
  } else if (state.isWinner || state.previewAnim === 'victory') {
    targetRotY =
      viewMode === 'mascot'
        ? baseYaw + Math.sin(elapsed * 2.4) * 0.14
        : Math.sin(elapsed * 2.4) * 0.18;
  } else if (desiredClip === 'Attack') {
    targetRotY = baseYaw + dir * 0.14;
  } else if (desiredClip === 'Kick') {
    targetRotY = baseYaw - dir * 0.1;
    targetPosY = 0.05;
  }

  inst.root.position.y += (targetPosY - inst.root.position.y) * smooth;
  inst.root.rotation.y += (targetRotY - inst.root.rotation.y) * smooth;
  inst.root.rotation.z += (targetRotZ - inst.root.rotation.z) * smooth;
}

// ============================================================================
// OFFSCREEN 3D SNAPSHOT CACHE (Memory + Persistent IndexedDB for 0ms Reloads)
// ============================================================================
const SNAPSHOT_VERSION = 'v9';
const SNAPSHOT_IDB_NAME = 'sumo-fighter-snapshots-db';
const SNAPSHOT_IDB_STORE = 'portraits';
const snapshotCache = new Map<string, string>();
const snapshotInflight = new Map<string, Promise<string>>();

let idbPromise: Promise<IDBDatabase | null> | null = null;
let idbWarmPromise: Promise<void> | null = null;

function openSnapshotIDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (idbPromise) return idbPromise;
  idbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(SNAPSHOT_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(SNAPSHOT_IDB_STORE)) {
          db.createObjectStore(SNAPSHOT_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return idbPromise;
}

export function warmSnapshotCacheFromIDB(): Promise<void> {
  if (idbWarmPromise) return idbWarmPromise;
  idbWarmPromise = (async () => {
    const db = await openSnapshotIDB();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(SNAPSHOT_IDB_STORE, 'readonly');
        const store = tx.objectStore(SNAPSHOT_IDB_STORE);
        const req = store.openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) {
            resolve();
            return;
          }
          if (typeof cursor.key === 'string' && typeof cursor.value === 'string' && cursor.value.length > 100) {
            if (!snapshotCache.has(cursor.key)) {
              snapshotCache.set(cursor.key, cursor.value);
            }
          }
          cursor.continue();
        };
        req.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  })();
  return idbWarmPromise;
}

async function saveSnapshotToIDB(cacheKey: string, dataUrl: string): Promise<void> {
  try {
    const db = await openSnapshotIDB();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(SNAPSHOT_IDB_STORE, 'readwrite');
      tx.objectStore(SNAPSHOT_IDB_STORE).put(dataUrl, cacheKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {}
}

let sharedSnapRenderer: THREE.WebGLRenderer | null = null;
let sharedSnapEnvRT: THREE.WebGLRenderTarget | null = null;
let snapRenderQueue: Promise<void> = Promise.resolve();

function resetSharedSnapshotRenderer(): void {
  try {
    sharedSnapEnvRT?.dispose();
  } catch {}
  try {
    sharedSnapRenderer?.dispose();
  } catch {}
  sharedSnapEnvRT = null;
  sharedSnapRenderer = null;
}

function getSharedSnapshotRenderer(): {
  renderer: THREE.WebGLRenderer;
  envTexture: THREE.Texture;
} | null {
  if (typeof document === 'undefined') return null;
  if (sharedSnapRenderer && sharedSnapEnvRT) {
    try {
      const gl = sharedSnapRenderer.getContext();
      if (gl && !gl.isContextLost()) {
        return { renderer: sharedSnapRenderer, envTexture: sharedSnapEnvRT.texture };
      }
    } catch {}
    resetSharedSnapshotRenderer();
  }
  try {
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'default',
    });
    renderer.setSize(224, 224);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    pmrem.dispose();

    sharedSnapRenderer = renderer;
    sharedSnapEnvRT = envRT;
    return { renderer, envTexture: envRT.texture };
  } catch {
    resetSharedSnapshotRenderer();
    return null;
  }
}

function hasVisibleRenderedPixels(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    if (!gl || gl.isContextLost()) return false;
    const width = renderer.domElement.width || 224;
    const height = renderer.domElement.height || 224;
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    // Sample every 16th pixel across the frame; a valid fighter portrait has hundreds of opaque pixels
    let opaqueSamples = 0;
    for (let i = 3; i < pixels.length; i += 64) {
      if (pixels[i] > 28) {
        opaqueSamples++;
        if (opaqueSamples >= 12) return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

export function getCachedFighterSnapshot(
  character: SumoCharacterType,
  team: 'left' | 'right' = 'left'
): string {
  const fighterKey = resolveSumoFighterKey(character, team);
  return (
    snapshotCache.get(`${fighterKey}__${team}__library__${SNAPSHOT_VERSION}`) ||
    snapshotCache.get(`${fighterKey}__left__library__${SNAPSHOT_VERSION}`) ||
    snapshotCache.get(`${fighterKey}__right__library__${SNAPSHOT_VERSION}`) ||
    ''
  );
}

export async function renderSumo3DSnapshotAsync(
  character: SumoCharacterType,
  team: 'left' | 'right',
  viewMode: 'library' | 'side' | 'tekken_hero' | 'mascot',
  options?: { priority?: FighterLoadPriority }
): Promise<string> {
  const fighterKey = resolveSumoFighterKey(character, team);
  const cacheKey = `${fighterKey}__${team}__${viewMode}__${SNAPSHOT_VERSION}`;
  const cached = snapshotCache.get(cacheKey);
  if (cached) return cached;

  const inflight = snapshotInflight.get(cacheKey);
  if (inflight) return inflight;

  const priority = options?.priority ?? (viewMode === 'library' ? 'low' : 'high');

  const task = (async () => {
    try {
      await warmSnapshotCacheFromIDB();
      const warmed = snapshotCache.get(cacheKey);
      if (warmed) return warmed;

      const asset = await loadFighterGlbAsset(fighterKey, { priority });

      return await new Promise<string>((resolve) => {
        snapRenderQueue = snapRenderQueue.then(async () => {
          let inst: NormalizedFighterInstance | null = null;
          try {
            const alreadyRendered = snapshotCache.get(cacheKey);
            if (alreadyRendered) {
              resolve(alreadyRendered);
              return;
            }
            const ctx = getSharedSnapshotRenderer();
            if (!ctx) {
              resolve('');
              return;
            }

            const scene = new THREE.Scene();
            scene.environment = ctx.envTexture;
            scene.environmentIntensity = 0.92;

            const hemiLight = new THREE.HemisphereLight('#fffaf2', '#7d5f47', 1.02);
            hemiLight.position.set(0, 8, 0);
            scene.add(hemiLight);

            const keyLight = new THREE.DirectionalLight('#fff8ef', 1.9);
            keyLight.position.set(3.0, 5.2, 4.8);
            scene.add(keyLight);

            const rimLight = new THREE.DirectionalLight('#dbeeff', 0.72);
            rimLight.position.set(-3.2, 2.8, -2.0);
            scene.add(rimLight);

            inst = buildNormalizedFighterInstance(asset, 4, true, NORMALIZED_TARGET_HEIGHT, {
              skipVfx: true,
            });
            if (inst.mixer) {
              inst.mixer.update(0.25);
              inst.model.updateMatrixWorld(true);
            }
            const dir = team === 'left' ? 1 : -1;
            inst.root.rotation.y =
              viewMode === 'side'
                ? dir * (Math.PI * 0.42)
                : viewMode === 'tekken_hero'
                  ? dir * 0.24
                  : dir * 0.16;
            scene.add(inst.root);

            const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
            if (viewMode === 'tekken_hero') {
              camera.position.set(0, 1.24, 4.65);
              camera.lookAt(0, 1.18, 0);
            } else {
              camera.position.set(0, 1.24, 5.05);
              camera.lookAt(0, 1.18, 0);
            }

            ctx.renderer.clear();
            ctx.renderer.render(scene, camera);

            // Guard against WebGL context eviction (e.g., when 4 live 3D arenas mount simultaneously):
            // NEVER cache a completely blank/transparent frame into memory or IndexedDB!
            const hasPixels = hasVisibleRenderedPixels(ctx.renderer);
            let dataUrl = '';
            if (hasPixels) {
              dataUrl = ctx.renderer.domElement.toDataURL('image/webp', 0.88);
              if (!dataUrl || !dataUrl.startsWith('data:image/webp')) {
                dataUrl = ctx.renderer.domElement.toDataURL('image/png');
              }
              if (dataUrl && dataUrl.length > 100) {
                snapshotCache.set(cacheKey, dataUrl);
                saveSnapshotToIDB(cacheKey, dataUrl);
              }
            } else {
              // Context was likely evicted or not ready — reset shared renderer so next call recreates cleanly
              resetSharedSnapshotRenderer();
            }

            resolve(dataUrl);
          } catch (innerErr) {
            console.warn('Fighter 3D snapshot queue step failed:', innerErr);
            resetSharedSnapshotRenderer();
            resolve('');
          } finally {
            if (inst) {
              inst.mixer?.stopAllAction();
              inst.disposables.geometries.forEach((g) => g.dispose());
              inst.disposables.materials.forEach((m) => m.dispose());
            }
            // Yield briefly so the UI stays 60fps responsive while populating roster portraits
            await new Promise((r) => window.setTimeout(r, 12));
          }
        });
      });
    } catch (err) {
      console.warn('Fighter 3D snapshot render failed:', err);
      return '';
    } finally {
      snapshotInflight.delete(cacheKey);
    }
  })();

  snapshotInflight.set(cacheKey, task);
  return task;
}

// ============================================================================
// WEBGL CAPABILITY DETECTION & CONTEXT BUDGETING
// ============================================================================
let activeLiveWebGLCount = 0;
const MAX_LIVE_WEBGL_CANVASES = 10;
let cachedSoftwareGl: boolean | null = null;

export function detectSoftwareWebGL(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (typeof document === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = false;
    return false;
  }
}

// ============================================================================
// REACT COMPONENT: Sumo3DCharacter (Used in Pickers, Lobby Cards, Portraits)
// ============================================================================
export interface Sumo3DCharacterProps {
  team: 'left' | 'right';
  character?: SumoCharacterType;
  isPushing?: boolean;
  isOpponentPushing?: boolean;
  isStunned?: boolean;
  isFrozen?: boolean;
  hasLost?: boolean;
  isWinner?: boolean;
  compact?: boolean;
  size?: 'icon' | 'card' | 'library' | 'compact' | 'normal' | 'hero';
  viewMode?: 'library' | 'side' | 'tekken_hero' | 'mascot';
  faceSide?: boolean;
  previewAnim?: SumoAnimPreset;
  actionTrigger?: number;
  className?: string;
}

export const Sumo3DCharacter: React.FC<Sumo3DCharacterProps> = ({
  team,
  character,
  isPushing = false,
  isOpponentPushing = false,
  isStunned = false,
  isFrozen = false,
  hasLost = false,
  isWinner = false,
  compact = false,
  size,
  viewMode,
  faceSide = false,
  previewAnim = 'auto',
  actionTrigger = 0,
  className = '',
}) => {
  const fighterKey = resolveSumoFighterKey(character, team);
  const resolvedSize = size || (compact ? 'compact' : 'normal');
  const wantsLiveWebGL =
    resolvedSize === 'normal' ||
    resolvedSize === 'compact' ||
    resolvedSize === 'hero' ||
    viewMode === 'tekken_hero' ||
    viewMode === 'mascot';
  const resolvedViewMode: 'library' | 'side' | 'tekken_hero' | 'mascot' =
    viewMode || (wantsLiveWebGL ? 'side' : 'library');

  const mountRef = useRef<HTMLDivElement | null>(null);
  const [useStaticSnapshot, setUseStaticSnapshot] = useState<boolean>(!wantsLiveWebGL);
  const [snapshotUrl, setSnapshotUrl] = useState<string>(() => {
    const key = `${fighterKey}__${team}__${resolvedViewMode}__${SNAPSHOT_VERSION}`;
    return (
      snapshotCache.get(key) ||
      snapshotCache.get(`${fighterKey}__left__library__${SNAPSHOT_VERSION}`) ||
      snapshotCache.get(`${fighterKey}__right__library__${SNAPSHOT_VERSION}`) ||
      ''
    );
  });
  const [snapshotMirrored, setSnapshotMirrored] = useState<boolean>(() => {
    const key = `${fighterKey}__${team}__${resolvedViewMode}__${SNAPSHOT_VERSION}`;
    if (snapshotCache.get(key)) return false;
    return team === 'right' && Boolean(snapshotCache.get(`${fighterKey}__left__library__${SNAPSHOT_VERSION}`));
  });
  const [modelReady, setModelReady] = useState<boolean>(false);

  const initialNow = typeof performance !== 'undefined' ? performance.now() : 0;
  const animStateRef = useRef<CombatAnimState>({
    isPushing,
    isOpponentPushing,
    isStunned,
    isFrozen,
    hasLost,
    isWinner,
    previewAnim,
    faceSide,
    // When mounted in tekken_hero mode, immediately perform Punch (0..820ms) -> Kick (820..1680ms)!
    pushLatchUntil: resolvedViewMode === 'tekken_hero' ? initialNow + 820 : 0,
    kickLatchUntil: resolvedViewMode === 'tekken_hero' ? initialNow + 1680 : 0,
    recoilLatchUntil: 0,
  });

  useEffect(() => {
    const now = performance.now();
    const s = animStateRef.current;
    if (isPushing) s.pushLatchUntil = Math.max(s.pushLatchUntil, now + 900);
    if (isOpponentPushing) s.recoilLatchUntil = Math.max(s.recoilLatchUntil, now + 820);
    s.isPushing = isPushing;
    s.isOpponentPushing = isOpponentPushing;
    s.isStunned = isStunned;
    s.isFrozen = isFrozen;
    s.hasLost = hasLost;
    s.isWinner = isWinner;
    s.previewAnim = previewAnim;
    s.faceSide = faceSide;
  }, [isPushing, isOpponentPushing, isStunned, isFrozen, hasLost, isWinner, previewAnim, faceSide]);

  // Whenever fighterKey or actionTrigger changes on the character select stage, unleash a Punch + Kick combo!
  useEffect(() => {
    if (resolvedViewMode === 'tekken_hero') {
      const now = performance.now();
      const s = animStateRef.current;
      if (actionTrigger % 2 === 1) {
        // Alternate leading with Kick or Punch->Kick combo on repeated clicks
        s.pushLatchUntil = now + 780;
        s.kickLatchUntil = now + 1650;
      } else {
        s.pushLatchUntil = now + 820;
        s.kickLatchUntil = now + 1680;
      }
    }
  }, [fighterKey, actionTrigger, resolvedViewMode]);

  useEffect(() => {
    let cancelled = false;
    const cacheKey = `${fighterKey}__${team}__${resolvedViewMode}__${SNAPSHOT_VERSION}`;
    const oppositeTeam: 'left' | 'right' = team === 'left' ? 'right' : 'left';
    const oppositeLibKey = `${fighterKey}__${oppositeTeam}__library__${SNAPSHOT_VERSION}`;
    const fallbackLibKey = `${fighterKey}__left__library__${SNAPSHOT_VERSION}`;

    const exactCached = snapshotCache.get(cacheKey);
    if (exactCached) {
      setSnapshotUrl(exactCached);
      setSnapshotMirrored(false);
    } else {
      const fallbackCached = snapshotCache.get(fallbackLibKey) || snapshotCache.get(oppositeLibKey);
      if (fallbackCached) {
        setSnapshotUrl(fallbackCached);
        setSnapshotMirrored(team === 'right' && fallbackCached === snapshotCache.get(fallbackLibKey));
      } else {
        setSnapshotUrl('');
        setSnapshotMirrored(false);
      }
    }

    if (!wantsLiveWebGL || useStaticSnapshot) {
      // For compact HUD icons (size === 'icon'), if the opposite-side library snapshot is already cached,
      // mirroring it is instant and avoids creating extra WebGL renders while 4 live arenas are running!
      const instantLeftLib = snapshotCache.get(fallbackLibKey);
      if (resolvedSize === 'icon' && team === 'right' && instantLeftLib) {
        setSnapshotUrl(instantLeftLib);
        setSnapshotMirrored(true);
      } else {
        renderSumo3DSnapshotAsync(fighterKey, team, resolvedViewMode, {
          priority: resolvedViewMode === 'library' ? 'low' : 'high',
        }).then((url) => {
          if (cancelled) return;
          if (url) {
            setSnapshotUrl(url);
            setSnapshotMirrored(false);
          } else {
            // If direct render failed (e.g. WebGL context pressure), try left-side library cache or render left-side fallback
            const fb = snapshotCache.get(fallbackLibKey) || snapshotCache.get(oppositeLibKey);
            if (fb) {
              setSnapshotUrl(fb);
              setSnapshotMirrored(team === 'right' && fb === snapshotCache.get(fallbackLibKey));
            }
          }
        });
      }
    } else {
      warmSnapshotCacheFromIDB().then(() => {
        if (cancelled) return;
        const exactWarmed = snapshotCache.get(cacheKey);
        if (exactWarmed) {
          setSnapshotUrl(exactWarmed);
          setSnapshotMirrored(false);
          return;
        }
        const warmed = snapshotCache.get(fallbackLibKey) || snapshotCache.get(oppositeLibKey);
        if (warmed) {
          setSnapshotUrl(warmed);
          setSnapshotMirrored(team === 'right' && warmed === snapshotCache.get(fallbackLibKey));
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [fighterKey, team, resolvedViewMode, resolvedSize, wantsLiveWebGL, useStaticSnapshot]);

  const [perfTierSnapshot, setPerfTierSnapshot] = useState(() => getGraphicsPerfProfile());
  useEffect(() => {
    return subscribeGraphicsPerfProfile((next) => setPerfTierSnapshot(next));
  }, []);

  useEffect(() => {
    const maxContexts = Math.min(MAX_LIVE_WEBGL_CANVASES, perfTierSnapshot.maxLiveWebGLContexts);
    if (!wantsLiveWebGL || perfTierSnapshot.use2DArena || maxContexts <= 0) {
      setUseStaticSnapshot(true);
      return;
    }
    const container = mountRef.current;
    if (!container) return;

    if (activeLiveWebGLCount >= maxContexts) {
      setUseStaticSnapshot(true);
      return;
    }

    setUseStaticSnapshot(false);
    setModelReady(false);
    activeLiveWebGLCount++;

    // Start GLB fetch immediately BEFORE synchronous WebGL/PMREM compilation so network & GPU work overlap
    const glbAssetPromise = loadFighterGlbAsset(fighterKey, { priority: 'high' });

    const isSoftwareGl = detectSoftwareWebGL() || perfTierSnapshot.isSoftwareGl;
    const isTekkenHero = resolvedViewMode === 'tekken_hero';
    const isMascot = resolvedViewMode === 'mascot';
    const w = Math.max(180, container.clientWidth || (isTekkenHero || isMascot ? 360 : 260));
    const h = Math.max(180, container.clientHeight || (isTekkenHero || isMascot ? 400 : 260));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(isMascot ? 38 : 36, w / h, 0.1, 40);
    if (isMascot) {
      // Generous padded full-body framing so dance moves never clip at the canvas square edges
      camera.position.set(0, 1.24, 5.18);
      camera.lookAt(0, 1.18, 0);
    } else if (isTekkenHero) {
      // Generous full-body 3D showcase framing with plenty of headroom above hair & below boots
      camera.position.set(0, 1.24, 4.65);
      camera.lookAt(0, 1.18, 0);
    } else {
      camera.position.set(0, 1.24, 5.05);
      camera.lookAt(0, 1.18, 0);
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: perfTierSnapshot.antialias && !isSoftwareGl,
        alpha: true,
        powerPreference: perfTierSnapshot.isMobile ? 'default' : 'high-performance',
      });
    } catch {
      activeLiveWebGLCount = Math.max(0, activeLiveWebGLCount - 1);
      reportWebGLContextLost();
      setUseStaticSnapshot(true);
      return;
    }

    renderer.setSize(w, h);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, perfTierSnapshot.pixelRatioCap)
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    const enablePreviewShadows = perfTierSnapshot.shadowsEnabled && !isSoftwareGl;
    renderer.shadowMap.enabled = enablePreviewShadows;
    if (enablePreviewShadows) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    const onContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      reportWebGLContextLost();
      if (!disposed) setUseStaticSnapshot(true);
    };
    const onContextRestored = () => {
      if (!disposed && fighterInstance && !document.hidden) {
        clock.getDelta();
        tick();
      }
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const stage = setupStudioPbrLighting(
      scene,
      renderer,
      isSoftwareGl,
      true,
      perfTierSnapshot.envMapEnabled,
      enablePreviewShadows
    );

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const nw = Math.max(160, container.clientWidth || (isTekkenHero || isMascot ? 360 : 240));
      const nh = Math.max(160, container.clientHeight || (isTekkenHero || isMascot ? 380 : 240));
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let fighterInstance: NormalizedFighterInstance | null = null;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || !gl.fenceSync) {
        frameId = window.setTimeout(cb, 65);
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
          frameId = window.setTimeout(cb, 65);
        }
      };
      frameId = window.setTimeout(poll, 6);
    };

    const onVisibilityChange = () => {
      if (disposed) return;
      if (document.hidden) {
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        frameId = 0;
      } else if (fighterInstance && frameId === 0) {
        clock.getDelta();
        tick();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const tick = () => {
      if (disposed || document.hidden) {
        frameId = 0;
        return;
      }
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();

      if (fighterInstance) {
        updateFighterPreviewPose(
          fighterInstance,
          team,
          resolvedViewMode,
          animStateRef.current,
          elapsed,
          dt,
          performance.now()
        );
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const maxAniso = Math.min(
      renderer.capabilities.getMaxAnisotropy(),
      perfTierSnapshot.maxAnisotropy
    );
    const mountLoadedAsset = (asset: CachedGlbAsset) => {
      if (disposed) return;
      const built = buildNormalizedFighterInstance(asset, maxAniso, isSoftwareGl);
      const dir = team === 'left' ? 1 : -1;
      built.root.rotation.y =
        resolvedViewMode === 'tekken_hero'
          ? dir * 0.24
          : resolvedViewMode === 'mascot'
            ? dir * 0.2
            : resolvedViewMode === 'library'
              ? dir * 0.18
              : dir * (Math.PI * 0.44);
      fighterInstance = built;
      scene.add(built.root);
      setModelReady(true);
      tick();
    };

    glbAssetPromise
      .then((asset) => {
        mountLoadedAsset(asset);
      })
      .catch((err) => {
        console.warn('3D GLB fighter failed to load, using instant procedural fallback:', err);
        try {
          const fallbackAsset = buildProceduralFighterAsset(
            team === 'left' ? 'cyber_bot' : 'dragon_knight'
          );
          mountLoadedAsset(fallbackAsset);
        } catch {
          if (!disposed) setModelReady(true);
        }
      });

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      activeLiveWebGLCount = Math.max(0, activeLiveWebGLCount - 1);

      if (fighterInstance) {
        fighterInstance.mixer?.stopAllAction();
        fighterInstance.disposables.geometries.forEach((g) => g.dispose());
        fighterInstance.disposables.materials.forEach((m) => m.dispose());
      }

      stage.envRenderTarget?.dispose();
      stage.contactShadowTexture.dispose();
      stage.contactShadowMesh.geometry.dispose();
      (stage.contactShadowMesh.material as THREE.Material).dispose();
      renderer.dispose();
    };
  }, [fighterKey, team, resolvedViewMode, wantsLiveWebGL, perfTierSnapshot.use2DArena]);

  const sizeClasses =
    resolvedSize === 'icon'
      ? 'w-[36px] h-[36px] sm:w-[44px] sm:h-[44px]'
      : resolvedSize === 'library'
        ? 'w-full h-full'
        : resolvedSize === 'hero' || resolvedViewMode === 'tekken_hero'
          ? 'w-full h-full min-h-[150px] max-w-[400px] max-h-[min(46vh,390px)]'
          : resolvedSize === 'card'
            ? 'w-[130px] h-[130px] sm:w-[150px] sm:h-[150px] md:w-[168px] md:h-[168px]'
            : resolvedSize === 'compact'
              ? 'w-[140px] h-[140px] sm:w-[172px] sm:h-[172px] md:w-[200px] md:h-[200px]'
              : 'w-[220px] h-[220px] sm:w-[275px] sm:h-[275px] md:w-[335px] md:h-[335px]';

  const isLeft = team === 'left';

  return (
    <div
      className={`relative z-20 ${sizeClasses} select-none flex items-center justify-center ${className}`}
    >
      {wantsLiveWebGL && !useStaticSnapshot ? (
        <div className="w-full h-full relative overflow-visible">
          <div ref={mountRef} className="w-full h-full relative overflow-visible" />
          {!modelReady && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              {snapshotUrl && (
                <img
                  src={snapshotUrl}
                  alt={`${FIGHTER_DISPLAY_NAMES[fighterKey]} preview`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain opacity-65 pointer-events-none select-none"
                />
              )}
              <div
                className={`absolute w-9 h-9 rounded-full border-4 ${
                  isLeft
                    ? 'border-blue-400/35 border-t-blue-400'
                    : 'border-amber-400/35 border-t-amber-400'
                } animate-spin`}
              />
            </div>
          )}
        </div>
      ) : (
        <div className="w-full h-full flex items-center justify-center">
          {snapshotUrl ? (
            <img
              src={snapshotUrl}
              alt={`${FIGHTER_DISPLAY_NAMES[fighterKey]} 3D`}
              referrerPolicy="no-referrer"
              className={`w-full h-full object-contain pointer-events-none select-none transition-transform duration-200 ${
                snapshotMirrored ? '-scale-x-100 group-hover:scale-y-105' : 'group-hover:scale-105'
              }`}
            />
          ) : (
            <div
              className={`w-8 h-8 rounded-full border-3 ${
                fighterKey === 'warrior_mouse'
                  ? 'border-rose-400/35 border-t-rose-400'
                  : fighterKey === 'ronaldo'
                    ? 'border-emerald-400/35 border-t-emerald-400'
                    : 'border-amber-400/35 border-t-amber-400'
              } animate-spin`}
            />
          )}
        </div>
      )}

      {isFrozen && resolvedSize !== 'icon' && (
        <div className="absolute inset-x-2 top-1/2 -translate-y-1/2 z-30 pointer-events-none flex items-center justify-center">
          <span className="px-3 py-1 rounded-xl bg-cyan-950/90 border-2 border-cyan-300 text-cyan-200 font-black text-xs sm:text-sm tracking-wider uppercase shadow-lg">
            FROZEN
          </span>
        </div>
      )}
    </div>
  );
};
