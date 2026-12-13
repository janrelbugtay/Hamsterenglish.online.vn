import * as THREE from 'three';

export type ClassroomPropKind = 'book' | 'bag' | 'pen' | 'pencil' | 'chair' | 'table';

export const CLASSROOM_PROP_KINDS: ClassroomPropKind[] = [
  'book',
  'bag',
  'pen',
  'pencil',
  'chair',
  'table',
];

export const CLASSROOM_PROP_LABELS: Record<ClassroomPropKind, { hit: string; ko: string; color: string }> = {
  book: { hit: 'FLYING TEXTBOOK!', ko: 'TEXTBOOK K.O.!', color: '#ef4444' },
  bag: { hit: 'BACKPACK SMASH!', ko: 'BACKPACK K.O.!', color: '#3b82f6' },
  pen: { hit: 'BALLPOINT PEN DART!', ko: 'PEN STRIKE K.O.!', color: '#0ea5e9' },
  pencil: { hit: 'GIANT PENCIL LAUNCH!', ko: 'PENCIL K.O.!', color: '#facc15' },
  chair: { hit: 'FLYING CHAIR CRASH!', ko: 'CHAIR SMASH K.O.!', color: '#f97316' },
  table: { hit: 'DESK TABLE SLAM!', ko: 'TABLE CRUSH K.O.!', color: '#d97706' },
};

export interface ClassroomPropRig {
  group: THREE.Group;
  props: Record<ClassroomPropKind, THREE.Group>;
  trailRing: THREE.Mesh;
  trailMat: THREE.MeshBasicMaterial;
  setActiveProp: (kind: ClassroomPropKind | null) => void;
  dispose: () => void;
}

/**
 * Builds 6 composite multi-part procedural 3D classroom props (Book, Bag, Pen, Pencil, Chair, Table)
 * with varied PBR roughness/metalness so Mia, Annie, and Mike can hurl them across the arena.
 */
