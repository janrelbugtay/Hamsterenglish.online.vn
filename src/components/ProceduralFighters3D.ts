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
// PROCEDURAL ANIMATION CLIPS FOR STATIC HAMSTER GLBs (Silver & Golden Hamster)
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
// ARTICULATED BIPEDAL FIGHTER ANIMATION CLIPS (Cyber Mech, Shadow Ninja, Dragon Knight)
// Nodes: rootBody, torso, head, leftArm, rightArm, leftLeg, rightLeg
// ============================================================================
function createArticulatedFighterClips(): THREE.AnimationClip[] {
  const HIP_Y = 0.86;

  // 1. IDLE — Ready martial-arts combat stance
  const idle = new THREE.AnimationClip('Idle', 1.5, [
    makePosTrack('rootBody', [0, 0.75, 1.5], [
      [0, HIP_Y, 0],
      [0, HIP_Y + 0.045, 0],
      [0, HIP_Y, 0],
    ]),
    makeQuatTrack('torso', [0, 0.75, 1.5], [
      [0.06, 0.14, 0],
      [0.02, 0.06, 0],
      [0.06, 0.14, 0],
    ]),
    makeQuatTrack('head', [0, 0.75, 1.5], [
      [-0.04, -0.1, 0],
      [-0.01, -0.04, 0],
      [-0.04, -0.1, 0],
    ]),
    makeQuatTrack('leftArm', [0, 0.75, 1.5], [
      [-0.85, 0.28, 0.26],
      [-0.72, 0.22, 0.22],
      [-0.85, 0.28, 0.26],
    ]),
    makeQuatTrack('rightArm', [0, 0.75, 1.5], [
      [-1.02, -0.24, -0.22],
      [-0.88, -0.18, -0.18],
      [-1.02, -0.24, -0.22],
    ]),
    makeQuatTrack('leftLeg', [0, 0.75, 1.5], [
      [-0.1, 0.08, 0.06],
      [-0.05, 0.06, 0.05],
      [-0.1, 0.08, 0.06],
    ]),
    makeQuatTrack('rightLeg', [0, 0.75, 1.5], [
      [0.12, -0.08, -0.06],
      [0.07, -0.06, -0.05],
      [0.12, -0.08, -0.06],
    ]),
  ]);

  // 2. WALK
  const walk = new THREE.AnimationClip('Walk', 0.8, [
    makePosTrack('rootBody', [0, 0.2, 0.4, 0.6, 0.8], [
      [0, HIP_Y, 0],
      [0, HIP_Y + 0.06, 0],
      [0, HIP_Y, 0],
      [0, HIP_Y + 0.06, 0],
      [0, HIP_Y, 0],
    ]),
    makeQuatTrack('torso', [0, 0.4, 0.8], [
      [0.12, 0.1, 0],
      [0.12, -0.1, 0],
      [0.12, 0.1, 0],
    ]),
    makeQuatTrack('leftLeg', [0, 0.4, 0.8], [
      [-0.45, 0, 0],
      [0.45, 0, 0],
      [-0.45, 0, 0],
    ]),
    makeQuatTrack('rightLeg', [0, 0.4, 0.8], [
      [0.45, 0, 0],
      [-0.45, 0, 0],
      [0.45, 0, 0],
    ]),
    makeQuatTrack('leftArm', [0, 0.4, 0.8], [
      [0.35, 0, 0.14],
      [-0.55, 0, 0.14],
      [0.35, 0, 0.14],
    ]),
    makeQuatTrack('rightArm', [0, 0.4, 0.8], [
      [-0.55, 0, -0.14],
      [0.35, 0, -0.14],
      [-0.55, 0, -0.14],
    ]),
  ]);

  // 3. RUN — High-energy combat dash
  const run = new THREE.AnimationClip('Run', 0.44, [
    makePosTrack('rootBody', [0, 0.11, 0.22, 0.33, 0.44], [
      [0, HIP_Y - 0.04, 0],
      [0, HIP_Y + 0.1, 0],
      [0, HIP_Y - 0.04, 0],
      [0, HIP_Y + 0.1, 0],
      [0, HIP_Y - 0.04, 0],
    ]),
    makeQuatTrack('torso', [0, 0.22, 0.44], [
      [0.32, 0.16, 0],
      [0.32, -0.16, 0],
      [0.32, 0.16, 0],
    ]),
    makeQuatTrack('head', [0, 0.22, 0.44], [
      [-0.22, 0, 0],
      [-0.22, 0, 0],
      [-0.22, 0, 0],
    ]),
    makeQuatTrack('leftLeg', [0, 0.22, 0.44], [
      [-0.78, 0, 0],
      [0.72, 0, 0],
      [-0.78, 0, 0],
    ]),
    makeQuatTrack('rightLeg', [0, 0.22, 0.44], [
      [0.72, 0, 0],
      [-0.78, 0, 0],
      [0.72, 0, 0],
    ]),
    makeQuatTrack('leftArm', [0, 0.22, 0.44], [
      [0.65, 0, 0.2],
      [-0.95, 0, 0.2],
      [0.65, 0, 0.2],
    ]),
    makeQuatTrack('rightArm', [0, 0.22, 0.44], [
      [-0.95, 0, -0.2],
      [0.65, 0, -0.2],
      [-0.95, 0, -0.2],
    ]),
  ]);

  // 4. JUMP
  const jump = new THREE.AnimationClip('Jump', 0.85, [
    makePosTrack('rootBody', [0, 0.16, 0.44, 0.72, 0.85], [
      [0, HIP_Y, 0],
      [0, HIP_Y - 0.16, 0],
      [0, HIP_Y + 0.56, 0.08],
      [0, HIP_Y - 0.1, 0],
      [0, HIP_Y, 0],
    ]),
    makeQuatTrack('leftArm', [0, 0.16, 0.44, 0.85], [
      [-0.7, 0, 0.2],
      [0.45, 0, 0.3],
      [-2.1, 0, 0.35],
      [-0.7, 0, 0.2],
    ]),
    makeQuatTrack('rightArm', [0, 0.16, 0.44, 0.85], [
      [-0.7, 0, -0.2],
      [0.45, 0, -0.3],
      [-2.1, 0, -0.35],
      [-0.7, 0, -0.2],
    ]),
    makeQuatTrack('leftLeg', [0, 0.44, 0.85], [
      [0, 0, 0],
      [-0.75, 0, 0.12],
      [0, 0, 0],
    ]),
    makeQuatTrack('rightLeg', [0, 0.44, 0.85], [
      [0, 0, 0],
      [0.35, 0, -0.12],
      [0, 0, 0],
    ]),
  ]);

  // 5. ATTACK — Snappy 1-2 power punch combo
  const attack = new THREE.AnimationClip('Attack', 0.76, [
    makePosTrack('rootBody', [0, 0.18, 0.38, 0.6, 0.76], [
      [0, HIP_Y, 0],
      [0, HIP_Y - 0.04, -0.08],
      [0, HIP_Y + 0.04, 0.24],
      [0, HIP_Y, 0.08],
      [0, HIP_Y, 0],
    ]),
    makeQuatTrack('torso', [0, 0.18, 0.38, 0.6, 0.76], [
      [0.06, 0.15, 0],
      [0.04, -0.58, 0],
      [0.24, 0.66, -0.06],
      [0.12, 0.22, 0],
      [0.06, 0.15, 0],
    ]),
    makeQuatTrack('rightArm', [0, 0.18, 0.38, 0.6, 0.76], [
      [-0.95, -0.2, -0.2],
      [-0.45, -0.35, -0.45],
      [-1.65, 0.24, -0.06],
      [-1.1, 0, -0.18],
      [-0.95, -0.2, -0.2],
    ]),
    makeQuatTrack('leftArm', [0, 0.18, 0.38, 0.6, 0.76], [
      [-0.85, 0.22, 0.22],
      [-1.55, -0.1, 0.1],
      [0.45, 0.2, 0.42],
      [-0.65, 0.18, 0.24],
      [-0.85, 0.22, 0.22],
    ]),
    makeQuatTrack('leftLeg', [0, 0.38, 0.76], [
      [-0.1, 0, 0.06],
      [-0.36, 0, 0.08],
      [-0.1, 0, 0.06],
    ]),
    makeQuatTrack('rightLeg', [0, 0.38, 0.76], [
      [0.12, 0, -0.06],
      [0.42, 0, -0.08],
      [0.12, 0, -0.06],
    ]),
  ]);

  // 6. KICK — High soaring martial-arts strike kick
  const kick = new THREE.AnimationClip('Kick', 0.84, [
    makePosTrack('rootBody', [0, 0.2, 0.44, 0.68, 0.84], [
      [0, HIP_Y, 0],
      [0, HIP_Y - 0.05, -0.06],
      [0, HIP_Y + 0.18, 0.2],
      [0, HIP_Y + 0.02, 0.05],
      [0, HIP_Y, 0],
    ]),
    makeQuatTrack('torso', [0, 0.2, 0.44, 0.68, 0.84], [
      [0.06, 0.12, 0],
      [0.12, 0.4, 0.08],
      [-0.34, -0.52, -0.22],
      [-0.08, -0.1, -0.05],
      [0.06, 0.12, 0],
    ]),
    makeQuatTrack('rightLeg', [0, 0.2, 0.44, 0.68, 0.84], [
      [0.1, 0, -0.06],
      [0.35, 0, -0.1],
      [-1.58, 0.18, -0.22],
      [-0.4, 0, -0.08],
      [0.1, 0, -0.06],
    ]),
    makeQuatTrack('leftLeg', [0, 0.44, 0.84], [
      [-0.08, 0, 0.06],
      [0.18, 0, 0.12],
      [-0.08, 0, 0.06],
    ]),
    makeQuatTrack('leftArm', [0, 0.44, 0.84], [
      [-0.85, 0.2, 0.2],
      [0.52, 0.2, 0.55],
      [-0.85, 0.2, 0.2],
    ]),
    makeQuatTrack('rightArm', [0, 0.44, 0.84], [
      [-0.95, -0.2, -0.2],
      [-0.35, -0.25, -0.68],
      [-0.95, -0.2, -0.2],
    ]),
  ]);

  // 7. GUARD — Crossed forearms defensive brace
  const guard = new THREE.AnimationClip('Guard', 0.9, [
    makePosTrack('rootBody', [0, 0.45, 0.9], [
      [0, HIP_Y - 0.1, -0.06],
      [0, HIP_Y - 0.13, -0.08],
      [0, HIP_Y - 0.1, -0.06],
    ]),
    makeQuatTrack('torso', [0, 0.45, 0.9], [
      [0.18, 0, 0],
      [0.22, 0, 0],
      [0.18, 0, 0],
    ]),
    makeQuatTrack('leftArm', [0, 0.45, 0.9], [
      [-1.35, 0.65, -0.2],
      [-1.4, 0.68, -0.22],
      [-1.35, 0.65, -0.2],
    ]),
    makeQuatTrack('rightArm', [0, 0.45, 0.9], [
      [-1.35, -0.65, 0.2],
      [-1.4, -0.68, 0.22],
      [-1.35, -0.65, 0.2],
    ]),
    makeQuatTrack('leftLeg', [0, 0.9], [
      [-0.24, 0, 0.16],
      [-0.24, 0, 0.16],
    ]),
    makeQuatTrack('rightLeg', [0, 0.9], [
      [0.24, 0, -0.16],
      [0.24, 0, -0.16],
    ]),
  ]);

  // 8. HURT — Knockback impact recoil
  const hurt = new THREE.AnimationClip('Hurt', 0.56, [
    makePosTrack('rootBody', [0, 0.16, 0.38, 0.56], [
      [0, HIP_Y, 0],
      [0, HIP_Y - 0.04, -0.24],
      [0, HIP_Y - 0.02, -0.12],
      [0, HIP_Y, 0],
    ]),
    makeQuatTrack('torso', [0, 0.16, 0.38, 0.56], [
      [0, 0, 0],
      [-0.46, -0.2, 0.14],
      [-0.22, 0.12, -0.08],
      [0, 0, 0],
    ]),
    makeQuatTrack('head', [0, 0.16, 0.56], [
      [0, 0, 0],
      [-0.48, 0.18, 0],
      [0, 0, 0],
    ]),
    makeQuatTrack('leftArm', [0, 0.16, 0.56], [
      [-0.8, 0, 0.2],
      [-0.3, 0, 0.95],
      [-0.8, 0, 0.2],
    ]),
    makeQuatTrack('rightArm', [0, 0.16, 0.56], [
      [-0.8, 0, -0.2],
      [-0.3, 0, -0.95],
      [-0.8, 0, -0.2],
    ]),
  ]);

  // 9. FALL — Dramatic K.O. backwards collapse flat onto the mat
  const fall = new THREE.AnimationClip('Fall', 0.72, [
    makePosTrack('rootBody', [0, 0.22, 0.52, 0.72], [
      [0, HIP_Y, 0],
      [0, HIP_Y + 0.18, -0.26],
      [0, 0.22, -0.58],
      [0, 0.2, -0.62],
    ]),
    makeQuatTrack('rootBody', [0, 0.22, 0.52, 0.72], [
      [0, 0, 0],
      [-0.58, 0, 0.08],
      [-1.52, 0, 0.12],
      [-1.56, 0, 0.12],
    ]),
    makeQuatTrack('leftArm', [0, 0.52, 0.72], [
      [-0.6, 0, 0.2],
      [-0.25, 0, 1.15],
      [-0.15, 0, 1.25],
    ]),
    makeQuatTrack('rightArm', [0, 0.52, 0.72], [
      [-0.6, 0, -0.2],
      [-0.25, 0, -1.15],
      [-0.15, 0, -1.25],
    ]),
    makeQuatTrack('leftLeg', [0, 0.52, 0.72], [
      [0, 0, 0],
      [0.14, 0, 0.26],
      [0.1, 0, 0.3],
    ]),
    makeQuatTrack('rightLeg', [0, 0.52, 0.72], [
      [0, 0, 0],
      [0.18, 0, -0.22],
      [0.12, 0, -0.26],
    ]),
  ]);

  // 10. VICTORY — Triumphant fist-pump celebration
  const victory = new THREE.AnimationClip('Victory', 1.2, [
    makePosTrack('rootBody', [0, 0.26, 0.52, 0.82, 1.05, 1.2], [
      [0, HIP_Y, 0],
      [0, HIP_Y + 0.36, 0],
      [0, HIP_Y, 0],
      [0, HIP_Y + 0.42, 0],
      [0, HIP_Y, 0],
      [0, HIP_Y, 0],
    ]),
    makeQuatTrack('leftArm', [0, 0.26, 0.6, 0.85, 1.2], [
      [-0.8, 0, 0.2],
      [-2.75, 0, 0.36],
      [-2.2, 0, 0.25],
      [-2.85, 0, 0.42],
      [-2.5, 0, 0.3],
    ]),
    makeQuatTrack('rightArm', [0, 0.26, 0.6, 0.85, 1.2], [
      [-0.8, 0, -0.2],
      [-2.75, 0, -0.36],
      [-2.2, 0, -0.25],
      [-2.85, 0, -0.42],
      [-2.5, 0, -0.3],
    ]),
    makeQuatTrack('torso', [0, 0.3, 0.85, 1.2], [
      [0, 0, 0],
      [-0.14, 0.16, 0],
      [-0.18, -0.16, 0],
      [0, 0, 0],
    ]),
  ]);

  // 11. DANCE — Energetic martial groove
  const dance = new THREE.AnimationClip('Dance', 1.0, [
    makePosTrack('rootBody', [0, 0.25, 0.5, 0.75, 1.0], [
      [0, HIP_Y, 0],
      [0.08, HIP_Y + 0.1, 0],
      [0, HIP_Y - 0.04, 0],
      [-0.08, HIP_Y + 0.1, 0],
      [0, HIP_Y, 0],
    ]),
    makeQuatTrack('torso', [0, 0.25, 0.5, 0.75, 1.0], [
      [0, 0, 0],
      [0.06, 0.24, -0.14],
      [0, 0, 0],
      [0.06, -0.24, 0.14],
      [0, 0, 0],
    ]),
    makeQuatTrack('leftArm', [0, 0.25, 0.5, 0.75, 1.0], [
      [-1.1, 0, 0.3],
      [-2.2, 0, 0.5],
      [-0.9, 0, 0.2],
      [-1.4, 0, 0.7],
      [-1.1, 0, 0.3],
    ]),
    makeQuatTrack('rightArm', [0, 0.25, 0.5, 0.75, 1.0], [
      [-1.1, 0, -0.3],
      [-1.4, 0, -0.7],
      [-0.9, 0, -0.2],
      [-2.2, 0, -0.5],
      [-1.1, 0, -0.3],
    ]),
  ]);

  return [idle, walk, run, jump, attack, kick, guard, hurt, fall, victory, dance];
}

