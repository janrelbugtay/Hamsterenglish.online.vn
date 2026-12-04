import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

export type SumoCharacterType =
  | 'rikishi'
  | 'panda'
  | 'kitsune'
  | 'knight'
  | 'shiba'
  | 'tiger'
  | 'bear'
  | 'hamster'
  | string;

export type SumoAnimPreset =
  | 'auto'
  | 'idle'
  | 'blink'
  | 'bounce'
  | 'stance'
  | 'push'
  | 'fight'
  | 'victory';

export interface Sumo3DCustomPart {
  id: string;
  label: string;
  partGroup: string;
  bone: string;
  geometryType: string;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  colorHex: string;
  materialType?: string;
  mirrorX?: boolean;
  visible?: boolean;
}

export interface Sumo3DBlueprint {
  title: string;
  variantLabel?: string;
  artSummary?: string;
  species: string;
  hasAnkleTape?: boolean;
  hasHeadband?: boolean;
  headbandColor?: string;
  palette: {
    skin: string;
    skinShadow: string;
    hair: string;
    hairHighlight: string;
    primaryOutfit: string;
    secondaryOutfit: string;
    accent: string;
    eyeColor: string;
    eyeSecondary: string;
    blushColor: string;
    outlineColor: string;
  };
  proportions: {
    headScale: number;
    headWidth: number;
    headHeight: number;
    cheekFullness: number;
    torsoWidth: number;
    torsoHeight: number;
    bellyRoundness: number;
    armLength: number;
    armThickness: number;
    legLength: number;
    legThickness: number;
    footScale: number;
  };
  surfaceDetail?: {
    subdivisionLevel?: number;
    reliefDepth?: number;
    muscleDefinition?: number;
    clothFolds?: number;
    textureProjectionMode?: string;
  };
  facePaint: {
    eyeStyle: string;
    eyeSize: number;
    eyeSpacing: number;
    eyebrowStyle: string;
    mouthStyle: string;
    blushStyle: string;
    faceMarkings: string;
  };
  hairSculpt: {
    style: string;
    bangCount: number;
    spikeLength: number;
    backVolume: number;
    hasAhoge: boolean;
  };
  outfitPattern: {
    type: string;
    emblemShape: string;
    beltDetail: boolean;
    tasselCount: number;
    hasCape: boolean;
    hasCollar: boolean;
    hasWristWraps: boolean;
    hasShoes: boolean;
  };
  customParts: Sumo3DCustomPart[];
  partOverrides?: Record<string, { color?: string; scale?: number; visible?: boolean }>;
}

export const FORM3D_STORAGE_KEY = 'form3d_saved_characters_v6';

// ============================================================================
// BUILT-IN 15-BONE 3D CHARACTER BLUEPRINTS (Synced with FORM3D Character Library)
// ============================================================================
export const BUILT_IN_3D_BLUEPRINTS: Record<string, Sumo3DBlueprint> = {
  rikishi: {
    title: 'Blue Sumo Wrestler',
    variantLabel: 'Classic Chibi 3D',
    artSummary:
      'Chubby chibi sumo rikishi with warm peach human skin, sculpted black chonmage topknot with gold clasp, royal blue hachimaki headband with large domed gold boss medallion, bare muscular chibi torso, royal blue mawashi belt with gold piping & front domed gold medallion, raised fighting fists, and wide sumo stance.',
    species: 'human_rikishi',
    hasAnkleTape: false,
    hasHeadband: true,
    headbandColor: '#1d4ed8',
    palette: {
      skin: '#f6b692',
      skinShadow: '#d98a63',
      hair: '#1c1815',
      hairHighlight: '#5c432c',
      primaryOutfit: '#1d4ed8',
      secondaryOutfit: '#1e40af',
      accent: '#eab308',
      eyeColor: '#3b2214',
      eyeSecondary: '#784426',
      blushColor: '#f4837d',
      outlineColor: '#1b1626',
    },
    proportions: {
      headScale: 1.02,
      headWidth: 1.02,
      headHeight: 0.99,
      cheekFullness: 0.34,
      torsoWidth: 0.98,
      torsoHeight: 0.96,
      bellyRoundness: 0.28,
      armLength: 1.0,
      armThickness: 0.88,
      legLength: 1.02,
      legThickness: 0.92,
      footScale: 0.96,
    },
    surfaceDetail: {
      subdivisionLevel: 2,
      reliefDepth: 1.05,
      muscleDefinition: 1.0,
      clothFolds: 1.05,
      textureProjectionMode: 'hybrid',
    },
    facePaint: {
      eyeStyle: 'determined_sumo',
      eyeSize: 1.08,
      eyeSpacing: 1.0,
      eyebrowStyle: 'thick_sumo',
      mouthStyle: 'confident_grin',
      blushStyle: 'soft_pink',
      faceMarkings: 'none',
    },
    hairSculpt: {
      style: 'chonmage_topknot',
      bangCount: 5,
      spikeLength: 0.7,
      backVolume: 0.95,
      hasAhoge: false,
    },
    outfitPattern: {
      type: 'sumo_mawashi',
      emblemShape: 'circle_gold',
      beltDetail: true,
      tasselCount: 0,
      hasCape: false,
      hasCollar: false,
      hasWristWraps: false,
      hasShoes: false,
    },
    customParts: [
      {
        id: 'hb1',
        label: 'Hachimaki Headband',
        partGroup: 'headgear',
        bone: 'head',
        geometryType: 'headband_wrap',
        position: [0, 0.258, 0],
        rotation: [0, 0, 0],
        scale: [1.0, 1.0, 1.0],
        colorHex: '#1d4ed8',
        materialType: 'toon_matte',
        mirrorX: false,
        visible: true,
      },
      {
        id: 'hb3',
        label: 'Headband Back Ribbon Tails',
        partGroup: 'headgear',
        bone: 'head',
        geometryType: 'ribbon_tail',
        position: [0.09, 0.17, -0.54],
        rotation: [0.22, 0.28, -0.2],
        scale: [0.85, 0.9, 0.85],
        colorHex: '#1d4ed8',
        materialType: 'toon_matte',
        mirrorX: true,
        visible: true,
      },
    ],
    partOverrides: {},
  },

  panda: {
    title: 'Panda Sumo Fighter',
    variantLabel: 'Classic Chibi 3D',
    artSummary:
      'Cute stylized 3D cartoon panda warrior with white panda body, dark brown ears and limbs, red martial arts headband with forehead gold ornament and rear hanging knot, expressive blue-gray eyes, and red waist belt with gold ornament.',
    species: 'panda',
    hasAnkleTape: true,
    hasHeadband: true,
    headbandColor: '#dc2626',
    palette: {
      skin: '#f8fafc',
      skinShadow: '#e2e8f0',
      hair: '#2e241f',
      hairHighlight: '#4a3b32',
      primaryOutfit: '#dc2626',
      secondaryOutfit: '#2e241f',
      accent: '#fbbf24',
      eyeColor: '#2b4c6f',
      eyeSecondary: '#7dd3fc',
      blushColor: '#fb7185',
      outlineColor: '#1b1626',
    },
    proportions: {
      headScale: 1.01,
      headWidth: 1.04,
      headHeight: 0.96,
      cheekFullness: 0.36,
      torsoWidth: 1.02,
      torsoHeight: 0.95,
      bellyRoundness: 0.32,
      armLength: 1.0,
      armThickness: 0.95,
      legLength: 0.98,
      legThickness: 0.98,
      footScale: 1.0,
    },
    surfaceDetail: {
      subdivisionLevel: 2,
      reliefDepth: 1.05,
      muscleDefinition: 1.0,
      clothFolds: 1.05,
      textureProjectionMode: 'hybrid',
    },
    facePaint: {
      eyeStyle: 'chibi_glossy',
      eyeSize: 1.08,
      eyeSpacing: 1.0,
      eyebrowStyle: 'thick_sumo',
      mouthStyle: 'confident_grin',
      blushStyle: 'soft_pink',
      faceMarkings: 'panda_patches',
    },
    hairSculpt: {
      style: 'bald_smooth',
      bangCount: 3,
      spikeLength: 0.5,
      backVolume: 0.8,
      hasAhoge: false,
    },
    outfitPattern: {
      type: 'sumo_mawashi',
      emblemShape: 'circle_gold',
      beltDetail: true,
      tasselCount: 0,
      hasCape: false,
      hasCollar: false,
      hasWristWraps: false,
      hasShoes: false,
    },
    customParts: [
      {
        id: 'hb1',
        label: 'Crimson Hachimaki Headband',
        partGroup: 'headgear',
        bone: 'head',
        geometryType: 'headband_wrap',
        position: [0, 0.258, 0],
        rotation: [0, 0, 0],
        scale: [1.0, 1.0, 1.0],
        colorHex: '#dc2626',
        materialType: 'toon_matte',
        mirrorX: false,
        visible: true,
      },
    ],
    partOverrides: {},
  },

  kitsune: {
    title: 'Kitsune Spirit Mage',
    variantLabel: 'Classic Chibi 3D',
    artSummary:
      'Cel-shaded anime kitsune with silver-cyan hair, twin fox ears, indigo kimono robe, and fluffy curved fox tail.',
    species: 'kitsune',
    hasAnkleTape: false,
    hasHeadband: false,
    palette: {
      skin: '#ffe6d4',
      skinShadow: '#e8b99e',
      hair: '#e2e8f0',
      hairHighlight: '#38bdf8',
      primaryOutfit: '#3730a3',
      secondaryOutfit: '#f8fafc',
      accent: '#fbbf24',
      eyeColor: '#06b6d4',
      eyeSecondary: '#a5f3fc',
      blushColor: '#f472b6',
      outlineColor: '#1b1626',
    },
    proportions: {
      headScale: 1.01,
      headWidth: 1.0,
      headHeight: 1.0,
      cheekFullness: 0.26,
      torsoWidth: 0.92,
      torsoHeight: 0.98,
      bellyRoundness: 0.18,
      armLength: 1.02,
      armThickness: 0.82,
      legLength: 1.04,
      legThickness: 0.86,
      footScale: 0.94,
    },
    surfaceDetail: {
      subdivisionLevel: 2,
      reliefDepth: 1.05,
      muscleDefinition: 0.95,
      clothFolds: 1.05,
    },
    facePaint: {
      eyeStyle: 'anime_sparkle',
      eyeSize: 1.1,
      eyeSpacing: 1.0,
      eyebrowStyle: 'arched_cute',
      mouthStyle: 'cat_smile',
      blushStyle: 'soft_pink',
      faceMarkings: 'star_mark',
    },
    hairSculpt: {
      style: 'long_flowing',
      bangCount: 7,
      spikeLength: 1.0,
      backVolume: 1.15,
      hasAhoge: true,
    },
    outfitPattern: {
      type: 'kimono_robe',
      emblemShape: 'star',
      beltDetail: true,
      tasselCount: 3,
      hasCape: false,
      hasCollar: true,
      hasWristWraps: true,
      hasShoes: true,
    },
    customParts: [
      {
        id: 'ear1',
        label: 'Fox Ears',
        partGroup: 'headgear',
        bone: 'head',
        geometryType: 'animal_ear',
        position: [0.33, 0.44, 0.04],
        rotation: [0.05, 0, -0.32],
        scale: [0.95, 1.15, 0.95],
        colorHex: '#f1f5f9',
        materialType: 'toon_matte',
        mirrorX: true,
        visible: true,
      },
      {
        id: 'tail1',
        label: 'Fluffy Fox Tail',
        partGroup: 'accessory',
        bone: 'hips',
        geometryType: 'tail_curved',
        position: [0, -0.05, -0.36],
        rotation: [0.2, 0, 0],
        scale: [1.1, 1.1, 1.1],
        colorHex: '#f8fafc',
        materialType: 'toon_matte',
        mirrorX: false,
        visible: true,
      },
    ],
    partOverrides: {},
  },

  knight: {
    title: 'Starlight Knight',
    variantLabel: 'Heroic Stylized 3D',
    artSummary:
      'Shonen chibi knight in cobalt-and-silver armor with golden pauldrons, crimson cape, spiky golden hair, and crown band.',
    species: 'human_anime',
    hasAnkleTape: false,
    hasHeadband: false,
    palette: {
      skin: '#ffdfc4',
      skinShadow: '#e2ac84',
      hair: '#facc15',
      hairHighlight: '#fef08a',
      primaryOutfit: '#1d4ed8',
      secondaryOutfit: '#e2e8f0',
      accent: '#f59e0b',
      eyeColor: '#2563eb',
      eyeSecondary: '#93c5fd',
      blushColor: '#fb7185',
      outlineColor: '#161424',
    },
    proportions: {
      headScale: 1.0,
      headWidth: 1.0,
      headHeight: 1.0,
      cheekFullness: 0.24,
      torsoWidth: 0.95,
      torsoHeight: 0.98,
      bellyRoundness: 0.20,
      armLength: 1.02,
      armThickness: 0.85,
      legLength: 1.04,
      legThickness: 0.88,
      footScale: 0.95,
    },
    surfaceDetail: {
      subdivisionLevel: 2,
      reliefDepth: 1.05,
      muscleDefinition: 1.0,
      clothFolds: 1.05,
    },
    facePaint: {
      eyeStyle: 'fierce_shonen',
      eyeSize: 1.06,
      eyeSpacing: 1.0,
      eyebrowStyle: 'confident',
      mouthStyle: 'confident_grin',
      blushStyle: 'soft_pink',
      faceMarkings: 'none',
    },
    hairSculpt: {
      style: 'spiky_shonen',
      bangCount: 6,
      spikeLength: 1.2,
      backVolume: 1.05,
      hasAhoge: true,
    },
    outfitPattern: {
      type: 'fantasy_armor',
      emblemShape: 'lightning',
      beltDetail: true,
      tasselCount: 0,
      hasCape: true,
      hasCollar: true,
      hasWristWraps: true,
      hasShoes: true,
    },
    customParts: [
      {
        id: 'cr1',
        label: 'Hero Crown',
        partGroup: 'headgear',
        bone: 'head',
        geometryType: 'crown_band',
        position: [0, 0.52, 0.04],
        rotation: [-0.08, 0, 0],
        scale: [0.85, 0.85, 0.85],
        colorHex: '#f59e0b',
        materialType: 'metallic_accent',
        mirrorX: false,
        visible: true,
      },
      {
        id: 'pl1',
        label: 'Shoulder Pauldrons',
        partGroup: 'outfit',
        bone: 'torso',
        geometryType: 'shoulder_pauldron',
        position: [0.46, 0.26, 0],
        rotation: [0, 0, -0.25],
        scale: [1.0, 1.0, 1.0],
        colorHex: '#e2e8f0',
        materialType: 'metallic_accent',
        mirrorX: true,
        visible: true,
      },
    ],
    partOverrides: {},
  },

  shiba: {
    title: 'Hachi Shiba',
    variantLabel: 'Golden Sumo Shiba 3D',
    artSummary:
      'Golden Shiba Inu chibi sumo fighter with pointed ears, cream muzzle & belly fur, curled Shiba tail, and ceremonial sumo mawashi.',
    species: 'shiba',
    hasAnkleTape: true,
    hasHeadband: true,
    headbandColor: '#1d4ed8',
    palette: {
      skin: '#f59e0b',
      skinShadow: '#b45309',
      hair: '#d97706',
      hairHighlight: '#fde047',
      primaryOutfit: '#1d4ed8',
      secondaryOutfit: '#fffbeb',
      accent: '#fbbf24',
      eyeColor: '#27170c',
      eyeSecondary: '#92400e',
      blushColor: '#fb7185',
      outlineColor: '#1b1626',
    },
    proportions: {
      headScale: 1.02,
      headWidth: 1.02,
      headHeight: 0.99,
      cheekFullness: 0.36,
      torsoWidth: 0.97,
      torsoHeight: 0.96,
      bellyRoundness: 0.28,
      armLength: 1.0,
      armThickness: 0.87,
      legLength: 1.02,
      legThickness: 0.91,
      footScale: 0.95,
    },
    facePaint: {
      eyeStyle: 'chibi_glossy',
      eyeSize: 1.08,
      eyeSpacing: 1.0,
      eyebrowStyle: 'thick_sumo',
      mouthStyle: 'cat_smile',
      blushStyle: 'soft_pink',
      faceMarkings: 'none',
    },
    hairSculpt: {
      style: 'bald_smooth',
      bangCount: 0,
      spikeLength: 0.5,
      backVolume: 0.5,
      hasAhoge: false,
    },
    outfitPattern: {
      type: 'sumo_mawashi',
      emblemShape: 'circle_gold',
      beltDetail: true,
      tasselCount: 0,
      hasCape: false,
      hasCollar: false,
      hasWristWraps: true,
      hasShoes: false,
    },
    customParts: [
      {
        id: 'ear1',
        label: 'Shiba Pointed Ears',
        partGroup: 'headgear',
        bone: 'head',
        geometryType: 'animal_ear',
        position: [0.34, 0.42, 0.02],
        rotation: [0.05, 0, -0.28],
        scale: [0.95, 1.05, 0.95],
        colorHex: '#d97706',
        materialType: 'toon_matte',
        mirrorX: true,
        visible: true,
      },
      {
        id: 'tail1',
        label: 'Curled Shiba Tail',
        partGroup: 'accessory',
        bone: 'hips',
        geometryType: 'tail_curved',
        position: [0, -0.02, -0.34],
        rotation: [0.35, 0, 0],
        scale: [0.85, 0.85, 0.85],
        colorHex: '#f59e0b',
        materialType: 'toon_matte',
        mirrorX: false,
        visible: true,
      },
      {
        id: 'hb1',
        label: 'Hachimaki Headband',
        partGroup: 'headgear',
        bone: 'head',
        geometryType: 'headband_wrap',
        position: [0, 0.258, 0],
        rotation: [0, 0, 0],
        scale: [1.0, 1.0, 1.0],
        colorHex: '#1d4ed8',
        materialType: 'toon_matte',
        mirrorX: false,
        visible: true,
      },
    ],
    partOverrides: {},
  },

  tiger: {
    title: 'Tora Tiger',
    variantLabel: 'Striped Powerhouse 3D',
    artSummary:
      'Fierce chibi tiger sumo champion with orange-gold fur, dark tiger stripes, cream muzzle, round ears, and gold-trimmed sumo mawashi.',
    species: 'tiger',
    hasAnkleTape: true,
    hasHeadband: true,
    headbandColor: '#dc2626',
    palette: {
      skin: '#fb923c',
      skinShadow: '#c2410c',
      hair: '#1c1917',
      hairHighlight: '#ea580c',
      primaryOutfit: '#dc2626',
      secondaryOutfit: '#fff7ed',
      accent: '#fbbf24',
      eyeColor: '#451a03',
      eyeSecondary: '#f59e0b',
      blushColor: '#fb7185',
      outlineColor: '#1b1626',
    },
    proportions: {
      headScale: 1.02,
      headWidth: 1.03,
      headHeight: 0.99,
      cheekFullness: 0.36,
      torsoWidth: 1.0,
      torsoHeight: 0.96,
      bellyRoundness: 0.30,
      armLength: 1.0,
      armThickness: 0.90,
      legLength: 1.02,
      legThickness: 0.94,
      footScale: 0.96,
    },
    facePaint: {
      eyeStyle: 'determined_sumo',
      eyeSize: 1.08,
      eyeSpacing: 1.0,
      eyebrowStyle: 'thick_sumo',
      mouthStyle: 'confident_grin',
      blushStyle: 'soft_pink',
      faceMarkings: 'tiger_stripes',
    },
    hairSculpt: {
      style: 'bald_smooth',
      bangCount: 0,
      spikeLength: 0.5,
      backVolume: 0.5,
      hasAhoge: false,
    },
    outfitPattern: {
      type: 'sumo_mawashi',
      emblemShape: 'circle_gold',
      beltDetail: true,
      tasselCount: 0,
      hasCape: false,
      hasCollar: false,
      hasWristWraps: true,
      hasShoes: false,
    },
    customParts: [
      {
        id: 'tail1',
        label: 'Tiger Tail',
        partGroup: 'accessory',
        bone: 'hips',
        geometryType: 'tail_curved',
        position: [0, -0.04, -0.34],
        rotation: [0.25, 0, 0],
        scale: [0.82, 0.82, 0.82],
        colorHex: '#fb923c',
        materialType: 'toon_matte',
        mirrorX: false,
        visible: true,
      },
      {
        id: 'hb1',
        label: 'Hachimaki Headband',
        partGroup: 'headgear',
        bone: 'head',
        geometryType: 'headband_wrap',
        position: [0, 0.258, 0],
        rotation: [0, 0, 0],
        scale: [1.0, 1.0, 1.0],
        colorHex: '#dc2626',
        materialType: 'toon_matte',
        mirrorX: false,
        visible: true,
      },
    ],
    partOverrides: {},
  },

  bear: {
    title: 'Kuma Bear',
    variantLabel: 'Mountain Grizzly 3D',
    artSummary:
      'Powerful chibi mountain bear sumo rikishi with warm brown fur, golden chest crescent & snout, round bear ears, and gold-trimmed mawashi.',
    species: 'bear',
    hasAnkleTape: true,
    hasHeadband: true,
    headbandColor: '#1d4ed8',
    palette: {
      skin: '#92400e',
      skinShadow: '#451a03',
      hair: '#451a03',
      hairHighlight: '#b45309',
      primaryOutfit: '#1d4ed8',
      secondaryOutfit: '#fef3c7',
      accent: '#fbbf24',
      eyeColor: '#1c1917',
      eyeSecondary: '#78350f',
      blushColor: '#f87171',
      outlineColor: '#1b1626',
    },
    proportions: {
      headScale: 1.02,
      headWidth: 1.04,
      headHeight: 0.99,
      cheekFullness: 0.38,
      torsoWidth: 1.02,
      torsoHeight: 0.96,
      bellyRoundness: 0.32,
      armLength: 1.0,
      armThickness: 0.92,
      legLength: 1.02,
      legThickness: 0.95,
      footScale: 0.98,
    },
    facePaint: {
      eyeStyle: 'determined_sumo',
      eyeSize: 1.06,
      eyeSpacing: 1.0,
      eyebrowStyle: 'thick_sumo',
      mouthStyle: 'confident_grin',
      blushStyle: 'soft_pink',
      faceMarkings: 'none',
    },
    hairSculpt: {
      style: 'bald_smooth',
      bangCount: 0,
      spikeLength: 0.5,
      backVolume: 0.5,
      hasAhoge: false,
    },
    outfitPattern: {
      type: 'sumo_mawashi',
      emblemShape: 'circle_gold',
      beltDetail: true,
      tasselCount: 0,
      hasCape: false,
      hasCollar: false,
      hasWristWraps: true,
      hasShoes: false,
    },
    customParts: [
      {
        id: 'hb1',
        label: 'Hachimaki Headband',
        partGroup: 'headgear',
        bone: 'head',
        geometryType: 'headband_wrap',
        position: [0, 0.258, 0],
        rotation: [0, 0, 0],
        scale: [1.0, 1.0, 1.0],
        colorHex: '#1d4ed8',
        materialType: 'toon_matte',
        mirrorX: false,
        visible: true,
      },
    ],
    partOverrides: {},
  },

  hamster: {
    title: 'Mochi Hamster',
    variantLabel: 'Chubby Cheek Rikishi 3D',
    artSummary:
      'Ultra-cute chubby-cheeked hamster sumo fighter with golden-cream fur, pink button nose, round ears, and ceremonial sumo mawashi.',
    species: 'hamster',
    hasAnkleTape: true,
    hasHeadband: true,
    headbandColor: '#dc2626',
    palette: {
      skin: '#f59e0b',
      skinShadow: '#b45309',
      hair: '#d97706',
      hairHighlight: '#fde047',
      primaryOutfit: '#dc2626',
      secondaryOutfit: '#ffffff',
      accent: '#fbbf24',
      eyeColor: '#1e1b18',
      eyeSecondary: '#78350f',
      blushColor: '#fb7185',
      outlineColor: '#1b1626',
    },
    proportions: {
      headScale: 1.04,
      headWidth: 1.05,
      headHeight: 0.98,
      cheekFullness: 0.42,
      torsoWidth: 0.98,
      torsoHeight: 0.94,
      bellyRoundness: 0.32,
      armLength: 0.98,
      armThickness: 0.88,
      legLength: 1.0,
      legThickness: 0.90,
      footScale: 0.95,
    },
    facePaint: {
      eyeStyle: 'chibi_glossy',
      eyeSize: 1.12,
      eyeSpacing: 1.02,
      eyebrowStyle: 'arched_cute',
      mouthStyle: 'cat_smile',
      blushStyle: 'soft_pink',
      faceMarkings: 'none',
    },
    hairSculpt: {
      style: 'bald_smooth',
      bangCount: 0,
      spikeLength: 0.5,
      backVolume: 0.5,
      hasAhoge: false,
    },
    outfitPattern: {
      type: 'sumo_mawashi',
      emblemShape: 'circle_gold',
      beltDetail: true,
      tasselCount: 0,
      hasCape: false,
      hasCollar: false,
      hasWristWraps: true,
      hasShoes: false,
    },
    customParts: [
      {
        id: 'hb1',
        label: 'Hachimaki Headband',
        partGroup: 'headgear',
        bone: 'head',
        geometryType: 'headband_wrap',
        position: [0, 0.258, 0],
        rotation: [0, 0, 0],
        scale: [1.0, 1.0, 1.0],
        colorHex: '#dc2626',
        materialType: 'toon_matte',
        mirrorX: false,
        visible: true,
      },
    ],
    partOverrides: {},
  },
};

