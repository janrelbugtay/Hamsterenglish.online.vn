import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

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
      headScale: 1.14,
      headWidth: 1.12,
      headHeight: 0.96,
      cheekFullness: 0.78,
      torsoWidth: 1.15,
      torsoHeight: 0.88,
      bellyRoundness: 0.58,
      armLength: 0.98,
      armThickness: 1.14,
      legLength: 0.96,
      legThickness: 1.18,
      footScale: 1.16,
    },
    surfaceDetail: {
      subdivisionLevel: 2,
      reliefDepth: 1.2,
      muscleDefinition: 1.1,
      clothFolds: 1.1,
      textureProjectionMode: 'hybrid',
    },
    facePaint: {
      eyeStyle: 'determined_sumo',
      eyeSize: 1.14,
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
        position: [0, 0.2, 0],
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
      'Cute cel-shaded chibi panda sumo wrestler with black eye patches, seamless black shoulder & ear fur, creamy white belly fur, and crimson mawashi belt with gold trim.',
    species: 'panda',
    hasAnkleTape: true,
    hasHeadband: true,
    headbandColor: '#dc2626',
    palette: {
      skin: '#f8fafc',
      skinShadow: '#cbd5e1',
      hair: '#18181b',
      hairHighlight: '#3f3f46',
      primaryOutfit: '#dc2626',
      secondaryOutfit: '#18181b',
      accent: '#fbbf24',
      eyeColor: '#1e293b',
      eyeSecondary: '#38bdf8',
      blushColor: '#fb7185',
      outlineColor: '#1b1626',
    },
    proportions: {
      headScale: 1.14,
      headWidth: 1.12,
      headHeight: 0.96,
      cheekFullness: 0.76,
      torsoWidth: 1.15,
      torsoHeight: 0.88,
      bellyRoundness: 0.58,
      armLength: 0.98,
      armThickness: 1.14,
      legLength: 0.96,
      legThickness: 1.18,
      footScale: 1.16,
    },
    surfaceDetail: {
      subdivisionLevel: 2,
      reliefDepth: 1.2,
      muscleDefinition: 1.0,
      clothFolds: 1.1,
      textureProjectionMode: 'hybrid',
    },
    facePaint: {
      eyeStyle: 'chibi_glossy',
      eyeSize: 1.14,
      eyeSpacing: 1.02,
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
        position: [0, 0.21, 0],
        rotation: [0, 0, 0],
        scale: [1.0, 1.0, 1.0],
        colorHex: '#dc2626',
        materialType: 'toon_matte',
        mirrorX: false,
        visible: true,
      },
      {
        id: 'hb3',
        label: 'Headband Ribbon Tails',
        partGroup: 'headgear',
        bone: 'head',
        geometryType: 'ribbon_tail',
        position: [0.09, 0.17, -0.54],
        rotation: [0.22, 0.28, -0.2],
        scale: [0.85, 0.9, 0.85],
        colorHex: '#dc2626',
        materialType: 'toon_matte',
        mirrorX: true,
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
      headScale: 1.15,
      headWidth: 1.06,
      headHeight: 0.96,
      cheekFullness: 0.56,
      torsoWidth: 1.06,
      torsoHeight: 0.92,
      bellyRoundness: 0.42,
      armLength: 0.98,
      armThickness: 1.04,
      legLength: 0.96,
      legThickness: 1.08,
      footScale: 1.08,
    },
    surfaceDetail: {
      subdivisionLevel: 2,
      reliefDepth: 1.2,
      muscleDefinition: 1.0,
      clothFolds: 1.1,
    },
    facePaint: {
      eyeStyle: 'anime_sparkle',
      eyeSize: 1.16,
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
      headScale: 1.14,
      headWidth: 1.06,
      headHeight: 0.96,
      cheekFullness: 0.52,
      torsoWidth: 1.08,
      torsoHeight: 0.92,
      bellyRoundness: 0.44,
      armLength: 0.98,
      armThickness: 1.08,
      legLength: 0.96,
      legThickness: 1.1,
      footScale: 1.1,
    },
    surfaceDetail: {
      subdivisionLevel: 2,
      reliefDepth: 1.2,
      muscleDefinition: 1.1,
      clothFolds: 1.1,
    },
    facePaint: {
      eyeStyle: 'fierce_shonen',
      eyeSize: 1.12,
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
      headScale: 1.14,
      headWidth: 1.12,
      headHeight: 0.96,
      cheekFullness: 0.78,
      torsoWidth: 1.15,
      torsoHeight: 0.88,
      bellyRoundness: 0.58,
      armLength: 0.98,
      armThickness: 1.14,
      legLength: 0.96,
      legThickness: 1.18,
      footScale: 1.16,
    },
    facePaint: {
      eyeStyle: 'chibi_glossy',
      eyeSize: 1.14,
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
        position: [0, 0.21, 0],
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
      headScale: 1.14,
      headWidth: 1.13,
      headHeight: 0.96,
      cheekFullness: 0.78,
      torsoWidth: 1.16,
      torsoHeight: 0.88,
      bellyRoundness: 0.58,
      armLength: 0.98,
      armThickness: 1.15,
      legLength: 0.96,
      legThickness: 1.18,
      footScale: 1.16,
    },
    facePaint: {
      eyeStyle: 'determined_sumo',
      eyeSize: 1.14,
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
        position: [0, 0.21, 0],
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
      headScale: 1.14,
      headWidth: 1.13,
      headHeight: 0.96,
      cheekFullness: 0.8,
      torsoWidth: 1.17,
      torsoHeight: 0.88,
      bellyRoundness: 0.6,
      armLength: 0.98,
      armThickness: 1.16,
      legLength: 0.96,
      legThickness: 1.18,
      footScale: 1.16,
    },
    facePaint: {
      eyeStyle: 'determined_sumo',
      eyeSize: 1.12,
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
        position: [0, 0.21, 0],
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
      headScale: 1.16,
      headWidth: 1.15,
      headHeight: 0.95,
      cheekFullness: 0.84,
      torsoWidth: 1.15,
      torsoHeight: 0.86,
      bellyRoundness: 0.6,
      armLength: 0.96,
      armThickness: 1.14,
      legLength: 0.95,
      legThickness: 1.16,
      footScale: 1.14,
    },
    facePaint: {
      eyeStyle: 'chibi_glossy',
      eyeSize: 1.18,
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
        position: [0, 0.21, 0],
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

  // Team color coordination: in Sumo matches, Blue Team wears Royal Blue (#1d4ed8) & Red Team wears Crimson (#dc2626) on their headband/mawashi
  const teamOutfitHex =
    team === 'left'
      ? '#1d4ed8'
      : team === 'right'
        ? '#dc2626'
        : pal.primaryOutfit || pal.outfitPrimary || '#1d4ed8';

  const resolvedPrimaryOutfit =
    isSumoStyle && team ? teamOutfitHex : pal.primaryOutfit || pal.outfitPrimary || '#1d4ed8';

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

  if (isSumoStyle && team) {
    base.headbandColor = teamOutfitHex;
    if (Array.isArray(base.customParts)) {
      base.customParts.forEach((cp) => {
        if (cp.geometryType === 'headband_wrap' || cp.geometryType === 'ribbon_tail') {
          cp.colorHex = teamOutfitHex;
        }
      });
    }
  }

  const pr: any = base.proportions || {};
  base.proportions = {
    headScale: clampNum(pr.headScale, 0.92, 1.22, 1.14),
    headWidth: clampNum(pr.headWidth, 0.94, 1.16, 1.12),
    headHeight: clampNum(pr.headHeight, 0.9, 1.06, 0.96),
    cheekFullness: clampNum(pr.cheekFullness, 0.2, 0.84, 0.76),
    torsoWidth: clampNum(pr.torsoWidth, 0.82, 1.2, 1.15),
    torsoHeight: clampNum(pr.torsoHeight, 0.82, 1.14, 0.88),
    bellyRoundness: clampNum(pr.bellyRoundness, 0.08, 0.64, 0.58),
    armLength: clampNum(pr.armLength, 0.88, 1.15, 0.98),
    armThickness: clampNum(pr.armThickness, 0.82, 1.18, 1.14),
    legLength: clampNum(pr.legLength, 0.9, 1.16, 0.96),
    legThickness: clampNum(pr.legThickness, 0.85, 1.22, 1.18),
    footScale: clampNum(pr.footScale, 0.88, 1.2, 1.16),
  };

  base.facePaint = {
    eyeStyle: base.facePaint?.eyeStyle || 'determined_sumo',
    eyeSize: clampNum(base.facePaint?.eyeSize, 0.82, 1.32, 1.14),
    eyeSpacing: clampNum(base.facePaint?.eyeSpacing, 0.88, 1.12, 1.0),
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

  for (let i = 0; i < 320; i++) {
    const x = (i / 320) * 512;
    const isHighlight = i % 5 === 0;
    const isDeepGroove = i % 3 === 1;
    ctx.strokeStyle = isHighlight
      ? highlightHex || '#6b4f35'
      : isDeepGroove
        ? '#0d0b09'
        : '#29221d';
    ctx.globalAlpha = isHighlight ? 0.55 : isDeepGroove ? 0.78 : 0.48;
    ctx.lineWidth = isDeepGroove ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(
      x + Math.sin(i * 0.7) * 3,
      170,
      x - Math.sin(i * 0.7) * 3,
      340,
      x,
      512
    );
    ctx.stroke();
  }
  ctx.globalAlpha = 1.0;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function paintAnimeFaceTexture(bp: Sumo3DBlueprint, maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const pal = bp.palette;
  const fp = bp.facePaint;
  const pr = bp.proportions;

  const skin = pal.skin || '#f6b692';
  const skinShadow = pal.skinShadow || '#d98a63';
  const eyePrimary = pal.eyeColor || '#3b2214';
  const eyeSecondary = pal.eyeSecondary || '#784426';
  const blushColor = pal.blushColor || '#f4837d';

  const uvScaleX = 0.5 * ((pr.headHeight || 0.96) / (pr.headWidth || 1.12));

  ctx.fillStyle = skin;
  ctx.fillRect(0, 0, 1024, 1024);

  const foreheadGrad = ctx.createLinearGradient(0, 0, 0, 1024);
  foreheadGrad.addColorStop(0, 'rgba(255, 248, 240, 0.14)');
  foreheadGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
  foreheadGrad.addColorStop(1, skinShadow + '24');
  ctx.fillStyle = foreheadGrad;
  ctx.fillRect(0, 0, 1024, 1024);

  const cx = 512;
  const eyeY = 472;
  const spacing = 84 * (fp.eyeSpacing || 1.0);
  const eyeScale = fp.eyeSize || 1.14;

  // Panda black eye patches
  if (fp.faceMarkings === 'panda_patches' || bp.species === 'panda') {
    [-1, 1].forEach((dir) => {
      ctx.save();
      ctx.translate(cx + dir * spacing, eyeY + 8);
      ctx.scale(uvScaleX, 1.0);
      ctx.rotate(dir * 0.22);
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.ellipse(0, 0, 74 * eyeScale, 88 * eyeScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  // Tiger forehead & cheek stripes
  if (fp.faceMarkings === 'tiger_stripes' || bp.species === 'tiger') {
    ctx.save();
    ctx.translate(cx, eyeY);
    ctx.scale(uvScaleX, 1.0);
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    [-42, 0, 42].forEach((dx) => {
      ctx.beginPath();
      ctx.moveTo(dx, -125);
      ctx.lineTo(dx * 0.75, -78);
      ctx.stroke();
    });
    ctx.restore();
  }

  // Soft Rosy Cheek Blush
  if (fp.blushStyle !== 'none') {
    [-1, 1].forEach((dir) => {
      const bx = cx + dir * (spacing + 24);
      const by = eyeY + 74;
      ctx.save();
      ctx.translate(bx, by);
      ctx.scale(uvScaleX, 1.0);
      const bGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, 66);
      bGrad.addColorStop(0, blushColor + 'b8');
      bGrad.addColorStop(0.55, blushColor + '5c');
      bGrad.addColorStop(1, blushColor + '00');
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, 68, 48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  // Expressive Rounded-Squarish Chibi Eyes
  const drawSingleAnimeEye = (dir: number) => {
    const ex = cx + dir * spacing;
    const ey = eyeY;
    const ew = 56 * eyeScale;
    const eh = 54 * eyeScale;

    ctx.save();
    ctx.translate(ex, ey);
    ctx.scale(uvScaleX, 1.0);

    const drawEyeContour = () => {
      ctx.beginPath();
      ctx.moveTo(-ew, -eh * 0.08);
      ctx.bezierCurveTo(-ew * 0.98, -eh * 0.94, ew * 0.98, -eh * 0.94, ew, -eh * 0.08);
      ctx.bezierCurveTo(ew * 1.02, eh * 0.82, ew * 0.62, eh * 0.96, 0, eh * 0.96);
      ctx.bezierCurveTo(-ew * 0.62, eh * 0.96, -ew * 1.02, eh * 0.82, -ew, -eh * 0.08);
      ctx.closePath();
    };

    ctx.fillStyle = '#ffffff';
    drawEyeContour();
    ctx.fill();

    ctx.save();
    drawEyeContour();
    ctx.clip();

    const sclGrad = ctx.createLinearGradient(0, -eh, 0, -eh * 0.25);
    sclGrad.addColorStop(0, 'rgba(90, 56, 42, 0.24)');
    sclGrad.addColorStop(1, 'rgba(90, 56, 42, 0)');
    ctx.fillStyle = sclGrad;
    ctx.fillRect(-ew * 1.2, -eh, ew * 2.4, eh * 0.8);

    const irisX = -dir * ew * 0.1;
    const irisY = eh * 0.02;
    const irisR = ew * 0.77;
    const irisH = eh * 0.88;
    const iGrad = ctx.createLinearGradient(0, -irisH, 0, irisH);
    iGrad.addColorStop(0, '#160c06');
    iGrad.addColorStop(0.45, eyePrimary);
    iGrad.addColorStop(0.82, eyeSecondary);
    iGrad.addColorStop(1, '#a06038');
    ctx.fillStyle = iGrad;
    ctx.beginPath();
    ctx.ellipse(irisX, irisY, irisR, irisH, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#120904';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.ellipse(irisX, irisY, irisR, irisH, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#0c0603';
    ctx.beginPath();
    ctx.ellipse(irisX, irisY - eh * 0.02, irisR * 0.56, irisH * 0.58, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(
      irisX - ew * 0.22,
      irisY - eh * 0.28,
      ew * 0.24,
      eh * 0.22,
      -0.25,
      0,
      Math.PI * 2
    );
    ctx.fill();

    ctx.beginPath();
    ctx.arc(irisX + ew * 0.22, irisY + eh * 0.28, ew * 0.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    ctx.strokeStyle = '#18100c';
    ctx.lineWidth = 10.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-ew * 1.02, -eh * 0.12);
    ctx.bezierCurveTo(-ew * 0.92, -eh * 0.98, ew * 0.92, -eh * 0.98, ew * 1.02, -eh * 0.12);
    ctx.stroke();

    ctx.restore();
  };

  drawSingleAnimeEye(-1);
  drawSingleAnimeEye(1);

  // Thick Sculpted Sumo Eyebrows
  [-1, 1].forEach((dir) => {
    const bx = cx + dir * spacing;
    const by = eyeY - 72 * eyeScale;
    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(uvScaleX, 1.0);
    ctx.fillStyle = '#141110';
    ctx.beginPath();
    const innerX = -dir * 52 * eyeScale;
    const innerY = 20;
    const peakX = dir * 16 * eyeScale;
    const peakY = -28;
    const outerX = dir * 68 * eyeScale;
    const outerY = 4;
    ctx.moveTo(innerX, innerY - 12);
    ctx.quadraticCurveTo(peakX, peakY - 16, outerX, outerY - 6);
    ctx.quadraticCurveTo(outerX + dir * 6, outerY + 6, outerX - dir * 4, outerY + 11);
    ctx.quadraticCurveTo(peakX, peakY + 12, innerX, innerY + 12);
    ctx.quadraticCurveTo(innerX - dir * 8, innerY, innerX, innerY - 12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  });

  // Confident Smile
  const mouthY = 562;
  ctx.save();
  ctx.translate(cx, mouthY);
  ctx.scale(uvScaleX, 1.0);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255, 224, 200, 0.45)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(-46, -2);
  ctx.quadraticCurveTo(0, 22, 46, -2);
  ctx.stroke();

  ctx.strokeStyle = '#c46c50';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(-48, -5);
  ctx.quadraticCurveTo(0, 18, 48, -5);
  ctx.stroke();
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
  blackFurHex = '#18181b',
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  const bellyGrad = ctx.createLinearGradient(0, 260, 0, 1024);
  bellyGrad.addColorStop(0, whiteFurHex);
  bellyGrad.addColorStop(0.75, '#f1f5f9');
  bellyGrad.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = bellyGrad;
  ctx.fillRect(0, 0, 1024, 1024);

  ctx.fillStyle = blackFurHex;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(1024, 0);
  ctx.lineTo(1024, 315);
  ctx.bezierCurveTo(830, 340, 680, 275, 512, 290);
  ctx.bezierCurveTo(344, 275, 194, 340, 0, 315);
  ctx.closePath();
  ctx.fill();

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
        new THREE.Vector2(0.495, -0.068),
        new THREE.Vector2(0.522, -0.048),
        new THREE.Vector2(0.528, 0.0),
        new THREE.Vector2(0.522, 0.048),
        new THREE.Vector2(0.495, 0.068),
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
      roughness: 0.22,
      metalness: 0.1,
    });
  }
  if (matType === 'metallic_accent') {
    return new THREE.MeshPhysicalMaterial({
      color: finalColor,
      map: mapTex,
      roughness: 0.22,
      metalness: 0.82,
      clearcoat: 0.38,
      clearcoatRoughness: 0.18,
    });
  }
  return new THREE.MeshPhysicalMaterial({
    color: finalColor,
    map: mapTex,
    roughness: matType === 'toon_glossy' ? 0.3 : 0.46,
    metalness: matType === 'toon_glossy' ? 0.06 : 0.02,
    clearcoat: matType === 'toon_glossy' ? 0.32 : 0.08,
    clearcoatRoughness: 0.36,
    sheen: matType === 'toon_glossy' ? 0.15 : 0.3,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(matType === 'toon_glossy' ? '#785a40' : '#ffc4ab'),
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
  const hairTex = paintHairStrandTexture(pal.hair, pal.hairHighlight, maxAniso);
  const outfitTex = paintOutfitTexture(bp, maxAniso);
  textures.push(faceTex, hairTex, outfitTex);

  const isPanda = species === 'panda';
  const isAnimalMuzzle = ['panda', 'hamster', 'shiba', 'tiger', 'bear', 'kitsune', 'neko'].includes(
    species
  );
  const isSumoBody =
    op.type === 'sumo_mawashi' ||
    ['human_rikishi', 'panda', 'shiba', 'tiger', 'bear', 'hamster'].includes(species);

  let pandaTorsoMat: THREE.Material | null = null;
  if (isPanda) {
    const pandaTex = paintPandaTorsoTexture(pal.skin || '#f8fafc', '#18181b', maxAniso);
    textures.push(pandaTex);
    pandaTorsoMat = createStudioMaterial('#ffffff', 'toon_matte', pandaTex);
  }

  const skinMat = createStudioMaterial(pal.skin, 'toon_matte');
  const skinShadowMat = createStudioMaterial(pal.skinShadow || '#d98a63', 'toon_matte');
  const nippleMat = createStudioMaterial('#e48d72', 'toon_matte');
  const faceMat = createStudioMaterial('#ffffff', 'toon_matte', faceTex);
  const hairMat = createStudioMaterial('#ffffff', 'toon_glossy', hairTex);
  const hairHighMat = createStudioMaterial(pal.hairHighlight || '#5c432c', 'emissive_glow');
  const outfitMat = createStudioMaterial('#ffffff', 'toon_matte', outfitTex);
  const primaryOutfitSolidMat = createStudioMaterial(pal.primaryOutfit, 'toon_glossy');
  const secondaryOutfitMat = createStudioMaterial(pal.secondaryOutfit || '#f8fafc', 'toon_matte');
  const beltMat = createStudioMaterial(pal.primaryOutfit, 'toon_glossy');
  const accentMat = createStudioMaterial(pal.accent || '#eab308', 'metallic_accent');
  const whiteTapeMat = createStudioMaterial('#ffffff', 'toon_matte');
  const pandaBlackMat = createStudioMaterial('#18181b', 'toon_matte');

  const defaultArmColor = isPanda ? '#18181b' : isSumoBody ? pal.skin : pal.primaryOutfit;
  const defaultLegColor = isPanda ? '#18181b' : isSumoBody ? pal.skin : pal.secondaryOutfit;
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

  // 15-Bone Hierarchy
  const hips = new THREE.Group();
  hips.name = 'hips';
  hips.position.set(0, (isSumoBody ? 0.66 : 0.74) * pr.legLength, 0);
  root.add(hips);

  const spine = new THREE.Group();
  spine.name = 'spine';
  spine.position.set(0, 0.14 * pr.torsoHeight, 0);
  hips.add(spine);

  const chest = new THREE.Group();
  chest.name = 'chest';
  chest.position.set(0, 0.21 * pr.torsoHeight, 0);
  spine.add(chest);

  const neck = new THREE.Group();
  neck.name = 'neck';
  neck.position.set(0, 0.44 * pr.torsoHeight, 0);
  chest.add(neck);

  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 0.06 + 0.34 * pr.headScale, isSumoBody ? 0.025 : 0);
  head.scale.setScalar(pr.headScale);
  neck.add(head);

  const shoulderSpan = (isSumoBody ? 0.39 : 0.42) * pr.torsoWidth * 1.03;
  const leftShoulder = new THREE.Group();
  leftShoulder.name = 'leftShoulder';
  leftShoulder.position.set(-shoulderSpan, 0.23 * pr.torsoHeight, 0.02);
  chest.add(leftShoulder);

  const leftArm = new THREE.Group();
  leftArm.name = 'leftArm';
  leftShoulder.add(leftArm);

  const leftForearm = new THREE.Group();
  leftForearm.name = 'leftForearm';
  leftForearm.position.set(0, -0.25 * pr.armLength, 0.02);
  leftArm.add(leftForearm);

  const leftHand = new THREE.Group();
  leftHand.name = 'leftHand';
  leftHand.position.set(0, -0.22 * pr.armLength, 0.04);
  leftForearm.add(leftHand);

  const rightShoulder = new THREE.Group();
  rightShoulder.name = 'rightShoulder';
  rightShoulder.position.set(shoulderSpan, 0.23 * pr.torsoHeight, 0.02);
  chest.add(rightShoulder);

  const rightArm = new THREE.Group();
  rightArm.name = 'rightArm';
  rightShoulder.add(rightArm);

  const rightForearm = new THREE.Group();
  rightForearm.name = 'rightForearm';
  rightForearm.position.set(0, -0.25 * pr.armLength, 0.02);
  rightArm.add(rightForearm);

  const rightHand = new THREE.Group();
  rightHand.name = 'rightHand';
  rightHand.position.set(0, -0.22 * pr.armLength, 0.04);
  rightForearm.add(rightHand);

  const legSpread = (isSumoBody ? 0.25 : 0.205) * 1.02;
  const leftLeg = new THREE.Group();
  leftLeg.name = 'leftLeg';
  leftLeg.position.set(-legSpread * pr.torsoWidth, -0.05, 0.02);
  hips.add(leftLeg);

  const leftShin = new THREE.Group();
  leftShin.name = 'leftShin';
  leftShin.position.set(0, -0.26 * pr.legLength, 0);
  leftLeg.add(leftShin);

  const leftFoot = new THREE.Group();
  leftFoot.name = 'leftFoot';
  leftFoot.position.set(0, -0.25 * pr.legLength, 0.04 * pr.footScale);
  leftShin.add(leftFoot);

  const rightLeg = new THREE.Group();
  rightLeg.name = 'rightLeg';
  rightLeg.position.set(legSpread * pr.torsoWidth, -0.05, 0.02);
  hips.add(rightLeg);

  const rightShin = new THREE.Group();
  rightShin.name = 'rightShin';
  rightShin.position.set(0, -0.26 * pr.legLength, 0);
  rightLeg.add(rightShin);

  const rightFoot = new THREE.Group();
  rightFoot.name = 'rightFoot';
  rightFoot.position.set(0, -0.25 * pr.legLength, 0.04 * pr.footScale);
  rightShin.add(rightFoot);

  // Neck
  const neckGeo = new THREE.CylinderGeometry(
    0.125 * pr.headWidth,
    0.16 * pr.torsoWidth,
    0.14,
    Math.round(18 * subMult)
  );
  const neckMesh = attachMesh(neck, neckGeo, skinMat);
  neckMesh.position.y = 0.04;

  // 1. Sculpted Head
  const headSegW = Math.round(48 * subMult);
  const headSegH = Math.round(36 * subMult);
  const headGeo = new THREE.SphereGeometry(0.51, headSegW, headSegH, -Math.PI / 2, Math.PI * 2);
  const hPos = headGeo.attributes.position;
  for (let i = 0; i < hPos.count; i++) {
    let x = hPos.getX(i);
    let y = hPos.getY(i);
    let z = hPos.getZ(i);
    const lower = y < 0 ? Math.abs(y) / 0.51 : 0;
    const cheekBoost =
      Math.exp(-Math.pow((y + 0.11) / 0.25, 2)) * (0.07 + pr.cheekFullness * 0.16);
    const chinTaper = lower > 0.54 ? 1 - (lower - 0.54) * (0.17 - pr.cheekFullness * 0.11) : 1;
    x *= (pr.headWidth + cheekBoost) * chinTaper;
    y *= pr.headHeight;
    z = z * (1.02 + cheekBoost * 0.42);
    hPos.setXYZ(i, x, y, z);
  }
  headGeo.computeVertexNormals();
  attachMesh(head, headGeo, faceMat, 'face');

  // Nose & Muzzle
  if (isAnimalMuzzle) {
    const muzzleColor = ['panda', 'hamster', 'shiba', 'tiger'].includes(species)
      ? '#fffbeb'
      : species === 'bear'
        ? '#fde68a'
        : pal.skin;
    const muzzleGeo = new THREE.SphereGeometry(0.118, 18, 14);
    muzzleGeo.scale(1.22, 0.85, 0.76);
    const muzzle = attachMesh(
      head,
      muzzleGeo,
      createStudioMaterial(muzzleColor, 'toon_matte'),
      'face'
    );
    muzzle.position.set(0, -0.055 * pr.headHeight, 0.518);

    const noseColor = ['hamster', 'neko'].includes(species) ? '#fb7185' : '#18181b';
    const noseGeo = new THREE.SphereGeometry(0.044, 14, 10);
    noseGeo.scale(1.2, 0.85, 0.85);
    const nose = attachMesh(
      head,
      noseGeo,
      createStudioMaterial(noseColor, 'toon_glossy'),
      'face'
    );
    nose.position.set(0, -0.025 * pr.headHeight, 0.588);
  } else {
    const noseGeo = new THREE.SphereGeometry(0.043, 20, 14);
    noseGeo.scale(1.48, 0.84, 0.74);
    const nose = attachMesh(head, noseGeo, skinMat, 'face');
    nose.position.set(0, -0.046 * pr.headHeight, 0.525);
  }

  // Ears
  if (['panda', 'hamster', 'bear', 'tiger'].includes(species)) {
    const outerEarMat = isPanda ? pandaBlackMat : skinMat;
    const innerEarMat = createStudioMaterial(
      isPanda ? '#334155' : species === 'bear' ? '#d97706' : '#fda4af',
      'toon_matte'
    );
    [-1, 1].forEach((dir) => {
      const earGeo = new THREE.SphereGeometry(0.165, 18, 14);
      earGeo.scale(1.0, 1.0, 0.58);
      const ear = attachMesh(head, earGeo, outerEarMat, 'headgear');
      ear.position.set(dir * 0.39 * pr.headWidth, 0.43 * pr.headHeight, -0.02);
      ear.rotation.z = dir * -0.25;

      const inGeo = new THREE.SphereGeometry(0.095, 14, 10);
      inGeo.scale(1.0, 1.0, 0.45);
      const inner = new THREE.Mesh(inGeo, innerEarMat);
      inner.position.set(0, 0, 0.055);
      ear.add(inner);
    });
  } else if (['human_rikishi', 'human_anime'].includes(species)) {
    [-1, 1].forEach((dir) => {
      const earGeo = new THREE.SphereGeometry(0.12, 20, 16);
      earGeo.scale(0.66, 1.08, 0.72);
      const ear = attachMesh(head, earGeo, skinMat, 'face');
      ear.position.set(dir * 0.525 * pr.headWidth, -0.035, -0.01);

      const innerCavityGeo = new THREE.SphereGeometry(0.068, 14, 12);
      innerCavityGeo.scale(0.55, 0.92, 0.45);
      const innerCavity = new THREE.Mesh(innerCavityGeo, skinShadowMat);
      innerCavity.position.set(dir * 0.022, -0.005, 0.038);
      ear.add(innerCavity);
    });
  }

  // Sculpted 3D Blinking Upper Eyelids
  const eyelidMat = isPanda ? pandaBlackMat : skinMat;
  const eyeSpreadX = 0.165 * pr.headWidth * (bp.facePaint.eyeSpacing || 1.0);
  const eyeCenterY = 0.055 * pr.headHeight;
  const eyeFrontZ = 0.495;

  const leftEyelid = new THREE.Group();
  leftEyelid.name = 'leftEyelid';
  leftEyelid.position.set(-eyeSpreadX, eyeCenterY + 0.068, eyeFrontZ);
  leftEyelid.scale.set(1, 0.04, 1);
  head.add(leftEyelid);

  const rightEyelid = new THREE.Group();
  rightEyelid.name = 'rightEyelid';
  rightEyelid.position.set(eyeSpreadX, eyeCenterY + 0.068, eyeFrontZ);
  rightEyelid.scale.set(1, 0.04, 1);
  head.add(rightEyelid);

  const lidGeo = new THREE.SphereGeometry(
    0.105 * (bp.facePaint.eyeSize || 1.1),
    18,
    12,
    0,
    Math.PI,
    0,
    Math.PI * 0.62
  );
  lidGeo.scale(1.18, 1.05, 0.44);
  lidGeo.translate(0, -0.055, 0);
  leftEyelid.add(new THREE.Mesh(lidGeo, eyelidMat));
  rightEyelid.add(new THREE.Mesh(lidGeo.clone(), eyelidMat));

  // 2. Sculpted Hair / Chonmage Topknot
  const hs = bp.hairSculpt;
  if (hs.style !== 'bald_smooth') {
    const hw = pr.headWidth;
    const hh = pr.headHeight;
    if (hs.style === 'chonmage_topknot') {
      const sculptStrandFlutes = (geo: THREE.BufferGeometry, freq = 52, amp = 0.011) => {
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const vx = pos.getX(i);
          const vy = pos.getY(i);
          const vz = pos.getZ(i);
          const angle = Math.atan2(vx, vz);
          const r = Math.hypot(vx, vz);
          const wave = 1 + Math.sin(angle * freq) * amp * Math.min(1, r * 2.5);
          pos.setXYZ(i, vx * wave, vy, vz * wave);
        }
        geo.computeVertexNormals();
      };

      const capGeo = new THREE.SphereGeometry(0.528, 48, 28, 0, Math.PI * 2, 0, Math.PI * 0.62);
      sculptStrandFlutes(capGeo, 58, 0.012);
      capGeo.scale(hw * 1.015, hh * 1.02, 1.045);
      const capMesh = attachMesh(head, capGeo, hairMat, 'hair');
      capMesh.position.set(0, 0.045, -0.018);
      capMesh.rotation.x = -0.12;

      const napeGeo = new THREE.SphereGeometry(0.495, 36, 22);
      sculptStrandFlutes(napeGeo, 48, 0.01);
      napeGeo.scale(hw * 0.97, hh * 0.84, 0.9);
      const napeMesh = attachMesh(head, napeGeo, hairMat, 'hair');
      napeMesh.position.set(0, -0.02, -0.11);

      [-1, 1].forEach((dir) => {
        const sbGeo = new THREE.CapsuleGeometry(0.052, 0.18, 10, 16);
        sculptStrandFlutes(sbGeo, 24, 0.012);
        const sb = attachMesh(head, sbGeo, hairMat, 'hair');
        sb.position.set(dir * 0.502 * hw, 0.015, 0.025);
        sb.rotation.set(0.06, 0, dir * -0.08);
      });

      const stemGeo = new THREE.CylinderGeometry(0.115, 0.145, 0.16, 24);
      sculptStrandFlutes(stemGeo, 34, 0.012);
      const stem = attachMesh(head, stemGeo, hairMat, 'hair');
      stem.position.set(0, 0.52 * hh, -0.02);

      const knotTie = attachMesh(
        head,
        new THREE.TorusGeometry(0.126, 0.032, 16, 30),
        accentMat,
        'hair'
      );
      knotTie.rotation.x = Math.PI / 2;
      knotTie.position.set(0, 0.535 * hh, -0.02);

      const bunGeo = new THREE.SphereGeometry(0.215, 38, 26);
      sculptStrandFlutes(bunGeo, 48, 0.015);
      bunGeo.scale(1.16, 0.88, 1.12);
      const bun = attachMesh(head, bunGeo, hairMat, 'hair');
      bun.position.set(0, 0.655 * hh, -0.01);
      bun.rotation.x = 0.08;
    } else {
      const capGeo = new THREE.SphereGeometry(0.535, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.62);
      capGeo.scale(hw, hh, 1.03);
      const capMesh = attachMesh(head, capGeo, hairMat, 'hair');
      capMesh.position.set(0, 0.03, -0.025);
      capMesh.rotation.x = -0.18;

      const haloGeo = new THREE.TorusGeometry(0.44 * hw, 0.022, 8, 24, Math.PI * 0.72);
      const haloMesh = attachMesh(head, haloGeo, hairHighMat, 'hair');
      haloMesh.position.set(0, 0.3 * hh, 0.14);
      haloMesh.rotation.set(Math.PI * 0.45, 0, Math.PI * 0.14);

      const bangCount = Math.max(3, Math.min(9, hs.bangCount || 5));
      const spikeLen = hs.spikeLength || 1.0;
      for (let i = 0; i < bangCount; i++) {
        const t = bangCount === 1 ? 0 : (i / (bangCount - 1)) * 2 - 1;
        const angle = t * 0.82;
        const isEdge = Math.abs(t) > 0.72;
        const length = (isEdge ? 0.34 : 0.24 + (1 - Math.abs(t)) * 0.08) * (0.85 + spikeLen * 0.22);
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(Math.sin(angle) * 0.34 * hw, 0.44 * hh, Math.cos(angle) * 0.34),
          new THREE.Vector3(Math.sin(angle) * 0.51 * hw, 0.28 * hh, Math.cos(angle) * 0.52),
          new THREE.Vector3(
            Math.sin(angle) * 0.52 * hw,
            0.24 * hh - length * 0.55,
            Math.cos(angle) * 0.51
          ),
        ]);
        const strandGeo = new THREE.TubeGeometry(curve, 10, isEdge ? 0.068 : 0.058, 8, false);
        attachMesh(head, strandGeo, hairMat, 'hair');
      }

      if (hs.style === 'spiky_shonen') {
        const count = 9;
        for (let i = 0; i < count; i++) {
          const angle = (i / (count - 1) - 0.5) * Math.PI * 1.45;
          const elev = 0.25 + (i % 2) * 0.22;
          const spike = new THREE.ConeGeometry(0.125, 0.42 * spikeLen, 10);
          const m = attachMesh(head, spike, hairMat, 'hair');
          m.position.set(
            Math.sin(angle) * 0.42 * hw,
            (0.44 + Math.cos(elev) * 0.1) * hh,
            -0.14 - Math.cos(angle) * 0.26
          );
          m.rotation.set(-0.45 - elev * 0.35, 0, -angle * 0.72);
        }
      } else if (hs.style === 'long_flowing') {
        const drop = 0.68 * (hs.backVolume || 1.1);
        const pts = [
          new THREE.Vector2(0.01, 0.46),
          new THREE.Vector2(0.49 * hw, 0.36),
          new THREE.Vector2(0.55 * hw, 0.06),
          new THREE.Vector2(0.58 * hw, -0.16),
          new THREE.Vector2(0.64 * hw, -0.18 - drop),
          new THREE.Vector2(0.01, -0.16 - drop),
        ];
        const backGeo = new THREE.LatheGeometry(pts, 24, Math.PI * 0.18, Math.PI * 1.64);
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
        attachMesh(head, new THREE.TubeGeometry(ahogeCurve, 12, 0.026, 8, false), hairMat, 'hair');
      }
    }
  }

  // 3. Sculpted Torso Anatomy
  const belly = 0.31 + pr.bellyRoundness * 0.15;
  const chestW = 0.34 + (pr.torsoWidth - 1.0) * 0.12;
  const waistW = belly * 0.96;
  const torsoCurve = new THREE.SplineCurve([
    new THREE.Vector2(0.01, -0.43 * pr.torsoHeight),
    new THREE.Vector2(belly * 0.92 * pr.torsoWidth, -0.34 * pr.torsoHeight),
    new THREE.Vector2(waistW * pr.torsoWidth, -0.1 * pr.torsoHeight),
    new THREE.Vector2(chestW * pr.torsoWidth, 0.21 * pr.torsoHeight),
    new THREE.Vector2(0.26 * pr.torsoWidth, 0.41 * pr.torsoHeight),
    new THREE.Vector2(0.145, 0.48 * pr.torsoHeight),
    new THREE.Vector2(0.01, 0.5 * pr.torsoHeight),
  ]);
  const torsoGeo = new THREE.LatheGeometry(
    torsoCurve.getPoints(Math.round(32 * subMult)),
    Math.round(48 * subMult),
    -Math.PI / 2,
    Math.PI * 2
  );
  const tPos = torsoGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const vx = tPos.getX(i);
    const vy = tPos.getY(i);
    let vz = tPos.getZ(i);
    if (vz > 0.08) {
      const pecWave =
        Math.exp(-Math.pow((vy - 0.16 * pr.torsoHeight) / 0.14, 2)) *
        Math.sin(Math.abs(vx) * 6.0) *
        0.014 *
        muscleDef *
        relief;
      vz += pecWave;
      tPos.setZ(i, vz);
    }
  }
  torsoGeo.computeVertexNormals();

  const isBareTorso = op.type === 'sumo_mawashi';
  const chosenTorsoMat =
    isPanda && pandaTorsoMat ? pandaTorsoMat : isBareTorso ? skinMat : outfitMat;
  attachMesh(chest, torsoGeo, chosenTorsoMat, 'torso');

  // Animal Belly Patch for Shiba / Tiger / Bear / Hamster
  if (['shiba', 'tiger', 'bear', 'hamster'].includes(species)) {
    const bellyPatchColor = species === 'bear' ? '#fde68a' : '#fffbeb';
    const bellyPatchGeo = new THREE.SphereGeometry(belly * pr.torsoWidth * 0.72, 24, 18);
    bellyPatchGeo.scale(0.84, 0.74 * pr.torsoHeight, 0.16);
    const bellyPatch = attachMesh(
      chest,
      bellyPatchGeo,
      createStudioMaterial(bellyPatchColor, 'toon_matte')
    );
    bellyPatch.position.set(0, 0.03 * pr.torsoHeight, belly * pr.torsoWidth * 0.58);
  }

  // Human Sumo Rikishi Pectoral Muscles & Belly Button
  if (isBareTorso && species === 'human_rikishi') {
    [-1, 1].forEach((dir) => {
      const pecGeo = new THREE.SphereGeometry(0.185 * pr.torsoWidth, 24, 18);
      pecGeo.scale(1.22, 0.74, 0.48 * muscleDef);
      const pec = attachMesh(chest, pecGeo, skinMat);
      pec.position.set(
        dir * 0.165 * pr.torsoWidth,
        0.155 * pr.torsoHeight,
        chestW * pr.torsoWidth * 0.76
      );

      const nipGeo = new THREE.SphereGeometry(0.017 * pr.torsoWidth, 12, 10);
      nipGeo.scale(1.1, 1.0, 0.45);
      const nip = attachMesh(chest, nipGeo, nippleMat);
      nip.position.set(
        dir * 0.195 * pr.torsoWidth,
        0.085 * pr.torsoHeight,
        chestW * pr.torsoWidth * 0.945
      );
      nip.castShadow = false;
    });

    const navelGeo = new THREE.SphereGeometry(0.025, 14, 10);
    navelGeo.scale(1.15, 0.9, 0.45);
    const navel = attachMesh(chest, navelGeo, skinShadowMat);
    navel.position.set(0, -0.145 * pr.torsoHeight, belly * pr.torsoWidth * 0.955);
    navel.castShadow = false;
  }

  // Layered Outer Armor / Collar / Hero Cape for Knight & Kitsune
  if (!isBareTorso) {
    const vestPts = [
      new THREE.Vector2(waistW * pr.torsoWidth * 1.03, -0.15 * pr.torsoHeight),
      new THREE.Vector2(chestW * pr.torsoWidth * 1.06, 0.18 * pr.torsoHeight),
      new THREE.Vector2(0.28 * pr.torsoWidth * 1.05, 0.4 * pr.torsoHeight),
    ];
    const vestGeo = new THREE.LatheGeometry(vestPts, 28, -Math.PI * 0.38, Math.PI * 1.76);
    attachMesh(chest, vestGeo, primaryOutfitSolidMat);

    [-1, 1].forEach((dir) => {
      const lapelGeo = new THREE.CapsuleGeometry(0.024, 0.44 * pr.torsoHeight, 8, 12);
      const lapel = attachMesh(chest, lapelGeo, accentMat);
      lapel.position.set(
        dir * 0.13 * pr.torsoWidth,
        0.12 * pr.torsoHeight,
        chestW * pr.torsoWidth * 0.98
      );
      lapel.rotation.z = dir * -0.14;
    });

    if (op.hasCollar) {
      const collarGeo = new THREE.TorusGeometry(0.21 * pr.torsoWidth, 0.055, 12, 28);
      collarGeo.rotateX(Math.PI / 2);
      const collar = attachMesh(chest, collarGeo, secondaryOutfitMat);
      collar.position.set(0, 0.42 * pr.torsoHeight, 0);
    }

    if (op.hasCape) {
      const capeShape = new THREE.Shape();
      capeShape.moveTo(-0.34, 0.36);
      capeShape.lineTo(0.34, 0.36);
      capeShape.quadraticCurveTo(0.48, -0.15, 0.58, -0.68);
      capeShape.quadraticCurveTo(0, -0.78, -0.58, -0.68);
      capeShape.quadraticCurveTo(-0.48, -0.15, -0.34, 0.36);
      const capeGeo = new THREE.ExtrudeGeometry(capeShape, {
        depth: 0.026,
        bevelEnabled: true,
        bevelThickness: 0.01,
        bevelSize: 0.01,
        bevelSegments: 2,
      });
      const cape = attachMesh(chest, capeGeo, primaryOutfitSolidMat);
      cape.position.set(0, 0.05, -0.32 * pr.torsoWidth);
      cape.rotation.x = 0.16;
    }
  }

  // 4. Sumo Mawashi Belt + Gold Piping + Front Rectangular Gold-Framed Apron + Domed Gold Medallion
  const beltGroup = new THREE.Group();
  hips.add(beltGroup);

  const beltRadius = belly * pr.torsoWidth * 0.99;
  const beltH = op.type === 'sumo_mawashi' ? 0.23 : 0.13;
  const beltPts = [
    new THREE.Vector2(beltRadius * 0.91, -beltH * 0.5),
    new THREE.Vector2(beltRadius * 1.01, -beltH * 0.25),
    new THREE.Vector2(beltRadius * 1.03, 0),
    new THREE.Vector2(beltRadius * 1.01, beltH * 0.3),
    new THREE.Vector2(beltRadius * 0.93, beltH * 0.5),
  ];
  const beltGeo = new THREE.LatheGeometry(beltPts, Math.round(36 * subMult));
  const beltMesh = attachMesh(beltGroup, beltGeo, beltMat);
  beltMesh.position.y = 0.06;

  if (op.type === 'sumo_mawashi') {
    const groinGeo = new THREE.SphereGeometry(beltRadius * 0.42, 20, 14);
    groinGeo.scale(0.65, 0.62, 1.32);
    const groinWrap = attachMesh(beltGroup, groinGeo, beltMat);
    groinWrap.position.set(0, -0.06, 0);

    [
      { y: 0.172, r: beltRadius * 0.955 },
      { y: -0.048, r: beltRadius * 0.955 },
    ].forEach(({ y, r }) => {
      const ropeGeo = new THREE.TorusGeometry(r, 0.018, 12, 38);
      ropeGeo.rotateX(Math.PI / 2);
      const rope = attachMesh(beltGroup, ropeGeo, accentMat);
      rope.position.y = y;
    });

    const aw = 0.185;
    const ahTop = 0.085;
    const ahBot = -0.225;
    const rad = 0.055;
    const apronShape = new THREE.Shape();
    apronShape.moveTo(-aw, ahTop);
    apronShape.lineTo(aw, ahTop);
    apronShape.lineTo(aw, ahBot + rad);
    apronShape.quadraticCurveTo(aw, ahBot, aw - rad, ahBot);
    apronShape.lineTo(-aw + rad, ahBot);
    apronShape.quadraticCurveTo(-aw, ahBot, -aw, ahBot + rad);
    apronShape.closePath();

    const apronGeo = new THREE.ExtrudeGeometry(apronShape, {
      depth: 0.044,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    const apron = attachMesh(beltGroup, apronGeo, beltMat);
    apron.position.set(0, 0.01, beltRadius * 0.935);
    apron.rotation.x = -0.06;

    const borderPts = [
      new THREE.Vector3(-aw - 0.008, ahTop + 0.005, 0.046),
      new THREE.Vector3(-aw - 0.008, ahBot + rad, 0.046),
      new THREE.Vector3(-aw + rad * 0.6, ahBot - 0.008, 0.046),
      new THREE.Vector3(0, ahBot - 0.012, 0.046),
      new THREE.Vector3(aw - rad * 0.6, ahBot - 0.008, 0.046),
      new THREE.Vector3(aw + 0.008, ahBot + rad, 0.046),
      new THREE.Vector3(aw + 0.008, ahTop + 0.005, 0.046),
    ];
    const borderCurve = new THREE.CatmullRomCurve3(borderPts, false, 'centripetal', 0.15);
    const borderGeo = new THREE.TubeGeometry(borderCurve, 36, 0.016, 10, false);
    attachMesh(apron, borderGeo, accentMat);

    const bossDomeGeo = new THREE.SphereGeometry(0.095, 24, 18);
    bossDomeGeo.scale(1.0, 1.0, 0.45);
    const bossDome = attachMesh(apron, bossDomeGeo, accentMat);
    bossDome.position.set(0, -0.075, 0.052);

    const bossRimGeo = new THREE.TorusGeometry(0.094, 0.016, 14, 30);
    const bossRim = attachMesh(apron, bossRimGeo, accentMat);
    bossRim.position.set(0, -0.075, 0.052);

    const backKnotGeo = new THREE.BoxGeometry(0.24, 0.2, 0.12);
    const backKnot = attachMesh(beltGroup, backKnotGeo, beltMat);
    backKnot.position.set(0, 0.06, -beltRadius * 0.98);
  } else {
    const buckle = attachMesh(
      beltGroup,
      new THREE.CylinderGeometry(0.095, 0.095, 0.042, 22),
      accentMat
    );
    buckle.rotation.x = Math.PI / 2;
    buckle.position.set(0, 0.08, beltRadius * 1.055);
  }

  // 5. Articulated 3-Segment Arms & Clenched 3D Chibi Fists
  const wristBandColor = bp.headbandColor || pal.primaryOutfit;
  const wristBandMat = createStudioMaterial(wristBandColor, 'toon_matte');
  const handSkinMat = isPanda ? pandaBlackMat : skinMat;

  [
    { upperBone: leftArm, foreBone: leftForearm, handBone: leftHand, dir: -1 },
    { upperBone: rightArm, foreBone: rightForearm, handBone: rightHand, dir: 1 },
  ].forEach(({ upperBone, foreBone, handBone, dir }) => {
    if (dir === -1) {
      upperBone.rotation.set(-0.52, 0.22, -0.78);
      foreBone.rotation.set(-1.38, -0.24, 0.46);
      handBone.rotation.set(0.12, 0.28, -0.15);
    } else {
      upperBone.rotation.set(-0.28, -0.18, 0.56);
      foreBone.rotation.set(-1.18, 0.26, -0.32);
      handBone.rotation.set(0.1, -0.25, 0.12);
    }

    const deltoid = attachMesh(
      upperBone,
      new THREE.SphereGeometry(0.132 * pr.armThickness, 18, 14),
      armMat
    );
    deltoid.position.set(0, -0.02, 0);
    deltoid.scale.set(1.08, 1.12, 1.02);

    const upper = attachMesh(
      upperBone,
      new THREE.CapsuleGeometry(0.122 * pr.armThickness, 0.2 * pr.armLength, 12, 18),
      armMat
    );
    upper.position.set(0, -0.135 * pr.armLength, 0);

    attachMesh(
      foreBone,
      new THREE.SphereGeometry(0.112 * pr.armThickness, 16, 12),
      isSumoBody && !isPanda ? skinMat : armMat
    );

    const fore = attachMesh(
      foreBone,
      new THREE.CapsuleGeometry(0.114 * pr.armThickness, 0.185 * pr.armLength, 12, 18),
      isSumoBody && !isPanda ? skinMat : armMat
    );
    fore.position.set(0, -0.115 * pr.armLength, 0.02);

    if (Boolean(op.hasWristWraps) || !isSumoBody) {
      const wrapGeo = new THREE.CylinderGeometry(
        0.118 * pr.armThickness,
        0.114 * pr.armThickness,
        0.098,
        20
      );
      const wrap = attachMesh(foreBone, wrapGeo, wristBandMat);
      wrap.position.set(0, -0.185 * pr.armLength, 0.035);
    }

    const hand = attachMesh(
      handBone,
      new THREE.SphereGeometry(0.118 * pr.armThickness, 18, 14),
      handSkinMat
    );
    hand.position.set(0, -0.025, 0.015);
    hand.scale.set(1.06, 0.94, 0.98);

    for (let f = -1.5; f <= 1.5; f += 1) {
      const curledFinger = attachMesh(
        handBone,
        new THREE.CapsuleGeometry(0.028 * pr.armThickness, 0.055 * pr.armThickness, 8, 12),
        handSkinMat
      );
      curledFinger.position.set(
        f * 0.044 * pr.armThickness,
        -0.028 * pr.armThickness,
        0.082 * pr.armThickness
      );
      curledFinger.rotation.x = 0.18;
    }

    const thumb = attachMesh(
      handBone,
      new THREE.CapsuleGeometry(0.034 * pr.armThickness, 0.062 * pr.armThickness, 8, 12),
      handSkinMat
    );
    thumb.position.set(
      -dir * 0.042 * pr.armThickness,
      0.035 * pr.armThickness,
      0.085 * pr.armThickness
    );
    thumb.rotation.set(0.25, 0, Math.PI * 0.42 * dir);
  });

  // 6. Articulated 3-Segment Legs in Wide Sumo Horse-Stance Squat + 5-Toed Bare Feet
  const showAnkleTape = Boolean(bp.hasAnkleTape);
  const footSkinMat = isPanda ? pandaBlackMat : skinMat;
  [
    { legBone: leftLeg, shinBone: leftShin, footBone: leftFoot, dir: -1 },
    { legBone: rightLeg, shinBone: rightShin, footBone: rightFoot, dir: 1 },
  ].forEach(({ legBone, shinBone, footBone, dir }) => {
    legBone.rotation.set(-0.32, 0, dir * 0.52);
    shinBone.rotation.set(0.34, 0, -dir * 0.46);
    footBone.rotation.set(-0.02, -dir * 0.32, -dir * 0.06);

    attachMesh(legBone, new THREE.SphereGeometry(0.148 * pr.legThickness, 18, 14), legMat);

    const thigh = attachMesh(
      legBone,
      new THREE.CapsuleGeometry(0.152 * pr.legThickness, 0.21 * pr.legLength, 12, 18),
      legMat
    );
    thigh.position.set(0, -0.135 * pr.legLength, 0);

    const kneeCap = attachMesh(
      shinBone,
      new THREE.SphereGeometry(0.138 * pr.legThickness, 18, 14),
      legMat
    );
    kneeCap.position.set(0, 0.01, 0.015);

    const shin = attachMesh(
      shinBone,
      new THREE.CapsuleGeometry(0.134 * pr.legThickness, 0.18 * pr.legLength, 12, 18),
      legMat
    );
    shin.position.set(0, -0.12 * pr.legLength, 0);

    if (showAnkleTape && !op.hasShoes) {
      const tapeGeo = new THREE.CylinderGeometry(
        0.132 * pr.legThickness,
        0.126 * pr.legThickness,
        0.105 * pr.legLength,
        20
      );
      const tape = attachMesh(shinBone, tapeGeo, whiteTapeMat);
      tape.position.set(0, -0.175 * pr.legLength, 0.01);
    }

    const footGeo = new THREE.SphereGeometry(0.152 * pr.footScale, 20, 14);
    footGeo.scale(1.04, 0.54, 1.38);
    const foot = attachMesh(footBone, footGeo, op.hasShoes ? shoeMat : footSkinMat);
    foot.position.set(0, -0.02, 0.03 * pr.footScale);

    if (!op.hasShoes) {
      for (let t = -2; t <= 2; t += 1) {
        const isBigToe = (dir === -1 && t === 2) || (dir === 1 && t === -2);
        const toeR = (isBigToe ? 0.037 : 0.029) * pr.footScale;
        const toeGeo = new THREE.CapsuleGeometry(toeR, 0.035 * pr.footScale, 8, 12);
        toeGeo.rotateX(Math.PI * 0.46);
        const toe = attachMesh(footBone, toeGeo, footSkinMat);
        toe.position.set(
          t * 0.044 * pr.footScale,
          -0.036 * pr.footScale,
          (0.185 - Math.abs(t) * 0.012) * pr.footScale
        );
        toe.scale.set(1.02, 0.86, 1.12);
      }
    }
  });

  // 7. Custom Parts (Headband with Domed Gold Medallion, Fox Ears, Tail, Crown, Pauldrons)
  const boneMap: Record<string, THREE.Object3D> = {
    root,
    hips,
    spine,
    chest,
    torso: chest,
    neck,
    head,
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
    const geo = createCustomPartGeometry(cp.geometryType);

    if (cp.geometryType === 'headband_wrap' && cp.bone === 'head') {
      const hbMesh = attachMesh(head, geo, mat, 'headgear');
      hbMesh.position.set(0, cp.position?.[1] ?? 0.215 * pr.headHeight, 0);
      hbMesh.scale.set(pr.headWidth * 1.032, 1.02, 1.045);

      const bossDomeGeo = new THREE.SphereGeometry(0.092, 24, 18);
      bossDomeGeo.scale(1.0, 1.0, 0.48);
      const badgeGold = attachMesh(head, bossDomeGeo, accentMat, 'headgear');
      badgeGold.position.set(0, hbMesh.position.y, 0.542);

      const badgeRim = attachMesh(
        head,
        new THREE.TorusGeometry(0.088, 0.016, 14, 30),
        accentMat,
        'headgear'
      );
      badgeRim.position.set(0, hbMesh.position.y, 0.542);

      const knot = attachMesh(head, new THREE.SphereGeometry(0.075, 14, 12), mat, 'headgear');
      knot.position.set(0, hbMesh.position.y - 0.01, -0.545);
      continue;
    }

    if (
      (cp.id === 'hb2' || cp.id === 'headband_emblem') &&
      (bp.customParts || []).some((x) => x.geometryType === 'headband_wrap')
    ) {
      continue;
    }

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
  team: 'left' | 'right' = 'left'
): string {
  const key = `${character}__${team}`;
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
      sharedOffscreenRenderer.setSize(256, 256);
      sharedOffscreenRenderer.setPixelRatio(1);
      sharedOffscreenRenderer.outputColorSpace = THREE.SRGBColorSpace;
      sharedOffscreenRenderer.toneMapping = THREE.ACESFilmicToneMapping;
      sharedOffscreenRenderer.toneMappingExposure = 1.08;

      sharedOffscreenScene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(sharedOffscreenRenderer);
      sharedOffscreenScene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();

      sharedOffscreenCamera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
      sharedOffscreenCamera.position.set(0, 1.34, 6.15);
      sharedOffscreenCamera.lookAt(0, 1.28, 0);

      const hemi = new THREE.HemisphereLight('#fff4ec', '#3b2d38', 1.25);
      sharedOffscreenScene.add(hemi);
      const keyLight = new THREE.DirectionalLight('#fff8f0', 1.7);
      keyLight.position.set(2.4, 4.2, 4.8);
      sharedOffscreenScene.add(keyLight);
      const fillLight = new THREE.DirectionalLight('#ffe4d6', 0.7);
      fillLight.position.set(-2.6, 2.2, 3.6);
      sharedOffscreenScene.add(fillLight);
    }

    const bp = resolveSumo3DBlueprint(character, team);
    const built = buildSumo3DCharacterMesh(bp, 2, false);
    // Heroic 3/4 front-facing stance toward opponent
    built.root.rotation.y = team === 'left' ? 0.24 : -0.24;
    if (built.bones.head) {
      built.bones.head.rotation.y = team === 'left' ? -0.08 : 0.08;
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
  const baseHipY = (isSumoBody ? 0.66 : 0.74) * (bp.proportions.legLength || 0.96);

  const activePush = state.isPushing || nowMs < state.pushLatchUntil;
  const activeRecoil = state.isOpponentPushing || nowMs < state.recoilLatchUntil;
  const preset = state.previewAnim || 'auto';

  // Heroic 3/4 front-facing orientation: both eyes, nose, headband gold medallion, and mawashi apron stay clearly visible while angled toward opponent
  let targetRootYaw = dirSign * 0.24;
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
  let chestScale = 1 + Math.sin(t * 2.8) * 0.024;

  // Head gazes toward viewer + opponent for strong eye contact
  let headRx = -0.03;
  let headRy = -dirSign * 0.08;
  let headRz = 0;

  // Default Sumo Fighting Guard Arms
  let lArmRx = -0.58;
  let lArmRy = 0.22;
  let lArmRz = -0.74;
  let lForeRx = -1.34;
  let lForeRy = -0.22;
  let lForeRz = 0.42;

  let rArmRx = -0.44;
  let rArmRy = -0.2;
  let rArmRz = 0.62;
  let rForeRx = -1.24;
  let rForeRy = 0.22;
  let rForeRz = -0.34;

  // Default Wide Sumo Horse-Stance Legs
  let lLegRx = -0.36;
  let lLegRz = -0.52;
  let lShinRx = 0.38;
  let lShinRz = 0.46;

  let rLegRx = -0.36;
  let rLegRz = 0.52;
  let rShinRx = 0.38;
  let rShinRz = -0.46;

  // Periodic 3D Eyelid Blinking (single & double blinks)
  const blinkCycle = (t * 0.95) % 3.2;
  let eyelidScaleY = 0.02;
  if (blinkCycle > 2.98) {
    const p = (blinkCycle - 2.98) / 0.22;
    eyelidScaleY = 0.02 + Math.sin(p * Math.PI) * 0.98;
  }

  // Evaluate priority state or explicit animation preset
  if (state.hasLost) {
    // Ring-Out Tumble: tipped back off-balance with comical flailing arms & legs
    targetRootX = -dirSign * 0.14;
    targetRootY = 0.04;
    targetRootRoll = -dirSign * 0.36;
    targetRootPitch = -0.22;
    hipDy = -0.08;
    chestRx = -0.24;
    headRx = -0.18;
    headRz = Math.sin(elapsed * 14) * 0.16;
    lArmRx = -2.0 + Math.sin(elapsed * 16) * 0.32;
    lArmRz = -0.78;
    rArmRx = -2.0 + Math.cos(elapsed * 16) * 0.32;
    rArmRz = 0.78;
    lForeRx = -0.3;
    rForeRx = -0.3;
    lLegRx = -0.68 + Math.sin(elapsed * 14) * 0.22;
    rLegRx = -0.52 + Math.cos(elapsed * 14) * 0.22;
    eyelidScaleY = 0.92;
  } else if (state.isWinner || preset === 'victory') {
    // Grand Yokozuna Victory Jump & Double Arm Cheer
    const hop = Math.abs(Math.sin(elapsed * 6.2));
    hipDy = hop * 0.18 - 0.04;
    targetRootYaw = dirSign * 0.14 + Math.sin(elapsed * 3.1) * 0.14;
    chestRx = -0.08;
    chestRz = Math.sin(elapsed * 6.2) * 0.07;
    headRx = -0.1;
    headRy = -dirSign * 0.06;
    headRz = Math.sin(elapsed * 6.2) * 0.1;
    lArmRx = -2.35 + Math.sin(elapsed * 12.4) * 0.2;
    lArmRz = -0.45;
    lForeRx = -0.28;
    rArmRx = -2.35 + Math.sin(elapsed * 12.4) * 0.2;
    rArmRz = 0.45;
    rForeRx = -0.28;
    lLegRx = -0.24 - (1 - hop) * 0.2;
    rLegRx = -0.24 - (1 - hop) * 0.2;
    lShinRx = 0.28 + (1 - hop) * 0.22;
    rShinRx = 0.28 + (1 - hop) * 0.22;
  } else if (state.isFrozen) {
    // Frozen in Ice Crystal: rapid shivering in guarded pose
    targetRootX = Math.sin(elapsed * 48) * 0.02;
    hipDy = -0.07;
    lArmRx = -0.75;
    rArmRx = -0.75;
    lForeRx = -1.45;
    rForeRx = -1.45;
  } else if (state.isStunned) {
    // Dizzy Stunned Wobble with Orbiting 3D Stars
    hipDx = Math.sin(elapsed * 5.5) * 0.06;
    hipDy = -0.08;
    hipRz = Math.sin(elapsed * 5.5) * 0.1;
    chestRx = 0.12 + Math.cos(elapsed * 5.5) * 0.08;
    chestRz = Math.sin(elapsed * 5.5) * 0.12;
    headRx = 0.14 + Math.sin(elapsed * 7) * 0.1;
    headRy = Math.cos(elapsed * 6) * 0.2;
    headRz = Math.sin(elapsed * 5.5) * 0.18;
    lArmRx = -0.25 + Math.sin(elapsed * 6) * 0.16;
    lArmRz = -0.38;
    lForeRx = -0.48;
    rArmRx = -0.25 + Math.cos(elapsed * 6) * 0.16;
    rArmRz = 0.38;
    rForeRx = -0.48;
    eyelidScaleY = 0.72;
  } else if (activePush || preset === 'push' || preset === 'fight') {
    // EXPLOSIVE FORWARD PUSH & ALTERNATING TSUPPARI PUNCH/PALM THRUST COMBO!
    const strikeSpeed = 15.5;
    const strikePhase = elapsed * strikeSpeed;
    const leftThrust = Math.max(0, Math.sin(strikePhase));
    const rightThrust = Math.max(0, Math.sin(strikePhase + Math.PI));

    targetRootYaw = dirSign * 0.32;
    targetRootX = dirSign * (0.08 + Math.sin(elapsed * 11) * 0.03);
    hipDy = -0.11 + Math.abs(Math.sin(strikePhase)) * 0.035;
    hipDz = 0.08;
    hipRx = 0.12;
    hipRy = (rightThrust - leftThrust) * 0.16;

    chestRx = 0.14;
    chestRy = (rightThrust - leftThrust) * 0.24;
    headRx = -0.1;
    headRy = -dirSign * 0.12 - chestRy * 0.35;

    // Alternating 3D Left & Right Punch / Tsuppari Palm Thrusts
    lArmRx = -0.68 - leftThrust * 0.88;
    lArmRy = 0.15 * (1 - leftThrust);
    lArmRz = -0.58 + leftThrust * 0.32;
    lForeRx = -1.25 + leftThrust * 1.08;
    lForeRz = 0.32 * (1 - leftThrust);

    rArmRx = -0.68 - rightThrust * 0.88;
    rArmRy = -0.15 * (1 - rightThrust);
    rArmRz = 0.58 - rightThrust * 0.32;
    rForeRx = -1.25 + rightThrust * 1.08;
    rForeRz = -0.32 * (1 - rightThrust);

    // Powerful driving legs
    lLegRx = -0.48 - leftThrust * 0.12;
    lShinRx = 0.52 + leftThrust * 0.1;
    rLegRx = -0.38 + rightThrust * 0.16;
    rShinRx = 0.38;
  } else if (activeRecoil) {
    // Defensive Sumo Brace & Sliding Recoil when pushed by opponent
    const shudder = Math.sin(elapsed * 28) * 0.025;
    targetRootYaw = dirSign * 0.28;
    targetRootX = -dirSign * 0.08 + shudder;
    hipDy = -0.12;
    hipDz = -0.06;
    hipRx = 0.1;
    chestRx = 0.14 + shudder;
    headRx = -0.08;
    headRy = -dirSign * 0.12;

    // Cross-guard blocking arms
    lArmRx = -0.88;
    lArmRz = -0.4;
    lForeRx = -1.42;
    rArmRx = -0.88;
    rArmRz = 0.4;
    rForeRx = -1.42;

    lLegRx = -0.48;
    lShinRx = 0.52;
    rLegRx = -0.48;
    rShinRx = 0.52;
  } else if (preset === 'blink') {
    // Dedicated Expressive Double Eye-Blink + Curious Head Tilt
    const bc = (elapsed * 1.4) % 2.2;
    if ((bc > 0.3 && bc < 0.52) || (bc > 1.1 && bc < 1.3) || (bc > 1.38 && bc < 1.58)) {
      eyelidScaleY = 1.02;
    }
    headRz = Math.sin(elapsed * 2.4) * 0.1;
    headRy = -dirSign * 0.08 + Math.cos(elapsed * 1.8) * 0.08;
    hipDy = Math.sin(elapsed * 2.8) * 0.025;
  } else if (preset === 'bounce') {
    // Dedicated Subtle Body Bouncing
    const b = Math.sin(elapsed * 5.2);
    hipDy = -0.05 + b * 0.06;
    chestRx = 0.06 - b * 0.05;
    headRx = -0.03 + b * 0.04;
    lArmRx = -0.58 + b * 0.11;
    rArmRx = -0.44 + b * 0.11;
    lLegRx = -0.38 + b * 0.11;
    rLegRx = -0.38 + b * 0.11;
    lShinRx = 0.42 - b * 0.11;
    rShinRx = 0.42 - b * 0.11;
  } else {
    // ACTIVE ARENA FIGHTING STANCE: Blends (1) Idle Breathing + (2) 3D Eye Blinking + (3) Subtle Body Bouncing + (4) Sumo Fighting Stance Weight Shift + (5/6) Periodic Feint Jab!
    const bounceWave = Math.sin(t * 4.4);
    const swayWave = Math.sin(t * 2.2);
    const guardWeave = Math.cos(t * 4.4);

    // Periodic quick feint jab every ~3.6 seconds so fighters feel alive and ready to clash
    const feintCycle = t % 3.6;
    const feintPulse =
      feintCycle > 2.95 && feintCycle < 3.35
        ? Math.sin(((feintCycle - 2.95) / 0.4) * Math.PI)
        : 0;

    hipDx = swayWave * 0.035;
    hipDy = -0.065 + bounceWave * 0.034 - feintPulse * 0.025;
    hipDz = feintPulse * 0.045;
    hipRx = 0.05 + feintPulse * 0.05;
    hipRy = swayWave * 0.05 + dirSign * feintPulse * 0.08;
    hipRz = -swayWave * 0.035;

    chestRx = 0.06 - bounceWave * 0.025 + feintPulse * 0.06;
    chestRy = -swayWave * 0.04 + dirSign * feintPulse * 0.12;
    chestRz = swayWave * 0.03;

    headRx = -0.04 + bounceWave * 0.025;
    headRy = -dirSign * 0.08 - swayWave * 0.04;
    headRz = swayWave * 0.035;

    // Weaving guard fists + periodic lead-hand tsuppari feint jab
    lArmRx = -0.62 + guardWeave * 0.07 - (isLeft ? feintPulse * 0.65 : 0);
    lArmRz = -0.7 + bounceWave * 0.04 + (isLeft ? feintPulse * 0.22 : 0);
    lForeRx = -1.32 + guardWeave * 0.06 + (isLeft ? feintPulse * 0.85 : 0);

    rArmRx = -0.52 - guardWeave * 0.07 - (!isLeft ? feintPulse * 0.65 : 0);
    rArmRz = 0.64 - bounceWave * 0.04 - (!isLeft ? feintPulse * 0.22 : 0);
    rForeRx = -1.24 - guardWeave * 0.06 + (!isLeft ? feintPulse * 0.85 : 0);

    // Wide sumo horse-stance leg flex & subtle weight shift between left and right foot
    const leftWeight = Math.max(0, -swayWave);
    const rightWeight = Math.max(0, swayWave);
    lLegRx = -0.39 - leftWeight * 0.07 + bounceWave * 0.045;
    lShinRx = 0.42 + leftWeight * 0.07 - bounceWave * 0.045;
    rLegRx = -0.39 - rightWeight * 0.07 + bounceWave * 0.045;
    rShinRx = 0.42 + rightWeight * 0.07 - bounceWave * 0.045;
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
  size?: 'icon' | 'card' | 'compact' | 'normal';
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
  previewAnim = 'auto',
  className = '',
}) => {
  const resolvedSize = size || (compact ? 'compact' : 'normal');
  const wantsLiveWebGL = resolvedSize === 'normal' || resolvedSize === 'compact';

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

  // Generate 3D snapshot for icon/card sizes or fallback
  useEffect(() => {
    if (!wantsLiveWebGL || useStaticSnapshot) {
      const url = renderSumo3DSnapshotDataUrl(character, team);
      setSnapshotUrl(url);
    }
  }, [character, team, wantsLiveWebGL, useStaticSnapshot]);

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
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // 3-Point Warm/Cool Studio Lighting
    const hemiLight = new THREE.HemisphereLight('#fff6ed', '#3f2e26', 1.25);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff8f0', 1.72);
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

    const fillLight = new THREE.DirectionalLight('#ffe4d6', 0.72);
    fillLight.position.set(-2.6, 2.2, 3.6);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#fef08a', 0.6);
    rimLight.position.set(0, 3.2, -3.6);
    scene.add(rimLight);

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
      envTex.dispose();
      renderer.dispose();
    };
  }, [character, team, wantsLiveWebGL]);

  // Size classes matching SumoStadiumEnvironment layout slots
  const sizeClasses =
    resolvedSize === 'icon'
      ? 'w-[34px] h-[34px] sm:w-[42px] sm:h-[42px]'
      : resolvedSize === 'card'
        ? 'w-[74px] h-[74px] sm:w-[88px] sm:h-[88px] md:w-[100px] md:h-[100px]'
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
        /* Cached 3D Three.js Render Snapshot for Icons & Roster Cards */
        <div className="w-full h-full flex items-center justify-center anim-sumo-idle">
          {snapshotUrl ? (
            <img
              src={snapshotUrl}
              alt={`${character} 3D`}
              className="w-full h-full object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.35)] pointer-events-none select-none"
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