// ============================================================================
// BUILD COMPOSITE ARTICULATED 3D FIGHTER RIGS (Grounded y=0, Facing +Z)
// ============================================================================
function buildLimbRigBase() {
  const scene = new THREE.Group();
  const rootBody = new THREE.Group();
  rootBody.name = 'rootBody';
  rootBody.position.set(0, 0.86, 0);
  scene.add(rootBody);

  const torso = new THREE.Group();
  torso.name = 'torso';
  rootBody.add(torso);

  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 0.72, 0);
  torso.add(head);

  const leftArm = new THREE.Group();
  leftArm.name = 'leftArm';
  leftArm.position.set(0.45, 0.56, 0);
  torso.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.name = 'rightArm';
  rightArm.position.set(-0.45, 0.56, 0);
  torso.add(rightArm);

  const leftLeg = new THREE.Group();
  leftLeg.name = 'leftLeg';
  leftLeg.position.set(0.2, 0, 0);
  rootBody.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.name = 'rightLeg';
  rightLeg.position.set(-0.2, 0, 0);
  rootBody.add(rightLeg);

  return { scene, rootBody, torso, head, leftArm, rightArm, leftLeg, rightLeg };
}

function buildCyberMech(): ProceduralFighterAsset {
  const { scene, torso, head, leftArm, rightArm, leftLeg, rightLeg } = buildLimbRigBase();

  const titaniumMat = new THREE.MeshPhysicalMaterial({
    color: '#cbd5e1',
    metalness: 0.86,
    roughness: 0.2,
    clearcoat: 0.65,
    clearcoatRoughness: 0.16,
  });
  const cobaltArmorMat = new THREE.MeshPhysicalMaterial({
    color: '#0284c7',
    metalness: 0.72,
    roughness: 0.26,
    clearcoat: 0.8,
  });
  const darkJointMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.35,
    roughness: 0.72,
  });
  const neonCyanMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#06b6d4',
    emissiveIntensity: 1.65,
    roughness: 0.15,
    metalness: 0.2,
  });

  // Torso: armored chestplate, waist joint, glowing arc reactor core, jetpack thrusters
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

  // Back twin jetpack thrusters
  for (const sx of [-0.17, 0.17]) {
    const pack = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.36, 14), darkJointMat);
    pack.position.set(sx, 0.44, -0.28);
    torso.add(pack);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.08, 14), neonCyanMat);
    nozzle.position.set(sx, 0.24, -0.28);
    torso.add(nozzle);
  }

  // Head: sleek cyber helmet, glowing visor, twin side antennae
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

  const visorGlow = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.095, 0.06), neonCyanMat);
  visorGlow.position.set(0, 0.28, 0.235);
  head.add(visorGlow);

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

  // Arms: armored pauldrons, biceps, plasma gauntlets, glowing knuckles
  for (const [armGroup, sign] of [
    [leftArm, 1],
    [rightArm, -1],
  ] as const) {
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 14), cobaltArmorMat);
    pauldron.scale.set(1.1, 0.9, 1.05);
    pauldron.position.set(sign * 0.05, 0.04, 0);
    armGroup.add(pauldron);

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.09, 0.28, 12), darkJointMat);
    upperArm.position.y = -0.16;
    armGroup.add(upperArm);

    const gauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.24), titaniumMat);
    gauntlet.position.set(0, -0.44, 0.03);
    armGroup.add(gauntlet);

    const knuckleStrip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.16), neonCyanMat);
    knuckleStrip.position.set(0, -0.6, 0.05);
    armGroup.add(knuckleStrip);
  }

  // Legs: thigh armor, knee caps, heavy mech boots grounded at y = -0.86
  for (const legGroup of [leftLeg, rightLeg]) {
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.11, 0.36, 12), darkJointMat);
    thigh.position.y = -0.2;
    legGroup.add(thigh);

    const knee = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.19), cobaltArmorMat);
    knee.position.set(0, -0.4, 0.05);
    legGroup.add(knee);

    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.32, 0.22), titaniumMat);
    shin.position.set(0, -0.6, 0.01);
    legGroup.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.38), cobaltArmorMat);
    boot.position.set(0, -0.78, 0.08);
    legGroup.add(boot);
  }

  return { scene, animations: createArticulatedFighterClips() };
}

