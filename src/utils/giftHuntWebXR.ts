// ============================================================================
// NATIVE WEBXR 6DoF AR CONTROLLER (immersive-ar + local-floor + hit-test +
// persistent XRAnchor + dom-overlay) WITH SAFE GRACEFUL FALLBACK
// ============================================================================

import {
  EffectiveCameraFov,
  fovFromProjectionMatrix,
  Quat,
  quatNormalize,
  Vec3,
} from './giftHuntArEngine';

export interface WebXR6DoFFramePose {
  cameraPos: Vec3;
  cameraQuat: Quat;
  fov: EffectiveCameraFov;
  hitFloorPos: Vec3 | null;
  anchorWorldPos: Vec3 | null;
}

interface XRNavigatorLike {
  xr?: {
    isSessionSupported?: (mode: string) => Promise<boolean>;
    requestSession?: (mode: string, init?: Record<string, any>) => Promise<any>;
  };
}

export async function checkWebXRArSupport(): Promise<boolean> {
  if (typeof navigator === 'undefined') return false;
  const xr = (navigator as unknown as XRNavigatorLike).xr;
  if (!xr || typeof xr.isSessionSupported !== 'function') return false;
  try {
    return Boolean(await xr.isSessionSupported('immersive-ar'));
  } catch {
    return false;
  }
}

export class GiftHuntWebXRController {
  private session: any = null;
  private glCanvas: HTMLCanvasElement | null = null;
  private gl: WebGL2RenderingContext | WebGLRenderingContext | null = null;
  private refSpace: any = null;
  private viewerSpace: any = null;
  private hitTestSource: any = null;
  private activeXrAnchor: any = null;
  private pendingAnchorRequest = false;
  private pendingAnchorFallbackPos: Vec3 | null = null;
  private latestHitResult: any = null;
  private onFramePose: ((pose: WebXR6DoFFramePose) => void) | null = null;
  private onSessionEnded: (() => void) | null = null;
  private running = false;

  public isRunning(): boolean {
    return this.running && Boolean(this.session);
  }

  public requestAnchorPlacement(fallbackWorldPos?: Vec3 | null): void {
    this.clearAnchor();
    this.pendingAnchorRequest = true;
    this.pendingAnchorFallbackPos = fallbackWorldPos ? { ...fallbackWorldPos } : null;
  }

  public clearAnchor(): void {
    this.pendingAnchorRequest = false;
    this.pendingAnchorFallbackPos = null;
    if (this.activeXrAnchor) {
      try {
        this.activeXrAnchor.delete?.();
      } catch {}
      this.activeXrAnchor = null;
    }
  }

  public async start(
    overlayRoot: HTMLElement,
    callbacks: {
      onFramePose: (pose: WebXR6DoFFramePose) => void;
      onSessionEnded: () => void;
    }
  ): Promise<boolean> {
    if (this.running) return true;
    const xr = (navigator as unknown as XRNavigatorLike).xr;
    if (!xr || typeof xr.requestSession !== 'function') return false;

    this.onFramePose = callbacks.onFramePose;
    this.onSessionEnded = callbacks.onSessionEnded;

    try {
      const session = await xr.requestSession('immersive-ar', {
        requiredFeatures: ['local-floor'],
        optionalFeatures: ['hit-test', 'anchors', 'dom-overlay'],
        domOverlay: { root: overlayRoot },
      });

      const canvas = document.createElement('canvas');
      canvas.style.position = 'fixed';
      canvas.style.inset = '0';
      canvas.style.width = '1px';
      canvas.style.height = '1px';
      canvas.style.pointerEvents = 'none';
      canvas.style.opacity = '0';
      document.body.appendChild(canvas);

      const gl =
        (canvas.getContext('webgl2', {
          xrCompatible: true,
          alpha: true,
          antialias: false,
        }) as WebGL2RenderingContext | null) ||
        (canvas.getContext('webgl', {
          xrCompatible: true,
          alpha: true,
          antialias: false,
        }) as WebGLRenderingContext | null);

      if (!gl) {
        canvas.remove();
        await session.end().catch(() => {});
        return false;
      }

      if (typeof (gl as any).makeXRCompatible === 'function') {
        await (gl as any).makeXRCompatible().catch(() => {});
      }

      const XRWebGLLayerCtor = (window as unknown as { XRWebGLLayer?: any }).XRWebGLLayer;
      if (!XRWebGLLayerCtor) {
        canvas.remove();
        await session.end().catch(() => {});
        return false;
      }

      session.updateRenderState({
        baseLayer: new XRWebGLLayerCtor(session, gl, { alpha: true }),
      });

      const refSpace = await session.requestReferenceSpace('local-floor');
      let viewerSpace: any = null;
      let hitTestSource: any = null;
      try {
        viewerSpace = await session.requestReferenceSpace('viewer');
        if (typeof session.requestHitTestSource === 'function') {
          hitTestSource = await session.requestHitTestSource({ space: viewerSpace });
        }
      } catch {
        // hit-test optional — still works with local-floor 6DoF viewer pose!
      }

      this.session = session;
      this.glCanvas = canvas;
      this.gl = gl;
      this.refSpace = refSpace;
      this.viewerSpace = viewerSpace;
      this.hitTestSource = hitTestSource;
      this.running = true;

      session.addEventListener('end', () => {
        this.cleanupInternal();
        this.onSessionEnded?.();
      });

      session.requestAnimationFrame(this.handleXRFrame);
      return true;
    } catch {
      this.cleanupInternal();
      return false;
    }
  }