export function createClassroomPropRig(): ClassroomPropRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const group = new THREE.Group();
  group.visible = false;

  // Shared aerodynamic motion glow halo around thrown classroom objects
  const trailGeo = trackGeo(new THREE.TorusGeometry(0.46, 0.045, 8, 24));
  const trailMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const trailRing = new THREE.Mesh(trailGeo, trailMat);
  group.add(trailRing);

  // -------------------------------------------------------------------------
  // 1. HARDCOVER TEXTBOOK (6 parts: spine, 2 covers, page block, gold trim, ribbon)
  // -------------------------------------------------------------------------
  const book = new THREE.Group();
  const bookCoverMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.52, metalness: 0.08 })
  );
  const bookPageMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#fef9c3', roughness: 0.88, metalness: 0.0 })
  );
  const bookGoldMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.22, metalness: 0.85 })
  );
  const coverGeo = trackGeo(new THREE.BoxGeometry(0.62, 0.055, 0.82));
  const frontCover = new THREE.Mesh(coverGeo, bookCoverMat);
  frontCover.position.y = 0.09;
  const backCover = new THREE.Mesh(coverGeo, bookCoverMat);
  backCover.position.y = -0.09;
  const spineGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.23, 0.82));
  const spine = new THREE.Mesh(spineGeo, bookCoverMat);
  spine.position.x = -0.29;
  const pagesGeo = trackGeo(new THREE.BoxGeometry(0.54, 0.14, 0.76));
  const pages = new THREE.Mesh(pagesGeo, bookPageMat);
  pages.position.x = 0.02;
  const goldBandGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.02, 0.16));
  const goldBand = new THREE.Mesh(goldBandGeo, bookGoldMat);
  goldBand.position.set(0.02, 0.125, -0.14);
  const ribbonGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.02, 0.28));
  const ribbon = new THREE.Mesh(ribbonGeo, bookGoldMat);
  ribbon.position.set(0.08, 0.0, 0.46);
  book.add(frontCover, backCover, spine, pages, goldBand, ribbon);
  book.scale.setScalar(1.15);

  // -------------------------------------------------------------------------
  // 2. SCHOOL BACKPACK / BAG (8 parts: main body, top cap, front pocket, zipper, handle, 2 straps, badge)
  // -------------------------------------------------------------------------
  const bag = new THREE.Group();
  const bagBodyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.76, metalness: 0.05 })
  );
  const bagPocketMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.72, metalness: 0.05 })
  );
  const bagTrimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35, metalness: 0.25 })
  );
  const bagMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.22, metalness: 0.9 })
  );
  const bagStrapMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.85, metalness: 0.05 })
  );
  const bagMainGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.72, 0.32));
  const bagMain = new THREE.Mesh(bagMainGeo, bagBodyMat);
  const bagTopGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.56, 12));
  const bagTop = new THREE.Mesh(bagTopGeo, bagBodyMat);
  bagTop.rotation.z = Math.PI / 2;
  bagTop.position.y = 0.35;
  const bagPocketGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.34, 0.14));
  const bagPocket = new THREE.Mesh(bagPocketGeo, bagPocketMat);
  bagPocket.position.set(0, -0.14, 0.2);
  const zipperGeo = trackGeo(new THREE.BoxGeometry(0.44, 0.04, 0.03));
  const zipper = new THREE.Mesh(zipperGeo, bagMetalMat);
  zipper.position.set(0, 0.01, 0.27);
  const badgeGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.1, 0.02));
  const badge = new THREE.Mesh(badgeGeo, bagTrimMat);
  badge.position.set(0, 0.2, 0.17);
  const handleGeo = trackGeo(new THREE.TorusGeometry(0.11, 0.028, 8, 16, Math.PI));
  const handle = new THREE.Mesh(handleGeo, bagStrapMat);
  handle.position.set(0, 0.48, 0);
  const strapGeo = trackGeo(new THREE.BoxGeometry(0.09, 0.62, 0.06));
  const leftStrap = new THREE.Mesh(strapGeo, bagStrapMat);
  leftStrap.position.set(-0.17, 0.0, -0.19);
  const rightStrap = new THREE.Mesh(strapGeo, bagStrapMat);
  rightStrap.position.set(0.17, 0.0, -0.19);
  bag.add(bagMain, bagTop, bagPocket, zipper, badge, handle, leftStrap, rightStrap);
  bag.scale.setScalar(1.1);

  // -------------------------------------------------------------------------
  // 3. CLICK BALLPOINT PEN (6 parts: glossy barrel, rubber grip, metal cone, tip, chrome clip, clicker)
  // -------------------------------------------------------------------------
  const pen = new THREE.Group();
  const penBodyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.18, metalness: 0.3 })
  );
  const penGripMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.9, metalness: 0.05 })
  );
  const penChromeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.15, metalness: 0.95 })
  );
  const penBarrelGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.88, 14));
  const penBarrel = new THREE.Mesh(penBarrelGeo, penBodyMat);
  penBarrel.rotation.z = -Math.PI / 2;
  const penGripGeo = trackGeo(new THREE.CylinderGeometry(0.076, 0.074, 0.26, 14));
  const penGrip = new THREE.Mesh(penGripGeo, penGripMat);
  penGrip.rotation.z = -Math.PI / 2;
  penGrip.position.x = 0.22;
  const penConeGeo = trackGeo(new THREE.ConeGeometry(0.068, 0.24, 14));
  const penCone = new THREE.Mesh(penConeGeo, penChromeMat);
  penCone.rotation.z = -Math.PI / 2;
  penCone.position.x = 0.56;
  const penRingGeo = trackGeo(new THREE.CylinderGeometry(0.076, 0.076, 0.05, 14));
  const penRing = new THREE.Mesh(penRingGeo, penChromeMat);
  penRing.rotation.z = -Math.PI / 2;
  penRing.position.x = 0.06;
  const penClickGeo = trackGeo(new THREE.CylinderGeometry(0.044, 0.048, 0.14, 12));
  const penClick = new THREE.Mesh(penClickGeo, penChromeMat);
  penClick.rotation.z = -Math.PI / 2;
  penClick.position.x = -0.5;
  const penClipGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.025, 0.04));
  const penClip = new THREE.Mesh(penClipGeo, penChromeMat);
  penClip.position.set(-0.24, 0.085, 0);
  pen.add(penBarrel, penGrip, penCone, penRing, penClick, penClip);
  pen.scale.setScalar(1.38);

  // -------------------------------------------------------------------------
  // 4. CLASSIC YELLOW #2 PENCIL (5 parts: hexagonal shaft, wood cone, graphite tip, brass ferrule, pink eraser)
  // -------------------------------------------------------------------------
  const pencil = new THREE.Group();
  const pencilBodyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.36, metalness: 0.1 })
  );
  const pencilWoodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.82, metalness: 0.0 })
  );
  const pencilLeadMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55, metalness: 0.35 })
  );
  const pencilFerruleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.22, metalness: 0.9 })
  );
  const pencilEraserMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#f472b6', roughness: 0.88, metalness: 0.0 })
  );
  const pencilShaftGeo = trackGeo(new THREE.CylinderGeometry(0.066, 0.066, 0.92, 6));
  const pencilShaft = new THREE.Mesh(pencilShaftGeo, pencilBodyMat);
  pencilShaft.rotation.z = -Math.PI / 2;
  const pencilWoodGeo = trackGeo(new THREE.ConeGeometry(0.066, 0.22, 12));
  const pencilWood = new THREE.Mesh(pencilWoodGeo, pencilWoodMat);
  pencilWood.rotation.z = -Math.PI / 2;
  pencilWood.position.x = 0.57;
  const pencilLeadGeo = trackGeo(new THREE.ConeGeometry(0.026, 0.09, 10));
  const pencilLead = new THREE.Mesh(pencilLeadGeo, pencilLeadMat);
  pencilLead.rotation.z = -Math.PI / 2;
  pencilLead.position.x = 0.66;
  const ferruleGeo = trackGeo(new THREE.CylinderGeometry(0.071, 0.071, 0.12, 14));
  const ferrule = new THREE.Mesh(ferruleGeo, pencilFerruleMat);
  ferrule.rotation.z = -Math.PI / 2;
  ferrule.position.x = -0.5;
  const eraserGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.12, 14));
  const eraser = new THREE.Mesh(eraserGeo, pencilEraserMat);
  eraser.rotation.z = -Math.PI / 2;
  eraser.position.x = -0.61;
  pencil.add(pencilShaft, pencilWood, pencilLead, ferrule, eraser);
  pencil.scale.setScalar(1.36);

  // -------------------------------------------------------------------------
  // 5. CLASSROOM STUDENT CHAIR (8 parts: wood seat, backrest, 2 back posts, 4 chrome legs)
  // -------------------------------------------------------------------------
  const chair = new THREE.Group();
  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.56, metalness: 0.06 })
  );
  const steelFrameMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.26, metalness: 0.86 })
  );
  const seatGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.06, 0.54));
  const seat = new THREE.Mesh(seatGeo, woodMat);
  const backGeo = trackGeo(new THREE.BoxGeometry(0.54, 0.34, 0.055));
  const back = new THREE.Mesh(backGeo, woodMat);
  back.position.set(0, 0.38, -0.25);
  const postGeo = trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.52, 8));
  const leftPost = new THREE.Mesh(postGeo, steelFrameMat);
  leftPost.position.set(-0.22, 0.24, -0.24);
  const rightPost = new THREE.Mesh(postGeo, steelFrameMat);
  rightPost.position.set(0.22, 0.24, -0.24);
  const legGeo = trackGeo(new THREE.CylinderGeometry(0.025, 0.022, 0.54, 8));
  const legOffsets: Array<[number, number]> = [
    [-0.23, -0.22],
    [0.23, -0.22],
    [-0.23, 0.22],
    [0.23, 0.22],
  ];
  legOffsets.forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, steelFrameMat);
    leg.position.set(lx, -0.28, lz);
    chair.add(leg);
  });
  chair.add(seat, back, leftPost, rightPost);
  chair.scale.setScalar(1.12);

  // -------------------------------------------------------------------------
  // 6. CLASSROOM STUDENT DESK / TABLE (7 parts: laminated top, metal cubby box, 4 steel legs, crossbar)
  // -------------------------------------------------------------------------
  const table = new THREE.Group();
  const deskTopMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.45, metalness: 0.08 })
  );
  const deskCubbyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.52, metalness: 0.65 })
  );
  const topGeo = trackGeo(new THREE.BoxGeometry(0.96, 0.075, 0.64));
  const top = new THREE.Mesh(topGeo, deskTopMat);
  top.position.y = 0.28;
  const cubbyGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.16, 0.48));
  const cubby = new THREE.Mesh(cubbyGeo, deskCubbyMat);
  cubby.position.y = 0.16;
  const deskLegGeo = trackGeo(new THREE.CylinderGeometry(0.03, 0.028, 0.72, 8));
  const deskLegOffsets: Array<[number, number]> = [
    [-0.41, -0.25],
    [0.41, -0.25],
    [-0.41, 0.25],
    [0.41, 0.25],
  ];
  deskLegOffsets.forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(deskLegGeo, steelFrameMat);
    leg.position.set(lx, -0.1, lz);
    table.add(leg);
  });
  const crossbarGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.82, 8));
  const crossbar = new THREE.Mesh(crossbarGeo, steelFrameMat);
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.set(0, -0.26, -0.25);
  table.add(top, cubby, crossbar);
  table.scale.setScalar(1.02);

  const props: Record<ClassroomPropKind, THREE.Group> = {
    book,
    bag,
    pen,
    pencil,
    chair,
    table,
  };

  CLASSROOM_PROP_KINDS.forEach((k) => {
    props[k].visible = false;
    group.add(props[k]);
  });

  const setActiveProp = (kind: ClassroomPropKind | null) => {
    group.visible = kind !== null;
    CLASSROOM_PROP_KINDS.forEach((k) => {
      props[k].visible = k === kind;
    });
    if (kind) {
      trailMat.color.set(CLASSROOM_PROP_LABELS[kind].color);
    }
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return { group, props, trailRing, trailMat, setActiveProp, dispose };
}

