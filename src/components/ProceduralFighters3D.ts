import * as THREE from 'three';

export type ProceduralFighterKey = 'cyber_bot' | 'shadow_ninja' | 'dragon_knight';

export interface ProceduralFighterAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

// Helper to build smooth SLERP quaternion tracks from Euler angles [rx, ry, rz]
function makeQuatTrack(
  nodeName: string,
  times: number[],
  eulers: Array<[number, number, number]>
): THREE.QuaternionKeyframeTrack {
  const values: number[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'XYZ');
  for (let i = 0; i < eulers.length; i++) {
    e.set(eulers[i][0], eulers[i][1], eulers[i][2]);
    q.setFromEuler(e);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${nodeName}.quaternion`, times, values);
}

function makePosTrack(
  nodeName: string,
  times: number[],
  positions: Array<[number, number, number]>
): THREE.VectorKeyframeTrack {
  const values: number[] = [];
  for (let i = 0; i < positions.length; i++) {
    values.push(positions[i][0], positions[i][1], positions[i][2]);
  }
  return new THREE.VectorKeyframeTrack(`${nodeName}.position`, times, values);
}

function makeScaleTrack(
  nodeName: string,
  times: number[],
  scales: Array<[number, number, number]>
): THREE.VectorKeyframeTrack {
  const values: number[] = [];
  for (let i = 0; i < scales.length; i++) {
    values.push(scales[i][0], scales[i][1], scales[i][2]);
  }
  return new THREE.VectorKeyframeTrack(`${nodeName}.scale`, times, values);
}

// ============================================================================
// PROCEDURAL ANIMATION CLIPS FOR STATIC HAMSTER GLBs (Legacy fallback)
// ============================================================================
export function createHamsterBodyClips(): THREE.AnimationClip[] {
  const idle = new THREE.AnimationClip('Idle', 1.4, [
    makePosTrack('hamsterBody', [0, 0.7, 1.4], [
      [0, 0, 0],
      [0, 0.055, 0],
      [0, 0, 0],
    ]),
    makeScaleTrack('hamsterBody', [0, 0.7, 1.4], [
      [1, 1, 1],
      [1.03, 0.96, 1.03],
      [1, 1, 1],
    ]),
    makeQuatTrack('hamsterBody', [0, 0.35, 0.7, 1.05, 1.4], [
      [0, 0, 0],
      [0.03, 0.06, -0.04],
      [0, 0, 0],
      [0.03, -0.06, 0.04],
      [0, 0, 0],
    ]),
  ]);

  const walk = new THREE.AnimationClip('Walk', 0.72, [
    makePosTrack('hamsterBody', [0, 0.18, 0.36, 0.54, 0.72], [
      [0, 0, 0],
      [0, 0.12, 0.04],
      [0, 0, 0],
      [0, 0.12, 0.04],
      [0, 0, 0],
    ]),
    makeQuatTrack('hamsterBody', [0, 0.18, 0.36, 0.54, 0.72], [
      [0.1, 0, 0],
      [0.14, 0.1, -0.1],
      [0.1, 0, 0],
      [0.14, -0.1, 0.1],
      [0.1, 0, 0],
    ]),
  ]);

  const run = new THREE.AnimationClip('Run', 0.44, [
    makePosTrack('hamsterBody', [0, 0.11, 0.22, 0.33, 0.44], [
      [0, 0, 0],
      [0, 0.18, 0.08],
      [0, 0.02, 0],
      [0, 0.18, 0.08],
      [0, 0, 0],
    ]),
    makeQuatTrack('hamsterBody', [0, 0.11, 0.22, 0.33, 0.44], [
      [0.2, 0, 0],
      [0.24, 0.12, -0.12],
      [0.18, 0, 0],
      [0.24, -0.12, 0.12],
      [0.2, 0, 0],
    ]),
  ]);

  const jump = new THREE.AnimationClip('Jump', 0.85, [
    makePosTrack('hamsterBody', [0, 0.16, 0.45, 0.72, 0.85], [
      [0, 0, 0],
      [0, -0.04, 0],
      [0, 0.34, 0.06],
      [0, -0.03, 0],
      [0, 0, 0],
    ]),
    makeScaleTrack('hamsterBody', [0, 0.16, 0.45, 0.72, 0.85], [
      [1, 1, 1],
      [1.1, 0.86, 1.1],
      [0.93, 1.12, 0.93],
      [1.08, 0.9, 1.08],
      [1, 1, 1],
    ]),
  ]);

  const attack = new THREE.AnimationClip('Attack', 0.72, [
    makePosTrack('hamsterBody', [0, 0.16, 0.34, 0.56, 0.72], [
      [0, 0, 0],
      [0, 0.03, -0.1],
      [0, 0.08, 0.24],
      [0, 0.02, 0.06],
      [0, 0, 0],
    ]),
    makeQuatTrack('hamsterBody', [0, 0.16, 0.34, 0.56, 0.72], [
      [0, 0, 0],
      [-0.14, -0.35, 0],
      [0.24, 0.38, -0.08],
      [0.08, 0.1, 0],
      [0, 0, 0],
    ]),
    makeScaleTrack('hamsterBody', [0, 0.16, 0.34, 0.72], [
      [1, 1, 1],
      [1.06, 0.94, 1.06],
      [0.95, 1.08, 1.08],
      [1, 1, 1],
    ]),
  ]);

  const kick = new THREE.AnimationClip('Kick', 0.82, [
    makePosTrack('hamsterBody', [0, 0.16, 0.4, 0.65, 0.82], [
      [0, 0, 0],
      [0, 0.05, -0.08],
      [0, 0.25, 0.18],
      [0, 0.04, 0.04],
      [0, 0, 0],
    ]),
    makeQuatTrack('hamsterBody', [0, 0.2, 0.42, 0.66, 0.82], [
      [0, 0, 0],
      [-0.16, 1.6, 0.14],
      [-0.24, Math.PI, -0.18],
      [0.08, Math.PI * 1.85, 0],
      [0, Math.PI * 2, 0],
    ]),
  ]);

  const guard = new THREE.AnimationClip('Guard', 0.8, [
    makePosTrack('hamsterBody', [0, 0.4, 0.8], [
      [0, -0.03, -0.04],
      [0, -0.05, -0.06],
      [0, -0.03, -0.04],
    ]),
    makeScaleTrack('hamsterBody', [0, 0.4, 0.8], [
      [1.08, 0.88, 1.08],
      [1.11, 0.85, 1.11],
      [1.08, 0.88, 1.08],
    ]),
    makeQuatTrack('hamsterBody', [0, 0.4, 0.8], [
      [-0.1, 0, 0],
      [-0.14, 0.06, 0],
      [-0.1, 0, 0],
    ]),
  ]);

  const hurt = new THREE.AnimationClip('Hurt', 0.56, [
    makePosTrack('hamsterBody', [0, 0.15, 0.35, 0.56], [
      [0, 0, 0],
      [0, 0.06, -0.18],
      [0, 0.03, -0.1],
      [0, 0, 0],
    ]),
    makeQuatTrack('hamsterBody', [0, 0.15, 0.35, 0.56], [
      [0, 0, 0],
      [-0.36, -0.18, 0.2],
      [-0.2, 0.16, -0.14],
      [0, 0, 0],
    ]),
  ]);

  const fall = new THREE.AnimationClip('Fall', 0.72, [
    makePosTrack('hamsterBody', [0, 0.2, 0.48, 0.72], [
      [0, 0, 0],
      [0, 0.22, -0.18],
      [0, 0.22, -0.32],
      [0, 0.2, -0.34],
    ]),
    makeQuatTrack('hamsterBody', [0, 0.22, 0.52, 0.72], [
      [0, 0, 0],
      [-0.65, 0.12, 0.15],
      [-1.48, 0.08, 0.18],
      [-1.52, 0.08, 0.18],
    ]),
  ]);

  const victory = new THREE.AnimationClip('Victory', 1.1, [
    makePosTrack('hamsterBody', [0, 0.22, 0.44, 0.72, 0.94, 1.1], [
      [0, 0, 0],
      [0, 0.24, 0],
      [0, 0, 0],
      [0, 0.28, 0],
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('hamsterBody', [0, 0.22, 0.55, 0.85, 1.1], [
      [0, 0, 0],
      [-0.1, 0.25, -0.1],
      [0, -0.25, 0.1],
      [-0.12, 0.15, 0],
      [0, 0, 0],
    ]),
  ]);

  const dance = new THREE.AnimationClip('Dance', 1.0, [
    makePosTrack('hamsterBody', [0, 0.25, 0.5, 0.75, 1.0], [
      [0, 0, 0],
      [0.09, 0.14, 0],
      [0, 0, 0],
      [-0.09, 0.14, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('hamsterBody', [0, 0.25, 0.5, 0.75, 1.0], [
      [0, 0, 0],
      [0.06, 0.22, -0.16],
      [0, 0, 0],
      [0.06, -0.22, 0.16],
      [0, 0, 0],
    ]),
  ]);

  return [idle, walk, run, jump, attack, kick, guard, hurt, fall, victory, dance];
}

// ============================================================================
// FULL MULTI-JOINT ARTICULATED AI FIGHTER ANIMATION CLIPS
// Nodes: rootBody, torso, head, eyeGlow, leftArm, leftForearm, rightArm, rightForearm,
//        leftLeg, leftShin, rightLeg, rightShin, backAccent
// ============================================================================
function createArticulatedFighterClips(): THREE.AnimationClip[] {
  const HIP_Y = 0.88;

  // 1. IDLE — Fluid combat-ready breathing stance with bent knees, guard elbows, and pulsing eyes
  const idle = new THREE.AnimationClip('Idle', 1.4, [
    makePosTrack('rootBody', [0, 0.7, 1.4], [
      [0, HIP_Y - 0.04, 0],
      [0, HIP_Y + 0.03, 0],
      [0, HIP_Y - 0.04, 0],
    ]),
    makeQuatTrack('rootBody', [0, 1.4], [
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('torso', [0, 0.7, 1.4], [
      [0.1, 0.2, 0],
      [0.04, 0.1, 0],
      [0.1, 0.2, 0],
    ]),
    makeQuatTrack('head', [0, 0.7, 1.4], [
      [-0.06, -0.16, 0],
      [-0.02, -0.08, 0],
      [-0.06, -0.16, 0],
    ]),
    makeScaleTrack('eyeGlow', [0, 0.7, 1.4], [
      [1.0, 1.0, 1.0],
      [1.14, 1.18, 1.1],
      [1.0, 1.0, 1.0],
    ]),
    makeQuatTrack('leftArm', [0, 0.7, 1.4], [
      [-0.52, 0.24, 0.24],
      [-0.42, 0.18, 0.2],
      [-0.52, 0.24, 0.24],
    ]),
    makeQuatTrack('leftForearm', [0, 0.7, 1.4], [
      [-1.08, 0, 0.12],
      [-0.95, 0, 0.1],
      [-1.08, 0, 0.12],
    ]),
    makeQuatTrack('rightArm', [0, 0.7, 1.4], [
      [-0.64, -0.22, -0.22],
      [-0.52, -0.16, -0.18],
      [-0.64, -0.22, -0.22],
    ]),
    makeQuatTrack('rightForearm', [0, 0.7, 1.4], [
      [-1.24, 0, -0.12],
      [-1.12, 0, -0.1],
      [-1.24, 0, -0.12],
    ]),
    makeQuatTrack('leftLeg', [0, 0.7, 1.4], [
      [-0.24, 0.08, 0.08],
      [-0.14, 0.06, 0.06],
      [-0.24, 0.08, 0.08],
    ]),
    makeQuatTrack('leftShin', [0, 0.7, 1.4], [
      [0.32, 0, 0],
      [0.18, 0, 0],
      [0.32, 0, 0],
    ]),
    makeQuatTrack('rightLeg', [0, 0.7, 1.4], [
      [0.12, -0.08, -0.08],
      [0.06, -0.06, -0.06],
      [0.12, -0.08, -0.08],
    ]),
    makeQuatTrack('rightShin', [0, 0.7, 1.4], [
      [0.24, 0, 0],
      [0.14, 0, 0],
      [0.24, 0, 0],
    ]),
    makeQuatTrack('backAccent', [0, 0.7, 1.4], [
      [0.16, 0, 0.04],
      [0.26, 0, -0.04],
      [0.16, 0, 0.04],
    ]),
  ]);

  // 2. WALK — Natural bipedal knee-bend & arm-swing stride
  const walk = new THREE.AnimationClip('Walk', 0.76, [
    makePosTrack('rootBody', [0, 0.19, 0.38, 0.57, 0.76], [
      [0, HIP_Y - 0.04, 0],
      [0, HIP_Y + 0.04, 0],
      [0, HIP_Y - 0.04, 0],
      [0, HIP_Y + 0.04, 0],
      [0, HIP_Y - 0.04, 0],
    ]),
    makeQuatTrack('rootBody', [0, 0.76], [
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('head', [0, 0.76], [
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('torso', [0, 0.38, 0.76], [
      [0.12, 0.14, 0.04],
      [0.12, -0.14, -0.04],
      [0.12, 0.14, 0.04],
    ]),
    makeQuatTrack('leftLeg', [0, 0.19, 0.38, 0.57, 0.76], [
      [-0.52, 0, 0],
      [-0.08, 0, 0],
      [0.44, 0, 0],
      [-0.18, 0, 0],
      [-0.52, 0, 0],
    ]),
    makeQuatTrack('leftShin', [0, 0.19, 0.38, 0.57, 0.76], [
      [0.16, 0, 0],
      [0.12, 0, 0],
      [0.32, 0, 0],
      [0.72, 0, 0],
      [0.16, 0, 0],
    ]),
    makeQuatTrack('rightLeg', [0, 0.19, 0.38, 0.57, 0.76], [
      [0.44, 0, 0],
      [-0.18, 0, 0],
      [-0.52, 0, 0],
      [-0.08, 0, 0],
      [0.44, 0, 0],
    ]),
    makeQuatTrack('rightShin', [0, 0.19, 0.38, 0.57, 0.76], [
      [0.32, 0, 0],
      [0.72, 0, 0],
      [0.16, 0, 0],
      [0.12, 0, 0],
      [0.32, 0, 0],
    ]),
    makeQuatTrack('leftArm', [0, 0.38, 0.76], [
      [0.38, 0, 0.14],
      [-0.52, 0, 0.14],
      [0.38, 0, 0.14],
    ]),
    makeQuatTrack('leftForearm', [0, 0.38, 0.76], [
      [-0.36, 0, 0],
      [-0.78, 0, 0],
      [-0.36, 0, 0],
    ]),
    makeQuatTrack('rightArm', [0, 0.38, 0.76], [
      [-0.52, 0, -0.14],
      [0.38, 0, -0.14],
      [-0.52, 0, -0.14],
    ]),
    makeQuatTrack('rightForearm', [0, 0.38, 0.76], [
      [-0.78, 0, 0],
      [-0.36, 0, 0],
      [-0.78, 0, 0],
    ]),
  ]);

  // 3. RUN — Explosive anime-style combat sprint with high knee drive & elbow pump
  const run = new THREE.AnimationClip('Run', 0.42, [
    makePosTrack('rootBody', [0, 0.105, 0.21, 0.315, 0.42], [
      [0, HIP_Y - 0.08, 0],
      [0, HIP_Y + 0.12, 0],
      [0, HIP_Y - 0.08, 0],
      [0, HIP_Y + 0.12, 0],
      [0, HIP_Y - 0.08, 0],
    ]),
    makeQuatTrack('rootBody', [0, 0.42], [
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('torso', [0, 0.21, 0.42], [
      [0.38, 0.22, 0.06],
      [0.38, -0.22, -0.06],
      [0.38, 0.22, 0.06],
    ]),
    makeQuatTrack('head', [0, 0.21, 0.42], [
      [-0.3, -0.12, 0],
      [-0.3, 0.12, 0],
      [-0.3, -0.12, 0],
    ]),
    makeQuatTrack('leftLeg', [0, 0.105, 0.21, 0.315, 0.42], [
      [-0.95, 0, 0],
      [-0.1, 0, 0],
      [0.78, 0, 0],
      [-0.35, 0, 0],
      [-0.95, 0, 0],
    ]),
    makeQuatTrack('leftShin', [0, 0.105, 0.21, 0.315, 0.42], [
      [0.55, 0, 0],
      [0.2, 0, 0],
      [0.92, 0, 0],
      [1.25, 0, 0],
      [0.55, 0, 0],
    ]),
    makeQuatTrack('rightLeg', [0, 0.105, 0.21, 0.315, 0.42], [
      [0.78, 0, 0],
      [-0.35, 0, 0],
      [-0.95, 0, 0],
      [-0.1, 0, 0],
      [0.78, 0, 0],
    ]),
    makeQuatTrack('rightShin', [0, 0.105, 0.21, 0.315, 0.42], [
      [0.92, 0, 0],
      [1.25, 0, 0],
      [0.55, 0, 0],
      [0.2, 0, 0],
      [0.92, 0, 0],
    ]),
    makeQuatTrack('leftArm', [0, 0.21, 0.42], [
      [0.75, 0, 0.2],
      [-0.95, 0, 0.2],
      [0.75, 0, 0.2],
    ]),
    makeQuatTrack('leftForearm', [0, 0.21, 0.42], [
      [-1.2, 0, 0],
      [-1.45, 0, 0],
      [-1.2, 0, 0],
    ]),
    makeQuatTrack('rightArm', [0, 0.21, 0.42], [
      [-0.95, 0, -0.2],
      [0.75, 0, -0.2],
      [-0.95, 0, -0.2],
    ]),
    makeQuatTrack('rightForearm', [0, 0.21, 0.42], [
      [-1.45, 0, 0],
      [-1.2, 0, 0],
      [-1.45, 0, 0],
    ]),
    makeQuatTrack('backAccent', [0, 0.21, 0.42], [
      [0.78, 0, 0.14],
      [0.92, 0, -0.14],
      [0.78, 0, 0.14],
    ]),
  ]);

  // 4. JUMP — Athletic crouch -> airborne tuck -> spring landing
  const jump = new THREE.AnimationClip('Jump', 0.8, [
    makePosTrack('rootBody', [0, 0.14, 0.42, 0.68, 0.8], [
      [0, HIP_Y, 0],
      [0, HIP_Y - 0.2, 0],
      [0, HIP_Y + 0.62, 0.1],
      [0, HIP_Y - 0.12, 0],
      [0, HIP_Y, 0],
    ]),
    makeQuatTrack('rootBody', [0, 0.8], [
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('head', [0, 0.8], [
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('torso', [0, 0.14, 0.42, 0.8], [
      [0.08, 0, 0],
      [0.34, 0, 0],
      [-0.14, 0, 0],
      [0.08, 0, 0],
    ]),
    makeQuatTrack('leftArm', [0, 0.14, 0.42, 0.8], [
      [-0.5, 0, 0.2],
      [0.55, 0, 0.3],
      [-2.25, 0, 0.35],
      [-0.5, 0, 0.2],
    ]),
    makeQuatTrack('leftForearm', [0, 0.14, 0.42, 0.8], [
      [-0.9, 0, 0],
      [-0.4, 0, 0],
      [-0.55, 0, 0],
      [-0.9, 0, 0],
    ]),
    makeQuatTrack('rightArm', [0, 0.14, 0.42, 0.8], [
      [-0.5, 0, -0.2],
      [0.55, 0, -0.3],
      [-2.25, 0, -0.35],
      [-0.5, 0, -0.2],
    ]),
    makeQuatTrack('rightForearm', [0, 0.14, 0.42, 0.8], [
      [-0.9, 0, 0],
      [-0.4, 0, 0],
      [-0.55, 0, 0],
      [-0.9, 0, 0],
    ]),
    makeQuatTrack('leftLeg', [0, 0.14, 0.42, 0.8], [
      [-0.15, 0, 0],
      [-0.65, 0, 0],
      [-1.05, 0, 0.12],
      [-0.15, 0, 0],
    ]),
    makeQuatTrack('leftShin', [0, 0.14, 0.42, 0.8], [
      [0.22, 0, 0],
      [1.1, 0, 0],
      [1.45, 0, 0],
      [0.22, 0, 0],
    ]),
    makeQuatTrack('rightLeg', [0, 0.14, 0.42, 0.8], [
      [0.12, 0, 0],
      [-0.55, 0, 0],
      [0.32, 0, -0.12],
      [0.12, 0, 0],
    ]),
    makeQuatTrack('rightShin', [0, 0.14, 0.42, 0.8], [
      [0.2, 0, 0],
      [0.98, 0, 0],
      [0.85, 0, 0],
      [0.2, 0, 0],
    ]),
  ]);

  // 5. ATTACK — Snappy boxing 1-2 jab-cross with full shoulder twist & elbow snap
  const attack = new THREE.AnimationClip('Attack', 0.72, [
    makePosTrack('rootBody', [0, 0.14, 0.34, 0.56, 0.72], [
      [0, HIP_Y - 0.04, 0],
      [0, HIP_Y - 0.08, -0.1],
      [0, HIP_Y + 0.04, 0.28],
      [0, HIP_Y - 0.02, 0.08],
      [0, HIP_Y - 0.04, 0],
    ]),
    makeQuatTrack('rootBody', [0, 0.72], [
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('head', [0, 0.72], [
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('torso', [0, 0.14, 0.34, 0.56, 0.72], [
      [0.08, 0.18, 0],
      [0.06, -0.68, 0.06],
      [0.26, 0.74, -0.1],
      [0.12, 0.25, 0],
      [0.08, 0.18, 0],
    ]),
    makeQuatTrack('rightArm', [0, 0.14, 0.34, 0.56, 0.72], [
      [-0.65, -0.2, -0.2],
      [0.25, -0.4, -0.55],
      [-1.65, 0.26, -0.05],
      [-0.95, 0, -0.18],
      [-0.65, -0.2, -0.2],
    ]),
    makeQuatTrack('rightForearm', [0, 0.14, 0.34, 0.56, 0.72], [
      [-1.2, 0, 0],
      [-1.65, 0, 0],
      [-0.08, 0, 0],
      [-0.85, 0, 0],
      [-1.2, 0, 0],
    ]),
    makeQuatTrack('leftArm', [0, 0.14, 0.34, 0.56, 0.72], [
      [-0.52, 0.22, 0.22],
      [-1.48, -0.15, 0.1],
      [0.52, 0.22, 0.48],
      [-0.42, 0.18, 0.24],
      [-0.52, 0.22, 0.22],
    ]),
    makeQuatTrack('leftForearm', [0, 0.14, 0.34, 0.56, 0.72], [
      [-1.08, 0, 0],
      [-0.18, 0, 0],
      [-1.35, 0, 0],
      [-1.0, 0, 0],
      [-1.08, 0, 0],
    ]),
    makeQuatTrack('leftLeg', [0, 0.34, 0.72], [
      [-0.22, 0, 0.08],
      [-0.52, 0, 0.1],
      [-0.22, 0, 0.08],
    ]),
    makeQuatTrack('leftShin', [0, 0.34, 0.72], [
      [0.3, 0, 0],
      [0.52, 0, 0],
      [0.3, 0, 0],
    ]),
    makeQuatTrack('rightLeg', [0, 0.34, 0.72], [
      [0.14, 0, -0.08],
      [0.55, 0, -0.1],
      [0.14, 0, -0.08],
    ]),
    makeQuatTrack('rightShin', [0, 0.34, 0.72], [
      [0.22, 0, 0],
      [0.24, 0, 0],
      [0.22, 0, 0],
    ]),
  ]);

  // 6. KICK — Chambered-knee whip roundhouse kick with full leg extension
  const kick = new THREE.AnimationClip('Kick', 0.8, [
    makePosTrack('rootBody', [0, 0.18, 0.42, 0.64, 0.8], [
      [0, HIP_Y - 0.04, 0],
      [0, HIP_Y - 0.06, -0.08],
      [0, HIP_Y + 0.22, 0.24],
      [0, HIP_Y + 0.02, 0.06],
      [0, HIP_Y - 0.04, 0],
    ]),
    makeQuatTrack('rootBody', [0, 0.8], [
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('head', [0, 0.8], [
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('torso', [0, 0.18, 0.42, 0.64, 0.8], [
      [0.08, 0.14, 0],
      [0.14, 0.48, 0.12],
      [-0.38, -0.62, -0.26],
      [-0.08, -0.12, -0.06],
      [0.08, 0.14, 0],
    ]),
    makeQuatTrack('rightLeg', [0, 0.18, 0.42, 0.64, 0.8], [
      [0.12, 0, -0.06],
      [-0.85, 0.1, -0.22],
      [-1.72, 0.24, -0.26],
      [-0.55, 0, -0.1],
      [0.12, 0, -0.06],
    ]),
    makeQuatTrack('rightShin', [0, 0.18, 0.42, 0.64, 0.8], [
      [0.22, 0, 0],
      [1.45, 0, 0],
      [0.06, 0, 0],
      [0.85, 0, 0],
      [0.22, 0, 0],
    ]),
    makeQuatTrack('leftLeg', [0, 0.42, 0.8], [
      [-0.2, 0, 0.06],
      [0.14, 0, 0.14],
      [-0.2, 0, 0.06],
    ]),
    makeQuatTrack('leftShin', [0, 0.42, 0.8], [
      [0.28, 0, 0],
      [0.16, 0, 0],
      [0.28, 0, 0],
    ]),
    makeQuatTrack('leftArm', [0, 0.42, 0.8], [
      [-0.55, 0.2, 0.2],
      [0.58, 0.2, 0.62],
      [-0.55, 0.2, 0.2],
    ]),
    makeQuatTrack('rightArm', [0, 0.42, 0.8], [
      [-0.65, -0.2, -0.2],
      [-0.45, -0.25, -0.78],
      [-0.65, -0.2, -0.2],
    ]),
  ]);

  // 7. LASER EYES — Iconic AI power stance: arms flung wide, head locks on & sweeps, eyes flare blazing!
  const laserEyes = new THREE.AnimationClip('LaserEyes', 1.15, [
    makePosTrack('rootBody', [0, 0.28, 0.48, 0.92, 1.15], [
      [0, HIP_Y - 0.04, 0],
      [0, HIP_Y - 0.12, -0.12],
      [0, HIP_Y + 0.14, 0.14],
      [0, HIP_Y + 0.12, 0.12],
      [0, HIP_Y - 0.04, 0],
    ]),
    makeQuatTrack('rootBody', [0, 1.15], [
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('torso', [0, 0.28, 0.48, 0.92, 1.15], [
      [0.06, 0, 0],
      [0.26, 0, 0],
      [-0.22, 0, 0],
      [-0.18, 0, 0],
      [0.06, 0, 0],
    ]),
    makeQuatTrack('head', [0, 0.28, 0.48, 0.7, 0.92, 1.15], [
      [0, 0, 0],
      [0.28, 0, 0],
      [0.08, -0.14, 0],
      [0.12, 0.14, 0],
      [0.06, 0, 0],
      [0, 0, 0],
    ]),
    makeScaleTrack('eyeGlow', [0, 0.28, 0.48, 0.92, 1.15], [
      [1.0, 1.0, 1.0],
      [1.45, 1.65, 1.4],
      [1.75, 2.0, 1.8],
      [1.65, 1.85, 1.7],
      [1.0, 1.0, 1.0],
    ]),
    makeQuatTrack('leftArm', [0, 0.28, 0.48, 0.92, 1.15], [
      [-0.5, 0.2, 0.22],
      [-0.85, 0.45, 0.12],
      [0.35, -0.25, 1.18],
      [0.32, -0.22, 1.12],
      [-0.5, 0.2, 0.22],
    ]),
    makeQuatTrack('leftForearm', [0, 0.28, 0.48, 0.92, 1.15], [
      [-1.0, 0, 0],
      [-1.4, 0, 0],
      [-0.22, 0, 0],
      [-0.25, 0, 0],
      [-1.0, 0, 0],
    ]),
    makeQuatTrack('rightArm', [0, 0.28, 0.48, 0.92, 1.15], [
      [-0.5, -0.2, -0.22],
      [-0.85, -0.45, -0.12],
      [0.35, 0.25, -1.18],
      [0.32, 0.22, -1.12],
      [-0.5, -0.2, -0.22],
    ]),
    makeQuatTrack('rightForearm', [0, 0.28, 0.48, 0.92, 1.15], [
      [-1.0, 0, 0],
      [-1.4, 0, 0],
      [-0.22, 0, 0],
      [-0.25, 0, 0],
      [-1.0, 0, 0],
    ]),
    makeQuatTrack('leftLeg', [0, 0.28, 0.48, 1.15], [
      [-0.2, 0, 0.08],
      [-0.45, 0, 0.18],
      [-0.18, 0, 0.22],
      [-0.2, 0, 0.08],
    ]),
    makeQuatTrack('leftShin', [0, 0.28, 0.48, 1.15], [
      [0.28, 0, 0],
      [0.75, 0, 0],
      [0.24, 0, 0],
      [0.28, 0, 0],
    ]),
    makeQuatTrack('rightLeg', [0, 0.28, 0.48, 1.15], [
      [0.14, 0, -0.08],
      [-0.42, 0, -0.18],
      [0.18, 0, -0.22],
      [0.14, 0, -0.08],
    ]),
    makeQuatTrack('rightShin', [0, 0.28, 0.48, 1.15], [
      [0.22, 0, 0],
      [0.72, 0, 0],
      [0.24, 0, 0],
      [0.22, 0, 0],
    ]),
    makeQuatTrack('backAccent', [0, 0.28, 0.48, 0.92, 1.15], [
      [0.18, 0, 0],
      [0.42, 0, 0],
      [1.05, 0, 0.12],
      [0.95, 0, -0.12],
      [0.18, 0, 0],
    ]),
  ]);

  // 8. GUARD — Tight X-forearms block with bent knees
  const guard = new THREE.AnimationClip('Guard', 0.85, [
    makePosTrack('rootBody', [0, 0.425, 0.85], [
      [0, HIP_Y - 0.14, -0.08],
      [0, HIP_Y - 0.18, -0.1],
      [0, HIP_Y - 0.14, -0.08],
    ]),
    makeQuatTrack('rootBody', [0, 0.85], [
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('head', [0, 0.85], [
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('torso', [0, 0.425, 0.85], [
      [0.22, 0, 0],
      [0.26, 0, 0],
      [0.22, 0, 0],
    ]),
    makeQuatTrack('leftArm', [0, 0.425, 0.85], [
      [-1.05, 0.52, -0.12],
      [-1.1, 0.56, -0.14],
      [-1.05, 0.52, -0.12],
    ]),
    makeQuatTrack('leftForearm', [0, 0.425, 0.85], [
      [-1.45, 0, -0.35],
      [-1.5, 0, -0.38],
      [-1.45, 0, -0.35],
    ]),
    makeQuatTrack('rightArm', [0, 0.425, 0.85], [
      [-1.05, -0.52, 0.12],
      [-1.1, -0.56, 0.14],
      [-1.05, -0.52, 0.12],
    ]),
    makeQuatTrack('rightForearm', [0, 0.425, 0.85], [
      [-1.45, 0, 0.35],
      [-1.5, 0, 0.38],
      [-1.45, 0, 0.35],
    ]),
    makeQuatTrack('leftLeg', [0, 0.85], [
      [-0.42, 0, 0.18],
      [-0.42, 0, 0.18],
    ]),
    makeQuatTrack('leftShin', [0, 0.85], [
      [0.68, 0, 0],
      [0.68, 0, 0],
    ]),
    makeQuatTrack('rightLeg', [0, 0.85], [
      [-0.36, 0, -0.18],
      [-0.36, 0, -0.18],
    ]),
    makeQuatTrack('rightShin', [0, 0.85], [
      [0.62, 0, 0],
      [0.62, 0, 0],
    ]),
  ]);

  // 9. HURT — Expressive stumble-back recoil with head snap & arm flail
  const hurt = new THREE.AnimationClip('Hurt', 0.56, [
    makePosTrack('rootBody', [0, 0.16, 0.38, 0.56], [
      [0, HIP_Y - 0.04, 0],
      [0, HIP_Y - 0.1, -0.28],
      [0, HIP_Y - 0.06, -0.14],
      [0, HIP_Y - 0.04, 0],
    ]),
    makeQuatTrack('rootBody', [0, 0.56], [
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('torso', [0, 0.16, 0.38, 0.56], [
      [0, 0, 0],
      [-0.52, -0.22, 0.18],
      [-0.24, 0.14, -0.1],
      [0, 0, 0],
    ]),
    makeQuatTrack('head', [0, 0.16, 0.56], [
      [0, 0, 0],
      [-0.58, 0.24, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('leftArm', [0, 0.16, 0.56], [
      [-0.6, 0, 0.2],
      [-0.2, 0, 1.15],
      [-0.6, 0, 0.2],
    ]),
    makeQuatTrack('leftForearm', [0, 0.16, 0.56], [
      [-0.9, 0, 0],
      [-0.3, 0, 0],
      [-0.9, 0, 0],
    ]),
    makeQuatTrack('rightArm', [0, 0.16, 0.56], [
      [-0.6, 0, -0.2],
      [-0.2, 0, -1.15],
      [-0.6, 0, -0.2],
    ]),
    makeQuatTrack('rightForearm', [0, 0.16, 0.56], [
      [-0.9, 0, 0],
      [-0.3, 0, 0],
      [-0.9, 0, 0],
    ]),
    makeQuatTrack('leftLeg', [0, 0.16, 0.56], [
      [-0.18, 0, 0],
      [-0.48, 0, 0.12],
      [-0.18, 0, 0],
    ]),
    makeQuatTrack('leftShin', [0, 0.16, 0.56], [
      [0.25, 0, 0],
      [0.65, 0, 0],
      [0.25, 0, 0],
    ]),
  ]);

  // 10. FALL — Dramatic airborne launch & flat mat collapse with limp limbs
  const fall = new THREE.AnimationClip('Fall', 0.72, [
    makePosTrack('rootBody', [0, 0.22, 0.52, 0.72], [
      [0, HIP_Y, 0],
      [0, HIP_Y + 0.24, -0.28],
      [0, 0.22, -0.62],
      [0, 0.2, -0.66],
    ]),
    makeQuatTrack('rootBody', [0, 0.22, 0.52, 0.72], [
      [0, 0, 0],
      [-0.62, 0, 0.08],
      [-1.52, 0, 0.12],
      [-1.56, 0, 0.12],
    ]),
    makeQuatTrack('leftArm', [0, 0.52, 0.72], [
      [-0.5, 0, 0.2],
      [-0.2, 0, 1.28],
      [-0.12, 0, 1.38],
    ]),
    makeQuatTrack('leftForearm', [0, 0.52, 0.72], [
      [-0.8, 0, 0],
      [-0.25, 0, 0],
      [-0.18, 0, 0],
    ]),
    makeQuatTrack('rightArm', [0, 0.52, 0.72], [
      [-0.5, 0, -0.2],
      [-0.2, 0, -1.28],
      [-0.12, 0, -1.38],
    ]),
    makeQuatTrack('rightForearm', [0, 0.52, 0.72], [
      [-0.8, 0, 0],
      [-0.25, 0, 0],
      [-0.18, 0, 0],
    ]),
    makeQuatTrack('leftLeg', [0, 0.52, 0.72], [
      [0, 0, 0],
      [0.16, 0, 0.28],
      [0.1, 0, 0.34],
    ]),
    makeQuatTrack('leftShin', [0, 0.52, 0.72], [
      [0.2, 0, 0],
      [0.52, 0, 0],
      [0.28, 0, 0],
    ]),
    makeQuatTrack('rightLeg', [0, 0.52, 0.72], [
      [0, 0, 0],
      [0.22, 0, -0.24],
      [0.14, 0, -0.28],
    ]),
    makeQuatTrack('rightShin', [0, 0.52, 0.72], [
      [0.2, 0, 0],
      [0.44, 0, 0],
      [0.22, 0, 0],
    ]),
  ]);

  // 11. VICTORY — Triumphant fist-pump leaps & glowing eyes
  const victory = new THREE.AnimationClip('Victory', 1.15, [
    makePosTrack('rootBody', [0, 0.24, 0.5, 0.78, 1.0, 1.15], [
      [0, HIP_Y, 0],
      [0, HIP_Y + 0.38, 0],
      [0, HIP_Y - 0.06, 0],
      [0, HIP_Y + 0.44, 0],
      [0, HIP_Y - 0.04, 0],
      [0, HIP_Y, 0],
    ]),
    makeQuatTrack('rootBody', [0, 1.15], [
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('head', [0, 1.15], [
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeScaleTrack('eyeGlow', [0, 0.35, 0.78, 1.15], [
      [1.0, 1.0, 1.0],
      [1.45, 1.55, 1.4],
      [1.55, 1.65, 1.5],
      [1.0, 1.0, 1.0],
    ]),
    makeQuatTrack('leftArm', [0, 0.24, 0.56, 0.82, 1.15], [
      [-0.6, 0, 0.2],
      [-2.75, 0, 0.38],
      [-2.15, 0, 0.26],
      [-2.88, 0, 0.44],
      [-2.45, 0, 0.3],
    ]),
    makeQuatTrack('leftForearm', [0, 0.24, 0.82, 1.15], [
      [-0.9, 0, 0],
      [-0.28, 0, 0],
      [-0.22, 0, 0],
      [-0.45, 0, 0],
    ]),
    makeQuatTrack('rightArm', [0, 0.24, 0.56, 0.82, 1.15], [
      [-0.6, 0, -0.2],
      [-2.75, 0, -0.38],
      [-2.15, 0, -0.26],
      [-2.88, 0, -0.44],
      [-2.45, 0, -0.3],
    ]),
    makeQuatTrack('rightForearm', [0, 0.24, 0.82, 1.15], [
      [-0.9, 0, 0],
      [-0.28, 0, 0],
      [-0.22, 0, 0],
      [-0.45, 0, 0],
    ]),
    makeQuatTrack('torso', [0, 0.28, 0.8, 1.15], [
      [0, 0, 0],
      [-0.14, 0.18, 0],
      [-0.18, -0.18, 0],
      [0, 0, 0],
    ]),
  ]);

  // 12. DANCE — Fluid hip-hop / cyber groove with knee dips, alternating elbow pumps & glowing eye pulse!
  const dance = new THREE.AnimationClip('Dance', 0.96, [
    makePosTrack('rootBody', [0, 0.24, 0.48, 0.72, 0.96], [
      [0, HIP_Y - 0.08, 0],
      [0.11, HIP_Y + 0.08, 0],
      [0, HIP_Y - 0.1, 0],
      [-0.11, HIP_Y + 0.08, 0],
      [0, HIP_Y - 0.08, 0],
    ]),
    makeQuatTrack('rootBody', [0, 0.96], [
      [0, 0, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('torso', [0, 0.24, 0.48, 0.72, 0.96], [
      [0.08, 0, 0],
      [0.04, 0.28, -0.16],
      [0.1, 0, 0],
      [0.04, -0.28, 0.16],
      [0.08, 0, 0],
    ]),
    makeQuatTrack('head', [0, 0.24, 0.48, 0.72, 0.96], [
      [0.06, 0, 0],
      [-0.08, -0.22, 0.12],
      [0.08, 0, 0],
      [-0.08, 0.22, -0.12],
      [0.06, 0, 0],
    ]),
    makeScaleTrack('eyeGlow', [0, 0.24, 0.48, 0.72, 0.96], [
      [1.0, 1.0, 1.0],
      [1.24, 1.3, 1.18],
      [1.0, 1.0, 1.0],
      [1.24, 1.3, 1.18],
      [1.0, 1.0, 1.0],
    ]),
    makeQuatTrack('leftArm', [0, 0.24, 0.48, 0.72, 0.96], [
      [-0.65, 0.2, 0.34],
      [-1.95, 0.1, 0.56],
      [-0.55, 0.2, 0.28],
      [-0.95, 0.1, 0.85],
      [-0.65, 0.2, 0.34],
    ]),
    makeQuatTrack('leftForearm', [0, 0.24, 0.48, 0.72, 0.96], [
      [-1.15, 0, 0.18],
      [-0.45, 0, 0.1],
      [-1.25, 0, 0.2],
      [-0.95, 0, 0.22],
      [-1.15, 0, 0.18],
    ]),
    makeQuatTrack('rightArm', [0, 0.24, 0.48, 0.72, 0.96], [
      [-0.65, -0.2, -0.34],
      [-0.95, -0.1, -0.85],
      [-0.55, -0.2, -0.28],
      [-1.95, -0.1, -0.56],
      [-0.65, -0.2, -0.34],
    ]),
    makeQuatTrack('rightForearm', [0, 0.24, 0.48, 0.72, 0.96], [
      [-1.15, 0, -0.18],
      [-0.95, 0, -0.22],
      [-1.25, 0, -0.2],
      [-0.45, 0, -0.1],
      [-1.15, 0, -0.18],
    ]),
    makeQuatTrack('leftLeg', [0, 0.24, 0.48, 0.72, 0.96], [
      [-0.36, 0, 0.1],
      [-0.1, 0, 0.04],
      [-0.42, 0, 0.12],
      [-0.12, 0, 0.04],
      [-0.36, 0, 0.1],
    ]),
    makeQuatTrack('leftShin', [0, 0.24, 0.48, 0.72, 0.96], [
      [0.62, 0, 0],
      [0.16, 0, 0],
      [0.7, 0, 0],
      [0.2, 0, 0],
      [0.62, 0, 0],
    ]),
    makeQuatTrack('rightLeg', [0, 0.24, 0.48, 0.72, 0.96], [
      [-0.36, 0, -0.1],
      [-0.12, 0, -0.04],
      [-0.42, 0, -0.12],
      [-0.1, 0, -0.04],
      [-0.36, 0, -0.1],
    ]),
    makeQuatTrack('rightShin', [0, 0.24, 0.48, 0.72, 0.96], [
      [0.62, 0, 0],
      [0.2, 0, 0],
      [0.7, 0, 0],
      [0.16, 0, 0],
      [0.62, 0, 0],
    ]),
    makeQuatTrack('backAccent', [0, 0.24, 0.48, 0.72, 0.96], [
      [0.22, 0, 0],
      [0.34, 0, 0.24],
      [0.2, 0, 0],
      [0.34, 0, -0.24],
      [0.22, 0, 0],
    ]),
  ]);

  return [idle, walk, run, jump, attack, kick, laserEyes, guard, hurt, fall, victory, dance];
}

// ============================================================================
// BUILD MULTI-JOINT ARTICULATED AI FIGHTER RIGS (Grounded y=0, Facing +Z)
// Includes real elbow joints, knee joints, eyeGlow laser emitters, and dynamic back accents!
// ============================================================================
function buildLimbRigBase() {
  const scene = new THREE.Group();
  const rootBody = new THREE.Group();
  rootBody.name = 'rootBody';
  rootBody.position.set(0, 0.88, 0);
  scene.add(rootBody);

  const torso = new THREE.Group();
  torso.name = 'torso';
  rootBody.add(torso);

  const backAccent = new THREE.Group();
  backAccent.name = 'backAccent';
  backAccent.position.set(0, 0.54, -0.26);
  torso.add(backAccent);

  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 0.72, 0);
  torso.add(head);

  const eyeGlow = new THREE.Group();
  eyeGlow.name = 'eyeGlow';
  eyeGlow.position.set(0, 0.28, 0.235);
  head.add(eyeGlow);

  const leftArm = new THREE.Group();
  leftArm.name = 'leftArm';
  leftArm.position.set(0.46, 0.56, 0);
  torso.add(leftArm);

  const leftForearm = new THREE.Group();
  leftForearm.name = 'leftForearm';
  leftForearm.position.set(0, -0.3, 0);
  leftArm.add(leftForearm);

  const rightArm = new THREE.Group();
  rightArm.name = 'rightArm';
  rightArm.position.set(-0.46, 0.56, 0);
  torso.add(rightArm);

  const rightForearm = new THREE.Group();
  rightForearm.name = 'rightForearm';
  rightForearm.position.set(0, -0.3, 0);
  rightArm.add(rightForearm);

  const leftLeg = new THREE.Group();
  leftLeg.name = 'leftLeg';
  leftLeg.position.set(0.2, 0, 0);
  rootBody.add(leftLeg);

  const leftShin = new THREE.Group();
  leftShin.name = 'leftShin';
  leftShin.position.set(0, -0.42, 0);
  leftLeg.add(leftShin);

  const rightLeg = new THREE.Group();
  rightLeg.name = 'rightLeg';
  rightLeg.position.set(-0.2, 0, 0);
  rootBody.add(rightLeg);

  const rightShin = new THREE.Group();
  rightShin.name = 'rightShin';
  rightShin.position.set(0, -0.42, 0);
  rightLeg.add(rightShin);

  return {
    scene,
    rootBody,
    torso,
    backAccent,
    head,
    eyeGlow,
    leftArm,
    leftForearm,
    rightArm,
    rightForearm,
    leftLeg,
    leftShin,
    rightLeg,
    rightShin,
  };
}

function buildCyberMech(): ProceduralFighterAsset {
  const {
    scene,
    torso,
    backAccent,
    head,
    eyeGlow,
    leftArm,
    leftForearm,
    rightArm,
    rightForearm,
    leftLeg,
    leftShin,
    rightLeg,
    rightShin,
  } = buildLimbRigBase();

  const titaniumMat = new THREE.MeshPhysicalMaterial({
    color: '#cbd5e1',
    metalness: 0.88,
    roughness: 0.18,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
  });
  const cobaltArmorMat = new THREE.MeshPhysicalMaterial({
    color: '#0284c7',
    metalness: 0.74,
    roughness: 0.24,
    clearcoat: 0.85,
  });
  const darkJointMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.4,
    roughness: 0.68,
  });
  const neonCyanMat = new THREE.MeshStandardMaterial({
    color: '#e0f2fe',
    emissive: '#06b6d4',
    emissiveIntensity: 2.2,
    roughness: 0.1,
    metalness: 0.1,
  });
  const laserEyeHaloMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // Torso: armored chestplate, waist joint, glowing arc reactor core, dynamic jetpack thrusters
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.22, 16), darkJointMat);
  waist.position.y = 0.08;
  torso.add(waist);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.11, 0.38), cobaltArmorMat);
  belt.position.y = 0.04;
  torso.add(belt);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.48, 0.42), titaniumMat);
  chest.position.y = 0.42;
  torso.add(chest);

  const chestBevel = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.46), cobaltArmorMat);
  chestBevel.position.set(0, 0.44, 0.02);
  torso.add(chestBevel);

  const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.028, 12, 24), titaniumMat);
  coreRing.position.set(0, 0.45, 0.255);
  torso.add(coreRing);

  const coreGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.04, 20), neonCyanMat);
  coreGlow.rotation.x = Math.PI / 2;
  coreGlow.position.set(0, 0.45, 0.245);
  torso.add(coreGlow);

  // Back twin jetpack thrusters + exhaust glow cones
  for (const sx of [-0.18, 0.18]) {
    const pack = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.36, 14), darkJointMat);
    pack.position.set(sx, -0.08, -0.02);
    backAccent.add(pack);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.08, 14), neonCyanMat);
    nozzle.position.set(sx, -0.28, -0.02);
    backAccent.add(nozzle);
  }

  // Head: sleek cyber helmet, dark visor housing, blazing twin laser eyes + halo
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.12, 12), darkJointMat);
  neck.position.y = 0.03;
  head.add(neck);

  const helm = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.4, 0.44), titaniumMat);
  helm.position.y = 0.26;
  head.add(helm);

  const helmCrest = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.48), cobaltArmorMat);
  helmCrest.position.set(0, 0.48, -0.01);
  head.add(helmCrest);

  const visorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.15, 0.12), darkJointMat);
  visorFrame.position.set(0, 0.28, 0.19);
  head.add(visorFrame);

  // Twin Glowing Laser Eyes + Additive Eye Flares inside eyeGlow
  const visorBar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.045, 0.04), neonCyanMat);
  eyeGlow.add(visorBar);
  for (const sx of [-0.11, 0.11]) {
    const laserLens = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), neonCyanMat);
    laserLens.position.set(sx, 0, 0.02);
    eyeGlow.add(laserLens);
    const flare = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), laserEyeHaloMat);
    flare.position.set(sx, 0, 0.03);
    eyeGlow.add(flare);
  }

  for (const sx of [-0.25, 0.25]) {
    const earPod = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.07, 14), cobaltArmorMat);
    earPod.rotation.z = Math.PI / 2;
    earPod.position.set(sx, 0.27, 0);
    head.add(earPod);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.024, 0.24, 8), titaniumMat);
    antenna.position.set(sx * 1.05, 0.44, -0.04);
    antenna.rotation.z = sx > 0 ? -0.18 : 0.18;
    head.add(antenna);
  }

  // Articulated Arms (upper arm + elbow joint + plasma gauntlet forearm)
  for (const [armGroup, forearmGroup, sign] of [
    [leftArm, leftForearm, 1],
    [rightArm, rightForearm, -1],
  ] as const) {
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 14), cobaltArmorMat);
    pauldron.scale.set(1.1, 0.9, 1.05);
    pauldron.position.set(sign * 0.05, 0.04, 0);
    armGroup.add(pauldron);

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.088, 0.28, 12), darkJointMat);
    upperArm.position.y = -0.15;
    armGroup.add(upperArm);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.092, 12, 10), cobaltArmorMat);
    forearmGroup.add(elbow);

    const gauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.28, 0.23), titaniumMat);
    gauntlet.position.set(0, -0.17, 0.02);
    forearmGroup.add(gauntlet);

    const knuckleStrip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.16), neonCyanMat);
    knuckleStrip.position.set(0, -0.33, 0.04);
    forearmGroup.add(knuckleStrip);
  }

  // Articulated Legs (thigh + knee joint + shin + heavy boot grounded at y = -0.88)
  for (const [legGroup, shinGroup] of [
    [leftLeg, leftShin],
    [rightLeg, rightShin],
  ] as const) {
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.108, 0.4, 12), darkJointMat);
    thigh.position.y = -0.21;
    legGroup.add(thigh);

    const knee = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.19), cobaltArmorMat);
    knee.position.set(0, 0.0, 0.05);
    shinGroup.add(knee);

    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.34, 0.22), titaniumMat);
    shin.position.set(0, -0.2, 0.01);
    shinGroup.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.38), cobaltArmorMat);
    boot.position.set(0, -0.38, 0.08);
    shinGroup.add(boot);
  }

  return { scene, animations: createArticulatedFighterClips() };
}

function buildShadowNinja(): ProceduralFighterAsset {
  const {
    scene,
    torso,
    backAccent,
    head,
    eyeGlow,
    leftArm,
    leftForearm,
    rightArm,
    rightForearm,
    leftLeg,
    leftShin,
    rightLeg,
    rightShin,
  } = buildLimbRigBase();

  const stealthSuitMat = new THREE.MeshStandardMaterial({
    color: '#1e1b4b',
    roughness: 0.82,
    metalness: 0.08,
  });
  const obsidianPlateMat = new THREE.MeshPhysicalMaterial({
    color: '#0f172a',
    roughness: 0.3,
    metalness: 0.68,
    clearcoat: 0.5,
  });
  const crimsonClothMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    roughness: 0.72,
    metalness: 0.06,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    metalness: 0.88,
    roughness: 0.2,
  });
  const glowEyeMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#f59e0b',
    emissiveIntensity: 2.35,
    roughness: 0.1,
  });
  const laserEyeHaloMat = new THREE.MeshBasicMaterial({
    color: '#facc15',
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // Torso: shinobi tunic, crimson belt sash, armored vest, diagonal katana on back
  const tunic = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.24, 0.56, 16), stealthSuitMat);
  tunic.scale.set(1.15, 1, 0.78);
  tunic.position.y = 0.34;
  torso.add(tunic);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.36), obsidianPlateMat);
  vest.position.y = 0.42;
  torso.add(vest);

  const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.29, 0.14, 16), crimsonClothMat);
  sash.scale.set(1.14, 1, 0.82);
  sash.position.y = 0.12;
  torso.add(sash);

  const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), goldTrimMat);
  buckle.scale.set(1.1, 1.1, 0.5);
  buckle.position.set(0, 0.12, 0.24);
  torso.add(buckle);

  // Flowing crimson neck scarf + articulated fluttering scarf tail
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.07, 10, 20), crimsonClothMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.65;
  torso.add(scarf);

  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, 0.04), crimsonClothMat);
  scarfTail.position.set(0.1, -0.22, -0.02);
  backAccent.add(scarfTail);

  // Katana sheath + golden tsuba hilt strapped across back
  const katanaGroup = new THREE.Group();
  katanaGroup.position.set(0, 0.46, -0.24);
  katanaGroup.rotation.z = -0.68;
  const sheath = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.026, 0.96, 10), obsidianPlateMat);
  katanaGroup.add(sheath);
  const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.025, 12), goldTrimMat);
  tsuba.position.y = 0.5;
  katanaGroup.add(tsuba);
  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.24, 10), crimsonClothMat);
  hilt.position.y = 0.63;
  katanaGroup.add(hilt);
  torso.add(katanaGroup);

  // Head: hooded ninja cowl, crimson headband with twin tails, blazing twin laser eyes!
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.245, 20, 18), stealthSuitMat);
  hood.scale.set(0.98, 1.04, 1.02);
  hood.position.y = 0.26;
  head.add(hood);

  const eyeSlit = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.12), obsidianPlateMat);
  eyeSlit.position.set(0, 0.28, 0.19);
  head.add(eyeSlit);

  for (const sx of [-0.08, 0.08]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.042, 0.045), glowEyeMat);
    eye.position.set(sx, 0, 0.015);
    eye.rotation.z = sx > 0 ? 0.18 : -0.18;
    eyeGlow.add(eye);
    const flare = new THREE.Mesh(new THREE.SphereGeometry(0.078, 10, 8), laserEyeHaloMat);
    flare.position.set(sx, 0, 0.03);
    eyeGlow.add(flare);
  }

  const headband = new THREE.Mesh(new THREE.TorusGeometry(0.242, 0.042, 10, 24), crimsonClothMat);
  headband.rotation.x = Math.PI / 2;
  headband.position.y = 0.37;
  head.add(headband);

  const crestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.04), goldTrimMat);
  crestPlate.position.set(0, 0.37, 0.255);
  head.add(crestPlate);

  for (const [dx, rz] of [
    [-0.06, -0.22],
    [0.06, 0.22],
  ] as const) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.022), crimsonClothMat);
    tail.position.set(dx, 0.24, -0.32);
    tail.rotation.x = 0.45;
    tail.rotation.z = rz;
    head.add(tail);
  }

  // Articulated Arms (shoulder guard, upper sleeve, elbow, golden shinobi bracer & fist)
  for (const [armGroup, forearmGroup, sign] of [
    [leftArm, leftForearm, 1],
    [rightArm, rightForearm, -1],
  ] as const) {
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.24), obsidianPlateMat);
    guard.position.set(sign * 0.04, 0.05, 0);
    guard.rotation.z = -sign * 0.28;
    armGroup.add(guard);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.082, 0.28, 12), stealthSuitMat);
    upper.position.y = -0.15;
    armGroup.add(upper);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.084, 12, 10), obsidianPlateMat);
    forearmGroup.add(elbow);

    const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.086, 0.24, 12), goldTrimMat);
    bracer.position.y = -0.14;
    forearmGroup.add(bracer);

    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), obsidianPlateMat);
    fist.position.y = -0.31;
    forearmGroup.add(fist);
  }

  // Articulated Legs (thigh, knee wrap, crimson shin wrap, agile tabi boots)
  for (const [legGroup, shinGroup] of [
    [leftLeg, leftShin],
    [rightLeg, rightShin],
  ] as const) {
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.4, 12), stealthSuitMat);
    thigh.position.y = -0.21;
    legGroup.add(thigh);

    const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), obsidianPlateMat);
    shinGroup.add(kneePad);

    const shinWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.088, 0.34, 12), crimsonClothMat);
    shinWrap.position.y = -0.19;
    shinGroup.add(shinWrap);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.34), obsidianPlateMat);
    boot.position.set(0, -0.38, 0.06);
    shinGroup.add(boot);
  }

  return { scene, animations: createArticulatedFighterClips() };
}

function buildDragonKnight(): ProceduralFighterAsset {
  const {
    scene,
    torso,
    backAccent,
    head,
    eyeGlow,
    leftArm,
    leftForearm,
    rightArm,
    rightForearm,
    leftLeg,
    leftShin,
    rightLeg,
    rightShin,
  } = buildLimbRigBase();

  const crimsonPlateMat = new THREE.MeshPhysicalMaterial({
    color: '#b91c1c',
    metalness: 0.78,
    roughness: 0.2,
    clearcoat: 0.88,
    clearcoatRoughness: 0.12,
  });
  const royalGoldMat = new THREE.MeshPhysicalMaterial({
    color: '#f59e0b',
    metalness: 0.92,
    roughness: 0.18,
    clearcoat: 0.55,
  });
  const chainmailMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    metalness: 0.55,
    roughness: 0.65,
  });
  const capeMat = new THREE.MeshStandardMaterial({
    color: '#7f1d1d',
    roughness: 0.8,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });
  const rubyGlowMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#ef4444',
    emissiveIntensity: 2.35,
    roughness: 0.1,
  });
  const laserEyeHaloMat = new THREE.MeshBasicMaterial({
    color: '#ef4444',
    transparent: true,
    opacity: 0.76,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // Torso: sculpted breastplate, golden dragon emblem, articulated billowing royal cape
  const abdomen = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.23, 0.24, 16), chainmailMat);
  abdomen.position.y = 0.1;
  torso.add(abdomen);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.12, 0.4), royalGoldMat);
  belt.position.y = 0.05;
  torso.add(belt);

  const cuirass = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.48, 0.44), crimsonPlateMat);
  cuirass.position.y = 0.43;
  torso.add(cuirass);

  const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.47), royalGoldMat);
  goldTrim.position.set(0, 0.45, 0.01);
  torso.add(goldTrim);

  const chestGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), rubyGlowMat);
  chestGem.scale.set(0.95, 1.25, 0.5);
  chestGem.position.set(0, 0.46, 0.26);
  torso.add(chestGem);

  // Articulated flowing cape attached to backAccent
  const cape = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.94, 0.04), capeMat);
  cape.position.set(0, -0.44, -0.02);
  backAccent.add(cape);

  // Head: Dragon-horned great helm with golden crown brow & blazing twin ruby laser eyes!
  const helmBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.42, 16), crimsonPlateMat);
  helmBase.position.y = 0.26;
  head.add(helmBase);

  const helmDome = new THREE.Mesh(new THREE.SphereGeometry(0.225, 16, 14), crimsonPlateMat);
  helmDome.position.y = 0.44;
  head.add(helmDome);

  const visorBand = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.12), chainmailMat);
  visorBand.position.set(0, 0.29, 0.2);
  head.add(visorBand);

  const visorSlit = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.044, 0.04), rubyGlowMat);
  visorSlit.position.set(0, 0.01, 0.018);
  eyeGlow.add(visorSlit);
  for (const sx of [-0.085, 0.085]) {
    const eyeOrb = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), rubyGlowMat);
    eyeOrb.position.set(sx, 0.01, 0.025);
    eyeGlow.add(eyeOrb);
    const flare = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), laserEyeHaloMat);
    flare.position.set(sx, 0.01, 0.035);
    eyeGlow.add(flare);
  }

  const crownCrest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.34), royalGoldMat);
  crownCrest.position.set(0, 0.56, -0.02);
  head.add(crownCrest);

  // Swept golden dragon horns
  for (const sx of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.36, 10), royalGoldMat);
    horn.position.set(sx * 0.24, 0.52, -0.02);
    horn.rotation.z = -sx * 0.62;
    horn.rotation.x = -0.25;
    head.add(horn);
  }

  // Articulated Arms: winged golden pauldrons, elbow joints, crimson armored gauntlets
  for (const [armGroup, forearmGroup, sign] of [
    [leftArm, leftForearm, 1],
    [rightArm, rightForearm, -1],
  ] as const) {
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 14), royalGoldMat);
    pauldron.scale.set(1.2, 0.85, 1.05);
    pauldron.position.set(sign * 0.07, 0.06, 0);
    armGroup.add(pauldron);

    const wingSpike = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.26, 8), crimsonPlateMat);
    wingSpike.position.set(sign * 0.22, 0.16, -0.02);
    wingSpike.rotation.z = -sign * 0.72;
    armGroup.add(wingSpike);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.092, 0.28, 12), chainmailMat);
    upper.position.y = -0.15;
    armGroup.add(upper);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), royalGoldMat);
    forearmGroup.add(elbow);

    const gauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.27, 0.22), crimsonPlateMat);
    gauntlet.position.y = -0.16;
    forearmGroup.add(gauntlet);

    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.14, 0.2), royalGoldMat);
    fist.position.set(0, -0.32, 0.02);
    forearmGroup.add(fist);
  }

  // Articulated Legs: armored cuisses, golden knee guards, greaves & heavy sabatons
  for (const [legGroup, shinGroup] of [
    [leftLeg, leftShin],
    [rightLeg, rightShin],
  ] as const) {
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.112, 0.4, 12), chainmailMat);
    thigh.position.y = -0.21;
    legGroup.add(thigh);

    const knee = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), royalGoldMat);
    knee.position.set(0, 0.0, 0.08);
    shinGroup.add(knee);

    const greave = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.34, 0.22), crimsonPlateMat);
    greave.position.y = -0.2;
    shinGroup.add(greave);

    const sabaton = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.38), royalGoldMat);
    sabaton.position.set(0, -0.38, 0.08);
    shinGroup.add(sabaton);
  }

  return { scene, animations: createArticulatedFighterClips() };
}

export function buildProceduralFighterAsset(key: ProceduralFighterKey): ProceduralFighterAsset {
  if (key === 'cyber_bot') return buildCyberMech();
  if (key === 'shadow_ninja') return buildShadowNinja();
  return buildDragonKnight();
}
