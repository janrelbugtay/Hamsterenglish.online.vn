import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { getCachedGlbThumbnail, requestGlbThumbnail } from "../components/CharacterLibrary3D";
import { HamsterMascotIcon } from "../components/HamsterBrandLogo";
import { HammyMascotState } from "./types";

const HAMMY_GLB_URL = "/models/hamster-english.glb?v=49anims";

// Module-level cached GLTF so the 10.9 MB model is fetched & parsed only once per session
let cachedHammyGltf: { scene: THREE.Group; animations: THREE.AnimationClip[] } | null = null;
let inflightHammyLoad: Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> | null = null;

function loadHammyGltfOnce(): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> {
  if (cachedHammyGltf) return Promise.resolve(cachedHammyGltf);
  if (inflightHammyLoad) return inflightHammyLoad;

  THREE.Cache.enabled = true;
  const loader = new GLTFLoader();
  inflightHammyLoad = new Promise((resolve, reject) => {
    loader.load(
      HAMMY_GLB_URL,
      (gltf) => {
        cachedHammyGltf = {
          scene: gltf.scene,
          animations: gltf.animations || [],
        };
        resolve(cachedHammyGltf);
      },
      undefined,
      (err) => {
        inflightHammyLoad = null;
        reject(err);
      }
    );
  });
  return inflightHammyLoad;
}

const STATE_CLIP_PATTERNS: Record<HammyMascotState, RegExp[]> = {
  idle: [/^standing_relax/i, /^idle/i, /^wait/i, /^fold_arms/i],
  greeting: [/^greet_04/i, /^greet/i, /^wave/i, /^hello/i, /^agree/i],
  listening: [/^warm_up/i, /^nod/i, /^agree/i, /^standing_relax/i, /^idle/i],
  thinking: [/^fold_arms/i, /^think/i, /^look/i, /^wait/i, /^standing_relax/i],
  speaking: [/^talk/i, /^greet/i, /^agree/i, /^cheer/i, /^warm_up/i, /^standing_relax/i],
  success: [/^cheer/i, /^victory/i, /^win/i, /^jump/i, /^agree/i, /^greet/i],
};

function findClipForState(
  animations: THREE.AnimationClip[],
  state: HammyMascotState
): THREE.AnimationClip | null {
  if (!animations.length) return null;
  const patterns = STATE_CLIP_PATTERNS[state] || STATE_CLIP_PATTERNS.idle;
  for (const regex of patterns) {
    const match = animations.find((clip) => regex.test((clip.name || "").trim()));
    if (match) return match;
  }
  return animations[0];
}

interface HammyMascot3DProps {
  state: HammyMascotState;
  audioLevel?: number;
  size?: number;
  /** Pause & release WebGL when a heavy 3D game is active to protect browser GPU/RAM budget */
  suspended?: boolean;
  className?: string;
}

