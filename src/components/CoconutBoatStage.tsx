import React, { useEffect, useRef, useImperativeHandle, forwardRef } from 'react';

export interface CoconutBoatStageHandle {
    prepareRound: (roster: string[], targetsToPick: string[], durationSec: number) => void;
    beginSpin: () => void;
    startRound: (roster: string[], targetsToPick: string[], durationSec: number) => void;
    resetToIdle: (roster: string[]) => void;
    cycleCameraMode: () => 'side' | 'dynamic' | 'high';
    getHamsterAvatar: (name: string) => string;
}

interface CoconutBoatStageProps {
    students: string[];
    isMuted: boolean;
    volume: number; // 0..100
    canClickToSpin?: boolean;
    onStageClick?: () => void;
    onStateChange?: (state: {
        phase: string;
        msg: string;
        eliminatedThisRound: string[];
        activeCount: number;
        chaseSecondsLeft?: number;
        cameraMode?: 'side' | 'dynamic' | 'high';
        isMusicPlaying?: boolean;
    }) => void;
    onRoundComplete?: (eliminatedNames: string[]) => void;
}

const FUR_PALETTES = [
    { body: '#FFE5B4', belly: '#FFFDF9', ear: '#F4A261', shadow: '#D99B52', name: 'Cream' },
    { body: '#E8A86B', belly: '#FFF8EB', ear: '#B5651D', shadow: '#B87333', name: 'Golden' },
    { body: '#D4A373', belly: '#FEFAE0', ear: '#9C6644', shadow: '#9C6B3B', name: 'Cinnamon' },
    { body: '#FFFDF7', belly: '#FFFFFF', ear: '#FFB5A7', shadow: '#D8D2C5', name: 'Snowy' },
    { body: '#C2C5BB', belly: '#F4F5F0', ear: '#6B705C', shadow: '#8C9284', name: 'Silver' },
    { body: '#F6BD60', belly: '#FFF8E7', ear: '#E07A5F', shadow: '#C98A2C', name: 'Butterscotch' },
    { body: '#F2A6B3', belly: '#FFF0F3', ear: '#B56576', shadow: '#C46D7E', name: 'Strawberry' },
    { body: '#C8B6FF', belly: '#F8F7FF', ear: '#9D4EDD', shadow: '#9378E8', name: 'Lavender' },
    { body: '#A8DADC', belly: '#F1FAEE', ear: '#457B9D', shadow: '#6BA8AC', name: 'Minty' }
];

const VEST_COLORS = [
    { main: '#FF6B35', dark: '#C84B1C', stripe: '#FFE66D' },
    { main: '#EF233C', dark: '#B81428', stripe: '#FFFFFF' },
    { main: '#06D6A0', dark: '#049A72', stripe: '#FFF3B0' },
    { main: '#00BBF9', dark: '#0086B8', stripe: '#FFE66D' },
    { main: '#FFB703', dark: '#CC8E00', stripe: '#FFFFFF' },
    { main: '#F72585', dark: '#B5175E', stripe: '#90E0EF' }
];

const ACCESSORIES = [
    'pink_bow',
    'sunglasses',
    'sailor_hat',
    'headband',
    'flower',
    'propeller_cap',
    'straw_hat',
    'leaf_sprout'
];

const CHAOS_QUOTES = [
    "WHY IS IT GETTING FASTER?!",
    "CAPTAIN, SLOW DOWN!",
    "MY TAIL!!!",
    "THIS WAS NOT IN THE AGREEMENT!",
    "EVERY HAMSTER FOR THEMSELVES!",
    "I DROPPED MY SUNFLOWER SEED!",
    "HOLD ONTO YOUR LIFE VESTS!",
    "I'M GETTING DIZZY!! 🌀"
];

const LILY_PANIC_QUOTES = [
    "DON'T EAT ME!! 😱",
    "I'M JUST A LILY PAD! 🙈",
    "I TASTE TERRIBLE!! 🤢",
    "PICK SOMEONE ELSE! 👉",
    "MOMMY!! 😭",
    "RIBBIT! I'M A FROG! 🐸",
    "NOPE NOPE NOPE!! 💦",
    "MY SUNFLOWER SEEDS! 🌻"
];

const ESCAPE_QUOTES = [
    "TOO SLOW!! 😜",
    "NOT TODAY, CROC!! 💨",
    "HAHA! MISSED ME!! 🏃",
    "WHOA! CLOSE CALL!! 😅",
    "CAN'T CATCH ME!! ✨",
    "BOING!! BYE-BYE!! 🪷"
];

const BOAT_RETURN_QUOTES = [
    "BACK TO THE BOAT!! 🚣",
    "TOO SCARY OUT THERE!! 😅",
    "MOVE OVER, I'M BACK!! 💨",
    "YOUR TURN OUT THERE!! 😜",
    "SAFE WITH CAPTAIN!! 🥥",
    "NOPE!! BACK ON BOARD!! 🏃"
];

const RIM_COLORS = ['#E63946', '#F4C44E', '#219EBC', '#2A9D8F'];

class CoconutSoundEngine {
    ctx: AudioContext | null = null;
    sfxEnabled = true;
    volume = 0.8;
    musicTimer: number | null = null;
    melodyStep = 0;

    init() {
        if (!this.ctx && typeof window !== 'undefined') {
            const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            if (AudioCtx) this.ctx = new AudioCtx();
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
    }

    setAudioConfig(muted: boolean, vol: number) {
        this.sfxEnabled = !muted && vol > 0;
        this.volume = Math.max(0, Math.min(1, vol / 100));
    }

    playPop(freq = 520) {
        if (!this.sfxEnabled) return;
        this.init();
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.7, now + 0.09);
        gain.gain.setValueAtTime(0.22 * this.volume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.1);
    }

    playSqueak() {
        if (!this.sfxEnabled) return;
        this.init();
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        const base = 900 + Math.random() * 400;
        osc.frequency.setValueAtTime(base, now);
        osc.frequency.exponentialRampToValueAtTime(base * 1.45, now + 0.06);
        osc.frequency.exponentialRampToValueAtTime(base * 0.9, now + 0.13);
        gain.gain.setValueAtTime(0.16 * this.volume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.14);
    }

    playPaddleSplash(intensity = 1) {
        if (!this.sfxEnabled) return;
        this.init();
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        const bufferSize = Math.floor(this.ctx.sampleRate * 0.09);
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.4));
        }
        const noise = this.ctx.createBufferSource();
        noise.buffer = buffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 650 + intensity * 350;
        filter.Q.value = 1.8;

        const gain = this.ctx.createGain();
        gain.gain.value = Math.min(0.18, 0.07 + intensity * 0.05) * this.volume;

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);
        noise.start(now);
    }

    playFallWhistle() {
        if (!this.sfxEnabled) return;
        this.init();
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1250, now);
        osc.frequency.exponentialRampToValueAtTime(280, now + 0.85);
        gain.gain.setValueAtTime(0.25 * this.volume, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.88);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.9);
    }

    playFakeoutWhistle() {
        if (!this.sfxEnabled) return;
        this.init();
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1180, now);
        osc.frequency.exponentialRampToValueAtTime(360, now + 0.55);
        gain.gain.setValueAtTime(0.23 * this.volume, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.58);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.6);
    }

    playBoingSave() {
        if (!this.sfxEnabled) return;
        this.init();
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(260, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.18);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.28);
        osc.frequency.exponentialRampToValueAtTime(1180, now + 0.45);
        gain.gain.setValueAtTime(0.28 * this.volume, now);
        gain.gain.exponentialRampToValueAtTime(0.008, now + 0.48);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.5);
    }

    playBigSplash() {
        if (!this.sfxEnabled) return;
        this.init();
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        const bufferSize = Math.floor(this.ctx.sampleRate * 0.55);
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
        }
        const noise = this.ctx.createBufferSource();
        noise.buffer = buffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1400, now);
        filter.frequency.exponentialRampToValueAtTime(280, now + 0.55);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.45 * this.volume, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.55);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);
        noise.start(now);
    }

    playLilyBounce() {
        if (!this.sfxEnabled) return;
        this.init();
        if (!this.ctx) return;
        const now = this.ctx.currentTime;

        // Playful springy boing + cheerful marimba chime
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(760, now + 0.14);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.22);
        osc.frequency.exponentialRampToValueAtTime(980, now + 0.36);
        gain.gain.setValueAtTime(0.26 * this.volume, now);
        gain.gain.exponentialRampToValueAtTime(0.008, now + 0.39);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.4);

        // Sparkle confirmation note
        const chime = this.ctx.createOscillator();
        const chimeGain = this.ctx.createGain();
        chime.type = 'triangle';
        chime.frequency.setValueAtTime(1046.5, now + 0.12);
        chime.frequency.setValueAtTime(1318.5, now + 0.21);
        chimeGain.gain.setValueAtTime(0.16 * this.volume, now + 0.12);
        chimeGain.gain.exponentialRampToValueAtTime(0.005, now + 0.42);
        chime.connect(chimeGain);
        chimeGain.connect(this.ctx.destination);
        chime.start(now + 0.12);
        chime.stop(now + 0.44);
    }

    playCrocGrowl() {
        if (!this.sfxEnabled) return;
        this.init();
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(115, now);
        osc.frequency.linearRampToValueAtTime(145, now + 0.14);
        osc.frequency.exponentialRampToValueAtTime(72, now + 0.42);

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(420, now);

        gain.gain.setValueAtTime(0.22 * this.volume, now);
        gain.gain.exponentialRampToValueAtTime(0.008, now + 0.45);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.46);
    }

    playCrocChomp() {
        if (!this.sfxEnabled) return;
        this.init();
        if (!this.ctx) return;
        const now = this.ctx.currentTime;

        // Snappy jaw-clap percussive thump
        const thump = this.ctx.createOscillator();
        const thumpGain = this.ctx.createGain();
        thump.type = 'triangle';
        thump.frequency.setValueAtTime(220, now);
        thump.frequency.exponentialRampToValueAtTime(48, now + 0.14);
        thumpGain.gain.setValueAtTime(0.55 * this.volume, now);
        thumpGain.gain.exponentialRampToValueAtTime(0.008, now + 0.18);
        thump.connect(thumpGain);
        thumpGain.connect(this.ctx.destination);
        thump.start(now);
        thump.stop(now + 0.2);

        // Crisp teeth-snap noise burst
        const snapSize = Math.floor(this.ctx.sampleRate * 0.12);
        const snapBuf = this.ctx.createBuffer(1, snapSize, this.ctx.sampleRate);
        const snapData = snapBuf.getChannelData(0);
        for (let i = 0; i < snapSize; i++) {
            snapData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (snapSize * 0.22));
        }
        const snapSrc = this.ctx.createBufferSource();
        snapSrc.buffer = snapBuf;
        const snapFilter = this.ctx.createBiquadFilter();
        snapFilter.type = 'bandpass';
        snapFilter.frequency.setValueAtTime(1600, now);
        snapFilter.Q.setValueAtTime(1.6, now);
        const snapGain = this.ctx.createGain();
        snapGain.gain.setValueAtTime(0.52 * this.volume, now);
        snapGain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
        snapSrc.connect(snapFilter);
        snapFilter.connect(snapGain);
        snapGain.connect(this.ctx.destination);
        snapSrc.start(now);

        // Water splash tail
        this.playBigSplash();
    }

    playCrocMissSnap() {
        if (!this.sfxEnabled) return;
        this.init();
        if (!this.ctx) return;
        const now = this.ctx.currentTime;

        // Hollow comedic jaw clack on empty air
        const clack = this.ctx.createOscillator();
        const clackGain = this.ctx.createGain();
        clack.type = 'square';
        clack.frequency.setValueAtTime(340, now);
        clack.frequency.exponentialRampToValueAtTime(110, now + 0.08);
        clackGain.gain.setValueAtTime(0.26 * this.volume, now);
        clackGain.gain.exponentialRampToValueAtTime(0.008, now + 0.09);
        clack.connect(clackGain);
        clackGain.connect(this.ctx.destination);
        clack.start(now);
        clack.stop(now + 0.1);

        // Grumpy cartoon trombone grumble ("womp-grrr")
        const grump = this.ctx.createOscillator();
        const grumpGain = this.ctx.createGain();
        grump.type = 'sawtooth';
        grump.frequency.setValueAtTime(175, now + 0.12);
        grump.frequency.exponentialRampToValueAtTime(88, now + 0.48);
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(380, now + 0.12);
        grumpGain.gain.setValueAtTime(0.18 * this.volume, now + 0.12);
        grumpGain.gain.exponentialRampToValueAtTime(0.008, now + 0.5);
        grump.connect(filter);
        filter.connect(grumpGain);
        grumpGain.connect(this.ctx.destination);
        grump.start(now + 0.12);
        grump.stop(now + 0.52);
    }

    startTropicalMusic() {
        // Background music is handled by the Coconut Boat YouTube music player (W16EsK4JCKM)
        this.stopTropicalMusic();
    }

    stopTropicalMusic() {
        if (this.musicTimer !== null) {
            clearInterval(this.musicTimer);
            this.musicTimer = null;
        }
    }
}

interface HamsterStudent {
    id: string;
    name: string;
    palette: typeof FUR_PALETTES[number];
    vest: typeof VEST_COLORS[number];
    accessory: string;
    eliminated: boolean;
    onLilyPadIndex: number | null;
    lilyLandTime: number;
    chompedByCroc: boolean;
    panicStyle: 'terrified' | 'hiding' | 'crying_funny';
    speechBubble: string;
    speechExpiry: number;
    relievedUntil: number;
    seatX: number;
    seatY: number;
    seatType: 'bench' | 'rim' | 'floor';
    ringIndex: number;
    curX: number;
    curY: number;
    boardDelay: number;
    boardProgress: number;
    bobOffset: number;
    eatingSeed: boolean;
    wobbleAngle: number;
    expression: 'happy' | 'excited' | 'dizzy' | 'shocked' | 'scream' | 'crown' | 'terrified' | 'hiding' | 'crying_funny' | 'relieved_smug';
    floatAngle: number;
    floatDist: number;
    tubeColor: string;
}

interface LotusPadState {
    xRatio: number;
    yRatio: number;
    r: number;
    rot: number;
    flower: string | null;
    bounce: number;
    bounceVel: number;
    ripple: number;
    occupantId: string | null;
}

interface FlyingHamster {
    hamster: HamsterStudent;
    startX: number;
    startY: number;
    targetX: number;
    targetY: number;
    t: number;
    delay: number;
    splashed: boolean;
    fromLilyPad?: boolean;
    trail: { x: number; y: number }[];
}

interface LilySafeFlight {
    hamster: HamsterStudent;
    padIndex: number;
    startX: number;
    startY: number;
    targetX: number;
    targetY: number;
    t: number;
    duration: number;
    isClimaxFlight: boolean;
    trail: { x: number; y: number }[];
}

interface EscapeJump {
    hamster: HamsterStudent;
    startX: number;
    startY: number;
    targetPadIndex: number | null; // null when leaping back into the coconut boat!
    returnToBoat?: boolean;
    targetX: number;
    targetY: number;
    t: number;
    duration: number;
    escapeQuote: string;
    trail: { x: number; y: number }[];
}

interface CrocodileState {
    phase: 'PATROL' | 'STALKING' | 'LILY_ROAM' | 'LILY_STALK' | 'LILY_LUNGE' | 'LILY_MISS_GRUMP' | 'FINAL_APPROACH' | 'FINAL_BITE' | 'SURFACING' | 'OPEN_JAWS' | 'CHOMP' | 'HAPPY_CHEW';
    initialized: boolean;
    x: number;
    y: number;
    vx: number;
    vy: number;
    angle: number;
    facingDir: number;
    patrolAngle: number;
    patrolDir: number;
    needsPatrolSync: boolean;
    orbitDir: number;
    stalkOrbitAngle: number;
    swimPhase: number;
    jawOpen: number;
    jawTarget: number;
    surfaceHeight: number;
    blinkTimer: number;
    isBlinking: boolean;
    teaseSnapTimer: number;
    chompImpact: number;
    chompTextTimer: number;
    chewTimer: number;
    biteTimer: number;
    chompHoldTimer: number;
    targetX: number;
    targetY: number;
    caughtHamsters: HamsterStudent[];
    bubbleTimer: number;
    huntTargetPadIndex: number | null;
    huntTimer: number;
    huntEscapeTriggered: boolean;
    grumpTimer: number;
    petalOnNose: boolean;
    lastHuntedHamsterId: string;
    escapeCount: number;
}

interface Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    gravity: number;
    size: number;
    color: string;
    life: number;
    maxLife: number;
    shape: 'circle' | 'rect';
}

interface NameTagItem {
    x: number;
    y: number;
    anchorX: number;
    anchorY: number;
    name: string;
    displayText?: string;
    isCaptain: boolean;
    accentColor?: string;
    priority?: 'normal' | 'captain' | 'spotlight';
    fontSize?: number;
    boxH?: number;
    paddingX?: number;
    maxWidth?: number;
}

interface BoatLayoutMetrics {
    cx: number;
    cy: number;
    baseRadius: number;
    boatScale: number;
    cameraScale: number;
    boatRadius: number;
    bowlDepth: number;
    usableRadius: number;
    hamRadius: number;
    captainRadius: number;
    hullSegments: number;
    radialRibs: number;
    weaveRings: number[];
    benchOffsets: number[];
    floatBaseRatio: number;
    floatStepPx: number;
    safeTop: number;
    safeBottom: number;
    safeLeft: number;
    safeRight: number;
    tagTier: {
        fontSize: number;
        boxH: number;
        paddingX: number;
        maxChars: number;
        maxWidth: number;
    };
}

const formatSmartTagName = (rawName: string, maxChars: number): string => {
    const clean = rawName.trim();
    if (clean.length <= maxChars) return clean;
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
        const first = parts[0];
        const lastInitial = parts[parts.length - 1][0]?.toUpperCase() || '';
        const compact = `${first} ${lastInitial}.`;
        if (compact.length <= maxChars + 1) return compact;
        if (first.length <= maxChars) return first;
    }
    return clean.slice(0, Math.max(3, maxChars - 1)).trimEnd() + '…';
};

const hashString = (str: string): number => {
    let h = 0;
    for (let i = 0; i < str.length; i++) {
        h = (h << 5) - h + str.charCodeAt(i);
        h |= 0;
    }
    return Math.abs(h);
};

function drawCaptainHatAndPaddle(targetCtx: CanvasRenderingContext2D, r: number, captainPaddlePhase: number) {
    targetCtx.save();
    targetCtx.translate(0, -r * 0.72);

    // Billowing Red & Gold Captain Neckerchief with knotted ribbon tails
    const scarfWave = Math.sin(captainPaddlePhase * 0.9) * r * 0.08;
    targetCtx.fillStyle = '#D90429';
    targetCtx.strokeStyle = '#3A1F0D';
    targetCtx.lineWidth = Math.max(1.8, r * 0.075);
    // Flowing scarf tails on left side
    targetCtx.beginPath();
    targetCtx.moveTo(-r * 0.25, r * 1.06);
    targetCtx.quadraticCurveTo(-r * 0.56, r * 1.24 + scarfWave, -r * 0.78, r * 1.38 + scarfWave);
    targetCtx.lineTo(-r * 0.56, r * 1.46 + scarfWave);
    targetCtx.quadraticCurveTo(-r * 0.34, r * 1.26, -r * 0.12, r * 1.12);
    targetCtx.closePath();
    targetCtx.fill();
    targetCtx.stroke();

    // Scarf collar band with golden hem trim
    targetCtx.beginPath();
    targetCtx.ellipse(0, r * 1.04, r * 0.72, r * 0.22, 0, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.stroke();
    targetCtx.strokeStyle = '#FFD166';
    targetCtx.lineWidth = Math.max(1.3, r * 0.05);
    targetCtx.beginPath();
    targetCtx.ellipse(0, r * 1.04, r * 0.62, r * 0.13, 0, 0.15, Math.PI - 0.15);
    targetCtx.stroke();

    // Golden Captain Whistle on braided lanyard
    targetCtx.strokeStyle = '#F59E0B';
    targetCtx.lineWidth = Math.max(1.4, r * 0.055);
    targetCtx.beginPath();
    targetCtx.moveTo(-r * 0.16, r * 1.12);
    targetCtx.quadraticCurveTo(0, r * 1.32, r * 0.16, r * 1.12);
    targetCtx.stroke();

    const whistleGrad = targetCtx.createRadialGradient(-r * 0.03, r * 1.22, r * 0.02, 0, r * 1.25, r * 0.15);
    whistleGrad.addColorStop(0, '#FFFBEB');
    whistleGrad.addColorStop(0.5, '#FFD166');
    whistleGrad.addColorStop(1, '#D97706');
    targetCtx.fillStyle = whistleGrad;
    targetCtx.strokeStyle = '#3A1F0D';
    targetCtx.lineWidth = Math.max(1.6, r * 0.065);
    targetCtx.beginPath();
    targetCtx.roundRect(-r * 0.14, r * 1.16, r * 0.28, r * 0.17, r * 0.07);
    targetCtx.fill();
    targetCtx.stroke();

    // Red silk chin strap looping under Captain's chubby cheeks
    targetCtx.strokeStyle = '#EF233C';
    targetCtx.lineWidth = Math.max(1.8, r * 0.07);
    targetCtx.beginPath();
    targetCtx.moveTo(-r * 0.72, r * 0.16);
    targetCtx.quadraticCurveTo(-r * 0.56, r * 0.88, 0, r * 0.98);
    targetCtx.quadraticCurveTo(r * 0.56, r * 0.88, r * 0.72, r * 0.16);
    targetCtx.stroke();

    // Underside shadow of Vietnamese Conical Nón Lá Hat
    targetCtx.fillStyle = 'rgba(74, 44, 17, 0.55)';
    targetCtx.beginPath();
    targetCtx.ellipse(0, r * 0.12, r * 1.34, r * 0.26, 0, 0, Math.PI * 2);
    targetCtx.fill();

    // Sculpted 3D Vietnamese Conical Nón Lá Straw Hat with sunlit gradient
    const hatGrad = targetCtx.createLinearGradient(-r * 1.4, -r * 0.96, r * 1.4, r * 0.22);
    hatGrad.addColorStop(0, '#FFFDF5');
    hatGrad.addColorStop(0.32, '#FAE5B8');
    hatGrad.addColorStop(0.72, '#E5B976');
    hatGrad.addColorStop(1, '#B67B35');
    targetCtx.fillStyle = hatGrad;
    targetCtx.strokeStyle = '#3A1F0D';
    targetCtx.lineWidth = Math.max(2.2, r * 0.09);
    targetCtx.lineJoin = 'round';
    targetCtx.beginPath();
    targetCtx.moveTo(-r * 1.44, r * 0.10);
    targetCtx.quadraticCurveTo(-r * 0.52, -r * 0.56, 0, -r * 0.96);
    targetCtx.quadraticCurveTo(r * 0.52, -r * 0.56, r * 1.44, r * 0.10);
    targetCtx.quadraticCurveTo(0, r * 0.36, -r * 1.44, r * 0.10);
    targetCtx.closePath();
    targetCtx.fill();
    targetCtx.stroke();

    // Radial palm-leaf ribs from peak to brim
    targetCtx.strokeStyle = 'rgba(120, 72, 32, 0.28)';
    targetCtx.lineWidth = Math.max(1.1, r * 0.045);
    [-0.92, -0.58, -0.26, 0, 0.26, 0.58, 0.92].forEach(rx => {
        targetCtx.beginPath();
        targetCtx.moveTo(0, -r * 0.92);
        targetCtx.lineTo(rx * r * 1.32, r * (0.14 + (1 - Math.abs(rx)) * 0.12));
        targetCtx.stroke();
    });

    // Woven bamboo concentric rings on conical hat
    targetCtx.strokeStyle = 'rgba(92, 58, 33, 0.42)';
    targetCtx.lineWidth = Math.max(1.2, r * 0.05);
    [0.26, 0.52, 0.78].forEach(t => {
        const hw = r * 1.40 * t;
        const hy = -r * 0.94 + (r * 1.04) * t;
        targetCtx.beginPath();
        targetCtx.moveTo(-hw, hy);
        targetCtx.quadraticCurveTo(0, hy + r * 0.21 * t, hw, hy);
        targetCtx.stroke();
    });

    // Decorative red silk hat band & golden star captain emblem
    targetCtx.fillStyle = '#EF233C';
    targetCtx.strokeStyle = '#3A1F0D';
    targetCtx.lineWidth = Math.max(1.4, r * 0.055);
    targetCtx.beginPath();
    targetCtx.arc(0, -r * 0.36, r * 0.21, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.stroke();

    targetCtx.fillStyle = '#FFD166';
    targetCtx.beginPath();
    for (let s = 0; s < 10; s++) {
        const sr = s % 2 === 0 ? r * 0.13 : r * 0.058;
        const sa = -Math.PI / 2 + (s * Math.PI) / 5;
        const sx = Math.cos(sa) * sr;
        const sy = -r * 0.36 + Math.sin(sa) * sr;
        if (s === 0) targetCtx.moveTo(sx, sy);
        else targetCtx.lineTo(sx, sy);
    }
    targetCtx.closePath();
    targetCtx.fill();

    // Warm sunlight edge glint on left slope of hat
    targetCtx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    targetCtx.lineWidth = Math.max(1.8, r * 0.07);
    targetCtx.lineCap = 'round';
    targetCtx.beginPath();
    targetCtx.moveTo(-r * 0.14, -r * 0.78);
    targetCtx.lineTo(-r * 0.96, -r * 0.08);
    targetCtx.stroke();

    targetCtx.restore();

    // Artisanal Bamboo Rowing Oar dipping rhythmically into the lagoon
    const strokeAngle = Math.sin(captainPaddlePhase) * 0.46;
    targetCtx.save();
    targetCtx.translate(r * 0.44, r * 0.30);
    targetCtx.rotate(0.50 + strokeAngle);

    // Dark outline of bamboo shaft
    targetCtx.strokeStyle = '#3A1F0D';
    targetCtx.lineWidth = Math.max(7.5, r * 0.29);
    targetCtx.lineCap = 'round';
    targetCtx.beginPath();
    targetCtx.moveTo(-r * 1.0, -r * 0.44);
    targetCtx.lineTo(r * 2.18, r * 0.94);
    targetCtx.stroke();

    // Warm golden bamboo shaft gradient
    const shaftGrad = targetCtx.createLinearGradient(-r, -r * 0.5, r * 2.2, r);
    shaftGrad.addColorStop(0, '#F6D79A');
    shaftGrad.addColorStop(0.5, '#E4B465');
    shaftGrad.addColorStop(1, '#C58B3B');
    targetCtx.strokeStyle = shaftGrad;
    targetCtx.lineWidth = Math.max(4.6, r * 0.18);
    targetCtx.beginPath();
    targetCtx.moveTo(-r * 1.0, -r * 0.44);
    targetCtx.lineTo(r * 2.18, r * 0.94);
    targetCtx.stroke();

    // Bamboo node rings along the pole
    targetCtx.strokeStyle = '#5C3A21';
    targetCtx.lineWidth = Math.max(1.6, r * 0.06);
    [0.12, 0.42, 0.72].forEach(t => {
        const nx = -r * 1.0 + r * 3.18 * t;
        const ny = -r * 0.44 + r * 1.38 * t;
        targetCtx.beginPath();
        targetCtx.moveTo(nx - r * 0.05, ny + r * 0.11);
        targetCtx.lineTo(nx + r * 0.05, ny - r * 0.11);
        targetCtx.stroke();
    });

    // Sculpted teardrop wooden paddle blade with grain highlight
    const bladeGrad = targetCtx.createLinearGradient(r * 1.85, r * 0.68, r * 2.85, r * 1.26);
    bladeGrad.addColorStop(0, '#E6B88A');
    bladeGrad.addColorStop(0.5, '#C0824F');
    bladeGrad.addColorStop(1, '#7F4F24');
    targetCtx.fillStyle = bladeGrad;
    targetCtx.strokeStyle = '#3A1F0D';
    targetCtx.lineWidth = Math.max(2.2, r * 0.08);
    targetCtx.beginPath();
    targetCtx.ellipse(r * 2.38, r * 1.03, r * 0.58, r * 0.27, 0.4, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.stroke();

    // Blade specular rib
    targetCtx.strokeStyle = 'rgba(255, 245, 225, 0.45)';
    targetCtx.lineWidth = Math.max(1.4, r * 0.055);
    targetCtx.beginPath();
    targetCtx.moveTo(r * 1.98, r * 0.85);
    targetCtx.lineTo(r * 2.66, r * 1.15);
    targetCtx.stroke();

    // Rattan binding wrap where blade meets shaft
    targetCtx.strokeStyle = '#EF233C';
    targetCtx.lineWidth = Math.max(2.4, r * 0.09);
    targetCtx.beginPath();
    targetCtx.moveTo(r * 1.76, r * 0.86);
    targetCtx.lineTo(r * 1.88, r * 0.66);
    targetCtx.stroke();

    // Captain's gripping paws right on the oar handle!
    targetCtx.fillStyle = '#FFF8E7';
    targetCtx.strokeStyle = '#3A1F0D';
    targetCtx.lineWidth = Math.max(1.6, r * 0.065);
    targetCtx.beginPath();
    targetCtx.ellipse(-r * 0.46, -r * 0.20, r * 0.16, r * 0.13, 0.4, 0, Math.PI * 2);
    targetCtx.ellipse(r * 0.18, r * 0.08, r * 0.16, r * 0.13, 0.4, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.stroke();

    // Dynamic sparkling turquoise & white foam splash at paddle tip
    const splashPulse = 0.85 + Math.abs(Math.cos(captainPaddlePhase)) * 0.35;
    targetCtx.fillStyle = 'rgba(224, 242, 254, 0.92)';
    targetCtx.beginPath();
    targetCtx.arc(r * 2.60, r * 1.12, r * 0.22 * splashPulse, 0, Math.PI * 2);
    targetCtx.arc(r * 2.18, r * 1.22, r * 0.17 * splashPulse, 0, Math.PI * 2);
    targetCtx.arc(r * 2.86, r * 0.96, r * 0.11 * splashPulse, 0, Math.PI * 2);
    targetCtx.fill();

    targetCtx.restore();
}

function drawHamsterAccessory(targetCtx: CanvasRenderingContext2D, r: number, type: string, time = 0) {
    targetCtx.save();
    targetCtx.strokeStyle = '#3A1F0D';
    targetCtx.lineWidth = Math.max(1.8, r * 0.08);

    if (type === 'pink_bow') {
        targetCtx.translate(-r * 0.44, -r * 0.78);
        targetCtx.rotate(-0.18);
        targetCtx.fillStyle = '#FF4D6D';
        targetCtx.beginPath();
        targetCtx.ellipse(-r * 0.22, 0, r * 0.24, r * 0.15, -0.25, 0, Math.PI * 2);
        targetCtx.ellipse(r * 0.22, 0, r * 0.24, r * 0.15, 0.25, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
        targetCtx.fillStyle = '#FF8FA3';
        targetCtx.beginPath();
        targetCtx.arc(0, 0, r * 0.11, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
    } else if (type === 'sunglasses') {
        targetCtx.fillStyle = '#111827';
        targetCtx.beginPath();
        targetCtx.roundRect(-r * 0.66, -r * 0.30, r * 0.54, r * 0.32, r * 0.08);
        targetCtx.roundRect(r * 0.12, -r * 0.30, r * 0.54, r * 0.32, r * 0.08);
        targetCtx.fill();
        targetCtx.stroke();
        // Lens glare
        targetCtx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
        targetCtx.lineWidth = Math.max(1.5, r * 0.06);
        targetCtx.beginPath();
        targetCtx.moveTo(-r * 0.54, -r * 0.22);
        targetCtx.lineTo(-r * 0.38, -r * 0.08);
        targetCtx.moveTo(r * 0.24, -r * 0.22);
        targetCtx.lineTo(r * 0.40, -r * 0.08);
        targetCtx.stroke();
        // Gold bridge
        targetCtx.strokeStyle = '#FFD166';
        targetCtx.lineWidth = Math.max(2, r * 0.08);
        targetCtx.beginPath();
        targetCtx.moveTo(-r * 0.12, -r * 0.18);
        targetCtx.lineTo(r * 0.12, -r * 0.18);
        targetCtx.stroke();
    } else if (type === 'sailor_hat') {
        targetCtx.translate(0, -r * 0.86);
        targetCtx.fillStyle = '#FFFFFF';
        targetCtx.beginPath();
        targetCtx.arc(0, 0, r * 0.46, Math.PI, 0);
        targetCtx.closePath();
        targetCtx.fill();
        targetCtx.stroke();
        targetCtx.fillStyle = '#1D4ED8';
        targetCtx.fillRect(-r * 0.46, -r * 0.14, r * 0.92, r * 0.14);
        targetCtx.strokeRect(-r * 0.46, -r * 0.14, r * 0.92, r * 0.14);
        // Tiny gold anchor dot
        targetCtx.fillStyle = '#FFD166';
        targetCtx.beginPath();
        targetCtx.arc(0, -r * 0.28, r * 0.07, 0, Math.PI * 2);
        targetCtx.fill();
    } else if (type === 'headband') {
        targetCtx.fillStyle = '#EF233C';
        targetCtx.beginPath();
        targetCtx.roundRect(-r * 0.82, -r * 0.56, r * 1.64, r * 0.20, r * 0.08);
        targetCtx.fill();
        targetCtx.stroke();
        // White center stripe
        targetCtx.fillStyle = '#FFFFFF';
        targetCtx.fillRect(-r * 0.78, -r * 0.48, r * 1.56, r * 0.05);
    } else if (type === 'flower') {
        targetCtx.translate(r * 0.46, -r * 0.76);
        targetCtx.fillStyle = '#FF5D8F';
        for (let p = 0; p < 5; p++) {
            const a = (p / 5) * Math.PI * 2;
            targetCtx.beginPath();
            targetCtx.arc(Math.cos(a) * r * 0.17, Math.sin(a) * r * 0.17, r * 0.13, 0, Math.PI * 2);
            targetCtx.fill();
            targetCtx.stroke();
        }
        targetCtx.fillStyle = '#FFD166';
        targetCtx.beginPath();
        targetCtx.arc(0, 0, r * 0.10, 0, Math.PI * 2);
        targetCtx.fill();
    } else if (type === 'propeller_cap') {
        targetCtx.translate(0, -r * 0.84);
        targetCtx.fillStyle = '#06D6A0';
        targetCtx.beginPath();
        targetCtx.arc(0, 0, r * 0.45, Math.PI, 0);
        targetCtx.fill();
        targetCtx.stroke();
        targetCtx.fillStyle = '#FFD166';
        targetCtx.beginPath();
        targetCtx.moveTo(0, -r * 0.45);
        targetCtx.lineTo(0, -r * 0.58);
        targetCtx.stroke();
        const spinW = Math.max(0.25, Math.abs(Math.cos(time * 14))) * r * 0.44;
        targetCtx.fillStyle = '#EF476F';
        targetCtx.beginPath();
        targetCtx.ellipse(0, -r * 0.58, spinW, r * 0.07, 0, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
    } else if (type === 'straw_hat') {
        targetCtx.translate(0, -r * 0.82);
        // Cute mini Nón Lá / sun straw hat
        targetCtx.fillStyle = '#F4D35E';
        targetCtx.beginPath();
        targetCtx.ellipse(0, 0, r * 0.84, r * 0.20, 0, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
        targetCtx.beginPath();
        targetCtx.arc(0, -r * 0.02, r * 0.46, Math.PI, 0);
        targetCtx.fill();
        targetCtx.stroke();
        targetCtx.fillStyle = '#EF233C';
        targetCtx.fillRect(-r * 0.45, -r * 0.10, r * 0.90, r * 0.09);
    } else if (type === 'leaf_sprout') {
        targetCtx.translate(0, -r * 0.88);
        targetCtx.strokeStyle = '#2D6A4F';
        targetCtx.lineWidth = Math.max(2, r * 0.09);
        targetCtx.beginPath();
        targetCtx.moveTo(0, 0);
        targetCtx.lineTo(0, -r * 0.22);
        targetCtx.stroke();
        targetCtx.fillStyle = '#52B788';
        targetCtx.strokeStyle = '#1B4332';
        targetCtx.lineWidth = 1.6;
        targetCtx.beginPath();
        targetCtx.ellipse(-r * 0.17, -r * 0.22, r * 0.20, r * 0.10, -0.4, 0, Math.PI * 2);
        targetCtx.ellipse(r * 0.17, -r * 0.22, r * 0.20, r * 0.10, 0.4, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
    }

    targetCtx.restore();
}

function drawWinnerCrown(targetCtx: CanvasRenderingContext2D, r: number) {
    targetCtx.save();
    targetCtx.translate(0, -r * 1.05);
    targetCtx.fillStyle = '#FFD700';
    targetCtx.strokeStyle = '#3A1F0D';
    targetCtx.lineWidth = 2.4;
    targetCtx.beginPath();
    targetCtx.moveTo(-r * 0.48, 0);
    targetCtx.lineTo(-r * 0.55, -r * 0.45);
    targetCtx.lineTo(-r * 0.2, -r * 0.2);
    targetCtx.lineTo(0, -r * 0.55);
    targetCtx.lineTo(r * 0.2, -r * 0.2);
    targetCtx.lineTo(r * 0.55, -r * 0.45);
    targetCtx.lineTo(r * 0.48, 0);
    targetCtx.closePath();
    targetCtx.fill();
    targetCtx.stroke();
    targetCtx.restore();
}

function drawHamsterCharacter(
    targetCtx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    hamster: Partial<HamsterStudent>,
    time: number,
    isCaptain = false,
    captainPaddlePhase = 0,
    isIdleState = false
) {
    targetCtx.save();
    targetCtx.translate(x, y);

    const wobble = hamster.wobbleAngle || 0;
    targetCtx.rotate(wobble);

    const palette = hamster.palette || FUR_PALETTES[0];
    const vest = isCaptain
        ? { main: '#C1121F', dark: '#780000', stripe: '#FFD166' }
        : (hamster.vest || VEST_COLORS[0]);
    const furColor = isCaptain ? '#DD883E' : palette.body;
    const bellyColor = isCaptain ? '#FFF8E7' : palette.belly;
    const furShadow = isCaptain ? '#9D5317' : palette.shadow;
    const expr = isCaptain ? 'captain' : (hamster.expression || 'happy');
    const outlineW = Math.max(2.0, radius * 0.095);

    // Grounded soft contact shadow under plush body
    targetCtx.fillStyle = 'rgba(28, 16, 8, 0.30)';
    targetCtx.beginPath();
    targetCtx.ellipse(0, radius * 1.10, radius * 0.96, radius * 0.36, 0, 0, Math.PI * 2);
    targetCtx.fill();

    // Adorable stubby rosy hamster feet peeking beneath the chubby belly
    targetCtx.fillStyle = '#FFC2D1';
    targetCtx.strokeStyle = '#3A1F0D';
    targetCtx.lineWidth = Math.max(1.7, radius * 0.075);
    [-1, 1].forEach(dir => {
        targetCtx.beginPath();
        targetCtx.ellipse(dir * radius * 0.42, radius * 1.00, radius * 0.25, radius * 0.14, dir * 0.18, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
        // Tiny toe crease
        targetCtx.beginPath();
        targetCtx.moveTo(dir * radius * 0.46, radius * 0.94);
        targetCtx.lineTo(dir * radius * 0.50, radius * 1.08);
        targetCtx.stroke();
    });

    // Plump pear-shaped furry lower torso base
    const bodyGrad = targetCtx.createRadialGradient(-radius * 0.2, radius * 0.5, radius * 0.1, 0, radius * 0.65, radius * 0.95);
    bodyGrad.addColorStop(0, bellyColor);
    bodyGrad.addColorStop(0.55, furColor);
    bodyGrad.addColorStop(1, furShadow);
    targetCtx.fillStyle = bodyGrad;
    targetCtx.strokeStyle = '#3A1F0D';
    targetCtx.lineWidth = outlineW;
    targetCtx.beginPath();
    targetCtx.moveTo(-radius * 0.72, radius * 0.24);
    targetCtx.bezierCurveTo(-radius * 0.96, radius * 0.54, -radius * 0.88, radius * 1.02, 0, radius * 1.04);
    targetCtx.bezierCurveTo(radius * 0.88, radius * 1.02, radius * 0.96, radius * 0.54, radius * 0.72, radius * 0.24);
    targetCtx.closePath();
    targetCtx.fill();
    targetCtx.stroke();

    // Puffy tailored life-vest neck collar & contoured 3D vest jacket
    targetCtx.fillStyle = vest.main;
    targetCtx.strokeStyle = '#3A1F0D';
    targetCtx.lineWidth = outlineW;
    targetCtx.beginPath();
    targetCtx.ellipse(0, radius * 0.30, radius * 0.94, radius * 0.38, 0, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.stroke();

    const vestGrad = targetCtx.createLinearGradient(-radius * 0.85, radius * 0.24, radius * 0.85, radius * 1.02);
    vestGrad.addColorStop(0, vest.main);
    vestGrad.addColorStop(0.58, vest.main);
    vestGrad.addColorStop(1, vest.dark);
    targetCtx.fillStyle = vestGrad;
    targetCtx.beginPath();
    targetCtx.moveTo(-radius * 0.76, radius * 0.26);
    targetCtx.bezierCurveTo(-radius * 0.92, radius * 0.56, -radius * 0.86, radius * 0.96, -radius * 0.42, radius * 0.98);
    targetCtx.quadraticCurveTo(0, radius * 1.03, radius * 0.42, radius * 0.98);
    targetCtx.bezierCurveTo(radius * 0.86, radius * 0.96, radius * 0.92, radius * 0.56, radius * 0.76, radius * 0.26);
    targetCtx.closePath();
    targetCtx.fill();
    targetCtx.stroke();

    // Soft top-left highlight sheen on life vest panels
    targetCtx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    targetCtx.beginPath();
    targetCtx.ellipse(-radius * 0.48, radius * 0.50, radius * 0.20, radius * 0.14, -0.35, 0, Math.PI * 2);
    targetCtx.ellipse(radius * 0.48, radius * 0.50, radius * 0.16, radius * 0.11, 0.35, 0, Math.PI * 2);
    targetCtx.fill();

    // Plush cream furry chest V-neck peeking from center of vest
    targetCtx.fillStyle = bellyColor;
    targetCtx.beginPath();
    targetCtx.ellipse(0, radius * 0.56, radius * 0.28, radius * 0.36, 0, 0, Math.PI * 2);
    targetCtx.fill();

    if (isCaptain) {
        // Captain's braided gold epaulettes & shiny brass tunic buttons
        targetCtx.fillStyle = '#FFD166';
        targetCtx.strokeStyle = '#3A1F0D';
        targetCtx.lineWidth = Math.max(1.4, radius * 0.055);
        [-1, 1].forEach(dir => {
            targetCtx.beginPath();
            targetCtx.ellipse(dir * radius * 0.72, radius * 0.34, radius * 0.22, radius * 0.10, dir * 0.22, 0, Math.PI * 2);
            targetCtx.fill();
            targetCtx.stroke();
            // Twin brass coat buttons
            targetCtx.beginPath();
            targetCtx.arc(dir * radius * 0.36, radius * 0.54, radius * 0.065, 0, Math.PI * 2);
            targetCtx.arc(dir * radius * 0.38, radius * 0.76, radius * 0.065, 0, Math.PI * 2);
            targetCtx.fill();
            targetCtx.stroke();
        });
    } else {
        // Contoured reflective safety stripes & chunky clip buckle on student life vest
        targetCtx.fillStyle = vest.stripe;
        targetCtx.beginPath();
        targetCtx.roundRect(-radius * 0.74, radius * 0.46, radius * 0.34, radius * 0.13, radius * 0.05);
        targetCtx.roundRect(radius * 0.40, radius * 0.46, radius * 0.34, radius * 0.13, radius * 0.05);
        targetCtx.fill();

        // Curved waist buckle strap
        targetCtx.fillStyle = '#1E293B';
        targetCtx.beginPath();
        targetCtx.roundRect(-radius * 0.74, radius * 0.69, radius * 1.48, radius * 0.14, radius * 0.06);
        targetCtx.fill();
        targetCtx.fillStyle = '#CBD5E1';
        targetCtx.strokeStyle = '#1E293B';
        targetCtx.lineWidth = Math.max(1.2, radius * 0.05);
        targetCtx.beginPath();
        targetCtx.roundRect(-radius * 0.17, radius * 0.66, radius * 0.34, radius * 0.20, radius * 0.06);
        targetCtx.fill();
        targetCtx.stroke();
    }

    // Fluffy angled hamster ears with warm shaded rose-pink inner cups
    const earSpread = radius * 0.70;
    const earY = -radius * 0.64;
    [-1, 1].forEach(dir => {
        targetCtx.save();
        targetCtx.translate(dir * earSpread, earY);
        targetCtx.rotate(dir * 0.22);
        targetCtx.fillStyle = furColor;
        targetCtx.strokeStyle = '#3A1F0D';
        targetCtx.lineWidth = outlineW;
        targetCtx.beginPath();
        targetCtx.ellipse(0, 0, radius * 0.35, radius * 0.32, 0, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();

        const innerGrad = targetCtx.createRadialGradient(0, radius * 0.04, radius * 0.02, 0, 0, radius * 0.22);
        innerGrad.addColorStop(0, '#FF8FA3');
        innerGrad.addColorStop(1, '#FFC2D1');
        targetCtx.fillStyle = innerGrad;
        targetCtx.beginPath();
        targetCtx.ellipse(0, radius * 0.02, radius * 0.20, radius * 0.18, 0, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.restore();
    });

    // Sculpted pear-rounded hamster head with irresistibly puffed-out chubby cheeks!
    const headGrad = targetCtx.createRadialGradient(-radius * 0.28, -radius * 0.42, radius * 0.06, 0, -radius * 0.04, radius * 1.12);
    headGrad.addColorStop(0, '#FFFFFF');
    headGrad.addColorStop(0.16, furColor);
    headGrad.addColorStop(0.76, furColor);
    headGrad.addColorStop(1, furShadow);
    targetCtx.fillStyle = headGrad;
    targetCtx.strokeStyle = '#3A1F0D';
    targetCtx.lineWidth = Math.max(2.2, radius * 0.105);
    targetCtx.beginPath();
    targetCtx.moveTo(0, -radius * 0.88);
    targetCtx.bezierCurveTo(radius * 0.74, -radius * 0.88, radius * 1.04, -radius * 0.32, radius * 0.98, radius * 0.08);
    targetCtx.bezierCurveTo(radius * 0.94, radius * 0.56, radius * 0.46, radius * 0.74, 0, radius * 0.74);
    targetCtx.bezierCurveTo(-radius * 0.46, radius * 0.74, -radius * 0.94, radius * 0.56, -radius * 0.98, radius * 0.08);
    targetCtx.bezierCurveTo(-radius * 1.04, -radius * 0.32, -radius * 0.74, -radius * 0.88, 0, -radius * 0.88);
    targetCtx.closePath();
    targetCtx.fill();
    targetCtx.stroke();

    // Cute subtle forehead hamster markings (soft crown fur stripes)
    targetCtx.fillStyle = furShadow;
    targetCtx.globalAlpha = 0.28;
    targetCtx.beginPath();
    targetCtx.ellipse(0, -radius * 0.64, radius * 0.11, radius * 0.18, 0, 0, Math.PI * 2);
    targetCtx.ellipse(-radius * 0.24, -radius * 0.58, radius * 0.08, radius * 0.14, -0.25, 0, Math.PI * 2);
    targetCtx.ellipse(radius * 0.24, -radius * 0.58, radius * 0.08, radius * 0.14, 0.25, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.globalAlpha = 1;

    // Plush twin-puff cream muzzle / hamster cheek pouch patch
    targetCtx.fillStyle = bellyColor;
    targetCtx.beginPath();
    targetCtx.ellipse(-radius * 0.26, radius * 0.18, radius * 0.44, radius * 0.34, -0.1, 0, Math.PI * 2);
    targetCtx.ellipse(radius * 0.26, radius * 0.18, radius * 0.44, radius * 0.34, 0.1, 0, Math.PI * 2);
    targetCtx.ellipse(0, radius * 0.26, radius * 0.48, radius * 0.32, 0, 0, Math.PI * 2);
    targetCtx.fill();

    // Fluffy top head fur cowlick tuft
    targetCtx.fillStyle = furColor;
    targetCtx.strokeStyle = '#3A1F0D';
    targetCtx.lineWidth = Math.max(1.8, radius * 0.08);
    targetCtx.beginPath();
    targetCtx.moveTo(-radius * 0.18, -radius * 0.84);
    targetCtx.quadraticCurveTo(-radius * 0.04, -radius * 1.12, radius * 0.06, -radius * 0.88);
    targetCtx.quadraticCurveTo(radius * 0.22, -radius * 1.08, radius * 0.20, -radius * 0.82);
    targetCtx.fill();
    targetCtx.stroke();

    // Soft glowing rosy pink cheeks & delicate whiskers
    [-1, 1].forEach(dir => {
        const blushGrad = targetCtx.createRadialGradient(
            dir * radius * 0.58, radius * 0.08, radius * 0.02,
            dir * radius * 0.58, radius * 0.08, radius * 0.26
        );
        blushGrad.addColorStop(0, 'rgba(255, 89, 138, 0.78)');
        blushGrad.addColorStop(1, 'rgba(255, 89, 138, 0)');
        targetCtx.fillStyle = blushGrad;
        targetCtx.beginPath();
        targetCtx.ellipse(dir * radius * 0.58, radius * 0.08, radius * 0.26, radius * 0.17, 0, 0, Math.PI * 2);
        targetCtx.fill();

        targetCtx.strokeStyle = 'rgba(58, 31, 13, 0.65)';
        targetCtx.lineWidth = Math.max(1.2, radius * 0.05);
        targetCtx.lineCap = 'round';
        targetCtx.beginPath();
        targetCtx.moveTo(dir * radius * 0.72, 0);
        targetCtx.quadraticCurveTo(dir * radius * 0.94, -radius * 0.04, dir * radius * 1.12, -radius * 0.10);
        targetCtx.moveTo(dir * radius * 0.72, radius * 0.10);
        targetCtx.quadraticCurveTo(dir * radius * 0.94, radius * 0.12, dir * radius * 1.10, radius * 0.16);
        targetCtx.stroke();
    });

    // Expressive Glossy Anime Eyes + Emotion-Driven Eyebrows
    const eyeX = radius * 0.36;
    const eyeY = -radius * 0.16;

    if (expr === 'dizzy') {
        targetCtx.strokeStyle = '#3A1F0D';
        targetCtx.lineWidth = Math.max(2, radius * 0.09);
        [-1, 1].forEach(dir => {
            targetCtx.save();
            targetCtx.translate(dir * eyeX, eyeY);
            targetCtx.rotate(time * 9 * dir);
            targetCtx.beginPath();
            targetCtx.arc(0, 0, radius * 0.18, 0, Math.PI * 1.55);
            targetCtx.stroke();
            targetCtx.restore();
        });
    } else if (expr === 'terrified') {
        const jitterX = Math.sin(time * 58) * radius * 0.04;
        const jitterY = Math.cos(time * 64) * radius * 0.04;
        [-1, 1].forEach(dir => {
            targetCtx.fillStyle = '#FFFFFF';
            targetCtx.strokeStyle = '#3A1F0D';
            targetCtx.lineWidth = Math.max(1.8, radius * 0.085);
            targetCtx.beginPath();
            targetCtx.arc(dir * eyeX, eyeY, radius * 0.28, 0, Math.PI * 2);
            targetCtx.fill();
            targetCtx.stroke();

            targetCtx.fillStyle = '#1F1209';
            targetCtx.beginPath();
            targetCtx.arc(dir * eyeX + jitterX, eyeY + jitterY, radius * 0.068, 0, Math.PI * 2);
            targetCtx.fill();

            // Worried raised trembling eyebrows
            targetCtx.strokeStyle = '#3A1F0D';
            targetCtx.lineWidth = Math.max(1.8, radius * 0.075);
            targetCtx.beginPath();
            targetCtx.moveTo(dir * (eyeX - radius * 0.18), eyeY - radius * 0.36);
            targetCtx.lineTo(dir * (eyeX + radius * 0.16), eyeY - radius * 0.28);
            targetCtx.stroke();
        });
        // Panic blue sweat drop flying off forehead
        const dropY = -radius * 0.56 + Math.sin(time * 14) * radius * 0.08;
        targetCtx.fillStyle = '#38BDF8';
        targetCtx.strokeStyle = '#0369A1';
        targetCtx.lineWidth = 1.4;
        targetCtx.beginPath();
        targetCtx.moveTo(radius * 0.64, dropY - radius * 0.19);
        targetCtx.quadraticCurveTo(radius * 0.80, dropY + radius * 0.06, radius * 0.64, dropY + radius * 0.15);
        targetCtx.quadraticCurveTo(radius * 0.48, dropY + radius * 0.06, radius * 0.64, dropY - radius * 0.19);
        targetCtx.fill();
        targetCtx.stroke();
    } else if (expr === 'crying_funny') {
        const tearFlow = (time * 18) % 6;
        [-1, 1].forEach(dir => {
            targetCtx.fillStyle = 'rgba(56, 189, 248, 0.88)';
            targetCtx.beginPath();
            targetCtx.moveTo(dir * (eyeX - radius * 0.06), eyeY + radius * 0.06);
            targetCtx.quadraticCurveTo(dir * (eyeX + radius * 0.24), eyeY + radius * 0.34, dir * (eyeX + radius * 0.13), eyeY + radius * 0.64);
            targetCtx.lineTo(dir * (eyeX - radius * 0.08), eyeY + radius * 0.60);
            targetCtx.quadraticCurveTo(dir * (eyeX + radius * 0.02), eyeY + radius * 0.30, dir * (eyeX - radius * 0.06), eyeY + radius * 0.06);
            targetCtx.fill();

            targetCtx.fillStyle = '#E0F2FE';
            targetCtx.beginPath();
            targetCtx.arc(dir * (eyeX + radius * 0.14), eyeY + radius * (0.28 + tearFlow * 0.055), radius * 0.08, 0, Math.PI * 2);
            targetCtx.fill();

            targetCtx.strokeStyle = '#3A1F0D';
            targetCtx.lineWidth = Math.max(2.2, radius * 0.10);
            targetCtx.lineCap = 'round';
            targetCtx.beginPath();
            targetCtx.moveTo(dir * (eyeX + radius * 0.16), eyeY - radius * 0.12);
            targetCtx.lineTo(dir * (eyeX - radius * 0.06), eyeY);
            targetCtx.lineTo(dir * (eyeX + radius * 0.16), eyeY + radius * 0.12);
            targetCtx.stroke();
        });
    } else if (expr === 'relieved_smug') {
        targetCtx.strokeStyle = '#3A1F0D';
        targetCtx.lineWidth = Math.max(2.3, radius * 0.105);
        targetCtx.lineCap = 'round';
        [-1, 1].forEach(dir => {
            targetCtx.beginPath();
            targetCtx.arc(dir * eyeX, eyeY + radius * 0.05, radius * 0.18, Math.PI * 1.15, Math.PI * 1.85);
            targetCtx.stroke();
        });
    } else if (expr === 'shocked' || expr === 'scream' || expr === 'hiding') {
        [-1, 1].forEach(dir => {
            targetCtx.fillStyle = '#FFFFFF';
            targetCtx.strokeStyle = '#3A1F0D';
            targetCtx.lineWidth = Math.max(1.8, radius * 0.08);
            targetCtx.beginPath();
            targetCtx.arc(dir * eyeX, eyeY, radius * 0.24, 0, Math.PI * 2);
            targetCtx.fill();
            targetCtx.stroke();

            targetCtx.fillStyle = '#1F1209';
            targetCtx.beginPath();
            targetCtx.arc(dir * eyeX, eyeY, radius * 0.105, 0, Math.PI * 2);
            targetCtx.fill();

            targetCtx.fillStyle = '#FFFFFF';
            targetCtx.beginPath();
            targetCtx.arc(dir * eyeX - radius * 0.04, eyeY - radius * 0.04, radius * 0.045, 0, Math.PI * 2);
            targetCtx.fill();
        });
    } else {
        [-1, 1].forEach(dir => {
            // Deep glossy chocolate eyes with warm golden bottom crescent reflection!
            targetCtx.fillStyle = '#1E1108';
            targetCtx.beginPath();
            targetCtx.ellipse(dir * eyeX, eyeY, radius * 0.20, radius * 0.22, 0, 0, Math.PI * 2);
            targetCtx.fill();

            // Warm lower iris crescent glow
            targetCtx.fillStyle = '#9A5B25';
            targetCtx.beginPath();
            targetCtx.arc(dir * eyeX, eyeY + radius * 0.05, radius * 0.12, 0.15 * Math.PI, 0.85 * Math.PI);
            targetCtx.fill();

            // Dual anime eye catchlights
            targetCtx.fillStyle = '#FFFFFF';
            targetCtx.beginPath();
            targetCtx.arc(dir * eyeX - radius * 0.065, eyeY - radius * 0.075, radius * 0.082, 0, Math.PI * 2);
            targetCtx.fill();

            targetCtx.beginPath();
            targetCtx.arc(dir * eyeX + radius * 0.06, eyeY + radius * 0.06, radius * 0.038, 0, Math.PI * 2);
            targetCtx.fill();

            // Captain gets jaunty determined bushy brows!
            if (isCaptain) {
                targetCtx.fillStyle = '#5C2C0C';
                targetCtx.strokeStyle = '#3A1F0D';
                targetCtx.lineWidth = Math.max(1.2, radius * 0.05);
                targetCtx.beginPath();
                targetCtx.ellipse(dir * eyeX, eyeY - radius * 0.28, radius * 0.22, radius * 0.075, dir * -0.18, 0, Math.PI * 2);
                targetCtx.fill();
                targetCtx.stroke();
            }
        });
    }

    // Sculpted shiny pink button nose with pinpoint white highlight
    targetCtx.fillStyle = '#FF5D8F';
    targetCtx.strokeStyle = '#881337';
    targetCtx.lineWidth = Math.max(1.0, radius * 0.04);
    targetCtx.beginPath();
    targetCtx.ellipse(0, 0, radius * 0.125, radius * 0.085, 0, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.stroke();
    targetCtx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    targetCtx.beginPath();
    targetCtx.arc(-radius * 0.04, -radius * 0.025, radius * 0.032, 0, Math.PI * 2);
    targetCtx.fill();

    // Expressive Mouth (+ Captain Coconut's charming curled mustache!)
    targetCtx.strokeStyle = '#3A1F0D';
    targetCtx.lineWidth = Math.max(1.8, radius * 0.08);
    if (isCaptain) {
        // Confident grinning Captain smile
        targetCtx.fillStyle = '#D90429';
        targetCtx.beginPath();
        targetCtx.arc(0, radius * 0.16, radius * 0.17, 0, Math.PI);
        targetCtx.closePath();
        targetCtx.fill();
        targetCtx.stroke();

        // Jaunty curled caramel-brown Captain mustache!
        targetCtx.fillStyle = '#7C3E14';
        targetCtx.strokeStyle = '#3A1F0D';
        targetCtx.lineWidth = Math.max(1.4, radius * 0.06);
        [-1, 1].forEach(dir => {
            targetCtx.beginPath();
            targetCtx.moveTo(0, radius * 0.08);
            targetCtx.quadraticCurveTo(dir * radius * 0.22, radius * 0.01, dir * radius * 0.44, radius * 0.11);
            targetCtx.quadraticCurveTo(dir * radius * 0.26, radius * 0.24, 0, radius * 0.14);
            targetCtx.closePath();
            targetCtx.fill();
            targetCtx.stroke();
        });
    } else if (expr === 'terrified') {
        const chatter = Math.sin(time * 48) * radius * 0.03;
        targetCtx.fillStyle = '#FFFFFF';
        targetCtx.beginPath();
        targetCtx.roundRect(-radius * 0.26, radius * 0.10 + chatter, radius * 0.52, radius * 0.23, radius * 0.08);
        targetCtx.fill();
        targetCtx.stroke();
        targetCtx.beginPath();
        targetCtx.moveTo(-radius * 0.23, radius * 0.215 + chatter);
        targetCtx.lineTo(radius * 0.23, radius * 0.215 + chatter);
        targetCtx.moveTo(-radius * 0.08, radius * 0.10 + chatter);
        targetCtx.lineTo(-radius * 0.08, radius * 0.33 + chatter);
        targetCtx.moveTo(radius * 0.08, radius * 0.10 + chatter);
        targetCtx.lineTo(radius * 0.08, radius * 0.33 + chatter);
        targetCtx.stroke();
    } else if (expr === 'scream' || expr === 'shocked' || expr === 'crying_funny') {
        targetCtx.fillStyle = '#D90429';
        targetCtx.beginPath();
        targetCtx.ellipse(0, radius * 0.20, radius * 0.19, radius * 0.23, 0, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
        targetCtx.fillStyle = '#FF8FA3';
        targetCtx.beginPath();
        targetCtx.arc(0, radius * 0.29, radius * 0.095, 0, Math.PI, true);
        targetCtx.fill();
    } else if (expr === 'relieved_smug') {
        targetCtx.beginPath();
        targetCtx.arc(0, radius * 0.10, radius * 0.21, 0.1 * Math.PI, 0.9 * Math.PI);
        targetCtx.stroke();
        targetCtx.fillStyle = '#FF5D8F';
        targetCtx.beginPath();
        targetCtx.ellipse(radius * 0.08, radius * 0.25, radius * 0.115, radius * 0.145, 0.25, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
    } else {
        // Cute hamster 'w' smile with bright little buck tooth
        targetCtx.fillStyle = '#FFFFFF';
        targetCtx.strokeStyle = '#3A1F0D';
        targetCtx.lineWidth = Math.max(1.5, radius * 0.07);
        targetCtx.beginPath();
        targetCtx.roundRect(-radius * 0.06, radius * 0.11, radius * 0.12, radius * 0.10, radius * 0.03);
        targetCtx.fill();
        targetCtx.stroke();
        targetCtx.beginPath();
        targetCtx.arc(-radius * 0.10, radius * 0.08, radius * 0.10, 0, Math.PI);
        targetCtx.arc(radius * 0.10, radius * 0.08, radius * 0.10, 0, Math.PI);
        targetCtx.stroke();
    }

    // Expressive Oval Cupped Paws with tiny pink paw pads!
    if (!isCaptain) {
        const isPanic = expr === 'scream' || expr === 'shocked' || expr === 'dizzy' || expr === 'crying_funny';
        const pawWave = isPanic
            ? Math.sin(time * 24 + (hamster.bobOffset || 0)) * radius * 0.26
            : Math.sin(time * 4 + (hamster.bobOffset || 0)) * radius * 0.07;
        targetCtx.lineWidth = Math.max(1.8, radius * 0.08);
        [-1, 1].forEach(dir => {
            let px = dir * radius * (isPanic ? 0.80 : 0.58);
            let py = isPanic ? (-radius * 0.10 + dir * pawWave) : (radius * 0.50 - Math.abs(pawWave));
            let pawRot = isPanic ? dir * -0.55 : dir * 0.35;
            if (expr === 'terrified') {
                px = dir * radius * 0.64;
                py = radius * 0.14 + Math.sin(time * 44) * radius * 0.05;
                pawRot = dir * -0.25;
            } else if (expr === 'hiding') {
                px = dir * radius * 0.35;
                py = -radius * 0.10 + Math.sin(time * 16) * radius * 0.03;
                pawRot = dir * 0.15;
            } else if (expr === 'relieved_smug') {
                px = dir * radius * 0.78;
                py = -radius * 0.06 + Math.sin(time * 12 + dir) * radius * 0.14;
                pawRot = dir * -0.5;
            }
            targetCtx.save();
            targetCtx.translate(px, py);
            targetCtx.rotate(pawRot);
            targetCtx.fillStyle = bellyColor;
            targetCtx.strokeStyle = '#3A1F0D';
            targetCtx.beginPath();
            targetCtx.ellipse(0, 0, radius * 0.20, radius * 0.16, 0, 0, Math.PI * 2);
            targetCtx.fill();
            targetCtx.stroke();
            // Cute pink inner paw pad
            targetCtx.fillStyle = '#FFAEBC';
            targetCtx.beginPath();
            targetCtx.ellipse(0, radius * 0.02, radius * 0.09, radius * 0.07, 0, 0, Math.PI * 2);
            targetCtx.fill();
            targetCtx.restore();
        });
    }

    if (!isCaptain && hamster.eatingSeed && isIdleState) {
        targetCtx.fillStyle = '#3D405B';
        targetCtx.strokeStyle = '#FFFFFF';
        targetCtx.lineWidth = 1.2;
        targetCtx.beginPath();
        targetCtx.ellipse(0, radius * 0.34, radius * 0.12, radius * 0.18, 0.3, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
    }

    if (isCaptain) {
        drawCaptainHatAndPaddle(targetCtx, radius, captainPaddlePhase);
    } else {
        if (hamster.expression === 'crown') {
            drawWinnerCrown(targetCtx, radius);
        } else if (hamster.accessory) {
            drawHamsterAccessory(targetCtx, radius, hamster.accessory, time);
        }
    }

    targetCtx.restore();
}

export const CoconutBoatStage = forwardRef<CoconutBoatStageHandle, CoconutBoatStageProps>(({
    students,
    isMuted,
    volume,
    canClickToSpin = false,
    onStageClick,
    onStateChange,
    onRoundComplete
}, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const soundRef = useRef<CoconutSoundEngine>(new CoconutSoundEngine());

    const gameRef = useRef({
        state: 'IDLE' as 'IDLE' | 'READY' | 'SLOW_SPIN' | 'CHAOS_SPIN' | 'LILY_HUNT' | 'CROCODILE_BITE' | 'LAUNCHING' | 'RESULT',
        boatAngle: 0,
        boatSpeed: 0.28,
        boatRockPhase: 0,
        boatTiltRoll: 0,
        boatTiltPitch: 0,
        cameraMode: 'side' as 'side' | 'dynamic' | 'high',
        cameraPitch: 0.62,
        currentBoatScale: 1.0,
        currentCameraScale: 1.0,
        currentEliminatedMargin: 0,
        hasInitializedFraming: false,
        captainPaddlePhase: 0,
        phaseTimer: 0,
        roundDuration: 10.0,
        slowMoFactor: 1.0,
        screenShake: 0,
        students: [] as HamsterStudent[],
        targetsToEliminate: [] as string[],
        flyingHamsters: [] as FlyingHamster[],
        lilyFlights: [] as LilySafeFlight[],
        escapeJumps: [] as EscapeJump[],
        biteQueue: [] as HamsterStudent[],
        biteTargetId: '',
        biteEliminatedNames: [] as string[],
        nextLilyFlightTime: 1.15,
        nextBoatSwapTime: 2.9,
        recentReturnedIds: new Set<string>(),
        didClimaxLilyFlight: false,
        particles: [] as Particle[],
        quoteTimer: 0,
        activeBanner: '',
        bannerExpiry: 0,
        lastReportedSec: -1,
        crocodile: {
            phase: 'PATROL',
            initialized: false,
            x: 0,
            y: 0,
            vx: 0,
            vy: 0,
            angle: 0,
            facingDir: 1,
            patrolAngle: 0.9,
            patrolDir: 1,
            needsPatrolSync: false,
            orbitDir: 0,
            stalkOrbitAngle: 0,
            swimPhase: 0,
            jawOpen: 0,
            jawTarget: 0,
            surfaceHeight: 0,
            blinkTimer: 2.2,
            isBlinking: false,
            teaseSnapTimer: 1.1,
            chompImpact: 0,
            chompTextTimer: 0,
            chewTimer: 0,
            biteTimer: 0,
            chompHoldTimer: 0,
            targetX: 0,
            targetY: 0,
            caughtHamsters: [],
            bubbleTimer: 0.4,
            huntTargetPadIndex: null,
            huntTimer: 0,
            huntEscapeTriggered: false,
            grumpTimer: 0,
            petalOnNose: false,
            lastHuntedHamsterId: '',
            escapeCount: 0
        } as CrocodileState,
        lotusPads: [
            { xRatio: 0.08, yRatio: 0.43, r: 30, rot: 0.4, flower: '#FF758F', bounce: 0, bounceVel: 0, ripple: 0, occupantId: null },
            { xRatio: 0.92, yRatio: 0.44, r: 32, rot: 2.1, flower: '#FFD166', bounce: 0, bounceVel: 0, ripple: 0, occupantId: null },
            { xRatio: 0.13, yRatio: 0.61, r: 31, rot: 3.1, flower: '#FF8FA3', bounce: 0, bounceVel: 0, ripple: 0, occupantId: null },
            { xRatio: 0.87, yRatio: 0.62, r: 30, rot: 1.5, flower: '#FFF8E7', bounce: 0, bounceVel: 0, ripple: 0, occupantId: null },
            { xRatio: 0.09, yRatio: 0.79, r: 35, rot: 1.2, flower: '#FF4D6D', bounce: 0, bounceVel: 0, ripple: 0, occupantId: null },
            { xRatio: 0.91, yRatio: 0.80, r: 34, rot: 3.8, flower: '#FF758F', bounce: 0, bounceVel: 0, ripple: 0, occupantId: null },
            { xRatio: 0.22, yRatio: 0.88, r: 31, rot: 5.1, flower: '#FFD166', bounce: 0, bounceVel: 0, ripple: 0, occupantId: null },
            { xRatio: 0.78, yRatio: 0.88, r: 31, rot: 2.7, flower: '#FF8FA3', bounce: 0, bounceVel: 0, ripple: 0, occupantId: null }
        ] as LotusPadState[],
        koiShadows: [
            { angle: 0.5, dist: 0.35, speed: 0.22, size: 17, color: 'rgba(255, 123, 37, 0.42)' },
            { angle: 2.6, dist: 0.41, speed: -0.18, size: 15, color: 'rgba(239, 35, 60, 0.36)' },
            { angle: 4.4, dist: 0.31, speed: 0.25, size: 18, color: 'rgba(255, 183, 3, 0.40)' },
            { angle: 1.5, dist: 0.38, speed: 0.19, size: 14, color: 'rgba(255, 123, 37, 0.38)' }
        ],
        bgBoats: [
            { xRatio: 0.15, yOffset: 24, phase: 0.5, color: '#00BBF9', umbrella: '#FFD166' },
            { xRatio: 0.84, yOffset: 28, phase: 2.4, color: '#06D6A0', umbrella: '#FF4D6D' }
        ],
        lanterns: [
            { xRatio: 0.05, yOffset: -28, color: '#EF233C', phase: 0.2 },
            { xRatio: 0.11, yOffset: -20, color: '#FFD166', phase: 1.1 },
            { xRatio: 0.17, yOffset: -24, color: '#06D6A0', phase: 2.0 },
            { xRatio: 0.83, yOffset: -24, color: '#F72585', phase: 0.7 },
            { xRatio: 0.89, yOffset: -20, color: '#FFD166', phase: 1.6 },
            { xRatio: 0.95, yOffset: -28, color: '#00BBF9', phase: 2.5 }
        ]
    });

    const onStateChangeRef = useRef(onStateChange);
    const onRoundCompleteRef = useRef(onRoundComplete);
    useEffect(() => {
        onStateChangeRef.current = onStateChange;
        onRoundCompleteRef.current = onRoundComplete;
    }, [onStateChange, onRoundComplete]);

    useEffect(() => {
        soundRef.current.setAudioConfig(isMuted, volume);
    }, [isMuted, volume]);

    const createHamsterFromName = (name: string, index: number): HamsterStudent => {
        const seed = hashString(name) + index * 7;
        const palette = FUR_PALETTES[seed % FUR_PALETTES.length];
        const vest = VEST_COLORS[(seed + index) % VEST_COLORS.length];
        const accessory = ACCESSORIES[seed % ACCESSORIES.length];
        const panicStyles: ('terrified' | 'hiding' | 'crying_funny')[] = ['terrified', 'crying_funny', 'hiding'];
        return {
            id: `ham_${index}_${name}`,
            name: name.trim(),
            palette,
            vest,
            accessory,
            eliminated: false,
            onLilyPadIndex: null,
            lilyLandTime: 0,
            chompedByCroc: false,
            panicStyle: panicStyles[seed % panicStyles.length],
            speechBubble: '',
            speechExpiry: 0,
            relievedUntil: 0,
            seatX: 0,
            seatY: 0,
            seatType: 'floor',
            ringIndex: 0,
            curX: 0,
            curY: 0,
            boardDelay: index * 0.05,
            boardProgress: 1,
            bobOffset: (seed % 100) * 0.06,
            eatingSeed: index % 4 === 0,
            wobbleAngle: 0,
            expression: 'happy',
            floatAngle: (index * 1.1) % (Math.PI * 2),
            floatDist: 1.48 + (index % 3) * 0.14,
            tubeColor: ['#FF595E', '#FFCA3A', '#8AC926', '#1982C4', '#F72585', '#FF924C'][seed % 6]
        };
    };

    // Spread student seats across the entire basket boat interior in adaptive concentric rings
    // scaled to class size while keeping Captain Coconut's bow helm spot at (0, -0.84) clear
    const arrangeHamstersInBoat = (snapPositions = true) => {
        const g = gameRef.current;
        const active = g.students.filter(s => !s.eliminated);
        const count = active.length;
        if (count === 0) return;

        if (count === 1) {
            active[0].seatX = 0;
            active[0].seatY = 0.06;
            active[0].seatType = 'bench';
            active[0].ringIndex = 0;
            if (snapPositions) {
                active[0].curX = active[0].seatX;
                active[0].curY = active[0].seatY;
            }
        } else if (count <= 6) {
            active.forEach((h, i) => {
                const t = (i + 0.5) / count;
                const ang = -Math.PI * 0.34 + t * Math.PI * 1.68;
                const r = count <= 3 ? 0.44 : (i % 2 === 0 ? 0.56 : 0.38);
                h.seatX = Math.cos(ang) * r;
                h.seatY = Math.sin(ang) * r;
                h.seatType = r > 0.45 ? 'rim' : 'bench';
                h.ringIndex = 0;
                if (snapPositions) {
                    h.curX = h.seatX;
                    h.curY = h.seatY;
                }
            });
        } else {
            // Adaptive multi-ring generator (2 to 7 rings) based on class size
            const numRings =
                count <= 12 ? 2 :
                count <= 22 ? 3 :
                count <= 36 ? 4 :
                count <= 54 ? 5 :
                Math.min(7, 5 + Math.ceil((count - 54) / 22));

            const useCenterSeat = count >= 26 && numRings >= 4;
            const ringSeatsTotal = useCenterSeat ? count - 1 : count;

            const innerR =
                numRings === 2 ? 0.33 :
                numRings === 3 ? 0.24 :
                numRings === 4 ? 0.20 :
                numRings === 5 ? 0.17 :
                0.15;
            const outerR =
                numRings <= 2 ? 0.74 :
                numRings === 3 ? 0.81 :
                numRings === 4 ? 0.85 :
                0.88;

            const rings: { radius: number; gapHalfRad: number; span: number; weight: number; seats: number }[] = [];
            for (let ri = 0; ri < numRings; ri++) {
                const frac = numRings === 1 ? 1 : ri / (numRings - 1);
                const radius = innerR + (outerR - innerR) * frac;
                // Reserve a clean bow helm arc around -PI/2 on outer rings so nobody hides behind Captain Coconut
                let gapHalfRad = 0;
                if (radius >= 0.72) {
                    gapHalfRad = Math.PI * 0.16;
                } else if (radius >= 0.56) {
                    gapHalfRad = Math.PI * 0.10;
                }
                const span = Math.PI * 2 - gapHalfRad * 2;
                const weight = radius * span;
                rings.push({ radius, gapHalfRad, span, weight, seats: 0 });
            }

            // Allocate seats across rings proportional to available circumference
            const totalWeight = rings.reduce((acc, r) => acc + r.weight, 0);
            let assigned = 0;
            const remainders: { idx: number; frac: number }[] = [];

            rings.forEach((ring, idx) => {
                const exact = (ring.weight / totalWeight) * ringSeatsTotal;
                const floorVal = Math.max(idx === 0 ? 3 : 4, Math.floor(exact));
                ring.seats = floorVal;
                assigned += floorVal;
                remainders.push({ idx, frac: exact - Math.floor(exact) });
            });

            // Trim if minimum floors slightly exceeded ringSeatsTotal
            while (assigned > ringSeatsTotal) {
                let bestIdx = 0;
                for (let ri = 1; ri < rings.length; ri++) {
                    if (rings[ri].seats > rings[bestIdx].seats) bestIdx = ri;
                }
                rings[bestIdx].seats--;
                assigned--;
            }

            // Distribute remaining seats to highest fractional remainders (outer-biased on ties)
            remainders.sort((a, b) => b.frac - a.frac || b.idx - a.idx);
            let remCursor = 0;
            while (assigned < ringSeatsTotal) {
                rings[remainders[remCursor % remainders.length].idx].seats++;
                assigned++;
                remCursor++;
            }

            let studentIdx = 0;
            if (useCenterSeat && studentIdx < count) {
                const centerHam = active[studentIdx++];
                centerHam.seatX = 0;
                centerHam.seatY = 0.03;
                centerHam.seatType = 'bench';
                centerHam.ringIndex = 0;
                if (snapPositions) {
                    centerHam.curX = centerHam.seatX;
                    centerHam.curY = centerHam.seatY;
                }
            }

            rings.forEach((ring, ri) => {
                const n = ring.seats;
                if (n <= 0) return;
                const isFullCircle = ring.gapHalfRad === 0;
                const step = ring.span / n;
                // Stagger alternating rings by half a step so back-row hamsters peek between front-row neighbors
                const stagger = (ri % 2 === 1) ? step * 0.5 : 0;

                for (let k = 0; k < n && studentIdx < count; k++) {
                    const h = active[studentIdx++];
                    let ang: number;
                    if (isFullCircle) {
                        ang = -Math.PI * 0.5 + (k + 0.5) * step + stagger;
                    } else {
                        const startAng = -Math.PI * 0.5 + ring.gapHalfRad;
                        const jitter = (ri % 2 === 1 && n > 2) ? step * 0.12 : 0;
                        ang = startAng + (k + 0.5) * step + (k % 2 === 0 ? jitter : -jitter);
                    }
                    h.seatX = Math.cos(ang) * ring.radius;
                    h.seatY = Math.sin(ang) * ring.radius;
                    h.seatType = ri === rings.length - 1 ? 'rim' : ri === 0 ? 'bench' : 'floor';
                    h.ringIndex = ri + (useCenterSeat ? 1 : 0);
                    if (snapPositions) {
                        h.curX = h.seatX;
                        h.curY = h.seatY;
                    }
                }
            });
        }

        const eliminated = g.students.filter(s => s.eliminated);
        eliminated.forEach((h, idx) => {
            h.floatAngle = (idx / Math.max(1, eliminated.length)) * Math.PI * 2 + 0.35;
        });
    };

    const resetRoundEntities = () => {
        const g = gameRef.current;
        g.flyingHamsters = [];
        g.lilyFlights = [];
        g.nextLilyFlightTime = 1.1;
        g.nextBoatSwapTime = 2.7;
        g.recentReturnedIds.clear();
        g.didClimaxLilyFlight = false;
        g.screenShake = 0;
        g.lotusPads.forEach(pad => {
            pad.occupantId = null;
            pad.bounce = 0;
            pad.bounceVel = 0;
            pad.ripple = 0;
        });
        g.escapeJumps = [];
        g.biteQueue = [];
        g.biteTargetId = '';
        g.biteEliminatedNames = [];
        g.students.forEach(s => {
            s.onLilyPadIndex = null;
            s.lilyLandTime = 0;
            s.chompedByCroc = false;
            s.speechBubble = '';
            s.speechExpiry = 0;
            s.relievedUntil = 0;
        });
        g.crocodile.phase = 'PATROL';
        g.crocodile.needsPatrolSync = g.crocodile.initialized;
        g.crocodile.orbitDir = 0;
        g.crocodile.vx = 0;
        g.crocodile.vy = 0;
        g.crocodile.jawTarget = 0;
        g.crocodile.jawOpen = 0;
        g.crocodile.surfaceHeight = 0;
        g.crocodile.chompImpact = 0;
        g.crocodile.chompTextTimer = 0;
        g.crocodile.chewTimer = 0;
        g.crocodile.biteTimer = 0;
        g.crocodile.chompHoldTimer = 0;
        g.crocodile.caughtHamsters = [];
        g.crocodile.huntTargetPadIndex = null;
        g.crocodile.huntTimer = 0;
        g.crocodile.huntEscapeTriggered = false;
        g.crocodile.grumpTimer = 0;
        g.crocodile.petalOnNose = false;
        g.crocodile.lastHuntedHamsterId = '';
        g.crocodile.escapeCount = 0;
    };

    const syncRoster = (names: string[]) => {
        const g = gameRef.current;
        g.students = names.map((n, i) => createHamsterFromName(n, i));
        resetRoundEntities();
        arrangeHamstersInBoat(true);
    };

    useEffect(() => {
        if (gameRef.current.state === 'IDLE' || gameRef.current.state === 'READY') {
            syncRoster(students);
        }
    }, [students]);

    useImperativeHandle(ref, () => ({
        prepareRound: (roster: string[], targetsToPick: string[], durationSec: number) => {
            const g = gameRef.current;
            soundRef.current.stopTropicalMusic();
            syncRoster(roster);
            g.targetsToEliminate = targetsToPick;
            g.roundDuration = Math.max(4, durationSec);
            g.phaseTimer = 0;
            g.quoteTimer = 1.1;
            g.slowMoFactor = 1.0;
            g.boatSpeed = 0.25;
            g.state = 'READY';
            g.activeBanner = '';
            g.lastReportedSec = Math.ceil(g.roundDuration);

            onStateChangeRef.current?.({
                phase: 'COCONUT_READY',
                msg: '',
                eliminatedThisRound: [],
                activeCount: roster.length,
                chaseSecondsLeft: Math.ceil(g.roundDuration),
                cameraMode: g.cameraMode,
                isMusicPlaying: false
            });
        },
        beginSpin: () => {
            const g = gameRef.current;
            if (g.state !== 'READY' && g.state !== 'IDLE') return;
            resetRoundEntities();
            g.phaseTimer = 0;
            g.quoteTimer = 1.1;
            g.slowMoFactor = 1.0;
            g.state = 'SLOW_SPIN';
            g.activeBanner = '🚣 HOLD ON! LAND ON A WATER LILY TO STAY SAFE! 🪷';
            g.bannerExpiry = performance.now() + 2400;
            g.lastReportedSec = Math.ceil(g.roundDuration);

            soundRef.current.init();
            soundRef.current.playPop(580);
            soundRef.current.playPaddleSplash(0.8);
            soundRef.current.startTropicalMusic();

            onStateChangeRef.current?.({
                phase: 'SLOW_SPIN',
                msg: '🚣 HOLD ON! LAND ON A WATER LILY TO STAY SAFE! 🪷',
                eliminatedThisRound: [],
                activeCount: g.students.filter(s => !s.eliminated).length,
                chaseSecondsLeft: Math.ceil(g.roundDuration),
                cameraMode: g.cameraMode,
                isMusicPlaying: true
            });
        },
        startRound: (roster: string[], targetsToPick: string[], durationSec: number) => {
            const g = gameRef.current;
            syncRoster(roster);
            g.targetsToEliminate = targetsToPick;
            g.roundDuration = Math.max(4, durationSec);
            g.phaseTimer = 0;
            g.quoteTimer = 1.1;
            g.slowMoFactor = 1.0;
            g.state = 'SLOW_SPIN';
            g.activeBanner = '🚣 HOLD ON! LAND ON A WATER LILY TO STAY SAFE! 🪷';
            g.bannerExpiry = performance.now() + 2400;
            g.lastReportedSec = Math.ceil(g.roundDuration);

            soundRef.current.init();
            soundRef.current.playPop(580);
            soundRef.current.startTropicalMusic();

            onStateChangeRef.current?.({
                phase: 'SLOW_SPIN',
                msg: '🚣 HOLD ON! LAND ON A WATER LILY TO STAY SAFE! 🪷',
                eliminatedThisRound: [],
                activeCount: roster.length,
                chaseSecondsLeft: Math.ceil(g.roundDuration),
                cameraMode: g.cameraMode,
                isMusicPlaying: true
            });
        },
        resetToIdle: (roster: string[]) => {
            const g = gameRef.current;
            soundRef.current.stopTropicalMusic();
            g.state = 'IDLE';
            g.slowMoFactor = 1.0;
            g.boatSpeed = 0.28;
            g.activeBanner = '';
            syncRoster(roster);
        },
        cycleCameraMode: () => {
            const g = gameRef.current;
            const modes: ('side' | 'dynamic' | 'high')[] = ['side', 'dynamic', 'high'];
            const next = modes[(modes.indexOf(g.cameraMode) + 1) % modes.length];
            g.cameraMode = next;
            soundRef.current.playPop(640);
            return next;
        },
        getHamsterAvatar: (name: string) => {
            const offscreen = document.createElement('canvas');
            offscreen.width = 160;
            offscreen.height = 160;
            const oCtx = offscreen.getContext('2d');
            if (!oCtx) return '';

            const seed = hashString(name);
            const palette = FUR_PALETTES[seed % FUR_PALETTES.length];
            const vest = VEST_COLORS[seed % VEST_COLORS.length];
            const accessory = ACCESSORIES[seed % ACCESSORIES.length];

            // Tropical lagoon circle backdrop
            const bgGrad = oCtx.createRadialGradient(80, 80, 15, 80, 80, 80);
            bgGrad.addColorStop(0, '#48CAE4');
            bgGrad.addColorStop(1, '#0077B6');
            oCtx.fillStyle = bgGrad;
            oCtx.fillRect(0, 0, 160, 160);

            // Inner tube
            const tubeColor = ['#FF595E', '#FFCA3A', '#8AC926', '#1982C4', '#F72585', '#FF924C'][seed % 6];
            oCtx.fillStyle = tubeColor;
            oCtx.strokeStyle = '#3A1F0D';
            oCtx.lineWidth = 4;
            oCtx.beginPath();
            oCtx.ellipse(80, 122, 52, 22, 0, 0, Math.PI * 2);
            oCtx.fill();
            oCtx.stroke();

            drawHamsterCharacter(
                oCtx,
                80,
                90,
                40,
                {
                    name,
                    palette,
                    vest,
                    accessory,
                    expression: 'shocked',
                    wobbleAngle: 0
                },
                1.0,
                false
            );
            return offscreen.toDataURL('image/png');
        }
    }));

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let animId = 0;
        let lastFrameTime = performance.now();

        const handleResize = () => {
            if (!canvas) return;
            const parent = canvas.parentElement;
            const w = parent ? parent.clientWidth : window.innerWidth;
            const h = parent ? parent.clientHeight : window.innerHeight;
            const dpr = window.devicePixelRatio || 1;
            canvas.width = w * dpr;
            canvas.height = h * dpr;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };

        handleResize();
        window.addEventListener('resize', handleResize);

        const projectBoatPoint = (lx: number, ly: number, lz: number, boatCenterX: number, boatCenterY: number) => {
            const g = gameRef.current;
            const cosA = Math.cos(g.boatAngle);
            const sinA = Math.sin(g.boatAngle);
            const rx = lx * cosA - ly * sinA;
            const ry = lx * sinA + ly * cosA;
            const rz = lz;

            const cosRoll = Math.cos(g.boatTiltRoll);
            const sinRoll = Math.sin(g.boatTiltRoll);
            const x1 = rx * cosRoll - rz * sinRoll;
            const z1 = rx * sinRoll + rz * cosRoll;
            const y1 = ry;

            const cosPitch = Math.cos(g.boatTiltPitch);
            const sinPitch = Math.sin(g.boatTiltPitch);
            const y2 = y1 * cosPitch - z1 * sinPitch;
            const z2 = y1 * sinPitch + z1 * cosPitch;
            const x2 = x1;

            const sinCam = Math.sin(g.cameraPitch);
            const cosCam = Math.cos(g.cameraPitch);

            return {
                x: boatCenterX + x2,
                y: boatCenterY + y2 * sinCam - z2 * cosCam,
                depth: y2 * cosCam + z2 * sinCam,
                worldX: x2,
                worldY: y2,
                worldZ: z2
            };
        };

        const spawnWaterSplash = (x: number, y: number) => {
            const g = gameRef.current;
            const colors = ['#FFFFFF', '#CAF0F8', '#90E0EF', '#48CAE4'];
            for (let i = 0; i < 36; i++) {
                const ang = Math.random() * Math.PI * 2;
                const spd = 40 + Math.random() * 190;
                g.particles.push({
                    x,
                    y,
                    vx: Math.cos(ang) * spd,
                    vy: Math.sin(ang) * spd - 90,
                    gravity: 340,
                    size: 4 + Math.random() * 7,
                    color: colors[i % colors.length],
                    life: 0.6 + Math.random() * 0.5,
                    maxLife: 1.1,
                    shape: 'circle'
                });
            }
        };

        const spawnSaveSparkles = (x: number, y: number, isWaterBounce = false) => {
            const g = gameRef.current;
            const colors = isWaterBounce
                ? ['#FFFFFF', '#FFD166', '#06D6A0', '#90E0EF']
                : ['#FFD166', '#06D6A0', '#FFFFFF', '#FF9F1C'];
            const count = isWaterBounce ? 28 : 22;
            for (let i = 0; i < count; i++) {
                const ang = (i / count) * Math.PI * 2 + Math.random() * 0.25;
                const spd = 45 + Math.random() * 145;
                g.particles.push({
                    x,
                    y,
                    vx: Math.cos(ang) * spd,
                    vy: Math.sin(ang) * spd - (isWaterBounce ? 95 : 65),
                    gravity: 220,
                    size: 4 + Math.random() * 5.5,
                    color: colors[i % colors.length],
                    life: 0.45 + Math.random() * 0.35,
                    maxLife: 0.8,
                    shape: 'circle'
                });
            }
        };

        // Unified boat scaling & smooth camera auto-framing engine
        const computeTargetBoatScale = (activeCount: number): number => {
            const extra = Math.max(0, activeCount - 10);
            return 1 + Math.min(0.92, Math.sqrt(extra) * 0.12 + extra * 0.0045);
        };

        const computeAutoFramingTargets = (
            w: number,
            h: number,
            activeCount: number,
            eliminatedCount: number,
            cameraPitch: number
        ) => {
            const isNarrow = w < 640;
            const baseRadius = Math.min(w, h) * (isNarrow ? 0.35 : 0.32);
            const targetBoatScale = computeTargetBoatScale(activeCount);
            const targetElimMargin = eliminatedCount > 0 ? 1 : 0;

            const safeTop = Math.max(76, h * (isNarrow ? 0.12 : 0.115));
            const safeBottom = h - Math.max(84, h * (isNarrow ? 0.125 : 0.12));
            const safeLeft = Math.max(20, w * 0.03);
            const safeRight = w - safeLeft;
            const safeW = Math.max(180, safeRight - safeLeft);
            const safeH = Math.max(180, safeBottom - safeTop);

            const scaleProgress = Math.max(0, Math.min(1, (targetBoatScale - 1) / 0.92));
            const rawBoatRadius = baseRadius * targetBoatScale;
            const rawBowlDepth = rawBoatRadius * (0.48 - 0.10 * scaleProgress);
            const sinCam = Math.sin(cameraPitch);

            const floatBaseRatio = activeCount > 28 ? 1.26 : activeCount > 16 ? 1.35 : 1.46;
            const boatHalfX = rawBoatRadius * 1.15 + 22;
            const elimHalfX = rawBoatRadius * (floatBaseRatio + 0.06) + 32;
            const reqHalfX = boatHalfX + (elimHalfX - boatHalfX) * targetElimMargin;

            const baseTopHalfY = rawBoatRadius * sinCam * 0.96 + 52;
            const baseBotHalfY = rawBoatRadius * sinCam * 1.0 + rawBowlDepth * 0.45 + 22;
            const elimVertHalfY = rawBoatRadius * (floatBaseRatio + 0.03) * sinCam + 38;

            const topHalfY = baseTopHalfY + Math.max(0, elimVertHalfY - baseTopHalfY) * targetElimMargin;
            const botHalfY = baseBotHalfY + Math.max(0, elimVertHalfY - baseBotHalfY) * targetElimMargin;

            const fitX = (safeW * 0.5) / Math.max(1, reqHalfX);
            const fitY = safeH / Math.max(1, topHalfY + botHalfY);
            const targetCameraScale = Math.max(0.46, Math.min(1.0, fitX, fitY));

            return {
                baseRadius,
                targetBoatScale,
                targetCameraScale,
                targetElimMargin,
                safeTop,
                safeBottom,
                safeLeft,
                safeRight
            };
        };

        const getBoatLayoutMetrics = (w: number, h: number): BoatLayoutMetrics => {
            const g = gameRef.current;
            const activeCount = g.students.filter(s => !s.eliminated).length;
            const isNarrow = w < 640;
            const baseRadius = Math.min(w, h) * (isNarrow ? 0.35 : 0.32);

            const safeTop = Math.max(66, h * (isNarrow ? 0.10 : 0.095));
            const safeBottom = h - Math.max(76, h * (isNarrow ? 0.115 : 0.105));
            const safeLeft = Math.max(18, w * 0.025);
            const safeRight = w - safeLeft;
            const safeH = Math.max(180, safeBottom - safeTop);

            const boatScale = g.currentBoatScale;
            const cameraScale = g.currentCameraScale;
            const scaleProgress = Math.max(0, Math.min(1, (boatScale - 1) / 0.92));

            const boatRadius = baseRadius * boatScale * cameraScale;
            const bowlDepth = boatRadius * (0.48 - 0.10 * scaleProgress);
            const usableRadius = boatRadius * (0.86 + 0.03 * scaleProgress);

            const sinCam = Math.sin(g.cameraPitch);
            const floatBaseRatio = activeCount > 28 ? 1.26 : activeCount > 16 ? 1.35 : 1.46;
            const elimFactor = g.currentEliminatedMargin;
            const baseTopHalfY = boatRadius * sinCam * 0.96 + 44;
            const baseBotHalfY = boatRadius * sinCam * 1.0 + bowlDepth * 0.45 + 22;
            const elimVertHalfY = boatRadius * (floatBaseRatio + 0.03) * sinCam + 36;
            const topHalfY = baseTopHalfY + Math.max(0, elimVertHalfY - baseTopHalfY) * elimFactor;
            const botHalfY = baseBotHalfY + Math.max(0, elimVertHalfY - baseBotHalfY) * elimFactor;

            const cx = w / 2;
            const cy = safeTop + safeH * (topHalfY / Math.max(1, topHalfY + botHalfY));

            // Bigger, chunkier hamsters so every character & funny expression reads clearly from across the classroom
            const viewportScale = Math.max(0.78, Math.min(1.28, Math.min(w, h) / 680));
            const smoothDensity = 1 / (1 + Math.pow(Math.max(0, activeCount - 8) / 26, 0.82));
            const rawHam = (15.5 + 19.5 * smoothDensity) * viewportScale;
            const hamRadius = Math.max(16, Math.min(35, rawHam));
            const captainRadius = Math.max(24, Math.min(40, Math.max(hamRadius * 1.2 + 3.5, boatRadius * 0.125)));

            // Structural hull richness scales up smoothly with boat size (multiples of 4 keep RIM_COLORS symmetrical)
            const hullSegments =
                boatScale >= 1.62 ? 36 :
                boatScale >= 1.36 ? 32 :
                boatScale >= 1.16 ? 28 :
                24;
            const radialRibs =
                boatScale >= 1.56 ? 24 :
                boatScale >= 1.24 ? 20 :
                16;
            const weaveRings =
                boatScale >= 1.52
                    ? [0.18, 0.34, 0.50, 0.66, 0.80, 0.91]
                    : boatScale >= 1.22
                        ? [0.21, 0.40, 0.58, 0.74, 0.88]
                        : [0.25, 0.46, 0.66, 0.85];
            const benchOffsets =
                boatScale >= 1.58
                    ? [-0.54, -0.18, 0.18, 0.52]
                    : boatScale >= 1.26
                        ? [-0.43, 0.0, 0.41]
                        : [-0.28, 0.26];

            const tagTier =
                activeCount <= 16
                    ? { fontSize: 15, boxH: 25, paddingX: 11, maxChars: 22, maxWidth: 235 }
                    : activeCount <= 30
                        ? { fontSize: 13.5, boxH: 23, paddingX: 9.5, maxChars: 18, maxWidth: 205 }
                        : activeCount <= 48
                            ? { fontSize: 12, boxH: 21, paddingX: 8.5, maxChars: 15, maxWidth: 170 }
                            : { fontSize: 11, boxH: 19.5, paddingX: 7.5, maxChars: 12, maxWidth: 140 };

            return {
                cx,
                cy,
                baseRadius,
                boatScale,
                cameraScale,
                boatRadius,
                bowlDepth,
                usableRadius,
                hamRadius,
                captainRadius,
                hullSegments,
                radialRibs,
                weaveRings,
                benchOffsets,
                floatBaseRatio,
                floatStepPx: Math.max(18, 30 * cameraScale),
                safeTop,
                safeBottom,
                safeLeft,
                safeRight,
                tagTier
            };
        };

        const getLotusPadScreenPos = (
            pad: LotusPadState,
            idx: number,
            w: number,
            h: number,
            time: number,
            layout?: BoatLayoutMetrics
        ) => {
            const horizonY = Math.max(130, h * 0.25);
            const pr = pad.r * (w < 640 ? 0.88 : 1.15);
            let px = pad.xRatio * w + Math.sin(time * 1.15 + idx * 1.4) * 5;
            let py = pad.yRatio * h + Math.cos(time * 1.45 + idx * 1.2) * 3.5;

            if (layout) {
                const g = gameRef.current;
                const sinCam = Math.sin(g.cameraPitch);
                const rx = layout.boatRadius * 1.14 + pr * 0.9;
                const ry = layout.boatRadius * sinCam * 1.14 + layout.bowlDepth * 0.28 + pr * 0.65;
                const dx = px - layout.cx;
                const dy = py - layout.cy;
                const normDist = Math.hypot(dx / Math.max(1, rx), dy / Math.max(1, ry));
                if (normDist < 1.0 && normDist > 0.001) {
                    const push = 1.02 / normDist;
                    px = layout.cx + dx * push;
                    py = layout.cy + dy * push;
                }
                px = Math.max(layout.safeLeft + pr + 4, Math.min(layout.safeRight - pr - 4, px));
                py = Math.max(horizonY + pr + 18, Math.min(h - pr - 16, py));
            }
            return { x: px, y: py, r: pr };
        };

        const pickCrocCatchSpot = (w: number, h: number, layout: BoatLayoutMetrics, time: number) => {
            const g = gameRef.current;
            const sinCam = Math.sin(g.cameraPitch);
            const preferredSide = g.crocodile.x >= layout.cx ? 1 : -1;
            const bx = layout.cx;
            const by = layout.cy + layout.bowlDepth * 0.16;
            const exRx = layout.boatRadius * 1.15 + 52;
            const exRy = layout.boatRadius * sinCam * 1.15 + layout.bowlDepth * 0.45 + 46;

            const candidateSpots = [
                {
                    x: bx + preferredSide * exRx,
                    y: Math.min(h - 62, by + exRy * 0.52)
                },
                {
                    x: bx - preferredSide * exRx,
                    y: Math.min(h - 62, by + exRy * 0.52)
                },
                {
                    x: bx + preferredSide * exRx * 0.65,
                    y: Math.min(h - 56, by + exRy * 0.92)
                },
                {
                    x: bx,
                    y: Math.min(h - 54, by + exRy * 1.06)
                }
            ];

            let bestSpot = candidateSpots[0];
            let bestClearance = -Infinity;

            candidateSpots.forEach(spot => {
                let cx = Math.max(layout.safeLeft + 74, Math.min(layout.safeRight - 74, spot.x));
                let cy = Math.max(h * 0.36, Math.min(h - 54, spot.y));
                // Push outside boat exclusion ellipse if viewport clamping brought it near the hull
                const u = (cx - bx) / Math.max(1, exRx);
                const v = (cy - by) / Math.max(1, exRy);
                const d = Math.hypot(u, v);
                if (d < 1.02 && d > 0.001) {
                    cx = Math.max(layout.safeLeft + 74, Math.min(layout.safeRight - 74, bx + (u / d) * exRx * 1.04));
                    cy = Math.max(h * 0.36, Math.min(h - 54, by + (v / d) * exRy * 1.04));
                }
                let minPadDist = Infinity;
                g.lotusPads.forEach((pad, idx) => {
                    const pos = getLotusPadScreenPos(pad, idx, w, h, time, layout);
                    minPadDist = Math.min(minPadDist, Math.hypot(cx - pos.x, cy - pos.y) - pos.r);
                });
                const boatClearance = Math.hypot((cx - bx) / Math.max(1, exRx), (cy - by) / Math.max(1, exRy)) >= 1.0 ? 200 : -400;
                const score = minPadDist + boatClearance;
                if (score > bestClearance) {
                    bestClearance = score;
                    bestSpot = { x: cx, y: cy };
                }
            });

            return bestSpot;
        };

        const startLilySafeFlight = (
            w: number,
            h: number,
            time: number,
            isClimaxFlight = false,
            allowTarget = false,
            preferTarget = false,
            excludeId?: string,
            preferredPadIndex?: number
        ) => {
            const g = gameRef.current;
            const targetSet = new Set(g.targetsToEliminate);
            const inFlightIds = new Set([
                ...g.lilyFlights.map(f => f.hamster.id),
                ...g.escapeJumps.map(e => e.hamster.id)
            ]);
            const targetedPadIndices = new Set([
                ...g.lilyFlights.map(f => f.padIndex),
                ...g.escapeJumps.filter(e => e.targetPadIndex !== null).map(e => e.targetPadIndex as number)
            ]);

            let candidates = g.students.filter(
                s =>
                    !s.eliminated &&
                    s.onLilyPadIndex === null &&
                    !inFlightIds.has(s.id) &&
                    s.id !== excludeId &&
                    (allowTarget || !targetSet.has(s.name))
            );
            if (candidates.length === 0) return false;

            if (preferTarget) {
                const targetCandidates = candidates.filter(s => targetSet.has(s.name));
                if (targetCandidates.length > 0) {
                    candidates = targetCandidates;
                }
            } else {
                // Prefer fresh characters who haven't just hopped back into the boat so new players jump out!
                const freshCandidates = candidates.filter(s => !g.recentReturnedIds.has(s.id));
                if (freshCandidates.length > 0) {
                    candidates = freshCandidates;
                }
            }

            const freePadIndices = g.lotusPads
                .map((pad, idx) => ({ pad, idx }))
                .filter(({ pad, idx }) => pad.occupantId === null && !targetedPadIndices.has(idx))
                .map(({ idx }) => idx);
            // In >10s Crocodile Hunt, reserve pads for target victims still on the boat + at least 1 free pad for escapes
            const isExtended = g.roundDuration > 10;
            const remainingTargetsOnBoat = isExtended
                ? g.students.filter(s => !s.eliminated && targetSet.has(s.name) && s.onLilyPadIndex === null && !inFlightIds.has(s.id)).length
                : 0;
            if (isExtended) {
                if (preferTarget || preferredPadIndex !== undefined) {
                    if (freePadIndices.length < 1) return false;
                } else {
                    const reserveForTargetsAndEscapes = Math.max(2, remainingTargetsOnBoat + 1);
                    if (freePadIndices.length <= reserveForTargetsAndEscapes) return false;
                }
            } else if (freePadIndices.length === 0) {
                return false;
            }

            const chosen = candidates[Math.floor(Math.random() * candidates.length)];
            const layout = getBoatLayoutMetrics(w, h);
            const { cx, cy, boatRadius, usableRadius } = layout;

            const lx = (g.state === 'CHAOS_SPIN' ? chosen.curX : chosen.seatX) * usableRadius;
            const ly = (g.state === 'CHAOS_SPIN' ? chosen.curY : chosen.seatY) * usableRadius;
            const startProj = projectBoatPoint(lx, ly, -boatRadius * 0.06, cx, cy);

            // Pick preferred vacated pad if available, otherwise pick a water lily naturally outward from the hamster
            let bestPadIdx = freePadIndices[0];
            if (preferredPadIndex !== undefined && freePadIndices.includes(preferredPadIndex)) {
                bestPadIdx = preferredPadIndex;
            } else {
                let bestScore = Infinity;
                freePadIndices.forEach(padIdx => {
                    const pos = getLotusPadScreenPos(g.lotusPads[padIdx], padIdx, w, h, time, layout);
                    const dist = Math.hypot(pos.x - startProj.x, pos.y - startProj.y);
                    const jitter = Math.random() * 85;
                    if (dist + jitter < bestScore) {
                        bestScore = dist + jitter;
                        bestPadIdx = padIdx;
                    }
                });
            }

            const padPos = getLotusPadScreenPos(g.lotusPads[bestPadIdx], bestPadIdx, w, h, time, layout);

            g.lilyFlights.push({
                hamster: chosen,
                padIndex: bestPadIdx,
                startX: startProj.x,
                startY: startProj.y,
                targetX: padPos.x,
                targetY: padPos.y,
                t: 0,
                duration: isClimaxFlight ? 1.12 : (isExtended ? 0.80 : 0.96),
                isClimaxFlight,
                trail: [{ x: startProj.x, y: startProj.y }]
            });

            const flyLabel = `😱 WHOA!! ${chosen.name.toUpperCase()} JUMPED OUT TO A WATER LILY! 🪷`;
            g.activeBanner = flyLabel;
            g.bannerExpiry = performance.now() + 1700;
            soundRef.current.playFakeoutWhistle();

            const remSec = Math.max(0, Math.ceil(g.roundDuration - g.phaseTimer));
            onStateChangeRef.current?.({
                phase: g.state,
                msg: flyLabel,
                eliminatedThisRound: [],
                activeCount: g.students.filter(s => !s.eliminated).length,
                chaseSecondsLeft: remSec,
                cameraMode: g.cameraMode
            });
            return true;
        };

        // Exciting mid-round swap: a character on a water lily jumps BACK INTO THE BOAT while a fresh character jumps OUT!
        const triggerBoatReturnAndSwap = (
            w: number,
            h: number,
            time: number,
            specificHamster?: HamsterStudent,
            specificPadIdx?: number
        ): boolean => {
            const g = gameRef.current;
            const layout = getBoatLayoutMetrics(w, h);
            const targetSet = new Set(g.targetsToEliminate);
            const isExtended = g.roundDuration > 10;
            const timeLeft = g.roundDuration - g.phaseTimer;
            const inFlightIds = new Set([
                ...g.lilyFlights.map(f => f.hamster.id),
                ...g.escapeJumps.map(e => e.hamster.id)
            ]);

            // Ensure there is a different character sitting inside the boat ready to jump out!
            const boatCandidates = g.students.filter(
                s =>
                    !s.eliminated &&
                    s.onLilyPadIndex === null &&
                    !inFlightIds.has(s.id) &&
                    (!specificHamster || s.id !== specificHamster.id) &&
                    (isExtended || !targetSet.has(s.name))
            );
            if (boatCandidates.length === 0) return false;

            let returningHam = specificHamster || null;
            let fromPadIndex = specificPadIdx !== undefined ? specificPadIdx : -1;

            if (!returningHam) {
                const lilyCandidates = g.students.filter(s => {
                    if (s.eliminated || s.onLilyPadIndex === null || inFlightIds.has(s.id)) return false;
                    // Don't pull away a hamster actively being lunged at by the crocodile
                    if (g.crocodile.phase === 'LILY_LUNGE' && g.crocodile.huntTargetPadIndex === s.onLilyPadIndex) return false;
                    // In the last 3.6s of >10s mode, keep final targets out on lilies for the crocodile bite
                    if (isExtended && timeLeft < 3.6 && targetSet.has(s.name)) return false;
                    return true;
                });
                if (lilyCandidates.length === 0) return false;
                // Prefer hamsters who have been out on a lily the longest
                lilyCandidates.sort((a, b) => a.lilyLandTime - b.lilyLandTime);
                const pickPool = lilyCandidates.slice(0, Math.min(3, lilyCandidates.length));
                returningHam = pickPool[Math.floor(Math.random() * pickPool.length)];
                fromPadIndex = returningHam.onLilyPadIndex as number;
            }

            if (fromPadIndex < 0 || !g.lotusPads[fromPadIndex]) return false;
            const fromPad = g.lotusPads[fromPadIndex];
            const fromPos = getLotusPadScreenPos(fromPad, fromPadIndex, w, h, time, layout);

            // Vacate lily pad with a crisp bounce & splash ripple
            fromPad.occupantId = null;
            fromPad.bounce = 1.12;
            fromPad.bounceVel = -8.2;
            fromPad.ripple = 1.0;
            returningHam.onLilyPadIndex = null;
            g.recentReturnedIds.add(returningHam.id);

            // Clear crocodile target if it was stalking the pad that just emptied
            if (g.crocodile.huntTargetPadIndex === fromPadIndex && g.crocodile.phase === 'LILY_STALK') {
                g.crocodile.huntTargetPadIndex = null;
                g.crocodile.phase = 'LILY_ROAM';
                g.crocodile.huntTimer = 0;
            }

            const seatProj = projectBoatPoint(
                returningHam.seatX * layout.usableRadius,
                returningHam.seatY * layout.usableRadius,
                -layout.bowlDepth * 0.12,
                layout.cx,
                layout.cy
            );
            const returnQuote = BOAT_RETURN_QUOTES[Math.floor(Math.random() * BOAT_RETURN_QUOTES.length)];

            g.escapeJumps.push({
                hamster: returningHam,
                startX: fromPos.x,
                startY: fromPos.y - 10,
                targetPadIndex: null,
                returnToBoat: true,
                targetX: seatProj.x,
                targetY: seatProj.y,
                t: 0,
                duration: 0.88,
                escapeQuote: returnQuote,
                trail: [{ x: fromPos.x, y: fromPos.y - 10 }]
            });

            spawnSaveSparkles(fromPos.x, fromPos.y - 8, true);
            soundRef.current.playBoingSave();

            // Immediately fling a NEW character out of the boat onto a water lily so they cross paths in mid-air!
            const anyTargetOnBoat = isExtended && boatCandidates.some(s => targetSet.has(s.name));
            const preferTargetOut = isExtended && anyTargetOnBoat && timeLeft < 5.2;
            const launchedReplacement = startLilySafeFlight(
                w,
                h,
                time,
                false,
                isExtended,
                preferTargetOut,
                returningHam.id,
                fromPadIndex
            );

            const swapMsg = launchedReplacement
                ? `🔄 ${returningHam.name.toUpperCase()} JUMPED BACK IN! A NEW PLAYER FLEW OUT!! 🪷`
                : `🚣 ${returningHam.name.toUpperCase()} HOPPED BACK INTO THE BOAT!! "${returnQuote}"`;
            g.activeBanner = swapMsg;
            g.bannerExpiry = performance.now() + 2100;
            const remSec = Math.max(0, Math.ceil(g.roundDuration - g.phaseTimer));
            onStateChangeRef.current?.({
                phase: g.state,
                msg: swapMsg,
                eliminatedThisRound: [],
                activeCount: g.students.filter(s => !s.eliminated).length,
                chaseSecondsLeft: remSec,
                cameraMode: g.cameraMode
            });
            return true;
        };

        const triggerLilyEscapeJump = (
            hamster: HamsterStudent,
            fromPadIndex: number,
            w: number,
            h: number,
            time: number,
            layout: BoatLayoutMetrics
        ) => {
            const g = gameRef.current;
            const targetSet = new Set(g.targetsToEliminate);
            const isExtended = g.roundDuration > 10;
            const timeLeft = g.roundDuration - g.phaseTimer;

            // ~45% of crocodile escapes dive straight BACK INTO THE BOAT and pop a fresh character out onto a lily!
            const canEscapeBackToBoat =
                !(isExtended && timeLeft < 3.4 && targetSet.has(hamster.name)) &&
                Math.random() < 0.48;
            if (canEscapeBackToBoat && triggerBoatReturnAndSwap(w, h, time, hamster, fromPadIndex)) {
                g.crocodile.escapeCount += 1;
                return;
            }

            const fromPad = g.lotusPads[fromPadIndex];
            const fromPos = fromPad
                ? getLotusPadScreenPos(fromPad, fromPadIndex, w, h, time, layout)
                : { x: g.crocodile.x, y: g.crocodile.y, r: 30 };

            if (fromPad) {
                fromPad.occupantId = null;
                fromPad.bounce = 1.1;
                fromPad.bounceVel = -8.5;
                fromPad.ripple = 1.0;
            }
            hamster.onLilyPadIndex = null;

            const targetedPadIndices = new Set([
                ...g.lilyFlights.map(f => f.padIndex),
                ...g.escapeJumps.filter(e => e.targetPadIndex !== null).map(e => e.targetPadIndex as number)
            ]);
            const freePadIndices = g.lotusPads
                .map((pad, idx) => ({ pad, idx }))
                .filter(({ pad, idx }) => idx !== fromPadIndex && pad.occupantId === null && !targetedPadIndices.has(idx))
                .map(({ idx }) => idx);

            let targetPadIndex: number;
            if (freePadIndices.length > 0) {
                // Sort free lily pads by distance from the crocodile/current pad and pick among the top 2 farthest
                const ranked = freePadIndices
                    .map(idx => {
                        const pos = getLotusPadScreenPos(g.lotusPads[idx], idx, w, h, time, layout);
                        return { idx, dist: Math.hypot(pos.x - fromPos.x, pos.y - fromPos.y) };
                    })
                    .sort((a, b) => b.dist - a.dist);
                const pickIdx = ranked.length > 1 && Math.random() < 0.35 ? 1 : 0;
                targetPadIndex = ranked[pickIdx].idx;
            } else {
                // Edge case if every pad is full: leap to the farthest OTHER water lily and swap pads with its occupant!
                const otherPads = g.lotusPads
                    .map((pad, idx) => ({ pad, idx }))
                    .filter(({ idx }) => idx !== fromPadIndex && !targetedPadIndices.has(idx))
                    .map(({ pad, idx }) => {
                        const pos = getLotusPadScreenPos(pad, idx, w, h, time, layout);
                        return { pad, idx, dist: Math.hypot(pos.x - fromPos.x, pos.y - fromPos.y) };
                    })
                    .sort((a, b) => b.dist - a.dist);

                const swapPick = otherPads[0] || { pad: g.lotusPads[(fromPadIndex + 1) % g.lotusPads.length], idx: (fromPadIndex + 1) % g.lotusPads.length };
                targetPadIndex = swapPick.idx;

                // Send the other pad's occupant hopping cleanly to the vacated water lily (musical lilies!)
                if (swapPick.pad.occupantId) {
                    const swapHam = g.students.find(s => s.id === swapPick.pad.occupantId);
                    if (swapHam) {
                        swapPick.pad.occupantId = null;
                        swapHam.onLilyPadIndex = null;
                        const swapStart = getLotusPadScreenPos(swapPick.pad, swapPick.idx, w, h, time, layout);
                        g.escapeJumps.push({
                            hamster: swapHam,
                            startX: swapStart.x,
                            startY: swapStart.y - 10,
                            targetPadIndex: fromPadIndex,
                            targetX: fromPos.x,
                            targetY: fromPos.y - 6,
                            t: 0,
                            duration: 0.96,
                            escapeQuote: 'SWAP PADS!! 🪷',
                            trail: [{ x: swapStart.x, y: swapStart.y - 10 }]
                        });
                    }
                }
            }

            const dest = getLotusPadScreenPos(g.lotusPads[targetPadIndex], targetPadIndex, w, h, time, layout);
            const targetX = dest.x;
            const targetY = dest.y - 6;

            const escapeQuote = ESCAPE_QUOTES[g.crocodile.escapeCount % ESCAPE_QUOTES.length];
            g.crocodile.escapeCount += 1;

            g.escapeJumps.push({
                hamster,
                startX: fromPos.x,
                startY: fromPos.y - 10,
                targetPadIndex,
                targetX,
                targetY,
                t: 0,
                duration: 0.92,
                escapeQuote,
                trail: [{ x: fromPos.x, y: fromPos.y - 10 }]
            });

            spawnSaveSparkles(fromPos.x, fromPos.y - 8, true);
            soundRef.current.playBoingSave();

            const escMsg = `💨 WHOA!! ${hamster.name.toUpperCase()} ESCAPED THE CROCODILE!! "${escapeQuote}"`;
            g.activeBanner = escMsg;
            g.bannerExpiry = performance.now() + 2100;
            const remSec = Math.max(0, Math.ceil(g.roundDuration - g.phaseTimer));
            onStateChangeRef.current?.({
                phase: g.state,
                msg: escMsg,
                eliminatedThisRound: [],
                activeCount: g.students.filter(s => !s.eliminated).length,
                chaseSecondsLeft: remSec,
                cameraMode: g.cameraMode
            });
        };

        const updateEscapeJumps = (dt: number, time: number, w: number, h: number) => {
            const g = gameRef.current;
            if (g.escapeJumps.length === 0) return;

            const layout = getBoatLayoutMetrics(w, h);
            for (let i = g.escapeJumps.length - 1; i >= 0; i--) {
                const ej = g.escapeJumps[i];
                ej.t += dt / ej.duration;

                if (ej.returnToBoat || ej.targetPadIndex === null) {
                    // Track the hamster's rotating seat inside the spinning basket boat!
                    const seatProj = projectBoatPoint(
                        ej.hamster.seatX * layout.usableRadius,
                        ej.hamster.seatY * layout.usableRadius,
                        -layout.bowlDepth * 0.12,
                        layout.cx,
                        layout.cy
                    );
                    ej.targetX = seatProj.x;
                    ej.targetY = seatProj.y;
                } else {
                    const pad = g.lotusPads[ej.targetPadIndex];
                    if (pad) {
                        const dest = getLotusPadScreenPos(pad, ej.targetPadIndex, w, h, time, layout);
                        ej.targetX = dest.x;
                        ej.targetY = dest.y - 6;
                    }
                }

                if (ej.t >= 1.0) {
                    if (ej.returnToBoat || ej.targetPadIndex === null) {
                        ej.hamster.onLilyPadIndex = null;
                        ej.hamster.curX = ej.hamster.seatX;
                        ej.hamster.curY = ej.hamster.seatY;
                        ej.hamster.expression = 'relieved_smug';
                        ej.hamster.relievedUntil = time + 2.5;
                        ej.hamster.speechBubble = ej.escapeQuote;
                        ej.hamster.speechExpiry = time + 2.3;
                        ej.hamster.wobbleAngle = 0;

                        spawnSaveSparkles(ej.targetX, ej.targetY, false);
                        soundRef.current.playPop(680);
                    } else {
                        let landIdx = ej.targetPadIndex;
                        if (!g.lotusPads[landIdx] || g.lotusPads[landIdx].occupantId !== null) {
                            const fallbackIdx = g.lotusPads.findIndex(p => p.occupantId === null);
                            if (fallbackIdx !== -1) landIdx = fallbackIdx;
                        }
                        const landPad = g.lotusPads[landIdx];
                        if (landPad) {
                            landPad.occupantId = ej.hamster.id;
                            landPad.bounce = 1.0;
                            landPad.bounceVel = -7.5;
                            landPad.ripple = 1.0;
                            ej.hamster.onLilyPadIndex = landIdx;
                            ej.hamster.lilyLandTime = time;
                        }
                        ej.hamster.expression = 'relieved_smug';
                        ej.hamster.relievedUntil = time + 2.6;
                        ej.hamster.speechBubble = ej.escapeQuote;
                        ej.hamster.speechExpiry = time + 2.4;
                        ej.hamster.wobbleAngle = 0;

                        spawnSaveSparkles(ej.targetX, ej.targetY, true);
                        soundRef.current.playLilyBounce();
                    }
                    g.escapeJumps.splice(i, 1);
                }
            }
        };

        const launchTargetVictims = (w: number, h: number, time: number) => {
            const g = gameRef.current;
            const active = g.students.filter(s => !s.eliminated);
            if (active.length === 0) return;

            // Settle any mid-air escape jumps cleanly (either back into the boat or onto their destination water lily)
            g.escapeJumps.forEach(ej => {
                if (ej.returnToBoat || ej.targetPadIndex === null) {
                    ej.hamster.onLilyPadIndex = null;
                    ej.hamster.curX = ej.hamster.seatX;
                    ej.hamster.curY = ej.hamster.seatY;
                } else {
                    let landIdx = ej.targetPadIndex;
                    if (!g.lotusPads[landIdx] || g.lotusPads[landIdx].occupantId !== null) {
                        const fallbackIdx = g.lotusPads.findIndex(p => p.occupantId === null);
                        if (fallbackIdx !== -1) landIdx = fallbackIdx;
                    }
                    const landPad = g.lotusPads[landIdx];
                    if (landPad) {
                        landPad.occupantId = ej.hamster.id;
                        ej.hamster.onLilyPadIndex = landIdx;
                        ej.hamster.lilyLandTime = time;
                    }
                }
                ej.hamster.expression = 'happy';
                ej.hamster.wobbleAngle = 0;
            });
            g.escapeJumps = [];

            const targetSet = new Set(g.targetsToEliminate);
            let victims = active.filter(s => targetSet.has(s.name));
            if (victims.length === 0) {
                const lilyRiders = active.filter(s => s.onLilyPadIndex !== null);
                const pool = lilyRiders.length > 0 ? lilyRiders : active;
                victims = [pool[Math.floor(Math.random() * pool.length)]];
            }

            const layout = getBoatLayoutMetrics(w, h);
            const { cx, cy, boatRadius, usableRadius } = layout;

            // If single target is currently on a water lily pad (Extended 20s+ Hunt finale!),
            // have the crocodile lunge right beneath their lily pad as their final panic jump fails!
            const primaryOnLily = victims.length === 1 && victims[0].onLilyPadIndex !== null;
            let catchSpot = pickCrocCatchSpot(w, h, layout, time);
            if (primaryOnLily && victims[0].onLilyPadIndex !== null) {
                const padIdx = victims[0].onLilyPadIndex;
                const padPos = getLotusPadScreenPos(g.lotusPads[padIdx], padIdx, w, h, time, layout);
                catchSpot = {
                    x: Math.max(layout.safeLeft + 76, Math.min(layout.safeRight - 76, padPos.x)),
                    y: Math.max(h * 0.36, Math.min(h - 60, padPos.y + 10))
                };
            }

            // Set crocodile to swim smoothly to the catch spot and open its jaws wide (10s quick-chomp mode)
            const croc = g.crocodile;
            croc.phase = 'SURFACING';
            croc.huntTargetPadIndex = null;
            croc.petalOnNose = false;
            croc.orbitDir = 0;
            croc.targetX = catchSpot.x;
            croc.targetY = catchSpot.y;
            croc.facingDir = catchSpot.x >= cx ? -1 : 1;
            croc.jawTarget = 1.0;
            croc.caughtHamsters = [];
            croc.chewTimer = 0;

            g.flyingHamsters = victims.map((victim, idx) => {
                let startX = cx;
                let startY = cy;
                let fromLilyPad = false;

                if (victim.onLilyPadIndex !== null) {
                    const prevPad = g.lotusPads[victim.onLilyPadIndex];
                    const padPos = prevPad
                        ? getLotusPadScreenPos(prevPad, victim.onLilyPadIndex, w, h, time, layout)
                        : { x: catchSpot.x, y: catchSpot.y - 10, r: 30 };
                    startX = padPos.x;
                    startY = padPos.y - 10;
                    fromLilyPad = true;
                    if (prevPad) {
                        prevPad.occupantId = null;
                        prevPad.bounce = 1.2;
                        prevPad.bounceVel = -9;
                        prevPad.ripple = 1.0;
                    }
                    victim.onLilyPadIndex = null;
                } else {
                    const lx = victim.curX * usableRadius;
                    const ly = victim.curY * usableRadius;
                    const startProj = projectBoatPoint(lx, ly, -boatRadius * 0.06, cx, cy);
                    startX = startProj.x;
                    startY = startProj.y;
                }

                return {
                    hamster: victim,
                    startX,
                    startY,
                    targetX: catchSpot.x,
                    targetY: catchSpot.y - 16,
                    t: 0,
                    delay: idx * 0.85,
                    splashed: false,
                    fromLilyPad,
                    trail: [{ x: startX, y: startY }]
                };
            });

            g.state = 'LAUNCHING';
            const label = victims.length === 1
                ? `🐊 WATCH OUT!! ${victims[0].name.toUpperCase()} IS FALLING INTO THE CROCODILE'S MOUTH!!`
                : `🐊 WATCH OUT!! ${victims.length} STUDENTS ARE HEADED FOR THE CROCODILE!!`;
            g.activeBanner = label;
            g.bannerExpiry = performance.now() + 2400;
            soundRef.current.playFallWhistle();
            soundRef.current.playCrocGrowl();

            onStateChangeRef.current?.({
                phase: 'LAUNCHING',
                msg: label,
                eliminatedThisRound: [],
                activeCount: active.length,
                chaseSecondsLeft: 0,
                cameraMode: g.cameraMode
            });
        };

        // Extended mode (>10s): Hamsters NEVER jump into the crocodile — the crocodile swims straight to the hamster and bites them!
        const startDirectCrocodileBite = (w: number, h: number, time: number) => {
            const g = gameRef.current;
            const active = g.students.filter(s => !s.eliminated);
            if (active.length === 0) return;

            // Settle any active mid-air escape jumps cleanly (back into boat or onto their destination water lily)
            g.escapeJumps.forEach(ej => {
                if (ej.returnToBoat || ej.targetPadIndex === null) {
                    ej.hamster.onLilyPadIndex = null;
                    ej.hamster.curX = ej.hamster.seatX;
                    ej.hamster.curY = ej.hamster.seatY;
                } else {
                    let landIdx = ej.targetPadIndex;
                    if (!g.lotusPads[landIdx] || g.lotusPads[landIdx].occupantId !== null) {
                        const fallbackIdx = g.lotusPads.findIndex(p => p.occupantId === null);
                        if (fallbackIdx !== -1) landIdx = fallbackIdx;
                    }
                    const landPad = g.lotusPads[landIdx];
                    if (landPad) {
                        landPad.occupantId = ej.hamster.id;
                        ej.hamster.onLilyPadIndex = landIdx;
                        ej.hamster.lilyLandTime = time;
                    }
                }
                ej.hamster.expression = 'happy';
                ej.hamster.wobbleAngle = 0;
            });
            g.escapeJumps = [];

            // Settle any in-flight lily flights cleanly onto their destination water lilies
            g.lilyFlights.forEach(lf => {
                const pad = g.lotusPads[lf.padIndex];
                if (pad && pad.occupantId === null) {
                    pad.occupantId = lf.hamster.id;
                    lf.hamster.onLilyPadIndex = lf.padIndex;
                    lf.hamster.lilyLandTime = time;
                }
            });
            g.lilyFlights = [];

            const targetSet = new Set(g.targetsToEliminate);
            let victims = active.filter(s => targetSet.has(s.name));
            if (victims.length === 0) {
                const lilyRiders = active.filter(s => s.onLilyPadIndex !== null);
                const pool = lilyRiders.length > 0 ? lilyRiders : active;
                victims = [pool[Math.floor(Math.random() * pool.length)]];
            }

            // Order multiple victims by distance from the crocodile so it hunts smoothly from nearest to next
            const layout = getBoatLayoutMetrics(w, h);
            const croc = g.crocodile;
            const getVictimPos = (v: HamsterStudent) => {
                if (v.onLilyPadIndex !== null && g.lotusPads[v.onLilyPadIndex]) {
                    return getLotusPadScreenPos(g.lotusPads[v.onLilyPadIndex], v.onLilyPadIndex, w, h, time, layout);
                }
                const proj = projectBoatPoint(v.curX * layout.usableRadius, v.curY * layout.usableRadius, -layout.boatRadius * 0.06, layout.cx, layout.cy);
                return { x: proj.x, y: proj.y, r: 30 };
            };
            victims.sort((a, b) => {
                const pa = getVictimPos(a);
                const pb = getVictimPos(b);
                return Math.hypot(pa.x - croc.x, pa.y - croc.y) - Math.hypot(pb.x - croc.x, pb.y - croc.y);
            });

            g.biteQueue = [...victims];
            g.biteEliminatedNames = [];
            g.flyingHamsters = [];
            g.state = 'CROCODILE_BITE';

            const firstVictim = g.biteQueue[0];
            g.biteTargetId = firstVictim.id;
            firstVictim.expression = 'terrified';
            firstVictim.speechBubble = "OH NO!! HE'S COMING!! 😱";
            firstVictim.speechExpiry = time + 3.2;

            croc.phase = 'FINAL_APPROACH';
            croc.huntTargetPadIndex = firstVictim.onLilyPadIndex;
            croc.huntTimer = 0;
            croc.biteTimer = 0;
            croc.chompHoldTimer = 0;
            croc.orbitDir = 0;
            croc.petalOnNose = false;
            croc.caughtHamsters = [];
            croc.chewTimer = 0;

            const label = `🐊 WATCH OUT!! THE CROCODILE IS SWIMMING RIGHT FOR ${firstVictim.name.toUpperCase()}!! 😱`;
            g.activeBanner = label;
            g.bannerExpiry = performance.now() + 2600;
            soundRef.current.playCrocGrowl();
            soundRef.current.playSqueak();

            onStateChangeRef.current?.({
                phase: 'CROCODILE_BITE',
                msg: label,
                eliminatedThisRound: [],
                activeCount: active.length,
                chaseSecondsLeft: 0,
                cameraMode: g.cameraMode
            });
        };

        const updateLilyFlights = (dt: number, time: number, w: number, h: number) => {
            const g = gameRef.current;
            if (g.lilyFlights.length === 0) return;

            const layout = getBoatLayoutMetrics(w, h);
            let triggerLaunchAfterClimax = false;

            for (let i = g.lilyFlights.length - 1; i >= 0; i--) {
                const lf = g.lilyFlights[i];
                lf.t += dt / lf.duration;

                const pad = g.lotusPads[lf.padIndex];
                if (pad) {
                    const livePad = getLotusPadScreenPos(pad, lf.padIndex, w, h, time, layout);
                    lf.targetX = livePad.x;
                    lf.targetY = livePad.y - 4;
                }

                if (lf.t >= 1.0) {
                    if (pad) {
                        pad.occupantId = lf.hamster.id;
                        pad.bounce = 1.0;
                        pad.bounceVel = -7.5;
                        pad.ripple = 1.0;
                    }
                    lf.hamster.onLilyPadIndex = lf.padIndex;
                    lf.hamster.lilyLandTime = time;
                    lf.hamster.expression = 'happy';
                    lf.hamster.wobbleAngle = 0;

                    spawnSaveSparkles(lf.targetX, lf.targetY, true);
                    soundRef.current.playLilyBounce();

                    const saveMsg = `🪷 SAFE ON THE WATER LILY!! ${lf.hamster.name.toUpperCase()} LANDED! ✨`;
                    g.activeBanner = saveMsg;
                    g.bannerExpiry = performance.now() + 1700;

                    const remSec = Math.max(0, Math.ceil(g.roundDuration - g.phaseTimer));
                    onStateChangeRef.current?.({
                        phase: g.state,
                        msg: saveMsg,
                        eliminatedThisRound: [],
                        activeCount: g.students.filter(s => !s.eliminated).length,
                        chaseSecondsLeft: remSec,
                        cameraMode: g.cameraMode
                    });

                    const wasClimax = lf.isClimaxFlight;
                    g.lilyFlights.splice(i, 1);
                    if (wasClimax) {
                        triggerLaunchAfterClimax = true;
                    }
                }
            }

            if (triggerLaunchAfterClimax && g.lilyFlights.length === 0) {
                launchTargetVictims(w, h, time);
            }
        };

        const getCrocPatrolOrbit = (layout: BoatLayoutMetrics, sinCam: number, w: number, h: number) => {
            const horizonY = Math.max(130, h * 0.25);
            const minX = layout.safeLeft + 44;
            const maxX = layout.safeRight - 44;
            const minY = horizonY + 18;
            const maxY = h - 36;

            const bx = layout.cx;
            const desiredRx = layout.boatRadius * 1.24 + 34;
            const maxAllowedRx = Math.max(70, Math.min(bx - minX, maxX - bx));
            const orbitRx = Math.min(desiredRx, maxAllowedRx);

            const hullBottomY = layout.cy + layout.boatRadius * sinCam + layout.bowlDepth * 0.40;
            const bottomY = Math.min(maxY, Math.max(hullBottomY + 28, layout.cy + 90));

            const hullTopY = layout.cy - layout.boatRadius * sinCam * 0.95;
            const topY = Math.max(minY, Math.min(hullTopY - 14, layout.cy - 75));

            const orbitCy = (topY + bottomY) * 0.5;
            const orbitRy = Math.max(60, (bottomY - topY) * 0.5);

            return { bx, by: orbitCy, orbitRx, orbitRy, topY, bottomY, minX, maxX, minY, maxY };
        };

        const getBoatExclusionEllipse = (layout: BoatLayoutMetrics, sinCam: number, w?: number, h?: number) => {
            const bx = layout.cx;
            const by = layout.cy + layout.bowlDepth * 0.10;
            let rx = layout.boatRadius * 1.07 + 20;
            let ry = layout.boatRadius * sinCam * 1.03 + layout.bowlDepth * 0.36 + 16;

            // Always guarantee an open navigable water channel around the sides and bottom of the boat
            if (w !== undefined) {
                const maxRx = Math.max(60, Math.min(bx - (layout.safeLeft + 56), (layout.safeRight - 56) - bx));
                rx = Math.min(rx, maxRx);
            }
            if (h !== undefined) {
                const maxBottomRy = Math.max(50, (h - 32) - by - 28);
                ry = Math.min(ry, maxBottomRy);
            }
            return { bx, by, rx, ry };
        };

        const clampPointOutsideBoat = (
            px: number,
            py: number,
            layout: BoatLayoutMetrics,
            sinCam: number,
            w: number,
            h: number,
            padScale = 1.04
        ) => {
            const horizonY = Math.max(130, h * 0.25);
            const minX = layout.safeLeft + 36;
            const maxX = layout.safeRight - 36;
            const minY = horizonY + 14;
            const maxY = h - 30;

            let x = Math.max(minX, Math.min(maxX, px));
            let y = Math.max(minY, Math.min(maxY, py));

            const { bx, by, rx, ry } = getBoatExclusionEllipse(layout, sinCam, w, h);
            const safeRx = Math.max(1, rx);
            const safeRy = Math.max(1, ry);

            // When swimming behind the upper half of the boat, the boat renders IN FRONT of the crocodile,
            // so allow smooth passage through the upper lagoon behind the hull without hitting an impossible wall!
            if (y < layout.cy - layout.boatRadius * sinCam * 0.12) {
                return { x, y };
            }

            let u = (x - bx) / safeRx;
            let v = (y - by) / safeRy;
            const d = Math.hypot(u, v);

            if (d < padScale) {
                if (d < 0.001) {
                    u = 0;
                    v = padScale;
                } else {
                    const scale = padScale / d;
                    u *= scale;
                    v *= scale;
                }
                let candX = bx + u * safeRx;
                let candY = by + v * safeRy;

                if (candY < minY || candY > maxY || candX < minX || candX > maxX) {
                    const candidates: { x: number; y: number }[] = [];
                    const addClampedY = (ty: number) => {
                        const cv = (ty - by) / safeRy;
                        const rem = padScale * padScale - cv * cv;
                        if (rem >= 0) {
                            const reqU = Math.sqrt(rem);
                            candidates.push({ x: Math.max(minX, Math.min(maxX, bx + reqU * safeRx)), y: ty });
                            candidates.push({ x: Math.max(minX, Math.min(maxX, bx - reqU * safeRx)), y: ty });
                        } else {
                            candidates.push({ x: Math.max(minX, Math.min(maxX, candX)), y: ty });
                        }
                    };
                    const addClampedX = (tx: number) => {
                        const cu = (tx - bx) / safeRx;
                        const rem = padScale * padScale - cu * cu;
                        if (rem >= 0) {
                            const reqV = Math.sqrt(rem);
                            candidates.push({ x: tx, y: Math.max(minY, Math.min(maxY, by + reqV * safeRy)) });
                            candidates.push({ x: tx, y: Math.max(minY, Math.min(maxY, by - reqV * safeRy)) });
                        } else {
                            candidates.push({ x: tx, y: Math.max(minY, Math.min(maxY, candY)) });
                        }
                    };
                    if (candY < minY) addClampedY(minY);
                    if (candY > maxY) addClampedY(maxY);
                    if (candX < minX) addClampedX(minX);
                    if (candX > maxX) addClampedX(maxX);

                    let bestPt = {
                        x: Math.max(minX, Math.min(maxX, candX)),
                        y: Math.max(minY, Math.min(maxY, candY))
                    };
                    let bestDist = Infinity;
                    candidates.forEach(pt => {
                        const pd = Math.hypot((pt.x - bx) / safeRx, (pt.y - by) / safeRy);
                        const penalty = pd < padScale * 0.96 ? 1200 : 0;
                        const score = Math.hypot(pt.x - px, pt.y - py) + penalty;
                        if (score < bestDist) {
                            bestDist = score;
                            bestPt = pt;
                        }
                    });
                    x = bestPt.x;
                    y = bestPt.y;
                } else {
                    x = candX;
                    y = candY;
                }
            }
            return { x, y };
        };

        const steerAngleSmooth = (current: number, target: number, maxRadPerSec: number, dt: number) => {
            let diff = target - current;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const maxStep = maxRadPerSec * dt;
            if (Math.abs(diff) <= maxStep) return current + diff;
            return current + Math.sign(diff) * maxStep;
        };

        const swimCrocAvoidingBoat = (
            croc: CrocodileState,
            rawGoalX: number,
            rawGoalY: number,
            maxSpeed: number,
            dt: number,
            layout: BoatLayoutMetrics,
            sinCam: number,
            w: number,
            h: number,
            turnRate = 6.2,
            overrideAimAngle?: number
        ) => {
            const safeGoal = clampPointOutsideBoat(rawGoalX, rawGoalY, layout, sinCam, w, h, 1.03);
            const { bx, by, rx, ry } = getBoatExclusionEllipse(layout, sinCam, w, h);
            const safeRx = Math.max(1, rx);
            const safeRy = Math.max(1, ry);
            const horizonY = Math.max(130, h * 0.25);

            const u0 = (croc.x - bx) / safeRx;
            const v0 = (croc.y - by) / safeRy;
            const u1 = (safeGoal.x - bx) / safeRx;
            const v1 = (safeGoal.y - by) / safeRy;

            // Check if the straight line from crocodile to goal intersects the foreground boat footprint
            const du = u1 - u0;
            const dv = v1 - v0;
            const segLenSq = du * du + dv * dv;
            const tClosest = segLenSq > 1e-6 ? Math.max(0, Math.min(1, -(u0 * du + v0 * dv) / segLenSq)) : 0;
            const cu = u0 + du * tClosest;
            const cv = v0 + dv * tClosest;
            const segMinDist = Math.hypot(cu, cv);
            const closestY = by + cv * safeRy;
            const crossesForegroundHull = segMinDist < 1.03 && segLenSq > 0.015 && closestY >= layout.cy - layout.boatRadius * sinCam * 0.12;

            let steerX = safeGoal.x;
            let steerY = safeGoal.y;

            if (crossesForegroundHull) {
                const ang0 = Math.atan2(v0, u0);
                const ang1 = Math.atan2(v1, u1);
                let delta = ang1 - ang0;
                while (delta > Math.PI) delta -= Math.PI * 2;
                while (delta < -Math.PI) delta += Math.PI * 2;

                // Sticky orbit direction prevents frame-to-frame left/right whiplash
                if (croc.orbitDir === 0) {
                    const topPassageClear = (by - safeRy * 1.06) > (horizonY + 24);
                    const midAng = ang0 + delta * 0.5;
                    if (!topPassageClear && Math.sin(midAng) < -0.1) {
                        // Prefer the guaranteed-open bottom lagoon channel
                        delta = delta >= 0 ? delta - Math.PI * 2 : delta + Math.PI * 2;
                    }
                    croc.orbitDir = delta >= 0 ? 1 : -1;
                }

                const stepAng = croc.orbitDir * Math.min(Math.max(0.32, Math.abs(delta)), 0.52);
                const nextAng = ang0 + stepAng;
                const orbitScale = 1.08;
                const wp = clampPointOutsideBoat(
                    bx + Math.cos(nextAng) * safeRx * orbitScale,
                    by + Math.sin(nextAng) * safeRy * orbitScale,
                    layout,
                    sinCam,
                    w,
                    h,
                    1.03
                );
                steerX = wp.x;
                steerY = wp.y;
            } else {
                croc.orbitDir = 0;
            }

            const prevX = croc.x;
            const prevY = croc.y;
            const dx = steerX - croc.x;
            const dy = steerY - croc.y;
            const dist = Math.hypot(dx, dy);

            // Smooth arrival deceleration + velocity damping eliminates all jerky snaps
            const desiredSpeed = dist > 55 ? maxSpeed : maxSpeed * (dist / 55);
            const desiredVx = dist > 0.8 ? (dx / dist) * desiredSpeed : 0;
            const desiredVy = dist > 0.8 ? (dy / dist) * desiredSpeed : 0;
            const blend = 1 - Math.exp(-turnRate * dt);
            croc.vx += (desiredVx - croc.vx) * blend;
            croc.vy += (desiredVy - croc.vy) * blend;

            const curSpeed = Math.hypot(croc.vx, croc.vy);
            if (curSpeed > maxSpeed) {
                croc.vx = (croc.vx / curSpeed) * maxSpeed;
                croc.vy = (croc.vy / curSpeed) * maxSpeed;
            }

            const nextX = croc.x + croc.vx * dt;
            const nextY = croc.y + croc.vy * dt;

            const clamped = clampPointOutsideBoat(nextX, nextY, layout, sinCam, w, h, 1.01);
            const maxFrameStep = Math.max(8, maxSpeed * dt * 1.25);
            const stepDx = clamped.x - prevX;
            const stepDy = clamped.y - prevY;
            const stepDist = Math.hypot(stepDx, stepDy);
            if (stepDist > maxFrameStep) {
                croc.x = prevX + (stepDx / stepDist) * maxFrameStep;
                croc.y = prevY + (stepDy / stepDist) * maxFrameStep;
            } else {
                croc.x = clamped.x;
                croc.y = clamped.y;
            }

            if (overrideAimAngle !== undefined) {
                croc.angle = steerAngleSmooth(croc.angle, overrideAimAngle, 5.2, dt);
            } else {
                const vSpeed = Math.hypot(croc.vx, croc.vy);
                if (vSpeed > 18) {
                    const desiredAngle = Math.atan2(croc.vy, croc.vx);
                    croc.angle = steerAngleSmooth(croc.angle, desiredAngle, 4.8, dt);
                }
            }

            return Math.hypot(safeGoal.x - croc.x, safeGoal.y - croc.y);
        };

        const getTargetVictimScreenPos = (
            victim: HamsterStudent,
            w: number,
            h: number,
            time: number,
            layout: BoatLayoutMetrics
        ) => {
            const g = gameRef.current;
            if (victim.onLilyPadIndex !== null && g.lotusPads[victim.onLilyPadIndex]) {
                const pad = g.lotusPads[victim.onLilyPadIndex];
                const pos = getLotusPadScreenPos(pad, victim.onLilyPadIndex, w, h, time, layout);
                return { x: pos.x, y: pos.y, r: pos.r, onLily: true };
            }
            const lx = victim.curX * layout.usableRadius;
            const ly = victim.curY * layout.usableRadius;
            const proj = projectBoatPoint(lx, ly, -layout.boatRadius * 0.06, layout.cx, layout.cy);
            return { x: proj.x, y: proj.y, r: 28, onLily: false };
        };

        const updateCrocodile = (dt: number, time: number, w: number, h: number, layout: BoatLayoutMetrics) => {
            const g = gameRef.current;
            const croc = g.crocodile;
            const sinCam = Math.sin(g.cameraPitch);
            const horizonY = Math.max(130, h * 0.25);
            const { bx, by: exBy } = getBoatExclusionEllipse(layout, sinCam, w, h);
            const patrolOrbit = getCrocPatrolOrbit(layout, sinCam, w, h);
            const { by: orbitCy, orbitRx, orbitRy } = patrolOrbit;
            const by = exBy;

            if (!croc.initialized) {
                croc.initialized = true;
                croc.x = patrolOrbit.bx + Math.cos(croc.patrolAngle) * orbitRx;
                croc.y = orbitCy + Math.sin(croc.patrolAngle) * orbitRy;
                croc.vx = 0;
                croc.vy = 0;
                croc.angle = Math.atan2(
                    Math.cos(croc.patrolAngle) * orbitRy,
                    -Math.sin(croc.patrolAngle) * orbitRx
                );
            }

            // Blinking animation
            croc.blinkTimer -= dt;
            if (croc.blinkTimer <= 0) {
                if (croc.isBlinking) {
                    croc.isBlinking = false;
                    croc.blinkTimer = 2.2 + Math.random() * 2.6;
                } else {
                    croc.isBlinking = true;
                    croc.blinkTimer = 0.14;
                }
            }

            // Decay chomp squash/flash
            if (croc.chompImpact > 0) {
                croc.chompImpact = Math.max(0, croc.chompImpact - dt * 3.2);
            }
            if (croc.chompTextTimer > 0) {
                croc.chompTextTimer = Math.max(0, croc.chompTextTimer - dt);
            }

            if (croc.phase === 'PATROL' || croc.phase === 'STALKING') {
                if (croc.needsPatrolSync) {
                    croc.needsPatrolSync = false;
                    croc.patrolAngle = Math.atan2(
                        (croc.y - orbitCy) / Math.max(1, orbitRy),
                        (croc.x - patrolOrbit.bx) / Math.max(1, orbitRx)
                    );
                }
                const isStalking = g.state === 'CHAOS_SPIN';
                croc.phase = isStalking ? 'STALKING' : 'PATROL';
                // Continuous 360-degree patrol around the coconut boat for ALL round durations (0s–10s–30s)
                const angularSpeed = isStalking ? 0.82 : 0.42;
                croc.patrolAngle += angularSpeed * dt;
                if (croc.patrolAngle > Math.PI * 2) croc.patrolAngle -= Math.PI * 2;

                croc.swimPhase += dt * (isStalking ? 10.5 : 5.4);
                const desiredX = patrolOrbit.bx + Math.cos(croc.patrolAngle) * orbitRx;
                const desiredY = orbitCy + Math.sin(croc.patrolAngle) * orbitRy;

                // Ensure speed comfortably tracks the 360° orbit tangent without lagging or cutting inside
                const tangentSpeed = Math.hypot(
                    -Math.sin(croc.patrolAngle) * orbitRx,
                    Math.cos(croc.patrolAngle) * orbitRy
                ) * angularSpeed;
                const patrolSpeed = Math.max(isStalking ? 300 : 185, tangentSpeed * 1.45);
                const dx = desiredX - croc.x;
                const dy = desiredY - croc.y;
                const dist = Math.hypot(dx, dy);

                // Smoothly follow the guaranteed-clear 360° orbit ring (use boat avoidance only if returning from afar)
                if (dist > 140) {
                    swimCrocAvoidingBoat(croc, desiredX, desiredY, patrolSpeed, dt, layout, sinCam, w, h, 6.0);
                } else {
                    const desiredVx = dist > 0.5 ? (dx / dist) * Math.min(patrolSpeed, Math.max(tangentSpeed, dist * 5.2)) : 0;
                    const desiredVy = dist > 0.5 ? (dy / dist) * Math.min(patrolSpeed, Math.max(tangentSpeed, dist * 5.2)) : 0;
                    const blend = 1 - Math.exp(-7.5 * dt);
                    croc.vx += (desiredVx - croc.vx) * blend;
                    croc.vy += (desiredVy - croc.vy) * blend;
                    croc.x += croc.vx * dt;
                    croc.y += croc.vy * dt;
                    croc.orbitDir = 0;

                    const tangentAngle = Math.atan2(
                        Math.cos(croc.patrolAngle) * orbitRy,
                        -Math.sin(croc.patrolAngle) * orbitRx
                    );
                    const moveSpeed = Math.hypot(croc.vx, croc.vy);
                    const targetAngle = moveSpeed > 24 ? Math.atan2(croc.vy, croc.vx) : tangentAngle;
                    croc.angle = steerAngleSmooth(croc.angle, targetAngle, 5.2, dt);
                }

                croc.surfaceHeight += (0 - croc.surfaceHeight) * Math.min(1, 6 * dt);

                if (isStalking) {
                    croc.teaseSnapTimer -= dt;
                    if (croc.teaseSnapTimer <= 0) {
                        croc.jawTarget = 0.56;
                        croc.teaseSnapTimer = 1.25 + Math.random() * 0.7;
                    } else if (croc.jawOpen > 0.44) {
                        croc.jawTarget = 0;
                    }
                } else {
                    croc.jawTarget = 0.05 + Math.sin(time * 2.2) * 0.04;
                }
                croc.jawOpen += (croc.jawTarget - croc.jawOpen) * Math.min(1, 14 * dt);

                croc.bubbleTimer -= dt;
                if (croc.bubbleTimer <= 0) {
                    croc.bubbleTimer = isStalking ? 0.18 : 0.44;
                    const snoutX = croc.x + Math.cos(croc.angle) * 44;
                    const snoutY = croc.y + Math.sin(croc.angle) * 26;
                    g.particles.push({
                        x: snoutX + (Math.random() - 0.5) * 8,
                        y: snoutY + (Math.random() - 0.5) * 6,
                        vx: (Math.random() - 0.5) * 16,
                        vy: -22 - Math.random() * 24,
                        gravity: -8,
                        size: 2.8 + Math.random() * 3.2,
                        color: 'rgba(224, 242, 254, 0.85)',
                        life: 0.45 + Math.random() * 0.35,
                        maxLife: 0.8,
                        shape: 'circle'
                    });
                }
            } else if (croc.phase === 'LILY_ROAM') {
                // Extended >10s Hunt: Crocodile prowls smoothly around the water lilies (always steering smoothly around the boat!)
                croc.swimPhase += dt * 9.0;
                croc.surfaceHeight += (0 - croc.surfaceHeight) * Math.min(1, 7 * dt);
                croc.petalOnNose = false;
                croc.huntTimer += dt;

                const targetSet = new Set(g.targetsToEliminate);
                const occupied = g.lotusPads
                    .map((pad, idx) => {
                        const ham = pad.occupantId ? g.students.find(s => s.id === pad.occupantId && !s.eliminated) : null;
                        return { pad, idx, ham };
                    })
                    .filter(item => item.ham !== null) as { pad: LotusPadState; idx: number; ham: HamsterStudent }[];

                if (croc.huntTargetPadIndex === null || !occupied.some(o => o.idx === croc.huntTargetPadIndex)) {
                    let huntPool = occupied.filter(o => !targetSet.has(o.ham.name) && o.ham.id !== croc.lastHuntedHamsterId);
                    if (huntPool.length === 0) {
                        huntPool = occupied.filter(o => !targetSet.has(o.ham.name));
                    }
                    if (huntPool.length === 0) {
                        huntPool = occupied;
                    }
                    if (huntPool.length > 0) {
                        const pick = huntPool[Math.floor(Math.random() * huntPool.length)];
                        croc.huntTargetPadIndex = pick.idx;
                        croc.huntTimer = 0;
                        croc.orbitDir = 0;
                    }
                }

                if (croc.huntTargetPadIndex !== null) {
                    const pad = g.lotusPads[croc.huntTargetPadIndex];
                    const padPos = getLotusPadScreenPos(pad, croc.huntTargetPadIndex, w, h, time, layout);
                    const outDx = padPos.x - bx;
                    const outDy = padPos.y - by;
                    const outLen = Math.hypot(outDx, outDy) || 1;
                    const desiredX = padPos.x + (outDx / outLen) * (padPos.r + 36) * 0.45;
                    const desiredY = padPos.y + padPos.r * 0.72 + 24;

                    const dist = swimCrocAvoidingBoat(croc, desiredX, desiredY, 260, dt, layout, sinCam, w, h, 5.8);

                    croc.jawTarget = 0.25 + Math.sin(time * 9) * 0.14;
                    croc.jawOpen += (croc.jawTarget - croc.jawOpen) * Math.min(1, 12 * dt);

                    if (dist < 52 || croc.huntTimer > 3.6) {
                        croc.phase = 'LILY_STALK';
                        croc.huntTimer = 0;
                        croc.orbitDir = 0;
                        // Start orbiting smoothly from the crocodile's EXACT current angle relative to the pad (no jump!)
                        croc.stalkOrbitAngle = Math.atan2(croc.y - padPos.y, croc.x - padPos.x);
                        const victimHam = g.students.find(s => s.id === pad.occupantId);
                        if (victimHam) {
                            soundRef.current.playSqueak();
                            const stalkMsg = `🐊 UH-OH!! THE CROCODILE IS STALKING ${victimHam.name.toUpperCase()} ON THE WATER LILY!!`;
                            g.activeBanner = stalkMsg;
                            g.bannerExpiry = performance.now() + 1800;
                            onStateChangeRef.current?.({
                                phase: 'LILY_HUNT',
                                msg: stalkMsg,
                                eliminatedThisRound: [],
                                activeCount: g.students.filter(s => !s.eliminated).length,
                                chaseSecondsLeft: Math.max(0, Math.ceil(g.roundDuration - g.phaseTimer)),
                                cameraMode: g.cameraMode
                            });
                        }
                    }
                } else {
                    // Fallback continuous 360° cruise around the boat while waiting for a pad to fill
                    croc.patrolAngle += 0.62 * dt;
                    if (croc.patrolAngle > Math.PI * 2) croc.patrolAngle -= Math.PI * 2;
                    swimCrocAvoidingBoat(
                        croc,
                        patrolOrbit.bx + Math.cos(croc.patrolAngle) * orbitRx,
                        orbitCy + Math.sin(croc.patrolAngle) * orbitRy,
                        245,
                        dt,
                        layout,
                        sinCam,
                        w,
                        h,
                        5.6
                    );
                }
            } else if (croc.phase === 'LILY_STALK') {
                // Smooth continuous circling around the targeted water lily (zero sudden jumps!)
                croc.swimPhase += dt * 11.5;
                croc.huntTimer += dt;
                const padIdx = croc.huntTargetPadIndex;
                const pad = padIdx !== null ? g.lotusPads[padIdx] : null;
                if (!pad || !pad.occupantId) {
                    croc.phase = 'LILY_ROAM';
                    croc.huntTargetPadIndex = null;
                    croc.orbitDir = 0;
                } else {
                    const padPos = getLotusPadScreenPos(pad, padIdx!, w, h, time, layout);
                    croc.stalkOrbitAngle += 1.6 * dt;
                    const rawX = padPos.x + Math.cos(croc.stalkOrbitAngle) * (padPos.r + 38);
                    const rawY = padPos.y + Math.sin(croc.stalkOrbitAngle) * (padPos.r * 0.65 + 24);
                    const aimAngle = Math.atan2(padPos.y - croc.y, padPos.x - croc.x);

                    swimCrocAvoidingBoat(croc, rawX, rawY, 195, dt, layout, sinCam, w, h, 6.2, aimAngle);

                    croc.jawTarget = 0.42 + Math.sin(time * 13) * 0.16;
                    croc.jawOpen += (croc.jawTarget - croc.jawOpen) * Math.min(1, 15 * dt);

                    if (Math.random() < 0.32) {
                        g.particles.push({
                            x: padPos.x + (Math.random() - 0.5) * 45,
                            y: padPos.y + (Math.random() - 0.5) * 20,
                            vx: (Math.random() - 0.5) * 18,
                            vy: -20 - Math.random() * 20,
                            gravity: -4,
                            size: 3 + Math.random() * 3,
                            color: '#E0F2FE',
                            life: 0.4,
                            maxLife: 0.4,
                            shape: 'circle'
                        });
                    }

                    // Only trigger teaser lunge if enough time left before finale
                    const timeLeft = g.roundDuration - g.phaseTimer;
                    if (croc.huntTimer >= 1.15 && timeLeft > 1.55) {
                        croc.phase = 'LILY_LUNGE';
                        croc.huntTimer = 0;
                        croc.huntEscapeTriggered = false;
                        croc.orbitDir = 0;
                        const lungeTarget = clampPointOutsideBoat(padPos.x, padPos.y + 10, layout, sinCam, w, h, 1.02);
                        croc.targetX = lungeTarget.x;
                        croc.targetY = lungeTarget.y;
                        croc.facingDir = croc.x <= padPos.x ? 1 : -1;
                        croc.jawTarget = 1.0;
                        soundRef.current.playCrocGrowl();
                    }
                }
            } else if (croc.phase === 'LILY_LUNGE') {
                // Teaser lunge during LILY_HUNT — student escapes to another water lily at the last second!
                croc.swimPhase += dt * 13.5;
                croc.huntTimer += dt;
                const padIdx = croc.huntTargetPadIndex;
                const pad = padIdx !== null ? g.lotusPads[padIdx] : null;
                if (pad && padIdx !== null) {
                    const padPos = getLotusPadScreenPos(pad, padIdx, w, h, time, layout);
                    const safeLunge = clampPointOutsideBoat(padPos.x, padPos.y + 10, layout, sinCam, w, h, 1.02);
                    croc.targetX = safeLunge.x;
                    croc.targetY = safeLunge.y;
                }

                swimCrocAvoidingBoat(croc, croc.targetX, croc.targetY, 310, dt, layout, sinCam, w, h, 8.0);
                croc.surfaceHeight += (1 - croc.surfaceHeight) * Math.min(1, 9 * dt);

                if (croc.huntTimer < 0.52) {
                    croc.jawTarget = 1.0;
                    croc.jawOpen += (croc.jawTarget - croc.jawOpen) * Math.min(1, 16 * dt);
                }

                if (!croc.huntEscapeTriggered && croc.huntTimer >= 0.34 && pad && padIdx !== null && pad.occupantId) {
                    croc.huntEscapeTriggered = true;
                    const victimHam = g.students.find(s => s.id === pad.occupantId);
                    if (victimHam) {
                        croc.lastHuntedHamsterId = victimHam.id;
                        triggerLilyEscapeJump(victimHam, padIdx, w, h, time, layout);
                    }
                }

                if (croc.huntTimer >= 0.56) {
                    croc.phase = 'LILY_MISS_GRUMP';
                    croc.grumpTimer = 0;
                    croc.jawOpen = 0;
                    croc.jawTarget = 0;
                    croc.chompImpact = 0.85;
                    croc.petalOnNose = true;
                    croc.huntTargetPadIndex = null;
                    croc.vx *= 0.25;
                    croc.vy *= 0.25;
                    g.screenShake = 5.5;
                    spawnWaterSplash(croc.x, croc.y - 6);
                    soundRef.current.playCrocMissSnap();
                }
            } else if (croc.phase === 'LILY_MISS_GRUMP') {
                croc.swimPhase += dt * 7.5;
                croc.grumpTimer += dt;
                croc.jawOpen = Math.abs(Math.sin(croc.grumpTimer * 18)) * 0.08;
                croc.surfaceHeight += (0.78 - croc.surfaceHeight) * Math.min(1, 6 * dt);
                croc.vx *= Math.exp(-7 * dt);
                croc.vy *= Math.exp(-7 * dt);

                if (croc.grumpTimer >= 1.0) {
                    croc.phase = 'LILY_ROAM';
                    croc.petalOnNose = false;
                    croc.huntTimer = 0;
                    croc.orbitDir = 0;
                }
            } else if (croc.phase === 'FINAL_APPROACH') {
                // Extended >10s Finale: Crocodile swims smoothly straight to the target hamster to bite them!
                croc.swimPhase += dt * 12;
                croc.huntTimer += dt;
                croc.surfaceHeight += (0 - croc.surfaceHeight) * Math.min(1, 7 * dt);
                const victim = g.biteQueue[0];
                if (!victim) {
                    croc.phase = 'HAPPY_CHEW';
                    croc.chewTimer = 0;
                } else {
                    const vPos = getTargetVictimScreenPos(victim, w, h, time, layout);
                    const approachSide = croc.x <= vPos.x ? -1 : 1;
                    const desiredX = vPos.onLily ? vPos.x + approachSide * 26 : vPos.x;
                    const desiredY = vPos.onLily ? vPos.y + 8 : vPos.y;
                    const dist = swimCrocAvoidingBoat(croc, desiredX, desiredY, 285, dt, layout, sinCam, w, h, 6.8);

                    croc.jawTarget = 0.45 + Math.sin(time * 13) * 0.18;
                    croc.jawOpen += (croc.jawTarget - croc.jawOpen) * Math.min(1, 14 * dt);

                    if (Math.random() < 0.35) {
                        const snoutX = croc.x + Math.cos(croc.angle) * 44;
                        const snoutY = croc.y + Math.sin(croc.angle) * 26;
                        g.particles.push({
                            x: snoutX + (Math.random() - 0.5) * 10,
                            y: snoutY + (Math.random() - 0.5) * 8,
                            vx: (Math.random() - 0.5) * 20,
                            vy: -20 - Math.random() * 24,
                            gravity: -4,
                            size: 3 + Math.random() * 3.5,
                            color: '#E0F2FE',
                            life: 0.4,
                            maxLife: 0.4,
                            shape: 'circle'
                        });
                    }

                    if (dist < 44 || croc.huntTimer > 4.2) {
                        croc.phase = 'FINAL_BITE';
                        croc.biteTimer = 0;
                        croc.facingDir = croc.x <= vPos.x ? 1 : -1;
                        croc.targetX = vPos.x - croc.facingDir * 14;
                        croc.targetY = vPos.y + 8;
                        croc.jawTarget = 1.0;
                        croc.vx *= 0.3;
                        croc.vy *= 0.3;
                        soundRef.current.playCrocGrowl();
                    }
                }
            } else if (croc.phase === 'FINAL_BITE') {
                // Extended >10s Finale: Crocodile opens jaws right at the hamster and BITES them directly!
                croc.swimPhase += dt * 13;
                croc.biteTimer += dt;
                const victim = g.biteQueue[0];
                if (!victim) {
                    croc.phase = 'HAPPY_CHEW';
                    croc.chewTimer = 0;
                } else {
                    const vPos = getTargetVictimScreenPos(victim, w, h, time, layout);
                    const biteGoalX = vPos.x - croc.facingDir * 12;
                    const biteGoalY = vPos.y + 8;
                    const safeBite = vPos.onLily
                        ? { x: Math.max(layout.safeLeft + 44, Math.min(layout.safeRight - 44, biteGoalX)), y: Math.max(horizonY + 32, Math.min(h - 40, biteGoalY)) }
                        : clampPointOutsideBoat(biteGoalX, biteGoalY, layout, sinCam, w, h, 1.0);

                    const dx = safeBite.x - croc.x;
                    const dy = safeBite.y - croc.y;
                    const d = Math.hypot(dx, dy);
                    if (d > 1) {
                        const step = Math.min(d, 195 * dt);
                        croc.x += (dx / d) * step;
                        croc.y += (dy / d) * step;
                    }

                    croc.surfaceHeight += (1 - croc.surfaceHeight) * Math.min(1, 9.5 * dt);
                    croc.jawTarget = 1.0;
                    croc.jawOpen += (croc.jawTarget - croc.jawOpen) * Math.min(1, 16 * dt);

                    if (Math.random() < 0.4) {
                        const ang = Math.random() * Math.PI * 2;
                        g.particles.push({
                            x: croc.x + Math.cos(ang) * (22 + Math.random() * 20),
                            y: croc.y + Math.sin(ang) * 12 + 12,
                            vx: Math.cos(ang) * 24,
                            vy: -18 - Math.random() * 24,
                            gravity: 50,
                            size: 3 + Math.random() * 4,
                            color: Math.random() < 0.5 ? '#FFFFFF' : '#CAF0F8',
                            life: 0.4,
                            maxLife: 0.4,
                            shape: 'circle'
                        });
                    }

                    // CHOMP!! Bite the hamster directly!
                    if (croc.biteTimer >= 0.44) {
                        if (victim.onLilyPadIndex !== null) {
                            const pad = g.lotusPads[victim.onLilyPadIndex];
                            if (pad) {
                                pad.occupantId = null;
                                pad.bounce = 1.35;
                                pad.bounceVel = -10.5;
                                pad.ripple = 1.0;
                            }
                            victim.onLilyPadIndex = null;
                        }
                        victim.eliminated = true;
                        victim.chompedByCroc = true;
                        victim.expression = 'shocked';
                        victim.wobbleAngle = 0;

                        croc.phase = 'CHOMP';
                        croc.jawOpen = 0;
                        croc.jawTarget = 0;
                        croc.chompImpact = 1.0;
                        croc.chompTextTimer = 1.3;
                        croc.chompHoldTimer = 0;
                        croc.huntTargetPadIndex = null;
                        croc.caughtHamsters.push(victim);
                        g.biteEliminatedNames.push(victim.name);
                        g.biteQueue.shift();
                        g.biteTargetId = '';
                        g.screenShake = 11;

                        spawnWaterSplash(vPos.x, vPos.y - 4);
                        spawnSaveSparkles(vPos.x, vPos.y - 14, true);
                        soundRef.current.playCrocChomp();

                        const chompMsg = `🐊 CHOMP!! THE CROCODILE CAUGHT AND BIT ${victim.name.toUpperCase()}!!`;
                        g.activeBanner = chompMsg;
                        g.bannerExpiry = performance.now() + 2300;
                        onStateChangeRef.current?.({
                            phase: 'CROCODILE_BITE',
                            msg: chompMsg,
                            eliminatedThisRound: croc.caughtHamsters.map(hItem => hItem.name),
                            activeCount: g.students.filter(s => !s.eliminated).length,
                            chaseSecondsLeft: 0,
                            cameraMode: g.cameraMode,
                            isMusicPlaying: g.biteQueue.length > 0
                        });
                    }
                }
            } else if (croc.phase === 'SURFACING' || croc.phase === 'OPEN_JAWS') {
                // Short <=10s Quick-Chomp catch spot positioning
                croc.swimPhase += dt * 12;
                const safeCatch = clampPointOutsideBoat(croc.targetX, croc.targetY, layout, sinCam, w, h, 1.02);
                croc.targetX = safeCatch.x;
                croc.targetY = safeCatch.y;
                const distToCatch = swimCrocAvoidingBoat(croc, croc.targetX, croc.targetY, 340, dt, layout, sinCam, w, h, 7.5);
                const nearCatch = distToCatch < 90;
                const targetSurface = nearCatch ? 1 : 0;
                croc.surfaceHeight += (targetSurface - croc.surfaceHeight) * Math.min(1, 8.5 * dt);
                croc.jawTarget = nearCatch ? 1.0 : 0.45;
                croc.jawOpen += (croc.jawTarget - croc.jawOpen) * Math.min(1, 13 * dt);

                if (distToCatch < 24 && croc.surfaceHeight > 0.72) {
                    croc.phase = 'OPEN_JAWS';
                }

                if (nearCatch && Math.random() < 0.42) {
                    const ang = Math.random() * Math.PI * 2;
                    g.particles.push({
                        x: croc.x + Math.cos(ang) * (24 + Math.random() * 24),
                        y: croc.y + Math.sin(ang) * 14 + 14,
                        vx: Math.cos(ang) * 25,
                        vy: -18 - Math.random() * 28,
                        gravity: 50,
                        size: 3 + Math.random() * 4.5,
                        color: Math.random() < 0.5 ? '#FFFFFF' : '#CAF0F8',
                        life: 0.42,
                        maxLife: 0.42,
                        shape: 'circle'
                    });
                }
            } else if (croc.phase === 'CHOMP') {
                croc.swimPhase += dt * 9;
                croc.jawOpen += (0 - croc.jawOpen) * Math.min(1, 30 * dt);
                croc.surfaceHeight += (0.88 - croc.surfaceHeight) * Math.min(1, 6 * dt);
                croc.vx *= Math.exp(-8 * dt);
                croc.vy *= Math.exp(-8 * dt);
            } else if (croc.phase === 'HAPPY_CHEW') {
                croc.swimPhase += dt * 7;
                croc.chewTimer += dt;
                croc.jawOpen = Math.abs(Math.sin(croc.chewTimer * 14)) * 0.16;
                croc.surfaceHeight += (0.76 - croc.surfaceHeight) * Math.min(1, 5 * dt);
                croc.vx *= Math.exp(-8 * dt);
                croc.vy *= Math.exp(-8 * dt);
            }
        };

        const updateGameLogic = (dt: number, time: number, w: number, h: number) => {
            const g = gameRef.current;
            const activeList = g.students.filter(s => !s.eliminated);
            const activeCount = activeList.length;
            const eliminatedCount = g.students.length - activeCount;
            // Only <=10s rounds have the hamster jump into the crocodile; >10s rounds run Crocodile Hunt & Direct Bite!
            const isExtendedHunt = g.roundDuration > 10;

            if (g.screenShake > 0) {
                g.screenShake = Math.max(0, g.screenShake - dt * 28);
            }

            // Spring-physics bounce & ripple update for every water lily pad
            g.lotusPads.forEach(pad => {
                if (pad.bounce !== 0 || pad.bounceVel !== 0) {
                    const springK = 140;
                    const damping = 9.5;
                    const acc = -springK * pad.bounce - damping * pad.bounceVel;
                    pad.bounceVel += acc * dt;
                    pad.bounce += pad.bounceVel * dt;
                    if (Math.abs(pad.bounce) < 0.005 && Math.abs(pad.bounceVel) < 0.02) {
                        pad.bounce = 0;
                        pad.bounceVel = 0;
                    }
                }
                if (pad.ripple > 0) {
                    pad.ripple = Math.max(0, pad.ripple - dt * 1.15);
                }
            });

            // Gentle pitch elevation for larger classes so concentric seating rings read clearly from above
            const largeClassPitchBoost = Math.min(0.08, Math.max(0, (activeCount - 14) / 38) * 0.08);
            let targetPitch = 0.62 + largeClassPitchBoost;
            if (g.cameraMode === 'high') {
                targetPitch = 0.96;
            } else if (g.cameraMode === 'dynamic') {
                targetPitch = 0.60 + largeClassPitchBoost * 0.75 + Math.sin(time * 0.85) * 0.14;
            }

            const framingTargets = computeAutoFramingTargets(w, h, activeCount, eliminatedCount, targetPitch);
            if (!g.hasInitializedFraming) {
                g.cameraPitch = targetPitch;
                g.currentBoatScale = framingTargets.targetBoatScale;
                g.currentCameraScale = framingTargets.targetCameraScale;
                g.currentEliminatedMargin = framingTargets.targetElimMargin;
                g.hasInitializedFraming = true;
            } else {
                const pitchRate = Math.min(1, (g.cameraMode === 'dynamic' ? 4 : 5) * dt);
                const frameRate = Math.min(1, 4.5 * dt);
                g.cameraPitch += (targetPitch - g.cameraPitch) * pitchRate;
                g.currentBoatScale += (framingTargets.targetBoatScale - g.currentBoatScale) * frameRate;
                g.currentCameraScale += (framingTargets.targetCameraScale - g.currentCameraScale) * frameRate;
                g.currentEliminatedMargin += (framingTargets.targetElimMargin - g.currentEliminatedMargin) * frameRate;
            }

            const layout = getBoatLayoutMetrics(w, h);
            updateCrocodile(dt, time, w, h, layout);
            updateEscapeJumps(dt, time, w, h);

            // Smoothly ease seated hamsters into updated ring coordinates between rounds
            if (g.state !== 'CHAOS_SPIN') {
                const seatEase = Math.min(1, 6.5 * dt);
                activeList.forEach(ham => {
                    if (ham.onLilyPadIndex !== null) return;
                    ham.curX += (ham.seatX - ham.curX) * seatEase;
                    ham.curY += (ham.seatY - ham.curY) * seatEase;
                });
            }

            g.boatRockPhase += dt * (2.5 + g.boatSpeed * 10);

            let tiltIntensity = 0.08;
            if (g.state === 'SLOW_SPIN') tiltIntensity = 0.20;
            else if (g.state === 'CHAOS_SPIN') tiltIntensity = 0.34;
            else if (g.state === 'LILY_HUNT') tiltIntensity = 0.15;
            else if (g.state === 'CROCODILE_BITE') tiltIntensity = 0.12;
            else if (g.state === 'LAUNCHING') tiltIntensity = 0.28;
            const stabilityFactor = 1 / (1 + Math.max(0, g.currentBoatScale - 1) * 0.35);
            tiltIntensity *= stabilityFactor;

            g.boatTiltRoll = Math.sin(g.boatRockPhase) * tiltIntensity;
            g.boatTiltPitch = Math.cos(g.boatRockPhase * 0.85) * (tiltIntensity * 0.65);

            if (g.state === 'IDLE' || g.state === 'READY') {
                g.boatAngle += 0.22 * dt;
                g.captainPaddlePhase += dt * 3.2;
            } else if (g.state === 'SLOW_SPIN') {
                g.phaseTimer += dt;
                const totalDur = g.roundDuration;
                const slowEnd = isExtendedHunt ? Math.min(2.1, totalDur * 0.14) : totalDur * 0.32;
                g.boatSpeed = 1.2 + (g.phaseTimer / Math.max(1, slowEnd)) * 1.4;
                g.boatAngle += g.boatSpeed * dt;
                g.captainPaddlePhase += dt * 9;

                if (Math.random() < 0.14) {
                    soundRef.current.playPaddleSplash(0.5);
                }

                updateLilyFlights(dt, time, w, h);
                if (g.lilyFlights.length === 0 && g.phaseTimer >= g.nextLilyFlightTime && g.phaseTimer < totalDur - 0.9) {
                    if (startLilySafeFlight(w, h, time, false, isExtendedHunt, false)) {
                        g.nextLilyFlightTime = g.phaseTimer + (isExtendedHunt ? 0.65 : 1.55);
                    } else {
                        g.nextLilyFlightTime = g.phaseTimer + 1.4;
                    }
                }

                const remSec = Math.max(0, Math.ceil(totalDur - g.phaseTimer));
                if (remSec !== g.lastReportedSec) {
                    g.lastReportedSec = remSec;
                    if (g.lilyFlights.length === 0) {
                        onStateChangeRef.current?.({
                            phase: 'SLOW_SPIN',
                            msg: '🚣 HOLD ON! LAND ON A WATER LILY TO STAY SAFE! 🪷',
                            eliminatedThisRound: [],
                            activeCount,
                            chaseSecondsLeft: remSec,
                            cameraMode: g.cameraMode
                        });
                    }
                }

                if (g.phaseTimer >= slowEnd) {
                    g.state = 'CHAOS_SPIN';
                    if (g.lilyFlights.length === 0) {
                        const msg = isExtendedHunt
                            ? '🌪️ FLYING TO THE WATER LILIES!! WATCH THE CROCODILE!! 🐊'
                            : '🐊 THE CROCODILE IS CIRCLING! HANG ON!! 🌪️';
                        g.activeBanner = msg;
                        g.bannerExpiry = performance.now() + 1800;
                        onStateChangeRef.current?.({
                            phase: 'CHAOS_SPIN',
                            msg,
                            eliminatedThisRound: [],
                            activeCount,
                            chaseSecondsLeft: remSec,
                            cameraMode: g.cameraMode
                        });
                    }
                }
            } else if (g.state === 'CHAOS_SPIN') {
                g.phaseTimer += dt;
                const totalDur = g.roundDuration;
                const chaosStart = isExtendedHunt ? Math.min(2.1, totalDur * 0.14) : totalDur * 0.32;
                const chaosEnd = isExtendedHunt
                    ? Math.min(totalDur * 0.36, Math.max(chaosStart + 1.8, totalDur - 5.5))
                    : totalDur;
                const chaosProgress = Math.min(1, (g.phaseTimer - chaosStart) / Math.max(0.1, chaosEnd - chaosStart));
                g.boatSpeed = 2.2 + chaosProgress * 5.8;
                g.boatAngle += g.boatSpeed * dt;
                g.captainPaddlePhase += dt * 22;

                if (Math.random() < 0.28) {
                    soundRef.current.playPaddleSplash(1.2);
                }
                if (Math.random() < 0.08) {
                    soundRef.current.playSqueak();
                }

                updateLilyFlights(dt, time, w, h);

                const occupiedCount = g.lotusPads.filter(p => p.occupantId !== null).length;
                const maxConcurrentFlights = 2;
                const lilyCooldown = isExtendedHunt ? 0.52 : 1.35;

                if (
                    g.lilyFlights.length < maxConcurrentFlights &&
                    g.phaseTimer >= g.nextLilyFlightTime &&
                    g.phaseTimer < chaosEnd - 0.3
                ) {
                    // In >10s mode, ensure all target victims land safely on water lilies so the crocodile hunts & bites them!
                    const targetSet = new Set(g.targetsToEliminate);
                    const inFlightTargetIds = new Set(g.lilyFlights.map(f => f.hamster.id));
                    const anyTargetStillOnBoat = activeList.some(
                        s => targetSet.has(s.name) && s.onLilyPadIndex === null && !inFlightTargetIds.has(s.id)
                    );
                    const preferTarget = isExtendedHunt && anyTargetStillOnBoat && (occupiedCount >= 1 || activeCount <= 2 || chaosProgress > 0.45);

                    if (startLilySafeFlight(w, h, time, false, isExtendedHunt, preferTarget)) {
                        g.nextLilyFlightTime = g.phaseTimer + lilyCooldown;
                    } else {
                        g.nextLilyFlightTime = g.phaseTimer + 1.1;
                    }
                }

                // Mid-spin tag-out! Periodically let a character on a water lily jump BACK into the boat while a fresh one jumps OUT!
                if (
                    occupiedCount >= 1 &&
                    g.escapeJumps.length === 0 &&
                    g.lilyFlights.length === 0 &&
                    g.phaseTimer >= g.nextBoatSwapTime &&
                    g.phaseTimer < totalDur - 1.85
                ) {
                    if (triggerBoatReturnAndSwap(w, h, time)) {
                        g.nextBoatSwapTime = g.phaseTimer + (isExtendedHunt ? 2.6 : 2.2);
                        g.nextLilyFlightTime = Math.max(g.nextLilyFlightTime, g.phaseTimer + 1.15);
                    } else {
                        g.nextBoatSwapTime = g.phaseTimer + 1.4;
                    }
                }

                g.quoteTimer -= dt;
                if (g.quoteTimer <= 0 && g.lilyFlights.length === 0) {
                    const quote = CHAOS_QUOTES[Math.floor(Math.random() * CHAOS_QUOTES.length)];
                    g.activeBanner = quote;
                    g.bannerExpiry = performance.now() + 1300;
                    g.quoteTimer = 1.45;
                }

                const inLilyFlightIds = new Set(g.lilyFlights.map(f => f.hamster.id));
                const maxPushOut = activeCount > 24 ? 0.08 : 0.14;
                activeList.forEach((ham, idx) => {
                    if (ham.onLilyPadIndex !== null || inLilyFlightIds.has(ham.id)) return;
                    ham.wobbleAngle = Math.sin(time * 18 + idx) * 0.32 - g.boatTiltRoll * 0.45;
                    const pushOut = 1 + Math.min(maxPushOut, chaosProgress * maxPushOut);
                    const slideGravityX = Math.sin(g.boatTiltRoll) * 0.06;
                    const rawX = ham.seatX * pushOut + slideGravityX + Math.cos(time * 12 + idx) * 0.025;
                    const rawY = ham.seatY * pushOut + Math.sin(time * 12 + idx) * 0.025;
                    const dist = Math.hypot(rawX, rawY);
                    if (dist > 0.93) {
                        ham.curX = (rawX / dist) * 0.93;
                        ham.curY = (rawY / dist) * 0.93;
                    } else {
                        ham.curX = rawX;
                        ham.curY = rawY;
                    }
                    ham.expression = idx % 2 === 0 ? 'dizzy' : 'scream';
                });

                const remSec = Math.max(0, Math.ceil(totalDur - g.phaseTimer));
                if (remSec !== g.lastReportedSec) {
                    g.lastReportedSec = remSec;
                    if (g.lilyFlights.length === 0) {
                        onStateChangeRef.current?.({
                            phase: 'CHAOS_SPIN',
                            msg: g.activeBanner || '🐊 THE CROCODILE IS CIRCLING! HANG ON!! 🌪️',
                            eliminatedThisRound: [],
                            activeCount,
                            chaseSecondsLeft: remSec,
                            cameraMode: g.cameraMode
                        });
                    }
                }

                if (isExtendedHunt && g.phaseTimer >= chaosEnd) {
                    // Enter Extended Act 2: LILY_HUNT!
                    g.state = 'LILY_HUNT';
                    g.crocodile.phase = 'LILY_ROAM';
                    g.crocodile.huntTargetPadIndex = null;
                    g.crocodile.huntTimer = 0;
                    const huntMsg = '🐊 UH-OH!! THE CROCODILE IS HUNTING AROUND THE WATER LILIES!! 😱';
                    g.activeBanner = huntMsg;
                    g.bannerExpiry = performance.now() + 2600;
                    soundRef.current.playCrocGrowl();
                    onStateChangeRef.current?.({
                        phase: 'LILY_HUNT',
                        msg: huntMsg,
                        eliminatedThisRound: [],
                        activeCount,
                        chaseSecondsLeft: remSec,
                        cameraMode: g.cameraMode
                    });
                } else if (!isExtendedHunt && g.phaseTimer >= totalDur && g.lilyFlights.length === 0) {
                    if (!g.didClimaxLilyFlight && activeCount > 1) {
                        g.didClimaxLilyFlight = true;
                        const launchedSafe = startLilySafeFlight(w, h, time, true, false, false);
                        if (!launchedSafe) {
                            launchTargetVictims(w, h, time);
                        }
                    } else {
                        launchTargetVictims(w, h, time);
                    }
                }
            } else if (g.state === 'LILY_HUNT') {
                // Extended 20s+ Act 2: Crocodile prowls water lilies, scaring hamsters with funny emotions & near-miss escapes!
                g.phaseTimer += dt;
                const totalDur = g.roundDuration;
                g.boatSpeed += (1.15 - g.boatSpeed) * Math.min(1, 2.5 * dt);
                g.boatAngle += g.boatSpeed * dt;
                g.captainPaddlePhase += dt * 7;

                updateLilyFlights(dt, time, w, h);

                // Keep lily pads lively & guarantee every target lands on a water lily before the finale
                const occupiedCount = g.lotusPads.filter(p => p.occupantId !== null).length;
                const targetSet = new Set(g.targetsToEliminate);
                const inFlightTargetIds = new Set(g.lilyFlights.map(f => f.hamster.id));
                const anyTargetStillOnBoat = activeList.some(
                    s => targetSet.has(s.name) && s.onLilyPadIndex === null && !inFlightTargetIds.has(s.id)
                );

                if (
                    g.lilyFlights.length === 0 &&
                    g.phaseTimer < totalDur - 1.4 &&
                    (anyTargetStillOnBoat || (g.phaseTimer < totalDur - 3.0 && g.phaseTimer >= g.nextLilyFlightTime && occupiedCount < Math.min(6, activeCount)))
                ) {
                    if (startLilySafeFlight(w, h, time, false, true, anyTargetStillOnBoat)) {
                        g.nextLilyFlightTime = g.phaseTimer + (anyTargetStillOnBoat ? 0.9 : 2.3);
                    } else {
                        g.nextLilyFlightTime = g.phaseTimer + 1.8;
                    }
                }

                // Keep LILY_HUNT extra dynamic: characters periodically hop BACK to the boat & fresh players jump OUT!
                if (
                    occupiedCount >= 2 &&
                    g.crocodile.phase !== 'LILY_LUNGE' &&
                    g.escapeJumps.length === 0 &&
                    g.lilyFlights.length === 0 &&
                    g.phaseTimer >= g.nextBoatSwapTime &&
                    g.phaseTimer < totalDur - 2.6
                ) {
                    if (triggerBoatReturnAndSwap(w, h, time)) {
                        g.nextBoatSwapTime = g.phaseTimer + 3.0 + Math.random() * 0.9;
                        g.nextLilyFlightTime = Math.max(g.nextLilyFlightTime, g.phaseTimer + 1.4);
                    } else {
                        g.nextBoatSwapTime = g.phaseTimer + 1.6;
                    }
                }

                // Boat riders watch nervously!
                activeList.forEach((ham, idx) => {
                    if (ham.onLilyPadIndex !== null) return;
                    ham.wobbleAngle = Math.sin(time * 8 + idx) * 0.14;
                    ham.expression = ham.relievedUntil > time ? 'relieved_smug' : 'shocked';
                });

                // Lily pad hamsters react live with funny scared emotions & panic speech bubbles when the crocodile approaches!
                activeList.forEach(ham => {
                    if (ham.onLilyPadIndex === null) return;
                    const pad = g.lotusPads[ham.onLilyPadIndex];
                    if (!pad) return;
                    const pos = getLotusPadScreenPos(pad, ham.onLilyPadIndex, w, h, time, layout);
                    const distToCroc = Math.hypot(g.crocodile.x - pos.x, g.crocodile.y - pos.y);
                    const isStalked = g.crocodile.huntTargetPadIndex === ham.onLilyPadIndex;

                    if (isStalked || distToCroc < 185) {
                        ham.expression = isStalked ? 'terrified' : ham.panicStyle;
                        if (time > ham.speechExpiry && Math.random() < (isStalked ? 0.08 : 0.025)) {
                            ham.speechBubble = LILY_PANIC_QUOTES[Math.floor(Math.random() * LILY_PANIC_QUOTES.length)];
                            ham.speechExpiry = time + 2.1;
                        }
                    } else if (ham.relievedUntil > time) {
                        ham.expression = 'relieved_smug';
                    } else {
                        ham.expression = 'happy';
                    }
                });

                const remSec = Math.max(0, Math.ceil(totalDur - g.phaseTimer));
                if (remSec !== g.lastReportedSec) {
                    g.lastReportedSec = remSec;
                    onStateChangeRef.current?.({
                        phase: 'LILY_HUNT',
                        msg: g.activeBanner || '🐊 THE CROCODILE IS PROWLING THE WATER LILIES!! 😱',
                        eliminatedThisRound: [],
                        activeCount,
                        chaseSecondsLeft: remSec,
                        cameraMode: g.cameraMode
                    });
                }

                // Grand Finale (>10s): Crocodile swims directly to the target hamster and bites them — hamster NEVER jumps into the croc!
                const crocReadyForFinale =
                    g.crocodile.phase !== 'LILY_LUNGE' &&
                    g.lilyFlights.length === 0 &&
                    g.escapeJumps.length === 0;
                if (g.phaseTimer >= totalDur && crocReadyForFinale) {
                    startDirectCrocodileBite(w, h, time);
                }
            } else if (g.state === 'CROCODILE_BITE') {
                // Extended >10s Finale: Crocodile swims to each target hamster and bites them directly!
                g.boatSpeed += (0.55 - g.boatSpeed) * Math.min(1, 2.5 * dt);
                g.boatAngle += g.boatSpeed * dt;
                g.captainPaddlePhase += dt * 4.5;
                g.slowMoFactor = 1.0;

                // Keep targeted hamster terrified in place while others watch nervously
                activeList.forEach((ham, idx) => {
                    if (ham.id === g.biteTargetId) {
                        ham.expression = 'terrified';
                        if (time > ham.speechExpiry) {
                            ham.speechBubble = LILY_PANIC_QUOTES[Math.floor(Math.random() * LILY_PANIC_QUOTES.length)];
                            ham.speechExpiry = time + 1.8;
                        }
                    } else if (ham.onLilyPadIndex !== null) {
                        ham.expression = ham.relievedUntil > time ? 'relieved_smug' : 'shocked';
                    } else {
                        ham.wobbleAngle = Math.sin(time * 6 + idx) * 0.1;
                        ham.expression = 'shocked';
                    }
                });

                const croc = g.crocodile;
                if (croc.phase === 'CHOMP') {
                    croc.chompHoldTimer += dt;
                    if (croc.chompHoldTimer >= 0.62) {
                        if (g.biteQueue.length > 0) {
                            // Swim to the next target hamster and bite them!
                            const nextVictim = g.biteQueue[0];
                            g.biteTargetId = nextVictim.id;
                            nextVictim.expression = 'terrified';
                            nextVictim.speechBubble = "WAIT!! NOT ME TOO!! 😱";
                            nextVictim.speechExpiry = time + 3.0;
                            croc.phase = 'FINAL_APPROACH';
                            croc.huntTargetPadIndex = nextVictim.onLilyPadIndex;
                            croc.huntTimer = 0;
                            croc.biteTimer = 0;
                            croc.orbitDir = 0;
                            const nextMsg = `🐊 NOW THE CROCODILE IS SWIMMING FOR ${nextVictim.name.toUpperCase()}!! 😱`;
                            g.activeBanner = nextMsg;
                            g.bannerExpiry = performance.now() + 2400;
                            soundRef.current.playCrocGrowl();
                            onStateChangeRef.current?.({
                                phase: 'CROCODILE_BITE',
                                msg: nextMsg,
                                eliminatedThisRound: g.biteEliminatedNames,
                                activeCount: g.students.filter(s => !s.eliminated).length,
                                chaseSecondsLeft: 0,
                                cameraMode: g.cameraMode,
                                isMusicPlaying: true
                            });
                        } else {
                            croc.phase = 'HAPPY_CHEW';
                            croc.chewTimer = 0;
                        }
                    }
                } else if (croc.phase === 'HAPPY_CHEW' && croc.chewTimer >= 1.2) {
                    const eliminatedNames = [...g.biteEliminatedNames];
                    g.biteQueue = [];
                    g.biteTargetId = '';
                    arrangeHamstersInBoat(false);
                    g.students.filter(s => !s.eliminated).forEach(ham => {
                        ham.expression = 'happy';
                        ham.wobbleAngle = 0;
                    });
                    soundRef.current.stopTropicalMusic();
                    g.state = 'RESULT';
                    onRoundCompleteRef.current?.(eliminatedNames);
                }
            } else if (g.state === 'LAUNCHING') {
                g.boatAngle += g.boatSpeed * 0.35 * dt;
                let allChomped = true;
                let anyMidAir = false;
                let anyUpcoming = false;

                g.flyingHamsters.forEach(fh => {
                    if (fh.delay > 0) {
                        fh.delay -= dt;
                        allChomped = false;
                        anyUpcoming = true;
                        return;
                    }
                    if (!fh.splashed) {
                        fh.t += dt / 1.18;
                        if (fh.t > 0.22 && fh.t < 0.84) {
                            anyMidAir = true;
                        }
                        if (fh.t >= 1) {
                            fh.t = 1;
                            fh.splashed = true;
                            fh.hamster.eliminated = true;
                            fh.hamster.chompedByCroc = true;
                            fh.hamster.expression = 'shocked';
                            fh.hamster.wobbleAngle = 0;

                            // Crocodile CHOMP impact!
                            const croc = g.crocodile;
                            croc.phase = 'CHOMP';
                            croc.jawOpen = 0;
                            croc.jawTarget = 0;
                            croc.chompImpact = 1.0;
                            croc.chompTextTimer = 1.25;
                            croc.caughtHamsters.push(fh.hamster);
                            g.screenShake = 11;

                            spawnWaterSplash(croc.x, croc.y - 6);
                            spawnSaveSparkles(croc.x, croc.y - 16, true);
                            soundRef.current.playCrocChomp();

                            const chompMsg = `🐊 CHOMP!! ${fh.hamster.name.toUpperCase()} FELL INTO THE CROCODILE'S MOUTH!!`;
                            g.activeBanner = chompMsg;
                            g.bannerExpiry = performance.now() + 2200;
                            const hasMoreTargets = g.flyingHamsters.some(other => !other.splashed);
                            onStateChangeRef.current?.({
                                phase: 'LAUNCHING',
                                msg: chompMsg,
                                eliminatedThisRound: croc.caughtHamsters.map(h => h.name),
                                activeCount: g.students.filter(s => !s.eliminated).length,
                                chaseSecondsLeft: 0,
                                cameraMode: g.cameraMode,
                                isMusicPlaying: hasMoreTargets
                            });
                        } else {
                            allChomped = false;
                            if (g.crocodile.phase === 'CHOMP' && fh.t > 0.15) {
                                g.crocodile.phase = 'OPEN_JAWS';
                                g.crocodile.jawTarget = 1.0;
                            }
                        }
                    }
                });

                g.slowMoFactor = anyMidAir ? 0.48 : 1.0;

                if (allChomped && !anyUpcoming) {
                    if (g.crocodile.phase !== 'HAPPY_CHEW') {
                        g.crocodile.phase = 'HAPPY_CHEW';
                        g.crocodile.chewTimer = 0;
                    }
                    if (g.crocodile.chewTimer >= 1.15) {
                        g.slowMoFactor = 1.0;
                        const eliminatedNames = g.flyingHamsters.map(f => f.hamster.name);
                        g.flyingHamsters = [];
                        arrangeHamstersInBoat(false);
                        g.students.filter(s => !s.eliminated).forEach(ham => {
                            ham.expression = 'happy';
                            ham.wobbleAngle = 0;
                        });
                        soundRef.current.stopTropicalMusic();
                        g.state = 'RESULT';
                        onRoundCompleteRef.current?.(eliminatedNames);
                    }
                }
            }

            for (let i = g.particles.length - 1; i >= 0; i--) {
                const p = g.particles[i];
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                if (p.gravity) p.vy += p.gravity * dt;
                p.life -= dt;
                if (p.life <= 0) g.particles.splice(i, 1);
            }
        };

        // Lush curved coconut palm tree & layered feathered fronds for Hoi An Bay Mau forest
        const drawCoconutPalmTree = (
            baseX: number,
            baseY: number,
            scale: number,
            lean: number,
            sway: number,
            isBackLayer: boolean,
            seed = 0
        ) => {
            ctx.save();
            ctx.translate(baseX, baseY);
            ctx.scale(scale, scale);

            const heightVar = 88 + Math.sin(seed * 3.7) * 18;
            const topX = lean * 30 + sway;
            const topY = -heightVar;

            // Tapered curved coconut trunk polygon for organic silhouette
            const segs = 7;
            const leftPts: { x: number; y: number }[] = [];
            const rightPts: { x: number; y: number }[] = [];
            for (let s = 0; s <= segs; s++) {
                const t = s / segs;
                const inv = 1 - t;
                const cx = 2 * inv * t * (topX * 0.34) + t * t * topX;
                const cy = inv * inv * 10 + 2 * inv * t * (topY * 0.48) + t * t * topY;
                const halfW = (1 - t * 0.52) * 7.2;
                leftPts.push({ x: cx - halfW, y: cy });
                rightPts.push({ x: cx + halfW, y: cy });
            }

            const trunkGrad = ctx.createLinearGradient(-12, 0, topX + 12, topY);
            if (isBackLayer) {
                trunkGrad.addColorStop(0, '#3D2E24');
                trunkGrad.addColorStop(1, '#584434');
            } else {
                trunkGrad.addColorStop(0, '#4E3422');
                trunkGrad.addColorStop(0.55, '#7A5438');
                trunkGrad.addColorStop(1, '#9E7350');
            }
            ctx.fillStyle = trunkGrad;
            ctx.beginPath();
            ctx.moveTo(leftPts[0].x, leftPts[0].y);
            for (let s = 1; s <= segs; s++) ctx.lineTo(leftPts[s].x, leftPts[s].y);
            for (let s = segs; s >= 0; s--) ctx.lineTo(rightPts[s].x, rightPts[s].y);
            ctx.closePath();
            ctx.fill();

            // Sunlit right edge highlight & subtle bark ring ridges on foreground palms
            if (!isBackLayer) {
                ctx.strokeStyle = 'rgba(254, 240, 178, 0.38)';
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.moveTo(rightPts[0].x - 1, rightPts[0].y);
                for (let s = 1; s <= segs; s++) ctx.lineTo(rightPts[s].x - 1, rightPts[s].y);
                ctx.stroke();

                ctx.strokeStyle = 'rgba(48, 28, 16, 0.52)';
                ctx.lineWidth = 1.5;
                for (let s = 1; s < segs; s++) {
                    ctx.beginPath();
                    ctx.moveTo(leftPts[s].x + 1, leftPts[s].y + 1);
                    ctx.lineTo(rightPts[s].x - 1, rightPts[s].y - 1);
                    ctx.stroke();
                }
            }

            // Graceful arching palm fronds radiating from crown (varied angles & sunlit tips)
            ctx.translate(topX, topY);
            const frondAngles = [-2.55, -2.05, -1.52, -0.95, -0.35, 0.18, 0.72];
            frondAngles.forEach((baseAng, idx) => {
                const ang = baseAng + Math.sin(seed * 2.1 + idx * 1.4) * 0.14;
                const frondLen = 52 + ((idx + Math.round(seed)) % 3) * 11;
                const archLift = -14 - (idx % 2) * 8;
                const droop = 22 + (idx % 2) * 8;
                const endX = Math.cos(ang) * frondLen;
                const endY = Math.sin(ang) * frondLen + droop;
                const midX = Math.cos(ang) * frondLen * 0.52;
                const midY = Math.sin(ang) * frondLen * 0.52 + archLift;

                ctx.save();
                const leafGrad = ctx.createLinearGradient(0, 0, endX, endY);
                if (isBackLayer) {
                    leafGrad.addColorStop(0, '#1B493B');
                    leafGrad.addColorStop(0.6, '#2A6B56');
                    leafGrad.addColorStop(1, '#3D886C');
                } else {
                    leafGrad.addColorStop(0, '#1F5A44');
                    leafGrad.addColorStop(0.52, '#3D9970');
                    leafGrad.addColorStop(0.86, '#74C69D');
                    leafGrad.addColorStop(1, '#C5E99B');
                }
                ctx.fillStyle = leafGrad;
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.quadraticCurveTo(midX, midY - 11, endX, endY);
                // Feathered leaflet scallops along underside of frond
                for (let f = 4; f >= 1; f--) {
                    const ft = f / 5;
                    const inv = 1 - ft;
                    const fx = 2 * inv * ft * midX + ft * ft * endX;
                    const fy = 2 * inv * ft * midY + ft * ft * endY;
                    const dropLen = (1 - Math.abs(ft - 0.52) * 1.35) * 15;
                    ctx.lineTo(fx + Math.cos(ang + 0.55) * 4, fy + dropLen);
                    ctx.lineTo(fx - Math.cos(ang) * 4, fy + 2);
                }
                ctx.closePath();
                ctx.fill();

                // Sunlit central frond spine
                ctx.strokeStyle = isBackLayer ? 'rgba(116, 198, 157, 0.25)' : 'rgba(233, 249, 188, 0.55)';
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.quadraticCurveTo(midX, midY - 3, endX * 0.94, endY * 0.94);
                ctx.stroke();
                ctx.restore();
            });

            // Cluster of glossy golden-amber & young-green coconuts under the crown
            if (!isBackLayer) {
                const cocoOffsets: [number, number, string][] = [
                    [-5.5, 5.5, '#C87D20'],
                    [5.5, 4.5, '#D9932B'],
                    [0, 9.5, '#529A48']
                ];
                cocoOffsets.forEach(([cx, cy, cCol]) => {
                    ctx.fillStyle = cCol;
                    ctx.strokeStyle = '#3B2312';
                    ctx.lineWidth = 1.3;
                    ctx.beginPath();
                    ctx.arc(cx, cy, 5.2, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();

                    ctx.fillStyle = 'rgba(255, 250, 224, 0.45)';
                    ctx.beginPath();
                    ctx.arc(cx - 1.6, cy - 1.6, 1.8, 0, Math.PI * 2);
                    ctx.fill();
                });
            }

            ctx.restore();
        };

        // Wooden riverside pier & glowing ribbed Hoi An silk lanterns
        const drawHoiAnRiversidePiersAndLanterns = (w: number, horizonY: number, time: number) => {
            const g = gameRef.current;

            // Left & Right weathered wooden riverside piers
            [0, 1].forEach(side => {
                const isLeft = side === 0;
                const pierW = Math.min(230, w * 0.195);
                const px = isLeft ? 0 : w - pierW;
                const py = horizonY + 4;

                ctx.save();
                const postPositions = isLeft
                    ? [pierW * 0.22, pierW * 0.58, pierW * 0.90]
                    : [px + pierW * 0.10, px + pierW * 0.42, px + pierW * 0.78];

                // Diagonal timber cross-braces between pier posts
                ctx.strokeStyle = '#4B2E19';
                ctx.lineWidth = 3.2;
                ctx.beginPath();
                ctx.moveTo(postPositions[0], py + 4);
                ctx.lineTo(postPositions[1], py + 15);
                ctx.moveTo(postPositions[1], py + 4);
                ctx.lineTo(postPositions[2], py + 15);
                ctx.stroke();

                postPositions.forEach(postX => {
                    // Shimmering vertical water reflection under post
                    const reflGrad = ctx.createLinearGradient(postX, py + 10, postX, py + 44);
                    reflGrad.addColorStop(0, 'rgba(32, 18, 9, 0.36)');
                    reflGrad.addColorStop(1, 'rgba(32, 18, 9, 0)');
                    ctx.fillStyle = reflGrad;
                    ctx.fillRect(postX - 5.5, py + 10, 11, 34);

                    // Subtle ripple ring at waterline
                    ctx.strokeStyle = 'rgba(224, 247, 250, 0.26)';
                    ctx.lineWidth = 1.2;
                    ctx.beginPath();
                    ctx.ellipse(postX, py + 15, 11, 2.8, 0, 0, Math.PI * 2);
                    ctx.stroke();

                    // Weathered teak timber post with sunlit highlight
                    const postGrad = ctx.createLinearGradient(postX - 6, 0, postX + 6, 0);
                    postGrad.addColorStop(0, '#462A16');
                    postGrad.addColorStop(0.6, '#704426');
                    postGrad.addColorStop(1, '#8E5B37');
                    ctx.fillStyle = postGrad;
                    ctx.strokeStyle = '#2B180A';
                    ctx.lineWidth = 1.7;
                    ctx.beginPath();
                    ctx.roundRect(postX - 6, py - 44, 12, 60, 3.5);
                    ctx.fill();
                    ctx.stroke();

                    // Rope lashing band & warm brass post cap
                    ctx.fillStyle = '#D9AE73';
                    ctx.fillRect(postX - 6.5, py - 35, 13, 3);
                    ctx.fillStyle = '#F2C166';
                    ctx.beginPath();
                    ctx.roundRect(postX - 7.5, py - 47, 15, 5, 2);
                    ctx.fill();
                });

                // Wooden boardwalk deck plank with beveled sunlight top edge
                const deckGrad = ctx.createLinearGradient(0, py - 7, 0, py + 9);
                deckGrad.addColorStop(0, '#A36B3B');
                deckGrad.addColorStop(0.45, '#7F4F24');
                deckGrad.addColorStop(1, '#4E2E14');
                ctx.fillStyle = deckGrad;
                ctx.strokeStyle = '#2E190B';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.roundRect(isLeft ? -8 : px, py - 6, pierW + 8, 14, 4);
                ctx.fill();
                ctx.stroke();

                // Sunlit top bevel highlight & plank seam lines
                ctx.strokeStyle = 'rgba(255, 236, 194, 0.34)';
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.moveTo(isLeft ? 0 : px + 3, py - 4.2);
                ctx.lineTo(isLeft ? pierW - 3 : w, py - 4.2);
                ctx.stroke();

                ctx.strokeStyle = 'rgba(43, 24, 10, 0.38)';
                ctx.lineWidth = 1.2;
                for (let sx = (isLeft ? 18 : px + 18); sx < (isLeft ? pierW - 10 : w - 10); sx += 26) {
                    ctx.beginPath();
                    ctx.moveTo(sx, py - 5);
                    ctx.lineTo(sx, py + 7);
                    ctx.stroke();
                }

                // Graceful draped lantern cord between posts
                ctx.strokeStyle = '#2B180A';
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.moveTo(postPositions[0], py - 39);
                ctx.quadraticCurveTo((postPositions[0] + postPositions[1]) * 0.5, py - 24, postPositions[1], py - 38);
                ctx.quadraticCurveTo((postPositions[1] + postPositions[2]) * 0.5, py - 24, postPositions[2], py - 39);
                ctx.stroke();
                ctx.restore();
            });

            // Glowing ribbed Hoi An silk lanterns with shimmering water reflections
            g.lanterns.forEach((lan, idx) => {
                const swayX = Math.sin(time * 1.8 + lan.phase) * 2.8;
                const lx = lan.xRatio * w + swayX;
                const ly = horizonY + lan.yOffset;
                const glowPulse = 0.88 + Math.sin(time * 3.1 + idx * 1.3) * 0.12;

                ctx.save();
                // Shimmering rippled water reflection beneath each lantern
                const reflGrad = ctx.createRadialGradient(lx, horizonY + 28, 2, lx, horizonY + 32, 34);
                reflGrad.addColorStop(0, lan.color + '77');
                reflGrad.addColorStop(0.55, lan.color + '2A');
                reflGrad.addColorStop(1, 'rgba(255, 209, 102, 0)');
                ctx.fillStyle = reflGrad;
                ctx.beginPath();
                ctx.ellipse(lx, horizonY + 30, 30, 12, 0, 0, Math.PI * 2);
                ctx.fill();

                for (let r = 0; r < 3; r++) {
                    const rw = (15 - r * 3.5) + Math.sin(time * 4 + idx + r) * 2;
                    ctx.fillStyle = lan.color + (r === 0 ? '66' : '44');
                    ctx.beginPath();
                    ctx.ellipse(lx + Math.sin(time * 3 + r) * 2, horizonY + 22 + r * 6, rw, 1.7, 0, 0, Math.PI * 2);
                    ctx.fill();
                }

                // Warm outer candlelight halo
                const glowGrad = ctx.createRadialGradient(lx, ly, 2, lx, ly, 28 * glowPulse);
                glowGrad.addColorStop(0, 'rgba(255, 250, 232, 0.95)');
                glowGrad.addColorStop(0.42, lan.color + '88');
                glowGrad.addColorStop(1, 'rgba(255, 209, 102, 0)');
                ctx.fillStyle = glowGrad;
                ctx.beginPath();
                ctx.arc(lx, ly, 28 * glowPulse, 0, Math.PI * 2);
                ctx.fill();

                // Hanging thread up to cord
                ctx.strokeStyle = 'rgba(43, 24, 10, 0.65)';
                ctx.lineWidth = 1.1;
                ctx.beginPath();
                ctx.moveTo(lx, ly - 17);
                ctx.lineTo(lx, ly - 9);
                ctx.stroke();

                // Silk oval lantern body with warm inner gradient & delicate bamboo ribs
                const bodyGrad = ctx.createRadialGradient(lx, ly - 1, 1.5, lx, ly, 11);
                bodyGrad.addColorStop(0, '#FFFBEB');
                bodyGrad.addColorStop(0.45, lan.color);
                bodyGrad.addColorStop(1, lan.color);
                ctx.fillStyle = bodyGrad;
                ctx.strokeStyle = '#3B2312';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.ellipse(lx, ly, 10.5, 8.8, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                ctx.strokeStyle = 'rgba(59, 35, 18, 0.32)';
                ctx.lineWidth = 0.9;
                ctx.beginPath();
                ctx.ellipse(lx, ly, 4.8, 8.6, 0, 0, Math.PI * 2);
                ctx.stroke();

                // Gold filigree caps & swaying crimson silk tassel
                ctx.fillStyle = '#F6C453';
                ctx.beginPath();
                ctx.roundRect(lx - 4.5, ly - 10.5, 9, 2.8, 1);
                ctx.roundRect(lx - 4.5, ly + 7.5, 9, 2.8, 1);
                ctx.fill();

                ctx.strokeStyle = '#E63946';
                ctx.lineWidth = 2;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(lx, ly + 10.5);
                ctx.quadraticCurveTo(lx + Math.sin(time * 3 + idx) * 1.5, ly + 14, lx + Math.sin(time * 3 + idx) * 2.5, ly + 18);
                ctx.stroke();
                ctx.restore();
            });
        };

        const drawTropicalLagoon = (w: number, h: number, time: number) => {
            const g = gameRef.current;
            const horizonY = Math.max(130, h * 0.25);

            // Golden-afternoon Hoi An sky gradient
            const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
            skyGrad.addColorStop(0, '#238ED1');
            skyGrad.addColorStop(0.36, '#5CC3E8');
            skyGrad.addColorStop(0.68, '#B6EDF7');
            skyGrad.addColorStop(0.89, '#FCE9A8');
            skyGrad.addColorStop(1, '#F9D17A');
            ctx.fillStyle = skyGrad;
            ctx.fillRect(0, 0, w, horizonY);

            // Glowing tropical sun with subtle volumetric golden sunbeams
            const sunX = w * 0.80;
            const sunY = horizonY * 0.42;
            ctx.save();
            ctx.translate(sunX, sunY);

            // Soft diagonal atmospheric rays
            for (let r = 0; r < 5; r++) {
                const rayAngle = 1.9 + r * 0.28 + Math.sin(time * 0.25 + r) * 0.03;
                ctx.save();
                ctx.rotate(rayAngle);
                const rayGrad = ctx.createLinearGradient(0, 0, 260, 0);
                rayGrad.addColorStop(0, 'rgba(255, 248, 205, 0.16)');
                rayGrad.addColorStop(1, 'rgba(255, 248, 205, 0)');
                ctx.fillStyle = rayGrad;
                ctx.beginPath();
                ctx.moveTo(0, -10);
                ctx.lineTo(260, -34);
                ctx.lineTo(260, 34);
                ctx.lineTo(0, 10);
                ctx.closePath();
                ctx.fill();
                ctx.restore();
            }

            const sunGlow = ctx.createRadialGradient(0, 0, 14, 0, 0, 165);
            sunGlow.addColorStop(0, 'rgba(255, 252, 236, 0.98)');
            sunGlow.addColorStop(0.28, 'rgba(254, 233, 146, 0.52)');
            sunGlow.addColorStop(0.62, 'rgba(252, 211, 105, 0.16)');
            sunGlow.addColorStop(1, 'rgba(252, 211, 105, 0)');
            ctx.fillStyle = sunGlow;
            ctx.beginPath();
            ctx.arc(0, 0, 165, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#FFFDF2';
            ctx.beginPath();
            ctx.arc(0, 0, 28, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            // Painterly drifting tropical clouds with sunlit cream tops & warm underbellies
            const cloudConfigs = [
                { offset: 0.08, y: 0.26, scale: 1.05, speed: 7 },
                { offset: 0.36, y: 0.18, scale: 0.82, speed: 5.5 },
                { offset: 0.62, y: 0.30, scale: 1.15, speed: 8.5 },
                { offset: 0.89, y: 0.20, scale: 0.74, speed: 6.2 }
            ];
            cloudConfigs.forEach(cc => {
                const cx = ((cc.offset * w + time * cc.speed) % (w + 260)) - 130;
                const cy = horizonY * cc.y;
                ctx.save();
                ctx.translate(cx, cy);
                ctx.scale(cc.scale, cc.scale);

                const cloudGrad = ctx.createLinearGradient(0, -24, 0, 14);
                cloudGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
                cloudGrad.addColorStop(0.68, 'rgba(255, 250, 238, 0.84)');
                cloudGrad.addColorStop(1, 'rgba(253, 226, 178, 0.52)');
                ctx.fillStyle = cloudGrad;
                ctx.beginPath();
                ctx.moveTo(-42, 10);
                ctx.quadraticCurveTo(-48, -4, -30, -8);
                ctx.quadraticCurveTo(-22, -26, 0, -22);
                ctx.quadraticCurveTo(20, -32, 36, -12);
                ctx.quadraticCurveTo(54, -10, 56, 6);
                ctx.quadraticCurveTo(52, 12, 36, 12);
                ctx.lineTo(-34, 12);
                ctx.closePath();
                ctx.fill();
                ctx.restore();
            });

            // Distant gliding seabirds near the sunlit horizon
            ctx.save();
            ctx.strokeStyle = 'rgba(38, 70, 83, 0.45)';
            ctx.lineWidth = 1.6;
            ctx.lineCap = 'round';
            for (let b = 0; b < 3; b++) {
                const bx = ((w * (0.28 + b * 0.21) + time * (16 + b * 4)) % (w + 80)) - 40;
                const by = horizonY * (0.28 + (b % 2) * 0.14) + Math.sin(time * 2.2 + b) * 4;
                const flap = Math.sin(time * 6.5 + b * 2.1) * 4.2;
                ctx.beginPath();
                ctx.moveTo(bx - 7, by + flap);
                ctx.quadraticCurveTo(bx - 3, by - 3.5, bx, by);
                ctx.quadraticCurveTo(bx + 3, by - 3.5, bx + 7, by + flap);
                ctx.stroke();
            }
            ctx.restore();

            // Two-layer misty limestone karst mountains (Marble Mountains / Hoi An backdrop)
            const farHillGrad = ctx.createLinearGradient(0, horizonY - 82, 0, horizonY);
            farHillGrad.addColorStop(0, 'rgba(65, 134, 136, 0.34)');
            farHillGrad.addColorStop(1, 'rgba(218, 232, 185, 0.18)');
            ctx.fillStyle = farHillGrad;
            ctx.beginPath();
            ctx.moveTo(0, horizonY);
            for (let mx = 0; mx <= w + 180; mx += 180) {
                const mh = 54 + Math.sin(mx * 0.009 + 1.2) * 26;
                ctx.quadraticCurveTo(mx - 90, horizonY - mh, mx, horizonY);
            }
            ctx.closePath();
            ctx.fill();

            const nearHillGrad = ctx.createLinearGradient(0, horizonY - 48, 0, horizonY);
            nearHillGrad.addColorStop(0, 'rgba(42, 114, 92, 0.36)');
            nearHillGrad.addColorStop(1, 'rgba(42, 114, 92, 0.08)');
            ctx.fillStyle = nearHillGrad;
            ctx.beginPath();
            ctx.moveTo(0, horizonY);
            for (let mx = -40; mx <= w + 140; mx += 130) {
                const mh = 32 + Math.cos(mx * 0.015) * 18;
                ctx.quadraticCurveTo(mx - 65, horizonY - mh, mx, horizonY);
            }
            ctx.closePath();
            ctx.fill();

            // Organic Bay Mau Hoi An Coconut Palm Grove (varied spacing, heights, leans & natural clusters)
            const backSpacing = 88;
            const backCount = Math.ceil(w / backSpacing) + 2;
            for (let i = 0; i < backCount; i++) {
                const jitter = Math.sin(i * 4.3) * 24;
                const px = i * backSpacing - 24 + jitter;
                const scale = 0.68 + ((Math.sin(i * 2.7) + 1) * 0.5) * 0.22;
                const sway = Math.sin(time * 1.15 + i * 0.9) * 3.5;
                const lean = Math.sin(i * 1.9 + 0.4) * 0.62;
                drawCoconutPalmTree(px, horizonY + 5, scale, lean, sway, true, i + 11);
            }

            // Dense low nipa water-palm bushes tucked along the lush mangrove shoreline
            ctx.save();
            const bushSpacing = 54;
            for (let bx = -10; bx <= w + 40; bx += bushSpacing) {
                const seed = bx * 0.07;
                const bW = 28 + Math.sin(seed * 3.1) * 9;
                const bH = 18 + Math.cos(seed * 2.3) * 6;
                const bushGrad = ctx.createLinearGradient(bx, horizonY - bH, bx, horizonY + 4);
                bushGrad.addColorStop(0, '#52B788');
                bushGrad.addColorStop(0.55, '#2D6A4F');
                bushGrad.addColorStop(1, '#1B4332');
                ctx.fillStyle = bushGrad;
                ctx.beginPath();
                ctx.ellipse(bx, horizonY + 1, bW, bH, 0, Math.PI, 0);
                ctx.fill();
            }
            ctx.restore();

            const frontSpacing = 112;
            const frontCount = Math.ceil(w / frontSpacing) + 2;
            for (let i = 0; i < frontCount; i++) {
                const jitter = Math.cos(i * 3.1 + 0.7) * 28;
                const px = i * frontSpacing + 22 + jitter;
                const scale = 0.80 + ((Math.cos(i * 2.2) + 1) * 0.5) * 0.24;
                const sway = Math.cos(time * 1.45 + i * 1.1) * 4.5;
                const lean = Math.cos(i * 2.4) * 0.65;
                drawCoconutPalmTree(px, horizonY + 9, scale, lean, sway, false, i + 37);
            }

            // Rich mossy riverbank edge with sunlit grassy highlight
            const bankGrad = ctx.createLinearGradient(0, horizonY - 2, 0, horizonY + 11);
            bankGrad.addColorStop(0, '#62B87F');
            bankGrad.addColorStop(0.28, '#2D6A4F');
            bankGrad.addColorStop(0.65, '#4A311E');
            bankGrad.addColorStop(1, '#133429');
            ctx.fillStyle = bankGrad;
            ctx.fillRect(0, horizonY - 1, w, 11);

            // Crystal emerald-to-cerulean tropical lagoon water gradient
            const waterGrad = ctx.createLinearGradient(0, horizonY + 8, 0, h);
            waterGrad.addColorStop(0, '#133C31');
            waterGrad.addColorStop(0.09, '#1B5E52');
            waterGrad.addColorStop(0.24, '#119895');
            waterGrad.addColorStop(0.54, '#12B3C8');
            waterGrad.addColorStop(0.84, '#0D94BE');
            waterGrad.addColorStop(1, '#086EA4');
            ctx.fillStyle = waterGrad;
            ctx.fillRect(0, horizonY + 8, w, h - horizonY);

            // Soft shoreline canopy reflection band on upper water
            const shoreReflGrad = ctx.createLinearGradient(0, horizonY + 8, 0, horizonY + 68);
            shoreReflGrad.addColorStop(0, 'rgba(19, 60, 49, 0.55)');
            shoreReflGrad.addColorStop(0.55, 'rgba(29, 98, 82, 0.22)');
            shoreReflGrad.addColorStop(1, 'rgba(17, 152, 149, 0)');
            ctx.fillStyle = shoreReflGrad;
            ctx.fillRect(0, horizonY + 8, w, 64);

            // Warm golden sunlight reflection trail dancing across the lagoon from the sun
            const shimmerGrad = ctx.createRadialGradient(sunX, horizonY + 34, 12, sunX, horizonY + 210, w * 0.36);
            shimmerGrad.addColorStop(0, 'rgba(255, 245, 178, 0.34)');
            shimmerGrad.addColorStop(0.42, 'rgba(186, 246, 252, 0.16)');
            shimmerGrad.addColorStop(1, 'rgba(18, 179, 200, 0)');
            ctx.fillStyle = shimmerGrad;
            ctx.fillRect(0, horizonY + 8, w, h - horizonY);

            // Subtle dappled sunlit water caustics & gentle specular sparkles
            ctx.save();
            for (let c = 0; c < 14; c++) {
                const depthP = Math.pow((c + 0.5) / 14, 1.35);
                const cy = horizonY + 26 + depthP * (h - horizonY - 46);
                const drift = Math.sin(time * (0.7 + depthP * 0.6) + c * 2.1) * 34;
                const cx = ((c * 193.7) % w) + drift;
                const rx = 38 + depthP * 64;
                const ry = 5 + depthP * 11;
                ctx.fillStyle = `rgba(186, 246, 255, ${0.045 + depthP * 0.045})`;
                ctx.beginPath();
                ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
                ctx.fill();
            }

            // Crisp twinkling sunlit diamond glints on the lagoon surface
            for (let s = 0; s < 16; s++) {
                const twinkle = Math.max(0, Math.sin(time * 2.6 + s * 1.9));
                if (twinkle < 0.35) continue;
                const gx = ((s * 0.068 + 0.04) * w + Math.sin(time * 0.4 + s) * 18) % w;
                const gy = horizonY + 24 + (((s * 37) % 100) / 100) * (h - horizonY - 54);
                const sz = (1.6 + twinkle * 2.8) * (0.7 + ((gy - horizonY) / h) * 0.6);
                ctx.fillStyle = `rgba(255, 253, 232, ${(twinkle - 0.35) * 0.72})`;
                ctx.beginPath();
                ctx.moveTo(gx, gy - sz);
                ctx.lineTo(gx + sz * 0.36, gy - sz * 0.25);
                ctx.lineTo(gx + sz * 1.35, gy);
                ctx.lineTo(gx + sz * 0.36, gy + sz * 0.25);
                ctx.lineTo(gx, gy + sz);
                ctx.lineTo(gx - sz * 0.36, gy + sz * 0.25);
                ctx.lineTo(gx - sz * 1.35, gy);
                ctx.lineTo(gx - sz * 0.36, gy - sz * 0.25);
                ctx.closePath();
                ctx.fill();
            }
            ctx.restore();

            // Calico Koi Fish gliding beneath the clear lagoon surface with fins & soft shadows
            ctx.save();
            g.koiShadows.forEach((koi, idx) => {
                const a = koi.angle + time * koi.speed;
                const kx = w * 0.5 + Math.cos(a) * (w * koi.dist);
                const ky = h * 0.6 + Math.sin(a) * (h * 0.22);
                const heading = a + (koi.speed > 0 ? Math.PI / 2 : -Math.PI / 2);
                const tailWiggle = Math.sin(time * 7.5 + idx * 1.4) * 4.2;

                ctx.save();
                ctx.translate(kx, ky);
                ctx.rotate(heading);

                // Soft submerged shadow
                ctx.fillStyle = 'rgba(6, 42, 54, 0.20)';
                ctx.beginPath();
                ctx.ellipse(2, 5, koi.size * 1.04, koi.size * 0.42, 0, 0, Math.PI * 2);
                ctx.fill();

                // Translucent pectoral fins
                const isOrangeKoi = idx % 2 === 0;
                ctx.fillStyle = isOrangeKoi ? 'rgba(255, 198, 130, 0.42)' : 'rgba(255, 250, 240, 0.44)';
                ctx.beginPath();
                ctx.ellipse(koi.size * 0.14, -koi.size * 0.46, koi.size * 0.34, koi.size * 0.18, -0.5, 0, Math.PI * 2);
                ctx.ellipse(koi.size * 0.14, koi.size * 0.46, koi.size * 0.34, koi.size * 0.18, 0.5, 0, Math.PI * 2);
                ctx.fill();

                // Graceful Koi body
                ctx.fillStyle = isOrangeKoi ? 'rgba(249, 132, 74, 0.52)' : 'rgba(255, 244, 224, 0.50)';
                ctx.beginPath();
                ctx.ellipse(0, 0, koi.size, koi.size * 0.40, 0, 0, Math.PI * 2);
                ctx.fill();

                // Calico dorsal spot accent
                ctx.fillStyle = isOrangeKoi ? 'rgba(255, 248, 232, 0.52)' : 'rgba(239, 71, 67, 0.48)';
                ctx.beginPath();
                ctx.ellipse(koi.size * 0.16, -koi.size * 0.04, koi.size * 0.42, koi.size * 0.22, 0.15, 0, Math.PI * 2);
                ctx.fill();

                // Flowing forked Koi tail
                ctx.fillStyle = isOrangeKoi ? 'rgba(255, 180, 110, 0.48)' : 'rgba(255, 244, 224, 0.46)';
                ctx.beginPath();
                ctx.moveTo(-koi.size * 0.78, 0);
                ctx.quadraticCurveTo(-koi.size * 1.15, -4 + tailWiggle * 0.5, -koi.size * 1.52, -6.5 + tailWiggle);
                ctx.lineTo(-koi.size * 1.24, tailWiggle * 0.35);
                ctx.lineTo(-koi.size * 1.52, 6.5 + tailWiggle);
                ctx.quadraticCurveTo(-koi.size * 1.15, 4 + tailWiggle * 0.5, -koi.size * 0.78, 0);
                ctx.closePath();
                ctx.fill();
                ctx.restore();
            });
            ctx.restore();

            // Delicate sunlit water ripple ribbons
            ctx.save();
            for (let i = 1; i <= 10; i++) {
                const p = Math.pow(i / 10, 1.5);
                const wy = horizonY + 18 + p * (h - horizonY - 26);
                const waveSpan = 68 + p * 115;
                const alpha = 0.06 + p * 0.11;
                ctx.strokeStyle = `rgba(224, 248, 255, ${alpha})`;
                ctx.lineWidth = 1.2 + p * 1.7;
                ctx.lineCap = 'round';
                ctx.beginPath();
                for (let x = -40; x < w + 60; x += waveSpan * 2.05) {
                    const drift = Math.sin(time * (0.95 + p * 0.7) + i * 2.1) * 28 * (i % 2 === 0 ? 1 : -1);
                    const wx = x + drift;
                    ctx.moveTo(wx, wy);
                    ctx.bezierCurveTo(
                        wx + waveSpan * 0.33,
                        wy - 4.2 * p,
                        wx + waveSpan * 0.66,
                        wy + 4.2 * p,
                        wx + waveSpan,
                        wy
                    );
                }
                ctx.stroke();
            }
            ctx.restore();

            // Wooden piers & glowing Hoi An lanterns along the riverbanks
            drawHoiAnRiversidePiersAndLanterns(w, horizonY, time);

            // Lush Botanical 3D Lotus Pads & Multi-Layered Blooming Lotus Flowers (interactive safe landing zones!)
            const padLayout = getBoatLayoutMetrics(w, h);
            g.lotusPads.forEach((pad, idx) => {
                const pos = getLotusPadScreenPos(pad, idx, w, h, time, padLayout);
                const px = pos.x;
                const py = pos.y + pad.bounce * 8;
                const pr = pos.r * (1 + pad.bounce * 0.16);
                const isOccupied = pad.occupantId !== null;
                ctx.save();
                ctx.translate(px, py);

                // Expanding splash ripple when a student lands safely
                if (pad.ripple > 0) {
                    const expand = 1 - pad.ripple;
                    ctx.strokeStyle = `rgba(134, 239, 172, ${pad.ripple * 0.85})`;
                    ctx.lineWidth = 3.0 * pad.ripple;
                    ctx.beginPath();
                    ctx.ellipse(0, 3, pr * (1.2 + expand * 1.45), pr * (0.68 + expand * 0.82), 0, 0, Math.PI * 2);
                    ctx.stroke();

                    ctx.strokeStyle = `rgba(255, 255, 255, ${pad.ripple * 0.88})`;
                    ctx.lineWidth = 1.8;
                    ctx.beginPath();
                    ctx.ellipse(0, 3, pr * (1.05 + expand * 0.95), pr * (0.60 + expand * 0.54), 0, 0, Math.PI * 2);
                    ctx.stroke();
                }

                // Gentle ambient ripple ring around lotus pad (emerald-gold shimmer when occupied!)
                ctx.strokeStyle = isOccupied ? 'rgba(52, 211, 153, 0.82)' : 'rgba(224, 248, 255, 0.34)';
                ctx.lineWidth = isOccupied ? 2.5 : 1.3;
                ctx.beginPath();
                ctx.ellipse(0, 2, pr * 1.24, pr * 0.69, 0, 0, Math.PI * 2);
                ctx.stroke();

                ctx.scale(1, 0.58);
                ctx.rotate(pad.rot + Math.sin(time * 0.8 + idx) * 0.08);

                // Soft submerged shadow beneath lily pad
                ctx.fillStyle = 'rgba(5, 36, 48, 0.30)';
                ctx.beginPath();
                ctx.arc(3, 7, pr * 1.02, 0.25, Math.PI * 2 - 0.25);
                ctx.lineTo(3, 7);
                ctx.closePath();
                ctx.fill();

                // Rich sunlit botanical lily pad gradient
                const padGrad = ctx.createRadialGradient(-pr * 0.22, -pr * 0.22, 2, 0, 0, pr);
                padGrad.addColorStop(0, isOccupied ? '#B7E4C7' : '#80D4A2');
                padGrad.addColorStop(0.62, '#3D9970');
                padGrad.addColorStop(0.92, '#23644B');
                padGrad.addColorStop(1, '#174433');
                ctx.fillStyle = padGrad;
                ctx.strokeStyle = isOccupied ? '#D8F3DC' : 'rgba(18, 56, 42, 0.85)';
                ctx.lineWidth = isOccupied ? 2.6 : 1.9;
                ctx.beginPath();
                ctx.arc(0, 0, pr, 0.25, Math.PI * 2 - 0.25);
                ctx.lineTo(0, 0);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                // Delicate radial leaf veins + glistening morning dewdrop
                ctx.strokeStyle = 'rgba(216, 243, 220, 0.36)';
                ctx.lineWidth = 1.1;
                for (let v = 0; v < 7; v++) {
                    const va = 0.55 + (v / 7) * (Math.PI * 2 - 1.05);
                    ctx.beginPath();
                    ctx.moveTo(0, 0);
                    ctx.lineTo(Math.cos(va) * pr * 0.84, Math.sin(va) * pr * 0.84);
                    ctx.stroke();
                }

                // Tiny sunlit dewdrop on the lily pad
                ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
                ctx.beginPath();
                ctx.ellipse(-pr * 0.46, pr * 0.22, pr * 0.08, pr * 0.06, -0.3, 0, Math.PI * 2);
                ctx.fill();

                if (pad.flower) {
                    const flowerOffset = isOccupied ? pr * 0.42 : 0;
                    ctx.save();
                    ctx.translate(flowerOffset, -flowerOffset * 0.3);
                    const fScale = isOccupied ? 0.72 : 1;
                    ctx.scale(fScale, fScale);

                    // Soft blossom shadow on leaf
                    ctx.fillStyle = 'rgba(16, 48, 36, 0.24)';
                    ctx.beginPath();
                    ctx.arc(2, 4, pr * 0.46, 0, Math.PI * 2);
                    ctx.fill();

                    // Outer ring of lush lotus petals with delicate rose-tint shading
                    ctx.strokeStyle = 'rgba(92, 44, 58, 0.42)';
                    ctx.lineWidth = 1.1;
                    for (let p = 0; p < 8; p++) {
                        const pa = (p / 8) * Math.PI * 2;
                        ctx.save();
                        ctx.rotate(pa);
                        const petGrad = ctx.createLinearGradient(0, 0, pr * 0.56, 0);
                        petGrad.addColorStop(0, '#FFFDF7');
                        petGrad.addColorStop(0.55, pad.flower);
                        petGrad.addColorStop(1, pad.flower);
                        ctx.fillStyle = petGrad;
                        ctx.beginPath();
                        ctx.ellipse(pr * 0.31, 0, pr * 0.26, pr * 0.13, 0, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.stroke();
                        ctx.restore();
                    }

                    // Inner crown of smaller sunlit cream-tipped petals
                    for (let p = 0; p < 6; p++) {
                        const pa = (p / 6) * Math.PI * 2 + 0.3;
                        ctx.save();
                        ctx.rotate(pa);
                        ctx.fillStyle = '#FFF7EB';
                        ctx.strokeStyle = 'rgba(130, 68, 84, 0.32)';
                        ctx.lineWidth = 0.9;
                        ctx.beginPath();
                        ctx.ellipse(pr * 0.18, 0, pr * 0.16, pr * 0.09, 0, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.stroke();
                        ctx.restore();
                    }

                    // Warm golden glowing lotus stamen center
                    const stamenGrad = ctx.createRadialGradient(-1, -1, 1, 0, 0, pr * 0.16);
                    stamenGrad.addColorStop(0, '#FFF3B0');
                    stamenGrad.addColorStop(0.65, '#F5B700');
                    stamenGrad.addColorStop(1, '#D97706');
                    ctx.fillStyle = stamenGrad;
                    ctx.beginPath();
                    ctx.arc(0, 0, pr * 0.15, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                }
                ctx.restore();
            });

            // Distant background basket boats with striped Hoi An parasols & reflections
            g.bgBoats.forEach(b => {
                const bx = w * b.xRatio + Math.sin(time * 0.5 + b.phase) * 18;
                const by = horizonY + b.yOffset + Math.cos(time * 2 + b.phase) * 2.5;
                ctx.save();
                ctx.translate(bx, by);
                ctx.scale(0.46, 0.46);

                // Soft water shadow & reflection
                ctx.fillStyle = 'rgba(8, 42, 54, 0.28)';
                ctx.beginPath();
                ctx.ellipse(0, 26, 56, 13, 0, 0, Math.PI * 2);
                ctx.fill();

                ctx.strokeStyle = 'rgba(224, 248, 255, 0.42)';
                ctx.lineWidth = 2.2;
                ctx.beginPath();
                ctx.ellipse(0, 18, 68, 14, 0, 0, Math.PI * 2);
                ctx.stroke();

                // Woven curved basket boat hull
                const hullGrad = ctx.createLinearGradient(-45, 0, 45, 36);
                hullGrad.addColorStop(0, '#4A2C17');
                hullGrad.addColorStop(0.55, '#6E4526');
                hullGrad.addColorStop(1, '#3A2110');
                ctx.fillStyle = hullGrad;
                ctx.strokeStyle = '#2B180A';
                ctx.lineWidth = 2.8;
                ctx.beginPath();
                ctx.arc(0, 0, 50, 0, Math.PI);
                ctx.fill();
                ctx.stroke();

                // Painted colorful boat rim
                ctx.fillStyle = b.color;
                ctx.beginPath();
                ctx.ellipse(0, 0, 53, 14, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                // Bamboo parasol pole
                ctx.strokeStyle = '#4A2C17';
                ctx.lineWidth = 3.8;
                ctx.beginPath();
                ctx.moveTo(-8, 0);
                ctx.lineTo(-14, -56);
                ctx.stroke();

                // Scalloped Hoi An parasol with cream center stripe
                ctx.fillStyle = b.umbrella;
                ctx.strokeStyle = '#3B2312';
                ctx.lineWidth = 2.6;
                ctx.beginPath();
                ctx.arc(-14, -44, 38, Math.PI, 0);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                ctx.fillStyle = 'rgba(255, 250, 236, 0.65)';
                ctx.beginPath();
                ctx.moveTo(-14, -82);
                ctx.quadraticCurveTo(-24, -62, -26, -44);
                ctx.lineTo(-2, -44);
                ctx.quadraticCurveTo(-4, -62, -14, -82);
                ctx.closePath();
                ctx.fill();
                ctx.restore();
            });
        };

        // Smart multi-pass collision solver with safe viewport clamping so every student name stays readable
        const resolveNameTagCollisions = (
            tags: NameTagItem[],
            fontCtx: CanvasRenderingContext2D,
            bounds: { left: number; right: number; top: number; bottom: number }
        ) => {
            const boxes = tags.map(t => {
                const fontSize = t.fontSize || (t.isCaptain ? 14 : 13.5);
                const paddingX = t.paddingX ?? 9.5;
                const boxH = t.boxH ?? (t.isCaptain ? 25 : 23);
                const label = t.displayText ?? t.name;
                fontCtx.font = t.isCaptain || t.priority === 'spotlight'
                    ? `900 ${fontSize}px 'Fredoka', 'Nunito', 'Segoe UI', sans-serif`
                    : `800 ${fontSize}px 'Fredoka', 'Nunito', 'Segoe UI', sans-serif`;
                const textW = fontCtx.measureText(label).width;
                const dotSpace = !t.isCaptain && t.accentColor ? 10 : 0;
                const maxW = t.maxWidth ?? 215;
                return {
                    tag: t,
                    w: Math.min(maxW, textW + paddingX * 2 + dotSpace),
                    h: boxH + 2
                };
            });

            const passes = tags.length > 32 ? 10 : tags.length > 18 ? 8 : 6;
            for (let pass = 0; pass < passes; pass++) {
                for (let i = 0; i < boxes.length; i++) {
                    for (let j = i + 1; j < boxes.length; j++) {
                        const a = boxes[i];
                        const b = boxes[j];
                        const dx = b.tag.x - a.tag.x;
                        const dy = b.tag.y - a.tag.y;
                        const minW = (a.w + b.w) * 0.51;
                        const minH = (a.h + b.h) * 0.54;

                        if (Math.abs(dx) < minW && Math.abs(dy) < minH) {
                            const overlapY = minH - Math.abs(dy);
                            const overlapX = minW - Math.abs(dx);
                            const aWeight = a.tag.isCaptain || a.tag.priority === 'spotlight' ? 0.22 : 0.5;
                            const bWeight = b.tag.isCaptain || b.tag.priority === 'spotlight' ? 0.22 : 0.5;
                            const wSum = aWeight + bWeight;
                            const aRatio = aWeight / wSum;
                            const bRatio = bWeight / wSum;

                            if (overlapY <= overlapX * 1.15) {
                                const dirY = dy === 0 ? (i % 2 === 0 ? 1 : -1) : (dy > 0 ? 1 : -1);
                                const push = overlapY * 0.96;
                                a.tag.y -= push * aRatio * dirY;
                                b.tag.y += push * bRatio * dirY;
                            } else {
                                const dirX = dx === 0 ? (i % 2 === 0 ? 1 : -1) : (dx > 0 ? 1 : -1);
                                const push = overlapX * 0.85;
                                a.tag.x -= push * aRatio * dirX;
                                b.tag.x += push * bRatio * dirX;
                            }
                        }
                    }
                }

                // Gentle spring toward original hamster anchor + strict safe-viewport clamping
                for (let i = 0; i < boxes.length; i++) {
                    const box = boxes[i];
                    box.tag.x += (box.tag.anchorX - box.tag.x) * 0.08;
                    box.tag.y += (box.tag.anchorY - box.tag.y) * 0.08;

                    const halfW = box.w * 0.5;
                    const halfH = box.h * 0.5;
                    const minX = bounds.left + halfW;
                    const maxX = Math.max(minX, bounds.right - halfW);
                    const minY = bounds.top + halfH;
                    const maxY = Math.max(minY, bounds.bottom - halfH);

                    box.tag.x = Math.max(minX, Math.min(maxX, box.tag.x));
                    box.tag.y = Math.max(minY, Math.min(maxY, box.tag.y));
                }
            }
        };

        const drawNameTag = (item: NameTagItem) => {
            ctx.save();
            const isSpotlight = item.priority === 'spotlight';
            const fontSize = item.fontSize ?? (isSpotlight ? 15.5 : item.isCaptain ? 14 : 13.5);
            const paddingX = item.paddingX ?? (isSpotlight ? 12 : 9.5);
            const boxH = item.boxH ?? (isSpotlight ? 28 : item.isCaptain ? 25 : 23);
            const label = item.displayText ?? item.name;

            ctx.font = item.isCaptain || isSpotlight
                ? `900 ${fontSize}px 'Fredoka', 'Nunito', 'Segoe UI', sans-serif`
                : `800 ${fontSize}px 'Fredoka', 'Nunito', 'Segoe UI', sans-serif`;

            const hasDot = !item.isCaptain && Boolean(item.accentColor);
            const dotSpace = hasDot ? 10 : 0;
            const metrics = ctx.measureText(label);
            const boxW = Math.min(item.maxWidth ?? 240, metrics.width + paddingX * 2 + dotSpace);
            const radius = Math.min(11, boxH * 0.48);

            // Subtle tether line + tiny anchor pip if anti-overlap nudged the tag away from its hamster
            const distMoved = Math.hypot(item.x - item.anchorX, item.y - item.anchorY);
            if (distMoved > 7 && !isSpotlight) {
                ctx.strokeStyle = 'rgba(30, 27, 24, 0.52)';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(item.x, item.y + (item.anchorY >= item.y ? boxH * 0.44 : -boxH * 0.44));
                ctx.lineTo(item.anchorX, item.anchorY + 5);
                ctx.stroke();

                ctx.fillStyle = item.accentColor || '#1E1B18';
                ctx.beginPath();
                ctx.arc(item.anchorX, item.anchorY + 5, 2.5, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.translate(item.x, item.y);

            // Soft layered elevation shadow over both woven bamboo and turquoise water
            ctx.fillStyle = isSpotlight ? 'rgba(217, 56, 41, 0.34)' : 'rgba(12, 30, 38, 0.28)';
            ctx.beginPath();
            ctx.roundRect(-boxW / 2, -boxH / 2 + 2.8, boxW, boxH, radius);
            ctx.fill();

            if (item.isCaptain) {
                const capGrad = ctx.createLinearGradient(0, -boxH / 2, 0, boxH / 2);
                capGrad.addColorStop(0, '#472814');
                capGrad.addColorStop(1, '#261408');
                ctx.fillStyle = capGrad;
                ctx.strokeStyle = '#F6C453';
                ctx.lineWidth = 2.1;
            } else if (isSpotlight) {
                ctx.fillStyle = '#FFFDF4';
                ctx.strokeStyle = '#E67E22';
                ctx.lineWidth = 2.5;
            } else {
                const tagGrad = ctx.createLinearGradient(0, -boxH / 2, 0, boxH / 2);
                tagGrad.addColorStop(0, '#FFFFFF');
                tagGrad.addColorStop(1, '#FAF4E8');
                ctx.fillStyle = tagGrad;
                ctx.strokeStyle = 'rgba(59, 35, 18, 0.72)';
                ctx.lineWidth = 1.75;
            }

            ctx.beginPath();
            ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, radius);
            ctx.fill();
            ctx.stroke();

            // Left color accent pip matching student life vest
            if (hasDot && item.accentColor) {
                const dotR = boxH < 20 ? 3 : 3.5;
                ctx.fillStyle = item.accentColor;
                ctx.beginPath();
                ctx.arc(-boxW / 2 + paddingX * 0.78, 0, dotR, 0, Math.PI * 2);
                ctx.fill();
            }

            // Crisp pointer caret when tag sits directly above its hamster
            if (distMoved <= 12) {
                ctx.fillStyle = item.isCaptain
                    ? '#261408'
                    : isSpotlight
                        ? '#FFFDF4'
                        : '#FAF4E8';
                ctx.beginPath();
                ctx.moveTo(-3.8, boxH / 2 - 0.5);
                ctx.lineTo(3.8, boxH / 2 - 0.5);
                ctx.lineTo(0, boxH / 2 + 3.6);
                ctx.closePath();
                ctx.fill();
            }

            ctx.fillStyle = item.isCaptain ? '#FDE68A' : '#1E293B';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, hasDot ? 4 : 0, 0.5, boxW - paddingX * 1.4 - dotSpace);
            ctx.restore();
        };

        // Expressive Sculpted Cartoon Lagoon Crocodile (Swimming Patrol + Lunging Open-Jaws Chomp)
        const drawCrocodileSwimming = (croc: CrocodileState, time: number, scale: number) => {
            ctx.save();
            ctx.translate(croc.x, croc.y);
            ctx.scale(scale * 1.12, scale * 1.12);

            const isHunting = croc.phase === 'STALKING' || croc.phase === 'LILY_ROAM' || croc.phase === 'LILY_STALK';

            ctx.save();
            ctx.rotate(croc.angle);

            // Multi-layered shimmering water wake V-ripples
            const wakePulse = Math.sin(time * 6.5) * 4.5;
            ctx.lineCap = 'round';
            ctx.strokeStyle = 'rgba(224, 242, 254, 0.62)';
            ctx.lineWidth = 2.8;
            ctx.beginPath();
            ctx.moveTo(46, 0);
            ctx.quadraticCurveTo(10, -28 - wakePulse * 0.5, -72, -42 - wakePulse);
            ctx.moveTo(46, 0);
            ctx.quadraticCurveTo(10, 28 + wakePulse * 0.5, -72, 42 + wakePulse);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(186, 230, 253, 0.34)';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(28, 0);
            ctx.quadraticCurveTo(-8, -36 - wakePulse * 0.4, -86, -54 - wakePulse);
            ctx.moveTo(28, 0);
            ctx.quadraticCurveTo(-8, 36 + wakePulse * 0.4, -86, 54 + wakePulse);
            ctx.stroke();

            // Deep translucent lagoon underwater body shadow
            ctx.fillStyle = 'rgba(6, 36, 48, 0.34)';
            ctx.beginPath();
            ctx.ellipse(-10, 6, 66, 22, 0, 0, Math.PI * 2);
            ctx.fill();

            // Articulated tapered 9-segment S-wave swimming tail with 3D dorsal ridge crests
            const tailSegments = 9;
            for (let i = tailSegments; i >= 1; i--) {
                const frac = i / tailSegments;
                const tx = -16 - i * 9.8;
                const ty = Math.sin(croc.swimPhase - i * 0.58) * (4.5 + i * 2.0);
                const segR = Math.max(3.6, 17.5 * (1 - frac * 0.78));
                const segTilt = Math.cos(croc.swimPhase - i * 0.58) * 0.24;

                // Subtle cream under-flank rim
                ctx.fillStyle = '#D9ED92';
                ctx.beginPath();
                ctx.ellipse(tx, ty + 1.2, segR * 1.22, segR * 0.86, segTilt, 0, Math.PI * 2);
                ctx.fill();

                const segGrad = ctx.createLinearGradient(tx, ty - segR, tx, ty + segR);
                segGrad.addColorStop(0, i % 2 === 0 ? '#74C69D' : '#52B788');
                segGrad.addColorStop(0.55, '#2D6A4F');
                segGrad.addColorStop(1, '#1B4332');
                ctx.fillStyle = segGrad;
                ctx.strokeStyle = '#102A1D';
                ctx.lineWidth = 2.2;
                ctx.beginPath();
                ctx.ellipse(tx, ty, segR * 1.26, segR * 0.78, segTilt, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                // Sculpted dorsal spine ridge plate with sunlit edge
                ctx.fillStyle = '#1B4332';
                ctx.strokeStyle = '#95D5B2';
                ctx.lineWidth = 0.9;
                ctx.beginPath();
                ctx.ellipse(tx, ty, segR * 0.54, segR * 0.27, segTilt, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            }

            // Muscular paddling webbed legs with cute curved ivory claws
            const legStroke = Math.sin(croc.swimPhase) * 0.48;
            const drawLeg = (lx: number, side: number, phaseSign: number) => {
                ctx.save();
                ctx.translate(lx, side * 15);
                ctx.rotate(side * (0.52 + legStroke * phaseSign));
                const legGrad = ctx.createLinearGradient(-8, 0, 8, side * 18);
                legGrad.addColorStop(0, '#52B788');
                legGrad.addColorStop(1, '#2D6A4F');
                ctx.fillStyle = legGrad;
                ctx.strokeStyle = '#102A1D';
                ctx.lineWidth = 2.2;
                ctx.beginPath();
                ctx.ellipse(0, side * 9, 8, 12.5, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                // 3 webbed toes with tiny ivory claws
                for (let t = -1; t <= 1; t++) {
                    ctx.fillStyle = '#74C69D';
                    ctx.beginPath();
                    ctx.arc(t * 4.8, side * 18, 2.8, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = '#FEF9C3';
                    ctx.beginPath();
                    ctx.arc(t * 5.2, side * 20.5, 1.4, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
            };
            drawLeg(-16, -1, 1);
            drawLeg(-16, 1, -1);
            drawLeg(12, -1, -1);
            drawLeg(12, 1, 1);

            // Muscular sculpted torso with warm sunlit emerald gradient & cream flank edging
            ctx.fillStyle = '#D9ED92';
            ctx.beginPath();
            ctx.ellipse(-2, 0, 31, 19.5, 0, 0, Math.PI * 2);
            ctx.fill();

            const torsoGrad = ctx.createLinearGradient(-30, -19, 26, 19);
            torsoGrad.addColorStop(0, '#95D5B2');
            torsoGrad.addColorStop(0.35, '#52B788');
            torsoGrad.addColorStop(0.75, '#2D6A4F');
            torsoGrad.addColorStop(1, '#1B4332');
            ctx.fillStyle = torsoGrad;
            ctx.strokeStyle = '#102A1D';
            ctx.lineWidth = 2.8;
            ctx.beginPath();
            ctx.ellipse(-2, 0, 30, 17.5, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Twin rows of armored 3D dorsal osteoderm scutes with highlights
            for (let s = -2; s <= 1; s++) {
                [-6.8, 1.8].forEach(sy => {
                    ctx.fillStyle = '#1B4332';
                    ctx.strokeStyle = '#102A1D';
                    ctx.lineWidth = 1.4;
                    ctx.beginPath();
                    ctx.roundRect(s * 10.5 - 3.5, sy, 8.2, 5.4, 2.6);
                    ctx.fill();
                    ctx.stroke();

                    ctx.fillStyle = 'rgba(183, 228, 199, 0.35)';
                    ctx.beginPath();
                    ctx.roundRect(s * 10.5 - 2.2, sy + 0.9, 5.2, 1.8, 1);
                    ctx.fill();
                });
            }

            // Expressive Sculpted Crocodile Head & Snout
            const headYaw = Math.sin(croc.swimPhase * 0.5) * 0.06;
            ctx.save();
            ctx.translate(22, 0);
            ctx.rotate(headYaw);

            // Open crimson mouth & wiggling pink tongue peek when snapping/teasing
            if (croc.jawOpen > 0.08) {
                ctx.fillStyle = '#991B1B';
                ctx.strokeStyle = '#102A1D';
                ctx.lineWidth = 2.2;
                ctx.beginPath();
                ctx.ellipse(24, 0, 19 + croc.jawOpen * 8, 9.5 + croc.jawOpen * 7.5, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                ctx.fillStyle = '#FB7185';
                ctx.beginPath();
                ctx.ellipse(21, 0, 11, 5.2 + croc.jawOpen * 3, 0, 0, Math.PI * 2);
                ctx.fill();
            }

            // Glossy white conical cartoon fangs peeking along the sinuous jawline
            ctx.fillStyle = '#FFFFFF';
            ctx.strokeStyle = '#102A1D';
            ctx.lineWidth = 1.5;
            const teethSpread = croc.jawOpen * 4;
            [-1, 1].forEach(side => {
                [11, 19.5, 28.5, 36].forEach((tx, idx) => {
                    const toothLen = idx === 2 ? 6.2 : 4.8;
                    ctx.beginPath();
                    ctx.moveTo(tx - 3.2, side * (8.5 + teethSpread));
                    ctx.quadraticCurveTo(tx, side * (9.5 + toothLen + teethSpread), tx + 3.2, side * (8.5 + teethSpread));
                    ctx.closePath();
                    ctx.fill();
                    ctx.stroke();
                });
            });

            // Sculpted peanut-tapered snout & bulbous nose tip
            const headGrad = ctx.createLinearGradient(-6, -15, 44, 15);
            headGrad.addColorStop(0, '#95D5B2');
            headGrad.addColorStop(0.42, '#52B788');
            headGrad.addColorStop(0.82, '#2D6A4F');
            headGrad.addColorStop(1, '#1B4332');
            ctx.fillStyle = headGrad;
            ctx.strokeStyle = '#102A1D';
            ctx.lineWidth = 2.8;
            ctx.beginPath();
            ctx.moveTo(-6, -14.5);
            ctx.bezierCurveTo(6, -16, 16, -11, 27, -10.5);
            ctx.bezierCurveTo(38, -12.5, 46, -8, 46, 0);
            ctx.bezierCurveTo(46, 8, 38, 12.5, 27, 10.5);
            ctx.bezierCurveTo(16, 11, 6, 16, -6, 14.5);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Snout bridge glossy highlight & subtle scale dots
            ctx.fillStyle = 'rgba(216, 243, 220, 0.45)';
            ctx.beginPath();
            ctx.ellipse(21, -2.5, 16, 4.2, 0, 0, Math.PI * 2);
            ctx.fill();

            // Raised bulbous twin nostril domes at snout tip
            [-1, 1].forEach(side => {
                ctx.fillStyle = '#40916C';
                ctx.strokeStyle = '#102A1D';
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.arc(38, side * 5.2, 3.6, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                ctx.fillStyle = '#102A1D';
                ctx.beginPath();
                ctx.arc(39.2, side * 5.2, 1.6, 0, Math.PI * 2);
                ctx.fill();
            });

            // Bulging expressive golden-amber cartoon eyes with dynamic hunter/sneaky eyebrows
            [-1, 1].forEach(side => {
                ctx.fillStyle = '#52B788';
                ctx.strokeStyle = '#102A1D';
                ctx.lineWidth = 2.3;
                ctx.beginPath();
                ctx.arc(3.5, side * 10.2, 7.8, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                if (croc.isBlinking) {
                    ctx.strokeStyle = '#102A1D';
                    ctx.lineWidth = 2.3;
                    ctx.beginPath();
                    ctx.moveTo(0, side * 10.2);
                    ctx.lineTo(8, side * 10.2);
                    ctx.stroke();
                } else {
                    const eyeGrad = ctx.createRadialGradient(4, side * 10, 1, 5, side * 10.2, 6);
                    eyeGrad.addColorStop(0, '#FEF9C3');
                    eyeGrad.addColorStop(0.7, '#FACC15');
                    eyeGrad.addColorStop(1, '#CA8A04');
                    ctx.fillStyle = eyeGrad;
                    ctx.beginPath();
                    ctx.arc(4.8, side * 10.2, 5.6, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();

                    // Sharp reptilian slit pupil
                    ctx.fillStyle = '#102A1D';
                    ctx.beginPath();
                    ctx.ellipse(6.6, side * 10.2, 2.0, 4.0, 0, 0, Math.PI * 2);
                    ctx.fill();

                    // Specular catchlight
                    ctx.fillStyle = '#FFFFFF';
                    ctx.beginPath();
                    ctx.arc(3.4, side * 8.6, 1.8, 0, Math.PI * 2);
                    ctx.fill();

                    // Expressive slanted hunter brow when stalking or roaming
                    if (isHunting) {
                        ctx.fillStyle = '#2D6A4F';
                        ctx.strokeStyle = '#102A1D';
                        ctx.lineWidth = 1.8;
                        ctx.beginPath();
                        ctx.moveTo(-2, side * 14.5);
                        ctx.lineTo(10, side * 7.5);
                        ctx.lineTo(4, side * 16.5);
                        ctx.closePath();
                        ctx.fill();
                        ctx.stroke();
                    }
                }
            });

            ctx.restore();
            ctx.restore();
            ctx.restore();
        };

        // Dramatic Heroic Lunging / Open-Jaws / Chomp / Happy-Chew Crocodile (2-pass layering so falling hamster drops INSIDE the jaws!)
        const drawCrocodileLunging = (
            croc: CrocodileState,
            time: number,
            scale: number,
            pass: 'back' | 'front'
        ) => {
            const heroScale = scale * 1.12;
            const impactSquash = croc.chompImpact;
            const sx = heroScale * (1 + impactSquash * 0.22) * croc.facingDir;
            const sy = heroScale * (1 - impactSquash * 0.16);
            const bobY = croc.phase === 'HAPPY_CHEW'
                ? Math.sin(time * 9) * 4.5
                : Math.sin(time * 12) * 2.5;
            const riseY = (1 - croc.surfaceHeight) * 32;

            ctx.save();
            ctx.translate(croc.x, croc.y + bobY + riseY);

            if (pass === 'back') {
                // Turbulent water swirl & foaming surface collar
                const swirlR = (48 + croc.jawOpen * 15 + Math.sin(time * 10) * 4) * heroScale;
                ctx.save();
                const waterRingGrad = ctx.createRadialGradient(0, 14 * heroScale, 4, 0, 14 * heroScale, swirlR * 1.28);
                waterRingGrad.addColorStop(0, 'rgba(6, 48, 66, 0.48)');
                waterRingGrad.addColorStop(0.68, 'rgba(202, 240, 248, 0.52)');
                waterRingGrad.addColorStop(1, 'rgba(202, 240, 248, 0)');
                ctx.fillStyle = waterRingGrad;
                ctx.beginPath();
                ctx.ellipse(0, 14 * heroScale, swirlR * 1.28, swirlR * 0.56, 0, 0, Math.PI * 2);
                ctx.fill();

                ctx.strokeStyle = 'rgba(255, 255, 255, 0.90)';
                ctx.lineWidth = 3.2 * heroScale;
                ctx.beginPath();
                ctx.ellipse(0, 15 * heroScale, swirlR, swirlR * 0.44, 0, 0, Math.PI * 2);
                ctx.stroke();

                ctx.strokeStyle = 'rgba(144, 224, 239, 0.68)';
                ctx.lineWidth = 2.1 * heroScale;
                ctx.beginPath();
                ctx.ellipse(0, 17 * heroScale, swirlR * 1.32, swirlR * 0.58, 0, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }

            ctx.scale(sx, sy);

            const jawAngle = croc.jawOpen * 0.94;

            if (pass === 'back') {
                // Sweeping crested tail curling dynamically behind the surfacing croc
                ctx.save();
                const tailWave = Math.sin(croc.swimPhase) * 11;
                const tailGrad = ctx.createLinearGradient(-22, 10, -82, -12 + tailWave);
                tailGrad.addColorStop(0, '#40916C');
                tailGrad.addColorStop(1, '#1B4332');
                ctx.fillStyle = tailGrad;
                ctx.strokeStyle = '#102A1D';
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.moveTo(-24, 9);
                ctx.quadraticCurveTo(-58, 6 + tailWave, -80, -12 + tailWave * 1.2);
                ctx.quadraticCurveTo(-54, 28 + tailWave * 0.5, -18, 23);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                // Tail dorsal spikes
                ctx.fillStyle = '#1B4332';
                [-40, -56, -70].forEach((tx, idx) => {
                    const ty = 2 + tailWave * (0.45 + idx * 0.25) - idx * 3;
                    ctx.beginPath();
                    ctx.moveTo(tx - 4, ty + 4);
                    ctx.lineTo(tx - 1, ty - 5);
                    ctx.lineTo(tx + 4, ty + 3);
                    ctx.closePath();
                    ctx.fill();
                    ctx.stroke();
                });
                ctx.restore();

                // Surfacing emerald muscular chest & shoulders
                const bodyGrad = ctx.createLinearGradient(-30, -12, 26, 24);
                bodyGrad.addColorStop(0, '#74C69D');
                bodyGrad.addColorStop(0.45, '#40916C');
                bodyGrad.addColorStop(1, '#1B4332');
                ctx.fillStyle = bodyGrad;
                ctx.strokeStyle = '#102A1D';
                ctx.lineWidth = 3.2;
                ctx.beginPath();
                ctx.ellipse(-6, 8, 36, 23, -0.12, Math.PI, 0, false);
                ctx.quadraticCurveTo(28, 22, -4, 25);
                ctx.quadraticCurveTo(-36, 25, -42, 10);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                // Sculpted warm cream-gold ribbed belly scute plates
                const bellyGrad = ctx.createLinearGradient(-4, 0, 22, 22);
                bellyGrad.addColorStop(0, '#FEFCE8');
                bellyGrad.addColorStop(1, '#D9ED92');
                ctx.fillStyle = bellyGrad;
                ctx.strokeStyle = '#365314';
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.ellipse(9, 13, 19, 12.5, 0.14, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                // Horizontal belly plate grooves
                ctx.strokeStyle = 'rgba(54, 83, 20, 0.45)';
                ctx.lineWidth = 1.4;
                [7, 13, 19].forEach(by => {
                    ctx.beginPath();
                    ctx.moveTo(-4, by);
                    ctx.quadraticCurveTo(10, by + 2.5, 24, by - 1);
                    ctx.stroke();
                });

                // Raised cartoon forelimbs with distinct little claws gripping the water
                [-1, 1].forEach(side => {
                    ctx.save();
                    ctx.translate(side < 0 ? -20 : 16, 15);
                    ctx.rotate(side * 0.42 + Math.sin(time * 10) * 0.12);
                    ctx.fillStyle = '#52B788';
                    ctx.strokeStyle = '#102A1D';
                    ctx.lineWidth = 2.4;
                    ctx.beginPath();
                    ctx.ellipse(0, 0, 11, 7, 0, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();
                    // Tiny ivory claws
                    ctx.fillStyle = '#FEF9C3';
                    [-3.5, 0, 3.5].forEach(cy => {
                        ctx.beginPath();
                        ctx.arc(side * 10, cy, 1.8, 0, Math.PI * 2);
                        ctx.fill();
                    });
                    ctx.restore();
                });

                // OPEN MOUTH INTERIOR (richly shaded crimson throat + glossy wiggling pink tongue)
                if (croc.jawOpen > 0.06) {
                    ctx.save();
                    ctx.translate(-8, -8);
                    const throatGrad = ctx.createRadialGradient(14, -6, 3, 22, -4, 42);
                    throatGrad.addColorStop(0, '#450A0A');
                    throatGrad.addColorStop(0.45, '#991B1B');
                    throatGrad.addColorStop(0.85, '#DC2626');
                    throatGrad.addColorStop(1, '#F87171');
                    ctx.fillStyle = throatGrad;
                    ctx.beginPath();
                    ctx.moveTo(-4, 4);
                    ctx.lineTo(Math.cos(-jawAngle - 0.18) * 54, Math.sin(-jawAngle - 0.18) * 54);
                    ctx.quadraticCurveTo(40, -10, Math.cos(jawAngle * 0.55) * 50, Math.sin(jawAngle * 0.55) * 50);
                    ctx.closePath();
                    ctx.fill();

                    // Wiggling glossy pink cartoon tongue
                    const tongueWiggle = Math.sin(time * 16) * 3.2;
                    ctx.fillStyle = '#FB7185';
                    ctx.strokeStyle = '#881337';
                    ctx.lineWidth = 1.9;
                    ctx.beginPath();
                    ctx.ellipse(22, 4 + tongueWiggle * 0.4, 17, 7.8, 0.12, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();
                    // Wet highlight on tongue
                    ctx.fillStyle = 'rgba(255, 228, 230, 0.58)';
                    ctx.beginPath();
                    ctx.ellipse(24, 1.5 + tongueWiggle * 0.4, 9, 2.5, 0.12, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                }

                // LOWER JAW (hinged wide so the falling hamster drops right inside!)
                ctx.save();
                ctx.translate(-8, -4);
                ctx.rotate(jawAngle * 0.52);

                const lowerGrad = ctx.createLinearGradient(0, 0, 50, 18);
                lowerGrad.addColorStop(0, '#74C69D');
                lowerGrad.addColorStop(0.55, '#40916C');
                lowerGrad.addColorStop(1, '#2D6A4F');
                ctx.fillStyle = lowerGrad;
                ctx.strokeStyle = '#102A1D';
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.moveTo(-8, -2);
                ctx.lineTo(50, 0);
                ctx.quadraticCurveTo(56, 10, 44, 17);
                ctx.quadraticCurveTo(14, 21, -10, 13);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                // Warm cream underside of lower jaw
                ctx.fillStyle = '#FEFCE8';
                ctx.beginPath();
                ctx.ellipse(21, 12, 23, 4.8, 0.04, 0, Math.PI * 2);
                ctx.fill();

                // Lower row of varied curved white cartoon fangs
                ctx.fillStyle = '#FFFFFF';
                ctx.strokeStyle = '#102A1D';
                ctx.lineWidth = 1.8;
                [7, 17.5, 28.5, 40].forEach((tx, ti) => {
                    const th = ti === 3 ? 11.5 : ti === 1 ? 9.5 : 8;
                    ctx.beginPath();
                    ctx.moveTo(tx - 4.4, 1);
                    ctx.quadraticCurveTo(tx + 0.5, -th, tx + 4.4, 1);
                    ctx.closePath();
                    ctx.fill();
                    ctx.stroke();
                });
                ctx.restore();
            }

            if (pass === 'front') {
                // UPPER JAW & EXPRESSIVE SCULPTED FACE (drawn IN FRONT of falling hamster so it truly chomps over it!)
                ctx.save();
                ctx.translate(-8, -8);
                ctx.rotate(-jawAngle * 0.92);

                // Upper row of chunky curved white cartoon fangs
                ctx.fillStyle = '#FFFFFF';
                ctx.strokeStyle = '#102A1D';
                ctx.lineWidth = 1.8;
                [9, 19.5, 30.5, 41.5].forEach((tx, ti) => {
                    const th = ti === 2 ? 11.5 : ti === 0 ? 9.5 : 8.5;
                    ctx.beginPath();
                    ctx.moveTo(tx - 4.5, -1);
                    ctx.quadraticCurveTo(tx + 0.5, th, tx + 4.5, -1);
                    ctx.closePath();
                    ctx.fill();
                    ctx.stroke();
                });

                // Contoured upper snout & brow skull with sunlit emerald sheen
                const upperGrad = ctx.createLinearGradient(-12, -26, 54, 4);
                upperGrad.addColorStop(0, '#B7E4C7');
                upperGrad.addColorStop(0.38, '#52B788');
                upperGrad.addColorStop(0.82, '#2D6A4F');
                upperGrad.addColorStop(1, '#1B4332');
                ctx.fillStyle = upperGrad;
                ctx.strokeStyle = '#102A1D';
                ctx.lineWidth = 3.2;
                ctx.beginPath();
                ctx.moveTo(-14, 0);
                ctx.bezierCurveTo(-12, -24, 6, -25, 22, -15);
                ctx.bezierCurveTo(36, -16, 48, -15, 54, -6);
                ctx.bezierCurveTo(58, 1, 48, 3, 40, 2.5);
                ctx.lineTo(-10, 2);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                // Glossy specular ridge along upper snout
                ctx.fillStyle = 'rgba(216, 243, 220, 0.42)';
                ctx.beginPath();
                ctx.ellipse(27, -9.5, 13, 3.2, -0.08, 0, Math.PI * 2);
                ctx.fill();

                // Cute rosy cheek blush when happily chewing!
                if (croc.phase === 'HAPPY_CHEW' || croc.phase === 'CHOMP') {
                    ctx.fillStyle = 'rgba(255, 117, 143, 0.62)';
                    ctx.beginPath();
                    ctx.ellipse(2, -4, 8.5, 5, 0, 0, Math.PI * 2);
                    ctx.fill();
                }

                // Raised bulbous nostril dome at snout tip
                ctx.fillStyle = '#52B788';
                ctx.strokeStyle = '#102A1D';
                ctx.lineWidth = 2.3;
                ctx.beginPath();
                ctx.arc(46, -11.5, 6.2, Math.PI, 0);
                ctx.fill();
                ctx.stroke();
                ctx.fillStyle = '#102A1D';
                ctx.beginPath();
                ctx.arc(47.2, -11, 2.4, 0, Math.PI * 2);
                ctx.fill();

                // Comical pink lotus petal stuck to crocodile's snout after missing a bite!
                if (croc.petalOnNose) {
                    ctx.save();
                    ctx.translate(48, -16.5);
                    ctx.rotate(0.45);
                    ctx.fillStyle = '#FF758F';
                    ctx.strokeStyle = '#881337';
                    ctx.lineWidth = 1.6;
                    ctx.beginPath();
                    ctx.ellipse(0, 0, 9, 5, 0, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();
                    ctx.restore();
                }

                // Expressive Cartoon Eyes with 3D golden irises & characterful brows
                const drawEye = (ex: number, ey: number, er: number) => {
                    ctx.fillStyle = '#52B788';
                    ctx.strokeStyle = '#102A1D';
                    ctx.lineWidth = 2.6;
                    ctx.beginPath();
                    ctx.arc(ex, ey, er + 2.8, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();

                    if (croc.phase === 'HAPPY_CHEW') {
                        ctx.fillStyle = '#FEF08A';
                        ctx.beginPath();
                        ctx.arc(ex, ey, er, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.strokeStyle = '#102A1D';
                        ctx.lineWidth = 2.8;
                        ctx.lineCap = 'round';
                        ctx.beginPath();
                        ctx.arc(ex, ey + 2.5, er * 0.56, Math.PI * 1.15, Math.PI * 1.85);
                        ctx.stroke();
                    } else if (croc.phase === 'LILY_MISS_GRUMP') {
                        ctx.fillStyle = '#FEF08A';
                        ctx.beginPath();
                        ctx.arc(ex, ey, er, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.stroke();

                        ctx.fillStyle = '#102A1D';
                        ctx.beginPath();
                        ctx.arc(ex + 1.2, ey + 1.2, er * 0.36, 0, Math.PI * 2);
                        ctx.fill();

                        // Heavy slanted grumpy brow
                        ctx.fillStyle = '#2D6A4F';
                        ctx.strokeStyle = '#102A1D';
                        ctx.lineWidth = 2.6;
                        ctx.beginPath();
                        ctx.moveTo(ex - er - 2.5, ey - er * 0.7);
                        ctx.lineTo(ex + er + 3.5, ey + er * 0.15);
                        ctx.lineTo(ex + er + 2.5, ey - er - 3.5);
                        ctx.closePath();
                        ctx.fill();
                        ctx.stroke();
                    } else {
                        const eyeGrad = ctx.createRadialGradient(ex - 1, ey - 1, 1, ex, ey, er);
                        eyeGrad.addColorStop(0, '#FEF9C3');
                        eyeGrad.addColorStop(0.7, '#FACC15');
                        eyeGrad.addColorStop(1, '#CA8A04');
                        ctx.fillStyle = eyeGrad;
                        ctx.beginPath();
                        ctx.arc(ex, ey, er, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.stroke();

                        ctx.fillStyle = '#102A1D';
                        ctx.beginPath();
                        ctx.ellipse(ex + 2.2, ey - 2.0, er * 0.36, er * 0.58, -0.2, 0, Math.PI * 2);
                        ctx.fill();

                        ctx.fillStyle = '#FFFFFF';
                        ctx.beginPath();
                        ctx.arc(ex - 1.6, ey - 3.2, er * 0.30, 0, Math.PI * 2);
                        ctx.fill();

                        // Dramatic arched hunter brow ridge
                        ctx.strokeStyle = '#102A1D';
                        ctx.lineWidth = 2.6;
                        ctx.lineCap = 'round';
                        ctx.beginPath();
                        ctx.moveTo(ex - er * 0.85, ey - er * 0.85);
                        ctx.quadraticCurveTo(ex + 1, ey - er * 1.35, ex + er * 0.95, ey - er * 0.55);
                        ctx.stroke();
                    }
                };
                drawEye(12, -22, 6.6);
                drawEye(-1, -19, 8.0);

                ctx.restore();

                // Water splash foam lip across chest base so crocodile sits seamlessly IN the lagoon
                ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
                ctx.beginPath();
                ctx.ellipse(0, 22, 36, 6.8, 0, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.restore();

            // Comic "CHOMP!!", "MISSED! GRRR!", & caught student playful badges (rendered upright in front pass)
            if (pass === 'front') {
                if (croc.phase === 'OPEN_JAWS' || croc.phase === 'SURFACING' || croc.phase === 'LILY_LUNGE' || croc.phase === 'FINAL_BITE') {
                    ctx.save();
                    const pulse = 1 + Math.sin(time * 16) * 0.08;
                    ctx.translate(croc.x, croc.y + 42 * scale);
                    ctx.scale(pulse, pulse);
                    const lbl = croc.phase === 'FINAL_BITE'
                        ? '🐊 BITING!!'
                        : croc.phase === 'LILY_LUNGE'
                            ? '🐊 SNAPPING!!'
                            : '🐊 OPEN WIDE!!';
                    ctx.font = "900 13px 'Fredoka', sans-serif";
                    const bw = ctx.measureText(lbl).width + 20;
                    ctx.fillStyle = '#EF233C';
                    ctx.strokeStyle = '#FFFFFF';
                    ctx.lineWidth = 2.6;
                    ctx.beginPath();
                    ctx.roundRect(-bw / 2, -13, bw, 26, 13);
                    ctx.fill();
                    ctx.stroke();
                    ctx.fillStyle = '#FFFFFF';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(lbl, 0, 1);
                    ctx.restore();
                }

                if (croc.phase === 'LILY_MISS_GRUMP') {
                    // Comical red cartoon anger vein mark 💢 + grumpy "GRRR!! MISSED!!" bubble
                    ctx.save();
                    const pulse = 1 + Math.sin(time * 22) * 0.08;
                    ctx.translate(croc.x, croc.y - 54 * scale);
                    ctx.scale(pulse, pulse);
                    const grumpLbl = '😤 GRRR!! MISSED!! 💢';
                    ctx.font = "900 13.5px 'Fredoka', sans-serif";
                    const gw = ctx.measureText(grumpLbl).width + 22;
                    ctx.fillStyle = '#FFF7ED';
                    ctx.strokeStyle = '#EA580C';
                    ctx.lineWidth = 2.8;
                    ctx.beginPath();
                    ctx.roundRect(-gw / 2, -14, gw, 28, 14);
                    ctx.fill();
                    ctx.stroke();
                    ctx.fillStyle = '#9A3412';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(grumpLbl, 0, 0.5);
                    ctx.restore();
                }

                if (croc.chompTextTimer > 0) {
                    const alpha = Math.min(1, croc.chompTextTimer * 1.4);
                    const popScale = 1 + Math.sin(Math.min(1, (1.25 - croc.chompTextTimer) * 6) * Math.PI) * 0.35;
                    ctx.save();
                    ctx.globalAlpha = alpha;
                    ctx.translate(croc.x, croc.y - 68 * scale);
                    ctx.scale(popScale, popScale);
                    ctx.rotate(-0.08);

                    // Spiky comic starburst behind CHOMP!!
                    ctx.fillStyle = '#FFD166';
                    ctx.strokeStyle = '#DC2626';
                    ctx.lineWidth = 3.2;
                    ctx.beginPath();
                    const spikes = 12;
                    for (let i = 0; i < spikes * 2; i++) {
                        const r = i % 2 === 0 ? 58 : 38;
                        const a = (i / (spikes * 2)) * Math.PI * 2 + time * 1.2;
                        const sx2 = Math.cos(a) * r;
                        const sy2 = Math.sin(a) * r * 0.56;
                        if (i === 0) ctx.moveTo(sx2, sy2);
                        else ctx.lineTo(sx2, sy2);
                    }
                    ctx.closePath();
                    ctx.fill();
                    ctx.stroke();

                    ctx.font = "900 22px 'Fredoka', sans-serif";
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.lineWidth = 5;
                    ctx.strokeStyle = '#7F1D1D';
                    ctx.strokeText('CHOMP!! 🐊', 0, 1);
                    ctx.fillStyle = '#FFFFFF';
                    ctx.fillText('CHOMP!! 🐊', 0, 1);
                    ctx.restore();
                }

                if (croc.caughtHamsters.length > 0 && (croc.phase === 'CHOMP' || croc.phase === 'HAPPY_CHEW')) {
                    const latest = croc.caughtHamsters[croc.caughtHamsters.length - 1];
                    ctx.save();
                    for (let s = 0; s < 3; s++) {
                        const sa = time * 5.2 + (s * Math.PI * 2) / 3;
                        const stX = croc.x + Math.cos(sa) * 34 * scale;
                        const stY = croc.y - 34 * scale + Math.sin(sa) * 10 * scale;
                        ctx.fillStyle = s % 2 === 0 ? '#FFD166' : '#FFFFFF';
                        ctx.strokeStyle = '#3A1F0D';
                        ctx.lineWidth = 1.4;
                        ctx.beginPath();
                        ctx.arc(stX, stY, 4.5, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.stroke();
                    }
                    ctx.restore();

                    const caughtLabel = croc.caughtHamsters.length === 1
                        ? `🐊 GOT ${latest.name.toUpperCase()}!`
                        : `🐊 GOT ${croc.caughtHamsters.length} STUDENTS!`;
                    ctx.save();
                    ctx.font = "900 13.5px 'Fredoka', sans-serif";
                    const cw = ctx.measureText(caughtLabel).width + 24;
                    const cyBadge = croc.y + 42 * scale;
                    ctx.fillStyle = '#143324';
                    ctx.strokeStyle = '#FFD166';
                    ctx.lineWidth = 2.8;
                    ctx.beginPath();
                    ctx.roundRect(croc.x - cw / 2, cyBadge - 14, cw, 28, 14);
                    ctx.fill();
                    ctx.stroke();
                    ctx.fillStyle = '#FFD166';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(caughtLabel, croc.x, cyBadge + 0.5);
                    ctx.restore();
                }
            }
        };

        const renderScene = (time: number) => {
            const g = gameRef.current;
            const parent = canvas.parentElement;
            const w = parent ? parent.clientWidth : window.innerWidth;
            const h = parent ? parent.clientHeight : window.innerHeight;

            ctx.save();
            if (g.screenShake > 0.1) {
                const sx = (Math.random() - 0.5) * g.screenShake * 1.4;
                const sy = (Math.random() - 0.5) * g.screenShake * 1.4;
                ctx.translate(sx, sy);
            }

            drawTropicalLagoon(w, h, time);

            const layout = getBoatLayoutMetrics(w, h);
            const {
                cx,
                cy,
                boatRadius,
                bowlDepth,
                usableRadius,
                hamRadius,
                captainRadius,
                hullSegments,
                radialRibs,
                weaveRings,
                benchOffsets,
                floatBaseRatio,
                floatStepPx,
                cameraScale,
                safeTop,
                safeBottom,
                safeLeft,
                safeRight,
                tagTier
            } = layout;

            const croc = g.crocodile;
            const crocScale = Math.max(0.76, Math.min(1.18, Math.min(w, h) / 680));
            const isCrocSwimming =
                croc.phase === 'PATROL' ||
                croc.phase === 'STALKING' ||
                croc.phase === 'LILY_ROAM' ||
                croc.phase === 'LILY_STALK' ||
                croc.phase === 'FINAL_APPROACH' ||
                (croc.phase === 'SURFACING' && Math.hypot(croc.targetX - croc.x, croc.targetY - croc.y) > 85);
            const crocBehindBoat = isCrocSwimming && croc.y < cy - boatRadius * Math.sin(g.cameraPitch) * 0.08;

            // Draw patrolling/stalking crocodile behind the boat only when clearly on the far water side
            if (crocBehindBoat) {
                drawCrocodileSwimming(croc, time, crocScale * 0.94);
            }

            const eliminated = g.students.filter(s => s.eliminated && !s.chompedByCroc);
            const sinCam = Math.sin(g.cameraPitch);
            const nameTagQueue: NameTagItem[] = [];

            const drawEliminatedSet = (isForeground: boolean) => {
                const elimScale = Math.max(0.72, Math.min(1.0, cameraScale + 0.14));
                eliminated.forEach((ham, idx) => {
                    const floatR = boatRadius * floatBaseRatio + (idx % 2) * floatStepPx;
                    const ang = ham.floatAngle + Math.sin(time * 0.45 + idx) * 0.08;
                    const sinA = Math.sin(ang);
                    if (isForeground ? (sinA < 0) : (sinA >= 0)) return;

                    const rawFx = cx + Math.cos(ang) * floatR;
                    const rawFy = cy + sinA * floatR * sinCam + Math.sin(time * 3 + idx) * 4;
                    const fx = Math.max(safeLeft + 26, Math.min(safeRight - 26, rawFx));
                    const fy = Math.max(safeTop + 28, Math.min(safeBottom - 22, rawFy));
                    const depthScale = (0.85 + (sinA + 1) * 0.12) * elimScale;

                    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.ellipse(fx, fy + 6 * depthScale, 30 * depthScale, 15 * depthScale, 0, 0, Math.PI * 2);
                    ctx.stroke();

                    const tubeGrad = ctx.createRadialGradient(fx - 6 * depthScale, fy - 2 * depthScale, 3 * depthScale, fx, fy + 4 * depthScale, 26 * depthScale);
                    tubeGrad.addColorStop(0, '#FFFFFF');
                    tubeGrad.addColorStop(0.25, ham.tubeColor);
                    tubeGrad.addColorStop(1, ham.tubeColor);
                    ctx.fillStyle = tubeGrad;
                    ctx.strokeStyle = '#3A1F0D';
                    ctx.lineWidth = Math.max(2, 2.8 * depthScale);
                    ctx.beginPath();
                    ctx.ellipse(fx, fy + 4 * depthScale, 25 * depthScale, 14.5 * depthScale, 0, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();

                    drawHamsterCharacter(ctx, fx, fy - 4 * depthScale, 16 * depthScale, ham, time, false, g.captainPaddlePhase, g.state === 'IDLE' || g.state === 'READY');
                    const elimTagY = fy - 28 * depthScale;
                    nameTagQueue.push({
                        x: fx,
                        y: elimTagY,
                        anchorX: fx,
                        anchorY: elimTagY,
                        name: ham.name,
                        displayText: formatSmartTagName(ham.name, Math.max(10, tagTier.maxChars)),
                        isCaptain: false,
                        accentColor: ham.vest?.main,
                        fontSize: Math.max(10, tagTier.fontSize),
                        boxH: Math.max(17, tagTier.boxH),
                        paddingX: Math.max(6.5, tagTier.paddingX),
                        maxWidth: tagTier.maxWidth
                    });
                });
            };

            drawEliminatedSet(false);

            const rockScale = Math.max(0.55, cameraScale);
            const rockX = Math.sin(g.boatRockPhase * 0.5) * 7 * rockScale;
            const rockY = Math.cos(g.boatRockPhase * 0.8) * 5 * rockScale;
            const boatX = cx + rockX;
            const boatY = cy + rockY;

            const active = g.students.filter(s => !s.eliminated);
            const SEGMENTS = hullSegments;
            const rimPoints: {
                i: number;
                pRim0: ReturnType<typeof projectBoatPoint>;
                pRim1: ReturnType<typeof projectBoatPoint>;
                pMid0: ReturnType<typeof projectBoatPoint>;
                pMid1: ReturnType<typeof projectBoatPoint>;
                pBot0: ReturnType<typeof projectBoatPoint>;
                pBot1: ReturnType<typeof projectBoatPoint>;
                avgDepth: number;
            }[] = [];

            for (let i = 0; i < SEGMENTS; i++) {
                const ang = (i / SEGMENTS) * Math.PI * 2;
                const nextAng = ((i + 1) / SEGMENTS) * Math.PI * 2;
                const cos0 = Math.cos(ang), sin0 = Math.sin(ang);
                const cos1 = Math.cos(nextAng), sin1 = Math.sin(nextAng);

                const pRim0 = projectBoatPoint(cos0 * boatRadius, sin0 * boatRadius, 0, boatX, boatY);
                const pRim1 = projectBoatPoint(cos1 * boatRadius, sin1 * boatRadius, 0, boatX, boatY);
                const pMid0 = projectBoatPoint(cos0 * boatRadius * 0.88, sin0 * boatRadius * 0.88, -bowlDepth * 0.56, boatX, boatY);
                const pMid1 = projectBoatPoint(cos1 * boatRadius * 0.88, sin1 * boatRadius * 0.88, -bowlDepth * 0.56, boatX, boatY);
                const pBot0 = projectBoatPoint(cos0 * boatRadius * 0.52, sin0 * boatRadius * 0.52, -bowlDepth, boatX, boatY);
                const pBot1 = projectBoatPoint(cos1 * boatRadius * 0.52, sin1 * boatRadius * 0.52, -bowlDepth, boatX, boatY);

                rimPoints.push({
                    i,
                    pRim0,
                    pRim1,
                    pMid0,
                    pMid1,
                    pBot0,
                    pBot1,
                    avgDepth: (pRim0.depth + pRim1.depth) * 0.5
                });
            }

            // Smooth organic concentric foam wake rings & dynamic spin swirls around the boat
            ctx.save();
            const wakeRx = boatRadius * 1.12;
            const wakeRy = boatRadius * sinCam * 1.00;
            ctx.translate(boatX, boatY + bowlDepth * 0.36);

            // Soft submerged deep lagoon shadow beneath the basket hull
            const hullShadowGrad = ctx.createRadialGradient(0, 10, wakeRx * 0.45, 0, 10, wakeRx * 1.02);
            hullShadowGrad.addColorStop(0, 'rgba(6, 38, 52, 0.48)');
            hullShadowGrad.addColorStop(0.76, 'rgba(6, 38, 52, 0.26)');
            hullShadowGrad.addColorStop(1, 'rgba(6, 38, 52, 0)');
            ctx.fillStyle = hullShadowGrad;
            ctx.beginPath();
            ctx.ellipse(0, 10, wakeRx * 1.02, wakeRy * 0.98, 0, 0, Math.PI * 2);
            ctx.fill();

            // Smooth pulsing water ripple rings (adds an extra grand ripple on large boats)
            const wakeRingScales = layout.boatScale >= 1.35 ? [1.0, 1.11, 1.22] : [1.0, 1.13];
            wakeRingScales.forEach((ringScale, rIdx) => {
                const pulse = Math.sin(time * 3.0 - rIdx * 1.35) * 0.024;
                const rx = wakeRx * (ringScale + pulse);
                const ry = wakeRy * (ringScale + pulse);
                ctx.strokeStyle = rIdx === 0
                    ? 'rgba(235, 252, 255, 0.62)'
                    : rIdx === 1
                        ? 'rgba(186, 246, 255, 0.34)'
                        : 'rgba(186, 246, 255, 0.16)';
                ctx.lineWidth = rIdx === 0 ? (3.2 + Math.min(3.5, g.boatSpeed * 0.7)) : rIdx === 1 ? 1.8 : 1.2;
                ctx.beginPath();
                ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
                ctx.stroke();
            });

            // Dynamic foam whirl arcs when the boat is actively spinning
            if (g.boatSpeed > 0.35) {
                const swirlAlpha = Math.min(0.68, g.boatSpeed * 0.16);
                ctx.strokeStyle = `rgba(255, 255, 255, ${swirlAlpha})`;
                ctx.lineWidth = 3.2;
                ctx.lineCap = 'round';
                for (let sw = 0; sw < 4; sw++) {
                    const sa = g.boatAngle * 0.75 + (sw * Math.PI) / 2;
                    ctx.beginPath();
                    ctx.ellipse(0, 0, wakeRx * 1.04, wakeRy * 1.02, 0, sa, sa + 0.65);
                    ctx.stroke();
                }
            }
            ctx.restore();

            // Dynamically place painted hull letters so they stay centered regardless of hullSegments count
            const cocoStart = Math.round(SEGMENTS * 0.08);
            const chaosStart = Math.round(SEGMENTS * 0.58);
            const hullLetters: Record<number, string> = {
                [cocoStart]: 'C',
                [cocoStart + 1]: 'O',
                [cocoStart + 2]: 'C',
                [cocoStart + 3]: 'O',
                [chaosStart]: 'C',
                [chaosStart + 1]: 'H',
                [chaosStart + 2]: 'A',
                [chaosStart + 3]: 'O',
                [chaosStart + 4]: 'S'
            };

            // Smooth curved exterior woven coconut-basket hull (eliminates jagged bottom sawtooth corners!)
            const drawSmoothExteriorHull = () => {
                // Collect front-facing hull arc sorted cleanly from left rim to right rim
                const visibleSegs = rimPoints
                    .filter(seg => seg.pMid0.y > seg.pRim0.y - 2 || seg.pMid1.y > seg.pRim1.y - 2)
                    .sort((a, b) => a.avgDepth - b.avgDepth);
                if (visibleSegs.length === 0) return;

                ctx.save();
                // Smooth unified curved under-hull bowl base (warm tarred-bamboo shading)
                const outerRx = boatRadius * 1.005;
                const outerRy = boatRadius * sinCam;
                const hullDrop = bowlDepth * Math.cos(g.cameraPitch) * 0.86;

                const baseHullGrad = ctx.createLinearGradient(boatX - outerRx, boatY, boatX + outerRx, boatY + outerRy + hullDrop);
                baseHullGrad.addColorStop(0, '#3C2312');
                baseHullGrad.addColorStop(0.38, '#5E391F');
                baseHullGrad.addColorStop(0.75, '#764928');
                baseHullGrad.addColorStop(1, '#3D2312');

                ctx.beginPath();
                ctx.ellipse(boatX, boatY, outerRx, outerRy, 0, 0, Math.PI);
                ctx.bezierCurveTo(
                    boatX - outerRx * 0.92,
                    boatY + outerRy + hullDrop * 0.88,
                    boatX + outerRx * 0.92,
                    boatY + outerRy + hullDrop * 0.88,
                    boatX + outerRx,
                    boatY
                );
                ctx.closePath();
                ctx.fillStyle = baseHullGrad;
                ctx.fill();

                // Clip woven exterior staves & painted Hoi An hull accent panels cleanly inside the smooth bowl curve
                ctx.save();
                ctx.clip();

                // Exterior painted hull panels following the smooth mid-belly curve (no jagged bottom points)
                visibleSegs.forEach(seg => {
                    const { pRim0, pRim1, pMid0, pMid1, i } = seg;
                    const accentPalette = ['#5E391F', '#4E2E18', '#B8323B', '#C98A3C', '#245873', '#237A6E'];
                    const panelColor = (i % 3 === 0)
                        ? accentPalette[Math.floor(i / 3) % accentPalette.length]
                        : ((i % 2 === 0) ? '#5A361D' : '#4B2C16');

                    ctx.fillStyle = panelColor;
                    ctx.beginPath();
                    ctx.moveTo(pRim0.x, pRim0.y);
                    ctx.lineTo(pRim1.x, pRim1.y);
                    ctx.lineTo(pMid1.x, pMid1.y + hullDrop * 0.55);
                    ctx.lineTo(pMid0.x, pMid0.y + hullDrop * 0.55);
                    ctx.closePath();
                    ctx.fill();

                    // Vertical woven rattan stave rib line
                    ctx.strokeStyle = 'rgba(34, 18, 8, 0.42)';
                    ctx.lineWidth = 1.6;
                    ctx.beginPath();
                    ctx.moveTo(pRim0.x, pRim0.y);
                    ctx.lineTo(pMid0.x, pMid0.y + hullDrop * 0.55);
                    ctx.stroke();

                    // Crisp hand-painted hull letters
                    const letter = hullLetters[i];
                    if (letter && pMid0.y > pRim0.y + 6) {
                        const lx = (pRim0.x + pRim1.x + pMid0.x + pMid1.x) * 0.25;
                        const ly = (pRim0.y + pRim1.y + pMid0.y + pMid1.y) * 0.25 + 2;
                        ctx.fillStyle = 'rgba(255, 248, 224, 0.90)';
                        ctx.font = `900 ${Math.max(10, Math.round(11.5 * Math.max(0.85, cameraScale)))}px 'Fredoka', sans-serif`;
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'middle';
                        ctx.fillText(letter, lx, ly);
                    }
                });

                // Horizontal woven rattan hoop band + warm lower hull darkening
                const lowerShadeGrad = ctx.createLinearGradient(0, boatY + outerRy * 0.65, 0, boatY + outerRy + hullDrop);
                lowerShadeGrad.addColorStop(0, 'rgba(25, 13, 6, 0)');
                lowerShadeGrad.addColorStop(0.65, 'rgba(25, 13, 6, 0.34)');
                lowerShadeGrad.addColorStop(1, 'rgba(15, 8, 4, 0.55)');
                ctx.fillStyle = lowerShadeGrad;
                ctx.fillRect(boatX - outerRx - 10, boatY, outerRx * 2 + 20, outerRy + hullDrop + 20);
                ctx.restore();

                // Clean crisp dark-wood bottom contour outline
                ctx.strokeStyle = '#2B180A';
                ctx.lineWidth = 2.6;
                ctx.beginPath();
                ctx.moveTo(boatX - outerRx, boatY);
                ctx.bezierCurveTo(
                    boatX - outerRx * 0.92,
                    boatY + outerRy + hullDrop * 0.88,
                    boatX + outerRx * 0.92,
                    boatY + outerRy + hullDrop * 0.88,
                    boatX + outerRx,
                    boatY
                );
                ctx.stroke();
                ctx.restore();
            };

            const rimThickness = Math.max(11, Math.min(16, 13.5 * (0.85 + cameraScale * 0.22)));
            const drawColorfulRimSegment = (seg: typeof rimPoints[number]) => {
                const { pRim0, pRim1, i } = seg;
                const color = RIM_COLORS[i % RIM_COLORS.length];

                ctx.save();
                // Dark warm espresso bamboo rim outline
                ctx.strokeStyle = '#361F0E';
                ctx.lineWidth = rimThickness + 4.4;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(pRim0.x, pRim0.y);
                ctx.lineTo(pRim1.x, pRim1.y);
                ctx.stroke();

                // Main lacquered Hoi An painted bamboo cylinder
                ctx.strokeStyle = color;
                ctx.lineWidth = rimThickness;
                ctx.beginPath();
                ctx.moveTo(pRim0.x, pRim0.y);
                ctx.lineTo(pRim1.x, pRim1.y);
                ctx.stroke();

                // Sunlit glossy top bevel along bamboo pole
                ctx.strokeStyle = 'rgba(255, 253, 240, 0.42)';
                ctx.lineWidth = 3.0;
                ctx.beginPath();
                ctx.moveTo(pRim0.x, pRim0.y - 2.3);
                ctx.lineTo(pRim1.x, pRim1.y - 2.3);
                ctx.stroke();

                // Authentic woven rattan lashing collar at segment joint (replaces plain black dot!)
                const segAngle = Math.atan2(pRim1.y - pRim0.y, pRim1.x - pRim0.x);
                ctx.save();
                ctx.translate(pRim0.x, pRim0.y);
                ctx.rotate(segAngle);
                ctx.fillStyle = '#D9A760';
                ctx.strokeStyle = '#361F0E';
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.roundRect(-3.6, -rimThickness * 0.56, 7.2, rimThickness * 1.12, 2.5);
                ctx.fill();
                ctx.stroke();

                // Fine woven twine groove on lashing collar
                ctx.strokeStyle = 'rgba(72, 42, 18, 0.55)';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(0, -rimThickness * 0.46);
                ctx.lineTo(0, rimThickness * 0.46);
                ctx.stroke();
                ctx.restore();
                ctx.restore();
            };

            // Draw smooth exterior basket hull underneath the top rim plane
            drawSmoothExteriorHull();

            // Interior concave woven bamboo basket bowl
            ctx.save();
            ctx.beginPath();
            rimPoints.forEach((seg, idx) => {
                if (idx === 0) ctx.moveTo(seg.pRim0.x, seg.pRim0.y);
                else ctx.lineTo(seg.pRim0.x, seg.pRim0.y);
            });
            ctx.closePath();

            const centerFloor = projectBoatPoint(0, 0, -bowlDepth * 0.45, boatX, boatY);
            const intGrad = ctx.createRadialGradient(
                centerFloor.x + boatRadius * 0.12,
                centerFloor.y - boatRadius * 0.06,
                boatRadius * 0.06,
                boatX,
                boatY,
                boatRadius * 1.04
            );
            intGrad.addColorStop(0, '#D49E66');
            intGrad.addColorStop(0.38, '#F2DEC2');
            intGrad.addColorStop(0.74, '#DFB98E');
            intGrad.addColorStop(0.93, '#B17D4C');
            intGrad.addColorStop(1, '#6B4223');
            ctx.fillStyle = intGrad;
            ctx.fill();
            ctx.clip();

            // Subtle woven bamboo concentric rings with dual-tone highlight + shadow for true basket depth
            weaveRings.forEach((rRatio, rIdx) => {
                const zLevel = -bowlDepth * 0.35 * (1 - rRatio * rRatio * 0.75);
                ctx.strokeStyle = rIdx % 2 === 0 ? 'rgba(92, 54, 26, 0.34)' : 'rgba(122, 74, 38, 0.24)';
                ctx.lineWidth = 2.6;
                ctx.beginPath();
                for (let i = 0; i <= SEGMENTS; i++) {
                    const a = (i / SEGMENTS) * Math.PI * 2;
                    const pt = projectBoatPoint(Math.cos(a) * boatRadius * rRatio, Math.sin(a) * boatRadius * rRatio, zLevel, boatX, boatY);
                    if (i === 0) ctx.moveTo(pt.x, pt.y);
                    else ctx.lineTo(pt.x, pt.y);
                }
                ctx.stroke();

                ctx.strokeStyle = 'rgba(255, 245, 224, 0.28)';
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                for (let i = 0; i <= SEGMENTS; i++) {
                    const a = (i / SEGMENTS) * Math.PI * 2;
                    const pt = projectBoatPoint(Math.cos(a) * boatRadius * rRatio, Math.sin(a) * boatRadius * rRatio, zLevel + 2, boatX, boatY);
                    if (i === 0) ctx.moveTo(pt.x, pt.y);
                    else ctx.lineTo(pt.x, pt.y);
                }
                ctx.stroke();
            });

            // Radial hand-woven bamboo ribs (scales from 16 up to 24 ribs on larger boats)
            for (let i = 0; i < radialRibs; i++) {
                const a = (i / radialRibs) * Math.PI * 2;
                const pTop = projectBoatPoint(Math.cos(a) * boatRadius * 0.96, Math.sin(a) * boatRadius * 0.96, -2, boatX, boatY);
                const pMid = projectBoatPoint(Math.cos(a) * boatRadius * 0.62, Math.sin(a) * boatRadius * 0.62, -bowlDepth * 0.25, boatX, boatY);
                const pBot = projectBoatPoint(Math.cos(a) * boatRadius * 0.14, Math.sin(a) * boatRadius * 0.14, -bowlDepth * 0.42, boatX, boatY);

                ctx.strokeStyle = 'rgba(98, 59, 30, 0.72)';
                ctx.lineWidth = radialRibs > 20 ? 4.2 : 5.0;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(pTop.x, pTop.y);
                ctx.quadraticCurveTo(pMid.x, pMid.y, pBot.x, pBot.y);
                ctx.stroke();

                ctx.strokeStyle = 'rgba(248, 226, 196, 0.78)';
                ctx.lineWidth = radialRibs > 20 ? 1.8 : 2.2;
                ctx.beginPath();
                ctx.moveTo(pTop.x, pTop.y);
                ctx.quadraticCurveTo(pMid.x, pMid.y, pBot.x, pBot.y);
                ctx.stroke();
            }

            // Woven central bamboo floor medallion
            ctx.fillStyle = 'rgba(138, 86, 44, 0.34)';
            ctx.strokeStyle = 'rgba(92, 54, 26, 0.42)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(centerFloor.x, centerFloor.y, boatRadius * 0.15, boatRadius * 0.15 * sinCam, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Hand-crafted teak wooden seating benches with drop shadows, bevel thickness & peg nails
            const benchHalfWidthRatio = benchOffsets.length >= 4 ? 0.085 : benchOffsets.length === 3 ? 0.105 : 0.13;
            benchOffsets.forEach(yOffsetRatio => {
                const benchZ = -bowlDepth * 0.14;
                const halfLen = boatRadius * Math.sqrt(Math.max(0.18, 0.90 - yOffsetRatio * yOffsetRatio));
                const halfWid = boatRadius * benchHalfWidthRatio;
                const cyOff = boatRadius * yOffsetRatio;
                const corners = [
                    projectBoatPoint(-halfLen, cyOff - halfWid, benchZ, boatX, boatY),
                    projectBoatPoint(halfLen, cyOff - halfWid, benchZ, boatX, boatY),
                    projectBoatPoint(halfLen, cyOff + halfWid, benchZ, boatX, boatY),
                    projectBoatPoint(-halfLen, cyOff + halfWid, benchZ, boatX, boatY)
                ];

                // Soft shadow cast by wooden plank onto woven bamboo bowl below
                ctx.fillStyle = 'rgba(66, 36, 16, 0.24)';
                ctx.beginPath();
                ctx.moveTo(corners[0].x, corners[0].y + 8);
                ctx.lineTo(corners[1].x, corners[1].y + 8);
                ctx.lineTo(corners[2].x, corners[2].y + 10);
                ctx.lineTo(corners[3].x, corners[3].y + 10);
                ctx.closePath();
                ctx.fill();

                // Front plank thickness lip (3D wooden edge)
                const frontEdgeA = corners[3].y >= corners[0].y ? corners[3] : corners[0];
                const frontEdgeB = corners[2].y >= corners[1].y ? corners[2] : corners[1];
                ctx.fillStyle = '#8B5A2B';
                ctx.beginPath();
                ctx.moveTo(frontEdgeA.x, frontEdgeA.y);
                ctx.lineTo(frontEdgeB.x, frontEdgeB.y);
                ctx.lineTo(frontEdgeB.x, frontEdgeB.y + 5.5);
                ctx.lineTo(frontEdgeA.x, frontEdgeA.y + 5.5);
                ctx.closePath();
                ctx.fill();

                // Warm sunlit wooden bench top plank
                const plankGrad = ctx.createLinearGradient(corners[0].x, corners[0].y, corners[2].x, corners[2].y);
                plankGrad.addColorStop(0, '#F5DFC2');
                plankGrad.addColorStop(0.5, '#E4BE92');
                plankGrad.addColorStop(1, '#CFA06E');
                ctx.fillStyle = plankGrad;
                ctx.strokeStyle = '#5C371C';
                ctx.lineWidth = 2.0;
                ctx.beginPath();
                ctx.moveTo(corners[0].x, corners[0].y);
                ctx.lineTo(corners[1].x, corners[1].y);
                ctx.lineTo(corners[2].x, corners[2].y);
                ctx.lineTo(corners[3].x, corners[3].y);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                // Subtle center plank grain seam
                const midL = { x: (corners[0].x + corners[3].x) * 0.5, y: (corners[0].y + corners[3].y) * 0.5 };
                const midR = { x: (corners[1].x + corners[2].x) * 0.5, y: (corners[1].y + corners[2].y) * 0.5 };
                ctx.strokeStyle = 'rgba(110, 68, 34, 0.28)';
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.moveTo(midL.x, midL.y);
                ctx.lineTo(midR.x, midR.y);
                ctx.stroke();

                // Wooden peg nails near plank ends
                ctx.fillStyle = '#6D4120';
                [0.12, 0.88].forEach(t => {
                    const nx = midL.x + (midR.x - midL.x) * t;
                    const ny = midL.y + (midR.y - midL.y) * t;
                    ctx.beginPath();
                    ctx.arc(nx, ny, 2.2, 0, Math.PI * 2);
                    ctx.fill();
                });
            });

            // Soft recessed inner-rim ambient occlusion ring so the basket interior feels deeply hollowed
            ctx.strokeStyle = 'rgba(54, 30, 12, 0.34)';
            ctx.lineWidth = 14;
            ctx.beginPath();
            rimPoints.forEach((seg, idx) => {
                if (idx === 0) ctx.moveTo(seg.pRim0.x, seg.pRim0.y);
                else ctx.lineTo(seg.pRim0.x, seg.pRim0.y);
            });
            ctx.closePath();
            ctx.stroke();
            ctx.restore();

            // Back rim segments
            rimPoints.forEach(seg => {
                if (seg.avgDepth < 0) {
                    drawColorfulRimSegment(seg);
                }
            });

            // Front rim segments drawn BEFORE foreground characters so front-row hamsters peek over the rim
            const frontSegments = rimPoints.filter(seg => seg.avgDepth >= 0).sort((a, b) => a.avgDepth - b.avgDepth);
            frontSegments.forEach(seg => drawColorfulRimSegment(seg));

            // Depth-sorted hamsters & Captain Coconut inside the boat across all concentric rings
            const flyingIds = new Set(g.flyingHamsters.filter(f => f.delay <= 0).map(f => f.hamster.id));
            g.lilyFlights.forEach(lf => flyingIds.add(lf.hamster.id));
            g.escapeJumps.forEach(ej => flyingIds.add(ej.hamster.id));
            const renderEntities: {
                type: 'student' | 'captain';
                ham?: HamsterStudent;
                proj: ReturnType<typeof projectBoatPoint>;
                depth: number;
            }[] = [];

            active.forEach(ham => {
                if (flyingIds.has(ham.id) || ham.onLilyPadIndex !== null) return;
                const lx = ham.curX * usableRadius;
                const ly = ham.curY * usableRadius;
                const rNorm = Math.min(1, Math.hypot(lx, ly) / Math.max(1, boatRadius));
                const seatZ = -bowlDepth * 0.14 * (1 - rNorm * 0.65) + hamRadius * 0.42;
                const proj = projectBoatPoint(lx, ly, seatZ, boatX, boatY);
                renderEntities.push({ type: 'student', ham, proj, depth: proj.depth });
            });

            const capBounce = Math.abs(Math.sin(g.captainPaddlePhase)) * 7 * Math.max(0.7, cameraScale);
            const capProj = projectBoatPoint(0, -boatRadius * 0.84, hamRadius * 0.65 + capBounce, boatX, boatY);
            renderEntities.push({ type: 'captain', proj: capProj, depth: capProj.depth });

            renderEntities.sort((a, b) => a.depth - b.depth);

            const isIdleLike = g.state === 'IDLE' || g.state === 'READY';

            renderEntities.forEach(ent => {
                if (ent.type === 'captain') {
                    const capR = captainRadius;
                    drawHamsterCharacter(
                        ctx,
                        ent.proj.x,
                        ent.proj.y,
                        capR,
                        { wobbleAngle: Math.sin(time * 10) * 0.12 - g.boatTiltRoll * 0.45 },
                        time,
                        true,
                        g.captainPaddlePhase,
                        isIdleLike
                    );
                    const tagY = ent.proj.y - capR - 22;
                    nameTagQueue.push({
                        x: ent.proj.x,
                        y: tagY,
                        anchorX: ent.proj.x,
                        anchorY: tagY,
                        name: 'CAPTAIN COCONUT 🥥',
                        displayText: active.length > 36 ? 'CAPTAIN 🥥' : 'CAPTAIN COCONUT 🥥',
                        isCaptain: true,
                        priority: 'captain',
                        fontSize: active.length > 36 ? 12.5 : 14,
                        boxH: active.length > 36 ? 23 : 25,
                        paddingX: 10,
                        maxWidth: 215
                    });
                } else if (ent.ham) {
                    const ham = ent.ham;
                    const screenX = ent.proj.x;
                    const screenY = ent.proj.y + Math.sin(time * 5 + ham.bobOffset) * 2.0;
                    const depthFactor = Math.max(-1, Math.min(1, ent.proj.depth / Math.max(1, boatRadius)));
                    const scale = 0.92 + (depthFactor + 1) * 0.10;
                    const drawnR = hamRadius * scale;

                    drawHamsterCharacter(ctx, screenX, screenY, drawnR, ham, time, false, g.captainPaddlePhase, isIdleLike);
                    const tagOffset = Math.max(14, drawnR + (tagTier.boxH * 0.72));
                    const tagY = screenY - tagOffset;
                    nameTagQueue.push({
                        x: screenX,
                        y: tagY,
                        anchorX: screenX,
                        anchorY: tagY,
                        name: ham.name,
                        displayText: formatSmartTagName(ham.name, tagTier.maxChars),
                        isCaptain: false,
                        priority: 'normal',
                        accentColor: ham.vest?.main,
                        fontSize: tagTier.fontSize,
                        boxH: tagTier.boxH,
                        paddingX: tagTier.paddingX,
                        maxWidth: tagTier.maxWidth
                    });
                }
            });

            // Foreground eliminated hamsters (if any legacy inner-tube floaters)
            drawEliminatedSet(true);

            // Students perched on floating water lilies — bigger hamsters with funny scared/relieved expressions & crisp names!
            const drawLilyHamster = (ham: HamsterStudent) => {
                if (ham.onLilyPadIndex === null) return;
                const pad = g.lotusPads[ham.onLilyPadIndex];
                if (!pad) return;
                const pos = getLotusPadScreenPos(pad, ham.onLilyPadIndex, w, h, time, layout);
                const isStalked =
                    (croc.huntTargetPadIndex === ham.onLilyPadIndex && (croc.phase === 'LILY_STALK' || croc.phase === 'LILY_LUNGE')) ||
                    (g.state === 'CROCODILE_BITE' && g.biteTargetId === ham.id);
                const isScared = ham.expression === 'terrified' || ham.expression === 'crying_funny' || ham.expression === 'hiding';
                const isRelieved = ham.expression === 'relieved_smug';

                // Pulsing red danger ring under the water lily currently being hunted by the crocodile!
                if (isStalked) {
                    ctx.save();
                    const pulseR = pos.r * (1.32 + Math.sin(time * 18) * 0.14);
                    ctx.strokeStyle = 'rgba(239, 35, 60, 0.9)';
                    ctx.lineWidth = 3.4;
                    ctx.setLineDash([7, 5]);
                    ctx.beginPath();
                    ctx.ellipse(pos.x, pos.y + 2, pulseR, pulseR * 0.58, 0, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.restore();
                }

                // Tremble wildly when scared, hop cheerfully when safe/relieved!
                const shiverX = isScared ? Math.sin(time * (isStalked ? 62 : 44) + ham.bobOffset) * (isStalked ? 3.5 : 2.1) : 0;
                const happyHop = isScared
                    ? Math.abs(Math.sin(time * 22 + ham.bobOffset)) * 2.5
                    : Math.abs(Math.sin((time - ham.lilyLandTime) * 5.5)) * 5;
                const sx = pos.x + shiverX;
                const sy = pos.y + pad.bounce * 8 - 14 - happyHop;
                const safeR = Math.max(22, Math.min(31, hamRadius * 1.06));

                if (g.state !== 'LILY_HUNT' && g.state !== 'CROCODILE_BITE') {
                    ham.expression = ham.relievedUntil > time ? 'relieved_smug' : 'happy';
                }
                ham.wobbleAngle = isScared
                    ? Math.sin(time * 36 + ham.bobOffset) * 0.16
                    : Math.sin(time * 6 + ham.bobOffset) * 0.08;
                drawHamsterCharacter(ctx, sx, sy, safeR, ham, time, false, g.captainPaddlePhase, false);

                // Dynamic status badge below the lily pad
                ctx.save();
                const statusBadge = isStalked
                    ? '😱 DANGER!!'
                    : isScared
                        ? '😰 UH-OH!!'
                        : isRelieved
                            ? '💨 ESCAPED!'
                            : 'SAFE! 🪷';
                const badgeFill = isStalked
                    ? '#EF233C'
                    : isScared
                        ? '#F59E0B'
                        : '#06D6A0';
                const badgeTextCol = isStalked ? '#FFFFFF' : '#073B4C';
                ctx.font = "800 11px 'Fredoka', sans-serif";
                const sbw = ctx.measureText(statusBadge).width + 12;
                const sbx = Math.max(safeLeft + sbw / 2, Math.min(safeRight - sbw / 2, sx));
                const sby = Math.min(h - 14, pos.y + pos.r * 0.65 + 11);
                ctx.fillStyle = badgeFill;
                ctx.strokeStyle = isStalked ? '#FFFFFF' : '#143324';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.roundRect(sbx - sbw / 2, sby - 9.5, sbw, 19, 9.5);
                ctx.fill();
                ctx.stroke();
                ctx.fillStyle = badgeTextCol;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(statusBadge, sbx, sby + 0.5);
                ctx.restore();

                const safeTagY = sy - safeR - 18;
                nameTagQueue.push({
                    x: sx,
                    y: safeTagY,
                    anchorX: sx,
                    anchorY: safeTagY,
                    name: ham.name,
                    displayText: formatSmartTagName(ham.name, Math.max(18, tagTier.maxChars)),
                    isCaptain: false,
                    priority: isStalked ? 'spotlight' : 'normal',
                    accentColor: isStalked ? '#EF233C' : '#06D6A0',
                    fontSize: Math.max(14, tagTier.fontSize + 0.5),
                    boxH: Math.max(24, tagTier.boxH + 1),
                    paddingX: Math.max(10, tagTier.paddingX),
                    maxWidth: Math.max(210, tagTier.maxWidth)
                });
            };

            const bitingLilyHamster =
                g.state === 'CROCODILE_BITE' && croc.phase === 'FINAL_BITE' && g.biteTargetId
                    ? active.find(hItem => hItem.id === g.biteTargetId && hItem.onLilyPadIndex !== null) || null
                    : null;

            active.forEach(ham => {
                if (ham.onLilyPadIndex === null) return;
                if (bitingLilyHamster && ham.id === bitingLilyHamster.id) return;
                drawLilyHamster(ham);
            });

            // Foreground patrolling/stalking/approaching crocodile
            if (isCrocSwimming && !crocBehindBoat) {
                drawCrocodileSwimming(croc, time, crocScale * 1.05);
            }

            // Lunging crocodile BACK pass (water foam, body, tail, open throat, tongue, lower jaw)
            if (!isCrocSwimming) {
                drawCrocodileLunging(croc, time, crocScale * 1.15, 'back');
            }

            // Draw the hamster currently being bitten right between the crocodile's lower and upper jaws!
            if (bitingLilyHamster) {
                drawLilyHamster(bitingLilyHamster);
            }

            // Resolve overlapping name tags cleanly within safe HUD bounds and render upright badges
            resolveNameTagCollisions(nameTagQueue, ctx, {
                left: safeLeft,
                right: safeRight,
                top: safeTop - 6,
                bottom: safeBottom + 14
            });
            // Draw normal tags first, Captain on top
            nameTagQueue
                .slice()
                .sort((a, b) => (a.isCaptain ? 1 : 0) - (b.isCaptain ? 1 : 0))
                .forEach(tag => drawNameTag(tag));

            // Airborne hamsters flying safely toward floating water lilies
            const arcScale = Math.max(0.68, cameraScale);
            g.lilyFlights.forEach(lf => {
                const t = Math.min(1, lf.t);
                const curX = lf.startX + (lf.targetX - lf.startX) * t;
                const arcHeight = Math.sin(t * Math.PI) * 185 * arcScale;
                const curY = lf.startY + (lf.targetY - lf.startY) * t - arcHeight;
                const zoomScale = 1 + Math.sin(t * Math.PI) * 0.65;

                lf.trail.push({ x: curX, y: curY });
                if (lf.trail.length > 16) lf.trail.shift();

                if (lf.trail.length > 2) {
                    ctx.save();
                    ctx.strokeStyle = t < 0.55 ? 'rgba(255, 255, 255, 0.8)' : 'rgba(6, 214, 160, 0.9)';
                    ctx.lineWidth = 4;
                    ctx.setLineDash([8, 6]);
                    ctx.beginPath();
                    lf.trail.forEach((pt, idx) => {
                        if (idx === 0) ctx.moveTo(pt.x, pt.y);
                        else ctx.lineTo(pt.x, pt.y);
                    });
                    ctx.stroke();
                    ctx.restore();
                }

                // Target highlight ring on destination water lily
                ctx.save();
                ctx.strokeStyle = `rgba(6, 214, 160, ${0.45 + Math.sin(time * 16) * 0.35})`;
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.ellipse(lf.targetX, lf.targetY + 4, 38, 21, 0, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();

                lf.hamster.wobbleAngle = t * Math.PI * 4.5;
                lf.hamster.expression = t < 0.65 ? 'shocked' : 'excited';
                const flyR = Math.max(24, hamRadius * zoomScale);
                drawHamsterCharacter(ctx, curX, curY, flyR, lf.hamster, time, false, g.captainPaddlePhase, false);

                const clampedTagY = Math.max(safeTop + 18, curY - flyR - 20);
                drawNameTag({
                    x: Math.max(safeLeft + 70, Math.min(safeRight - 70, curX)),
                    y: clampedTagY,
                    anchorX: curX,
                    anchorY: clampedTagY,
                    name: lf.hamster.name,
                    displayText: lf.hamster.name,
                    isCaptain: false,
                    priority: 'spotlight',
                    accentColor: '#06D6A0',
                    fontSize: 15.5,
                    boxH: 28,
                    paddingX: 12,
                    maxWidth: 260
                });
            });

            // Hilarious last-second escape jumps & return-to-boat leaps!
            g.escapeJumps.forEach(ej => {
                const t = Math.min(1, ej.t);
                const curX = ej.startX + (ej.targetX - ej.startX) * t;
                const arcH = Math.sin(t * Math.PI) * (ej.returnToBoat ? 195 : 210) * arcScale;
                const curY = ej.startY + (ej.targetY - ej.startY) * t - arcH;
                const zoomScale = 1 + Math.sin(t * Math.PI) * 0.72;

                ej.trail.push({ x: curX, y: curY });
                if (ej.trail.length > 18) ej.trail.shift();
                if (ej.trail.length > 2) {
                    ctx.save();
                    ctx.strokeStyle = ej.returnToBoat
                        ? 'rgba(56, 189, 248, 0.92)'
                        : 'rgba(255, 209, 102, 0.92)';
                    ctx.lineWidth = 4.5;
                    ctx.setLineDash([7, 5]);
                    ctx.beginPath();
                    ej.trail.forEach((pt, idx) => {
                        if (idx === 0) ctx.moveTo(pt.x, pt.y);
                        else ctx.lineTo(pt.x, pt.y);
                    });
                    ctx.stroke();
                    ctx.restore();
                }

                ej.hamster.wobbleAngle = (ej.returnToBoat ? 1 : -1) * t * Math.PI * 4;
                ej.hamster.expression = t < 0.45 ? 'terrified' : 'relieved_smug';
                const flyR = Math.max(25, hamRadius * zoomScale);
                drawHamsterCharacter(ctx, curX, curY, flyR, ej.hamster, time, false, g.captainPaddlePhase, false);

                const clampedTagY = Math.max(safeTop + 18, curY - flyR - 20);
                drawNameTag({
                    x: Math.max(safeLeft + 70, Math.min(safeRight - 70, curX)),
                    y: clampedTagY,
                    anchorX: curX,
                    anchorY: clampedTagY,
                    name: ej.hamster.name,
                    displayText: ej.hamster.name,
                    isCaptain: false,
                    priority: 'spotlight',
                    accentColor: ej.returnToBoat ? '#38BDF8' : '#FFD166',
                    fontSize: 15.5,
                    boxH: 28,
                    paddingX: 12,
                    maxWidth: 260
                });
            });

            // Chosen target hamster(s) arcing straight down into the crocodile's wide-open jaws!
            const launchArcScale = Math.max(0.72, cameraScale);
            g.flyingHamsters.forEach(fh => {
                if (fh.delay > 0 || fh.splashed) return;
                const t = Math.min(1, fh.t);
                const curX = fh.startX + (fh.targetX - fh.startX) * t;
                const arcPeak = fh.fromLilyPad ? 185 : 215;
                const curY = fh.startY + (fh.targetY - fh.startY) * t - Math.sin(t * Math.PI) * arcPeak * launchArcScale;
                // Shrink slightly right as the hamster drops inside the open mouth (t = 0.85..1.0)
                const mouthDropScale = t > 0.84 ? Math.max(0.45, 1 - ((t - 0.84) / 0.16) * 0.55) : 1;
                const zoomScale = (1 + Math.sin(t * Math.PI) * 0.72) * mouthDropScale;
                const flyR = Math.max(20, hamRadius * zoomScale);

                fh.trail.push({ x: curX, y: curY });
                if (fh.trail.length > 18) fh.trail.shift();
                if (fh.trail.length > 2) {
                    ctx.save();
                    ctx.strokeStyle = 'rgba(239, 35, 60, 0.88)';
                    ctx.lineWidth = 4.5;
                    ctx.setLineDash([8, 6]);
                    ctx.beginPath();
                    fh.trail.forEach((pt, idx) => {
                        if (idx === 0) ctx.moveTo(pt.x, pt.y);
                        else ctx.lineTo(pt.x, pt.y);
                    });
                    ctx.stroke();
                    ctx.restore();
                }

                fh.hamster.wobbleAngle = t * Math.PI * 6;
                fh.hamster.expression = 'scream';
                drawHamsterCharacter(ctx, curX, curY, flyR, fh.hamster, time, false, g.captainPaddlePhase, false);

                if (t < 0.92) {
                    const clampedTagY = Math.max(safeTop + 18, curY - flyR - 20);
                    drawNameTag({
                        x: Math.max(safeLeft + 70, Math.min(safeRight - 70, curX)),
                        y: clampedTagY,
                        anchorX: curX,
                        anchorY: clampedTagY,
                        name: fh.hamster.name,
                        displayText: fh.hamster.name,
                        isCaptain: false,
                        priority: 'spotlight',
                        accentColor: '#EF233C',
                        fontSize: 16,
                        boxH: 29,
                        paddingX: 12,
                        maxWidth: 270
                    });
                }
            });

            // Lunging crocodile FRONT pass (upper jaw, teeth, brow, eyes, CHOMP!! sunburst & happy-chew badge)
            // Drawn AFTER falling hamsters so the upper jaw truly chomps OVER the falling student!
            if (!isCrocSwimming) {
                drawCrocodileLunging(croc, time, crocScale * 1.15, 'front');
            }

            // Splash & sparkle particles
            g.particles.forEach(p => {
                ctx.save();
                ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
                ctx.fillStyle = p.color;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            });

            ctx.restore();
        };

        const loop = (now: number) => {
            const rawDt = Math.min(0.05, (now - lastFrameTime) / 1000);
            lastFrameTime = now;
            const g = gameRef.current;
            const dt = rawDt * g.slowMoFactor;
            const time = now / 1000;

            const parent = canvas.parentElement;
            const w = parent ? parent.clientWidth : window.innerWidth;
            const h = parent ? parent.clientHeight : window.innerHeight;

            updateGameLogic(dt, time, w, h);
            renderScene(time);

            animId = requestAnimationFrame(loop);
        };

        syncRoster(students);
        animId = requestAnimationFrame(loop);

        return () => {
            cancelAnimationFrame(animId);
            window.removeEventListener('resize', handleResize);
            soundRef.current.stopTropicalMusic();
        };
    }, []);

    return (
        <canvas
            ref={canvasRef}
            onClick={() => {
                if (canClickToSpin && onStageClick) {
                    onStageClick();
                }
            }}
            className={`w-full h-full block select-none ${canClickToSpin ? 'cursor-pointer' : ''}`}
        />
    );
});
