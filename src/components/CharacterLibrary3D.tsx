import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Download,
  LayoutGrid,
  MoreVertical,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  fetchGlbArrayBuffer,
  getCachedFighterSnapshot,
  warmSnapshotCacheFromIDB,
} from './Sumo3DCharacter';

export interface GlbLibraryCharacter {
  id: string;
  name: string;
  game: string;
  glbUrl: string;
  fileName: string;
  fileSize?: number;
  builtIn?: boolean;
  thumbnail?: string;
  savedAt?: number;
}

// Built-in game .GLB characters rendered directly from active game assets
export const GAME_GLB_CHARACTERS: GlbLibraryCharacter[] = [
  {
    id: 'warrior_mouse',
    name: 'Warrior Mouse',
    game: 'Characters',
    glbUrl: '/models/warrior-mouse.glb?v=10anims',
    fileName: 'warrior-mouse.glb',
    builtIn: true,
  },
  {
    id: 'fighter',
    name: 'Fighter',
    game: 'Characters',
    glbUrl: '/models/fighter.glb?v=10anims',
    fileName: 'fighter.glb',
    builtIn: true,
  },
  {
    id: 'ronaldo',
    name: 'Ronaldo',
    game: 'Characters',
    glbUrl: '/models/ronaldo.glb?v=12anims',
    fileName: 'ronaldo.glb',
    builtIn: true,
  },
  {
    id: 'messi',
    name: 'Messi GOAT',
    game: 'Characters',
    glbUrl: '/models/messi-goat.glb?v=12anims',
    fileName: 'messi-goat.glb',
    builtIn: true,
  },
  {
    id: 'mia',
    name: 'Mia',
    game: 'Characters',
    glbUrl: '/models/mia.glb?v=14anims',
    fileName: 'mia.glb',
    builtIn: true,
  },
  {
    id: 'mike',
    name: 'Mike',
    game: 'Characters',
    glbUrl: '/models/mike.glb?v=11anims',
    fileName: 'mike.glb',
    builtIn: true,
  },
  {
    id: 'annie',
    name: 'Annie',
    game: 'Characters',
    glbUrl: '/models/annie.glb?v=12anims',
    fileName: 'annie.glb',
    builtIn: true,
  },
  {
    id: 'finn',
    name: 'Finn',
    game: 'Characters',
    glbUrl: '/models/finn.glb?v=27anims',
    fileName: 'finn.glb',
    builtIn: true,
  },
  {
    id: 'shrimpken',
    name: 'Shrimpken',
    game: 'Characters',
    glbUrl: '/models/shrimpken.glb?v=17anims',
    fileName: 'shrimpken.glb',
    builtIn: true,
  },
  {
    id: 'red_shooter',
    name: 'Red Shooter',
    game: 'Characters',
    glbUrl: '/models/red-shooter.glb?v=26anims',
    fileName: 'red-shooter.glb',
    builtIn: true,
  },
  {
    id: 'green_shooter',
    name: 'Green Shooter',
    game: 'Characters',
    glbUrl: '/models/green-shooter.glb?v=26anims',
    fileName: 'green-shooter.glb',
    builtIn: true,
  },
  {
    id: 'sumo_hamster_blue',
    name: 'Silver Arena Hamster',
    game: 'Hamster Combat',
    glbUrl: '/models/sumo-hamster-blue.glb',
    fileName: 'sumo-hamster-blue.glb',
    builtIn: true,
  },
  {
    id: 'sumo_hamster_red',
    name: 'Golden Arena Hamster',
    game: 'Hamster Combat',
    glbUrl: '/models/sumo-hamster-red.glb',
    fileName: 'sumo-hamster-red.glb',
    builtIn: true,
  },
  {
    id: 'hamster_english',
    name: 'Hamster English',
    game: 'Hamster Combat',
    glbUrl: '/models/hamster-english.glb?v=49anims',
    fileName: 'hamster-english.glb',
    builtIn: true,
  },
];

const PREFERRED_IDLE_CLIP_PATTERNS = [
  /^standing_relax(\.\d+)?$/i,
  /^idle(\.\d+)?$/i,
  /^wait(\.\d+)?$/i,
  /^fold_arms(\.\d+)?$/i,
  /^agree(\.\d+)?$/i,
  /^greet_04(\.\d+)?$/i,
  /^warm_up(\.\d+)?$/i,
];

function pickPreferredIdleClipIndex(animations: THREE.AnimationClip[]): number {
  if (!animations || animations.length === 0) return 0;
  for (const pattern of PREFERRED_IDLE_CLIP_PATTERNS) {
    const idx = animations.findIndex((c) => pattern.test((c.name || '').trim()));
    if (idx !== -1) return idx;
  }
  return 0;
}