export interface SavedForm3DCharacterEntry {
  id: string;
  name: string;
  subtitle?: string;
  blueprint: Sumo3DBlueprint;
  thumbnail?: string;
  savedAt?: number;
}

export function loadSavedForm3DCharacters(): SavedForm3DCharacterEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(FORM3D_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => x && x.id && x.blueprint) : [];
  } catch {
    return [];
  }
}

function clampNum(val: any, min: number, max: number, fallback: number): number {
  const n = Number(val);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}

export function normalizeSumo3DBlueprint(
  rawBp: any,
  team?: 'left' | 'right',
  characterId?: string
): Sumo3DBlueprint {
  const base: Sumo3DBlueprint = JSON.parse(
    JSON.stringify(rawBp || BUILT_IN_3D_BLUEPRINTS.rikishi)
  );
  const pal: any = base.palette || {};
  const isSumoStyle =
    base.outfitPattern?.type === 'sumo_mawashi' ||
    ['human_rikishi', 'panda', 'shiba', 'tiger', 'bear', 'hamster'].includes(base.species);

  const resolvedPrimaryOutfit =
    pal.primaryOutfit || pal.outfitPrimary || (team === 'right' ? '#dc2626' : '#1d4ed8');

  base.palette = {
    skin: pal.skin || '#f6b692',
    skinShadow: pal.skinShadow || '#d98a63',
    hair: pal.hair || '#1c1815',
    hairHighlight: pal.hairHighlight || '#5c432c',
    primaryOutfit: resolvedPrimaryOutfit,
    secondaryOutfit: pal.secondaryOutfit || pal.outfitSecondary || '#1e40af',
    accent: pal.accent || '#eab308',
    eyeColor: pal.eyeColor || '#3b2214',
    eyeSecondary: pal.eyeSecondary || '#784426',
    blushColor: pal.blushColor || '#f4837d',
    outlineColor: pal.outlineColor || '#1b1626',
  };

  if (!base.headbandColor) {
    base.headbandColor = resolvedPrimaryOutfit;
  }

  const pr: any = base.proportions || {};
  base.proportions = {
    headScale: clampNum(pr.headScale, 0.94, 1.08, 1.02),
    headWidth: clampNum(pr.headWidth, 0.95, 1.06, 1.02),
    headHeight: clampNum(pr.headHeight, 0.95, 1.04, 0.99),
    cheekFullness: clampNum(pr.cheekFullness, 0.15, 0.44, 0.34),
    torsoWidth: clampNum(pr.torsoWidth, 0.86, 1.06, 0.98),
    torsoHeight: clampNum(pr.torsoHeight, 0.90, 1.08, 0.96),
    bellyRoundness: clampNum(pr.bellyRoundness, 0.12, 0.38, 0.28),
    armLength: clampNum(pr.armLength, 0.94, 1.08, 1.0),
    armThickness: clampNum(pr.armThickness, 0.78, 0.96, 0.88),
    legLength: clampNum(pr.legLength, 0.96, 1.10, 1.02),
    legThickness: clampNum(pr.legThickness, 0.82, 1.00, 0.92),
    footScale: clampNum(pr.footScale, 0.88, 1.04, 0.96),
  };

  base.facePaint = {
    eyeStyle: base.facePaint?.eyeStyle || 'determined_sumo',
    eyeSize: clampNum(base.facePaint?.eyeSize, 0.84, 1.22, 1.08),
    eyeSpacing: clampNum(base.facePaint?.eyeSpacing, 0.90, 1.10, 1.0),
    eyebrowStyle: base.facePaint?.eyebrowStyle || 'thick_sumo',
    mouthStyle: base.facePaint?.mouthStyle || 'confident_grin',
    blushStyle: base.facePaint?.blushStyle || 'soft_pink',
    faceMarkings:
      base.facePaint?.faceMarkings || (base.species === 'panda' ? 'panda_patches' : 'none'),
  };

  base.hairSculpt = {
    style:
      base.hairSculpt?.style ||
      (['panda', 'shiba', 'tiger', 'bear', 'hamster'].includes(base.species)
        ? 'bald_smooth'
        : 'chonmage_topknot'),
    bangCount: clampNum(base.hairSculpt?.bangCount, 0, 9, 5),
    spikeLength: clampNum(base.hairSculpt?.spikeLength, 0.3, 1.6, 0.8),
    backVolume: clampNum(base.hairSculpt?.backVolume, 0.4, 1.6, 0.95),
    hasAhoge: Boolean(base.hairSculpt?.hasAhoge),
  };

  base.outfitPattern = {
    type: base.outfitPattern?.type || 'sumo_mawashi',
    emblemShape: base.outfitPattern?.emblemShape || 'circle_gold',
    beltDetail: base.outfitPattern?.beltDetail !== false,
    tasselCount: clampNum(base.outfitPattern?.tasselCount, 0, 9, 0),
    hasCape: Boolean(base.outfitPattern?.hasCape),
    hasCollar: Boolean(base.outfitPattern?.hasCollar),
    hasWristWraps: Boolean(base.outfitPattern?.hasWristWraps),
    hasShoes: Boolean(base.outfitPattern?.hasShoes),
  };

  base.surfaceDetail = {
    subdivisionLevel: clampNum(base.surfaceDetail?.subdivisionLevel, 1, 3, 2),
    reliefDepth: clampNum(base.surfaceDetail?.reliefDepth, 0.4, 1.8, 1.2),
    muscleDefinition: clampNum(base.surfaceDetail?.muscleDefinition, 0.4, 1.6, 1.1),
    clothFolds: clampNum(base.surfaceDetail?.clothFolds, 0.4, 1.6, 1.1),
    textureProjectionMode: 'hybrid',
  };

  base.partOverrides = base.partOverrides || {};
  return base;
}

export function resolveSumo3DBlueprint(
  character: SumoCharacterType = 'rikishi',
  team?: 'left' | 'right'
): Sumo3DBlueprint {
  if (BUILT_IN_3D_BLUEPRINTS[character]) {
    return normalizeSumo3DBlueprint(BUILT_IN_3D_BLUEPRINTS[character], team, character);
  }
  const saved = loadSavedForm3DCharacters();
  const found = saved.find(
    (s) => s.id === character || s.name.toLowerCase() === String(character).toLowerCase()
  );
  if (found?.blueprint) {
    return normalizeSumo3DBlueprint(found.blueprint, team, character);
  }
  return normalizeSumo3DBlueprint(BUILT_IN_3D_BLUEPRINTS.rikishi, team, 'rikishi');
}