function buildShadowNinja(): ProceduralFighterAsset {
  const { scene, torso, head, leftArm, rightArm, leftLeg, rightLeg } = buildLimbRigBase();

  const stealthSuitMat = new THREE.MeshStandardMaterial({
    color: '#1e1b4b',
    roughness: 0.82,
    metalness: 0.08,
  });
  const obsidianPlateMat = new THREE.MeshPhysicalMaterial({
    color: '#0f172a',
    roughness: 0.32,
    metalness: 0.65,
    clearcoat: 0.45,
  });
  const crimsonClothMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    roughness: 0.75,
    metalness: 0.05,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    metalness: 0.88,
    roughness: 0.2,
  });
  const glowEyeMat = new THREE.MeshStandardMaterial({
    color: '#fde047',
    emissive: '#f59e0b',
    emissiveIntensity: 1.8,
    roughness: 0.15,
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

  // Flowing crimson neck scarf
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.07, 10, 20), crimsonClothMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.65;
  torso.add(scarf);

  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.04), crimsonClothMat);
  scarfTail.position.set(0.12, 0.48, -0.24);
  scarfTail.rotation.x = 0.32;
  scarfTail.rotation.z = 0.18;
  torso.add(scarfTail);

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

  // Head: hooded ninja cowl, crimson headband with twin tails, fierce glowing eyes
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.245, 20, 18), stealthSuitMat);
  hood.scale.set(0.98, 1.04, 1.02);
  hood.position.y = 0.26;
  head.add(hood);

  const eyeSlit = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.12), obsidianPlateMat);
  eyeSlit.position.set(0, 0.28, 0.19);
  head.add(eyeSlit);

  for (const sx of [-0.075, 0.075]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.038, 0.04), glowEyeMat);
    eye.position.set(sx, 0.28, 0.245);
    eye.rotation.z = sx > 0 ? 0.18 : -0.18;
    head.add(eye);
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

  // Arms: gold-edged shoulder guards, dark sleeves, golden shinobi bracers, fists
  for (const [armGroup, sign] of [
    [leftArm, 1],
    [rightArm, -1],
  ] as const) {
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.24), obsidianPlateMat);
    guard.position.set(sign * 0.04, 0.05, 0);
    guard.rotation.z = -sign * 0.28;
    armGroup.add(guard);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.082, 0.28, 12), stealthSuitMat);
    upper.position.y = -0.16;
    armGroup.add(upper);

    const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.088, 0.24, 12), goldTrimMat);
    bracer.position.y = -0.4;
    armGroup.add(bracer);

    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), obsidianPlateMat);
    fist.position.y = -0.57;
    armGroup.add(fist);
  }

  // Legs: stealth trousers, crimson shin wraps, agile tabi boots grounded at y = -0.86
  for (const legGroup of [leftLeg, rightLeg]) {
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.38, 12), stealthSuitMat);
    thigh.position.y = -0.2;
    legGroup.add(thigh);

    const shinWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.088, 0.32, 12), crimsonClothMat);
    shinWrap.position.y = -0.56;
    legGroup.add(shinWrap);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.34), obsidianPlateMat);
    boot.position.set(0, -0.78, 0.06);
    legGroup.add(boot);
  }

  return { scene, animations: createArticulatedFighterClips() };
}