// ============================================================================
// DRAGON BALL KAMEHAMEHA 3D CHARGE ORB & PLASMA BEAM RIG (FOR FINN)
// ============================================================================
export interface KamehamehaRig {
  group: THREE.Group;
  chargeGroup: THREE.Group;
  beamGroup: THREE.Group;
  updateCharge: (originX: number, originY: number, progress: number, elapsed: number) => void;
  updateBeam: (
    originX: number,
    originY: number,
    targetX: number,
    dir: 1 | -1,
    progress: number,
    elapsed: number,
    isSuper: boolean
  ) => void;
  hide: () => void;
  dispose: () => void;
}

export function createKamehamehaRig(): KamehamehaRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const group = new THREE.Group();
  group.visible = false;

  // --- Phase 1: Charge Orb between Finn's palms ---
  const chargeGroup = new THREE.Group();
  const coreSphereGeo = trackGeo(new THREE.SphereGeometry(0.32, 20, 16));
  const coreSphereMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const coreSphere = new THREE.Mesh(coreSphereGeo, coreSphereMat);

  const outerSphereGeo = trackGeo(new THREE.SphereGeometry(0.56, 20, 16));
  const outerSphereMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const outerSphere = new THREE.Mesh(outerSphereGeo, outerSphereMat);

  const chargeRingGeo = trackGeo(new THREE.TorusGeometry(0.74, 0.045, 10, 32));
  const chargeRingMat1 = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#7dd3fc',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const chargeRingMat2 = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const chargeRing1 = new THREE.Mesh(chargeRingGeo, chargeRingMat1);
  const chargeRing2 = new THREE.Mesh(chargeRingGeo, chargeRingMat2);
  chargeRing2.rotation.x = Math.PI / 2;

  chargeGroup.add(coreSphere, outerSphere, chargeRing1, chargeRing2);
  group.add(chargeGroup);

  // --- Phase 2: Full-arena Kamehameha Energy Beam ---
  const beamGroup = new THREE.Group();
  beamGroup.visible = false;

  const beamCoreGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 1, 18, 1, true));
  beamCoreGeo.rotateZ(Math.PI / 2);
  const beamCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const beamCoreMesh = new THREE.Mesh(beamCoreGeo, beamCoreMat);

  const beamOuterGeo = trackGeo(new THREE.CylinderGeometry(0.56, 0.46, 1, 20, 1, true));
  beamOuterGeo.rotateZ(Math.PI / 2);
  const beamOuterMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#0ea5e9',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const beamOuterMesh = new THREE.Mesh(beamOuterGeo, beamOuterMat);

  const muzzleSphere = new THREE.Mesh(outerSphereGeo, outerSphereMat);
  const impactSphereGeo = trackGeo(new THREE.SphereGeometry(0.85, 18, 14));
  const impactSphereMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#7dd3fc',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const impactSphere = new THREE.Mesh(impactSphereGeo, impactSphereMat);

  const beamRingGeo = trackGeo(new THREE.TorusGeometry(0.62, 0.055, 8, 24));
  beamRingGeo.rotateY(Math.PI / 2);
  const beamRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const beamRings: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const r = new THREE.Mesh(beamRingGeo, beamRingMat);
    beamGroup.add(r);
    beamRings.push(r);
  }

  beamGroup.add(beamCoreMesh, beamOuterMesh, muzzleSphere, impactSphere);
  group.add(beamGroup);

  const updateCharge = (originX: number, originY: number, progress: number, elapsed: number) => {
    group.visible = true;
    chargeGroup.visible = true;
    beamGroup.visible = false;

    const pulse = 1 + Math.sin(elapsed * 32) * 0.14;
    const grow = 0.25 + progress * 0.95;
    chargeGroup.position.set(originX, originY, 0.42);
    coreSphere.scale.setScalar(grow * pulse);
    outerSphere.scale.setScalar(grow * 1.12 * (1 + Math.cos(elapsed * 26) * 0.12));
    outerSphereMat.opacity = 0.45 + progress * 0.4;

    const ringScale = Math.max(0.45, 1.55 - progress * 0.75);
    chargeRing1.scale.setScalar(ringScale);
    chargeRing2.scale.setScalar(ringScale * 0.92);
    chargeRing1.rotation.set(elapsed * 9, elapsed * 12, elapsed * 5);
    chargeRing2.rotation.set(-elapsed * 11, elapsed * 7, -elapsed * 10);
  };

  const updateBeam = (
    originX: number,
    originY: number,
    targetX: number,
    dir: 1 | -1,
    progress: number,
    elapsed: number,
    isSuper: boolean
  ) => {
    group.visible = true;
    chargeGroup.visible = false;
    beamGroup.visible = true;

    // Rapidly extend from Finn to opponent in first 25%, sustain fiercely, then dissipate
    const extend = Math.min(1, progress / 0.22);
    const fade = progress > 0.72 ? Math.max(0, 1 - (progress - 0.72) / 0.28) : 1;
    const fullDist = Math.max(0.8, Math.abs(targetX - originX));
    const curLen = fullDist * extend;
    const thickness = (isSuper ? 1.38 : 1.05) * (0.85 + Math.sin(elapsed * 42) * 0.14) * fade;

    const midX = originX + dir * (curLen * 0.5);
    beamCoreMesh.position.set(midX, originY, 0.42);
    beamCoreMesh.scale.set(curLen, thickness, thickness);
    beamCoreMat.opacity = 0.96 * fade;

    beamOuterMesh.position.set(midX, originY, 0.42);
    beamOuterMesh.scale.set(curLen, thickness * 1.12, thickness * 1.12);
    beamOuterMat.opacity = 0.74 * fade;

    muzzleSphere.position.set(originX, originY, 0.42);
    muzzleSphere.scale.setScalar((isSuper ? 1.5 : 1.15) * fade * (1 + Math.sin(elapsed * 36) * 0.15));
    outerSphereMat.opacity = 0.82 * fade;

    const tipX = originX + dir * curLen;
    impactSphere.position.set(tipX, originY, 0.44);
    impactSphere.scale.setScalar((isSuper ? 1.45 : 1.12) * extend * fade * (1 + Math.cos(elapsed * 30) * 0.16));
    impactSphereMat.opacity = 0.85 * fade;

    beamRingMat.opacity = 0.88 * fade;
    for (let i = 0; i < beamRings.length; i++) {
      const frac = ((elapsed * 4.2 + i / beamRings.length) % 1) * extend;
      const rx = originX + dir * (frac * fullDist);
      const rScale = (0.75 + Math.sin(frac * Math.PI) * 0.55) * thickness;
      beamRings[i].position.set(rx, originY, 0.42);
      beamRings[i].scale.set(1, rScale, rScale);
      beamRings[i].rotation.x = elapsed * 14 + i;
    }
  };

  const hide = () => {
    group.visible = false;
    chargeGroup.visible = false;
    beamGroup.visible = false;
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return { group, chargeGroup, beamGroup, updateCharge, updateBeam, hide, dispose };
}