// ============================================================================
// PROCEDURAL HD 1024x1024 TEXTURE PAINTERS FOR THREE.JS 3D CHARACTERS
// ============================================================================
function paintHairStrandTexture(
  hairHex = '#1c1815',
  highlightHex = '#5c432c',
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = hairHex || '#1c1815';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle silky hair strands (smooth Pixar sheen, zero harsh dark-vs-light stripes)
  for (let i = 0; i < 240; i++) {
    const x = (i / 240) * 512;
    const isHighlight = i % 7 === 0;
    const isDeep = i % 4 === 1;
    ctx.strokeStyle = isHighlight
      ? highlightHex || '#5c432c'
      : isDeep
        ? 'rgba(0, 0, 0, 0.24)'
        : 'rgba(255, 255, 255, 0.06)';
    ctx.globalAlpha = isHighlight ? 0.22 : isDeep ? 0.24 : 0.14;
    ctx.lineWidth = isDeep ? 1.8 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(
      x + Math.sin(i * 0.5) * 2.5,
      170,
      x - Math.sin(i * 0.5) * 2.5,
      340,
      x,
      512
    );
    ctx.stroke();
  }
  ctx.globalAlpha = 1.0;

  // Soft crown specular halo band
  const sheenGrad = ctx.createLinearGradient(0, 90, 0, 260);
  sheenGrad.addColorStop(0, 'rgba(255,255,255,0)');
  sheenGrad.addColorStop(0.5, 'rgba(255,255,255,0.11)');
  sheenGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheenGrad;
  ctx.fillRect(0, 90, 512, 170);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

// High-resolution 512x512 Pixar 3D Eyeball Iris Texture (equirectangular aspect compensated)
function paint3DIrisTexture(
  eyePrimary = '#3b2214',
  eyeSecondary = '#8c5330',
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#fcfdff';
  ctx.fillRect(0, 0, 512, 512);

  const topShadow = ctx.createLinearGradient(0, 0, 0, 220);
  topShadow.addColorStop(0, 'rgba(72, 48, 42, 0.24)');
  topShadow.addColorStop(0.55, 'rgba(72, 48, 42, 0.06)');
  topShadow.addColorStop(1, 'rgba(72, 48, 42, 0)');
  ctx.fillStyle = topShadow;
  ctx.fillRect(0, 0, 512, 220);

  ctx.save();
  ctx.translate(256, 256);
  ctx.scale(0.5, 1.0);

  const irisR = 114;

  ctx.fillStyle = '#140c09';
  ctx.beginPath();
  ctx.arc(0, 0, irisR + 5, 0, Math.PI * 2);
  ctx.fill();

  const iGrad = ctx.createLinearGradient(0, -irisR, 0, irisR);
  iGrad.addColorStop(0, '#120a07');
  iGrad.addColorStop(0.32, eyePrimary);
  iGrad.addColorStop(0.72, eyePrimary);
  iGrad.addColorStop(1, eyeSecondary);
  ctx.fillStyle = iGrad;
  ctx.beginPath();
  ctx.arc(0, 0, irisR, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, irisR, 0, Math.PI * 2);
  ctx.clip();

  ctx.strokeStyle = eyeSecondary;
  ctx.globalAlpha = 0.16;
  ctx.lineWidth = 3;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (irisR * 0.42), Math.sin(a) * (irisR * 0.42));
    ctx.lineTo(Math.cos(a) * (irisR * 0.94), Math.sin(a) * (irisR * 0.94));
    ctx.stroke();
  }
  ctx.globalAlpha = 1.0;

  const glowGrad = ctx.createRadialGradient(0, irisR * 0.48, 8, 0, irisR * 0.48, irisR * 0.72);
  glowGrad.addColorStop(0, eyeSecondary + 'dd');
  glowGrad.addColorStop(0.65, eyeSecondary + '44');
  glowGrad.addColorStop(1, eyeSecondary + '00');
  ctx.fillStyle = glowGrad;
  ctx.beginPath();
  ctx.ellipse(0, irisR * 0.44, irisR * 0.72, irisR * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#090605';
  ctx.beginPath();
  ctx.arc(0, -2, irisR * 0.5, 0, Math.PI * 2);
  ctx.fill();

  const lidGrad = ctx.createLinearGradient(0, -irisR, 0, -irisR * 0.15);
  lidGrad.addColorStop(0, 'rgba(10, 6, 4, 0.42)');
  lidGrad.addColorStop(1, 'rgba(10, 6, 4, 0)');
  ctx.fillStyle = lidGrad;
  ctx.fillRect(-irisR, -irisR, irisR * 2, irisR * 0.9);

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(-irisR * 0.34, -irisR * 0.34, irisR * 0.25, irisR * 0.21, -0.35, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.92;
  ctx.beginPath();
  ctx.arc(irisR * 0.3, irisR * 0.34, irisR * 0.105, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1.0;

  ctx.restore();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

// Variable-radius tapered 3D tube for sleek Pixar eyelashes & sculpted 3D eyebrows
function createTaperedTubeGeometry(
  curve: THREE.Curve<THREE.Vector3>,
  tubularSegments = 24,
  radiusFn: (t: number) => number = () => 0.012,
  radialSegments = 10,
  flattenZ = 0.65
): THREE.BufferGeometry {
  const geo = new THREE.TubeGeometry(curve, tubularSegments, 1.0, radialSegments, false);
  const pos = geo.attributes.position;
  const center = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const ringStride = radialSegments + 1;

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, center);
    const r = Math.max(0.0012, radiusFn(t));
    for (let j = 0; j < ringStride; j++) {
      const idx = i * ringStride + j;
      offset.set(pos.getX(idx) - center.x, pos.getY(idx) - center.y, pos.getZ(idx) - center.z);
      pos.setXYZ(
        idx,
        center.x + offset.x * r,
        center.y + offset.y * r,
        center.z + offset.z * r * flattenZ
      );
    }
  }
  geo.computeVertexNormals();
  return geo;
}

// Smooth continuous tapered Pixar limb LatheGeometry (hemispherical caps, zero blocky seams)
function createTaperedLimbGeometry(
  length: number,
  rTop: number,
  rMid: number,
  rBot: number,
  radialSegs = 22,
  capSteps = 7
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= capSteps; i++) {
    const a = (i / capSteps) * (Math.PI / 2);
    const r = Math.max(0.001, Math.sin(a) * rBot);
    const y = -length - Math.cos(a) * rBot;
    pts.push(new THREE.Vector2(r, y));
  }
  const shaftSteps = 10;
  for (let i = 1; i < shaftSteps; i++) {
    const t = i / shaftSteps;
    const y = -length * (1 - t);
    const omt = 1 - t;
    const r = omt * omt * rBot + 2 * omt * t * rMid + t * t * rTop;
    pts.push(new THREE.Vector2(Math.max(0.002, r), y));
  }
  for (let i = 0; i <= capSteps; i++) {
    const a = (i / capSteps) * (Math.PI / 2);
    const r = Math.max(0.001, Math.cos(a) * rTop);
    const y = Math.sin(a) * rTop;
    pts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  geo.computeVertexNormals();
  return geo;
}

// Clean Skin, Soft Eye-Socket Cushion, Cheek Blush, Species Markings & Sculpted Smile Texture
// (Actual eyes, eyelids, lashes & brows are true 3D sculpted meshes!)
function paintAnimeFaceTexture(bp: Sumo3DBlueprint, maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const pal = bp.palette;
  const fp = bp.facePaint;
  const pr = bp.proportions;
  const species = bp.species || 'human_rikishi';

  const skin = pal.skin || '#f6b692';
  const skinShadow = pal.skinShadow || '#d98a63';
  const blushColor = pal.blushColor || '#f4837d';

  const hWidth = (pr.headWidth || 1.02) * (1 + (pr.cheekFullness || 0.34) * 0.06);
  const hHeight = pr.headHeight || 0.99;
  const uvScaleX = Math.max(0.4, Math.min(0.5, hHeight / (2.0 * hWidth)));

  const bgGrad = ctx.createLinearGradient(0, 0, 0, 1024);
  bgGrad.addColorStop(0, skin);
  bgGrad.addColorStop(0.76, skin);
  bgGrad.addColorStop(1, skinShadow);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1024, 1024);

  const cx = 512;
  const eyeY = 508;
  const spacing = 54 * (fp.eyeSpacing || 1.0);
  const eyeScale = fp.eyeSize || 1.08;

  if (fp.faceMarkings === 'panda_patches' || species === 'panda') {
    [-1, 1].forEach((dir) => {
      ctx.save();
      ctx.translate(cx + dir * spacing, eyeY + 10);
      ctx.scale(uvScaleX, 1.0);
      ctx.rotate(dir * 0.22);
      const pGrad = ctx.createRadialGradient(0, 0, 22 * eyeScale, 0, 4, 82 * eyeScale);
      pGrad.addColorStop(0, '#271e1a');
      pGrad.addColorStop(0.76, '#312621');
      pGrad.addColorStop(0.92, 'rgba(49, 38, 33, 0.55)');
      pGrad.addColorStop(1, 'rgba(49, 38, 33, 0)');
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.ellipse(0, 2, 82 * eyeScale, 74 * eyeScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  } else if (species === 'hamster' || species === 'shiba') {
    ctx.save();
    ctx.translate(cx, eyeY + 74);
    ctx.scale(uvScaleX, 1.0);
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.ellipse(0, 0, 195, 86, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (fp.faceMarkings === 'tiger_stripes' || species === 'tiger') {
    ctx.save();
    ctx.translate(cx, eyeY);
    ctx.scale(uvScaleX, 1.0);
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    [-42, 0, 42].forEach((dx) => {
      ctx.beginPath();
      ctx.moveTo(dx, -130);
      ctx.lineTo(dx * 0.75, -86);
      ctx.stroke();
    });
    ctx.restore();
  }

  // Soft orbital eye-socket shading behind 3D eyeballs
  if (fp.eyeStyle !== 'cyber_visor' && species !== 'panda') {
    [-1, 1].forEach((dir) => {
      ctx.save();
      ctx.translate(cx + dir * spacing, eyeY);
      ctx.scale(uvScaleX, 1.0);
      const sockGrad = ctx.createRadialGradient(0, -4, 14, 0, 0, 70 * eyeScale);
      sockGrad.addColorStop(0, 'rgba(130, 70, 48, 0.22)');
      sockGrad.addColorStop(0.65, 'rgba(130, 70, 48, 0.08)');
      sockGrad.addColorStop(1, 'rgba(130, 70, 48, 0)');
      ctx.fillStyle = sockGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, 70 * eyeScale, 66 * eyeScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  if (fp.blushStyle !== 'none') {
    [-1, 1].forEach((dir) => {
      const bx = cx + dir * (spacing + 26);
      const by = eyeY + 66;
      ctx.save();
      ctx.translate(bx, by);
      ctx.scale(uvScaleX, 1.0);
      const bGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, 58);
      bGrad.addColorStop(0, blushColor + '98');
      bGrad.addColorStop(0.55, blushColor + '44');
      bGrad.addColorStop(1, blushColor + '00');
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, 60, 40, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  // Warm Pixar Smile
  const mouthY = eyeY + 86;
  ctx.save();
  ctx.translate(cx, mouthY);
  ctx.scale(uvScaleX, 1.0);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const ms = fp.mouthStyle || 'confident_grin';

  if (ms === 'cat_smile') {
    ctx.strokeStyle = '#8c4a32';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-36, -3);
    ctx.quadraticCurveTo(-18, 15, 0, 2);
    ctx.quadraticCurveTo(18, 15, 36, -3);
    ctx.stroke();
  } else if (ms === 'battle_shout') {
    ctx.fillStyle = '#9f1239';
    ctx.strokeStyle = '#3b1c24';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.ellipse(0, 6, 36, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.ellipse(0, 14, 20, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-22, -10, 44, 8);
    ctx.beginPath();
    ctx.ellipse(0, 6, 36, 22, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(255, 228, 208, 0.55)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-34, 5);
    ctx.quadraticCurveTo(0, 21, 34, 5);
    ctx.stroke();

    ctx.strokeStyle = '#b06448';
    ctx.lineWidth = 6.8;
    ctx.beginPath();
    ctx.moveTo(-42, -3);
    ctx.quadraticCurveTo(0, 16, 42, -3);
    ctx.stroke();

    ctx.strokeStyle = '#c47558';
    ctx.lineWidth = 4.2;
    [-1, 1].forEach((dir) => {
      ctx.beginPath();
      ctx.arc(
        dir * 45,
        -5,
        8,
        dir === -1 ? Math.PI * 0.65 : Math.PI * 1.85,
        dir === -1 ? Math.PI * 1.15 : Math.PI * 2.35
      );
      ctx.stroke();
    });
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function paintOutfitTexture(bp: Sumo3DBlueprint, maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const pal = bp.palette;
  const op = bp.outfitPattern;
  const primary = pal.primaryOutfit || '#1d4ed8';
  const secondary = pal.secondaryOutfit || '#f8fafc';
  const accent = pal.accent || '#eab308';
  const type = op.type || 'sumo_mawashi';

  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 512, 512);

  if (type === 'sumo_mawashi') {
    for (let y = 0; y < 512; y += 24) {
      const foldGrad = ctx.createLinearGradient(0, y, 0, y + 24);
      foldGrad.addColorStop(0, 'rgba(255,255,255,0.09)');
      foldGrad.addColorStop(0.5, 'rgba(0,0,0,0)');
      foldGrad.addColorStop(1, 'rgba(0,0,0,0.14)');
      ctx.fillStyle = foldGrad;
      ctx.fillRect(0, y, 512, 24);
    }
  } else if (type === 'kimono_robe') {
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 3;
    for (let y = 0; y < 512; y += 48) {
      for (let x = 0; x < 512; x += 48) {
        ctx.beginPath();
        ctx.arc(x, y, 22, 0, Math.PI);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 24;
    ctx.beginPath();
    ctx.moveTo(205, 0);
    ctx.lineTo(256, 210);
    ctx.lineTo(307, 0);
    ctx.stroke();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(214, 0);
    ctx.lineTo(256, 188);
    ctx.lineTo(298, 0);
    ctx.stroke();
  } else if (type === 'fantasy_armor') {
    ctx.fillStyle = secondary;
    ctx.fillRect(190, 40, 132, 200);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6;
    ctx.strokeRect(190, 40, 132, 200);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 320, 512, 26);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function paintPandaTorsoTexture(
  whiteFurHex = '#f8fafc',
  _darkFurHex = '#2e241f',
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  const bellyGrad = ctx.createLinearGradient(0, 0, 0, 1024);
  bellyGrad.addColorStop(0, '#ffffff');
  bellyGrad.addColorStop(0.55, whiteFurHex);
  bellyGrad.addColorStop(0.85, '#f1f5f9');
  bellyGrad.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = bellyGrad;
  ctx.fillRect(0, 0, 1024, 1024);

  const tummyGlow = ctx.createRadialGradient(512, 540, 40, 512, 540, 380);
  tummyGlow.addColorStop(0, 'rgba(255, 255, 255, 0.65)');
  tummyGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = tummyGlow;
  ctx.fillRect(0, 0, 1024, 1024);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// 15-BONE THREE.JS 3D CHARACTER RIG BUILDER
// ============================================================================
export interface Sumo3DRiggedCharacter {
  root: THREE.Group;
  baseRootY: number;
  bones: Record<string, THREE.Object3D>;
  textures: THREE.Texture[];
  impactGroup: THREE.Group;
  stunStarsGroup: THREE.Group;
  iceBlockMesh: THREE.Mesh;
}

function createCustomPartGeometry(type: string): THREE.BufferGeometry {
  switch (type) {
    case 'headband_wrap': {
      const pts = [
        new THREE.Vector2(0.455, -0.050),
        new THREE.Vector2(0.478, -0.036),
        new THREE.Vector2(0.484, 0.0),
        new THREE.Vector2(0.478, 0.036),
        new THREE.Vector2(0.455, 0.050),
      ];
      return new THREE.LatheGeometry(pts, 40);
    }
    case 'ribbon_tail': {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.08, -0.08, -0.14),
        new THREE.Vector3(0.14, -0.24, -0.26),
        new THREE.Vector3(0.19, -0.4, -0.32),
      ]);
      return new THREE.TubeGeometry(curve, 14, 0.036, 8, false);
    }
    case 'animal_ear': {
      const shape = new THREE.Shape();
      shape.moveTo(-0.14, 0);
      shape.quadraticCurveTo(-0.12, 0.24, 0, 0.36);
      shape.quadraticCurveTo(0.12, 0.24, 0.14, 0);
      shape.closePath();
      const g = new THREE.ExtrudeGeometry(shape, {
        depth: 0.07,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.025,
        bevelSegments: 2,
      });
      g.translate(0, -0.02, -0.035);
      return g;
    }
    case 'crown_band': {
      const pts = [
        new THREE.Vector2(0.24, 0),
        new THREE.Vector2(0.27, 0.06),
        new THREE.Vector2(0.31, 0.18),
        new THREE.Vector2(0.25, 0.18),
        new THREE.Vector2(0.22, 0.02),
      ];
      return new THREE.LatheGeometry(pts, 7);
    }
    case 'tail_curved': {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0.06, -0.22),
        new THREE.Vector3(0.06, 0.24, -0.44),
        new THREE.Vector3(0.12, 0.46, -0.38),
      ]);
      return new THREE.TubeGeometry(curve, 18, 0.11, 10, false);
    }
    case 'shoulder_pauldron':
      return new THREE.SphereGeometry(0.22, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62);
    default:
      return new THREE.SphereGeometry(0.2, 20, 16);
  }
}

let sharedCelGradientMap: THREE.DataTexture | null = null;
function getCelGradientMap(): THREE.DataTexture {
  if (!sharedCelGradientMap) {
    // Smooth 64-step studio cel ramp matching FORM3D Character Library shading
    const steps = 64;
    const ramp = new Uint8Array(steps);
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const smooth = Math.pow(t, 0.72);
      ramp[i] = Math.round(138 + smooth * 117);
    }
    const tex = new THREE.DataTexture(ramp, steps, 1, THREE.RedFormat);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    sharedCelGradientMap = tex;
  }
  return sharedCelGradientMap;
}

function createStudioMaterial(
  colorHex: string,
  matType = 'toon_matte',
  mapTex: THREE.Texture | null = null
): THREE.Material {
  const finalColor = mapTex ? '#ffffff' : colorHex;
  if (matType === 'emissive_glow') {
    return new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.68,
      roughness: 0.25,
      metalness: 0.08,
    });
  }
  if (matType === 'metallic_accent') {
    return new THREE.MeshToonMaterial({
      color: finalColor,
      map: mapTex,
      gradientMap: getCelGradientMap(),
    });
  }
  return new THREE.MeshToonMaterial({
    color: finalColor,
    map: mapTex,
    gradientMap: getCelGradientMap(),
  });
}

export function buildSumo3DCharacterMesh(
  rawBp: Sumo3DBlueprint,
  maxAniso = 4,
  isSoftwareGl = false
): Sumo3DRiggedCharacter {
  const bp = normalizeSumo3DBlueprint(rawBp);
  const pal = bp.palette;
  const pr = bp.proportions;
  const op = bp.outfitPattern;
  const sd = bp.surfaceDetail || { subdivisionLevel: 2, reliefDepth: 1.2, muscleDefinition: 1.1 };
  const subMult = isSoftwareGl ? 0.85 : sd.subdivisionLevel === 3 ? 1.45 : 1.15;
  const muscleDef = Number(sd.muscleDefinition || 1.1);
  const relief = Number(sd.reliefDepth || 1.2);
  const species = bp.species || 'human_rikishi';

  const textures: THREE.Texture[] = [];
  const faceTex = paintAnimeFaceTexture(bp, maxAniso);
  const irisTex = paint3DIrisTexture(
    pal.eyeColor || '#3b2214',
    pal.eyeSecondary || '#784426',
    maxAniso
  );
  const hairTex = paintHairStrandTexture(pal.hair, pal.hairHighlight, maxAniso);
  const outfitTex = paintOutfitTexture(bp, maxAniso);
  textures.push(faceTex, irisTex, hairTex, outfitTex);

  const isPanda = species === 'panda';
  const isAnimalMuzzle = ['panda', 'hamster', 'shiba', 'tiger', 'bear', 'kitsune', 'neko'].includes(
    species
  );
  const isSumoBody =
    op.type === 'sumo_mawashi' ||
    ['human_rikishi', 'panda', 'shiba', 'tiger', 'bear', 'hamster'].includes(species);

  const pandaFurHex =
    isPanda && pal.hair && pal.hair !== '#18181b' ? pal.hair : '#2e241f';

  let pandaTorsoMat: THREE.Material | null = null;
  if (isPanda) {
    const pandaTex = paintPandaTorsoTexture(pal.skin || '#f8fafc', pandaFurHex, maxAniso);
    textures.push(pandaTex);
    pandaTorsoMat = createStudioMaterial('#ffffff', 'toon_matte', pandaTex);
  }

  const skinMat = createStudioMaterial(pal.skin, 'toon_matte');
  const skinShadowMat = createStudioMaterial(pal.skinShadow || '#d98a63', 'toon_matte');
  const faceMat = createStudioMaterial('#ffffff', 'toon_matte', faceTex);
  const hairMat = createStudioMaterial('#ffffff', 'toon_glossy', hairTex);
  const hairHighMat = createStudioMaterial(pal.hairHighlight || '#5c432c', 'emissive_glow');
  const outfitMat = createStudioMaterial('#ffffff', 'toon_matte', outfitTex);
  const primaryOutfitSolidMat = createStudioMaterial(pal.primaryOutfit, 'toon_glossy');
  const secondaryOutfitMat = createStudioMaterial(pal.secondaryOutfit || '#f8fafc', 'toon_matte');
  const beltMat = createStudioMaterial(pal.primaryOutfit, 'toon_glossy');
  const accentMat = createStudioMaterial(pal.accent || '#eab308', 'metallic_accent');
  const whiteTapeMat = createStudioMaterial('#ffffff', 'toon_matte');
  const pandaDarkBrownMat = createStudioMaterial(pandaFurHex, 'toon_matte');

  const eyeballMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    map: irisTex,
    roughness: 0.05,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.3,
  });
  const lashMat = new THREE.MeshStandardMaterial({
    color: '#171110',
    roughness: 0.36,
    metalness: 0.04,
  });
  const browColorHex = (() => {
    const c = new THREE.Color(isPanda ? pandaFurHex : pal.hair || '#1c1815');
    const lum = c.r * 0.299 + c.g * 0.587 + c.b * 0.114;
    if (lum > 0.62) {
      c.multiplyScalar(0.45);
      return '#' + c.getHexString();
    }
    return isPanda ? pandaFurHex : pal.hair || '#1c1815';
  })();
  const browMat = createStudioMaterial(browColorHex, 'toon_matte');

  const defaultArmColor = isPanda ? pandaFurHex : isSumoBody ? pal.skin : pal.primaryOutfit;
  const defaultLegColor = isPanda ? pandaFurHex : isSumoBody ? pal.skin : pal.secondaryOutfit;
  const armMat = createStudioMaterial(defaultArmColor, 'toon_matte');
  const legMat = createStudioMaterial(defaultLegColor, 'toon_matte');
  const shoeMat = createStudioMaterial(pal.primaryOutfit, 'toon_glossy');

  const attachMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    partGroup = 'body'
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = !isSoftwareGl && partGroup !== 'face';
    m.receiveShadow = !isSoftwareGl && partGroup !== 'face' && partGroup !== 'headgear';
    parent.add(m);
    return m;
  };

  const root = new THREE.Group();
  root.name = bp.title || 'Sumo3D_Character';

  // ==========================================================================
  // 19-BONE ARTICULATED SKELETON (True THREE.Bone Hierarchy for SkinnedMesh)
  // ==========================================================================
  const hips = new THREE.Bone();
  hips.name = 'hips';
  hips.position.set(0, (isSumoBody ? 0.58 : 0.66) * pr.legLength, 0);
  root.add(hips);

  const spine = new THREE.Bone();
  spine.name = 'spine';
  spine.position.set(0, 0.14 * pr.torsoHeight, 0);
  hips.add(spine);

  const chest = new THREE.Bone();
  chest.name = 'chest';
  chest.position.set(0, 0.2 * pr.torsoHeight, 0);
  spine.add(chest);

  const neck = new THREE.Bone();
  neck.name = 'neck';
  neck.position.set(0, 0.41 * pr.torsoHeight, 0);
  chest.add(neck);

  const head = new THREE.Bone();
  head.name = 'head';
  head.position.set(0, 0.045 + 0.345 * pr.headScale, isSumoBody ? 0.01 : 0);
  head.scale.setScalar(pr.headScale);
  neck.add(head);

  const shoulderSpan = (isSumoBody ? 0.315 : 0.33) * pr.torsoWidth;
  const upperArmLen = 0.23 * pr.armLength;
  const foreArmLen = 0.21 * pr.armLength;

  const leftShoulder = new THREE.Bone();
  leftShoulder.name = 'leftShoulder';
  leftShoulder.position.set(-shoulderSpan, 0.235 * pr.torsoHeight, 0.008);
  chest.add(leftShoulder);

  const leftArm = new THREE.Bone();
  leftArm.name = 'leftArm';
  leftShoulder.add(leftArm);

  const leftForearm = new THREE.Bone();
  leftForearm.name = 'leftForearm';
  leftForearm.position.set(0, -upperArmLen, 0.008);
  leftArm.add(leftForearm);

  const leftHand = new THREE.Bone();
  leftHand.name = 'leftHand';
  leftHand.position.set(0, -foreArmLen, 0.012);
  leftForearm.add(leftHand);

  const rightShoulder = new THREE.Bone();
  rightShoulder.name = 'rightShoulder';
  rightShoulder.position.set(shoulderSpan, 0.235 * pr.torsoHeight, 0.008);
  chest.add(rightShoulder);

  const rightArm = new THREE.Bone();
  rightArm.name = 'rightArm';
  rightShoulder.add(rightArm);

  const rightForearm = new THREE.Bone();
  rightForearm.name = 'rightForearm';
  rightForearm.position.set(0, -upperArmLen, 0.008);
  rightArm.add(rightForearm);

  const rightHand = new THREE.Bone();
  rightHand.name = 'rightHand';
  rightHand.position.set(0, -foreArmLen, 0.012);
  rightForearm.add(rightHand);

  const legSpread = isSumoBody ? 0.195 : 0.172;
  const thighLen = 0.235 * pr.legLength;
  const shinLen = 0.22 * pr.legLength;

  const leftLeg = new THREE.Bone();
  leftLeg.name = 'leftLeg';
  leftLeg.position.set(-legSpread * pr.torsoWidth, -0.04, 0.01);
  hips.add(leftLeg);

  const leftShin = new THREE.Bone();
  leftShin.name = 'leftShin';
  leftShin.position.set(0, -thighLen, 0);
  leftLeg.add(leftShin);

  const leftFoot = new THREE.Bone();
  leftFoot.name = 'leftFoot';
  leftFoot.position.set(0, -shinLen, 0.025 * pr.footScale);
  leftShin.add(leftFoot);

  const rightLeg = new THREE.Bone();
  rightLeg.name = 'rightLeg';
  rightLeg.position.set(legSpread * pr.torsoWidth, -0.04, 0.01);
  hips.add(rightLeg);

  const rightShin = new THREE.Bone();
  rightShin.name = 'rightShin';
  rightShin.position.set(0, -thighLen, 0);
  rightLeg.add(rightShin);

  const rightFoot = new THREE.Bone();
  rightFoot.name = 'rightFoot';
  rightFoot.position.set(0, -shinLen, 0.025 * pr.footScale);
  rightShin.add(rightFoot);

  // Ordered Skeleton Bone Table:
  // 0:hips, 1:spine, 2:chest, 3:neck, 4:head,
  // 5:leftShoulder, 6:leftArm, 7:leftForearm, 8:leftHand,
  // 9:rightShoulder, 10:rightArm, 11:rightForearm, 12:rightHand,
  // 13:leftLeg, 14:leftShin, 15:leftFoot,
  // 16:rightLeg, 17:rightShin, 18:rightFoot
  const skeletonBones: THREE.Bone[] = [
    hips,
    spine,
    chest,
    neck,
    head,
    leftShoulder,
    leftArm,
    leftForearm,
    leftHand,
    rightShoulder,
    rightArm,
    rightForearm,
    rightHand,
    leftLeg,
    leftShin,
    leftFoot,
    rightLeg,
    rightShin,
    rightFoot,
  ];

  // ==========================================================================
  // 1. PINCH-FREE QUAD-SPHERE HEAD WITH 3D SCULPTED FACIAL TOPOGRAPHY
  // ==========================================================================
  const headR = 0.5;
  const fp = bp.facePaint;
  const eyeStyle = fp.eyeStyle || 'determined_sumo';
  const browStyle = fp.eyebrowStyle || 'thick_sumo';
  const eyeScale = Math.max(0.84, Math.min(1.18, Number(fp.eyeSize || 1.08)));
  const eyeSpreadX = 0.16 * pr.headWidth * (fp.eyeSpacing || 1.0);
  const eyeCenterY = 0.008 * pr.headHeight;
  const eyeR = 0.084 * eyeScale;
  const eyeRx = eyeR * 1.02;
  const eyeRy = eyeR * 1.05;
  const eyeRz = eyeR * 0.62;

  const evalHeadProfile = (y0: number) => {
    const lower = y0 < 0 ? Math.abs(y0) / headR : 0;
    const upper = y0 > 0 ? y0 / headR : 0;
    const cheekBoost =
      Math.exp(-Math.pow((y0 + 0.095) / 0.23, 2)) * (0.044 + pr.cheekFullness * 0.098);
    const craniumSoft = upper > 0.25 ? 1 - Math.pow(upper - 0.25, 1.5) * 0.062 : 1;
    const chinTaper = lower > 0.46 ? 1 - (lower - 0.46) * (0.165 - pr.cheekFullness * 0.05) : 1;
    const scaleX = (pr.headWidth * 1.02 + cheekBoost) * chinTaper * craniumSoft;
    const scaleY = pr.headHeight * 0.965;
    const scaleZ = (0.955 + cheekBoost * 0.34) * craniumSoft;
    return { scaleX, scaleY, scaleZ };
  };

  // Analytical 3D facial relief (recessed orbital sockets, superciliary brow ridge, zygomatic cheek apples, nasal bridge & chin pad)
  const evalFacialReliefZ = (px: number, py: number, zSign: number) => {
    if (zSign <= 0) return 0;
    const frontMask = Math.max(0, Math.min(1, zSign / 0.18));
    const dLeftEyeSq =
      Math.pow((px + eyeSpreadX) / (eyeRx * 1.22), 2) +
      Math.pow((py - eyeCenterY) / (eyeRy * 1.18), 2);
    const dRightEyeSq =
      Math.pow((px - eyeSpreadX) / (eyeRx * 1.22), 2) +
      Math.pow((py - eyeCenterY) / (eyeRy * 1.18), 2);
    const eyeSocketIndent =
      (Math.exp(-dLeftEyeSq * 1.45) + Math.exp(-dRightEyeSq * 1.45)) * 0.0115;

    const browArcY =
      eyeCenterY + eyeRy * 1.28 - Math.pow(Math.abs(px) / (0.28 * pr.headWidth), 2) * 0.014;
    const browRidge =
      Math.exp(-Math.pow((py - browArcY) / 0.036, 2)) *
      Math.exp(-Math.pow(px / (0.28 * pr.headWidth), 4)) *
      0.0105 *
      Math.min(1.25, relief);

    const cheekApple =
      (Math.exp(-Math.pow((px + 0.205 * pr.headWidth) / 0.105, 2)) +
        Math.exp(-Math.pow((px - 0.205 * pr.headWidth) / 0.105, 2))) *
      Math.exp(-Math.pow((py + 0.072 * pr.headHeight) / 0.092, 2)) *
      (0.008 + pr.cheekFullness * 0.014);

    const noseBridge =
      Math.exp(-Math.pow(px / 0.04, 2)) *
      Math.exp(-Math.pow((py + 0.016 * pr.headHeight) / 0.052, 2)) *
      0.0075;

    const chinPad =
      Math.exp(-Math.pow(px / 0.092, 2)) *
      Math.exp(-Math.pow((py + 0.33 * pr.headHeight) / 0.072, 2)) *
      0.0085;

    return (browRidge + cheekApple + noseBridge + chinPad - eyeSocketIndent) * frontMask;
  };

  // Normalized Spherified Cube (Quad-Sphere) Head Geometry — 100% uniform quad topology & zero polar pinching
  const quadSegs = Math.max(16, Math.round(24 * subMult));
  const headGeo = new THREE.BoxGeometry(1, 1, 1, quadSegs, quadSegs, quadSegs);
  const hPos = headGeo.attributes.position;
  const hUv = headGeo.attributes.uv;
  for (let i = 0; i < hPos.count; i++) {
    const cx = hPos.getX(i) * 2;
    const cy = hPos.getY(i) * 2;
    const cz = hPos.getZ(i) * 2;
    const x2 = cx * cx;
    const y2 = cy * cy;
    const z2 = cz * cz;
    const sx = cx * Math.sqrt(Math.max(0, 1 - y2 * 0.5 - z2 * 0.5 + (y2 * z2) / 3));
    const sy = cy * Math.sqrt(Math.max(0, 1 - z2 * 0.5 - x2 * 0.5 + (z2 * x2) / 3));
    const sz = cz * Math.sqrt(Math.max(0, 1 - x2 * 0.5 - y2 * 0.5 + (x2 * y2) / 3));

    const u = 0.5 + Math.atan2(sx, sz) / (Math.PI * 2);
    const v = 0.5 + Math.asin(Math.max(-1, Math.min(1, sy))) / Math.PI;
    hUv.setXY(i, u, v);

    const x0 = sx * headR;
    const y0 = sy * headR;
    const z0 = sz * headR;
    const { scaleX, scaleY, scaleZ } = evalHeadProfile(y0);
    const px = x0 * scaleX;
    const py = y0 * scaleY;
    const pz = z0 * scaleZ + evalFacialReliefZ(px, py, sz);
    hPos.setXYZ(i, px, py, pz);
  }
  hUv.needsUpdate = true;
  headGeo.computeVertexNormals();
  attachMesh(head, headGeo, faceMat, 'face');

  const getHeadRadiiAtY = (ty: number) => {
    const scaleY = pr.headHeight * 0.965;
    const y0 = Math.max(-headR * 0.98, Math.min(headR * 0.98, ty / Math.max(0.5, scaleY)));
    const { scaleX, scaleZ } = evalHeadProfile(y0);
    const baseR = Math.sqrt(Math.max(0.005, headR * headR - y0 * y0));
    return { rx: baseR * scaleX, rz: baseR * scaleZ, scaleX, scaleZ, y0 };
  };

  const getHeadSurfaceZ = (tx: number, ty: number) => {
    const { scaleX, scaleZ, y0 } = getHeadRadiiAtY(ty);
    const x0 = tx / Math.max(0.5, scaleX);
    const z0 = Math.sqrt(Math.max(0.008, headR * headR - x0 * x0 - y0 * y0));
    return z0 * scaleZ + evalFacialReliefZ(tx, ty, z0 / headR);
  };

  // 1B. Sculpted 3D Nose / Dual-Lobed Animal Muzzle Snout
  if (isAnimalMuzzle) {
    const muzzleColor = ['panda', 'hamster', 'shiba', 'tiger'].includes(species)
      ? '#ffffff'
      : species === 'bear'
        ? '#fde68a'
        : pal.skin;
    const muzzleMat = createStudioMaterial(muzzleColor, 'toon_matte');
    const muzzleY = -0.066 * pr.headHeight;
    const muzzleSurfZ = getHeadSurfaceZ(0, muzzleY);

    // Dual-lobed sculpted animal snout cushion with central philtrum groove
    const muzzleGeo = new THREE.SphereGeometry(0.106, 26, 20);
    const mPos = muzzleGeo.attributes.position;
    for (let i = 0; i < mPos.count; i++) {
      const mx = mPos.getX(i) * 1.22;
      const my = mPos.getY(i) * 0.82;
      let mz = mPos.getZ(i) * 0.62;
      if (mz > 0) {
        const philtrumIndent = Math.exp(-Math.pow(mx / 0.022, 2)) * 0.009;
        const cheekPuff =
          (Math.exp(-Math.pow((mx - 0.048) / 0.045, 2)) +
            Math.exp(-Math.pow((mx + 0.048) / 0.045, 2))) *
          0.008;
        mz += cheekPuff - philtrumIndent;
      }
      mPos.setXYZ(i, mx, my, mz);
    }
    muzzleGeo.computeVertexNormals();
    const muzzle = attachMesh(head, muzzleGeo, muzzleMat, 'face');
    muzzle.position.set(0, muzzleY, muzzleSurfZ - 0.02);

    const noseColor = ['hamster', 'neko'].includes(species) ? '#fb7185' : '#18181b';
    const noseGeo = new THREE.SphereGeometry(0.036, 20, 16);
    noseGeo.scale(1.24, 0.84, 0.76);
    const nose = attachMesh(
      head,
      noseGeo,
      createStudioMaterial(noseColor, 'toon_glossy'),
      'face'
    );
    nose.position.set(0, -0.042 * pr.headHeight, muzzleSurfZ + 0.042);
  } else {
    // Sculpted 3D cartoon nose with soft bridge and nostril alar wings
    const noseY = -0.052 * pr.headHeight;
    const noseZ = getHeadSurfaceZ(0, noseY);
    const noseGeo = new THREE.SphereGeometry(0.035, 24, 18);
    const nPos = noseGeo.attributes.position;
    for (let i = 0; i < nPos.count; i++) {
      let nx = nPos.getX(i) * 1.34;
      const ny = nPos.getY(i) * 0.86;
      const nz = nPos.getZ(i) * 0.8;
      if (ny < 0) nx *= 1.12; // subtle alar wing flare at base of nose
      nPos.setXYZ(i, nx, ny, nz);
    }
    noseGeo.computeVertexNormals();
    const nose = attachMesh(head, noseGeo, skinMat, 'face');
    nose.position.set(0, noseY, noseZ + 0.005);
  }

  // 1C. Sculpted 3D Mouth, Lips & Oral Cavity Rig (Visible in Shaded, Clay & Wireframe modes)
  const mouthRig = new THREE.Group();
  mouthRig.name = 'mouthRig';
  const mouthCenterY = -0.148 * pr.headHeight;
  const mouthCenterZ = getHeadSurfaceZ(0, mouthCenterY);
  mouthRig.position.set(0, mouthCenterY, mouthCenterZ);
  head.add(mouthRig);

  const mouthStyle = fp.mouthStyle || 'confident_grin';
  const lipColorHex = isPanda ? '#382c26' : '#b86449';
  const lipMat = createStudioMaterial(lipColorHex, 'toon_matte');
  const cavityMat = createStudioMaterial('#7f1d1d', 'toon_matte');
  const tongueMat = createStudioMaterial('#fb7185', 'toon_matte');
  const teethMat = createStudioMaterial('#ffffff', 'toon_glossy');

  if (mouthStyle === 'battle_shout') {
    const cavGeo = new THREE.SphereGeometry(0.068, 22, 16);
    cavGeo.scale(1.22, 0.78, 0.34);
    const cavMesh = attachMesh(mouthRig, cavGeo, cavityMat, 'face');
    cavMesh.position.set(0, -0.004, -0.006);

    const teethGeo = new THREE.BoxGeometry(0.095, 0.018, 0.022, 6, 1, 1);
    const teethMesh = attachMesh(mouthRig, teethGeo, teethMat, 'face');
    teethMesh.position.set(0, 0.018, 0.008);

    const tongueGeo = new THREE.SphereGeometry(0.042, 16, 12);
    tongueGeo.scale(1.15, 0.52, 0.45);
    const tongueMesh = attachMesh(mouthRig, tongueGeo, tongueMat, 'face');
    tongueMesh.position.set(0, -0.022, 0.006);

    const lipLoopPts: THREE.Vector3[] = [];
    for (let s = 0; s <= 20; s++) {
      const a = (s / 20) * Math.PI * 2;
      const lx = Math.cos(a) * 0.076;
      const ly = Math.sin(a) * 0.046 - 0.004;
      const lz = getHeadSurfaceZ(lx, mouthCenterY + ly) - mouthCenterZ + 0.006;
      lipLoopPts.push(new THREE.Vector3(lx, ly, lz));
    }
    const lipRimGeo = createTaperedTubeGeometry(
      new THREE.CatmullRomCurve3(lipLoopPts, true),
      28,
      () => 0.0075,
      8,
      0.68
    );
    attachMesh(mouthRig, lipRimGeo, lipMat, 'face');
  } else if (mouthStyle === 'cat_smile' || isAnimalMuzzle) {
    [-1, 1].forEach((dir) => {
      const lobePts = [
        new THREE.Vector3(0, 0.008, 0.018),
        new THREE.Vector3(dir * 0.036, -0.012, 0.015),
        new THREE.Vector3(dir * 0.072, 0.006, 0.006),
      ];
      const lobeGeo = createTaperedTubeGeometry(
        new THREE.CatmullRomCurve3(lobePts),
        14,
        (t) => 0.0045 + Math.sin(t * Math.PI) * 0.0045,
        8,
        0.65
      );
      attachMesh(mouthRig, lobeGeo, lipMat, 'face');
    });
  } else {
    // Expressive Sculpted Pixar Grin with Upper Lip Bow, Lower Lip Cushion & Corner Dimples
    const smilePts: THREE.Vector3[] = [];
    for (let s = 0; s <= 12; s++) {
      const u = (s / 12 - 0.5) * 2;
      const lx = u * 0.088 * pr.headWidth;
      const ly = -0.024 * (1 - u * u) + 0.006 * u * u;
      const lz = getHeadSurfaceZ(lx, mouthCenterY + ly) - mouthCenterZ + 0.0055;
      smilePts.push(new THREE.Vector3(lx, ly, lz));
    }
    const smileGeo = createTaperedTubeGeometry(
      new THREE.CatmullRomCurve3(smilePts),
      22,
      (t) => 0.0038 + Math.sin(t * Math.PI) * 0.0068,
      8,
      0.65
    );
    attachMesh(mouthRig, smileGeo, lipMat, 'face');

    // Subtle lower lip cushion ridge
    const lowerLipPts: THREE.Vector3[] = [];
    for (let s = 0; s <= 8; s++) {
      const u = (s / 8 - 0.5) * 2;
      const lx = u * 0.056 * pr.headWidth;
      const ly = -0.034 - 0.008 * (1 - u * u);
      const lz = getHeadSurfaceZ(lx, mouthCenterY + ly) - mouthCenterZ + 0.0045;
      lowerLipPts.push(new THREE.Vector3(lx, ly, lz));
    }
    const lowerLipGeo = createTaperedTubeGeometry(
      new THREE.CatmullRomCurve3(lowerLipPts),
      14,
      (t) => 0.0025 + Math.sin(t * Math.PI) * 0.0065,
      8,
      0.58
    );
    attachMesh(mouthRig, lowerLipGeo, skinShadowMat, 'face');

    [-1, 1].forEach((dir) => {
      const cornerX = dir * 0.092 * pr.headWidth;
      const cornerY = 0.006;
      const cornerZ = getHeadSurfaceZ(cornerX, mouthCenterY + cornerY) - mouthCenterZ + 0.004;
      const dimpleGeo = new THREE.SphereGeometry(0.0075, 10, 8);
      dimpleGeo.scale(0.85, 1.35, 0.55);
      const dimple = attachMesh(mouthRig, dimpleGeo, lipMat, 'face');
      dimple.position.set(cornerX, cornerY, cornerZ);
      dimple.rotation.z = dir * -0.35;
    });
  }

  // 1D. Multi-Part Sculpted Anatomical Ears (Helix Rim, Concha Bowl, Tragus & Animal Fur Tufts)
  if (['panda', 'hamster', 'bear', 'tiger'].includes(species)) {
    const outerEarMat = isPanda ? pandaDarkBrownMat : skinMat;
    const innerEarMat = createStudioMaterial(
      isPanda ? '#4a3b32' : species === 'bear' ? '#d97706' : '#fda4af',
      'toon_matte'
    );
    [-1, 1].forEach((dir) => {
      const earGroup = new THREE.Group();
      earGroup.position.set(dir * 0.365 * pr.headWidth, 0.395 * pr.headHeight, -0.015);
      earGroup.rotation.set(0.06, -dir * 0.14, dir * -0.28);
      head.add(earGroup);

      // Thick beveled outer ear cup
      const earGeo = new THREE.SphereGeometry(0.146, 26, 20);
      const ePos = earGeo.attributes.position;
      for (let i = 0; i < ePos.count; i++) {
        const ex = ePos.getX(i) * 1.04;
        const ey = ePos.getY(i) * 1.0;
        let ez = ePos.getZ(i) * 0.58;
        const r2 = (ex * ex + ey * ey) / (0.146 * 0.146);
        if (ez > 0 && r2 < 0.55) {
          ez -= (0.55 - r2) * 0.045; // sculpted concha dish cavity
        }
        ePos.setXYZ(i, ex, ey, ez);
      }
      earGeo.computeVertexNormals();
      attachMesh(earGroup, earGeo, outerEarMat, 'headgear');

      const inGeo = new THREE.SphereGeometry(0.086, 18, 14);
      inGeo.scale(1.0, 0.98, 0.38);
      const inner = attachMesh(earGroup, inGeo, innerEarMat, 'headgear');
      inner.position.set(0, -0.004, 0.036);

      // Sculpted inner ear fur tuft
      const tuftCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-dir * 0.02, -0.04, 0.03),
        new THREE.Vector3(0, -0.01, 0.055),
        new THREE.Vector3(dir * 0.035, 0.015, 0.048),
      ]);
      const tuftGeo = createTaperedTubeGeometry(
        tuftCurve,
        10,
        (t) => (1 - t * 0.75) * 0.016,
        6,
        0.65
      );
      attachMesh(earGroup, tuftGeo, outerEarMat, 'headgear');
    });
  } else if (['human_rikishi', 'human_anime'].includes(species)) {
    [-1, 1].forEach((dir) => {
      const earGroup = new THREE.Group();
      earGroup.position.set(dir * 0.492 * pr.headWidth, -0.032, -0.015);
      earGroup.rotation.set(0.04, dir * 0.18, dir * -0.06);
      head.add(earGroup);

      // Sculpted ear base cartilage
      const earGeo = new THREE.SphereGeometry(0.104, 22, 18);
      earGeo.scale(0.58, 1.06, 0.66);
      attachMesh(earGroup, earGeo, skinMat, 'face');

      // Sculpted outer C-shaped Helix Rim
      const helixPts = [
        new THREE.Vector3(-dir * 0.01, 0.055, 0.032),
        new THREE.Vector3(dir * 0.032, 0.088, 0.012),
        new THREE.Vector3(dir * 0.054, 0.025, -0.008),
        new THREE.Vector3(dir * 0.042, -0.055, 0.005),
        new THREE.Vector3(dir * 0.012, -0.086, 0.022),
      ];
      const helixGeo = createTaperedTubeGeometry(
        new THREE.CatmullRomCurve3(helixPts),
        18,
        (t) => 0.014 + Math.sin(t * Math.PI) * 0.008,
        8,
        0.75
      );
      attachMesh(earGroup, helixGeo, skinMat, 'face');

      // Recessed inner Concha Bowl & Tragus Bump
      const innerCavityGeo = new THREE.SphereGeometry(0.056, 16, 12);
      innerCavityGeo.scale(0.5, 0.86, 0.4);
      const innerCavity = attachMesh(earGroup, innerCavityGeo, skinShadowMat, 'face');
      innerCavity.position.set(dir * 0.018, -0.004, 0.028);

      const tragusGeo = new THREE.SphereGeometry(0.018, 10, 8);
      const tragus = attachMesh(earGroup, tragusGeo, skinMat, 'face');
      tragus.position.set(-dir * 0.006, -0.012, 0.038);
    });
  }

  // 1E. True 3D Glossy Eyes, Flush Socket Seating, Natural Eyelids, Lashes & Eyebrows
  const eyelidMat = isPanda ? pandaDarkBrownMat : skinMat;
  const isCuteEye = ['anime_sparkle', 'chibi_glossy', 'cute_wink'].includes(eyeStyle);

  const leftEyelid = new THREE.Group();
  leftEyelid.name = 'leftEyelid';
  const rightEyelid = new THREE.Group();
  rightEyelid.name = 'rightEyelid';

  [-1, 1].forEach((dir) => {
    const ex = dir * eyeSpreadX;
    const ey = eyeCenterY;
    const surfZ = getHeadSurfaceZ(ex, ey);
    const eps = 0.02;
    const dZdX = (getHeadSurfaceZ(ex + eps, ey) - getHeadSurfaceZ(ex - eps, ey)) / (2 * eps);
    const dZdY = (getHeadSurfaceZ(ex, ey + eps) - getHeadSurfaceZ(ex, ey - eps)) / (2 * eps);
    const yawAngle = Math.atan2(-dZdX, 1.0) * 0.92;
    const pitchAngle = -Math.atan2(-dZdY, 1.0) * 0.85;

    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(ex, ey, surfZ - eyeRz * 0.68);
    eyeGroup.rotation.set(pitchAngle, yawAngle, 0);
    head.add(eyeGroup);

    const lidGroup = dir === -1 ? leftEyelid : rightEyelid;
    lidGroup.position.set(0, eyeRy * 0.95, 0);
    lidGroup.scale.set(1, 0.04, 1);
    eyeGroup.add(lidGroup);

    const ballGeo = new THREE.SphereGeometry(eyeR, 30, 22, -Math.PI / 2, Math.PI * 2);
    ballGeo.scale(1.02, 1.05, 0.62);
    attachMesh(eyeGroup, ballGeo, eyeballMat, 'face');

    // Sleek sculpted 3D tapered upper eyelash rim
    const lashPts: THREE.Vector3[] = [];
    for (let s = 0; s <= 12; s++) {
      const t = s / 12;
      const u = (t - 0.5) * 2;
      const flare = Math.max(0, t - 0.84) / 0.16;
      const lx = dir * (u * eyeRx * 1.02 + flare * eyeR * 0.11);
      const arch = Math.sqrt(Math.max(0.01, 1 - Math.min(0.97, u * u)));
      const ly = arch * eyeRy * 0.91 + flare * eyeR * 0.1 - eyeRy * 0.03;
      const radialSq = (lx / (eyeRx * 1.14)) ** 2 + (ly / (eyeRy * 1.14)) ** 2;
      const lz = Math.sqrt(Math.max(0.04, 1 - Math.min(0.95, radialSq))) * eyeRz + 0.005;
      lashPts.push(new THREE.Vector3(lx, ly, lz));
    }
    const upperLashCurve = new THREE.CatmullRomCurve3(lashPts);
    const upperLashGeo = createTaperedTubeGeometry(
      upperLashCurve,
      22,
      (t) => {
        const env = Math.pow(Math.sin(t * Math.PI), 0.74);
        const outerAccent = 0.86 + t * 0.26;
        return (0.0028 + env * (isCuteEye ? 0.012 : 0.011) * eyeScale) * outerAccent;
      },
      8,
      0.64
    );
    attachMesh(eyeGroup, upperLashGeo, lashMat, 'face');

    if (isCuteEye) {
      const pBase = upperLashCurve.getPointAt(0.89);
      const tuftCurve = new THREE.CatmullRomCurve3([
        pBase.clone(),
        pBase.clone().add(new THREE.Vector3(dir * eyeR * 0.11, eyeR * 0.05, 0.002)),
        pBase.clone().add(new THREE.Vector3(dir * eyeR * 0.19, eyeR * 0.12, 0.0)),
      ]);
      const tuftGeo = createTaperedTubeGeometry(
        tuftCurve,
        8,
        (t) => (1 - t * 0.82) * 0.0072 * eyeScale,
        6,
        0.62
      );
      attachMesh(eyeGroup, tuftGeo, lashMat, 'face');
    }

    // Soft lower lid rim
    const lowerLidPts: THREE.Vector3[] = [];
    for (let s = 0; s <= 10; s++) {
      const t = s / 10;
      const u = (t - 0.5) * 1.72;
      const lx = dir * u * eyeRx * 0.97;
      const ly = -Math.sqrt(Math.max(0.02, 1 - u * u)) * eyeRy * 0.92;
      const radialSq = (lx / (eyeRx * 1.12)) ** 2 + (ly / (eyeRy * 1.12)) ** 2;
      const lz = Math.sqrt(Math.max(0.04, 1 - Math.min(0.95, radialSq))) * eyeRz + 0.003;
      lowerLidPts.push(new THREE.Vector3(lx, ly, lz));
    }
    const lowerLidGeo = createTaperedTubeGeometry(
      new THREE.CatmullRomCurve3(lowerLidPts),
      16,
      (t) => 0.0024 + Math.sin(t * Math.PI) * 0.0068 * eyeScale,
      8,
      0.6
    );
    eyeGroup.add(new THREE.Mesh(lowerLidGeo, eyelidMat));

    // Blinking 3D Curved Upper Eyelid Hood
    const lidGeo = new THREE.SphereGeometry(
      eyeR * 1.05,
      18,
      12,
      Math.PI * 0.1,
      Math.PI * 0.8,
      Math.PI * 0.1,
      Math.PI * 0.8
    );
    lidGeo.scale(1.05, 1.07, 0.68);
    lidGeo.translate(0, -eyeRy * 0.95, 0.007);
    lidGroup.add(new THREE.Mesh(lidGeo, eyelidMat));

    const closedLashPts: THREE.Vector3[] = [];
    for (let s = 0; s <= 10; s++) {
      const t = s / 10;
      const u = (t - 0.5) * 1.85;
      const cx = dir * u * eyeRx * 1.01;
      const cy = -eyeRy * 1.72 + Math.abs(u) * eyeRy * 0.16;
      const cz =
        Math.sqrt(Math.max(0.06, 1 - Math.min(0.92, (u * 0.85) ** 2))) * eyeRz * 1.08 + 0.011;
      closedLashPts.push(new THREE.Vector3(cx, cy, cz));
    }
    const closedLashGeo = createTaperedTubeGeometry(
      new THREE.CatmullRomCurve3(closedLashPts),
      14,
      (t) => 0.0028 + Math.sin(t * Math.PI) * 0.0082 * eyeScale,
      6,
      0.62
    );
    lidGroup.add(new THREE.Mesh(closedLashGeo, lashMat));

    // Sculpted 3D Curved Eyebrow seated flush on head contour below headband
    const bxCenter = dir * eyeSpreadX;
    const browYBase = eyeCenterY + eyeRy * 1.38;
    const browSpan = eyeRx * 1.15;
    let rawPts: [number, number][];
    let maxRad: number;

    if (browStyle === 'arched_cute') {
      maxRad = 0.0125 * eyeScale;
      rawPts = [
        [bxCenter - dir * browSpan * 0.8, browYBase + 0.002],
        [bxCenter - dir * browSpan * 0.25, browYBase + 0.02],
        [bxCenter + dir * browSpan * 0.32, browYBase + 0.018],
        [bxCenter + dir * browSpan * 0.86, browYBase - 0.004],
      ];
    } else if (browStyle === 'confident') {
      maxRad = 0.0155 * eyeScale;
      rawPts = [
        [bxCenter - dir * browSpan * 0.82, browYBase - 0.006],
        [bxCenter - dir * browSpan * 0.22, browYBase + 0.015],
        [bxCenter + dir * browSpan * 0.35, browYBase + 0.02],
        [bxCenter + dir * browSpan * 0.88, browYBase + 0.004],
      ];
    } else {
      maxRad = 0.0185 * eyeScale;
      rawPts = [
        [bxCenter - dir * browSpan * 0.84, browYBase - 0.012],
        [bxCenter - dir * browSpan * 0.2, browYBase + 0.008],
        [bxCenter + dir * browSpan * 0.35, browYBase + 0.022],
        [bxCenter + dir * browSpan * 0.9, browYBase + 0.007],
      ];
    }

    const browVecs = rawPts.map(
      ([px, py]) => new THREE.Vector3(px, py, getHeadSurfaceZ(px, py) + 0.0065)
    );
    const browGeo = createTaperedTubeGeometry(
      new THREE.CatmullRomCurve3(browVecs),
      18,
      (t) => Math.max(0.0038, Math.pow(Math.sin(t * Math.PI), 0.6) * (1.1 - t * 0.35) * maxRad),
      8,
      0.58
    );
    attachMesh(head, browGeo, browMat, 'face');
  });

  // ==========================================================================
  // 2. HEADBAND-AWARE HAIRLINE SOLVER, RIBBON STRANDS & OICHO-MAGE FAN TOPKNOT
  // ==========================================================================
  const activeHeadbandPart = (bp.customParts || []).find(
    (cp) => cp.geometryType === 'headband_wrap' && cp.bone === 'head' && cp.visible !== false
  );
  const hbCenterY = activeHeadbandPart
    ? Math.max(activeHeadbandPart.position?.[1] ?? 0.245, 0.235) * pr.headHeight
    : 0.245 * pr.headHeight;
  const hbHalfH = 0.044 * pr.headHeight;
  const hbTopY = hbCenterY + hbHalfH;
  const hbBotY = hbCenterY - hbHalfH;

  const hs = bp.hairSculpt;
  if (hs.style !== 'bald_smooth') {
    const hw = pr.headWidth;
    const hh = pr.headHeight;
    if (hs.style === 'chonmage_topknot') {
      // A. Surface-Conformal Upper Crown Hair Dome (starts strictly at hbTopY - 0.004, tucked inside headband top rim -> ZERO forehead clipping!)
      const crownYStart = activeHeadbandPart ? hbTopY - 0.004 : 0.17 * hh;
      const crownYEnd = 0.482 * hh;
      const crownSegR = Math.round(52 * subMult);
      const crownSegY = Math.round(18 * subMult);
      const crownGeo = new THREE.CylinderGeometry(1, 1, 1, crownSegR, crownSegY, false);
      const cPos = crownGeo.attributes.position;
      for (let i = 0; i < cPos.count; i++) {
        const vx = cPos.getX(i);
        const vy = cPos.getY(i); // -0.5 .. +0.5
        const vz = cPos.getZ(i);
        const tY = vy + 0.5; // 0 (headband tuck rim) .. 1 (crown apex)
        const rNorm = Math.hypot(vx, vz);
        const theta = Math.atan2(vx, vz);
        const yHead = crownYStart + tY * (crownYEnd - crownYStart);
        const { rx, rz } = getHeadRadiiAtY(yHead);

        // Tuck cleanly inside the headband at tY=0 (+0.003), swelling smoothly into fluted crown hair (+0.022)
        const strandFlute = Math.sin(theta * 46) * 0.0036 * Math.sin(tY * Math.PI);
        const shellThick = 0.003 + Math.sin(tY * Math.PI * 0.85) * 0.02 + strandFlute;
        const capScale = rNorm < 0.5 ? rNorm * 0.08 : 1.0;
        const px = Math.sin(theta) * (rx + shellThick) * capScale;
        const pz = Math.cos(theta) * (rz + shellThick) * capScale;
        cPos.setXYZ(i, px, yHead, pz);
      }
      crownGeo.computeVertexNormals();
      attachMesh(head, crownGeo, hairMat, 'hair');

      // B. Surface-Conformal Rear Nape & Lower Occipital Hair Cradle (below hbBotY on back hemisphere only)
      const napeYBot = -0.18 * hh;
      const napeYTop = activeHeadbandPart ? hbBotY + 0.004 : 0.18 * hh;
      const napeSegR = Math.round(36 * subMult);
      const napeSegY = Math.round(12 * subMult);
      const napeGeo = new THREE.CylinderGeometry(
        1,
        1,
        1,
        napeSegR,
        napeSegY,
        true,
        Math.PI * 0.54,
        Math.PI * 0.92
      );
      const nPos = napeGeo.attributes.position;
      for (let i = 0; i < nPos.count; i++) {
        const vx = nPos.getX(i);
        const vy = nPos.getY(i);
        const vz = nPos.getZ(i);
        const tY = vy + 0.5; // 0 (nape bottom) .. 1 (headband lower tuck)
        const theta = Math.atan2(vx, vz);
        const yHead = napeYBot + tY * (napeYTop - napeYBot);
        const { rx, rz } = getHeadRadiiAtY(yHead);
        const sideTaper = Math.sin(((Math.abs(theta) - Math.PI * 0.54) / (Math.PI * 0.46)) * (Math.PI / 2));
        const flute = Math.sin(theta * 42) * 0.0032 * Math.sin(tY * Math.PI);
        const shellThick = (0.003 + Math.sin(tY * Math.PI) * 0.016 + flute) * Math.max(0.15, sideTaper);
        nPos.setXYZ(i, Math.sin(theta) * (rx + shellThick), yHead, Math.cos(theta) * (rz + shellThick));
      }
      napeGeo.computeVertexNormals();
      attachMesh(head, napeGeo, hairMat, 'hair');

      // C. Sculpted Tapered Temple Sideburns (emerging cleanly below headband in front of ears)
      [-1, 1].forEach((dir) => {
        const sbTopY = activeHeadbandPart ? hbBotY + 0.002 : 0.14 * hh;
        const sbPts = [
          new THREE.Vector3(dir * 0.465 * hw, sbTopY, 0.055),
          new THREE.Vector3(dir * 0.482 * hw, sbTopY - 0.09 * hh, 0.045),
          new THREE.Vector3(dir * 0.472 * hw, sbTopY - 0.18 * hh, 0.035),
        ];
        const sbGeo = createTaperedTubeGeometry(
          new THREE.CatmullRomCurve3(sbPts),
          14,
          (t) => (0.032 - t * 0.018) * (0.9 + Math.sin(t * Math.PI) * 0.2),
          8,
          0.55
        );
        attachMesh(head, sbGeo, hairMat, 'hair');
      });

      // D. Authentic Oicho-Mage (Ginkgo-Leaf Fan Sumo Topknot) with Multi-Wrap Gold Motoyui Cord
      const gatherGeo = new THREE.SphereGeometry(0.125, 24, 16);
      gatherGeo.scale(1.1, 0.45, 1.15);
      const gather = attachMesh(head, gatherGeo, hairMat, 'hair');
      gather.position.set(0, 0.472 * hh, -0.045);

      const stemCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.465 * hh, -0.055),
        new THREE.Vector3(0, 0.535 * hh, -0.05),
        new THREE.Vector3(0, 0.585 * hh, -0.018),
      ]);
      const stemGeo = createTaperedTubeGeometry(
        stemCurve,
        16,
        (t) => 0.088 - Math.sin(t * Math.PI) * 0.016,
        16,
        0.92
      );
      attachMesh(head, stemGeo, hairMat, 'hair');

      // 3-Ring Braided Gold Motoyui Tie
      [-0.014, 0, 0.014].forEach((dy) => {
        const knotTie = attachMesh(
          head,
          new THREE.TorusGeometry(0.082, 0.014, 12, 28),
          accentMat,
          'hair'
        );
        knotTie.rotation.x = Math.PI / 2 + 0.18;
        knotTie.position.set(0, 0.542 * hh + dy, -0.042 + dy * 0.2);
      });

      // Sculpted Ginkgo-Leaf Fan Bun (Oicho Paddle flaring gracefully forward over crown)
      const fanSegW = Math.round(32 * subMult);
      const fanSegL = Math.round(22 * subMult);
      const fanGeo = new THREE.BoxGeometry(1, 1, 1, fanSegW, 6, fanSegL);
      const fPos = fanGeo.attributes.position;
      for (let i = 0; i < fPos.count; i++) {
        const ux = fPos.getX(i) * 2; // -1..1 across fan width
        const uy = fPos.getY(i) * 2; // -1..1 thickness
        const uz = fPos.getZ(i) * 2; // -1 (back stem) .. +1 (front ginkgo edge)
        const tFwd = (uz + 1) * 0.5; // 0..1

        // Ginkgo fan flare: narrow at stem (0.085), flaring out to wide rounded fan paddle (0.215) at front
        const fanHalfW = 0.082 + Math.pow(tFwd, 0.78) * 0.135;
        const roundFront = Math.sqrt(Math.max(0, 1 - Math.pow(ux * 0.42, 2)));
        const centerNotch = Math.exp(-Math.pow(ux / 0.18, 2)) * tFwd * 0.014;
        const radialFlute = Math.cos(ux * 26) * 0.0038 * tFwd;

        const px = ux * fanHalfW;
        const pz = -0.035 + (tFwd * 0.24 * roundFront - centerNotch);
        const thicknessEnv =
          (0.038 + Math.sin(tFwd * Math.PI) * 0.018) *
          Math.sqrt(Math.max(0.08, 1 - ux * ux * 0.72));
        const archY = Math.sin(tFwd * Math.PI) * 0.032 - tFwd * 0.018;
        const py = 0.615 * hh + archY + uy * thicknessEnv + radialFlute - Math.abs(ux) * 0.012;
        fPos.setXYZ(i, px, py, pz);
      }
      fanGeo.computeVertexNormals();
      attachMesh(head, fanGeo, hairMat, 'hair');
    } else {
      // Headband-aware sculpted anime crown cap + ribbon-creased 3D hair locks
      const capGeo = new THREE.SphereGeometry(0.525, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.56);
      capGeo.scale(hw, hh, 1.02);
      const capMesh = attachMesh(head, capGeo, hairMat, 'hair');
      capMesh.position.set(0, activeHeadbandPart ? 0.075 : 0.04, -0.032);
      capMesh.rotation.x = -0.2;

      const haloGeo = new THREE.TorusGeometry(0.43 * hw, 0.02, 8, 24, Math.PI * 0.72);
      const haloMesh = attachMesh(head, haloGeo, hairHighMat, 'hair');
      haloMesh.position.set(0, 0.3 * hh, 0.14);
      haloMesh.rotation.set(Math.PI * 0.45, 0, Math.PI * 0.14);

      const bangCount = Math.max(3, Math.min(9, hs.bangCount || 5));
      const spikeLen = hs.spikeLength || 1.0;
      for (let i = 0; i < bangCount; i++) {
        const t = bangCount === 1 ? 0 : (i / (bangCount - 1)) * 2 - 1;
        const angle = t * 0.82;
        const isEdge = Math.abs(t) > 0.72;
        if (activeHeadbandPart && !isEdge) continue; // Keep central forehead bangs tucked when wearing headband
        const length = (isEdge ? 0.34 : 0.24 + (1 - Math.abs(t)) * 0.08) * (0.85 + spikeLen * 0.22);
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(Math.sin(angle) * 0.34 * hw, 0.44 * hh, Math.cos(angle) * 0.34),
          new THREE.Vector3(Math.sin(angle) * 0.51 * hw, 0.28 * hh, Math.cos(angle) * 0.52),
          new THREE.Vector3(
            Math.sin(angle) * 0.51 * hw,
            0.24 * hh - length * 0.55,
            Math.cos(angle) * 0.51
          ),
        ]);
        const strandGeo = createTaperedTubeGeometry(
          curve,
          14,
          (s) => (isEdge ? 0.064 : 0.054) * Math.sin(Math.max(0.08, (1 - s * 0.82) * Math.PI * 0.65)),
          8,
          0.62
        );
        attachMesh(head, strandGeo, hairMat, 'hair');
      }

      if (hs.style === 'spiky_shonen') {
        const count = 9;
        for (let i = 0; i < count; i++) {
          const angle = (i / (count - 1) - 0.5) * Math.PI * 1.45;
          const elev = 0.25 + (i % 2) * 0.22;
          const spikeCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(0, 0.2 * spikeLen, -0.04),
            new THREE.Vector3(0, 0.4 * spikeLen, -0.11),
          ]);
          const spikeGeo = createTaperedTubeGeometry(
            spikeCurve,
            10,
            (s) => (1 - Math.pow(s, 0.85)) * 0.125,
            8,
            0.72
          );
          const m = attachMesh(head, spikeGeo, hairMat, 'hair');
          m.position.set(
            Math.sin(angle) * 0.38 * hw,
            (0.36 + Math.cos(elev) * 0.08) * hh,
            -0.1 - Math.cos(angle) * 0.22
          );
          m.rotation.set(-0.35 - elev * 0.3, 0, -angle * 0.72);
        }
      } else if (hs.style === 'long_flowing') {
        const drop = 0.68 * (hs.backVolume || 1.1);
        const pts = [
          new THREE.Vector2(0.01, 0.46),
          new THREE.Vector2(0.48 * hw, 0.36),
          new THREE.Vector2(0.54 * hw, 0.06),
          new THREE.Vector2(0.56 * hw, -0.16),
          new THREE.Vector2(0.62 * hw, -0.18 - drop),
          new THREE.Vector2(0.01, -0.16 - drop),
        ];
        const backGeo = new THREE.LatheGeometry(pts, 28, Math.PI * 0.18, Math.PI * 1.64);
        backGeo.rotateY(Math.PI * 0.5);
        const backHair = attachMesh(head, backGeo, hairMat, 'hair');
        backHair.position.set(0, 0.02, -0.04);
      }

      if (hs.hasAhoge) {
        const ahogeCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.52 * hh, 0.04),
          new THREE.Vector3(0.05, 0.72 * hh, 0.08),
          new THREE.Vector3(0.18, 0.78 * hh, 0.02),
          new THREE.Vector3(0.24, 0.68 * hh, -0.02),
        ]);
        attachMesh(
          head,
          createTaperedTubeGeometry(ahogeCurve, 14, (s) => (1 - s * 0.75) * 0.026, 8, 0.65),
          hairMat,
          'hair'
        );
      }
    }
  }

  // ==========================================================================
  // 3. CONTINUOUS SKINNED TORSO & NECK LOFT (Pectorals, Ribs, Belly, Back & Neck)
  // ==========================================================================
  const belly = 0.305 + pr.bellyRoundness * 0.15;
  const hipW = belly * 1.03;
  const waistW = belly * 0.94;
  const chestW = 0.285 + (pr.torsoWidth - 1.0) * 0.1;
  const shoulderW = 0.255 * pr.torsoWidth;

  // Extended continuous profile from pelvic base (-0.44 * th) up through neck collar (+0.51 * th)
  const torsoCurve = new THREE.SplineCurve([
    new THREE.Vector2(0.01, -0.44 * pr.torsoHeight),
    new THREE.Vector2(hipW * 0.72 * pr.torsoWidth, -0.41 * pr.torsoHeight),
    new THREE.Vector2(hipW * 0.98 * pr.torsoWidth, -0.3 * pr.torsoHeight),
    new THREE.Vector2(belly * 1.02 * pr.torsoWidth, -0.16 * pr.torsoHeight),
    new THREE.Vector2(waistW * pr.torsoWidth, 0.02 * pr.torsoHeight),
    new THREE.Vector2(chestW * pr.torsoWidth, 0.2 * pr.torsoHeight),
    new THREE.Vector2(shoulderW, 0.35 * pr.torsoHeight),
    new THREE.Vector2(0.195 * pr.torsoWidth, 0.42 * pr.torsoHeight),
    new THREE.Vector2(0.162 * pr.headWidth, 0.47 * pr.torsoHeight),
    new THREE.Vector2(0.172 * pr.headWidth, 0.515 * pr.torsoHeight),
  ]);
  const torsoProfilePts = torsoCurve.getPoints(Math.round(52 * subMult));
  const torsoGeo = new THREE.LatheGeometry(
    torsoProfilePts,
    Math.round(56 * subMult),
    -Math.PI / 2,
    Math.PI * 2
  );

  const deformTorsoPoint = (vx: number, vy: number, vzBase: number) => {
    let vz = vzBase * 0.91;
    const mScale = Math.min(1.25, muscleDef);
    if (vz > 0.015) {
      // Sculpted pectoral plates with central sternal cleavage groove
      const sternalNotch = 1 - Math.exp(-Math.pow(vx / (0.045 * pr.torsoWidth), 2)) * 0.42;
      const pecSwell =
        Math.exp(-Math.pow((vy - 0.165 * pr.torsoHeight) / 0.115, 2)) *
        Math.exp(-Math.pow((Math.abs(vx) - 0.115 * pr.torsoWidth) / (0.145 * pr.torsoWidth), 2)) *
        0.024 *
        mScale *
        sternalNotch;

      // Sculpted sumo abdominal belly dome + costal rib arch
      const bellyCushion =
        Math.exp(-Math.pow((vy + 0.145 * pr.torsoHeight) / 0.195, 2)) *
        Math.exp(-Math.pow(vx / (0.32 * pr.torsoWidth), 2)) *
        (0.02 + pr.bellyRoundness * 0.068);

      // Recessed 3D umbilical navel dimple on bare human rikishi torso
      const navelIndent =
        op.type === 'sumo_mawashi' && species === 'human_rikishi'
          ? Math.exp(-Math.pow(vx / 0.022, 2)) *
            Math.exp(-Math.pow((vy + 0.12 * pr.torsoHeight) / 0.02, 2)) *
            0.012
          : 0;

      vz += pecSwell + bellyCushion - navelIndent;
    } else if (vz < -0.015) {
      // Broad upper trapezius / latissimus back swell + subtle central spinal furrow + glute fullness
      const spineFurrow = Math.exp(-Math.pow(vx / 0.035, 2)) * 0.008;
      const upperBack =
        Math.exp(-Math.pow((vy - 0.18 * pr.torsoHeight) / 0.16, 2)) *
        Math.exp(-Math.pow(vx / (0.28 * pr.torsoWidth), 2)) *
        0.015 *
        mScale;
      const gluteCurve =
        Math.exp(-Math.pow((vy + 0.24 * pr.torsoHeight) / 0.16, 2)) *
        Math.exp(-Math.pow((Math.abs(vx) - 0.09 * pr.torsoWidth) / (0.18 * pr.torsoWidth), 2)) *
        0.022;
      vz -= upperBack + gluteCurve - spineFurrow;
    }
    return vz;
  };

  const tPos = torsoGeo.attributes.position;
  const torsoSkinIndices: number[] = [];
  const torsoSkinWeights: number[] = [];
  const th = pr.torsoHeight;

  for (let i = 0; i < tPos.count; i++) {
    const vx = tPos.getX(i);
    const vy = tPos.getY(i);
    const vz = deformTorsoPoint(vx, vy, tPos.getZ(i));
    tPos.setZ(i, vz);

    // Smooth 4-Bone Skinning Weights across Hips (0), Spine (1), Chest (2), and Neck (3)
    const yNorm = (vy + 0.44 * th) / (0.955 * th); // 0 (pelvis) .. 1 (top of neck)
    let wHips = Math.max(0, 1 - yNorm * 2.6);
    let wSpine = Math.exp(-Math.pow((yNorm - 0.34) / 0.22, 2));
    let wChest = Math.exp(-Math.pow((yNorm - 0.68) / 0.26, 2));
    let wNeck = Math.max(0, (yNorm - 0.76) / 0.24);
    const wSum = Math.max(1e-5, wHips + wSpine + wChest + wNeck);
    wHips /= wSum;
    wSpine /= wSum;
    wChest /= wSum;
    wNeck /= wSum;
    torsoSkinIndices.push(0, 1, 2, 3);
    torsoSkinWeights.push(wHips, wSpine, wChest, wNeck);
  }
  torsoGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(torsoSkinIndices, 4));
  torsoGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(torsoSkinWeights, 4));
  torsoGeo.computeVertexNormals();

  const getTorsoRadiusAtChestY = (cy: number) => {
    let bestR = belly * pr.torsoWidth;
    let bestDist = Infinity;
    for (let i = 0; i < torsoProfilePts.length - 1; i++) {
      const p0 = torsoProfilePts[i];
      const p1 = torsoProfilePts[i + 1];
      if ((cy >= p0.y && cy <= p1.y) || (cy >= p1.y && cy <= p0.y)) {
        const span = p1.y - p0.y;
        const t = Math.abs(span) > 1e-5 ? (cy - p0.y) / span : 0;
        return p0.x + t * (p1.x - p0.x);
      }
      const d = Math.abs(cy - p0.y);
      if (d < bestDist) {
        bestDist = d;
        bestR = p0.x;
      }
    }
    return bestR;
  };

  const getTorsoPointAtChestY = (cy: number, theta: number, radialPad = 0) => {
    const r = getTorsoRadiusAtChestY(cy) + radialPad;
    const vx = Math.sin(theta) * r;
    const vzBase = Math.cos(theta) * r;
    const vz = deformTorsoPoint(vx, cy, vzBase);
    return new THREE.Vector3(vx, cy, vz);
  };

  const isBareTorso = op.type === 'sumo_mawashi';
  const chosenTorsoMat =
    isPanda && pandaTorsoMat ? pandaTorsoMat : isBareTorso ? skinMat : outfitMat;

  const torsoSkinnedMesh = new THREE.SkinnedMesh(torsoGeo, chosenTorsoMat);
  torsoSkinnedMesh.castShadow = !isSoftwareGl;
  torsoSkinnedMesh.receiveShadow = !isSoftwareGl;
  torsoSkinnedMesh.frustumCulled = false;
  chest.add(torsoSkinnedMesh);

  // Animal Belly Patch for Shiba / Tiger / Bear / Hamster
  if (['shiba', 'tiger', 'bear', 'hamster'].includes(species)) {
    const bellyPatchColor = species === 'bear' ? '#fde68a' : '#fffbeb';
    const bellyPatchGeo = new THREE.SphereGeometry(belly * pr.torsoWidth * 0.68, 24, 18);
    bellyPatchGeo.scale(0.84, 0.72 * pr.torsoHeight, 0.16);
    const bellyPatch = attachMesh(
      chest,
      bellyPatchGeo,
      createStudioMaterial(bellyPatchColor, 'toon_matte')
    );
    bellyPatch.position.set(0, 0.02 * pr.torsoHeight, belly * pr.torsoWidth * 0.56);
  }

  // Subtle flush belly button dimple shadow for bare human rikishi torso
  if (isBareTorso && species === 'human_rikishi') {
    const navelGeo = new THREE.SphereGeometry(0.017, 14, 10);
    navelGeo.scale(1.15, 0.85, 0.35);
    const navel = attachMesh(chest, navelGeo, skinShadowMat);
    const navelPt = getTorsoPointAtChestY(-0.12 * pr.torsoHeight, 0, -0.001);
    navel.position.copy(navelPt);
    navel.castShadow = false;
  }

  // Layered Outer Armor / Collar / Hero Cape for Knight & Kitsune
  if (!isBareTorso) {
    const vestPts = [
      new THREE.Vector2(waistW * pr.torsoWidth * 1.02, -0.15 * pr.torsoHeight),
      new THREE.Vector2(chestW * pr.torsoWidth * 1.05, 0.18 * pr.torsoHeight),
      new THREE.Vector2(0.25 * pr.torsoWidth * 1.04, 0.38 * pr.torsoHeight),
    ];
    const vestGeo = new THREE.LatheGeometry(vestPts, 28, -Math.PI * 0.38, Math.PI * 1.76);
    vestGeo.scale(1, 1, 0.92);
    attachMesh(chest, vestGeo, primaryOutfitSolidMat);

    [-1, 1].forEach((dir) => {
      const lapelGeo = new THREE.CapsuleGeometry(0.022, 0.42 * pr.torsoHeight, 8, 12);
      const lapel = attachMesh(chest, lapelGeo, accentMat);
      lapel.position.set(
        dir * 0.12 * pr.torsoWidth,
        0.12 * pr.torsoHeight,
        chestW * pr.torsoWidth * 0.92
      );
      lapel.rotation.z = dir * -0.14;
    });

    if (op.hasCollar) {
      const collarGeo = new THREE.TorusGeometry(0.195 * pr.torsoWidth, 0.048, 12, 28);
      collarGeo.rotateX(Math.PI / 2);
      const collar = attachMesh(chest, collarGeo, secondaryOutfitMat);
      collar.position.set(0, 0.4 * pr.torsoHeight, 0);
    }

    if (op.hasCape) {
      const capeShape = new THREE.Shape();
      capeShape.moveTo(-0.31, 0.34);
      capeShape.lineTo(0.31, 0.34);
      capeShape.quadraticCurveTo(0.45, -0.15, 0.54, -0.66);
      capeShape.quadraticCurveTo(0, -0.76, -0.54, -0.66);
      capeShape.quadraticCurveTo(-0.45, -0.15, -0.31, 0.34);
      const capeGeo = new THREE.ExtrudeGeometry(capeShape, {
        depth: 0.024,
        bevelEnabled: true,
        bevelThickness: 0.009,
        bevelSize: 0.009,
        bevelSegments: 2,
      });
      const cape = attachMesh(chest, capeGeo, primaryOutfitSolidMat);
      cape.position.set(0, 0.05, -0.29 * pr.torsoWidth);
      cape.rotation.x = 0.16;
    }
  }

  // ==========================================================================
  // 4. PLEATED LAYERED MAWASHI BELT, EMBOSS ROSETTE & BRAIDED SAGARI CORDS
  // ==========================================================================
  const beltGroup = new THREE.Group();
  hips.add(beltGroup);

  const chestOffsetY = 0.34 * pr.torsoHeight; // chest local Y = hips local Y - chestOffsetY
  const beltCenterHipsY = 0.065;
  const beltH = op.type === 'sumo_mawashi' ? 0.198 : 0.115;
  const beltRadialSegs = Math.round(56 * subMult);
  const beltHeightSegs = 20;
  const beltGeo = new THREE.CylinderGeometry(
    1,
    1,
    beltH,
    beltRadialSegs,
    beltHeightSegs,
    false
  );
  const bPos = beltGeo.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const vx = bPos.getX(i);
    const vy = bPos.getY(i);
    const vz = bPos.getZ(i);
    const rNorm = Math.hypot(vx, vz);
    const theta = Math.atan2(vx, vz);
    const tY = vy / (beltH * 0.5);
    // 5 horizontal wrapped silk pleat folds on sumo_mawashi for authentic 3D wireframe & clay detail
    const silkFoldPleat =
      op.type === 'sumo_mawashi' && rNorm > 0.5
        ? Math.cos(tY * Math.PI * 4.5) * 0.0032 * (1 - tY * tY * 0.4)
        : 0;
    const profileBulge = 0.006 + (1 - tY * tY) * 0.015 + silkFoldPleat;
    const hipsY = beltCenterHipsY + vy;
    const chestY = hipsY - chestOffsetY;
    const surfPt = getTorsoPointAtChestY(chestY, theta, profileBulge);
    const capScale = rNorm < 0.5 ? rNorm * 0.88 : 1.0;
    bPos.setXYZ(i, surfPt.x * capScale, hipsY, surfPt.z * capScale);
  }
  beltGeo.computeVertexNormals();
  attachMesh(beltGroup, beltGeo, beltMat);

  const beltFrontPt = getTorsoPointAtChestY(beltCenterHipsY - chestOffsetY, 0, 0.018);
  const beltBackPt = getTorsoPointAtChestY(beltCenterHipsY - chestOffsetY, Math.PI, 0.018);
  const beltSidePt = getTorsoPointAtChestY(beltCenterHipsY - chestOffsetY, Math.PI / 2, 0.018);

  if (op.type === 'sumo_mawashi') {
    const groinGeo = new THREE.SphereGeometry(Math.abs(beltFrontPt.z) * 0.42, 22, 16);
    groinGeo.scale(0.62, 0.56, 1.18);
    const groinWrap = attachMesh(beltGroup, groinGeo, beltMat);
    groinWrap.position.set(0, -0.045, 0);

    // Continuous 360° braided gold piping rings that conform snugly to the waist surface
    [beltCenterHipsY + beltH * 0.48, beltCenterHipsY - beltH * 0.48].forEach((ringHipsY) => {
      const ringPts: THREE.Vector3[] = [];
      const ringSteps = 48;
      for (let s = 0; s < ringSteps; s++) {
        const theta = (s / ringSteps) * Math.PI * 2;
        const pt = getTorsoPointAtChestY(ringHipsY - chestOffsetY, theta, 0.012);
        ringPts.push(new THREE.Vector3(pt.x, ringHipsY, pt.z));
      }
      const ringCurve = new THREE.CatmullRomCurve3(ringPts, true);
      const ringGeo = new THREE.TubeGeometry(ringCurve, 64, 0.0125, 10, true);
      attachMesh(beltGroup, ringGeo, accentMat);
    });

    // Naturally draped front Kesho-Mawashi cloth apron curved to follow the lower abdomen
    const aw = 0.145;
    const ahTop = 0.072;
    const ahBot = -0.195;
    const rad = 0.046;
    const bendR = Math.max(0.32, Math.abs(beltFrontPt.z) * 1.12);
    const bendAroundHip = (geo: THREE.BufferGeometry) => {
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const vx = p.getX(i);
        const vy = p.getY(i);
        const vz = p.getZ(i);
        const ang = vx / bendR;
        const tDrop = Math.max(0, (ahTop - vy) / (ahTop - ahBot));
        const drapeZ = -Math.sin(tDrop * Math.PI * 0.65) * 0.012;
        const r = bendR + vz + drapeZ;
        p.setXYZ(i, Math.sin(ang) * r, vy, Math.cos(ang) * r - bendR);
      }
      geo.computeVertexNormals();
    };

    const apronShape = new THREE.Shape();
    apronShape.moveTo(-aw, ahTop);
    apronShape.lineTo(aw, ahTop);
    apronShape.lineTo(aw, ahBot + rad);
    apronShape.quadraticCurveTo(aw, ahBot, aw - rad, ahBot);
    apronShape.lineTo(-aw + rad, ahBot);
    apronShape.quadraticCurveTo(-aw, ahBot, -aw, ahBot + rad);
    apronShape.closePath();

    const apronGeo = new THREE.ExtrudeGeometry(apronShape, {
      depth: 0.032,
      curveSegments: 14,
      bevelEnabled: true,
      bevelThickness: 0.009,
      bevelSize: 0.009,
      bevelSegments: 3,
    });
    bendAroundHip(apronGeo);
    const apron = attachMesh(beltGroup, apronGeo, beltMat);
    apron.position.set(0, 0.02, beltFrontPt.z - 0.012);
    apron.rotation.x = -0.04;

    const borderPts = [
      new THREE.Vector3(-aw - 0.005, ahTop + 0.002, 0.034),
      new THREE.Vector3(-aw - 0.005, ahBot + rad, 0.034),
      new THREE.Vector3(-aw + rad * 0.6, ahBot - 0.005, 0.034),
      new THREE.Vector3(0, ahBot - 0.009, 0.034),
      new THREE.Vector3(aw - rad * 0.6, ahBot - 0.005, 0.034),
      new THREE.Vector3(aw + 0.005, ahBot + rad, 0.034),
      new THREE.Vector3(aw + 0.005, ahTop + 0.002, 0.034),
    ].map((pt) => {
      const ang = pt.x / bendR;
      const tDrop = Math.max(0, (ahTop - pt.y) / (ahTop - ahBot));
      const drapeZ = -Math.sin(tDrop * Math.PI * 0.65) * 0.012;
      const r = bendR + pt.z + drapeZ;
      return new THREE.Vector3(Math.sin(ang) * r, pt.y, Math.cos(ang) * r - bendR);
    });
    const borderCurve = new THREE.CatmullRomCurve3(borderPts, false, 'centripetal', 0.15);
    const borderGeo = new THREE.TubeGeometry(borderCurve, 40, 0.0115, 10, false);
    attachMesh(apron, borderGeo, accentMat);

    // Multi-Tiered Embossed 3D Gold Yokozuna Rosette Medallion
    const bossDomeGeo = new THREE.SphereGeometry(0.072, 28, 20);
    const bdPos = bossDomeGeo.attributes.position;
    for (let i = 0; i < bdPos.count; i++) {
      const bx = bdPos.getX(i);
      const by = bdPos.getY(i);
      let bz = bdPos.getZ(i) * 0.4;
      if (bz > 0) {
        const ang = Math.atan2(by, bx);
        const radDist = Math.hypot(bx, by) / 0.072;
        const rosettePetal = Math.cos(ang * 12) * Math.sin(radDist * Math.PI) * 0.0035;
        bz += rosettePetal;
      }
      bdPos.setXYZ(i, bx, by, bz);
    }
    bossDomeGeo.computeVertexNormals();
    const bossDome = attachMesh(apron, bossDomeGeo, accentMat);
    bossDome.position.set(0, -0.064, 0.035);

    const bossRimGeo = new THREE.TorusGeometry(0.071, 0.0115, 14, 32);
    const bossRim = attachMesh(apron, bossRimGeo, accentMat);
    bossRim.position.set(0, -0.064, 0.035);

    // 6 Flanking Ceremonial Braided Sagari Cords with Gold Tips draped on either side of the front apron
    [-3, -2, -1, 1, 2, 3].forEach((sIdx) => {
      const dir = Math.sign(sIdx);
      const rank = Math.abs(sIdx); // 1, 2, 3
      const theta = dir * (0.42 + rank * 0.14);
      const topPt = getTorsoPointAtChestY(beltCenterHipsY - 0.02 - chestOffsetY, theta, 0.016);
      const cordLen = 0.145 - rank * 0.012;
      const cordPts = [
        new THREE.Vector3(topPt.x, beltCenterHipsY - 0.02, topPt.z),
        new THREE.Vector3(topPt.x * 1.03, beltCenterHipsY - 0.02 - cordLen * 0.5, topPt.z * 0.99),
        new THREE.Vector3(topPt.x * 1.01, beltCenterHipsY - 0.02 - cordLen, topPt.z * 0.96),
      ];
      const cordGeo = createTaperedTubeGeometry(
        new THREE.CatmullRomCurve3(cordPts),
        12,
        (t) => 0.011 * (0.9 + Math.sin(t * Math.PI * 5) * 0.08),
        8,
        0.9
      );
      attachMesh(beltGroup, cordGeo, rank % 2 === 0 ? accentMat : beltMat);
    });

    // Sculpted Multi-Fold Tate-Musubi Rear Mawashi Knot
    const backKnotCoreGeo = new THREE.SphereGeometry(0.076, 20, 16);
    backKnotCoreGeo.scale(1.25, 0.98, 0.72);
    const backKnot = attachMesh(beltGroup, backKnotCoreGeo, beltMat);
    backKnot.position.set(0, beltCenterHipsY, beltBackPt.z - 0.008);

    [-1, 1].forEach((dir) => {
      const foldGeo = new THREE.CapsuleGeometry(0.038, 0.075, 10, 14);
      const fold = attachMesh(beltGroup, foldGeo, beltMat);
      fold.position.set(dir * 0.066, beltCenterHipsY - 0.012, beltBackPt.z - 0.006);
      fold.rotation.set(0.15, dir * -0.25, dir * 0.42);
    });

    const backGoldRing = attachMesh(
      beltGroup,
      new THREE.TorusGeometry(0.056, 0.0115, 14, 28),
      accentMat
    );
    backGoldRing.position.set(0, beltCenterHipsY, beltBackPt.z - 0.012);
  } else {
    const buckle = attachMesh(
      beltGroup,
      new THREE.CylinderGeometry(0.082, 0.082, 0.038, 24),
      accentMat
    );
    buckle.rotation.x = Math.PI / 2;
    buckle.position.set(0, beltCenterHipsY, beltFrontPt.z);
  }
  void beltSidePt;

  // ==========================================================================
  // 5. CONTINUOUS SKINNED ARMS & SCULPTED ARTICULATED FISTS (Zero Joint Spheres)
  // ==========================================================================
  const wristBandColor = bp.headbandColor || pal.primaryOutfit;
  const wristBandMat = createStudioMaterial(wristBandColor, 'toon_matte');
  const handSkinMat = isPanda ? pandaDarkBrownMat : skinMat;
  const armSkinOrClothMat = isSumoBody && !isPanda ? skinMat : armMat;
  const armR = pr.armThickness;

  const smoothHermite = (edge0: number, edge1: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
    return t * t * (3 - 2 * t);
  };

  // Continuous Skinned Limb Generator (welds shoulder/hip -> upper segment -> elbow/knee -> lower segment -> wrist/ankle into one organic mesh)
  const buildContinuousSkinnedLimbGeometry = (
    upperLen: number,
    lowerLen: number,
    rProx: number,
    rUpperBelly: number,
    rJoint: number,
    rLowerBelly: number,
    rDist: number,
    parentBoneIdx: number,
    upperBoneIdx: number,
    lowerBoneIdx: number,
    endBoneIdx: number,
    isLegLimb: boolean,
    dir: number
  ): THREE.BufferGeometry => {
    const totalLen = upperLen + lowerLen;
    const topCapH = rProx * 0.68;
    const ringCount = Math.round(30 * subMult);
    const radSegs = Math.round(26 * subMult);
    const positions: number[] = [];
    const uvs: number[] = [];
    const skinIndices: number[] = [];
    const skinWeights: number[] = [];
    const indices: number[] = [];

    for (let iy = 0; iy <= ringCount; iy++) {
      const v = iy / ringCount; // 0 (top deltoid/hip cap) .. 1 (wrist/ankle cuff)
      let yLocal: number;
      let baseRadius: number;

      if (v < 0.14) {
        // Rounded hemispherical deltoid / glute socket cap above pivot (y > 0)
        const capT = v / 0.14; // 0..1
        const ang = (1 - capT) * (Math.PI * 0.46);
        yLocal = Math.sin(ang) * topCapH;
        baseRadius = Math.max(0.002, Math.cos(ang) * rProx);
      } else {
        const shaftT = (v - 0.14) / 0.86; // 0..1 along [0, -totalLen]
        yLocal = -shaftT * totalLen;
        const jointT = upperLen / totalLen;
        if (shaftT <= jointT) {
          const uT = shaftT / jointT; // 0..1 along upper arm / thigh
          baseRadius =
            (1 - uT) * (1 - uT) * rProx +
            2 * (1 - uT) * uT * rUpperBelly +
            uT * uT * rJoint;
        } else {
          const lT = (shaftT - jointT) / (1 - jointT); // 0..1 along forearm / shin
          baseRadius =
            (1 - lT) * (1 - lT) * rJoint +
            2 * (1 - lT) * lT * rLowerBelly +
            lT * lT * rDist;
        }
      }

      // Compute 4-Bone Skinning Weights at height yLocal
      const wParent = (1 - smoothHermite(-upperLen * 0.18, topCapH, yLocal)) * 0.35;
      const elbowBlend = smoothHermite(-upperLen + 0.055, -upperLen - 0.055, yLocal);
      const wristBlend = smoothHermite(-totalLen + 0.045, -totalLen - 0.01, yLocal);

      let w0 = Math.max(0, 1 - smoothHermite(-upperLen * 0.22, topCapH, yLocal) * 0.72) * 0.32;
      if (yLocal < -upperLen * 0.35) w0 = 0;
      let w1 = (1 - elbowBlend) * (1 - w0);
      let w2 = elbowBlend * (1 - wristBlend);
      let w3 = elbowBlend * wristBlend;
      const wSum = Math.max(1e-5, w0 + w1 + w2 + w3);
      w0 /= wSum;
      w1 /= wSum;
      w2 /= wSum;
      w3 /= wSum;
      void wParent;

      for (let ir = 0; ir <= radSegs; ir++) {
        const u = ir / radSegs;
        const theta = u * Math.PI * 2;
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);

        // Anatomical muscle contour (biceps/triceps on arm, quadriceps/gastrocnemius calf & patella on leg)
        let rMod = baseRadius;
        if (yLocal <= 0 && yLocal >= -upperLen) {
          const uPhase = Math.sin((-yLocal / upperLen) * Math.PI);
          if (isLegLimb) {
            // Quadriceps anterior swell (+Z) & lateral sweep
            rMod += Math.max(0, cosT) * uPhase * 0.011 * rProx * 8;
          } else {
            // Biceps anterior swell (+Z) & deltoid lateral contour (dir * X)
            rMod += Math.max(0, cosT) * uPhase * 0.008 * rProx * 9;
            rMod += Math.max(0, sinT * dir) * Math.max(0, 1 + yLocal / (upperLen * 0.6)) * 0.007;
          }
        } else if (yLocal < -upperLen) {
          const lNorm = (-yLocal - upperLen) / Math.max(0.01, lowerLen);
          const lPhase = Math.sin(Math.pow(lNorm, 0.75) * Math.PI);
          if (isLegLimb) {
            // Sculpted gastrocnemius calf belly (-Z) & anterior shin crest (+Z)
            rMod += Math.max(0, -cosT) * lPhase * 0.014 * rLowerBelly * 9;
          } else {
            // Forearm brachioradialis belly
            rMod += Math.max(0, sinT * dir * 0.5 + cosT * 0.5) * lPhase * 0.008 * rLowerBelly * 10;
          }
        }

        // Subtle knee patella (+Z) or elbow olecranon (-Z) landmark at yLocal ≈ -upperLen
        const jointProximity = Math.exp(-Math.pow((yLocal + upperLen) / 0.032, 2));
        if (isLegLimb) {
          rMod += Math.max(0, cosT) * jointProximity * 0.007;
        } else {
          rMod += Math.max(0, -cosT) * jointProximity * 0.006;
        }

        const vx = sinT * rMod;
        const vz = cosT * rMod + (yLocal < -upperLen ? (( -yLocal - upperLen) / lowerLen) * 0.012 : 0);
        positions.push(vx, yLocal, vz);
        uvs.push(u, 1 - v);
        skinIndices.push(parentBoneIdx, upperBoneIdx, lowerBoneIdx, endBoneIdx);
        skinWeights.push(w0, w1, w2, w3);
      }
    }

    const stride = radSegs + 1;
    for (let iy = 0; iy < ringCount; iy++) {
      for (let ir = 0; ir < radSegs; ir++) {
        const a = iy * stride + ir;
        const b = (iy + 1) * stride + ir;
        const c = (iy + 1) * stride + (ir + 1);
        const d = iy * stride + (ir + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    geo.computeVertexNormals();
    return geo;
  };

  const armSkinnedMeshes: THREE.SkinnedMesh[] = [];
  [
    {
      shoulderBone: leftShoulder,
      upperBone: leftArm,
      foreBone: leftForearm,
      handBone: leftHand,
      indices: [5, 6, 7, 8] as const,
      dir: -1,
    },
    {
      shoulderBone: rightShoulder,
      upperBone: rightArm,
      foreBone: rightForearm,
      handBone: rightHand,
      indices: [9, 10, 11, 12] as const,
      dir: 1,
    },
  ].forEach(({ shoulderBone, foreBone, handBone, indices, dir }) => {
    const armGeo = buildContinuousSkinnedLimbGeometry(
      upperArmLen,
      foreArmLen,
      0.106 * armR,
      0.098 * armR,
      0.085 * armR,
      0.086 * armR,
      0.071 * armR,
      indices[0],
      indices[1],
      indices[2],
      indices[3],
      false,
      dir
    );
    const armSkinned = new THREE.SkinnedMesh(armGeo, armSkinOrClothMat);
    armSkinned.castShadow = !isSoftwareGl;
    armSkinned.receiveShadow = !isSoftwareGl;
    armSkinned.frustumCulled = false;
    shoulderBone.add(armSkinned);
    armSkinnedMeshes.push(armSkinned);

    if (Boolean(op.hasWristWraps) || !isSumoBody) {
      const wrapGeo = new THREE.CylinderGeometry(0.085 * armR, 0.08 * armR, 0.078, 22);
      const wrap = attachMesh(foreBone, wrapGeo, wristBandMat);
      wrap.position.set(0, -foreArmLen * 0.78, 0);
    }

    // Sculpted Articulated Fist / Paw (Shaped Metacarpal Palm + 2-Phalanx Curled Fingers + Opposable Thumb)
    const palmGeo = new THREE.BoxGeometry(
      0.145 * armR,
      0.115 * armR,
      0.112 * armR,
      10,
      10,
      10
    );
    const pPos = palmGeo.attributes.position;
    for (let i = 0; i < pPos.count; i++) {
      const px = pPos.getX(i);
      const py = pPos.getY(i);
      const pz = pPos.getZ(i);
      const nLen = Math.hypot(px / (0.075 * armR), py / (0.06 * armR), pz / (0.058 * armR));
      const sphereBlend = 0.65 / Math.max(0.65, nLen);
      // Slight metacarpal flare toward knuckles (py < 0)
      const knuckleFlare = py < 0 ? 1.06 : 0.94;
      pPos.setXYZ(i, px * sphereBlend * knuckleFlare, py * sphereBlend, pz * sphereBlend);
    }
    palmGeo.computeVertexNormals();
    const palm = attachMesh(handBone, palmGeo, handSkinMat);
    palm.position.set(0, -0.028 * armR, 0.008 * armR);

    // 4 Articulated Curled Fingers with Sculpted Knuckle & Proximal/Middle Phalanges
    for (let fIdx = 0; fIdx < 4; fIdx++) {
      const f = fIdx - 1.5; // -1.5, -0.5, 0.5, 1.5
      const fScale = 1 - Math.abs(f) * 0.06;
      const fx = f * 0.032 * armR;
      const fingerCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(fx, -0.056 * armR, 0.025 * armR),
        new THREE.Vector3(fx, -0.064 * armR, 0.066 * armR * fScale),
        new THREE.Vector3(fx, -0.025 * armR, 0.074 * armR * fScale),
        new THREE.Vector3(fx, 0.002 * armR, 0.044 * armR),
      ]);
      const fingerGeo = createTaperedTubeGeometry(
        fingerCurve,
        14,
        (t) => (0.021 - t * 0.0035) * armR * fScale,
        8,
        0.92
      );
      attachMesh(handBone, fingerGeo, handSkinMat);
    }

    // Opposable 2-Segment Articulated Thumb locked cleanly across the fist
    const thumbCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-dir * 0.058 * armR, -0.005 * armR, 0.018 * armR),
      new THREE.Vector3(-dir * 0.052 * armR, -0.028 * armR, 0.064 * armR),
      new THREE.Vector3(-dir * 0.008 * armR, -0.032 * armR, 0.076 * armR),
    ]);
    const thumbGeo = createTaperedTubeGeometry(
      thumbCurve,
      14,
      (t) => (0.025 - t * 0.004) * armR,
      8,
      0.9
    );
    attachMesh(handBone, thumbGeo, handSkinMat);
  });

  // ==========================================================================
  // 6. CONTINUOUS SKINNED LEGS & CONTOURED GROUNDED FEET (Zero Knee Spheres)
  // ==========================================================================
  const showAnkleTape = Boolean(bp.hasAnkleTape);
  const footSkinMat = isPanda ? pandaDarkBrownMat : skinMat;
  const legR = pr.legThickness;
  const legSkinnedMeshes: THREE.SkinnedMesh[] = [];

  [
    {
      legBone: leftLeg,
      shinBone: leftShin,
      footBone: leftFoot,
      indices: [0, 13, 14, 15] as const,
      dir: -1,
    },
    {
      legBone: rightLeg,
      shinBone: rightShin,
      footBone: rightFoot,
      indices: [0, 16, 17, 18] as const,
      dir: 1,
    },
  ].forEach(({ legBone, shinBone, footBone, indices, dir }) => {
    const legGeo = buildContinuousSkinnedLimbGeometry(
      thighLen,
      shinLen,
      0.132 * legR,
      0.12 * legR,
      0.1 * legR,
      0.098 * legR,
      0.081 * legR,
      indices[0],
      indices[1],
      indices[2],
      indices[3],
      true,
      dir
    );
    const legSkinned = new THREE.SkinnedMesh(legGeo, legMat);
    legSkinned.castShadow = !isSoftwareGl;
    legSkinned.receiveShadow = !isSoftwareGl;
    legSkinned.frustumCulled = false;
    legBone.add(legSkinned);
    legSkinnedMeshes.push(legSkinned);

    if (showAnkleTape && !op.hasShoes) {
      const tapeGeo = new THREE.CylinderGeometry(
        0.094 * legR,
        0.088 * legR,
        0.088 * pr.legLength,
        24,
        6
      );
      const tPos2 = tapeGeo.attributes.position;
      for (let i = 0; i < tPos2.count; i++) {
        const ty = tPos2.getY(i);
        const wrapRidge = 1 + Math.sin((ty / (0.088 * pr.legLength)) * Math.PI * 6) * 0.025;
        tPos2.setX(i, tPos2.getX(i) * wrapRidge);
        tPos2.setZ(i, tPos2.getZ(i) * wrapRidge);
      }
      tapeGeo.computeVertexNormals();
      const tape = attachMesh(shinBone, tapeGeo, whiteTapeMat);
      tape.position.set(0, -shinLen * 0.75, 0.004);
    }

    // Contoured Anatomical Foot with Heel Cup, Medial Arch, Forefoot Ball & Flat Ground Sole
    const fs = pr.footScale;
    const footGeo = new THREE.BoxGeometry(0.22 * fs, 0.12 * fs, 0.31 * fs, 14, 10, 18);
    const fPos = footGeo.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      const ux = fPos.getX(i) / (0.11 * fs); // -1..1
      const uy = fPos.getY(i) / (0.06 * fs); // -1..1
      const uz = fPos.getZ(i) / (0.155 * fs); // -1 (heel) .. +1 (toe box)
      const tFwd = (uz + 1) * 0.5; // 0..1

      // Spherify box while preserving flat ground-contact sole
      const r2 = ux * ux * 0.7 + uy * uy * 0.8 + uz * uz * 0.7;
      const roundEnv = 1 / Math.max(1, Math.sqrt(r2));

      // Narrower heel cup (0.78), wider forefoot toe box (1.14), subtle medial arch indent
      const widthProfile = 0.78 + Math.sin(tFwd * Math.PI * 0.78) * 0.36;
      const instepSlope = uy > 0 ? 1 - tFwd * 0.42 : 1.0;

      let fx = ux * 0.11 * fs * widthProfile * roundEnv;
      let fy = uy * 0.062 * fs * instepSlope * roundEnv;
      const fz = uz * 0.155 * fs * roundEnv;

      // Subtle medial longitudinal arch lift on inner foot edge
      if (uy < 0 && ux * -dir > 0.15 && Math.abs(uz) < 0.45) {
        fy += 0.008 * fs * (1 - Math.abs(uz) / 0.45);
      }
      // Strictly flat bottom sole at fy = -0.036 * fs
      if (fy < -0.036 * fs) {
        fy = -0.036 * fs + (fy + 0.036 * fs) * 0.08;
      }
      fPos.setXYZ(i, fx, fy, fz);
    }
    footGeo.computeVertexNormals();
    const foot = attachMesh(footBone, footGeo, op.hasShoes ? shoeMat : footSkinMat);
    foot.position.set(0, -0.012 * fs, 0.028 * fs);

    if (!op.hasShoes) {
      // Sculpted Graduated Toes (5 anatomical toes for human fighters, 4 plump paw toes for animals)
      const toeCount = ['human_rikishi', 'human_anime'].includes(species) ? 5 : 4;
      for (let tIdx = 0; tIdx < toeCount; tIdx++) {
        const frac = toeCount === 5 ? (tIdx - 2) / 2 : (tIdx - 1.5) / 1.5; // -1..1
        const isBigToe = (dir === -1 && tIdx === 4) || (dir === 1 && tIdx === 0);
        const toeScale =
          toeCount === 5
            ? isBigToe
              ? 1.18
              : 1.02 - Math.abs(frac - (dir === -1 ? 0.6 : -0.6)) * 0.16
            : 1.04 - Math.abs(frac) * 0.06;
        const toeR = 0.022 * fs * toeScale;
        const toeGeo = new THREE.SphereGeometry(toeR, 14, 12);
        toeGeo.scale(1.04, 0.8, 1.24);
        const toe = attachMesh(footBone, toeGeo, footSkinMat);
        toe.position.set(
          frac * 0.072 * fs,
          -0.026 * fs,
          (0.164 - Math.pow(Math.abs(frac), 1.6) * 0.026) * fs
        );
      }
    }
  });

  // Bind all SkinnedMeshes (Torso, Left/Right Arms, Left/Right Legs) in neutral bind pose, then apply fighting stance!
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(skeletonBones);
  torsoSkinnedMesh.bind(skeleton);
  armSkinnedMeshes.forEach((m) => m.bind(skeleton));
  legSkinnedMeshes.forEach((m) => m.bind(skeleton));

  // Now apply symmetric martial arts guard pose to arm & leg bones so the SkinnedMeshes deform organically!
  [
    { upperBone: leftArm, foreBone: leftForearm, handBone: leftHand, dir: -1 },
    { upperBone: rightArm, foreBone: rightForearm, handBone: rightHand, dir: 1 },
  ].forEach(({ upperBone, foreBone, handBone, dir }) => {
    upperBone.rotation.set(-0.34, dir * -0.14, dir * 0.48);
    foreBone.rotation.set(-0.92, dir * 0.16, dir * -0.24);
    handBone.rotation.set(0.08, dir * -0.16, dir * 0.08);
  });

  [
    { legBone: leftLeg, shinBone: leftShin, footBone: leftFoot, dir: -1 },
    { legBone: rightLeg, shinBone: rightShin, footBone: rightFoot, dir: 1 },
  ].forEach(({ legBone, shinBone, footBone, dir }) => {
    legBone.rotation.set(-0.2, 0, dir * 0.26);
    shinBone.rotation.set(0.22, 0, -dir * 0.23);
    footBone.rotation.set(-0.02, -dir * 0.16, -dir * 0.03);
  });

  // ==========================================================================
  // 7. SURFACE-CONFORMAL 360° HEADBAND WITH EMBOSSED GOLD MEDALLION & TAILS
  // ==========================================================================
  const boneMap: Record<string, THREE.Object3D> = {
    root,
    hips,
    spine,
    chest,
    torso: chest,
    neck,
    head,
    mouthRig,
    leftEyelid,
    rightEyelid,
    leftShoulder,
    leftArm,
    leftForearm,
    leftHand,
    rightShoulder,
    rightArm,
    rightForearm,
    rightHand,
    leftLeg,
    leftShin,
    leftFoot,
    rightLeg,
    rightShin,
    rightFoot,
  };

  for (const cp of bp.customParts || []) {
    if (cp.visible === false) continue;
    const targetBone = boneMap[cp.bone] || chest;
    const pColor = cp.colorHex || pal.accent;
    const mat = createStudioMaterial(pColor, cp.materialType || 'toon_matte');

    if (cp.geometryType === 'headband_wrap' && cp.bone === 'head') {
      const hbRadSegs = Math.round(56 * subMult);
      const hbHeightSegs = 10;

      // Single continuous curved fabric band wrapping 360° around the exact head surface
      const hbGeo = new THREE.CylinderGeometry(
        1,
        1,
        hbHalfH * 2,
        hbRadSegs,
        hbHeightSegs,
        false
      );
      const hbPos = hbGeo.attributes.position;
      for (let i = 0; i < hbPos.count; i++) {
        const vx = hbPos.getX(i);
        const vy = hbPos.getY(i);
        const vz = hbPos.getZ(i);
        const rNorm = Math.hypot(vx, vz);
        const theta = Math.atan2(vx, vz);
        const yHead = hbCenterY + vy;
        const { rx, rz } = getHeadRadiiAtY(yHead);
        const tY = vy / hbHalfH;
        const foldCrease = Math.cos(tY * Math.PI * 2) * 0.0018;
        const clothThickness = 0.006 + (1 - tY * tY) * 0.015 + foldCrease;
        const capFactor = rNorm < 0.5 ? rNorm * 0.92 : 1.0;
        const px = Math.sin(theta) * (rx + clothThickness) * capFactor;
        const pz = Math.cos(theta) * (rz + clothThickness) * capFactor;
        hbPos.setXYZ(i, px, yHead, pz);
      }
      hbGeo.computeVertexNormals();
      attachMesh(head, hbGeo, mat, 'headgear');

      const { rz: centerRz } = getHeadRadiiAtY(hbCenterY);
      const hbFrontZ = centerRz + 0.021;
      const hbBackZ = -(centerRz + 0.019);

      // Centered circular embossed golden ornament integrated flush on the forehead band
      const bossDomeGeo = new THREE.SphereGeometry(0.068, 28, 20);
      bossDomeGeo.scale(1.0, 1.0, 0.42);
      const badgeGold = attachMesh(head, bossDomeGeo, accentMat, 'headgear');
      badgeGold.position.set(0, hbCenterY, hbFrontZ + 0.004);
      badgeGold.rotation.x = -0.14;

      const badgeRim = attachMesh(
        head,
        new THREE.TorusGeometry(0.067, 0.0115, 14, 32),
        accentMat,
        'headgear'
      );
      badgeRim.position.set(0, hbCenterY, hbFrontZ + 0.004);
      badgeRim.rotation.x = -0.14;

      // Believable rear fabric knot at the back of the head
      const knotCoreGeo = new THREE.SphereGeometry(0.056, 20, 16);
      knotCoreGeo.scale(1.18, 0.95, 0.85);
      const knot = attachMesh(head, knotCoreGeo, mat, 'headgear');
      knot.position.set(0, hbCenterY - 0.006, hbBackZ - 0.008);

      // Two short, elegant fabric tails hanging naturally down the back of the head
      [-1, 1].forEach((dir) => {
        const tailPts = [
          new THREE.Vector3(dir * 0.022, hbCenterY - 0.015, hbBackZ - 0.014),
          new THREE.Vector3(
            dir * 0.058,
            hbCenterY - 0.11,
            -getHeadRadiiAtY(hbCenterY - 0.11).rz - 0.034
          ),
          new THREE.Vector3(
            dir * 0.088,
            hbCenterY - 0.22,
            -getHeadRadiiAtY(hbCenterY - 0.22).rz - 0.04
          ),
          new THREE.Vector3(
            dir * 0.105,
            hbCenterY - 0.31,
            -getHeadRadiiAtY(hbCenterY - 0.31).rz - 0.037
          ),
        ];
        const tailCurve = new THREE.CatmullRomCurve3(tailPts);
        const tailGeo = createTaperedTubeGeometry(
          tailCurve,
          18,
          (t) => (0.022 + Math.sin(t * Math.PI) * 0.012) * (1 - t * 0.35),
          10,
          0.46
        );
        attachMesh(head, tailGeo, mat, 'headgear');
      });
      continue;
    }

    if (
      (cp.id === 'hb2' ||
        cp.id === 'hb3' ||
        cp.id === 'headband_emblem' ||
        cp.geometryType === 'ribbon_tail') &&
      (bp.customParts || []).some((x) => x.geometryType === 'headband_wrap')
    ) {
      continue;
    }

    const geo = createCustomPartGeometry(cp.geometryType);
    const dirs = cp.mirrorX ? [1, -1] : [1];
    for (const dir of dirs) {
      const g = dir === 1 ? geo : geo.clone();
      const m = attachMesh(targetBone, g, mat, cp.partGroup || 'accessory');
      m.position.set((cp.position[0] || 0) * dir, cp.position[1] || 0, cp.position[2] || 0);
      m.rotation.set(
        cp.rotation[0] || 0,
        (cp.rotation[1] || 0) * dir,
        (cp.rotation[2] || 0) * dir
      );
      m.scale.set(
        (cp.scale[0] || 1) * (cp.mirrorX && dir === -1 ? -1 : 1),
        cp.scale[1] || 1,
        cp.scale[2] || 1
      );
    }
  }

  // Ground character cleanly at y = 0 and record baseRootY
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  let baseRootY = 0;
  if (Number.isFinite(box.min.y)) {
    baseRootY = -box.min.y;
    root.position.y = baseRootY;
  }

  // 8. 3D Combat Visual Effect Meshes (Subtle Fist Spark, Orbiting Stun Stars, Frozen Ice Crystal)
  const impactGroup = new THREE.Group();
  impactGroup.position.set(0, 1.05, 0.86);
  impactGroup.visible = false;

  const starBurstGeo = new THREE.OctahedronGeometry(0.11, 0);
  const starBurstMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#f59e0b',
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });
  const starBurst = new THREE.Mesh(starBurstGeo, starBurstMat);
  starBurst.scale.set(1.1, 1.1, 0.45);
  impactGroup.add(starBurst);
  root.add(impactGroup);

  // Orbiting 3D Stun Stars above Head
  const stunStarsGroup = new THREE.Group();
  stunStarsGroup.position.set(0, 0.72, 0);
  stunStarsGroup.visible = false;
  for (let s = 0; s < 3; s++) {
    const ang = (s / 3) * Math.PI * 2;
    const starMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.085, 0),
      new THREE.MeshStandardMaterial({
        color: '#fde047',
        emissive: '#f59e0b',
        emissiveIntensity: 0.8,
        roughness: 0.2,
      })
    );
    starMesh.position.set(Math.cos(ang) * 0.42, 0, Math.sin(ang) * 0.42);
    stunStarsGroup.add(starMesh);
  }
  head.add(stunStarsGroup);

  // Translucent 3D Ice Crystal Block for Frozen State
  const iceGeo = new THREE.BoxGeometry(1.45, 2.05, 1.35);
  const iceMat = new THREE.MeshPhysicalMaterial({
    color: '#67e8f9',
    emissive: '#06b6d4',
    emissiveIntensity: 0.2,
    transparent: true,
    opacity: 0.48,
    roughness: 0.15,
    metalness: 0.1,
    clearcoat: 0.9,
    depthWrite: false,
  });
  const iceBlockMesh = new THREE.Mesh(iceGeo, iceMat);
  iceBlockMesh.position.set(0, 1.0, 0);
  iceBlockMesh.visible = false;
  root.add(iceBlockMesh);

  // Start eyelids hidden until a blink occurs
  leftEyelid.visible = false;
  rightEyelid.visible = false;

  return {
    root,
    baseRootY,
    bones: boneMap,
    textures,
    impactGroup,
    stunStarsGroup,
    iceBlockMesh,
  };
}