function buildDragonKnight(): ProceduralFighterAsset {
  const { scene, torso, head, leftArm, rightArm, leftLeg, rightLeg } = buildLimbRigBase();

  const crimsonPlateMat = new THREE.MeshPhysicalMaterial({
    color: '#b91c1c',
    metalness: 0.76,
    roughness: 0.22,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });
  const royalGoldMat = new THREE.MeshPhysicalMaterial({
    color: '#f59e0b',
    metalness: 0.92,
    roughness: 0.18,
    clearcoat: 0.5,
  });
  const chainmailMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    metalness: 0.55,
    roughness: 0.68,
  });
  const capeMat = new THREE.MeshStandardMaterial({
    color: '#7f1d1d',
    roughness: 0.82,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const rubyGlowMat = new THREE.MeshStandardMaterial({
    color: '#fde047',
    emissive: '#ef4444',
    emissiveIntensity: 1.7,
    roughness: 0.12,
  });

  // Torso: sculpted breastplate, golden dragon emblem, royal cape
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

  // Royal cape hanging behind back
  const cape = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.92, 0.04), capeMat);
  cape.position.set(0, 0.18, -0.28);
  cape.rotation.x = 0.14;
  torso.add(cape);

  // Head: Dragon-horned great helm with golden crown brow & glowing ruby visor
  const helmBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.42, 16), crimsonPlateMat);
  helmBase.position.y = 0.26;
  head.add(helmBase);

  const helmDome = new THREE.Mesh(new THREE.SphereGeometry(0.225, 16, 14), crimsonPlateMat);
  helmDome.position.y = 0.44;
  head.add(helmDome);

  const visorBand = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.12), chainmailMat);
  visorBand.position.set(0, 0.29, 0.2);
  head.add(visorBand);

  const visorSlit = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.048, 0.05), rubyGlowMat);
  visorSlit.position.set(0, 0.29, 0.255);
  head.add(visorSlit);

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

  // Arms: winged golden pauldrons, crimson armored gauntlets
  for (const [armGroup, sign] of [
    [leftArm, 1],
    [rightArm, -1],
  ] as const) {
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 14), royalGoldMat);
    pauldron.scale.set(1.2, 0.85, 1.05);
    pauldron.position.set(sign * 0.07, 0.06, 0);
    armGroup.add(pauldron);

    const wingSpike = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.26, 8), crimsonPlateMat);
    wingSpike.position.set(sign * 0.22, 0.16, -0.02);
    wingSpike.rotation.z = -sign * 0.72;
    armGroup.add(wingSpike);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.092, 0.26, 12), chainmailMat);
    upper.position.y = -0.16;
    armGroup.add(upper);

    const gauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.22), crimsonPlateMat);
    gauntlet.position.y = -0.44;
    armGroup.add(gauntlet);

    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.14, 0.2), royalGoldMat);
    fist.position.set(0, -0.6, 0.02);
    armGroup.add(fist);
  }

  // Legs: armored cuisses, golden knee guards, heavy knight sabatons grounded at y = -0.86
  for (const legGroup of [leftLeg, rightLeg]) {
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.115, 0.36, 12), chainmailMat);
    thigh.position.y = -0.2;
    legGroup.add(thigh);

    const knee = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), royalGoldMat);
    knee.position.set(0, -0.4, 0.08);
    legGroup.add(knee);

    const greave = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.32, 0.22), crimsonPlateMat);
    greave.position.y = -0.6;
    legGroup.add(greave);

    const sabaton = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.38), royalGoldMat);
    sabaton.position.set(0, -0.78, 0.08);
    legGroup.add(sabaton);
  }

  return { scene, animations: createArticulatedFighterClips() };
}

export function buildProceduralFighterAsset(key: ProceduralFighterKey): ProceduralFighterAsset {
  if (key === 'cyber_bot') return buildCyberMech();
  if (key === 'shadow_ninja') return buildShadowNinja();
  return buildDragonKnight();
}