// ============================================================================
// SHRIMPKEN AERIAL SKY-BOOST & METEOR DIVE-DASH VFX RIG
// ============================================================================
export interface ShrimpkenFlightRig {
  group: THREE.Group;
  updateAscend: (x: number, y: number, elapsed: number) => void;
  updateDive: (x: number, y: number, vx: number, vy: number, elapsed: number) => void;
  hide: () => void;
  dispose: () => void;
}

export function createShrimpkenFlightRig(): ShrimpkenFlightRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const group = new THREE.Group();
  group.visible = false;

  const coneGeo = trackGeo(new THREE.ConeGeometry(0.72, 2.2, 16, 1, true));
  coneGeo.rotateX(Math.PI / 2); // Tip points +Z initially; we orient via rotation
  const coneMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#fb923c',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const diveCone = new THREE.Mesh(coneGeo, coneMat);

  const ringGeo = trackGeo(new THREE.TorusGeometry(0.68, 0.055, 8, 24));
  const ringMat1 = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const ringMat2 = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#fb923c',
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const boostRing1 = new THREE.Mesh(ringGeo, ringMat1);
  const boostRing2 = new THREE.Mesh(ringGeo, ringMat2);

  group.add(diveCone, boostRing1, boostRing2);

  const updateAscend = (x: number, y: number, elapsed: number) => {
    group.visible = true;
    diveCone.visible = false;
    boostRing1.visible = true;
    boostRing2.visible = true;

    const pulse = 0.85 + Math.sin(elapsed * 24) * 0.16;
    boostRing1.position.set(x, Math.max(0.12, y - 0.1), 0.1);
    boostRing1.rotation.set(Math.PI / 2, 0, elapsed * 10);
    boostRing1.scale.setScalar(pulse);

    boostRing2.position.set(x, Math.max(0.08, y - 0.45), 0.1);
    boostRing2.rotation.set(Math.PI / 2, 0, -elapsed * 12);
    boostRing2.scale.setScalar(pulse * 1.25);
  };

  const updateDive = (x: number, y: number, vx: number, vy: number, elapsed: number) => {
    group.visible = true;
    diveCone.visible = true;
    boostRing1.visible = true;
    boostRing2.visible = true;

    const angle = Math.atan2(vy, vx);
    diveCone.position.set(x, y + 1.05, 0.16);
    diveCone.rotation.set(0, 0, angle - Math.PI / 2);
    // Align ConeGeometry along velocity vector: rotateX(-PI/2) cancels initial rotateX(PI/2) -> cylinder axis Y
    diveCone.rotation.order = 'ZYX';
    diveCone.rotation.set(-Math.PI / 2, 0, angle - Math.PI / 2);
    const s = 1 + Math.sin(elapsed * 32) * 0.12;
    diveCone.scale.set(s, s, 1.15);

    boostRing1.position.set(x, y + 1.05, 0.16);
    boostRing1.rotation.set(0, Math.PI / 2, angle);
    boostRing1.scale.setScalar(0.9 + Math.sin(elapsed * 26) * 0.15);

    boostRing2.position.set(x - Math.cos(angle) * 0.65, y + 1.05 - Math.sin(angle) * 0.65, 0.16);
    boostRing2.rotation.set(0, Math.PI / 2, angle);
    boostRing2.scale.setScalar(1.18 + Math.cos(elapsed * 22) * 0.12);
  };

  const hide = () => {
    group.visible = false;
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return { group, updateAscend, updateDive, hide, dispose };
}