// ============================================================================
// SHARED OFFSCREEN 3D SNAPSHOT RENDERER (For Icons & Roster Cards — Zero Context Exhaustion)
// ============================================================================
const snapshotCache = new Map<string, string>();
let sharedOffscreenRenderer: THREE.WebGLRenderer | null = null;
let sharedOffscreenScene: THREE.Scene | null = null;
let sharedOffscreenCamera: THREE.PerspectiveCamera | null = null;

export function renderSumo3DSnapshotDataUrl(
  character: SumoCharacterType = 'rikishi',
  team: 'left' | 'right' = 'left',
  viewMode: 'library' | 'side' = 'library'
): string {
  const key = `cel_lib_v5_${viewMode}_${character}__${team}`;
  if (snapshotCache.has(key)) {
    return snapshotCache.get(key)!;
  }

  try {
    if (!sharedOffscreenRenderer) {
      sharedOffscreenRenderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
      });
      sharedOffscreenRenderer.setSize(512, 512);
      sharedOffscreenRenderer.setPixelRatio(1);
      sharedOffscreenRenderer.outputColorSpace = THREE.SRGBColorSpace;
      sharedOffscreenRenderer.toneMapping = THREE.ACESFilmicToneMapping;
      sharedOffscreenRenderer.toneMappingExposure = 1.06;

      sharedOffscreenScene = new THREE.Scene();

      sharedOffscreenCamera = new THREE.PerspectiveCamera(32, 1, 0.1, 40);
      sharedOffscreenCamera.position.set(0, 1.32, 4.35);
      sharedOffscreenCamera.lookAt(0, 1.04, 0);

      const hemi = new THREE.HemisphereLight('#fff4ec', '#3b2d38', 1.18);
      sharedOffscreenScene.add(hemi);
      const keyLight = new THREE.DirectionalLight('#fff8f0', 1.58);
      keyLight.position.set(2.4, 4.4, 4.8);
      sharedOffscreenScene.add(keyLight);
      const fillLight = new THREE.DirectionalLight('#ffe4d6', 0.65);
      fillLight.position.set(-2.8, 2.2, 3.6);
      sharedOffscreenScene.add(fillLight);
      const rimLight = new THREE.DirectionalLight('#e2e8f0', 0.55);
      rimLight.position.set(0, 3.2, -3.8);
      sharedOffscreenScene.add(rimLight);

      // Soft studio floor shadow disc matching FORM3D Character Library cards
      const sCanvas = document.createElement('canvas');
      sCanvas.width = 128;
      sCanvas.height = 128;
      const sctx = sCanvas.getContext('2d')!;
      const sg = sctx.createRadialGradient(64, 64, 8, 64, 64, 60);
      sg.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
      sg.addColorStop(0.65, 'rgba(0, 0, 0, 0.22)');
      sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      sctx.fillStyle = sg;
      sctx.fillRect(0, 0, 128, 128);
      const shadowTex = new THREE.CanvasTexture(sCanvas);
      const floorShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(1.75, 1.05),
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.9,
        })
      );
      floorShadow.rotation.x = -Math.PI / 2;
      floorShadow.position.y = 0.01;
      sharedOffscreenScene.add(floorShadow);
    }

    const bp = resolveSumo3DBlueprint(character, team);
    const built = buildSumo3DCharacterMesh(bp, 2, false);
    if (viewMode === 'side') {
      built.root.rotation.y = team === 'left' ? Math.PI / 2 : -Math.PI / 2;
      if (built.bones.head) {
        built.bones.head.rotation.y = 0;
      }
    } else {
      // Exact 3/4 Character Library presentation angle (showing face, outfit, and 3D depth)
      built.root.rotation.y = -0.34;
      if (built.bones.head) {
        built.bones.head.rotation.y = 0.06;
      }
    }

    sharedOffscreenScene!.add(built.root);
    sharedOffscreenRenderer!.render(sharedOffscreenScene!, sharedOffscreenCamera!);
    const dataUrl = sharedOffscreenRenderer!.domElement.toDataURL('image/png');

    // Clean up temporary mesh & textures
    sharedOffscreenScene!.remove(built.root);
    built.root.traverse((obj: any) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m: any) => m.dispose());
        else obj.material.dispose();
      }
    });
    built.textures.forEach((t) => t.dispose());

    if (dataUrl && dataUrl.startsWith('data:image/')) {
      snapshotCache.set(key, dataUrl);
      return dataUrl;
    }
  } catch {
    // Fallback handled below
  }
  return '';
}