function formatAnimationDisplayName(rawName: string, idx: number): string {
  const cleaned = (rawName || '').trim().replace(/\.\d+$/, '');
  if (!cleaned) return `Clip ${idx + 1}`;
  return cleaned
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

// ============================================================================
// SHARED OFFSCREEN STUDIO PBR THUMBNAIL RENDERER + PERSISTENT IDB CACHE
// ============================================================================
const CHARLIB_THUMB_IDB_NAME = 'charlib-3d-thumbs-v2';
const CHARLIB_THUMB_IDB_STORE = 'thumbs';
const glbThumbnailCache = new Map<string, string>();
const glbThumbnailInflight = new Map<string, Promise<string>>();
let charLibIdbPromise: Promise<IDBDatabase | null> | null = null;
let charLibWarmPromise: Promise<void> | null = null;
let sharedThumbRenderer: THREE.WebGLRenderer | null = null;
let sharedThumbEnvRT: THREE.WebGLRenderTarget | null = null;
const sharedGltfLoader = new GLTFLoader();
let thumbRenderChain: Promise<void> = Promise.resolve();

// 4-way parallel GLB buffer prefetch pool (shares Cache API with in-game Hamster Combat!)
const MAX_PARALLEL_THUMB_FETCHES = 4;
let activeThumbFetches = 0;
const thumbFetchWaiters: Array<() => void> = [];

function acquireThumbFetchSlot(): Promise<void> {
  if (activeThumbFetches < MAX_PARALLEL_THUMB_FETCHES) {
    activeThumbFetches++;
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    thumbFetchWaiters.push(() => {
      activeThumbFetches++;
      resolve();
    });
  });
}

function releaseThumbFetchSlot() {
  activeThumbFetches = Math.max(0, activeThumbFetches - 1);
  const next = thumbFetchWaiters.shift();
  if (next) next();
}

function openCharLibThumbIDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (charLibIdbPromise) return charLibIdbPromise;
  charLibIdbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(CHARLIB_THUMB_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(CHARLIB_THUMB_IDB_STORE)) {
          db.createObjectStore(CHARLIB_THUMB_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return charLibIdbPromise;
}

function warmCharLibThumbsFromIDB(): Promise<void> {
  if (charLibWarmPromise) return charLibWarmPromise;
  charLibWarmPromise = (async () => {
    await warmSnapshotCacheFromIDB().catch(() => {});
    const db = await openCharLibThumbIDB();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(CHARLIB_THUMB_IDB_STORE, 'readonly');
        const store = tx.objectStore(CHARLIB_THUMB_IDB_STORE);
        const req = store.openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) {
            resolve();
            return;
          }
          if (typeof cursor.key === 'string' && typeof cursor.value === 'string' && cursor.value.length > 100) {
            if (!glbThumbnailCache.has(cursor.key)) {
              glbThumbnailCache.set(cursor.key, cursor.value);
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
  return charLibWarmPromise;
}

async function saveCharLibThumbToIDB(url: string, dataUrl: string): Promise<void> {
  try {
    const db = await openCharLibThumbIDB();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(CHARLIB_THUMB_IDB_STORE, 'readwrite');
      tx.objectStore(CHARLIB_THUMB_IDB_STORE).put(dataUrl, url);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {}
}

// Start warming IDB caches immediately when module loads
if (typeof window !== 'undefined') {
  warmCharLibThumbsFromIDB().catch(() => {});
}

function getSharedThumbStudio(): {
  renderer: THREE.WebGLRenderer;
  envTexture: THREE.Texture;
} | null {
  if (typeof document === 'undefined') return null;
  if (sharedThumbRenderer && sharedThumbEnvRT) {
    try {
      const gl = sharedThumbRenderer.getContext();
      if (gl && !gl.isContextLost()) {
        return { renderer: sharedThumbRenderer, envTexture: sharedThumbEnvRT.texture };
      }
    } catch {}
    try { sharedThumbEnvRT.dispose(); } catch {}
    try { sharedThumbRenderer.dispose(); } catch {}
    sharedThumbRenderer = null;
    sharedThumbEnvRT = null;
  }
  try {
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'default',
    });
    renderer.setSize(300, 330);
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

    sharedThumbRenderer = renderer;
    sharedThumbEnvRT = envRT;
    return { renderer, envTexture: envRT.texture };
  } catch {
    return null;
  }
}

function normalizeModelToUnitStage(model: THREE.Object3D, targetHeight = 2.05): THREE.Group {
  model.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(model);
  const rawSize = new THREE.Vector3();
  rawBox.getSize(rawSize);

  const safeY = Math.max(rawSize.y, 1e-4);
  const safeMaxXZ = Math.max(rawSize.x, rawSize.z, 1e-4);
  const scale = Math.min(targetHeight / safeY, (targetHeight * 1.08) / safeMaxXZ);
  model.scale.multiplyScalar(scale);

  model.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(model);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);

  model.position.x -= scaledCenter.x;
  model.position.y -= scaledBox.min.y;
  model.position.z -= scaledCenter.z;

  model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
      mesh.frustumCulled = false;
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((mat) => {
      if (!mat) return;
      const std = mat as THREE.MeshStandardMaterial;
      if (std.map) std.map.colorSpace = THREE.SRGBColorSpace;
      if (typeof std.envMapIntensity === 'number') {
        std.envMapIntensity = 0.95;
      }
    });
  });

  const pivot = new THREE.Group();
  pivot.add(model);
  return pivot;
}