// ============================================================================
// AI FIGHTERS GLOWING LASER EYES 3D DUAL-BEAM VFX RIG
// (Cyber Mech = Electric Cyan, Shadow Ninja = Blazing Gold, Dragon Knight = Ruby Red)
// ============================================================================
export interface LaserEyesRig {
  group: THREE.Group;
  updateCharge: (
    originX: number,
    originY: number,
    dir: 1 | -1,
    colorHex: string,
    progress: number,
    elapsed: number
  ) => void;
  updateBeams: (
    originX: number,
    originY: number,
    targetX: number,
    targetY: number,
    dir: 1 | -1,
    colorHex: string,
    progress: number,
    elapsed: number,
    isSuper: boolean
  ) => void;
  hide: () => void;
  dispose: () => void;
}

export function createLaserEyesRig(): LaserEyesRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const group = new THREE.Group();
  group.visible = false;

  // --- Eye Charge & Muzzle Flares (Left Eye + Right Eye) ---
  const eyeFlareGeo = trackGeo(new THREE.SphereGeometry(0.14, 14, 12));
  const eyeCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const eyeHaloGeo = trackGeo(new THREE.SphereGeometry(0.28, 14, 12));
  const eyeHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const eyeFlareL = new THREE.Group();
  eyeFlareL.add(new THREE.Mesh(eyeFlareGeo, eyeCoreMat), new THREE.Mesh(eyeHaloGeo, eyeHaloMat));
  const eyeFlareR = new THREE.Group();
  eyeFlareR.add(new THREE.Mesh(eyeFlareGeo, eyeCoreMat), new THREE.Mesh(eyeHaloGeo, eyeHaloMat));

  // Cross optical glint rings during eye lock-on charge
  const lockRingGeo = trackGeo(new THREE.TorusGeometry(0.36, 0.028, 8, 24));
  const lockRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const lockRing1 = new THREE.Mesh(lockRingGeo, lockRingMat);
  const lockRing2 = new THREE.Mesh(lockRingGeo, eyeHaloMat);
  group.add(eyeFlareL, eyeFlareR, lockRing1, lockRing2);

  // --- Twin Parallel Laser Eye Beams ---
  const beamGroup = new THREE.Group();
  beamGroup.visible = false;

  const coreBeamGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 1, 12, 1, true));
  coreBeamGeo.rotateZ(Math.PI / 2);
  const coreBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );

  const sheathBeamGeo = trackGeo(new THREE.CylinderGeometry(0.19, 0.16, 1, 14, 1, true));
  sheathBeamGeo.rotateZ(Math.PI / 2);
  const sheathBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );

  const beamCoreL = new THREE.Mesh(coreBeamGeo, coreBeamMat);
  const beamCoreR = new THREE.Mesh(coreBeamGeo, coreBeamMat);
  const beamSheathL = new THREE.Mesh(sheathBeamGeo, sheathBeamMat);
  const beamSheathR = new THREE.Mesh(sheathBeamGeo, sheathBeamMat);

  // Traveling plasma energy rings racing down the twin beams
  const pulseRingGeo = trackGeo(new THREE.TorusGeometry(0.32, 0.036, 8, 20));
  pulseRingGeo.rotateY(Math.PI / 2);
  const pulseRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const pulseRings: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const r = new THREE.Mesh(pulseRingGeo, pulseRingMat);
    beamGroup.add(r);
    pulseRings.push(r);
  }

  // Blazing laser scorch impact flare on target
  const impactCoreGeo = trackGeo(new THREE.SphereGeometry(0.36, 14, 12));
  const impactGlowGeo = trackGeo(new THREE.SphereGeometry(0.68, 16, 12));
  const impactCore = new THREE.Mesh(impactCoreGeo, eyeCoreMat);
  const impactGlow = new THREE.Mesh(impactGlowGeo, sheathBeamMat);

  beamGroup.add(beamCoreL, beamCoreR, beamSheathL, beamSheathR, impactCore, impactGlow);
  group.add(beamGroup);

  const updateCharge = (
    originX: number,
    originY: number,
    dir: 1 | -1,
    colorHex: string,
    progress: number,
    elapsed: number
  ) => {
    group.visible = true;
    beamGroup.visible = false;
    lockRing1.visible = true;
    lockRing2.visible = true;

    eyeHaloMat.color.set(colorHex);
    sheathBeamMat.color.set(colorHex);
    pulseRingMat.color.set(colorHex);

    const pulse = 1 + Math.sin(elapsed * 44) * 0.22;
    const grow = 0.45 + progress * 1.15;
    const eyeX = originX + dir * 0.22;
    eyeFlareL.position.set(eyeX, originY, 0.14);
    eyeFlareR.position.set(eyeX, originY, -0.14);
    eyeFlareL.scale.setScalar(grow * pulse);
    eyeFlareR.scale.setScalar(grow * pulse);
    eyeCoreMat.opacity = 0.85 + progress * 0.15;
    eyeHaloMat.opacity = 0.55 + progress * 0.4;

    const ringScale = Math.max(0.3, 1.65 - progress * 1.15);
    lockRing1.position.set(eyeX + dir * 0.08, originY, 0);
    lockRing1.rotation.set(0, Math.PI / 2, elapsed * 14);
    lockRing1.scale.setScalar(ringScale);
    lockRing2.position.set(eyeX + dir * 0.14, originY, 0);
    lockRing2.rotation.set(0, Math.PI / 2, -elapsed * 18);
    lockRing2.scale.setScalar(ringScale * 1.25);
    lockRingMat.opacity = 0.75 + progress * 0.25;
  };

  const updateBeams = (
    originX: number,
    originY: number,
    targetX: number,
    targetY: number,
    dir: 1 | -1,
    colorHex: string,
    progress: number,
    elapsed: number,
    isSuper: boolean
  ) => {
    group.visible = true;
    beamGroup.visible = true;
    lockRing1.visible = false;
    lockRing2.visible = false;

    eyeHaloMat.color.set(colorHex);
    sheathBeamMat.color.set(colorHex);
    pulseRingMat.color.set(colorHex);

    const extend = Math.min(1, progress / 0.14);
    const fade = progress > 0.76 ? Math.max(0, 1 - (progress - 0.76) / 0.24) : 1;
    const eyeX = originX + dir * 0.22;

    // Slight dramatic vertical sweep across opponent torso as laser cuts through
    const sweepY = targetY + Math.sin(progress * Math.PI * 1.5) * 0.28;
    const dx = targetX - eyeX;
    const dy = sweepY - originY;
    const fullDist = Math.max(0.6, Math.hypot(dx, dy));
    const curLen = fullDist * extend;
    const pitchAngle = Math.atan2(dy, dx);

    const flicker = 0.86 + Math.sin(elapsed * 58) * 0.18;
    const thickness = (isSuper ? 1.48 : 1.08) * flicker * fade;

    // Blazing eye muzzle flares
    eyeFlareL.position.set(eyeX, originY, 0.14);
    eyeFlareR.position.set(eyeX, originY, -0.14);
    eyeFlareL.scale.setScalar((isSuper ? 1.85 : 1.4) * fade * flicker);
    eyeFlareR.scale.setScalar((isSuper ? 1.85 : 1.4) * fade * flicker);
    eyeCoreMat.opacity = 0.98 * fade;
    eyeHaloMat.opacity = 0.88 * fade;

    // Midpoint along angled beam vector
    const dirX = dx / fullDist;
    const dirY = dy / fullDist;
    const midX = eyeX + dirX * (curLen * 0.5);
    const midY = originY + dirY * (curLen * 0.5);

    beamCoreL.position.set(midX, midY, 0.14);
    beamCoreL.rotation.set(0, 0, pitchAngle);
    beamCoreL.scale.set(curLen, thickness, thickness);

    beamCoreR.position.set(midX, midY, -0.14);
    beamCoreR.rotation.set(0, 0, pitchAngle);
    beamCoreR.scale.set(curLen, thickness, thickness);
    coreBeamMat.opacity = 0.98 * fade;

    beamSheathL.position.set(midX, midY, 0.14);
    beamSheathL.rotation.set(0, 0, pitchAngle);
    beamSheathL.scale.set(curLen, thickness * 1.18, thickness * 1.18);

    beamSheathR.position.set(midX, midY, -0.14);
    beamSheathR.rotation.set(0, 0, pitchAngle);
    beamSheathR.scale.set(curLen, thickness * 1.18, thickness * 1.18);
    sheathBeamMat.opacity = 0.8 * fade;

    // Traveling shock rings zipping down the twin laser beams
    pulseRingMat.opacity = 0.85 * fade;
    for (let i = 0; i < pulseRings.length; i++) {
      const frac = ((elapsed * 5.6 + i / pulseRings.length) % 1) * extend;
      const rx = eyeX + dirX * (frac * fullDist);
      const ry = originY + dirY * (frac * fullDist);
      const rScale = (0.75 + Math.sin(frac * Math.PI) * 0.55) * thickness;
      pulseRings[i].position.set(rx, ry, 0);
      pulseRings[i].rotation.set(0, 0, pitchAngle);
      pulseRings[i].scale.set(1, rScale, rScale);
    }

    // Blinding impact burn at tip of beams
    const tipX = eyeX + dirX * curLen;
    const tipY = originY + dirY * curLen;
    impactCore.position.set(tipX, tipY, 0.18);
    impactCore.scale.setScalar((isSuper ? 1.55 : 1.15) * extend * fade * flicker);
    impactGlow.position.set(tipX, tipY, 0.12);
    impactGlow.scale.setScalar((isSuper ? 1.65 : 1.2) * extend * fade * (1 + Math.cos(elapsed * 42) * 0.18));
  };

  const hide = () => {
    group.visible = false;
    beamGroup.visible = false;
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return { group, updateCharge, updateBeams, hide, dispose };
}