// ============================================================================
// REAL-TIME 15-BONE 3D SKELETAL COMBAT ANIMATION ENGINE
// ============================================================================
interface CombatAnimState {
  isPushing: boolean;
  isOpponentPushing: boolean;
  isStunned: boolean;
  isFrozen: boolean;
  hasLost: boolean;
  isWinner: boolean;
  previewAnim: SumoAnimPreset;
  pushLatchUntil: number;
  recoilLatchUntil: number;
}

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  return THREE.MathUtils.damp(current, target, lambda, dt);
}

function updateSumo3DBonePose(
  built: Sumo3DRiggedCharacter,
  bp: Sumo3DBlueprint,
  team: 'left' | 'right',
  state: CombatAnimState,
  elapsed: number,
  dt: number,
  nowMs: number
) {
  const { root, baseRootY, bones, impactGroup, stunStarsGroup, iceBlockMesh } = built;
  const isLeft = team === 'left';
  const dirSign = isLeft ? 1 : -1;
  const phaseOffset = isLeft ? 0 : 1.35; // Offset left & right wrestlers slightly so their idle bounces look organic
  const t = elapsed + phaseOffset;

  const isSumoBody =
    bp.outfitPattern?.type === 'sumo_mawashi' ||
    ['human_rikishi', 'panda', 'shiba', 'tiger', 'bear', 'hamster'].includes(bp.species);
  const baseHipY = (isSumoBody ? 0.58 : 0.66) * (bp.proportions.legLength || 1.0);

  const activePush = state.isPushing || nowMs < state.pushLatchUntil;
  const activeRecoil = state.isOpponentPushing || nowMs < state.recoilLatchUntil;
  const preset = state.previewAnim || 'auto';

  // Pure 90-degree side-profile orientation so players face each other seeing only the side part on screen
  const sideProfileYaw = dirSign * (Math.PI / 2);
  let targetRootYaw = sideProfileYaw;
  let targetRootX = 0;
  let targetRootY = 0;
  let targetRootPitch = 0;
  let targetRootRoll = 0;

  let hipDx = 0;
  let hipDy = 0;
  let hipDz = 0;
  let hipRx = 0.04;
  let hipRy = 0;
  let hipRz = 0;

  let chestRx = 0.05;
  let chestRy = 0;
  let chestRz = 0;
  const chestScale = 1 + Math.sin(t * 2.8) * 0.02;

  // Head looks straight ahead at opponent in clean side profile
  let headRx = -0.02;
  let headRy = 0;
  let headRz = 0;

  // Default Side-Profile Martial Arts Guard Arms (hands held in front of body, matching Screenshot 2)
  let lArmRx = -0.35;
  let lArmRy = 0.05;
  let lArmRz = -0.18;
  let lForeRx = -1.05;
  let lForeRy = 0;
  let lForeRz = 0.08;

  let rArmRx = -0.35;
  let rArmRy = -0.05;
  let rArmRz = 0.18;
  let rForeRx = -1.05;
  let rForeRy = 0;
  let rForeRz = -0.08;

  // Default Side-Profile Balanced Sumo Stance Legs
  let lLegRx = -0.16;
  let lLegRz = -0.14;
  let lShinRx = 0.18;
  let lShinRz = 0.12;

  let rLegRx = -0.16;
  let rLegRz = 0.14;
  let rShinRx = 0.18;
  let rShinRz = -0.12;

  // Periodic 3D Eyelid Blinking (single & double blinks)
  const blinkCycle = (t * 0.95) % 3.2;
  let eyelidScaleY = 0.02;
  if (blinkCycle > 2.98) {
    const p = (blinkCycle - 2.98) / 0.22;
    eyelidScaleY = 0.02 + Math.sin(p * Math.PI) * 0.98;
  }

  // Evaluate priority state or explicit animation preset
  if (state.hasLost) {
    // Ring-Out Tumble: launched backward off-balance outside the circular arena
    targetRootX = -dirSign * 0.38;
    targetRootY = 0.04;
    targetRootRoll = -dirSign * 0.46;
    hipDy = -0.1;
    hipDz = -0.18;
    hipRx = -0.32;
    chestRx = -0.28;
    headRx = -0.22;
    lArmRx = -1.95 + Math.sin(elapsed * 18) * 0.42;
    lArmRz = -0.45;
    rArmRx = -1.95 + Math.cos(elapsed * 18) * 0.42;
    rArmRz = 0.45;
    lForeRx = -0.25;
    rForeRx = -0.25;
    lLegRx = -0.68 + Math.sin(elapsed * 16) * 0.28;
    rLegRx = -0.52 + Math.cos(elapsed * 16) * 0.28;
    eyelidScaleY = 0.94;
  } else if (state.isWinner || preset === 'victory') {
    // Grand Yokozuna Victory Celebration: turn FORWARD toward the screen & cheer!
    const hop = Math.abs(Math.sin(elapsed * 6.4));
    hipDy = hop * 0.22 - 0.03;
    targetRootYaw = Math.sin(elapsed * 3.8) * 0.14;
    targetRootRoll = Math.sin(elapsed * 6.4) * 0.06;
    chestRx = -0.08;
    chestRz = Math.sin(elapsed * 6.4) * 0.08;
    headRx = -0.08;
    headRy = Math.sin(elapsed * 3.8) * 0.08;
    lArmRx = -2.45 + Math.sin(elapsed * 11.5) * 0.24;
    lArmRz = -0.44;
    lForeRx = -0.22;
    rArmRx = -2.45 + Math.sin(elapsed * 11.5) * 0.24;
    rArmRz = 0.44;
    rForeRx = -0.22;
    lLegRx = -0.2 - (1 - hop) * 0.18;
    rLegRx = -0.2 - (1 - hop) * 0.18;
    lShinRx = 0.22 + (1 - hop) * 0.2;
    rShinRx = 0.22 + (1 - hop) * 0.2;
  } else if (state.isFrozen) {
    // Frozen in Ice Crystal: rapid shivering in guarded pose
    targetRootX = Math.sin(elapsed * 48) * 0.025;
    hipDy = -0.07;
    lArmRx = -0.75;
    rArmRx = -0.75;
    lForeRx = -1.35;
    rForeRx = -1.35;
  } else if (state.isStunned) {
    // Dizzy Stunned Wobble with Orbiting 3D Stars
    hipDz = Math.sin(elapsed * 5.5) * 0.05;
    hipDy = -0.08;
    chestRx = 0.12 + Math.cos(elapsed * 5.5) * 0.08;
    headRx = 0.14 + Math.sin(elapsed * 7) * 0.1;
    headRy = 0;
    lArmRx = -0.3 + Math.sin(elapsed * 6) * 0.16;
    lArmRz = -0.22;
    lForeRx = -0.58;
    rArmRx = -0.3 + Math.cos(elapsed * 6) * 0.16;
    rArmRz = 0.22;
    rForeRx = -0.58;
    eyelidScaleY = 0.72;
  } else if (activePush || preset === 'push' || preset === 'fight') {
    // EXPLOSIVE FORWARD LUNGE & TWO-HAND TSUPPARI PALM PUSH INTO THE OTHER PLAYER!
    const strikeSpeed = 16.0;
    const strikePhase = elapsed * strikeSpeed;
    const leftThrust = Math.max(0, Math.sin(strikePhase));
    const rightThrust = Math.max(0, Math.sin(strikePhase + Math.PI));

    targetRootYaw = sideProfileYaw;
    // Strong forward lunge directly into the opponent along world X
    targetRootX = dirSign * (0.42 + Math.sin(elapsed * 14) * 0.06);
    hipDy = -0.1 + Math.abs(Math.sin(strikePhase)) * 0.03;
    hipDz = 0.18;
    hipRx = 0.22;
    hipRy = (rightThrust - leftThrust) * 0.08;

    chestRx = 0.24;
    chestRy = (rightThrust - leftThrust) * 0.12;
    headRx = -0.14;
    headRy = 0;

    // Powerful forward palm thrusts extending straight toward the opponent in side profile
    lArmRx = -1.32 - leftThrust * 0.42;
    lArmRy = 0;
    lArmRz = -0.15;
    lForeRx = -0.35 + leftThrust * 0.28;
    lForeRz = 0;

    rArmRx = -1.32 - rightThrust * 0.42;
    rArmRy = 0;
    rArmRz = 0.15;
    rForeRx = -0.35 + rightThrust * 0.28;
    rForeRz = 0;

    // Driving sumo lunge stride (front leg driving forward, back leg pushing off)
    lLegRx = -0.56 - leftThrust * 0.1;
    lShinRx = 0.58 + leftThrust * 0.08;
    rLegRx = 0.22 + rightThrust * 0.12;
    rShinRx = 0.24;
  } else if (activeRecoil) {
    // Being Pushed Backward by Opponent: braces and slides backward under impact
    const shudder = Math.sin(elapsed * 28) * 0.03;
    targetRootYaw = sideProfileYaw;
    targetRootX = -dirSign * 0.26 + shudder;
    hipDy = -0.1;
    hipDz = -0.14;
    hipRx = -0.12;
    chestRx = -0.16 + shudder;
    headRx = 0.1;
    headRy = 0;

    // Raised defensive arms absorbing the opponent's push
    lArmRx = -1.05;
    lArmRz = -0.2;
    lForeRx = -0.95;
    rArmRx = -1.05;
    rArmRz = 0.2;
    rForeRx = -0.95;

    lLegRx = -0.45;
    lShinRx = 0.52;
    rLegRx = -0.28;
    rShinRx = 0.36;
  } else if (preset === 'blink') {
    // Dedicated Expressive Double Eye-Blink
    const bc = (elapsed * 1.4) % 2.2;
    if ((bc > 0.3 && bc < 0.52) || (bc > 1.1 && bc < 1.3) || (bc > 1.38 && bc < 1.58)) {
      eyelidScaleY = 1.02;
    }
    headRx = Math.sin(elapsed * 2.4) * 0.06;
    headRy = 0;
    hipDy = Math.sin(elapsed * 2.8) * 0.025;
  } else if (preset === 'bounce') {
    // Dedicated Subtle Body Bouncing in Side Profile
    const b = Math.sin(elapsed * 5.2);
    hipDy = -0.05 + b * 0.06;
    chestRx = 0.06 - b * 0.05;
    headRx = -0.03 + b * 0.04;
    headRy = 0;
    lArmRx = -0.42 + b * 0.11;
    rArmRx = -0.42 + b * 0.11;
    lLegRx = -0.32 + b * 0.11;
    rLegRx = -0.32 + b * 0.11;
    lShinRx = 0.36 - b * 0.11;
    rShinRx = 0.36 - b * 0.11;
  } else {
    // ACTIVE SIDE-PROFILE FIGHTING STANCE: Idle breathing + rhythmic knee bounce + guard weave facing opponent
    const bounceWave = Math.sin(t * 4.4);
    const swayWave = Math.sin(t * 2.2);
    const guardWeave = Math.cos(t * 4.4);

    hipDx = 0;
    hipDy = -0.045 + bounceWave * 0.028;
    hipDz = swayWave * 0.025;
    hipRx = 0.05;
    hipRy = 0;
    hipRz = 0;

    chestRx = 0.06 - bounceWave * 0.02;
    chestRy = 0;
    chestRz = 0;

    headRx = -0.03 + bounceWave * 0.02;
    headRy = 0;
    headRz = 0;

    // Ready guard hands held forward in side profile
    lArmRx = -0.38 + guardWeave * 0.06;
    lArmRz = -0.18;
    lForeRx = -1.06 + guardWeave * 0.06;

    rArmRx = -0.34 - guardWeave * 0.06;
    rArmRz = 0.18;
    rForeRx = -1.02 - guardWeave * 0.06;

    lLegRx = -0.22 + bounceWave * 0.035;
    lShinRx = 0.25 - bounceWave * 0.035;
    rLegRx = -0.18 + bounceWave * 0.035;
    rShinRx = 0.21 - bounceWave * 0.035;
  }

  // Smooth exponential damping across all 15 bones
  const k = 14;
  root.position.x = dampAngle(root.position.x, targetRootX, k, dt);
  root.position.y = dampAngle(root.position.y, baseRootY + targetRootY, k, dt);
  root.rotation.x = dampAngle(root.rotation.x, targetRootPitch, k, dt);
  root.rotation.y = dampAngle(root.rotation.y, targetRootYaw, k, dt);
  root.rotation.z = dampAngle(root.rotation.z, targetRootRoll, k, dt);

  if (bones.hips) {
    bones.hips.position.x = dampAngle(bones.hips.position.x, hipDx, k, dt);
    bones.hips.position.y = dampAngle(bones.hips.position.y, baseHipY + hipDy, k, dt);
    bones.hips.position.z = dampAngle(bones.hips.position.z, hipDz, k, dt);
    bones.hips.rotation.x = dampAngle(bones.hips.rotation.x, hipRx, k, dt);
    bones.hips.rotation.y = dampAngle(bones.hips.rotation.y, hipRy, k, dt);
    bones.hips.rotation.z = dampAngle(bones.hips.rotation.z, hipRz, k, dt);
  }

  if (bones.chest) {
    bones.chest.rotation.x = dampAngle(bones.chest.rotation.x, chestRx, k, dt);
    bones.chest.rotation.y = dampAngle(bones.chest.rotation.y, chestRy, k, dt);
    bones.chest.rotation.z = dampAngle(bones.chest.rotation.z, chestRz, k, dt);
    bones.chest.scale.set(chestScale, 1 + (chestScale - 1) * 0.7, chestScale);
  }

  if (bones.head) {
    bones.head.rotation.x = dampAngle(bones.head.rotation.x, headRx, k, dt);
    bones.head.rotation.y = dampAngle(bones.head.rotation.y, headRy, k, dt);
    bones.head.rotation.z = dampAngle(bones.head.rotation.z, headRz, k, dt);
  }

  if (bones.leftEyelid && bones.rightEyelid) {
    const lidY = dampAngle(bones.leftEyelid.scale.y, eyelidScaleY, 26, dt);
    bones.leftEyelid.scale.y = lidY;
    bones.rightEyelid.scale.y = lidY;
    const showLid = lidY > 0.14;
    bones.leftEyelid.visible = showLid;
    bones.rightEyelid.visible = showLid;
  }

  if (bones.leftArm && bones.leftForearm) {
    bones.leftArm.rotation.x = dampAngle(bones.leftArm.rotation.x, lArmRx, k, dt);
    bones.leftArm.rotation.y = dampAngle(bones.leftArm.rotation.y, lArmRy, k, dt);
    bones.leftArm.rotation.z = dampAngle(bones.leftArm.rotation.z, lArmRz, k, dt);
    bones.leftForearm.rotation.x = dampAngle(bones.leftForearm.rotation.x, lForeRx, k, dt);
    bones.leftForearm.rotation.y = dampAngle(bones.leftForearm.rotation.y, lForeRy, k, dt);
    bones.leftForearm.rotation.z = dampAngle(bones.leftForearm.rotation.z, lForeRz, k, dt);
  }

  if (bones.rightArm && bones.rightForearm) {
    bones.rightArm.rotation.x = dampAngle(bones.rightArm.rotation.x, rArmRx, k, dt);
    bones.rightArm.rotation.y = dampAngle(bones.rightArm.rotation.y, rArmRy, k, dt);
    bones.rightArm.rotation.z = dampAngle(bones.rightArm.rotation.z, rArmRz, k, dt);
    bones.rightForearm.rotation.x = dampAngle(bones.rightForearm.rotation.x, rForeRx, k, dt);
    bones.rightForearm.rotation.y = dampAngle(bones.rightForearm.rotation.y, rForeRy, k, dt);
    bones.rightForearm.rotation.z = dampAngle(bones.rightForearm.rotation.z, rForeRz, k, dt);
  }

  if (bones.leftLeg && bones.leftShin && bones.rightLeg && bones.rightShin) {
    bones.leftLeg.rotation.x = dampAngle(bones.leftLeg.rotation.x, lLegRx, k, dt);
    bones.leftLeg.rotation.z = dampAngle(bones.leftLeg.rotation.z, lLegRz, k, dt);
    bones.leftShin.rotation.x = dampAngle(bones.leftShin.rotation.x, lShinRx, k, dt);
    bones.leftShin.rotation.z = dampAngle(bones.leftShin.rotation.z, lShinRz, k, dt);

    bones.rightLeg.rotation.x = dampAngle(bones.rightLeg.rotation.x, rLegRx, k, dt);
    bones.rightLeg.rotation.z = dampAngle(bones.rightLeg.rotation.z, rLegRz, k, dt);
    bones.rightShin.rotation.x = dampAngle(bones.rightShin.rotation.x, rShinRx, k, dt);
    bones.rightShin.rotation.z = dampAngle(bones.rightShin.rotation.z, rShinRz, k, dt);
  }

  // Update 3D Combat Visual Effects
  impactGroup.visible = state.isPushing && !state.hasLost && !state.isWinner;
  if (impactGroup.visible) {
    const pulse = 0.85 + Math.abs(Math.sin(elapsed * 18)) * 0.55;
    impactGroup.scale.setScalar(pulse);
    impactGroup.rotation.z = elapsed * 8;
  }

  stunStarsGroup.visible = state.isStunned && !state.hasLost;
  if (stunStarsGroup.visible) {
    stunStarsGroup.rotation.y = elapsed * 5.2;
  }

  iceBlockMesh.visible = state.isFrozen;
}