function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        const std = m as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.normalMap?.dispose();
        std.roughnessMap?.dispose();
        std.metalnessMap?.dispose();
        std.aoMap?.dispose();
        std.emissiveMap?.dispose();
        m.dispose();
      });
    }
  });
}

function parseGlbArrayBuffer(buffer: ArrayBuffer, url: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const baseUrl = url.slice(0, url.lastIndexOf('/') + 1);
    sharedGltfLoader.parse(buffer, baseUrl, resolve, reject);
  });
}

function renderBufferToThumbDataUrl(buffer: ArrayBuffer, url: string): Promise<string> {
  return new Promise<string>((resolve) => {
    thumbRenderChain = thumbRenderChain.then(async () => {
      const already = glbThumbnailCache.get(url);
      if (already) {
        resolve(already);
        return;
      }
      let pivot: THREE.Group | null = null;
      try {
        const studio = getSharedThumbStudio();
        if (!studio) {
          resolve('');
          return;
        }
        const gltf = await parseGlbArrayBuffer(buffer, url);
        const model = gltf.scene || gltf.scenes[0];
        if (!model) {
          resolve('');
          return;
        }

        const scene = new THREE.Scene();
        scene.environment = studio.envTexture;
        scene.environmentIntensity = 0.9;

        const hemiLight = new THREE.HemisphereLight('#fffaf2', '#5b4c42', 1.05);
        hemiLight.position.set(0, 8, 0);
        scene.add(hemiLight);

        const keyLight = new THREE.DirectionalLight('#fff8ef', 1.9);
        keyLight.position.set(2.8, 4.8, 4.6);
        scene.add(keyLight);

        const rimLight = new THREE.DirectionalLight('#d8ebff', 0.72);
        rimLight.position.set(-3.2, 2.6, -2.2);
        scene.add(rimLight);

        if (gltf.animations && gltf.animations.length > 0) {
          const thumbMixer = new THREE.AnimationMixer(model);
          const preferredIdx = pickPreferredIdleClipIndex(gltf.animations);
          const idleAction = thumbMixer.clipAction(gltf.animations[preferredIdx]);
          idleAction.play();
          thumbMixer.update(0.25);
          model.updateMatrixWorld(true);
        }

        pivot = normalizeModelToUnitStage(model, 2.08);
        pivot.rotation.y = 0.14;
        scene.add(pivot);

        const camera = new THREE.PerspectiveCamera(32, 300 / 330, 0.1, 40);
        camera.position.set(0, 1.12, 4.35);
        camera.lookAt(0, 1.04, 0);

        studio.renderer.clear();
        studio.renderer.render(scene, camera);

        let dataUrl = studio.renderer.domElement.toDataURL('image/webp', 0.84);
        if (!dataUrl || !dataUrl.startsWith('data:image/webp')) {
          dataUrl = studio.renderer.domElement.toDataURL('image/png');
        }

        if (dataUrl && dataUrl.length > 120) {
          glbThumbnailCache.set(url, dataUrl);
          saveCharLibThumbToIDB(url, dataUrl).catch(() => {});
          resolve(dataUrl);
        } else {
          resolve('');
        }
      } catch {
        resolve('');
      } finally {
        if (pivot) disposeObjectTree(pivot);
        // Yield briefly so each finished card paints immediately to screen
        await new Promise((r) => window.setTimeout(r, 8));
      }
    });
  });
}

export function getCachedGlbThumbnail(glbUrl: string): string | undefined {
  return glbThumbnailCache.get(glbUrl);
}

export function requestGlbThumbnail(glbUrl: string, fighterId?: string): Promise<string> {
  const cached = glbThumbnailCache.get(glbUrl);
  if (cached) return Promise.resolve(cached);

  const inflight = glbThumbnailInflight.get(glbUrl);
  if (inflight) return inflight;

  const task = (async (): Promise<string> => {
    await warmCharLibThumbsFromIDB();
    const afterWarm = glbThumbnailCache.get(glbUrl);
    if (afterWarm) return afterWarm;

    // Instant reuse of already-cached Hamster Combat 3D portrait snapshot if available
    if (fighterId) {
      const existingSnap = getCachedFighterSnapshot(fighterId, 'left');
      if (existingSnap && existingSnap.length > 120) {
        glbThumbnailCache.set(glbUrl, existingSnap);
        return existingSnap;
      }
    }

    // Download binary in parallel (up to 4 concurrent) via shared Browser Cache API
    await acquireThumbFetchSlot();
    let buffer: ArrayBuffer;
    try {
      buffer = await fetchGlbArrayBuffer(glbUrl, 'high');
    } catch {
      return '';
    } finally {
      releaseThumbFetchSlot();
    }

    return await renderBufferToThumbDataUrl(buffer, glbUrl);
  })().finally(() => {
    glbThumbnailInflight.delete(glbUrl);
  });

  glbThumbnailInflight.set(glbUrl, task);
  return task;
}

// ============================================================================
// INTERACTIVE 3D .GLB VIEWER MODAL
// ============================================================================
interface GlbViewerModalProps {
  character: GlbLibraryCharacter;
  onClose: () => void;
  onDelete?: (character: GlbLibraryCharacter) => void;
}