export const HammyMascot3D: React.FC<HammyMascot3DProps> = ({
  state,
  audioLevel = 0,
  size = 76,
  suspended = false,
  className = "",
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<HammyMascotState>(state);
  const audioLevelRef = useRef<number>(audioLevel);
  const switchStateRef = useRef<((next: HammyMascotState) => void) | null>(null);

  const [thumbSrc, setThumbSrc] = useState<string | undefined>(() =>
    getCachedGlbThumbnail(HAMMY_GLB_URL)
  );
  const [is3DReady, setIs3DReady] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  stateRef.current = state;
  audioLevelRef.current = audioLevel;

  // Trigger animation cross-fade whenever Hammy's state changes
  useEffect(() => {
    switchStateRef.current?.(state);
  }, [state]);

  // Grab cached 2D portrait thumbnail immediately for zero-flicker first paint & suspended fallback
  useEffect(() => {
    if (thumbSrc) return;
    let active = true;
    requestGlbThumbnail(HAMMY_GLB_URL, "hamster_english")
      .then((url) => {
        if (active && url) setThumbSrc(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [thumbSrc]);

  // Mount lightweight dedicated Three.js renderer (released automatically when suspended)
  useEffect(() => {
    if (suspended || webglFailed) {
      setIs3DReady(false);
      return;
    }

    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let envRT: THREE.WebGLRenderTarget | null = null;
    let mixer: THREE.AnimationMixer | null = null;
    let activeAction: THREE.AnimationAction | null = null;
    let pivotGroup: THREE.Group | null = null;
    let pointerX = 0;
    let pointerY = 0;

    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      pointerX = THREE.MathUtils.clamp((e.clientX - cx) / 260, -1, 1);
      pointerY = THREE.MathUtils.clamp((e.clientY - cy) / 260, -1, 1);
    };
    window.addEventListener("pointermove", handlePointerMove, { passive: true });

    let isVisible = true;
    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    observer.observe(container);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (!disposed) setIs3DReady(false);
    };
    const onContextRestored = () => {
      if (!disposed) setIs3DReady(true);
    };

    try {
      // Detect software WebGL renderer so we keep FPS smooth on low-spec classroom PCs
      const probeCanvas = document.createElement("canvas");
      const probeGl = probeCanvas.getContext("webgl2") || probeCanvas.getContext("webgl");
      if (!probeGl) {
        setWebglFailed(true);
        return;
      }
      const debugInfo = probeGl.getExtension("WEBGL_debug_renderer_info");
      const rendererStr = debugInfo
        ? String(probeGl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || "")
        : "";
      const isSoftwareGl = /swiftshader|llvmpipe|software|mesa/i.test(rendererStr);

      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: !isSoftwareGl,
        powerPreference: "default",
      });
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(size, size);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      renderer.domElement.style.display = "block";
      renderer.domElement.addEventListener("webglcontextlost", onContextLost);
      renderer.domElement.addEventListener("webglcontextrestored", onContextRestored);

      container.innerHTML = "";
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 40);
      camera.position.set(0, 0.22, 3.05);
      camera.lookAt(0, 0.08, 0);

      // Studio PBR environment + warm three-point lighting
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      roomEnv.dispose();
      pmrem.dispose();

      const hemi = new THREE.HemisphereLight(0xfff6e5, 0x3b4d71, 1.0);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfff2dc, 1.5);
      keyLight.position.set(2.5, 3.4, 3.2);
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
      rimLight.position.set(-2.6, 2.0, -2.4);
      scene.add(rimLight);

      pivotGroup = new THREE.Group();
      scene.add(pivotGroup);

      loadHammyGltfOnce()
        .then((loaded) => {
          if (disposed || !pivotGroup) return;

          const model = SkeletonUtils.clone(loaded.scene);
          model.traverse((obj: any) => {
            if (obj.isMesh && obj.material) {
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const mat of mats) {
                if ("envMapIntensity" in mat) {
                  mat.envMapIntensity = 0.85;
                }
              }
            }
          });

          // Normalize bounding box cleanly so Hammy fits nicely inside the avatar frame
          const box = new THREE.Box3().setFromObject(model);
          const center = box.getCenter(new THREE.Vector3());
          const dims = box.getSize(new THREE.Vector3());
          const maxDim = Math.max(dims.x, dims.y, dims.z) || 1;
          const scale = 1.52 / maxDim;
          model.scale.setScalar(scale);
          model.position.set(
            -center.x * scale,
            -center.y * scale - 0.04,
            -center.z * scale
          );

          pivotGroup.add(model);

          if (loaded.animations.length > 0) {
            mixer = new THREE.AnimationMixer(model);
            const playForState = (nextState: HammyMascotState) => {
              if (!mixer) return;
              const clip = findClipForState(loaded.animations, nextState);
              if (!clip) return;
              const nextAction = mixer.clipAction(clip);
              if (activeAction === nextAction) return;
              nextAction.reset().setEffectiveTimeScale(nextState === "thinking" ? 1.15 : 1).play();
              if (activeAction) {
                nextAction.crossFadeFrom(activeAction, 0.35, true);
              }
              activeAction = nextAction;
            };
            switchStateRef.current = playForState;
            playForState(stateRef.current);
          }

          setIs3DReady(true);

          const clock = new THREE.Clock();
          const frameIntervalMs = isSoftwareGl ? 50 : 16; // ~20fps on software GL, 60fps on GPU
          let lastRenderTime = 0;

          const animate = (now: number) => {
            if (disposed) return;
            rafId = requestAnimationFrame(animate);
            if (document.hidden || !isVisible || !renderer || !pivotGroup) return;
            if (now - lastRenderTime < frameIntervalMs) return;
            lastRenderTime = now;

            const delta = Math.min(clock.getDelta(), 0.08);
            const elapsed = clock.getElapsedTime();
            const curState = stateRef.current;
            const voiceAmp = audioLevelRef.current;

            if (mixer) mixer.update(delta);

            // Expressive procedural posture on top of skeleton animations
            const targetRotY =
              curState === "thinking"
                ? Math.sin(elapsed * 2.2) * 0.25
                : curState === "speaking"
                ? Math.sin(elapsed * 5.0) * (0.1 + voiceAmp * 0.14)
                : pointerX * 0.36;
            const targetRotX =
              curState === "listening"
                ? -0.06 + Math.sin(elapsed * 3.5) * 0.04
                : pointerY * 0.16;

            pivotGroup.rotation.y = THREE.MathUtils.lerp(pivotGroup.rotation.y, targetRotY, 0.1);
            pivotGroup.rotation.x = THREE.MathUtils.lerp(pivotGroup.rotation.x, targetRotX, 0.1);

            const bobAmp =
              curState === "speaking"
                ? 0.045 + voiceAmp * 0.05
                : curState === "listening"
                ? 0.03 + voiceAmp * 0.04
                : curState === "success"
                ? 0.07
                : 0.022;
            const bobFreq = curState === "speaking" ? 7.0 : curState === "success" ? 6.0 : 2.4;
            pivotGroup.position.y = Math.sin(elapsed * bobFreq) * bobAmp;

            renderer.render(scene, camera);
          };

          rafId = requestAnimationFrame(animate);
        })
        .catch(() => {
          if (!disposed) setWebglFailed(true);
        });
    } catch {
      setWebglFailed(true);
    }

    return () => {
      disposed = true;
      switchStateRef.current = null;
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", handlePointerMove);
      observer.disconnect();
      if (mixer) {
        mixer.stopAllAction();
        mixer = null;
      }
      if (envRT) {
        envRT.dispose();
        envRT = null;
      }
      if (renderer) {
        renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
        renderer.domElement.removeEventListener("webglcontextrestored", onContextRestored);
        renderer.dispose();
        renderer.forceContextLoss();
        renderer = null;
      }
      if (container) {
        container.innerHTML = "";
      }
    };
  }, [size, suspended, webglFailed]);

  return (
    <div
      className={`relative overflow-hidden select-none ${className}`}
      style={{ width: size, height: size }}
    >
      {/* Instant 2D cached thumbnail / mascot fallback (shown while 3D loads or while suspended in 3D games) */}
      <div
        className={`absolute inset-0 flex items-center justify-center transition-opacity duration-300 ${
          is3DReady && !suspended ? "opacity-0 pointer-events-none" : "opacity-100"
        }`}
      >
        {thumbSrc ? (
          <img
            src={thumbSrc}
            alt="Hammy AI"
            className="w-full h-full object-contain scale-110 drop-shadow-sm"
            draggable={false}
          />
        ) : (
          <HamsterMascotIcon className="w-[82%] h-[82%]" />
        )}
      </div>

      {/* Live 3D Hamster English WebGL canvas */}
      {!suspended && !webglFailed && (
        <div
          ref={containerRef}
          className={`absolute inset-0 transition-opacity duration-300 ${
            is3DReady ? "opacity-100" : "opacity-0"
          }`}
        />
      )}
    </div>
  );
};