// ============================================================================
// REACT COMPONENT: Sumo3DCharacter (Live WebGL for Arena + Cached 3D Render for Icons/Cards)
// ============================================================================
let activeLiveWebGLCount = 0;
const MAX_LIVE_WEBGL_CANVASES = 6;

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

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
  size?: 'icon' | 'card' | 'library' | 'compact' | 'normal';
  viewMode?: 'library' | 'side';
  previewAnim?: SumoAnimPreset;
  className?: string;
}

export const Sumo3DCharacter: React.FC<Sumo3DCharacterProps> = ({
  team,
  character = 'rikishi',
  isPushing = false,
  isOpponentPushing = false,
  isStunned = false,
  isFrozen = false,
  hasLost = false,
  isWinner = false,
  compact = false,
  size,
  viewMode,
  previewAnim = 'auto',
  className = '',
}) => {
  const resolvedSize = size || (compact ? 'compact' : 'normal');
  const wantsLiveWebGL = resolvedSize === 'normal' || resolvedSize === 'compact';
  const resolvedViewMode = viewMode || 'library';

  const mountRef = useRef<HTMLDivElement | null>(null);
  const [useStaticSnapshot, setUseStaticSnapshot] = useState<boolean>(!wantsLiveWebGL);
  const [snapshotUrl, setSnapshotUrl] = useState<string>('');

  const animStateRef = useRef<CombatAnimState>({
    isPushing,
    isOpponentPushing,
    isStunned,
    isFrozen,
    hasLost,
    isWinner,
    previewAnim,
    pushLatchUntil: 0,
    recoilLatchUntil: 0,
  });

  // Update mutable animation state ref & latch push/recoil impulses for 880ms so 350ms React timeouts never cut off the 3D punch/push combo!
  useEffect(() => {
    const now = performance.now();
    const s = animStateRef.current;
    if (isPushing) {
      s.pushLatchUntil = Math.max(s.pushLatchUntil, now + 880);
    }
    if (isOpponentPushing) {
      s.recoilLatchUntil = Math.max(s.recoilLatchUntil, now + 820);
    }
    s.isPushing = isPushing;
    s.isOpponentPushing = isOpponentPushing;
    s.isStunned = isStunned;
    s.isFrozen = isFrozen;
    s.hasLost = hasLost;
    s.isWinner = isWinner;
    s.previewAnim = previewAnim;
  }, [isPushing, isOpponentPushing, isStunned, isFrozen, hasLost, isWinner, previewAnim]);

  // Generate 3D snapshot for icon/card/library sizes or fallback
  useEffect(() => {
    if (!wantsLiveWebGL || useStaticSnapshot) {
      const url = renderSumo3DSnapshotDataUrl(character, team, resolvedViewMode);
      setSnapshotUrl(url);
    }
  }, [character, team, resolvedViewMode, wantsLiveWebGL, useStaticSnapshot]);

  // Mount Live 15-Bone Three.js WebGL Stage for Arena & VS Preview Fighters
  useEffect(() => {
    if (!wantsLiveWebGL) {
      setUseStaticSnapshot(true);
      return;
    }
    const container = mountRef.current;
    if (!container) return;

    if (activeLiveWebGLCount >= MAX_LIVE_WEBGL_CANVASES) {
      setUseStaticSnapshot(true);
      return;
    }

    setUseStaticSnapshot(false);
    activeLiveWebGLCount++;

    const isSoftwareGl = detectSoftwareWebGL();
    const w = Math.max(120, container.clientWidth || 260);
    const h = Math.max(120, container.clientHeight || 260);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 40);
    camera.position.set(0, 1.34, 6.25);
    camera.lookAt(0, 1.28, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(w, h);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Balanced Cel-Shaded Studio Lighting (preserves vibrant warm skin, royal blue, crimson & gold)
    const ambientLight = new THREE.AmbientLight('#ffffff', 0.92);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight('#fff8f2', '#6b5344', 0.55);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fffaf5', 1.15);
    keyLight.position.set(2.4, 4.4, 4.8);
    keyLight.castShadow = !isSoftwareGl;
    if (!isSoftwareGl) {
      keyLight.shadow.mapSize.set(512, 512);
      keyLight.shadow.camera.left = -1.8;
      keyLight.shadow.camera.right = 1.8;
      keyLight.shadow.camera.top = 2.6;
      keyLight.shadow.camera.bottom = -0.5;
      keyLight.shadow.bias = -0.0008;
      keyLight.shadow.normalBias = 0.03;
    }
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#ffe4d6', 0.45);
    fillLight.position.set(-2.6, 2.2, 3.6);
    scene.add(fillLight);

    // Grounded Contact Shadow on Dohyo Clay Floor
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d')!;
    const sg = sctx.createRadialGradient(64, 64, 10, 64, 64, 60);
    sg.addColorStop(0, 'rgba(58, 24, 4, 0.58)');
    sg.addColorStop(0.6, 'rgba(58, 24, 4, 0.25)');
    sg.addColorStop(1, 'rgba(58, 24, 4, 0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 128, 128);
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.85, 1.15),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.85,
      })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.01;
    scene.add(contactShadow);

    const bp = resolveSumo3DBlueprint(character, team);
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const built = buildSumo3DCharacterMesh(bp, maxAniso, isSoftwareGl);
    // Start immediately in 90-degree side-profile facing opponent
    built.root.rotation.y = team === 'left' ? Math.PI / 2 : -Math.PI / 2;
    scene.add(built.root);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const nw = Math.max(80, container.clientWidth);
      const nh = Math.max(80, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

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

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();

      updateSumo3DBonePose(
        built,
        bp,
        team,
        animStateRef.current,
        elapsed,
        dt,
        performance.now()
      );
      contactShadow.position.x = built.root.position.x;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      activeLiveWebGLCount = Math.max(0, activeLiveWebGLCount - 1);

      scene.traverse((obj: any) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m: any) => m.dispose());
          else obj.material.dispose();
        }
      });
      built.textures.forEach((t) => t.dispose());
      shadowTex.dispose();
      renderer.dispose();
    };
  }, [character, team, wantsLiveWebGL]);

  // Size classes matching SumoStadiumEnvironment & Character Library layout slots
  const sizeClasses =
    resolvedSize === 'icon'
      ? 'w-[34px] h-[34px] sm:w-[42px] sm:h-[42px]'
      : resolvedSize === 'library'
        ? 'w-full h-full'
        : resolvedSize === 'card'
          ? 'w-[120px] h-[120px] sm:w-[136px] sm:h-[136px] md:w-[148px] md:h-[148px]'
          : resolvedSize === 'compact'
            ? 'w-[116px] h-[116px] sm:w-[140px] sm:h-[140px] md:w-[162px] md:h-[162px]'
            : 'w-[170px] h-[170px] sm:w-[220px] sm:h-[220px] md:w-[275px] md:h-[275px] lg:w-[315px] lg:h-[315px] xl:w-[345px] xl:h-[345px]';

  const isLeft = team === 'left';

  return (
    <div
      className={`relative z-20 ${sizeClasses} select-none flex items-center justify-center ${className}`}
    >
      {/* Live 3D WebGL Mount Container */}
      {wantsLiveWebGL && !useStaticSnapshot ? (
        <div ref={mountRef} className="w-full h-full relative overflow-visible" />
      ) : (
        /* Cached 3D Three.js Render Snapshot for Character Library Cards & Icons */
        <div
          className={`w-full h-full flex items-center justify-center ${
            resolvedSize === 'library' ? '' : 'anim-sumo-idle'
          }`}
        >
          {snapshotUrl ? (
            <img
              src={snapshotUrl}
              alt={`${character} 3D`}
              className="w-full h-full object-contain pointer-events-none select-none transition-transform duration-200 group-hover:scale-105"
            />
          ) : (
            <div
              className={`w-4/5 h-4/5 rounded-full ${
                isLeft ? 'bg-blue-600' : 'bg-red-600'
              } border-2 border-amber-400 shadow-inner`}
            />
          )}
        </div>
      )}

      {/* Explosive Dohyo Clay Dust & Speed Lines Overlay During Active Push */}
      {isPushing && resolvedSize !== 'icon' && (
        <div
          className={`absolute inset-0 pointer-events-none flex items-center ${
            isLeft ? 'justify-start' : 'justify-end'
          }`}
        >
          <div
            className={`flex flex-col gap-1.5 ${
              isLeft ? '-ml-3 sm:-ml-5' : '-mr-3 sm:-mr-5 items-end'
            }`}
          >
            <span className="block w-6 sm:w-10 h-1 bg-white/90 rounded-full animate-pulse shadow" />
            <span className="block w-8 sm:w-12 h-1.5 bg-amber-300 rounded-full animate-pulse shadow" />
            <span className="block w-5 sm:w-8 h-1 bg-white/85 rounded-full animate-pulse shadow" />
          </div>
        </div>
      )}

      {/* Frozen Status Badge */}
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