  public async stop(): Promise<void> {
    const s = this.session;
    this.cleanupInternal();
    if (s) {
      try {
        await s.end();
      } catch {}
    }
  }

  private cleanupInternal(): void {
    this.running = false;
    this.clearAnchor();
    if (this.hitTestSource) {
      try {
        this.hitTestSource.cancel?.();
      } catch {}
      this.hitTestSource = null;
    }
    this.viewerSpace = null;
    this.refSpace = null;
    this.session = null;
    this.latestHitResult = null;
    if (this.glCanvas) {
      this.glCanvas.remove();
      this.glCanvas = null;
    }
    this.gl = null;
  }

  private handleXRFrame = (_time: number, frame: any) => {
    if (!this.running || !this.session || !this.refSpace) return;
    this.session.requestAnimationFrame(this.handleXRFrame);

    // Clear transparent WebGL passthrough framebuffer
    const gl = this.gl;
    const baseLayer = this.session.renderState?.baseLayer;
    if (gl && baseLayer) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, baseLayer.framebuffer);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    }

    const viewerPose = frame.getViewerPose(this.refSpace);
    if (!viewerPose || !viewerPose.views || viewerPose.views.length === 0) return;

    const view = viewerPose.views[0];
    const p = view.transform.position;
    const o = view.transform.orientation;

    const cameraPos: Vec3 = { x: p.x, y: p.y, z: p.z };
    const cameraQuat: Quat = quatNormalize({ x: o.x, y: o.y, z: o.z, w: o.w });
    const fov = fovFromProjectionMatrix(view.projectionMatrix);

    // Real physical floor/surface hit-test result
    let hitFloorPos: Vec3 | null = null;
    this.latestHitResult = null;
    if (this.hitTestSource && typeof frame.getHitTestResults === 'function') {
      try {
        const hits = frame.getHitTestResults(this.hitTestSource);
        if (hits && hits.length > 0) {
          const hitPose = hits[0].getPose(this.refSpace);
          if (hitPose) {
            this.latestHitResult = hits[0];
            hitFloorPos = {
              x: hitPose.transform.position.x,
              y: hitPose.transform.position.y,
              z: hitPose.transform.position.z,
            };
          }
        }
      } catch {}
    }

    // Create native persistent XRAnchor when requested
    if (this.pendingAnchorRequest) {
      this.pendingAnchorRequest = false;
      const XRRigidTransformCtor = (window as unknown as { XRRigidTransform?: any })
        .XRRigidTransform;

      if (this.latestHitResult && typeof this.latestHitResult.createAnchor === 'function') {
        this.latestHitResult
          .createAnchor()
          .then((anchor: any) => {
            if (this.running) {
              this.activeXrAnchor = anchor;
            } else {
              anchor?.delete?.();
            }
          })
          .catch(() => {});
      } else if (
        typeof frame.createAnchor === 'function' &&
        XRRigidTransformCtor &&
        (hitFloorPos || this.pendingAnchorFallbackPos)
      ) {
        const targetPos = hitFloorPos || this.pendingAnchorFallbackPos!;
        try {
          const rigid = new XRRigidTransformCtor({
            x: targetPos.x,
            y: targetPos.y,
            z: targetPos.z,
            w: 1,
          });
          frame
            .createAnchor(rigid, this.refSpace)
            .then((anchor: any) => {
              if (this.running) {
                this.activeXrAnchor = anchor;
              } else {
                anchor?.delete?.();
              }
            })
            .catch(() => {});
        } catch {}
      }
    }

    // Read persistent XRAnchor pose in world space (automatically tracks SLAM loop closures!)
    let anchorWorldPos: Vec3 | null = null;
    if (this.activeXrAnchor && this.activeXrAnchor.anchorSpace) {
      try {
        const anchorPose = frame.getPose(this.activeXrAnchor.anchorSpace, this.refSpace);
        if (anchorPose) {
          anchorWorldPos = {
            x: anchorPose.transform.position.x,
            y: anchorPose.transform.position.y,
            z: anchorPose.transform.position.z,
          };
        }
      } catch {}
    }

    this.onFramePose?.({
      cameraPos,
      cameraQuat,
      fov,
      hitFloorPos,
      anchorWorldPos,
    });
  };
}