const PLAYBACK_SPEEDS = [0.5, 1, 1.5, 2] as const;

const GlbViewerModal: React.FC<GlbViewerModalProps> = ({ character, onClose, onDelete }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<THREE.AnimationAction[]>([]);
  const activeActionIndexRef = useRef<number>(0);
  const autoSpinRef = useRef<boolean>(true);
  const isPlayingAnimRef = useRef<boolean>(true);
  const playbackSpeedRef = useRef<number>(1);

  const [autoSpin, setAutoSpin] = useState<boolean>(true);
  const [clipNames, setClipNames] = useState<string[]>([]);
  const [activeClipIndex, setActiveClipIndex] = useState<number>(0);
  const [showAllAnimsGrid, setShowAllAnimsGrid] = useState<boolean>(false);
  const [isPlayingAnim, setIsPlayingAnim] = useState<boolean>(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    autoSpinRef.current = autoSpin;
  }, [autoSpin]);

  useEffect(() => {
    isPlayingAnimRef.current = isPlayingAnim;
  }, [isPlayingAnim]);

  useEffect(() => {
    playbackSpeedRef.current = playbackSpeed;
    if (mixerRef.current) {
      mixerRef.current.timeScale = playbackSpeed;
    }
  }, [playbackSpeed]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let frameId = 0;

    const w = Math.max(240, container.clientWidth || 720);
    const h = Math.max(240, container.clientHeight || 520);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 60);
    camera.position.set(0, 1.25, 4.45);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const onContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(frameId);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    pmrem.dispose();
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.9;

    const hemiLight = new THREE.HemisphereLight('#fffaf2', '#5b4c42', 1.0);
    hemiLight.position.set(0, 8, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff8ef', 1.9);
    keyLight.position.set(3.2, 5.4, 4.8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#dbeeff', 0.72);
    rimLight.position.set(-3.4, 2.8, -2.4);
    scene.add(rimLight);

    // Subtle studio floor shadow disc
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d');
    if (sctx) {
      const sg = sctx.createRadialGradient(64, 64, 8, 64, 64, 60);
      sg.addColorStop(0, 'rgba(0, 0, 0, 0.52)');
      sg.addColorStop(0.6, 'rgba(0, 0, 0, 0.2)');
      sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      sctx.fillStyle = sg;
      sctx.fillRect(0, 0, 128, 128);
    }
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const floorShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 2.5),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      })
    );
    floorShadow.rotation.x = -Math.PI / 2;
    floorShadow.position.y = 0.005;
    scene.add(floorShadow);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.target.set(0, 1.02, 0);
    controls.minDistance = 2.0;
    controls.maxDistance = 9.0;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.update();
    controlsRef.current = controls;

    let loadedPivot: THREE.Group | null = null;
    let mixer: THREE.AnimationMixer | null = null;
    const clock = new THREE.Clock();

    const resizeObserver = new ResizeObserver(() => {
      if (!container || disposed) return;
      const nw = Math.max(120, container.clientWidth);
      const nh = Math.max(120, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    resizeObserver.observe(container);

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      if (mixer && isPlayingAnimRef.current) mixer.update(dt);
      if (loadedPivot && autoSpinRef.current) {
        loadedPivot.rotation.y += dt * 0.45;
      }
      controls.update();
      renderer.render(scene, camera);
      frameId = requestAnimationFrame(tick);
    };

    setLoading(true);
    setLoadError(null);
    setClipNames([]);
    setActiveClipIndex(0);
    setIsPlayingAnim(true);
    setPlaybackSpeed(1);
    isPlayingAnimRef.current = true;
    playbackSpeedRef.current = 1;
    mixerRef.current = null;
    actionsRef.current = [];
    activeActionIndexRef.current = 0;

    const loader = new GLTFLoader();
    fetchGlbArrayBuffer(character.glbUrl, 'high')
      .then(
        (buf) =>
          new Promise<any>((resolve, reject) => {
            const baseUrl = character.glbUrl.slice(0, character.glbUrl.lastIndexOf('/') + 1);
            loader.parse(buf, baseUrl, resolve, reject);
          })
      )
      .then((gltf) => {
        if (disposed) return;
        const model = gltf.scene || gltf.scenes[0];
        if (!model) {
          setLoadError('Model file contains no 3D scene.');
          setLoading(false);
          return;
        }
        const pivot = normalizeModelToUnitStage(model, 2.15);
        loadedPivot = pivot;
        scene.add(pivot);

        if (gltf.animations && gltf.animations.length > 0) {
          mixer = new THREE.AnimationMixer(model);
          mixer.timeScale = playbackSpeedRef.current;
          mixerRef.current = mixer;
          const actions = gltf.animations.map((clip: THREE.AnimationClip) => {
            const act = mixer!.clipAction(clip);
            act.loop = THREE.LoopRepeat;
            return act;
          });
          actionsRef.current = actions;
          const initialIdx = pickPreferredIdleClipIndex(gltf.animations);
          activeActionIndexRef.current = initialIdx;
          actions[initialIdx].reset().play();
          setClipNames(
            gltf.animations.map((c: THREE.AnimationClip, idx: number) =>
              formatAnimationDisplayName(c.name, idx)
            )
          );
          setActiveClipIndex(initialIdx);
        }
        setLoading(false);
        tick();
      })
      .catch(() => {
        if (disposed) return;
        setLoadError('Unable to load this .GLB model.');
        setLoading(false);
      });

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      mixerRef.current = null;
      actionsRef.current = [];
      controls.dispose();
      if (loadedPivot) disposeObjectTree(loadedPivot);
      envRT.dispose();
      shadowTex.dispose();
      floorShadow.geometry.dispose();
      (floorShadow.material as THREE.Material).dispose();
      renderer.dispose();
    };
  }, [character.glbUrl]);

  const handleSelectClip = (index: number) => {
    const actions = actionsRef.current;
    if (!actions.length || index < 0 || index >= actions.length) return;
    const prevIdx = activeActionIndexRef.current;
    const nextAction = actions[index];
    if (prevIdx !== index && actions[prevIdx]) {
      nextAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
      actions[prevIdx].crossFadeTo(nextAction, 0.22, true);
    } else {
      nextAction.reset().play();
    }
    if (mixerRef.current) {
      mixerRef.current.timeScale = playbackSpeedRef.current;
    }
    activeActionIndexRef.current = index;
    setActiveClipIndex(index);
    setIsPlayingAnim(true);
    isPlayingAnimRef.current = true;
  };

  const handleCycleSpeed = () => {
    const idx = PLAYBACK_SPEEDS.indexOf(playbackSpeed as (typeof PLAYBACK_SPEEDS)[number]);
    const nextSpeed = PLAYBACK_SPEEDS[(idx + 1) % PLAYBACK_SPEEDS.length];
    setPlaybackSpeed(nextSpeed);
  };

  const handleResetView = () => {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(0, 1.25, 4.45);
      controlsRef.current.target.set(0, 1.02, 0);
      controlsRef.current.update();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl h-[78vh] min-h-[460px] rounded-2xl bg-[#16171b] border border-white/10 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-white truncate">{character.name}</h2>
            <p className="text-xs text-zinc-400 truncate">
              {character.game} <span aria-hidden="true">·</span> {character.fileName}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAutoSpin((v) => !v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                autoSpin
                  ? 'bg-white/15 text-white'
                  : 'bg-white/5 text-zinc-400 hover:text-white hover:bg-white/10'
              }`}
            >
              <RotateCw className="w-3.5 h-3.5" />
              Spin
            </button>
            <button
              type="button"
              onClick={handleResetView}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/5 text-zinc-300 hover:text-white hover:bg-white/10 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            <a
              href={character.glbUrl}
              download={character.fileName}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white text-zinc-950 hover:bg-zinc-200 flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download .GLB
            </a>
            {onDelete && (
              <button
                type="button"
                onClick={() => {
                  onDelete(character);
                  onClose();
                }}
                aria-label={`Delete ${character.name}`}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 hover:text-rose-200 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close 3D viewer"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="relative flex-1 w-full overflow-hidden bg-[radial-gradient(circle_at_50%_42%,#2b2d34_0%,#17181c_62%,#111215_100%)]">
          <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

          {loading && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-9 h-9 rounded-full border-2 border-white/15 border-t-white animate-spin" />
            </div>
          )}

          {loadError && (
            <div className="absolute inset-0 flex items-center justify-center p-6 text-center">
              <p className="text-sm text-zinc-300">{loadError}</p>
            </div>
          )}

          {!loading && !loadError && clipNames.length > 0 && (
            <>
              {showAllAnimsGrid && (
                <div className="absolute bottom-18 left-1/2 -translate-x-1/2 w-[min(780px,92%)] max-h-[44vh] rounded-2xl bg-[#14151a]/96 border border-white/15 shadow-2xl p-3 flex flex-col gap-2 z-20">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-semibold text-zinc-200">
                      All Animations ({clipNames.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAllAnimsGrid(false)}
                      aria-label="Close all animations panel"
                      className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 overflow-y-auto pr-1">
                    {clipNames.map((name, idx) => (
                      <button
                        key={`grid_${name}_${idx}`}
                        type="button"
                        onClick={() => handleSelectClip(idx)}
                        className={`px-2.5 py-1.5 rounded-lg text-left text-xs font-medium truncate transition-colors cursor-pointer ${
                          activeClipIndex === idx
                            ? 'bg-white text-zinc-950'
                            : 'bg-white/5 text-zinc-300 hover:text-white hover:bg-white/12'
                        }`}
                      >
                        <span className="opacity-55 mr-1.5 tabular-nums">{idx + 1}.</span>
                        {name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 max-w-[94%] flex items-center gap-2 px-2.5 py-2 rounded-xl bg-[#14151a]/92 border border-white/12 shadow-xl z-20">
                <button
                  type="button"
                  onClick={() => setIsPlayingAnim((v) => !v)}
                  aria-label={isPlayingAnim ? 'Pause animation' : 'Play animation'}
                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  {isPlayingAnim ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>

                <button
                  type="button"
                  onClick={() => setShowAllAnimsGrid((v) => !v)}
                  title="Browse all embedded animations"
                  className={`px-2.5 h-8 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    showAllAnimsGrid
                      ? 'bg-white text-zinc-950'
                      : 'bg-white/10 hover:bg-white/20 text-zinc-100'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span className="tabular-nums">{clipNames.length} Anims</span>
                </button>

                <div className="w-px h-5 bg-white/10 shrink-0" />

                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
                  {clipNames.map((name, idx) => (
                    <button
                      key={`${name}_${idx}`}
                      type="button"
                      onClick={() => handleSelectClip(idx)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        activeClipIndex === idx
                          ? 'bg-white text-zinc-950'
                          : 'text-zinc-300 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      {name}
                    </button>
                  ))}
                </div>

                <div className="w-px h-5 bg-white/10 shrink-0" />

                <button
                  type="button"
                  onClick={handleCycleSpeed}
                  title="Change playback speed"
                  aria-label={`Playback speed ${playbackSpeed}x`}
                  className="px-2.5 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-zinc-100 tabular-nums whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  {playbackSpeed === 1 ? '1.0×' : `${playbackSpeed}×`}
                </button>
              </div>
            </>
          )}

          {!loading && !loadError && clipNames.length === 0 && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-lg bg-[#111216]/85 border border-white/10 text-[11px] text-zinc-400 pointer-events-none whitespace-nowrap">
              Drag to rotate · Scroll to zoom
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// GALLERY CHARACTER CARD (Matches dark studio tile aesthetic)
// ============================================================================
interface CharacterCardProps {
  character: GlbLibraryCharacter;
  onInspect: (character: GlbLibraryCharacter) => void;
  onDelete?: (character: GlbLibraryCharacter) => void;
}

const CharacterCard: React.FC<CharacterCardProps> = ({ character, onInspect, onDelete }) => {
  const [thumbUrl, setThumbUrl] = useState<string>(
    character.thumbnail || glbThumbnailCache.get(character.glbUrl) || ''
  );
  const [menuOpen, setMenuOpen] = useState<boolean>(false);

  useEffect(() => {
    if (character.thumbnail) {
      setThumbUrl(character.thumbnail);
      return;
    }
    let cancelled = false;
    requestGlbThumbnail(character.glbUrl, character.builtIn ? character.id : undefined).then((url) => {
      if (!cancelled && url) {
        setThumbUrl(url);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [character.glbUrl, character.thumbnail, character.builtIn, character.id]);

  return (
    <div
      className="group relative rounded-2xl overflow-hidden border border-white/[0.06] hover:border-white/20 transition-all duration-200 cursor-pointer flex flex-col focus-within:ring-2 focus-within:ring-white/40 bg-[radial-gradient(circle_at_50%_40%,#2a2c33_0%,#191a1f_62%,#131418_100%)]"
      onClick={() => {
        setMenuOpen(false);
        onInspect(character);
      }}
    >
      {/* Top-right discreet context menu button */}
      <div
        className="absolute top-2.5 right-2.5 z-20"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label={`Actions for ${character.name}`}
          onClick={() => setMenuOpen((v) => !v)}
          className="w-8 h-8 rounded-full bg-black/45 hover:bg-black/75 text-zinc-300 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
        >
          <MoreVertical className="w-4 h-4" />
        </button>

        {menuOpen && (
          <div className="absolute right-0 mt-1.5 w-40 rounded-xl bg-[#1f2127] border border-white/10 shadow-xl py-1 z-30">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onInspect(character);
              }}
              className="w-full px-3 py-2 text-left text-xs text-zinc-200 hover:bg-white/10 transition-colors cursor-pointer"
            >
              Inspect 3D Model
            </button>
            <a
              href={character.glbUrl}
              download={character.fileName}
              onClick={() => setMenuOpen(false)}
              className="block w-full px-3 py-2 text-left text-xs text-zinc-200 hover:bg-white/10 transition-colors"
            >
              Download .GLB
            </a>
            {onDelete && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onDelete(character);
                }}
                className="w-full px-3 py-2 text-left text-xs text-rose-400 hover:bg-rose-500/15 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Character
              </button>
            )}
          </div>
        )}
      </div>

      {/* 3D Character Portrait Stage */}
      <div className="relative w-full aspect-[4/4.3] flex items-center justify-center p-2.5 overflow-hidden">
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt={character.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain select-none pointer-events-none transition-transform duration-200 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 text-zinc-500">
            <div className="w-7 h-7 rounded-full border-2 border-white/10 border-t-zinc-400 animate-spin" />
          </div>
        )}
      </div>

      {/* Subtle Bottom Scrim Label */}
      <div className="px-3.5 pb-3 pt-1 flex flex-col gap-0.5 bg-gradient-to-t from-black/60 to-transparent">
        <span className="text-[13px] font-medium text-zinc-100 truncate">
          {character.name}
        </span>
        <span className="text-[11px] text-zinc-400 truncate">
          {character.game}
        </span>
      </div>
    </div>
  );
};

// ============================================================================
// MAIN CHARACTER LIBRARY VIEW
// ============================================================================
const DELETED_BUILTIN_GLB_STORAGE_KEY = 'hamster_deleted_builtin_glb_ids';

export const CharacterLibrary3D: React.FC = () => {
  const [uploadedChars, setUploadedChars] = useState<GlbLibraryCharacter[]>([]);
  const [deletedBuiltInIds, setDeletedBuiltInIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(DELETED_BUILTIN_GLB_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.map(String);
      }
    } catch {}
    return [];
  });
  const [selectedGame, setSelectedGame] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeViewer, setActiveViewer] = useState<GlbLibraryCharacter | null>(null);

  // Upload modal state
  const [uploadOpen, setUploadOpen] = useState<boolean>(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadUrl, setUploadUrl] = useState<string>('');
  const [uploadName, setUploadName] = useState<string>('');
  const [uploadGame, setUploadGame] = useState<string>('Hamster Combat');
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchUploadedLibrary = useCallback(async () => {
    try {
      const resp = await fetch('/api/form3d/glb-library');
      if (!resp.ok) return;
      const data = await resp.json();
      if (data?.ok) {
        if (Array.isArray(data.deletedIds)) {
          setDeletedBuiltInIds((prev) => {
            const combined = Array.from(new Set([...prev, ...data.deletedIds.map(String)]));
            try {
              localStorage.setItem(DELETED_BUILTIN_GLB_STORAGE_KEY, JSON.stringify(combined));
            } catch {}
            return combined;
          });
        }
        if (Array.isArray(data.characters)) {
          const mapped: GlbLibraryCharacter[] = data.characters
            .filter((c: any) => c && c.glbUrl && c.id !== 'soccer_player' && !String(c.glbUrl).includes('soccer-player'))
            .map((c: any) => ({
              id: String(c.id),
              name: String(c.name || 'Uploaded 3D Model'),
              game: String(c.game || 'Uploaded'),
              glbUrl: String(c.glbUrl),
              fileName: String(c.fileName || 'model.glb'),
              fileSize: typeof c.fileSize === 'number' ? c.fileSize : undefined,
              builtIn: false,
              thumbnail: typeof c.thumbnail === 'string' && c.thumbnail ? c.thumbnail : undefined,
              savedAt: typeof c.savedAt === 'number' ? c.savedAt : undefined,
            }));
          setUploadedChars(mapped);
        }
      }
    } catch {
      // Keep built-in game GLBs visible even if offline
    }
  }, []);

  useEffect(() => {
    fetchUploadedLibrary();
  }, [fetchUploadedLibrary]);

  const allCharacters = useMemo(() => {
    const deletedSet = new Set(deletedBuiltInIds);
    const activeBuiltIn = GAME_GLB_CHARACTERS.filter((c) => !deletedSet.has(c.id));
    const activeUploaded = uploadedChars.filter((c) => !deletedSet.has(c.id));
    return [...activeBuiltIn, ...activeUploaded];
  }, [uploadedChars, deletedBuiltInIds]);

  const gameFilters = useMemo(() => {
    const names = new Set<string>(['All']);
    allCharacters.forEach((c) => {
      if (c.game) names.add(c.game);
    });
    return Array.from(names);
  }, [allCharacters]);

  const filteredCharacters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allCharacters.filter((c) => {
      if (selectedGame !== 'All' && c.game !== selectedGame) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.game.toLowerCase().includes(q) ||
        c.fileName.toLowerCase().includes(q)
      );
    });
  }, [allCharacters, selectedGame, searchQuery]);

  const handleDeleteCharacter = async (char: GlbLibraryCharacter) => {
    setUploadedChars((prev) => prev.filter((c) => c.id !== char.id));
    setDeletedBuiltInIds((prev) => {
      const next = prev.includes(char.id) ? prev : [...prev, char.id];
      try {
        localStorage.setItem(DELETED_BUILTIN_GLB_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
    try {
      await fetch(`/api/form3d/glb-library/${encodeURIComponent(char.id)}`, {
        method: 'DELETE',
      });
    } catch {
      // Ignore network errors
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);

    const trimmedUrl = uploadUrl.trim();
    if (!uploadFile && !trimmedUrl) {
      setUploadError('Choose a .glb file from your computer or paste a .glb URL.');
      return;
    }

    setUploading(true);
    try {
      let resp: Response;
      const finalName =
        uploadName.trim() ||
        (uploadFile
          ? uploadFile.name.replace(/\.(glb|gltf)$/i, '').replace(/[_-]+/g, ' ').trim()
          : '');

      const finalGame = uploadGame.trim() || 'Uploaded';
      if (uploadFile) {
        const fd = new FormData();
        fd.append('glb', uploadFile);
        if (finalName) fd.append('name', finalName);
        fd.append('game', finalGame);
        fd.append('subtitle', finalGame);
        resp = await fetch('/api/form3d/upload-glb', { method: 'POST', body: fd });
      } else {
        resp = await fetch('/api/form3d/upload-glb', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            glbUrl: trimmedUrl,
            name: finalName,
            game: finalGame,
            subtitle: finalGame,
          }),
        });
      }

      const data = await resp.json();
      if (!resp.ok || !data?.ok) {
        setUploadError(data?.error || 'Could not save .GLB file.');
        setUploading(false);
        return;
      }

      await fetchUploadedLibrary();
      setUploadFile(null);
      setUploadUrl('');
      setUploadName('');
      setUploadOpen(false);
    } catch {
      setUploadError('Upload failed. Please check the file and try again.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="w-full h-full min-h-0 flex flex-col bg-[#0d0e11] text-zinc-100 select-none overflow-hidden">
      {/* Minimal Single-Row Header */}
      <header className="w-full px-6 py-4 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-6 min-w-0">
          <h1 className="text-lg font-semibold tracking-tight text-white whitespace-nowrap shrink-0">
            Character Library
          </h1>

          {/* Game Filter Controls */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#16171c] border border-white/[0.06]">
            {gameFilters.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setSelectedGame(g)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  selectedGame === g
                    ? 'bg-white/12 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search characters..."
              className="w-48 sm:w-56 pl-8 pr-3 py-1.5 text-xs rounded-lg bg-[#16171c] border border-white/10 text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-white/30 transition-colors"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setUploadError(null);
              setUploadOpen(true);
            }}
            className="px-4 py-1.5 text-xs font-medium rounded-lg bg-white text-zinc-950 hover:bg-zinc-200 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload .GLB
          </button>
        </div>
      </header>

      {/* Main Gallery Grid */}
      <main className="flex-1 overflow-y-auto px-6 py-6">
        {filteredCharacters.length === 0 ? (
          <div className="w-full h-64 flex flex-col items-center justify-center text-center gap-2">
            <p className="text-sm font-medium text-zinc-300">No 3D characters found</p>
            <p className="text-xs text-zinc-500">
              Try a different filter or upload a .GLB character model.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-4">
            {filteredCharacters.map((char) => (
              <CharacterCard
                key={char.id}
                character={char}
                onInspect={setActiveViewer}
                onDelete={handleDeleteCharacter}
              />
            ))}
          </div>
        )}
      </main>

      {/* Interactive 3D Viewer Modal */}
      {activeViewer && (
        <GlbViewerModal
          character={activeViewer}
          onClose={() => setActiveViewer(null)}
          onDelete={handleDeleteCharacter}
        />
      )}

      {/* Upload .GLB Modal */}
      {uploadOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !uploading && setUploadOpen(false)}
        >
          <form
            onSubmit={handleUploadSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#16171b] border border-white/10 shadow-2xl p-6 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Upload 3D .GLB Character</h2>
              <button
                type="button"
                onClick={() => !uploading && setUploadOpen(false)}
                aria-label="Close upload dialog"
                className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-zinc-300">3D File (.glb / .gltf)</label>
              <input
                ref={fileInputRef}
                type="file"
                accept=".glb,.gltf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  setUploadFile(file);
                  if (file && !uploadName.trim()) {
                    setUploadName(
                      file.name.replace(/\.(glb|gltf)$/i, '').replace(/[_-]+/g, ' ').trim()
                    );
                  }
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-6 px-4 rounded-xl border border-dashed border-white/20 hover:border-white/40 bg-[#121317] text-center transition-colors cursor-pointer"
              >
                <p className="text-xs font-medium text-zinc-200">
                  {uploadFile ? uploadFile.name : 'Click to browse computer for a .glb file'}
                </p>
                <p className="text-[11px] text-zinc-500 mt-1">
                  {uploadFile
                    ? `${(uploadFile.size / 1048576).toFixed(2)} MB ready`
                    : 'Or paste a direct .glb link below'}
                </p>
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-zinc-300">Direct .GLB URL (optional)</label>
              <input
                type="text"
                value={uploadUrl}
                onChange={(e) => setUploadUrl(e.target.value)}
                placeholder="https://example.com/character.glb"
                className="w-full px-3 py-2 text-xs rounded-lg bg-[#101115] border border-white/10 text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-white/30"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-zinc-300">Character Name</label>
                <input
                  type="text"
                  value={uploadName}
                  onChange={(e) => setUploadName(e.target.value)}
                  placeholder="Warrior Hamster"
                  className="w-full px-3 py-2 text-xs rounded-lg bg-[#101115] border border-white/10 text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-white/30"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-zinc-300">Game</label>
                <input
                  type="text"
                  value={uploadGame}
                  onChange={(e) => setUploadGame(e.target.value)}
                  placeholder="Hamster Combat"
                  className="w-full px-3 py-2 text-xs rounded-lg bg-[#101115] border border-white/10 text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-white/30"
                />
              </div>
            </div>

            {uploadError && (
              <p className="text-xs text-rose-400">{uploadError}</p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={uploading}
                onClick={() => setUploadOpen(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-white/5 text-zinc-300 hover:bg-white/10 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploading}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-white text-zinc-950 hover:bg-zinc-200 disabled:opacity-50 cursor-pointer"
              >
                {uploading ? 'Saving...' : 'Save to Library'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
