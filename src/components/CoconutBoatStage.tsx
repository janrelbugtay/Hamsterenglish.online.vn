import React, { useEffect, useRef, useImperativeHandle, forwardRef } from 'react';

export type CoconutWeatherMode = 'sunny' | 'stormy' | 'mix';

export interface CoconutBoatStageHandle {
    prepareRound: (roster: string[], targetsToPick: string[], durationSec: number) => void;
    beginSpin: () => void;
    startRound: (roster: string[], targetsToPick: string[], durationSec: number) => void;
    resetToIdle: (roster: string[]) => void;
    cycleCameraMode: () => 'side' | 'dynamic' | 'high';
    cycleWeatherMode: () => CoconutWeatherMode;
    setWeatherMode: (mode: CoconutWeatherMode) => void;
    getHamsterAvatar: (name: string) => string;
}

interface CoconutBoatStageProps {
    students: string[];
    isMuted: boolean;
    volume: number; // 0..100
    weatherMode?: CoconutWeatherMode;
    canClickToSpin?: boolean;
    isBackgroundMode?: boolean;
    onStageClick?: () => void;
    onStateChange?: (state: {
        phase: string;
        msg: string;
        eliminatedThisRound: string[];
        activeCount: number;
        chaseSecondsLeft?: number;
        cameraMode?: 'side' | 'dynamic' | 'high';
        weatherMode?: CoconutWeatherMode;
        effectiveWeather?: 'sunny' | 'stormy';
        isMusicPlaying?: boolean;
    }) => void;
    onRoundComplete?: (eliminatedNames: string[]) => void;
}

const FUR_PALETTES = [
    { body: '#FFE8C8', belly: '#FFFDF8', ear: '#FFAEBC', shadow: '#E8B884', name: 'Peach Mochi' },
    { body: '#F7C98B', belly: '#FFFBF0', ear: '#FFA6B8', shadow: '#D99B58', name: 'Honey Bear' },
    { body: '#E6BC94', belly: '#FFFDF4', ear: '#F7A8B8', shadow: '#BE8A5E', name: 'Cinnamon Roll' },
    { body: '#FFFDF9', belly: '#FFFFFF', ear: '#FFB3C6', shadow: '#E2D9CE', name: 'Snowy Mochi' },
    { body: '#DFE3EA', belly: '#FAFBFD', ear: '#FFB5C5', shadow: '#B0B8C7', name: 'Cloud Bunny' },
    { body: '#FFE184', belly: '#FFFDF2', ear: '#FFA8B8', shadow: '#E2B44F', name: 'Lemon Custard' },
    { body: '#FFC4D6', belly: '#FFF5F8', ear: '#FF8FAB', shadow: '#E290AB', name: 'Sakura Berry' },
    { body: '#DDD0FF', belly: '#FAF8FF', ear: '#F2A6D0', shadow: '#B29CE8', name: 'Cotton Lavender' },
    { body: '#BEEFE4', belly: '#F5FFFC', ear: '#FFA8C0', shadow: '#8ACBBF', name: 'Matcha Mint' }
];

const VEST_COLORS = [
    { main: '#FF8566', dark: '#E25E40', stripe: '#FFF2A6' },
    { main: '#FF6B9A', dark: '#DE4777', stripe: '#FFF7FA' },
    { main: '#4ADBC0', dark: '#29B29A', stripe: '#FFF8C9' },
    { main: '#5BC8FF', dark: '#309EE0', stripe: '#FFF2A6' },
    { main: '#FFD056', dark: '#E5A824', stripe: '#FFFFFF' },
    { main: '#B78CFF', dark: '#8D5FE0', stripe: '#FFF2FA' }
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

const STORM_PANIC_QUOTES = [
    "⚡ LIGHTNING!! SWIM BACK!! 😱",
    "💦 WE'RE ALL IN THE WATER!!",
    "🚣 HURRY BACK TO THE BOAT!!",
    "🐊 THE CROCODILE IS HERE!! SWIM!!",
    "⛈️ MY FUR IS SOAKED!! 😭",
    "💨 PADDLE FASTER!! BACK TO THE BOAT!!"
];

const STORM_STRANDED_QUOTES = [
    "WAIT FOR ME!! 😭",
    "I CAN'T REACH THE BOAT!! 😱",
    "THE WAVES ARE TOO STRONG!! 🌊",
    "SOMEONE THROW A ROPE!! 🆘",
    "OH NO!! I'M THE LAST ONE OUT!! 🐊"
];

const CROC_RIDER_QUOTES = [
    "YEEHAW!! GIDDYUP CROC!! 🤠🐊",
    "WHO NEEDS A BOAT?! 😎🐊",
    "BEST SEAT IN THE LAGOON!! ✨",
    "FREE CROC TAXI!! 🚕🐊",
    "FASTER, MR. CROC!! 🏄🐊",
    "WE'RE BESTIES NOW!! 💖🐊"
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

    playThunderRumble() {
        if (!this.sfxEnabled) return;
        this.init();
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        const bufferSize = Math.floor(this.ctx.sampleRate * 1.15);
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            const env = Math.sin((i / bufferSize) * Math.PI) * Math.exp(-i / (bufferSize * 0.65));
            data[i] = (Math.random() * 2 - 1) * env;
        }
        const noise = this.ctx.createBufferSource();
        noise.buffer = buffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(220, now);
        filter.frequency.linearRampToValueAtTime(95, now + 1.1);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.38 * this.volume, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 1.15);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);
        noise.start(now);
    }

    playThunderStrike() {
        if (!this.sfxEnabled) return;
        this.init();
        if (!this.ctx) return;
        const now = this.ctx.currentTime;

        // Sharp electric crackle burst
        const crackSize = Math.floor(this.ctx.sampleRate * 0.24);
        const crackBuf = this.ctx.createBuffer(1, crackSize, this.ctx.sampleRate);
        const crackData = crackBuf.getChannelData(0);
        for (let i = 0; i < crackSize; i++) {
            crackData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (crackSize * 0.25));
        }
        const crackSrc = this.ctx.createBufferSource();
        crackSrc.buffer = crackBuf;
        const crackFilter = this.ctx.createBiquadFilter();
        crackFilter.type = 'highpass';
        crackFilter.frequency.setValueAtTime(1100, now);
        const crackGain = this.ctx.createGain();
        crackGain.gain.setValueAtTime(0.55 * this.volume, now);
        crackGain.gain.exponentialRampToValueAtTime(0.01, now + 0.24);
        crackSrc.connect(crackFilter);
        crackFilter.connect(crackGain);
        crackGain.connect(this.ctx.destination);
        crackSrc.start(now);

        // Deep booming thunder удар
        const boom = this.ctx.createOscillator();
        const boomGain = this.ctx.createGain();
        boom.type = 'sawtooth';
        boom.frequency.setValueAtTime(140, now);
        boom.frequency.exponentialRampToValueAtTime(36, now + 0.75);
        const boomFilter = this.ctx.createBiquadFilter();
        boomFilter.type = 'lowpass';
        boomFilter.frequency.setValueAtTime(280, now);
        boomGain.gain.setValueAtTime(0.58 * this.volume, now);
        boomGain.gain.exponentialRampToValueAtTime(0.008, now + 0.8);
        boom.connect(boomFilter);
        boomFilter.connect(boomGain);
        boomGain.connect(this.ctx.destination);
        boom.start(now);
        boom.stop(now + 0.82);

        this.playThunderRumble();
    }

    playSwimStrokeSplash() {
        if (!this.sfxEnabled) return;
        this.init();
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        const len = Math.floor(this.ctx.sampleRate * 0.08);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.38));
        }
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(950 + Math.random() * 350, now);
        filter.Q.value = 1.6;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.11 * this.volume, now);
        gain.gain.exponentialRampToValueAtTime(0.005, now + 0.08);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);
        src.start(now);
    }

    playClimbAboardChime() {
        if (!this.sfxEnabled) return;
        this.init();
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        const notes = [587.33, 880.0];
        notes.forEach((freq, idx) => {
            if (!this.ctx) return;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, now + idx * 0.055);
            gain.gain.setValueAtTime(0.14 * this.volume, now + idx * 0.055);
            gain.gain.exponentialRampToValueAtTime(0.004, now + idx * 0.055 + 0.16);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(now + idx * 0.055);
            osc.stop(now + idx * 0.055 + 0.17);
        });
    }

    playModeSwitchChime() {
        if (!this.sfxEnabled) return;
        this.init();
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
            if (!this.ctx) return;
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now + idx * 0.045);
            gain.gain.setValueAtTime(0.13 * this.volume, now + idx * 0.045);
            gain.gain.exponentialRampToValueAtTime(0.004, now + idx * 0.045 + 0.15);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(now + idx * 0.045);
            osc.stop(now + idx * 0.045 + 0.16);
        });
    }

    playElectricZap() {
        if (!this.sfxEnabled) return;
        this.init();
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(1600, now);
        osc.frequency.exponentialRampToValueAtTime(240, now + 0.12);
        gain.gain.setValueAtTime(0.15 * this.volume, now);
        gain.gain.exponentialRampToValueAtTime(0.005, now + 0.13);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.14);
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
    inStormWater: boolean;
    wantsCrocRide: boolean;
    ridingCroc: boolean;
    stormSwimPhase: 'ejecting' | 'treading' | 'swimming_back' | 'climbing_in' | 'swimming_to_croc' | 'hopping_on_croc' | 'riding_croc';
    stormWaterX: number;
    stormWaterY: number;
    stormStartX: number;
    stormStartY: number;
    stormSwimStartX: number;
    stormSwimStartY: number;
    stormEjectT: number;
    stormSwimBackStartTime: number;
    stormSwimBackProgress: number;
    stormClimbT: number;
    stormReturnTime: number;
    stormWaterAngle: number;
    stormWaterRadiusRatio: number;
    stormSwimTrail: { x: number; y: number }[];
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
    targetPadIndex: number | null; // null when leaping back into the coconut boat or onto the crocodile!
    returnToBoat?: boolean;
    rideCroc?: boolean;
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
    const lineCol = '#5A3320';
    targetCtx.save();
    targetCtx.translate(0, -r * 0.72);

    // Cute Billowing Cherry-Red & Gold Sailor Bandana with soft ribbon tails
    const scarfWave = Math.sin(captainPaddlePhase * 0.9) * r * 0.08;
    targetCtx.fillStyle = '#FF4D6D';
    targetCtx.strokeStyle = lineCol;
    targetCtx.lineWidth = Math.max(1.7, r * 0.068);
    targetCtx.lineJoin = 'round';
    targetCtx.beginPath();
    targetCtx.moveTo(-r * 0.24, r * 1.02);
    targetCtx.quadraticCurveTo(-r * 0.56, r * 1.18 + scarfWave, -r * 0.74, r * 1.32 + scarfWave);
    targetCtx.lineTo(-r * 0.52, r * 1.40 + scarfWave);
    targetCtx.quadraticCurveTo(-r * 0.30, r * 1.22, -r * 0.10, r * 1.08);
    targetCtx.closePath();
    targetCtx.fill();
    targetCtx.stroke();

    // Soft rounded sailor neckerchief collar with gold stitch trim
    targetCtx.beginPath();
    targetCtx.ellipse(0, r * 1.00, r * 0.66, r * 0.20, 0, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.stroke();
    targetCtx.strokeStyle = '#FFE066';
    targetCtx.lineWidth = Math.max(1.3, r * 0.048);
    targetCtx.beginPath();
    targetCtx.ellipse(0, r * 1.00, r * 0.55, r * 0.11, 0, 0.18, Math.PI - 0.18);
    targetCtx.stroke();

    // Cute golden bell / captain charm at the center of the bandana
    const bellGrad = targetCtx.createRadialGradient(-r * 0.04, r * 1.12, r * 0.02, 0, r * 1.16, r * 0.14);
    bellGrad.addColorStop(0, '#FFFDF0');
    bellGrad.addColorStop(0.5, '#FFD966');
    bellGrad.addColorStop(1, '#E89B22');
    targetCtx.fillStyle = bellGrad;
    targetCtx.strokeStyle = lineCol;
    targetCtx.lineWidth = Math.max(1.5, r * 0.06);
    targetCtx.beginPath();
    targetCtx.arc(0, r * 1.16, r * 0.125, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.stroke();
    targetCtx.fillStyle = '#FFFFFF';
    targetCtx.beginPath();
    targetCtx.arc(-r * 0.04, r * 1.12, r * 0.036, 0, Math.PI * 2);
    targetCtx.fill();

    // Soft cherry-pink silk chin strap looping gently under Captain's mochi cheeks
    targetCtx.strokeStyle = '#FF5C7C';
    targetCtx.lineWidth = Math.max(1.7, r * 0.065);
    targetCtx.beginPath();
    targetCtx.moveTo(-r * 0.70, r * 0.12);
    targetCtx.quadraticCurveTo(-r * 0.54, r * 0.84, 0, r * 0.94);
    targetCtx.quadraticCurveTo(r * 0.54, r * 0.84, r * 0.70, r * 0.12);
    targetCtx.stroke();

    // Soft underside shadow of Vietnamese Conical Nón Lá Hat
    targetCtx.fillStyle = 'rgba(110, 66, 30, 0.36)';
    targetCtx.beginPath();
    targetCtx.ellipse(0, r * 0.10, r * 1.32, r * 0.25, 0, 0, Math.PI * 2);
    targetCtx.fill();

    // Sunlit plush Vietnamese Conical Nón Lá Straw Hat
    const hatGrad = targetCtx.createLinearGradient(-r * 1.4, -r * 0.94, r * 1.4, r * 0.20);
    hatGrad.addColorStop(0, '#FFFDF7');
    hatGrad.addColorStop(0.32, '#FCEBC2');
    hatGrad.addColorStop(0.72, '#EDC582');
    hatGrad.addColorStop(1, '#CC9248');
    targetCtx.fillStyle = hatGrad;
    targetCtx.strokeStyle = lineCol;
    targetCtx.lineWidth = Math.max(2.1, r * 0.082);
    targetCtx.lineJoin = 'round';
    targetCtx.beginPath();
    targetCtx.moveTo(-r * 1.42, r * 0.08);
    targetCtx.quadraticCurveTo(-r * 0.50, -r * 0.56, 0, -r * 0.94);
    targetCtx.quadraticCurveTo(r * 0.50, -r * 0.56, r * 1.42, r * 0.08);
    targetCtx.quadraticCurveTo(0, r * 0.34, -r * 1.42, r * 0.08);
    targetCtx.closePath();
    targetCtx.fill();
    targetCtx.stroke();

    // Delicate palm-leaf ribs
    targetCtx.strokeStyle = 'rgba(138, 86, 40, 0.22)';
    targetCtx.lineWidth = Math.max(1.0, r * 0.04);
    [-0.90, -0.56, -0.25, 0, 0.25, 0.56, 0.90].forEach(rx => {
        targetCtx.beginPath();
        targetCtx.moveTo(0, -r * 0.90);
        targetCtx.lineTo(rx * r * 1.30, r * (0.12 + (1 - Math.abs(rx)) * 0.12));
        targetCtx.stroke();
    });

    // Woven bamboo concentric rings
    targetCtx.strokeStyle = 'rgba(115, 74, 38, 0.32)';
    targetCtx.lineWidth = Math.max(1.1, r * 0.044);
    [0.28, 0.55, 0.80].forEach(t => {
        const hw = r * 1.38 * t;
        const hy = -r * 0.92 + (r * 1.02) * t;
        targetCtx.beginPath();
        targetCtx.moveTo(-hw, hy);
        targetCtx.quadraticCurveTo(0, hy + r * 0.20 * t, hw, hy);
        targetCtx.stroke();
    });

    // Cute Coral-Red Captain Star Badge + Pastel Hibiscus Blossom on the brim!
    targetCtx.fillStyle = '#FF4D6D';
    targetCtx.strokeStyle = lineCol;
    targetCtx.lineWidth = Math.max(1.3, r * 0.05);
    targetCtx.beginPath();
    targetCtx.arc(0, -r * 0.36, r * 0.22, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.stroke();

    targetCtx.fillStyle = '#FFE066';
    targetCtx.beginPath();
    for (let s = 0; s < 10; s++) {
        const sr = s % 2 === 0 ? r * 0.135 : r * 0.062;
        const sa = -Math.PI / 2 + (s * Math.PI) / 5;
        const sx = Math.cos(sa) * sr;
        const sy = -r * 0.36 + Math.sin(sa) * sr;
        if (s === 0) targetCtx.moveTo(sx, sy);
        else targetCtx.lineTo(sx, sy);
    }
    targetCtx.closePath();
    targetCtx.fill();

    // Adorable mini tropical pink hibiscus tucked onto right brim
    targetCtx.save();
    targetCtx.translate(r * 0.64, -r * 0.12);
    targetCtx.fillStyle = '#FF8FAB';
    targetCtx.strokeStyle = lineCol;
    targetCtx.lineWidth = Math.max(1.1, r * 0.042);
    for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        targetCtx.beginPath();
        targetCtx.arc(Math.cos(a) * r * 0.12, Math.sin(a) * r * 0.12, r * 0.095, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
    }
    targetCtx.fillStyle = '#FFE066';
    targetCtx.beginPath();
    targetCtx.arc(0, 0, r * 0.075, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.restore();

    // Soft glossy sunlight edge glint on left slope of hat
    targetCtx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    targetCtx.lineWidth = Math.max(1.8, r * 0.068);
    targetCtx.lineCap = 'round';
    targetCtx.beginPath();
    targetCtx.moveTo(-r * 0.16, -r * 0.76);
    targetCtx.lineTo(-r * 0.94, -r * 0.08);
    targetCtx.stroke();

    targetCtx.restore();

    // Artisanal Golden Bamboo Rowing Oar dipping rhythmically into the lagoon
    const strokeAngle = Math.sin(captainPaddlePhase) * 0.44;
    targetCtx.save();
    targetCtx.translate(r * 0.42, r * 0.28);
    targetCtx.rotate(0.50 + strokeAngle);

    targetCtx.strokeStyle = lineCol;
    targetCtx.lineWidth = Math.max(7.2, r * 0.27);
    targetCtx.lineCap = 'round';
    targetCtx.beginPath();
    targetCtx.moveTo(-r * 0.96, -r * 0.42);
    targetCtx.lineTo(r * 2.12, r * 0.92);
    targetCtx.stroke();

    const shaftGrad = targetCtx.createLinearGradient(-r, -r * 0.5, r * 2.2, r);
    shaftGrad.addColorStop(0, '#FBE2AD');
    shaftGrad.addColorStop(0.5, '#EBC176');
    shaftGrad.addColorStop(1, '#CC9446');
    targetCtx.strokeStyle = shaftGrad;
    targetCtx.lineWidth = Math.max(4.5, r * 0.17);
    targetCtx.beginPath();
    targetCtx.moveTo(-r * 0.96, -r * 0.42);
    targetCtx.lineTo(r * 2.12, r * 0.92);
    targetCtx.stroke();

    targetCtx.strokeStyle = '#7A4B28';
    targetCtx.lineWidth = Math.max(1.5, r * 0.055);
    [0.14, 0.44, 0.72].forEach(t => {
        const nx = -r * 0.96 + r * 3.08 * t;
        const ny = -r * 0.42 + r * 1.34 * t;
        targetCtx.beginPath();
        targetCtx.moveTo(nx - r * 0.05, ny + r * 0.10);
        targetCtx.lineTo(nx + r * 0.05, ny - r * 0.10);
        targetCtx.stroke();
    });

    const bladeGrad = targetCtx.createLinearGradient(r * 1.80, r * 0.66, r * 2.80, r * 1.24);
    bladeGrad.addColorStop(0, '#F2CCA2');
    bladeGrad.addColorStop(0.5, '#D1935F');
    bladeGrad.addColorStop(1, '#986032');
    targetCtx.fillStyle = bladeGrad;
    targetCtx.strokeStyle = lineCol;
    targetCtx.lineWidth = Math.max(2.0, r * 0.075);
    targetCtx.beginPath();
    targetCtx.ellipse(r * 2.34, r * 1.01, r * 0.56, r * 0.27, 0.4, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.stroke();

    targetCtx.strokeStyle = 'rgba(255, 248, 232, 0.55)';
    targetCtx.lineWidth = Math.max(1.4, r * 0.05);
    targetCtx.beginPath();
    targetCtx.moveTo(r * 1.94, r * 0.84);
    targetCtx.lineTo(r * 2.60, r * 1.12);
    targetCtx.stroke();

    targetCtx.strokeStyle = '#FF4D6D';
    targetCtx.lineWidth = Math.max(2.3, r * 0.085);
    targetCtx.beginPath();
    targetCtx.moveTo(r * 1.72, r * 0.84);
    targetCtx.lineTo(r * 1.84, r * 0.65);
    targetCtx.stroke();

    // Cute chubby creamy captain paws gripping the bamboo oar!
    targetCtx.fillStyle = '#FFF9EE';
    targetCtx.strokeStyle = lineCol;
    targetCtx.lineWidth = Math.max(1.5, r * 0.06);
    targetCtx.beginPath();
    targetCtx.ellipse(-r * 0.44, -r * 0.19, r * 0.17, r * 0.135, 0.4, 0, Math.PI * 2);
    targetCtx.ellipse(r * 0.18, r * 0.08, r * 0.17, r * 0.135, 0.4, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.stroke();

    const splashPulse = 0.85 + Math.abs(Math.cos(captainPaddlePhase)) * 0.35;
    targetCtx.fillStyle = 'rgba(224, 242, 254, 0.94)';
    targetCtx.beginPath();
    targetCtx.arc(r * 2.56, r * 1.10, r * 0.22 * splashPulse, 0, Math.PI * 2);
    targetCtx.arc(r * 2.14, r * 1.20, r * 0.17 * splashPulse, 0, Math.PI * 2);
    targetCtx.arc(r * 2.82, r * 0.95, r * 0.11 * splashPulse, 0, Math.PI * 2);
    targetCtx.fill();

    targetCtx.restore();
}

function drawHamsterAccessory(targetCtx: CanvasRenderingContext2D, r: number, type: string, time = 0) {
    targetCtx.save();
    targetCtx.strokeStyle = '#5A3320';
    targetCtx.lineWidth = Math.max(1.6, r * 0.072);
    targetCtx.lineJoin = 'round';

    if (type === 'pink_bow') {
        targetCtx.translate(-r * 0.48, -r * 0.78);
        targetCtx.rotate(-0.22);
        // Cute little ribbon tails
        targetCtx.fillStyle = '#FF7597';
        targetCtx.beginPath();
        targetCtx.ellipse(-r * 0.12, r * 0.16, r * 0.08, r * 0.15, 0.35, 0, Math.PI * 2);
        targetCtx.ellipse(r * 0.12, r * 0.16, r * 0.08, r * 0.15, -0.35, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
        // Puffy polka-dot bow loops
        targetCtx.fillStyle = '#FF5D8F';
        targetCtx.beginPath();
        targetCtx.ellipse(-r * 0.24, 0, r * 0.25, r * 0.18, -0.22, 0, Math.PI * 2);
        targetCtx.ellipse(r * 0.24, 0, r * 0.25, r * 0.18, 0.22, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
        // Cute white polka dots
        targetCtx.fillStyle = '#FFF5F8';
        targetCtx.beginPath();
        targetCtx.arc(-r * 0.27, -r * 0.03, r * 0.045, 0, Math.PI * 2);
        targetCtx.arc(r * 0.27, -r * 0.03, r * 0.045, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.fillStyle = '#FFA6C1';
        targetCtx.beginPath();
        targetCtx.arc(0, 0, r * 0.12, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
    } else if (type === 'sunglasses') {
        // Cute rounded pastel-framed sunny shades perched jauntily
        targetCtx.fillStyle = '#FF7AA2';
        targetCtx.beginPath();
        targetCtx.roundRect(-r * 0.68, -r * 0.24, r * 0.56, r * 0.36, r * 0.16);
        targetCtx.roundRect(r * 0.12, -r * 0.24, r * 0.56, r * 0.36, r * 0.16);
        targetCtx.fill();
        targetCtx.stroke();
        targetCtx.fillStyle = '#2B2340';
        targetCtx.beginPath();
        targetCtx.roundRect(-r * 0.61, -r * 0.18, r * 0.42, r * 0.24, r * 0.11);
        targetCtx.roundRect(r * 0.19, -r * 0.18, r * 0.42, r * 0.24, r * 0.11);
        targetCtx.fill();
        // Glossy pastel lens glints
        targetCtx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        targetCtx.lineWidth = Math.max(1.5, r * 0.058);
        targetCtx.lineCap = 'round';
        targetCtx.beginPath();
        targetCtx.moveTo(-r * 0.52, -r * 0.12);
        targetCtx.lineTo(-r * 0.38, -r * 0.01);
        targetCtx.moveTo(r * 0.28, -r * 0.12);
        targetCtx.lineTo(r * 0.42, -r * 0.01);
        targetCtx.stroke();
        targetCtx.strokeStyle = '#FFD166';
        targetCtx.lineWidth = Math.max(2, r * 0.075);
        targetCtx.beginPath();
        targetCtx.moveTo(-r * 0.12, -r * 0.09);
        targetCtx.lineTo(r * 0.12, -r * 0.09);
        targetCtx.stroke();
    } else if (type === 'sailor_hat') {
        targetCtx.translate(0, -r * 0.86);
        targetCtx.fillStyle = '#FFFFFF';
        targetCtx.beginPath();
        targetCtx.ellipse(0, -r * 0.14, r * 0.48, r * 0.32, 0, Math.PI, 0);
        targetCtx.closePath();
        targetCtx.fill();
        targetCtx.stroke();
        targetCtx.fillStyle = '#3B82F6';
        targetCtx.beginPath();
        targetCtx.roundRect(-r * 0.48, -r * 0.16, r * 0.96, r * 0.17, r * 0.06);
        targetCtx.fill();
        targetCtx.stroke();
        // Cute fluffy white pom-pom on top + gold star
        targetCtx.fillStyle = '#FF7597';
        targetCtx.beginPath();
        targetCtx.arc(0, -r * 0.46, r * 0.10, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
        targetCtx.fillStyle = '#FFE066';
        targetCtx.beginPath();
        targetCtx.arc(0, -r * 0.26, r * 0.075, 0, Math.PI * 2);
        targetCtx.fill();
    } else if (type === 'headband') {
        // Cute pastel coral knotted headband with little bunny-ribbon ears!
        targetCtx.fillStyle = '#FF6B8A';
        targetCtx.beginPath();
        targetCtx.roundRect(-r * 0.84, -r * 0.56, r * 1.68, r * 0.20, r * 0.10);
        targetCtx.fill();
        targetCtx.stroke();
        targetCtx.fillStyle = '#FFF5F8';
        targetCtx.beginPath();
        targetCtx.ellipse(0, -r * 0.46, r * 0.65, r * 0.035, 0, 0, Math.PI * 2);
        targetCtx.fill();
        // Cute little side bow knot
        targetCtx.fillStyle = '#FF8FAB';
        targetCtx.beginPath();
        targetCtx.ellipse(r * 0.54, -r * 0.64, r * 0.14, r * 0.10, -0.45, 0, Math.PI * 2);
        targetCtx.ellipse(r * 0.72, -r * 0.56, r * 0.14, r * 0.10, 0.35, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
    } else if (type === 'flower') {
        targetCtx.translate(r * 0.50, -r * 0.74);
        // Little mint leaf behind sakura blossom
        targetCtx.fillStyle = '#6EE7B7';
        targetCtx.beginPath();
        targetCtx.ellipse(r * 0.22, r * 0.12, r * 0.16, r * 0.09, 0.45, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
        targetCtx.fillStyle = '#FF9EBB';
        for (let p = 0; p < 5; p++) {
            const a = (p / 5) * Math.PI * 2 - Math.PI / 2;
            targetCtx.beginPath();
            targetCtx.arc(Math.cos(a) * r * 0.17, Math.sin(a) * r * 0.17, r * 0.14, 0, Math.PI * 2);
            targetCtx.fill();
            targetCtx.stroke();
        }
        targetCtx.fillStyle = '#FFE066';
        targetCtx.beginPath();
        targetCtx.arc(0, 0, r * 0.115, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
        targetCtx.fillStyle = '#FFFFFF';
        targetCtx.beginPath();
        targetCtx.arc(-r * 0.03, -r * 0.03, r * 0.035, 0, Math.PI * 2);
        targetCtx.fill();
    } else if (type === 'propeller_cap') {
        targetCtx.translate(0, -r * 0.84);
        targetCtx.fillStyle = '#5EEAD4';
        targetCtx.beginPath();
        targetCtx.arc(0, 0, r * 0.46, Math.PI, 0);
        targetCtx.closePath();
        targetCtx.fill();
        targetCtx.stroke();
        targetCtx.fillStyle = '#FFE066';
        targetCtx.beginPath();
        targetCtx.arc(0, 0, r * 0.46, Math.PI * 1.25, Math.PI * 1.75);
        targetCtx.lineTo(0, 0);
        targetCtx.closePath();
        targetCtx.fill();
        targetCtx.stroke();
        targetCtx.beginPath();
        targetCtx.moveTo(0, -r * 0.46);
        targetCtx.lineTo(0, -r * 0.60);
        targetCtx.stroke();
        const spinW = Math.max(0.26, Math.abs(Math.cos(time * 14))) * r * 0.46;
        targetCtx.fillStyle = '#FF6B9A';
        targetCtx.beginPath();
        targetCtx.ellipse(0, -r * 0.60, spinW, r * 0.08, 0, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
    } else if (type === 'straw_hat') {
        targetCtx.translate(0, -r * 0.82);
        targetCtx.fillStyle = '#FCE28B';
        targetCtx.beginPath();
        targetCtx.ellipse(0, 0, r * 0.88, r * 0.21, 0, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
        targetCtx.beginPath();
        targetCtx.arc(0, -r * 0.02, r * 0.48, Math.PI, 0);
        targetCtx.closePath();
        targetCtx.fill();
        targetCtx.stroke();
        targetCtx.fillStyle = '#FF6B8A';
        targetCtx.beginPath();
        targetCtx.roundRect(-r * 0.47, -r * 0.12, r * 0.94, r * 0.11, r * 0.05);
        targetCtx.fill();
        targetCtx.stroke();
        // Cute tiny white daisy on hat band
        targetCtx.fillStyle = '#FFFFFF';
        targetCtx.beginPath();
        targetCtx.arc(r * 0.30, -r * 0.07, r * 0.09, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.fillStyle = '#FFE066';
        targetCtx.beginPath();
        targetCtx.arc(r * 0.30, -r * 0.07, r * 0.045, 0, Math.PI * 2);
        targetCtx.fill();
    } else if (type === 'leaf_sprout') {
        const sway = Math.sin(time * 4.5) * 0.12;
        targetCtx.translate(0, -r * 0.86);
        targetCtx.rotate(sway);
        targetCtx.strokeStyle = '#2D8A61';
        targetCtx.lineWidth = Math.max(2.0, r * 0.085);
        targetCtx.lineCap = 'round';
        targetCtx.beginPath();
        targetCtx.moveTo(0, 0);
        targetCtx.quadraticCurveTo(r * 0.04, -r * 0.14, 0, -r * 0.26);
        targetCtx.stroke();
        targetCtx.fillStyle = '#6EE7B7';
        targetCtx.strokeStyle = '#246B4B';
        targetCtx.lineWidth = Math.max(1.4, r * 0.06);
        targetCtx.beginPath();
        targetCtx.ellipse(-r * 0.20, -r * 0.26, r * 0.22, r * 0.12, -0.42, 0, Math.PI * 2);
        targetCtx.ellipse(r * 0.20, -r * 0.26, r * 0.22, r * 0.12, 0.42, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
        // Tiny glossy dewdrop highlight
        targetCtx.fillStyle = '#FFFFFF';
        targetCtx.beginPath();
        targetCtx.arc(-r * 0.22, -r * 0.29, r * 0.045, 0, Math.PI * 2);
        targetCtx.arc(r * 0.18, -r * 0.29, r * 0.045, 0, Math.PI * 2);
        targetCtx.fill();
    }

    targetCtx.restore();
}

function drawWinnerCrown(targetCtx: CanvasRenderingContext2D, r: number) {
    targetCtx.save();
    targetCtx.translate(0, -r * 1.02);
    const crownGrad = targetCtx.createLinearGradient(-r * 0.5, -r * 0.55, r * 0.5, 0);
    crownGrad.addColorStop(0, '#FFF3B0');
    crownGrad.addColorStop(0.5, '#FFD60A');
    crownGrad.addColorStop(1, '#F59E0B');
    targetCtx.fillStyle = crownGrad;
    targetCtx.strokeStyle = '#5A3320';
    targetCtx.lineWidth = Math.max(2.0, r * 0.08);
    targetCtx.lineJoin = 'round';
    targetCtx.beginPath();
    targetCtx.moveTo(-r * 0.48, 0);
    targetCtx.lineTo(-r * 0.56, -r * 0.44);
    targetCtx.lineTo(-r * 0.20, -r * 0.18);
    targetCtx.lineTo(0, -r * 0.54);
    targetCtx.lineTo(r * 0.20, -r * 0.18);
    targetCtx.lineTo(r * 0.56, -r * 0.44);
    targetCtx.lineTo(r * 0.48, 0);
    targetCtx.closePath();
    targetCtx.fill();
    targetCtx.stroke();
    // Sparkling pink gem in crown center
    targetCtx.fillStyle = '#FF5D8F';
    targetCtx.beginPath();
    targetCtx.arc(0, -r * 0.13, r * 0.085, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.fillStyle = '#FFFFFF';
    targetCtx.beginPath();
    targetCtx.arc(-r * 0.025, -r * 0.155, r * 0.03, 0, Math.PI * 2);
    targetCtx.fill();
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
    isIdleState = false,
    fastMode = false
) {
    targetCtx.save();
    targetCtx.translate(x, y);

    const wobble = hamster.wobbleAngle || 0;
    targetCtx.rotate(wobble);

    // Subtle squishy mochi breathing bounce for lively kawaii charm!
    const bobSeed = hamster.bobOffset || 0;
    const breath = isIdleState ? Math.sin(time * 3.8 + bobSeed) * 0.035 : Math.sin(time * 7.5 + bobSeed) * 0.022;
    targetCtx.scale(1 + breath, 1 - breath * 0.85);

    const palette = hamster.palette || FUR_PALETTES[0];
    const vest = isCaptain
        ? { main: '#FF4D6D', dark: '#C9184A', stripe: '#FFE066' }
        : (hamster.vest || VEST_COLORS[0]);
    const furColor = isCaptain ? '#F4A95B' : palette.body;
    const bellyColor = isCaptain ? '#FFFBF0' : palette.belly;
    const furShadow = isCaptain ? '#CC7A32' : palette.shadow;
    const earInnerCol = isCaptain ? '#FFA6B8' : palette.ear;
    const lineCol = '#5A3320';
    const expr = isCaptain ? 'captain' : (hamster.expression || 'happy');
    const outlineW = Math.max(1.85, radius * 0.084);

    // Natural periodic blinking when calm/happy/captain
    const blinkCycle = (time * 0.42 + bobSeed * 0.73) % 1;
    const isBlinking = (expr === 'happy' || expr === 'captain') && blinkCycle > 0.955;

    // Grounded soft pastel contact shadow under plush body
    targetCtx.fillStyle = 'rgba(70, 38, 22, 0.22)';
    targetCtx.beginPath();
    targetCtx.ellipse(0, radius * 1.06, radius * 0.86, radius * 0.30, 0, 0, Math.PI * 2);
    targetCtx.fill();

    // Cute tiny rosy stubby mochi feet peeking under the plump belly
    targetCtx.fillStyle = '#FFC8D6';
    targetCtx.strokeStyle = lineCol;
    targetCtx.lineWidth = Math.max(1.5, radius * 0.068);
    [-1, 1].forEach(dir => {
        targetCtx.beginPath();
        targetCtx.ellipse(dir * radius * 0.38, radius * 0.97, radius * 0.22, radius * 0.13, dir * 0.16, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
        // Tiny pink paw bean highlight
        targetCtx.fillStyle = '#FF94B2';
        targetCtx.beginPath();
        targetCtx.arc(dir * radius * 0.40, radius * 0.97, radius * 0.055, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.fillStyle = '#FFC8D6';
    });

    // Compact round squishy chibi lower body
    if (fastMode) {
        targetCtx.fillStyle = furColor;
    } else {
        const bodyGrad = targetCtx.createRadialGradient(-radius * 0.22, radius * 0.45, radius * 0.08, 0, radius * 0.62, radius * 0.86);
        bodyGrad.addColorStop(0, bellyColor);
        bodyGrad.addColorStop(0.58, furColor);
        bodyGrad.addColorStop(1, furShadow);
        targetCtx.fillStyle = bodyGrad;
    }
    targetCtx.strokeStyle = lineCol;
    targetCtx.lineWidth = outlineW;
    targetCtx.beginPath();
    targetCtx.ellipse(0, radius * 0.64, radius * 0.78, radius * 0.44, 0, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.stroke();

    // Cute rounded pastel life-vest / sailor jacket (compact & plush so chibi head is the star!)
    if (fastMode) {
        targetCtx.fillStyle = vest.main;
    } else {
        const vestGrad = targetCtx.createLinearGradient(-radius * 0.78, radius * 0.32, radius * 0.78, radius * 0.96);
        vestGrad.addColorStop(0, vest.main);
        vestGrad.addColorStop(0.62, vest.main);
        vestGrad.addColorStop(1, vest.dark);
        targetCtx.fillStyle = vestGrad;
    }
    targetCtx.strokeStyle = lineCol;
    targetCtx.lineWidth = outlineW;
    targetCtx.beginPath();
    targetCtx.moveTo(-radius * 0.72, radius * 0.36);
    targetCtx.bezierCurveTo(-radius * 0.86, radius * 0.62, -radius * 0.76, radius * 0.94, -radius * 0.34, radius * 0.96);
    targetCtx.quadraticCurveTo(0, radius * 1.00, radius * 0.34, radius * 0.96);
    targetCtx.bezierCurveTo(radius * 0.76, radius * 0.94, radius * 0.86, radius * 0.62, radius * 0.72, radius * 0.36);
    targetCtx.closePath();
    targetCtx.fill();
    targetCtx.stroke();

    // Soft glossy pill highlights on puffy vest shoulders
    targetCtx.fillStyle = 'rgba(255, 255, 255, 0.34)';
    targetCtx.beginPath();
    targetCtx.ellipse(-radius * 0.46, radius * 0.54, radius * 0.16, radius * 0.10, -0.35, 0, Math.PI * 2);
    targetCtx.ellipse(radius * 0.46, radius * 0.54, radius * 0.14, radius * 0.09, 0.35, 0, Math.PI * 2);
    targetCtx.fill();

    // Fluffy cream tummy oval peeking from center of vest
    targetCtx.fillStyle = bellyColor;
    targetCtx.beginPath();
    targetCtx.ellipse(0, radius * 0.64, radius * 0.30, radius * 0.31, 0, 0, Math.PI * 2);
    targetCtx.fill();

    if (isCaptain) {
        // Captain's cute gold epaulettes & shiny brass buttons
        targetCtx.fillStyle = '#FFE066';
        targetCtx.strokeStyle = lineCol;
        targetCtx.lineWidth = Math.max(1.3, radius * 0.05);
        [-1, 1].forEach(dir => {
            targetCtx.beginPath();
            targetCtx.ellipse(dir * radius * 0.68, radius * 0.40, radius * 0.20, radius * 0.095, dir * 0.20, 0, Math.PI * 2);
            targetCtx.fill();
            targetCtx.stroke();
            targetCtx.beginPath();
            targetCtx.arc(dir * radius * 0.36, radius * 0.58, radius * 0.06, 0, Math.PI * 2);
            targetCtx.arc(dir * radius * 0.38, radius * 0.78, radius * 0.06, 0, Math.PI * 2);
            targetCtx.fill();
            targetCtx.stroke();
        });
    } else {
        // Soft pastel reflective stripes & cute shiny golden star clasp (no harsh dark belt!)
        targetCtx.fillStyle = vest.stripe;
        targetCtx.beginPath();
        targetCtx.roundRect(-radius * 0.68, radius * 0.56, radius * 0.28, radius * 0.11, radius * 0.055);
        targetCtx.roundRect(radius * 0.40, radius * 0.56, radius * 0.28, radius * 0.11, radius * 0.055);
        targetCtx.fill();

        // Soft cream waist ribbon + cute golden star clasp
        targetCtx.fillStyle = '#FFF7E8';
        targetCtx.strokeStyle = lineCol;
        targetCtx.lineWidth = Math.max(1.2, radius * 0.048);
        targetCtx.beginPath();
        targetCtx.roundRect(-radius * 0.54, radius * 0.72, radius * 1.08, radius * 0.11, radius * 0.055);
        targetCtx.fill();
        targetCtx.stroke();

        targetCtx.fillStyle = '#FFE066';
        targetCtx.beginPath();
        for (let s = 0; s < 10; s++) {
            const sr = s % 2 === 0 ? radius * 0.13 : radius * 0.06;
            const sa = -Math.PI / 2 + (s * Math.PI) / 5;
            const sx = Math.cos(sa) * sr;
            const sy = radius * 0.775 + Math.sin(sa) * sr;
            if (s === 0) targetCtx.moveTo(sx, sy);
            else targetCtx.lineTo(sx, sy);
        }
        targetCtx.closePath();
        targetCtx.fill();
        targetCtx.stroke();
    }

    // Round bouncy kawaii hamster ears with subtle lively wiggle!
    const earWiggle = Math.sin(time * 5.2 + bobSeed) * 0.07;
    const earSpread = radius * 0.74;
    const earY = -radius * 0.64;
    [-1, 1].forEach(dir => {
        targetCtx.save();
        targetCtx.translate(dir * earSpread, earY);
        targetCtx.rotate(dir * (0.24 + earWiggle));
        targetCtx.fillStyle = furColor;
        targetCtx.strokeStyle = lineCol;
        targetCtx.lineWidth = outlineW;
        targetCtx.beginPath();
        targetCtx.ellipse(0, 0, radius * 0.36, radius * 0.33, 0, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();

        targetCtx.fillStyle = earInnerCol;
        targetCtx.beginPath();
        targetCtx.ellipse(0, radius * 0.03, radius * 0.21, radius * 0.18, 0, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.restore();
    });

    // Ultra-squishy wide mochi chibi head with super puffed cheeks!
    if (fastMode) {
        targetCtx.fillStyle = furColor;
    } else {
        const headGrad = targetCtx.createRadialGradient(-radius * 0.28, -radius * 0.44, radius * 0.05, 0, -radius * 0.02, radius * 1.18);
        headGrad.addColorStop(0, '#FFFFFF');
        headGrad.addColorStop(0.18, furColor);
        headGrad.addColorStop(0.78, furColor);
        headGrad.addColorStop(1, furShadow);
        targetCtx.fillStyle = headGrad;
    }
    targetCtx.strokeStyle = lineCol;
    targetCtx.lineWidth = Math.max(2.0, radius * 0.092);
    targetCtx.beginPath();
    targetCtx.moveTo(0, -radius * 0.88);
    targetCtx.bezierCurveTo(radius * 0.76, -radius * 0.88, radius * 1.12, -radius * 0.24, radius * 1.04, radius * 0.14);
    targetCtx.bezierCurveTo(radius * 0.98, radius * 0.62, radius * 0.48, radius * 0.76, 0, radius * 0.76);
    targetCtx.bezierCurveTo(-radius * 0.48, radius * 0.76, -radius * 0.98, radius * 0.62, -radius * 1.04, radius * 0.14);
    targetCtx.bezierCurveTo(-radius * 1.12, -radius * 0.24, -radius * 0.76, -radius * 0.88, 0, -radius * 0.88);
    targetCtx.closePath();
    targetCtx.fill();
    targetCtx.stroke();

    // Soft velvety top head highlight crescent (plush toy glow!)
    targetCtx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    targetCtx.beginPath();
    targetCtx.ellipse(-radius * 0.18, -radius * 0.56, radius * 0.34, radius * 0.14, -0.22, 0, Math.PI * 2);
    targetCtx.fill();

    // Cute gentle forehead fur stripes
    targetCtx.fillStyle = furShadow;
    targetCtx.globalAlpha = 0.22;
    targetCtx.beginPath();
    targetCtx.ellipse(0, -radius * 0.68, radius * 0.09, radius * 0.15, 0, 0, Math.PI * 2);
    targetCtx.ellipse(-radius * 0.22, -radius * 0.63, radius * 0.07, radius * 0.12, -0.25, 0, Math.PI * 2);
    targetCtx.ellipse(radius * 0.22, -radius * 0.63, radius * 0.07, radius * 0.12, 0.25, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.globalAlpha = 1;

    // Creamy fluffy lower-cheek muzzle puff
    targetCtx.fillStyle = bellyColor;
    targetCtx.beginPath();
    targetCtx.ellipse(-radius * 0.30, radius * 0.22, radius * 0.46, radius * 0.34, -0.10, 0, Math.PI * 2);
    targetCtx.ellipse(radius * 0.30, radius * 0.22, radius * 0.46, radius * 0.34, 0.10, 0, Math.PI * 2);
    targetCtx.ellipse(0, radius * 0.30, radius * 0.52, radius * 0.32, 0, 0, Math.PI * 2);
    targetCtx.fill();

    // Fluffy baby curl tuft on top of head
    targetCtx.fillStyle = furColor;
    targetCtx.strokeStyle = lineCol;
    targetCtx.lineWidth = Math.max(1.6, radius * 0.072);
    targetCtx.lineJoin = 'round';
    targetCtx.beginPath();
    targetCtx.moveTo(-radius * 0.16, -radius * 0.85);
    targetCtx.quadraticCurveTo(-radius * 0.03, -radius * 1.12, radius * 0.08, -radius * 0.88);
    targetCtx.quadraticCurveTo(radius * 0.20, -radius * 1.04, radius * 0.18, -radius * 0.83);
    targetCtx.fill();
    targetCtx.stroke();

    // Big Soft Kawaii Rosy Blush Ovals + Anime Glossy Blush Dots!
    [-1, 1].forEach(dir => {
        const bx = dir * radius * 0.62;
        const by = radius * 0.14;
        targetCtx.fillStyle = 'rgba(255, 138, 174, 0.34)';
        targetCtx.beginPath();
        targetCtx.ellipse(bx, by, radius * 0.28, radius * 0.18, 0, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.fillStyle = 'rgba(255, 107, 149, 0.56)';
        targetCtx.beginPath();
        targetCtx.ellipse(bx, by, radius * 0.18, radius * 0.115, 0, 0, Math.PI * 2);
        targetCtx.fill();

        // Cute tiny white shine dot on rosy cheek!
        targetCtx.fillStyle = 'rgba(255, 255, 255, 0.75)';
        targetCtx.beginPath();
        targetCtx.ellipse(bx - dir * radius * 0.05, by - radius * 0.04, radius * 0.055, radius * 0.032, -0.3 * dir, 0, Math.PI * 2);
        targetCtx.fill();

        // Short delicate cute whiskers
        targetCtx.strokeStyle = 'rgba(90, 51, 32, 0.48)';
        targetCtx.lineWidth = Math.max(1.1, radius * 0.045);
        targetCtx.lineCap = 'round';
        targetCtx.beginPath();
        targetCtx.moveTo(dir * radius * 0.78, radius * 0.08);
        targetCtx.quadraticCurveTo(dir * radius * 0.96, radius * 0.04, dir * radius * 1.09, 0);
        targetCtx.moveTo(dir * radius * 0.78, radius * 0.18);
        targetCtx.quadraticCurveTo(dir * radius * 0.96, radius * 0.20, dir * radius * 1.08, radius * 0.24);
        targetCtx.stroke();
    });

    // Big Sparkling Kawaii Chibi Eyes (slightly lower & wider for maximum cuteness!)
    const eyeX = radius * 0.39;
    const eyeY = -radius * 0.08;

    if (expr === 'dizzy') {
        targetCtx.strokeStyle = lineCol;
        targetCtx.lineWidth = Math.max(2.0, radius * 0.088);
        targetCtx.lineCap = 'round';
        [-1, 1].forEach(dir => {
            targetCtx.save();
            targetCtx.translate(dir * eyeX, eyeY);
            targetCtx.rotate(time * 9 * dir);
            targetCtx.beginPath();
            targetCtx.arc(0, 0, radius * 0.19, 0, Math.PI * 1.55);
            targetCtx.stroke();
            targetCtx.restore();
        });
    } else if (expr === 'terrified') {
        // Super cute watery anime pleading/terrified eyes (🥺) with shimmering wobbling tears!
        const jitterX = Math.sin(time * 48) * radius * 0.03;
        const jitterY = Math.cos(time * 54) * radius * 0.03;
        [-1, 1].forEach(dir => {
            targetCtx.fillStyle = '#FFFFFF';
            targetCtx.strokeStyle = lineCol;
            targetCtx.lineWidth = Math.max(1.7, radius * 0.075);
            targetCtx.beginPath();
            targetCtx.ellipse(dir * eyeX, eyeY, radius * 0.26, radius * 0.27, 0, 0, Math.PI * 2);
            targetCtx.fill();
            targetCtx.stroke();

            // Shimmering glossy dark pupil
            targetCtx.fillStyle = '#2B1610';
            targetCtx.beginPath();
            targetCtx.arc(dir * eyeX + jitterX, eyeY + jitterY, radius * 0.14, 0, Math.PI * 2);
            targetCtx.fill();

            // Sparkling tear pool at bottom of eye
            targetCtx.fillStyle = '#7DD3FC';
            targetCtx.beginPath();
            targetCtx.ellipse(dir * eyeX, eyeY + radius * 0.15, radius * 0.17, radius * 0.075, 0, 0, Math.PI * 2);
            targetCtx.fill();

            // Big watery anime highlights
            targetCtx.fillStyle = '#FFFFFF';
            targetCtx.beginPath();
            targetCtx.arc(dir * eyeX - radius * 0.06, eyeY - radius * 0.06, radius * 0.075, 0, Math.PI * 2);
            targetCtx.arc(dir * eyeX + radius * 0.07, eyeY + radius * 0.08, radius * 0.04, 0, Math.PI * 2);
            targetCtx.fill();

            // Cute worried slanted puppy-dog eyebrows
            targetCtx.strokeStyle = lineCol;
            targetCtx.lineWidth = Math.max(1.6, radius * 0.065);
            targetCtx.lineCap = 'round';
            targetCtx.beginPath();
            targetCtx.moveTo(dir * (eyeX - radius * 0.16), eyeY - radius * 0.34);
            targetCtx.lineTo(dir * (eyeX + radius * 0.16), eyeY - radius * 0.26);
            targetCtx.stroke();
        });
        // Cute shiny sweat drop near forehead
        const dropY = -radius * 0.52 + Math.sin(time * 14) * radius * 0.06;
        targetCtx.fillStyle = '#7DD3FC';
        targetCtx.strokeStyle = '#0284C7';
        targetCtx.lineWidth = 1.3;
        targetCtx.beginPath();
        targetCtx.moveTo(radius * 0.66, dropY - radius * 0.16);
        targetCtx.quadraticCurveTo(radius * 0.80, dropY + radius * 0.05, radius * 0.66, dropY + radius * 0.13);
        targetCtx.quadraticCurveTo(radius * 0.52, dropY + radius * 0.05, radius * 0.66, dropY - radius * 0.16);
        targetCtx.fill();
        targetCtx.stroke();
    } else if (expr === 'crying_funny') {
        const tearFlow = (time * 18) % 6;
        [-1, 1].forEach(dir => {
            targetCtx.fillStyle = 'rgba(125, 211, 252, 0.90)';
            targetCtx.beginPath();
            targetCtx.moveTo(dir * (eyeX - radius * 0.06), eyeY + radius * 0.06);
            targetCtx.quadraticCurveTo(dir * (eyeX + radius * 0.24), eyeY + radius * 0.34, dir * (eyeX + radius * 0.13), eyeY + radius * 0.62);
            targetCtx.lineTo(dir * (eyeX - radius * 0.08), eyeY + radius * 0.58);
            targetCtx.quadraticCurveTo(dir * (eyeX + radius * 0.02), eyeY + radius * 0.28, dir * (eyeX - radius * 0.06), eyeY + radius * 0.06);
            targetCtx.fill();

            targetCtx.fillStyle = '#FFFFFF';
            targetCtx.beginPath();
            targetCtx.arc(dir * (eyeX + radius * 0.13), eyeY + radius * (0.26 + tearFlow * 0.05), radius * 0.07, 0, Math.PI * 2);
            targetCtx.fill();

            targetCtx.strokeStyle = lineCol;
            targetCtx.lineWidth = Math.max(2.1, radius * 0.095);
            targetCtx.lineCap = 'round';
            targetCtx.beginPath();
            targetCtx.moveTo(dir * (eyeX + radius * 0.16), eyeY - radius * 0.12);
            targetCtx.lineTo(dir * (eyeX - radius * 0.06), eyeY);
            targetCtx.lineTo(dir * (eyeX + radius * 0.16), eyeY + radius * 0.12);
            targetCtx.stroke();
        });
    } else if (expr === 'relieved_smug' || isBlinking) {
        // Super happy smiling crescent eyes (^ ◡ ^)
        targetCtx.strokeStyle = lineCol;
        targetCtx.lineWidth = Math.max(2.2, radius * 0.098);
        targetCtx.lineCap = 'round';
        [-1, 1].forEach(dir => {
            targetCtx.beginPath();
            targetCtx.arc(dir * eyeX, eyeY + radius * 0.06, radius * 0.18, Math.PI * 1.12, Math.PI * 1.88);
            targetCtx.stroke();
        });
        // Tiny floating sparkle/heart when relieved!
        if (expr === 'relieved_smug') {
            targetCtx.fillStyle = '#FF7597';
            const hy = -radius * 0.58 + Math.sin(time * 9) * radius * 0.05;
            targetCtx.beginPath();
            targetCtx.arc(radius * 0.62 - radius * 0.045, hy, radius * 0.055, 0, Math.PI * 2);
            targetCtx.arc(radius * 0.62 + radius * 0.045, hy, radius * 0.055, 0, Math.PI * 2);
            targetCtx.lineTo(radius * 0.62, hy + radius * 0.12);
            targetCtx.closePath();
            targetCtx.fill();
        }
    } else if (expr === 'shocked' || expr === 'scream' || expr === 'hiding') {
        [-1, 1].forEach(dir => {
            targetCtx.fillStyle = '#FFFFFF';
            targetCtx.strokeStyle = lineCol;
            targetCtx.lineWidth = Math.max(1.7, radius * 0.075);
            targetCtx.beginPath();
            targetCtx.ellipse(dir * eyeX, eyeY, radius * 0.24, radius * 0.25, 0, 0, Math.PI * 2);
            targetCtx.fill();
            targetCtx.stroke();

            targetCtx.fillStyle = '#2B1610';
            targetCtx.beginPath();
            targetCtx.arc(dir * eyeX, eyeY, radius * 0.13, 0, Math.PI * 2);
            targetCtx.fill();

            targetCtx.fillStyle = '#FFFFFF';
            targetCtx.beginPath();
            targetCtx.arc(dir * eyeX - radius * 0.05, eyeY - radius * 0.055, radius * 0.06, 0, Math.PI * 2);
            targetCtx.arc(dir * eyeX + radius * 0.05, eyeY + radius * 0.05, radius * 0.028, 0, Math.PI * 2);
            targetCtx.fill();
        });
    } else {
        // Signature Ultra-Cute Sparkling Starry Kawaii Eyes!
        [-1, 1].forEach(dir => {
            const ex = dir * eyeX;
            const ey = eyeY;

            // Glossy espresso-plum iris (fast solid base + warm lower crescent shimmer)
            targetCtx.fillStyle = '#3B1E17';
            targetCtx.beginPath();
            targetCtx.ellipse(ex, ey, radius * 0.225, radius * 0.245, 0, 0, Math.PI * 2);
            targetCtx.fill();

            // Warm golden-honey lower crescent shimmer inside iris
            targetCtx.fillStyle = '#F4B860';
            targetCtx.globalAlpha = 0.72;
            targetCtx.beginPath();
            targetCtx.ellipse(ex, ey + radius * 0.11, radius * 0.125, radius * 0.065, 0, 0, Math.PI);
            targetCtx.fill();
            targetCtx.globalAlpha = 1;

            // Big glossy upper-left anime catchlight + crisp lower sparkle dot
            targetCtx.fillStyle = '#FFFFFF';
            targetCtx.beginPath();
            targetCtx.ellipse(ex - radius * 0.072, ey - radius * 0.082, radius * 0.092, radius * 0.078, -0.35, 0, Math.PI * 2);
            targetCtx.fill();

            targetCtx.beginPath();
            targetCtx.arc(ex + radius * 0.072, ey + radius * 0.072, radius * 0.042, 0, Math.PI * 2);
            targetCtx.fill();

            // Delicate cute little outer eyelash flick
            targetCtx.strokeStyle = '#3B1E14';
            targetCtx.lineWidth = Math.max(1.4, radius * 0.055);
            targetCtx.lineCap = 'round';
            targetCtx.beginPath();
            targetCtx.moveTo(ex + dir * radius * 0.18, ey - radius * 0.12);
            targetCtx.lineTo(ex + dir * radius * 0.25, ey - radius * 0.19);
            targetCtx.stroke();

            // Captain gets friendly, warm, expressive adventurous eyebrows (cute, never grumpy!)
            if (isCaptain) {
                targetCtx.strokeStyle = '#6D3B1A';
                targetCtx.lineWidth = Math.max(2.0, radius * 0.075);
                targetCtx.lineCap = 'round';
                targetCtx.beginPath();
                targetCtx.moveTo(ex - dir * radius * 0.14, ey - radius * 0.30);
                targetCtx.quadraticCurveTo(ex, ey - radius * 0.36, ex + dir * radius * 0.15, ey - radius * 0.28);
                targetCtx.stroke();
            }
        });
    }

    // Cute tiny glossy strawberry-pink heart-button nose!
    targetCtx.fillStyle = '#FF6B9A';
    targetCtx.beginPath();
    targetCtx.ellipse(0, radius * 0.06, radius * 0.105, radius * 0.072, 0, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.fillStyle = 'rgba(255, 255, 255, 0.90)';
    targetCtx.beginPath();
    targetCtx.arc(-radius * 0.035, radius * 0.04, radius * 0.028, 0, Math.PI * 2);
    targetCtx.fill();

    // Super Cute Expressive Mouths!
    targetCtx.strokeStyle = lineCol;
    targetCtx.lineWidth = Math.max(1.7, radius * 0.072);
    targetCtx.lineCap = 'round';
    if (isCaptain) {
        // Joyful warm smiling Captain mouth + adorable soft mini-mustache!
        targetCtx.fillStyle = '#FF6B8A';
        targetCtx.beginPath();
        targetCtx.arc(0, radius * 0.22, radius * 0.14, 0, Math.PI);
        targetCtx.closePath();
        targetCtx.fill();
        targetCtx.stroke();

        // Soft warm caramel miniature curled captain mustache
        targetCtx.fillStyle = '#9C5524';
        targetCtx.strokeStyle = lineCol;
        targetCtx.lineWidth = Math.max(1.3, radius * 0.052);
        [-1, 1].forEach(dir => {
            targetCtx.beginPath();
            targetCtx.moveTo(0, radius * 0.13);
            targetCtx.quadraticCurveTo(dir * radius * 0.18, radius * 0.07, dir * radius * 0.34, radius * 0.15);
            targetCtx.quadraticCurveTo(dir * radius * 0.20, radius * 0.26, 0, radius * 0.18);
            targetCtx.closePath();
            targetCtx.fill();
            targetCtx.stroke();
        });
    } else if (expr === 'terrified') {
        // Cute trembling wavy 'o' worry mouth
        const wobbleM = Math.sin(time * 36) * radius * 0.025;
        targetCtx.fillStyle = '#FF7597';
        targetCtx.beginPath();
        targetCtx.ellipse(0, radius * 0.25 + wobbleM, radius * 0.14, radius * 0.15, 0, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
        targetCtx.fillStyle = '#FFB3C6';
        targetCtx.beginPath();
        targetCtx.arc(0, radius * 0.31 + wobbleM, radius * 0.075, 0, Math.PI, true);
        targetCtx.fill();
    } else if (expr === 'scream' || expr === 'shocked' || expr === 'crying_funny') {
        targetCtx.fillStyle = '#FF5D8F';
        targetCtx.beginPath();
        targetCtx.ellipse(0, radius * 0.25, radius * 0.16, radius * 0.19, 0, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
        targetCtx.fillStyle = '#FFA6C1';
        targetCtx.beginPath();
        targetCtx.arc(0, radius * 0.32, radius * 0.085, 0, Math.PI, true);
        targetCtx.fill();
    } else if (expr === 'relieved_smug') {
        targetCtx.beginPath();
        targetCtx.arc(-radius * 0.10, radius * 0.17, radius * 0.10, 0.1 * Math.PI, Math.PI);
        targetCtx.arc(radius * 0.10, radius * 0.17, radius * 0.10, 0, 0.9 * Math.PI);
        targetCtx.stroke();
        targetCtx.fillStyle = '#FF7597';
        targetCtx.beginPath();
        targetCtx.ellipse(0, radius * 0.27, radius * 0.09, radius * 0.11, 0, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.stroke();
    } else {
        // Ultra-cute kawaii ':3' hamster/cat 'ω' smile with a sweet little pink tongue peek!
        targetCtx.fillStyle = '#FF8FAB';
        targetCtx.beginPath();
        targetCtx.arc(0, radius * 0.22, radius * 0.09, 0, Math.PI);
        targetCtx.fill();
        targetCtx.beginPath();
        targetCtx.arc(-radius * 0.095, radius * 0.16, radius * 0.095, 0.05 * Math.PI, Math.PI);
        targetCtx.stroke();
        targetCtx.beginPath();
        targetCtx.arc(radius * 0.095, radius * 0.16, radius * 0.095, 0, 0.95 * Math.PI);
        targetCtx.stroke();
    }

    // Adorable Chubby Round Kawaii Paws with Soft Pink Toe-Beans!
    if (!isCaptain) {
        const isPanic = expr === 'scream' || expr === 'shocked' || expr === 'dizzy' || expr === 'crying_funny';
        const pawWave = isPanic
            ? Math.sin(time * 22 + bobSeed) * radius * 0.22
            : Math.sin(time * 4.2 + bobSeed) * radius * 0.06;
        targetCtx.lineWidth = Math.max(1.6, radius * 0.072);
        [-1, 1].forEach(dir => {
            let px = dir * radius * (isPanic ? 0.80 : 0.56);
            let py = isPanic ? (-radius * 0.06 + dir * pawWave) : (radius * 0.52 - Math.abs(pawWave));
            let pawRot = isPanic ? dir * -0.52 : dir * 0.34;
            if (expr === 'terrified') {
                px = dir * radius * 0.62;
                py = radius * 0.20 + Math.sin(time * 38) * radius * 0.04;
                pawRot = dir * -0.22;
            } else if (expr === 'hiding') {
                px = dir * radius * 0.36;
                py = -radius * 0.04 + Math.sin(time * 16) * radius * 0.03;
                pawRot = dir * 0.16;
            } else if (expr === 'relieved_smug') {
                px = dir * radius * 0.78;
                py = -radius * 0.02 + Math.sin(time * 12 + dir) * radius * 0.12;
                pawRot = dir * -0.48;
            }
            targetCtx.save();
            targetCtx.translate(px, py);
            targetCtx.rotate(pawRot);
            targetCtx.fillStyle = bellyColor;
            targetCtx.strokeStyle = lineCol;
            targetCtx.beginPath();
            targetCtx.ellipse(0, 0, radius * 0.19, radius * 0.15, 0, 0, Math.PI * 2);
            targetCtx.fill();
            targetCtx.stroke();
            targetCtx.fillStyle = '#FFB3C6';
            targetCtx.beginPath();
            targetCtx.ellipse(0, radius * 0.02, radius * 0.085, radius * 0.065, 0, 0, Math.PI * 2);
            targetCtx.fill();
            targetCtx.restore();
        });
    }

    if (!isCaptain && hamster.eatingSeed && isIdleState) {
        targetCtx.fillStyle = '#4A4E69';
        targetCtx.strokeStyle = '#FFFFFF';
        targetCtx.lineWidth = 1.2;
        targetCtx.beginPath();
        targetCtx.ellipse(0, radius * 0.38, radius * 0.11, radius * 0.16, 0.3, 0, Math.PI * 2);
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
    weatherMode = 'sunny',
    canClickToSpin = false,
    isBackgroundMode = false,
    onStageClick,
    onStateChange,
    onRoundComplete
}, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const soundRef = useRef<CoconutSoundEngine>(new CoconutSoundEngine());
    const isBackgroundModeRef = useRef(isBackgroundMode);
    useEffect(() => {
        isBackgroundModeRef.current = isBackgroundMode;
    }, [isBackgroundMode]);

    const gameRef = useRef({
        state: 'IDLE' as 'IDLE' | 'READY' | 'SLOW_SPIN' | 'CHAOS_SPIN' | 'LILY_HUNT' | 'CROCODILE_BITE' | 'LAUNCHING' | 'RESULT',
        weatherMode: weatherMode as CoconutWeatherMode,
        effectiveWeather: (weatherMode === 'stormy' ? 'stormy' : 'sunny') as 'sunny' | 'stormy',
        mixSpinCounter: 0,
        stormIntensity: weatherMode === 'stormy' ? 1 : 0,
        stormFlashAlpha: 0,
        stormStrikeTriggered: false,
        stormStrandedAnnounced: false,
        ambientLightningTimer: 2.5,
        lightningBolts: [] as {
            points: { x: number; y: number }[];
            branches: { x: number; y: number }[][];
            alpha: number;
            width: number;
        }[],
        shockwaves: [] as {
            x: number;
            y: number;
            radius: number;
            maxRadius: number;
            color: string;
            alpha: number;
            lineWidth: number;
            ellipseRatio: number;
        }[],
        rainSplashes: [] as {
            x: number;
            y: number;
            r: number;
            maxR: number;
            alpha: number;
        }[],
        boatElectrifiedTimer: 0,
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

    useEffect(() => {
        const g = gameRef.current;
        g.weatherMode = weatherMode;
        if (weatherMode === 'sunny' || weatherMode === 'stormy') {
            g.effectiveWeather = weatherMode;
        }
    }, [weatherMode]);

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
            inStormWater: false,
            wantsCrocRide: false,
            ridingCroc: false,
            stormSwimPhase: 'treading',
            stormWaterX: 0,
            stormWaterY: 0,
            stormStartX: 0,
            stormStartY: 0,
            stormSwimStartX: 0,
            stormSwimStartY: 0,
            stormEjectT: 1,
            stormSwimBackStartTime: Infinity,
            stormSwimBackProgress: 0,
            stormClimbT: 0,
            stormReturnTime: Infinity,
            stormWaterAngle: 0,
            stormWaterRadiusRatio: 1.16,
            stormSwimTrail: [],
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
                // Reserve a wider bow helm arc around -PI/2 on outer rings so nobody hides behind the bigger Captain Coconut
                let gapHalfRad = 0;
                if (radius >= 0.72) {
                    gapHalfRad = Math.PI * 0.21;
                } else if (radius >= 0.54) {
                    gapHalfRad = Math.PI * 0.13;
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
        g.stormStrikeTriggered = false;
        g.stormStrandedAnnounced = false;
        g.stormFlashAlpha = 0;
        g.lightningBolts = [];
        g.shockwaves = [];
        g.boatElectrifiedTimer = 0;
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
            s.inStormWater = false;
            s.wantsCrocRide = false;
            s.ridingCroc = false;
            s.stormSwimPhase = 'treading';
            s.stormEjectT = 1;
            s.stormSwimBackStartTime = Infinity;
            s.stormSwimBackProgress = 0;
            s.stormClimbT = 0;
            s.stormReturnTime = Infinity;
            s.stormSwimTrail = [];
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
                weatherMode: g.weatherMode,
                effectiveWeather: g.effectiveWeather,
                isMusicPlaying: false
            });
        },
        beginSpin: () => {
            const g = gameRef.current;
            if (g.state !== 'READY' && g.state !== 'IDLE') return;
            resetRoundEntities();
            // In Mix Mode, automatically switch/change weather on every click to spin!
            if (g.weatherMode === 'mix') {
                g.mixSpinCounter += 1;
                g.effectiveWeather = g.mixSpinCounter === 1
                    ? (Math.random() < 0.5 ? 'stormy' : 'sunny')
                    : (g.effectiveWeather === 'sunny' ? 'stormy' : 'sunny');
            } else {
                g.effectiveWeather = g.weatherMode;
            }
            const isStormyRound = g.effectiveWeather === 'stormy';
            g.phaseTimer = 0;
            g.quoteTimer = 1.1;
            g.slowMoFactor = 1.0;
            g.state = 'SLOW_SPIN';
            const initMsg = g.weatherMode === 'mix'
                ? (isStormyRound
                    ? '🎲 MIX MODE ROLLED ⚡ STORMY MODE!! LIGHTNING IS COMING!! ⛈️'
                    : '🎲 MIX MODE ROLLED ☀️ SUNNY LAGOON!! LAND ON A WATER LILY!! 🪷')
                : isStormyRound
                    ? '⛈️ STORMY MODE!! DARK STORM CLOUDS & LIGHTNING ARE APPROACHING!! ⚡'
                    : '🚣 HOLD ON! LAND ON A WATER LILY TO STAY SAFE! 🪷';
            g.activeBanner = initMsg;
            g.bannerExpiry = performance.now() + 2400;
            g.lastReportedSec = Math.ceil(g.roundDuration);

            soundRef.current.init();
            soundRef.current.playPop(580);
            soundRef.current.playPaddleSplash(0.8);
            if (isStormyRound) {
                soundRef.current.playThunderRumble();
                g.stormFlashAlpha = 0.35;
            } else if (g.weatherMode === 'mix') {
                soundRef.current.playModeSwitchChime();
            }
            soundRef.current.startTropicalMusic();

            onStateChangeRef.current?.({
                phase: 'SLOW_SPIN',
                msg: initMsg,
                eliminatedThisRound: [],
                activeCount: g.students.filter(s => !s.eliminated).length,
                chaseSecondsLeft: Math.ceil(g.roundDuration),
                cameraMode: g.cameraMode,
                weatherMode: g.weatherMode,
                effectiveWeather: g.effectiveWeather,
                isMusicPlaying: true
            });
        },
        startRound: (roster: string[], targetsToPick: string[], durationSec: number) => {
            const g = gameRef.current;
            syncRoster(roster);
            if (g.weatherMode === 'mix') {
                g.mixSpinCounter += 1;
                g.effectiveWeather = g.mixSpinCounter === 1
                    ? (Math.random() < 0.5 ? 'stormy' : 'sunny')
                    : (g.effectiveWeather === 'sunny' ? 'stormy' : 'sunny');
            } else {
                g.effectiveWeather = g.weatherMode;
            }
            const isStormyRound = g.effectiveWeather === 'stormy';
            g.targetsToEliminate = targetsToPick;
            g.roundDuration = Math.max(4, durationSec);
            g.phaseTimer = 0;
            g.quoteTimer = 1.1;
            g.slowMoFactor = 1.0;
            g.state = 'SLOW_SPIN';
            const initMsg = g.weatherMode === 'mix'
                ? (isStormyRound
                    ? '🎲 MIX MODE ROLLED ⚡ STORMY MODE!! LIGHTNING IS COMING!! ⛈️'
                    : '🎲 MIX MODE ROLLED ☀️ SUNNY LAGOON!! LAND ON A WATER LILY!! 🪷')
                : isStormyRound
                    ? '⛈️ STORMY MODE!! DARK STORM CLOUDS & LIGHTNING ARE APPROACHING!! ⚡'
                    : '🚣 HOLD ON! LAND ON A WATER LILY TO STAY SAFE! 🪷';
            g.activeBanner = initMsg;
            g.bannerExpiry = performance.now() + 2400;
            g.lastReportedSec = Math.ceil(g.roundDuration);

            soundRef.current.init();
            soundRef.current.playPop(580);
            if (isStormyRound) {
                soundRef.current.playThunderRumble();
                g.stormFlashAlpha = 0.35;
            }
            soundRef.current.startTropicalMusic();

            onStateChangeRef.current?.({
                phase: 'SLOW_SPIN',
                msg: initMsg,
                eliminatedThisRound: [],
                activeCount: roster.length,
                chaseSecondsLeft: Math.ceil(g.roundDuration),
                cameraMode: g.cameraMode,
                weatherMode: g.weatherMode,
                effectiveWeather: g.effectiveWeather,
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
        cycleWeatherMode: () => {
            const g = gameRef.current;
            const order: CoconutWeatherMode[] = ['sunny', 'stormy', 'mix'];
            const next = order[(order.indexOf(g.weatherMode) + 1) % order.length];
            g.weatherMode = next;
            if (next === 'stormy') {
                g.effectiveWeather = 'stormy';
                soundRef.current.playThunderRumble();
                g.stormFlashAlpha = 0.45;
            } else if (next === 'mix') {
                // Immediately flip effectiveWeather so switching into Mix Mode gives an instant preview change
                g.effectiveWeather = g.effectiveWeather === 'stormy' ? 'sunny' : 'stormy';
                soundRef.current.playModeSwitchChime();
                if (g.effectiveWeather === 'stormy') g.stormFlashAlpha = 0.3;
            } else {
                g.effectiveWeather = 'sunny';
                soundRef.current.playPop(720);
            }
            onStateChangeRef.current?.({
                phase: g.state === 'READY' ? 'COCONUT_READY' : g.state,
                msg: g.activeBanner,
                eliminatedThisRound: [],
                activeCount: g.students.filter(s => !s.eliminated).length,
                cameraMode: g.cameraMode,
                weatherMode: g.weatherMode,
                effectiveWeather: g.effectiveWeather
            });
            return next;
        },
        setWeatherMode: (mode: CoconutWeatherMode) => {
            const g = gameRef.current;
            g.weatherMode = mode;
            if (mode === 'stormy') {
                g.effectiveWeather = 'stormy';
                soundRef.current.playThunderRumble();
                g.stormFlashAlpha = 0.45;
            } else if (mode === 'mix') {
                g.effectiveWeather = g.effectiveWeather === 'stormy' ? 'sunny' : 'stormy';
                soundRef.current.playModeSwitchChime();
            } else {
                g.effectiveWeather = 'sunny';
                soundRef.current.playPop(720);
            }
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
        const ctx = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d');
        if (!ctx) return;

        let animId = 0;
        let lastFrameTime = performance.now();
        let lastRenderTime = 0;

        // Hardware-aware DPR capping + live adaptive performance scaling (eliminates lag on Retina/mobile/Chromebooks)
        const navAny = navigator as Navigator & { deviceMemory?: number };
        const cpuCores = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 4;
        const deviceMem = typeof navAny.deviceMemory === 'number' ? navAny.deviceMemory : 8;
        const isConstrainedDevice =
            cpuCores <= 4 ||
            deviceMem <= 4 ||
            (typeof window !== 'undefined' && (window.innerWidth < 820 || 'ontouchstart' in window));

        let perfTier: 0 | 1 | 2 = isConstrainedDevice ? 1 : 2;
        let emaFrameMs = 16.6;
        let slowFrameStreak = 0;
        let fastFrameStreak = 0;
        let viewW = 1280;
        let viewH = 720;
        let currentDpr = 1;

        const computeTargetDpr = (tier: 0 | 1 | 2) => {
            const rawDpr = window.devicePixelRatio || 1;
            const maxDpr = tier === 0 ? 1.0 : tier === 1 ? 1.25 : 1.5;
            return Math.max(1, Math.min(rawDpr, maxDpr));
        };

        // Cached offscreen surfaces (rebuilt only on resize or DPR tier shift)
        let backdropCanvas: HTMLCanvasElement | null = null;
        let backdropKey = '';
        let stormOverlayCanvas: HTMLCanvasElement | null = null;
        let stormOverlayKey = '';
        const lotusSpriteCache = new Map<string, HTMLCanvasElement>();
        const lanternGlowCache = new Map<string, HTMLCanvasElement>();
        const textWidthCache = new Map<string, number>();

        const measureTextCached = (fontCtx: CanvasRenderingContext2D, font: string, text: string): number => {
            const key = `${font}|${text}`;
            const cached = textWidthCache.get(key);
            if (cached !== undefined) return cached;
            if (fontCtx.font !== font) fontCtx.font = font;
            const width = fontCtx.measureText(text).width;
            if (textWidthCache.size > 600) textWidthCache.clear();
            textWidthCache.set(key, width);
            return width;
        };

        const applyCanvasSize = (force = false) => {
            if (!canvas) return;
            const parent = canvas.parentElement;
            const w = Math.max(1, parent ? parent.clientWidth : window.innerWidth);
            const h = Math.max(1, parent ? parent.clientHeight : window.innerHeight);
            const dpr = computeTargetDpr(perfTier);
            if (!force && w === viewW && h === viewH && dpr === currentDpr) return;
            viewW = w;
            viewH = h;
            currentDpr = dpr;
            canvas.width = Math.max(1, Math.round(w * dpr));
            canvas.height = Math.max(1, Math.round(h * dpr));
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            backdropKey = '';
            stormOverlayKey = '';
            lotusSpriteCache.clear();
        };

        const handleResize = () => applyCanvasSize(false);

        applyCanvasSize(true);
        window.addEventListener('resize', handleResize);
        let resizeObserver: ResizeObserver | null = null;
        if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
            resizeObserver = new ResizeObserver(() => applyCanvasSize(false));
            resizeObserver.observe(canvas.parentElement);
        }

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
            const count = perfTier === 0 ? 18 : perfTier === 1 ? 26 : 36;
            for (let i = 0; i < count; i++) {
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
            if (g.particles.length > 140) {
                g.particles.splice(0, g.particles.length - 140);
            }
        };

        const spawnSaveSparkles = (x: number, y: number, isWaterBounce = false) => {
            const g = gameRef.current;
            const colors = isWaterBounce
                ? ['#FFFFFF', '#FFD166', '#06D6A0', '#90E0EF']
                : ['#FFD166', '#06D6A0', '#FFFFFF', '#FF9F1C'];
            const baseCount = isWaterBounce ? 28 : 22;
            const count = perfTier === 0 ? Math.round(baseCount * 0.55) : baseCount;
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
            if (g.particles.length > 140) {
                g.particles.splice(0, g.particles.length - 140);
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
            // Make Captain Coconut prominently larger & proud at the helm!
            const captainRadius = Math.max(36, Math.min(58, Math.max(hamRadius * 1.65 + 8, boatRadius * 0.19)));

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
                    !s.ridingCroc &&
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

            // Fun twist: One non-target student leaps onto the CROCODILE'S BACK instead of going back to the boat!
            const alreadyHasCrocRider =
                g.students.some(s => !s.eliminated && s.ridingCroc) ||
                g.escapeJumps.some(e => e.rideCroc);
            const shouldRideCroc = !alreadyHasCrocRider && !targetSet.has(returningHam.name);

            const seatProj = projectBoatPoint(
                returningHam.seatX * layout.usableRadius,
                returningHam.seatY * layout.usableRadius,
                -layout.bowlDepth * 0.12,
                layout.cx,
                layout.cy
            );
            const returnQuote = shouldRideCroc
                ? CROC_RIDER_QUOTES[Math.floor(Math.random() * CROC_RIDER_QUOTES.length)]
                : BOAT_RETURN_QUOTES[Math.floor(Math.random() * BOAT_RETURN_QUOTES.length)];

            g.escapeJumps.push({
                hamster: returningHam,
                startX: fromPos.x,
                startY: fromPos.y - 10,
                targetPadIndex: null,
                returnToBoat: !shouldRideCroc,
                rideCroc: shouldRideCroc,
                targetX: shouldRideCroc ? g.crocodile.x : seatProj.x,
                targetY: shouldRideCroc ? (g.crocodile.y - 18) : seatProj.y,
                t: 0,
                duration: shouldRideCroc ? 0.92 : 0.88,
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

            const swapMsg = shouldRideCroc
                ? `🤠 WHOA!! ${returningHam.name.toUpperCase()} JUMPED ON THE CROCODILE INSTEAD OF THE BOAT!! 🐊✨`
                : launchedReplacement
                    ? `🔄 ${returningHam.name.toUpperCase()} JUMPED BACK IN! A NEW PLAYER FLEW OUT!! 🪷`
                    : `🚣 ${returningHam.name.toUpperCase()} HOPPED BACK INTO THE BOAT!! "${returnQuote}"`;
            g.activeBanner = swapMsg;
            g.bannerExpiry = performance.now() + (shouldRideCroc ? 2700 : 2100);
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
                if (ej.rideCroc) {
                    ej.hamster.onLilyPadIndex = null;
                    ej.hamster.inStormWater = false;
                    ej.hamster.ridingCroc = true;
                    ej.hamster.stormSwimPhase = 'riding_croc';
                } else if (ej.returnToBoat || ej.targetPadIndex === null) {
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

        // Extended mode (>10s) & Stormy Mode: Hamsters NEVER jump into the crocodile — the crocodile swims straight to the hamster and bites them!
        const startDirectCrocodileBite = (w: number, h: number, time: number) => {
            const g = gameRef.current;
            const active = g.students.filter(s => !s.eliminated);
            if (active.length === 0) return;

            // Settle any active mid-air escape jumps cleanly (back into boat or onto their destination water lily)
            g.escapeJumps.forEach(ej => {
                if (ej.rideCroc) {
                    ej.hamster.onLilyPadIndex = null;
                    ej.hamster.inStormWater = false;
                    ej.hamster.ridingCroc = true;
                    ej.hamster.stormSwimPhase = 'riding_croc';
                } else if (ej.returnToBoat || ej.targetPadIndex === null) {
                    ej.hamster.onLilyPadIndex = null;
                    ej.hamster.inStormWater = false;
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
                ej.hamster.expression = ej.rideCroc ? 'relieved_smug' : 'happy';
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
                const stormSwimmers = active.filter(s => s.inStormWater);
                const lilyRiders = active.filter(s => s.onLilyPadIndex !== null);
                const pool = stormSwimmers.length > 0 ? stormSwimmers : lilyRiders.length > 0 ? lilyRiders : active;
                victims = [pool[Math.floor(Math.random() * pool.length)]];
            }

            // In Stormy Mode (or Mix Mode Stormy round), settle any remaining non-victim swimmer (boat OR crocodile back!)
            if (g.effectiveWeather === 'stormy') {
                const victimIdSet = new Set(victims.map(v => v.id));
                active.forEach(s => {
                    if (!victimIdSet.has(s.id) && s.inStormWater) {
                        s.inStormWater = false;
                        s.stormSwimTrail = [];
                        if (s.wantsCrocRide) {
                            s.ridingCroc = true;
                            s.stormSwimPhase = 'riding_croc';
                            s.expression = 'relieved_smug';
                        } else {
                            s.stormSwimPhase = 'treading';
                            s.curX = s.seatX;
                            s.curY = s.seatY;
                            s.expression = 'relieved_smug';
                        }
                    }
                });
            }

            // Order multiple victims by distance from the crocodile so it hunts smoothly from nearest to next
            const layout = getBoatLayoutMetrics(w, h);
            const croc = g.crocodile;
            const getVictimPos = (v: HamsterStudent) => {
                if (v.inStormWater) {
                    return { x: v.stormWaterX, y: v.stormWaterY, r: 30 };
                }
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
            firstVictim.speechBubble = g.effectiveWeather === 'stormy'
                ? "I COULDN'T SWIM BACK!! 😱"
                : "OH NO!! HE'S COMING!! 😱";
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

            const label = g.effectiveWeather === 'stormy'
                ? `⛈️ ${firstVictim.name.toUpperCase()} COULDN'T SWIM BACK TO THE BOAT — THE CROCODILE IS COMING!! 🐊`
                : `🐊 WATCH OUT!! THE CROCODILE IS SWIMMING RIGHT FOR ${firstVictim.name.toUpperCase()}!! 😱`;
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
                cameraMode: g.cameraMode,
                weatherMode: g.weatherMode,
                effectiveWeather: g.effectiveWeather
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

        const spawnShockwave = (
            x: number,
            y: number,
            maxRadius: number,
            color: string,
            lineWidth = 3.5,
            ellipseRatio = 0.56
        ) => {
            gameRef.current.shockwaves.push({
                x,
                y,
                radius: Math.max(8, maxRadius * 0.14),
                maxRadius,
                color,
                alpha: 0.95,
                lineWidth,
                ellipseRatio
            });
        };

        const spawnLightningBolt = (
            startX: number,
            startY: number,
            endX: number,
            endY: number,
            isMainStrike = true
        ) => {
            const g = gameRef.current;
            const steps = isMainStrike ? 12 : 8;
            const points: { x: number; y: number }[] = [{ x: startX, y: startY }];
            const branches: { x: number; y: number }[][] = [];

            for (let i = 1; i < steps; i++) {
                const t = i / steps;
                const jitter = (1 - Math.abs(t - 0.5) * 1.1) * (isMainStrike ? 64 : 36);
                const px = startX + (endX - startX) * t + (Math.random() - 0.5) * jitter;
                const py = startY + (endY - startY) * t + (Math.random() - 0.5) * 14;
                points.push({ x: px, y: py });

                if (isMainStrike && (i === 3 || i === 6 || i === 8 || Math.random() < 0.35)) {
                    const branchPts: { x: number; y: number }[] = [{ x: px, y: py }];
                    const bDir = Math.random() < 0.5 ? -1 : 1;
                    let bx = px;
                    let by = py;
                    for (let b = 0; b < 4; b++) {
                        bx += bDir * (18 + Math.random() * 28);
                        by += 22 + Math.random() * 26;
                        branchPts.push({ x: bx, y: by });
                    }
                    branches.push(branchPts);
                }
            }
            points.push({ x: endX, y: endY });
            g.lightningBolts.push({
                points,
                branches,
                alpha: 1.0,
                width: isMainStrike ? 5.6 : 3.0
            });
        };

        const triggerStormLightningStrike = (w: number, h: number, time: number) => {
            const g = gameRef.current;
            if (g.stormStrikeTriggered) return;
            g.stormStrikeTriggered = true;
            g.stormStrandedAnnounced = false;

            const layout = getBoatLayoutMetrics(w, h);
            const sinCam = Math.sin(g.cameraPitch);
            const horizonY = Math.max(130, h * 0.25);
            const strikeX = layout.cx;
            const strikeY = layout.cy - layout.bowlDepth * 0.12;

            // Spawn massive twin jagged lightning bolts crashing down onto the coconut boat!
            spawnLightningBolt(strikeX - 58, -10, strikeX - 6, strikeY, true);
            spawnLightningBolt(strikeX + 64, -10, strikeX + 10, strikeY + 4, true);

            // Dramatic expanding electric & water shockwave rings across the lagoon
            spawnShockwave(strikeX, strikeY + 12, layout.boatRadius * 2.1, '#38BDF8', 6.0, sinCam);
            spawnShockwave(strikeX, strikeY + 12, layout.boatRadius * 1.55, '#FEF08A', 4.5, sinCam);

            g.stormFlashAlpha = 1.0;
            g.boatElectrifiedTimer = 1.85;
            g.screenShake = 24;
            soundRef.current.playThunderStrike();
            soundRef.current.playElectricZap();
            soundRef.current.playBigSplash();

            // Electric spark shower & massive water spray from the boat center
            const sparkColors = ['#FFFFFF', '#38BDF8', '#FACC15', '#7DD3FC', '#FEF08A'];
            for (let i = 0; i < 64; i++) {
                const ang = (i / 64) * Math.PI * 2 + Math.random() * 0.2;
                const spd = 95 + Math.random() * 290;
                g.particles.push({
                    x: strikeX + (Math.random() - 0.5) * 32,
                    y: strikeY + (Math.random() - 0.5) * 18,
                    vx: Math.cos(ang) * spd,
                    vy: Math.sin(ang) * spd - 125,
                    gravity: 340,
                    size: 4.5 + Math.random() * 6.5,
                    color: sparkColors[i % sparkColors.length],
                    life: 0.55 + Math.random() * 0.45,
                    maxLife: 1.0,
                    shape: 'circle'
                });
            }

            // Clear any mid-air lily flights / escape jumps so ALL active players are blasted into the water
            g.lilyFlights = [];
            g.escapeJumps = [];
            g.lotusPads.forEach(pad => {
                pad.occupantId = null;
            });

            const active = g.students.filter(s => !s.eliminated);
            if (active.length === 0) return;

            const targetSet = new Set(g.targetsToEliminate);
            let victims = active.filter(s => targetSet.has(s.name));
            if (victims.length === 0) {
                victims = [active[Math.floor(Math.random() * active.length)]];
                g.targetsToEliminate = victims.map(v => v.name);
            }
            const victimIdSet = new Set(victims.map(v => v.id));

            active.forEach((s, idx) => {
                let startX = layout.cx;
                let startY = layout.cy;
                if (s.onLilyPadIndex !== null && g.lotusPads[s.onLilyPadIndex]) {
                    const padPos = getLotusPadScreenPos(g.lotusPads[s.onLilyPadIndex], s.onLilyPadIndex, w, h, time, layout);
                    startX = padPos.x;
                    startY = padPos.y;
                } else {
                    const proj = projectBoatPoint(
                        s.curX * layout.usableRadius,
                        s.curY * layout.usableRadius,
                        -layout.bowlDepth * 0.12,
                        layout.cx,
                        layout.cy
                    );
                    startX = proj.x;
                    startY = proj.y;
                }
                s.onLilyPadIndex = null;

                // Place ALL players around the boat at a generous swimming distance in the lagoon!
                const isVictim = victimIdSet.has(s.id);
                const ringLayer = active.length > 12 ? (idx % 2) : 0;
                let waterAng = (idx / Math.max(1, active.length)) * Math.PI * 2 + 0.34;
                if (isVictim) {
                    // Place the last swimmer(s) in the clear foreground/side lagoon channel so everyone can watch the dramatic swim race & crocodile chase!
                    waterAng = (idx % 2 === 0) ? Math.PI * 0.24 : Math.PI * 0.76;
                }
                const rRatio = isVictim ? 1.68 : (1.50 + ringLayer * 0.18);
                const rx = layout.boatRadius * rRatio + 42;
                const ry = layout.boatRadius * sinCam * rRatio + layout.bowlDepth * 0.38 + 30;
                const rawWX = layout.cx + Math.cos(waterAng) * rx;
                const rawWY = layout.cy + layout.bowlDepth * 0.10 + Math.sin(waterAng) * ry;
                const clamped = clampPointOutsideBoat(rawWX, rawWY, layout, sinCam, w, h, 1.15);

                s.stormStartX = startX;
                s.stormStartY = startY;
                s.stormWaterX = Math.max(layout.safeLeft + 44, Math.min(layout.safeRight - 44, clamped.x));
                s.stormWaterY = Math.max(horizonY + 26, Math.min(h - 36, clamped.y));
                s.stormSwimStartX = s.stormWaterX;
                s.stormSwimStartY = s.stormWaterY;
                s.stormWaterAngle = waterAng;
                s.stormWaterRadiusRatio = rRatio;
                s.inStormWater = true;
                s.wantsCrocRide = false;
                s.ridingCroc = false;
                s.stormSwimPhase = 'ejecting';
                s.stormEjectT = 0;
                s.stormSwimBackProgress = 0;
                s.stormClimbT = 0;
                s.stormSwimTrail = [];
                s.expression = 'scream';
                if (isVictim || idx % 3 === 0) {
                    s.speechBubble = STORM_PANIC_QUOTES[idx % STORM_PANIC_QUOTES.length];
                    s.speechExpiry = time + 2.4;
                }
            });

            // ALL players immediately start swimming the moment they splash into the water!
            // One funny daredevil survivor swims straight to the CROCODILE to RIDE IT instead of returning to the boat!
            const survivors = active.filter(s => !victimIdSet.has(s.id));
            const shuffled = [...survivors].sort(
                (a, b) => ((hashString(a.name) + Math.floor(time * 31) + Math.floor(Math.random() * 17)) % 89) - ((hashString(b.name) + Math.floor(time * 31)) % 89)
            );
            const swimStart = g.phaseTimer + 0.62;
            const firstArrival = swimStart + 1.55;
            const lastArrival = Math.max(firstArrival + 0.95, g.roundDuration - 0.95);

            // Pick ONE survivor to become the Crocodile Rider!
            const crocRider = shuffled.length >= 1 ? shuffled[Math.floor(Math.random() * shuffled.length)] : null;
            const boatSurvivors = shuffled.filter(s => !crocRider || s.id !== crocRider.id);

            if (crocRider) {
                crocRider.wantsCrocRide = true;
                crocRider.stormSwimBackStartTime = swimStart;
                crocRider.stormReturnTime = Math.min(lastArrival, swimStart + 2.15);
                crocRider.speechBubble = "WAIT!! I'M RIDING THE CROC!! 🤠🐊";
                crocRider.speechExpiry = time + 2.6;
            }

            boatSurvivors.forEach((surv, sIdx) => {
                const frac = boatSurvivors.length <= 1 ? 0.45 : sIdx / (boatSurvivors.length - 1);
                const arrivalTime = firstArrival + frac * (lastArrival - firstArrival);
                surv.stormReturnTime = arrivalTime;
                surv.stormSwimBackStartTime = swimStart;
            });
            victims.forEach(v => {
                v.stormReturnTime = Infinity;
                v.stormSwimBackStartTime = swimStart;
            });

            const strikeMsg = '⚡ LIGHTNING STRUCK THE BOAT!! EVERYONE IS SWIMMING — WAIT, WHO IS RIDING THE CROC?! 🤠🐊';
            g.activeBanner = strikeMsg;
            g.bannerExpiry = performance.now() + 2800;
            onStateChangeRef.current?.({
                phase: g.state,
                msg: strikeMsg,
                eliminatedThisRound: [],
                activeCount: active.length,
                chaseSecondsLeft: Math.max(0, Math.ceil(g.roundDuration - g.phaseTimer)),
                cameraMode: g.cameraMode,
                weatherMode: g.weatherMode,
                effectiveWeather: g.effectiveWeather
            });
        };

        const updateStormWaterSwimmers = (
            dt: number,
            time: number,
            w: number,
            h: number,
            layout: BoatLayoutMetrics
        ) => {
            const g = gameRef.current;
            const active = g.students.filter(s => !s.eliminated);
            const swimmers = active.filter(s => s.inStormWater);
            if (swimmers.length === 0) return;

            const sinCam = Math.sin(g.cameraPitch);
            const horizonY = Math.max(130, h * 0.25);
            const canSwimBackNow =
                g.state === 'SLOW_SPIN' ||
                g.state === 'CHAOS_SPIN' ||
                g.state === 'LILY_HUNT';
            const victimCanKeepPaddling =
                canSwimBackNow ||
                (g.state === 'CROCODILE_BITE' && g.crocodile.phase === 'FINAL_APPROACH');

            swimmers.forEach((s, idx) => {
                // Phase 1: Blasted out of boat by lightning strike -> splashes into water and IMMEDIATELY starts swimming!
                if (s.stormSwimPhase === 'ejecting' || s.stormEjectT < 1) {
                    const prevT = s.stormEjectT;
                    s.stormEjectT = Math.min(1, s.stormEjectT + dt / 0.62);
                    if (prevT < 1 && s.stormEjectT >= 1) {
                        s.stormSwimPhase = s.wantsCrocRide ? 'swimming_to_croc' : 'swimming_back';
                        s.stormSwimStartX = s.stormWaterX;
                        s.stormSwimStartY = s.stormWaterY;
                        s.stormSwimBackProgress = 0;
                        s.stormSwimTrail = [{ x: s.stormWaterX, y: s.stormWaterY }];
                        spawnWaterSplash(s.stormWaterX, s.stormWaterY);
                        spawnShockwave(s.stormWaterX, s.stormWaterY + 6, 44, s.wantsCrocRide ? '#FACC15' : '#BAE6FD', 2.4, 0.5);
                        s.expression = s.wantsCrocRide ? 'excited' : 'shocked';
                    }
                    return;
                }

                // Special Fun Phase A: One daredevil student swims straight to the CROCODILE instead of the boat!
                if (s.wantsCrocRide && s.stormSwimPhase === 'swimming_to_croc') {
                    const croc = g.crocodile;
                    const swimDur = Math.max(1.0, s.stormReturnTime - s.stormSwimBackStartTime);
                    s.stormSwimBackProgress = Math.min(1, s.stormSwimBackProgress + dt / swimDur);

                    const goalX = croc.x;
                    const goalY = croc.y;
                    const dx = goalX - s.stormWaterX;
                    const dy = goalY - s.stormWaterY;
                    const dist = Math.hypot(dx, dy);

                    // Steer eagerly right toward the moving crocodile!
                    const baseSpeed = Math.max(175, dist / Math.max(0.28, (1 - s.stormSwimBackProgress) * swimDur));
                    if (dist > 1) {
                        const step = Math.min(dist, baseSpeed * dt);
                        s.stormWaterX += (dx / dist) * step;
                        s.stormWaterY += (dy / dist) * step;
                    }

                    const lastPt = s.stormSwimTrail[s.stormSwimTrail.length - 1];
                    if (!lastPt || Math.hypot(s.stormWaterX - lastPt.x, s.stormWaterY - lastPt.y) > 6) {
                        s.stormSwimTrail.push({ x: s.stormWaterX, y: s.stormWaterY });
                        if (s.stormSwimTrail.length > 18) s.stormSwimTrail.shift();
                    }

                    if (Math.random() < 0.42) {
                        g.particles.push({
                            x: s.stormWaterX + (Math.random() - 0.5) * 14,
                            y: s.stormWaterY + 4,
                            vx: (Math.random() - 0.5) * 36,
                            vy: -18 - Math.random() * 24,
                            gravity: 160,
                            size: 2.6 + Math.random() * 2.8,
                            color: Math.random() < 0.45 ? '#FEF08A' : '#BAE6FD',
                            life: 0.36,
                            maxLife: 0.36,
                            shape: 'circle'
                        });
                    }
                    if (Math.random() < 0.04) {
                        soundRef.current.playSwimStrokeSplash();
                    }

                    // Close enough to the crocodile (or time's up) -> HOP RIGHT ONTO ITS BACK!
                    if (dist < 46 || s.stormSwimBackProgress >= 1) {
                        s.stormSwimPhase = 'hopping_on_croc';
                        s.stormClimbT = 0;
                        s.stormSwimStartX = s.stormWaterX;
                        s.stormSwimStartY = s.stormWaterY;
                        spawnWaterSplash(s.stormWaterX, s.stormWaterY);
                        soundRef.current.playBoingSave();
                    }
                    return;
                }

                // Special Fun Phase B: Playful bouncy hop right onto the crocodile's scaly back!
                if (s.wantsCrocRide && s.stormSwimPhase === 'hopping_on_croc') {
                    s.stormClimbT = Math.min(1, s.stormClimbT + dt / 0.36);
                    const croc = g.crocodile;
                    const saddleX = croc.x;
                    const saddleY = croc.y - 16;
                    const ease = 1 - Math.pow(1 - s.stormClimbT, 2);
                    s.stormWaterX = s.stormSwimStartX + (saddleX - s.stormSwimStartX) * ease;
                    s.stormWaterY = s.stormSwimStartY + (saddleY - s.stormSwimStartY) * ease - Math.sin(s.stormClimbT * Math.PI) * 52;

                    if (s.stormClimbT >= 1) {
                        s.inStormWater = false;
                        s.ridingCroc = true;
                        s.stormSwimPhase = 'riding_croc';
                        s.stormSwimTrail = [];
                        s.wobbleAngle = 0;
                        s.expression = 'relieved_smug';
                        s.relievedUntil = time + 14;
                        s.speechBubble = CROC_RIDER_QUOTES[Math.floor(Math.random() * CROC_RIDER_QUOTES.length)];
                        s.speechExpiry = time + 4.2;
                        spawnSaveSparkles(saddleX, saddleY, true);
                        spawnShockwave(croc.x, croc.y + 4, 58, '#FACC15', 3.2, 0.52);
                        soundRef.current.playClimbAboardChime();

                        const rideMsg = `🤠 WHOA!! ${s.name.toUpperCase()} IS RIDING THE CROCODILE INSTEAD OF THE BOAT!! 🐊✨`;
                        g.activeBanner = rideMsg;
                        g.bannerExpiry = performance.now() + 2800;
                        onStateChangeRef.current?.({
                            phase: g.state,
                            msg: rideMsg,
                            eliminatedThisRound: [],
                            activeCount: active.length,
                            chaseSecondsLeft: Math.max(0, Math.ceil(g.roundDuration - g.phaseTimer)),
                            cameraMode: g.cameraMode,
                            weatherMode: g.weatherMode,
                            effectiveWeather: g.effectiveWeather
                        });
                    }
                    return;
                }

                // Phase 3: Reached the boat hull rim -> smoothly climb over the rim onto seat (NO high jump!)
                if (s.stormSwimPhase === 'climbing_in') {
                    s.stormClimbT = Math.min(1, s.stormClimbT + dt / 0.30);
                    const seatProj = projectBoatPoint(
                        s.seatX * layout.usableRadius,
                        s.seatY * layout.usableRadius,
                        -layout.bowlDepth * 0.10,
                        layout.cx,
                        layout.cy
                    );
                    const ease = 1 - Math.pow(1 - s.stormClimbT, 2);
                    s.stormWaterX = s.stormSwimStartX + (seatProj.x - s.stormSwimStartX) * ease;
                    // Low rim-clearance climb right over the bamboo rim (never a jump!)
                    s.stormWaterY = s.stormSwimStartY + (seatProj.y - s.stormSwimStartY) * ease - Math.sin(s.stormClimbT * Math.PI) * 14;

                    if (s.stormClimbT >= 1) {
                        s.inStormWater = false;
                        s.stormSwimPhase = 'treading';
                        s.stormSwimTrail = [];
                        s.curX = s.seatX;
                        s.curY = s.seatY;
                        s.wobbleAngle = 0;
                        s.expression = 'relieved_smug';
                        s.relievedUntil = time + 2.4;
                        s.speechBubble = BOAT_RETURN_QUOTES[idx % BOAT_RETURN_QUOTES.length];
                        s.speechExpiry = time + 1.8;
                        spawnSaveSparkles(seatProj.x, seatProj.y - 6, false);
                    }
                    return;
                }

                // Phase 2: ALL OTHER PLAYERS (boat survivors AND the last stranded victim!) actively SWIM straight to the boat!
                const isStrandedVictim = !Number.isFinite(s.stormReturnTime);
                if (s.stormSwimPhase !== 'swimming_back') {
                    s.stormSwimPhase = 'swimming_back';
                    s.stormSwimStartX = s.stormWaterX;
                    s.stormSwimStartY = s.stormWaterY;
                    s.stormSwimTrail = [{ x: s.stormWaterX, y: s.stormWaterY }];
                }

                // Target point right against the coconut boat's woven hull rim!
                const rimGoalX = layout.cx + Math.cos(s.stormWaterAngle) * (layout.boatRadius * 0.99);
                const rimGoalY = layout.cy + layout.bowlDepth * 0.08 + Math.sin(s.stormWaterAngle) * (layout.boatRadius * sinCam * 0.99);
                const dirX = rimGoalX - s.stormSwimStartX;
                const dirY = rimGoalY - s.stormSwimStartY;
                const distLen = Math.max(1, Math.hypot(dirX, dirY));
                const perpX = -dirY / distLen;
                const perpY = dirX / distLen;

                if (!isStrandedVictim && canSwimBackNow) {
                    const swimTotalDur = Math.max(1.05, s.stormReturnTime - s.stormSwimBackStartTime);
                    s.stormSwimBackProgress = Math.min(1, s.stormSwimBackProgress + dt / swimTotalDur);
                } else if (isStrandedVictim && victimCanKeepPaddling) {
                    // The last swimmer ALSO swims hard toward the boat the whole time, getting ~62% of the way
                    // before choppy storm waves slow them just short of the rim!
                    const slowSwimDur = Math.max(4.4, (g.roundDuration - s.stormSwimBackStartTime) * 1.12);
                    const capProgress = 0.62;
                    if (s.stormSwimBackProgress < capProgress) {
                        s.stormSwimBackProgress = Math.min(capProgress, s.stormSwimBackProgress + (dt / slowSwimDur) * capProgress * 1.25);
                    }
                }

                // Smooth rhythmic swimming progress (with realistic wave resistance for the last swimmer)
                const waveStruggle = isStrandedVictim && s.stormSwimBackProgress >= 0.54
                    ? Math.sin(time * 4.2 + idx) * 0.028
                    : 0;
                const p = Math.max(0, Math.min(1, s.stormSwimBackProgress + waveStruggle));
                const strokeSurge = Math.sin(time * 16 + s.bobOffset) * 2.8;

                // Stop updating victim coords during the actual jaw chomp so crocodile bite aligns cleanly
                const isBeingChomped =
                    g.state === 'CROCODILE_BITE' &&
                    g.crocodile.phase === 'FINAL_BITE' &&
                    g.biteTargetId === s.id;

                if (!isBeingChomped) {
                    const nextX = s.stormSwimStartX + dirX * p + perpX * strokeSurge;
                    const nextY = s.stormSwimStartY + dirY * p + perpY * strokeSurge * 0.6;
                    s.stormWaterX = Math.max(layout.safeLeft + 34, Math.min(layout.safeRight - 34, nextX));
                    s.stormWaterY = Math.max(horizonY + 22, Math.min(h - 30, nextY));
                }

                // Record foaming swim wake trail behind EVERY swimming hamster!
                const lastPt = s.stormSwimTrail[s.stormSwimTrail.length - 1];
                if (!lastPt || Math.hypot(s.stormWaterX - lastPt.x, s.stormWaterY - lastPt.y) > 6) {
                    s.stormSwimTrail.push({ x: s.stormWaterX, y: s.stormWaterY });
                    if (s.stormSwimTrail.length > 18) s.stormSwimTrail.shift();
                }

                // Rhythmic kicking water splash droplets & swim stroke audio behind all swimmers
                if (Math.random() < 0.34) {
                    g.particles.push({
                        x: s.stormWaterX - (dirX / distLen) * 12 + (Math.random() - 0.5) * 14,
                        y: s.stormWaterY + 5,
                        vx: -(dirX / distLen) * (26 + Math.random() * 34) + (Math.random() - 0.5) * 20,
                        vy: -16 - Math.random() * 24,
                        gravity: 165,
                        size: 2.4 + Math.random() * 2.8,
                        color: Math.random() < 0.5 ? '#FFFFFF' : '#BAE6FD',
                        life: 0.35,
                        maxLife: 0.35,
                        shape: 'circle'
                    });
                }
                if (Math.random() < 0.032) {
                    soundRef.current.playSwimStrokeSplash();
                }

                // Survivors who reached the boat rim climb right over into their seat!
                if (!isStrandedVictim && s.stormSwimBackProgress >= 1) {
                    s.stormSwimPhase = 'climbing_in';
                    s.stormClimbT = 0;
                    s.stormSwimStartX = s.stormWaterX;
                    s.stormSwimStartY = s.stormWaterY;
                    spawnWaterSplash(s.stormWaterX, s.stormWaterY);
                    spawnShockwave(s.stormWaterX, s.stormWaterY + 4, 38, '#38BDF8', 2.4, 0.52);
                    soundRef.current.playClimbAboardChime();
                    return;
                }

                if (isStrandedVictim && time > s.speechExpiry && Math.random() < 0.045) {
                    s.speechBubble = STORM_STRANDED_QUOTES[Math.floor(Math.random() * STORM_STRANDED_QUOTES.length)];
                    s.speechExpiry = time + 2.2;
                }
            });

            // Once all boat survivors & the croc rider are safe and only the last swimmer(s) remain in the water:
            const remainingSurvivorsInWater = active.filter(s => s.inStormWater && Number.isFinite(s.stormReturnTime));
            const strandedVictims = active.filter(s => s.inStormWater && !Number.isFinite(s.stormReturnTime));
            if (
                canSwimBackNow &&
                !g.stormStrandedAnnounced &&
                remainingSurvivorsInWater.length === 0 &&
                strandedVictims.length > 0
            ) {
                g.stormStrandedAnnounced = true;
                const lastVictim = strandedVictims[0];
                lastVictim.expression = 'terrified';
                lastVictim.speechBubble = "WAIT FOR ME!! I'M ALMOST THERE!! 😭";
                lastVictim.speechExpiry = time + 2.8;
                const strandedMsg = strandedVictims.length === 1
                    ? `⛈️ EVERYONE IS SAFE EXCEPT ${lastVictim.name.toUpperCase()}!! WATCH OUT FOR THE CROCODILE!! 🐊`
                    : `⛈️ ${strandedVictims.length} PLAYERS COULDN'T REACH THE BOAT IN TIME!! 🐊`;
                g.activeBanner = strandedMsg;
                g.bannerExpiry = performance.now() + 2600;
                soundRef.current.playSqueak();
                soundRef.current.playCrocGrowl();
                onStateChangeRef.current?.({
                    phase: g.state,
                    msg: strandedMsg,
                    eliminatedThisRound: [],
                    activeCount: active.length,
                    chaseSecondsLeft: Math.max(0, Math.ceil(g.roundDuration - g.phaseTimer)),
                    cameraMode: g.cameraMode,
                    weatherMode: g.weatherMode,
                    effectiveWeather: g.effectiveWeather
                });
            }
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
            if (victim.inStormWater) {
                return { x: victim.stormWaterX, y: victim.stormWaterY, r: 28, onLily: true };
            }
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
                        victim.inStormWater = false;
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
                        spawnShockwave(vPos.x, vPos.y + 4, 92, '#FF5D8F', 4.5, 0.54);
                        soundRef.current.playCrocChomp();

                        const chompMsg = g.effectiveWeather === 'stormy'
                            ? `🐊 CHOMP!! ${victim.name.toUpperCase()} COULDN'T SWIM BACK TO THE BOAT AND WAS EATEN BY THE CROCODILE!!`
                            : `🐊 CHOMP!! THE CROCODILE CAUGHT AND BIT ${victim.name.toUpperCase()}!!`;
                        g.activeBanner = chompMsg;
                        g.bannerExpiry = performance.now() + 2300;
                        onStateChangeRef.current?.({
                            phase: 'CROCODILE_BITE',
                            msg: chompMsg,
                            eliminatedThisRound: croc.caughtHamsters.map(hItem => hItem.name),
                            activeCount: g.students.filter(s => !s.eliminated).length,
                            chaseSecondsLeft: 0,
                            cameraMode: g.cameraMode,
                            weatherMode: g.weatherMode,
                            effectiveWeather: g.effectiveWeather,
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
            const isStormy = g.effectiveWeather === 'stormy';
            // Only <=10s sunny rounds have the hamster jump into the crocodile; >10s rounds and Stormy Mode run Direct Crocodile Bite!
            const isExtendedHunt = g.roundDuration > 10 && !isStormy;

            if (g.screenShake > 0) {
                g.screenShake = Math.max(0, g.screenShake - dt * 28);
            }
            if (g.boatElectrifiedTimer > 0) {
                g.boatElectrifiedTimer = Math.max(0, g.boatElectrifiedTimer - dt);
            }

            // Update expanding shockwave rings
            for (let i = g.shockwaves.length - 1; i >= 0; i--) {
                const sw = g.shockwaves[i];
                sw.radius += (sw.maxRadius - sw.radius) * Math.min(1, 5.5 * dt) + 55 * dt;
                sw.alpha -= dt * 1.45;
                if (sw.alpha <= 0 || sw.radius >= sw.maxRadius) {
                    g.shockwaves.splice(i, 1);
                }
            }

            // Smooth storm atmosphere transition & lightning decay
            const targetStorm = isStormy ? 1 : 0;
            g.stormIntensity += (targetStorm - g.stormIntensity) * Math.min(1, 3.2 * dt);
            if (g.stormFlashAlpha > 0) {
                g.stormFlashAlpha = Math.max(0, g.stormFlashAlpha - dt * 2.4);
            }
            for (let i = g.lightningBolts.length - 1; i >= 0; i--) {
                g.lightningBolts[i].alpha -= dt * 2.2;
                if (g.lightningBolts[i].alpha <= 0) {
                    g.lightningBolts.splice(i, 1);
                }
            }
            if (isStormy) {
                g.ambientLightningTimer -= dt;
                if (g.ambientLightningTimer <= 0) {
                    g.ambientLightningTimer = 2.6 + Math.random() * 3.0;
                    g.stormFlashAlpha = Math.max(g.stormFlashAlpha, 0.28 + Math.random() * 0.22);
                    const skyX = w * (0.15 + Math.random() * 0.7);
                    spawnLightningBolt(skyX, -10, skyX + (Math.random() - 0.5) * 140, Math.max(115, h * 0.24), false);
                }
                // Spawn raindrop splash ripples hitting the storm lagoon surface
                if (Math.random() < 0.55) {
                    const horizonY = Math.max(130, h * 0.25);
                    g.rainSplashes.push({
                        x: Math.random() * w,
                        y: horizonY + 18 + Math.random() * (h - horizonY - 24),
                        r: 2,
                        maxR: 12 + Math.random() * 14,
                        alpha: 0.75
                    });
                }
            }
            for (let i = g.rainSplashes.length - 1; i >= 0; i--) {
                const rs = g.rainSplashes[i];
                rs.r += dt * 36;
                rs.alpha -= dt * 1.9;
                if (rs.alpha <= 0 || rs.r >= rs.maxR) {
                    g.rainSplashes.splice(i, 1);
                }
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
            updateStormWaterSwimmers(dt, time, w, h, layout);

            // Smoothly ease seated hamsters into updated ring coordinates between rounds
            if (g.state !== 'CHAOS_SPIN') {
                const seatEase = Math.min(1, 6.5 * dt);
                activeList.forEach(ham => {
                    if (ham.onLilyPadIndex !== null || ham.inStormWater || ham.ridingCroc) return;
                    ham.curX += (ham.seatX - ham.curX) * seatEase;
                    ham.curY += (ham.seatY - ham.curY) * seatEase;
                });
            }

            g.boatRockPhase += dt * (2.5 + g.boatSpeed * 10 + g.stormIntensity * 2.2);

            let tiltIntensity = 0.08 + g.stormIntensity * 0.06;
            if (g.state === 'SLOW_SPIN') tiltIntensity = 0.20 + g.stormIntensity * 0.09;
            else if (g.state === 'CHAOS_SPIN') tiltIntensity = 0.34 + g.stormIntensity * 0.11;
            else if (g.state === 'LILY_HUNT') tiltIntensity = 0.15 + g.stormIntensity * 0.08;
            else if (g.state === 'CROCODILE_BITE') tiltIntensity = 0.12 + g.stormIntensity * 0.06;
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
                const slowEnd = isStormy
                    ? Math.min(1.85, totalDur * 0.22)
                    : isExtendedHunt
                        ? Math.min(2.1, totalDur * 0.14)
                        : totalDur * 0.32;
                g.boatSpeed = 1.2 + (g.phaseTimer / Math.max(1, slowEnd)) * 1.4;
                g.boatAngle += g.boatSpeed * dt;
                g.captainPaddlePhase += dt * 9;

                if (Math.random() < 0.14) {
                    soundRef.current.playPaddleSplash(0.5);
                }

                if (!isStormy) {
                    updateLilyFlights(dt, time, w, h);
                    if (g.lilyFlights.length === 0 && g.phaseTimer >= g.nextLilyFlightTime && g.phaseTimer < totalDur - 0.9) {
                        if (startLilySafeFlight(w, h, time, false, isExtendedHunt, false)) {
                            g.nextLilyFlightTime = g.phaseTimer + (isExtendedHunt ? 0.65 : 1.55);
                        } else {
                            g.nextLilyFlightTime = g.phaseTimer + 1.4;
                        }
                    }
                }

                const remSec = Math.max(0, Math.ceil(totalDur - g.phaseTimer));
                if (remSec !== g.lastReportedSec) {
                    g.lastReportedSec = remSec;
                    if (g.lilyFlights.length === 0) {
                        onStateChangeRef.current?.({
                            phase: 'SLOW_SPIN',
                            msg: isStormy
                                ? '⛈️ STORMY MODE!! HOLD ON — LIGHTNING IS ABOUT TO STRIKE!! ⚡'
                                : '🚣 HOLD ON! LAND ON A WATER LILY TO STAY SAFE! 🪷',
                            eliminatedThisRound: [],
                            activeCount,
                            chaseSecondsLeft: remSec,
                            cameraMode: g.cameraMode,
                            weatherMode: g.weatherMode
                        });
                    }
                }

                if (g.phaseTimer >= slowEnd) {
                    g.state = 'CHAOS_SPIN';
                    if (isStormy && !g.stormStrikeTriggered) {
                        triggerStormLightningStrike(w, h, time);
                    } else if (g.lilyFlights.length === 0) {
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
                            cameraMode: g.cameraMode,
                            weatherMode: g.weatherMode
                        });
                    }
                }
            } else if (g.state === 'CHAOS_SPIN') {
                g.phaseTimer += dt;
                const totalDur = g.roundDuration;
                const chaosStart = isStormy
                    ? Math.min(1.85, totalDur * 0.22)
                    : isExtendedHunt
                        ? Math.min(2.1, totalDur * 0.14)
                        : totalDur * 0.32;
                const chaosEnd = isExtendedHunt
                    ? Math.min(totalDur * 0.36, Math.max(chaosStart + 1.8, totalDur - 5.5))
                    : totalDur;
                const chaosProgress = Math.min(1, (g.phaseTimer - chaosStart) / Math.max(0.1, chaosEnd - chaosStart));
                g.boatSpeed = isStormy ? (1.8 + (1 - chaosProgress) * 1.6) : (2.2 + chaosProgress * 5.8);
                g.boatAngle += g.boatSpeed * dt;
                g.captainPaddlePhase += dt * (isStormy ? 14 : 22);

                if (Math.random() < 0.28) {
                    soundRef.current.playPaddleSplash(1.2);
                }
                if (Math.random() < 0.08) {
                    soundRef.current.playSqueak();
                }

                // If user switched to Stormy Mode mid-spin, trigger the lightning strike immediately!
                if (isStormy && !g.stormStrikeTriggered) {
                    triggerStormLightningStrike(w, h, time);
                }

                if (!isStormy) {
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
                }

                const inLilyFlightIds = new Set(g.lilyFlights.map(f => f.hamster.id));
                const inEscapeIds = new Set(g.escapeJumps.map(e => e.hamster.id));
                const maxPushOut = activeCount > 24 ? 0.08 : 0.14;
                activeList.forEach((ham, idx) => {
                    if (ham.onLilyPadIndex !== null || ham.inStormWater || ham.ridingCroc || inLilyFlightIds.has(ham.id) || inEscapeIds.has(ham.id)) return;
                    if (isStormy) {
                        ham.curX += (ham.seatX - ham.curX) * Math.min(1, 8 * dt);
                        ham.curY += (ham.seatY - ham.curY) * Math.min(1, 8 * dt);
                        ham.wobbleAngle = Math.sin(time * 10 + idx) * 0.14;
                        ham.expression = ham.relievedUntil > time ? 'relieved_smug' : 'shocked';
                        return;
                    }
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
                            msg: g.activeBanner || (isStormy
                                ? '⛈️ SWIM BACK TO THE BOAT BEFORE THE CROCODILE GETS YOU!! 🐊'
                                : '🐊 THE CROCODILE IS CIRCLING! HANG ON!! 🌪️'),
                            eliminatedThisRound: [],
                            activeCount,
                            chaseSecondsLeft: remSec,
                            cameraMode: g.cameraMode,
                            weatherMode: g.weatherMode
                        });
                    }
                }

                // Spray dynamic white water droplets off the spinning coconut boat rim!
                if (g.boatSpeed > 2.4 && Math.random() < 0.55) {
                    const sprayAng = Math.random() * Math.PI * 2;
                    const sinCamNow = Math.sin(g.cameraPitch);
                    const rimX = layout.cx + Math.cos(sprayAng) * layout.boatRadius * 1.02;
                    const rimY = layout.cy + Math.sin(sprayAng) * layout.boatRadius * sinCamNow * 1.02;
                    const tangAng = sprayAng + Math.PI * 0.42;
                    const spd = 65 + g.boatSpeed * 18 + Math.random() * 55;
                    g.particles.push({
                        x: rimX,
                        y: rimY,
                        vx: Math.cos(tangAng) * spd,
                        vy: Math.sin(tangAng) * spd * 0.55 - 36,
                        gravity: 210,
                        size: 2.5 + Math.random() * 3.2,
                        color: Math.random() < 0.55 ? '#FFFFFF' : '#90E0EF',
                        life: 0.42,
                        maxLife: 0.42,
                        shape: 'circle'
                    });
                }

                if (isStormy) {
                    const anySurvivorStillSwimming = activeList.some(
                        s => s.inStormWater && Number.isFinite(s.stormReturnTime)
                    );
                    if (g.phaseTimer >= totalDur && !anySurvivorStillSwimming) {
                        startDirectCrocodileBite(w, h, time);
                    }
                } else if (isExtendedHunt && g.phaseTimer >= chaosEnd) {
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
                        cameraMode: g.cameraMode,
                        weatherMode: g.weatherMode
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
                // If user toggles Stormy Mode while already in LILY_HUNT, blast everyone into the storm water!
                if (isStormy && !g.stormStrikeTriggered) {
                    triggerStormLightningStrike(w, h, time);
                    g.state = 'CHAOS_SPIN';
                    return;
                }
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

        // Lush curved coconut palm tree & layered feathered fronds for Hoi An Bay Mau forest (baked into static offscreen backdrop)
        const drawCoconutPalmTree = (
            targetCtx: CanvasRenderingContext2D,
            baseX: number,
            baseY: number,
            scale: number,
            lean: number,
            sway: number,
            isBackLayer: boolean,
            seed = 0
        ) => {
            targetCtx.save();
            targetCtx.translate(baseX, baseY);
            targetCtx.scale(scale, scale);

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

            const trunkGrad = targetCtx.createLinearGradient(-12, 0, topX + 12, topY);
            if (isBackLayer) {
                trunkGrad.addColorStop(0, '#3D2E24');
                trunkGrad.addColorStop(1, '#584434');
            } else {
                trunkGrad.addColorStop(0, '#4E3422');
                trunkGrad.addColorStop(0.55, '#7A5438');
                trunkGrad.addColorStop(1, '#9E7350');
            }
            targetCtx.fillStyle = trunkGrad;
            targetCtx.beginPath();
            targetCtx.moveTo(leftPts[0].x, leftPts[0].y);
            for (let s = 1; s <= segs; s++) targetCtx.lineTo(leftPts[s].x, leftPts[s].y);
            for (let s = segs; s >= 0; s--) targetCtx.lineTo(rightPts[s].x, rightPts[s].y);
            targetCtx.closePath();
            targetCtx.fill();

            // Sunlit right edge highlight & subtle bark ring ridges on foreground palms
            if (!isBackLayer) {
                targetCtx.strokeStyle = 'rgba(254, 240, 178, 0.38)';
                targetCtx.lineWidth = 1.6;
                targetCtx.beginPath();
                targetCtx.moveTo(rightPts[0].x - 1, rightPts[0].y);
                for (let s = 1; s <= segs; s++) targetCtx.lineTo(rightPts[s].x - 1, rightPts[s].y);
                targetCtx.stroke();

                targetCtx.strokeStyle = 'rgba(48, 28, 16, 0.52)';
                targetCtx.lineWidth = 1.5;
                for (let s = 1; s < segs; s++) {
                    targetCtx.beginPath();
                    targetCtx.moveTo(leftPts[s].x + 1, leftPts[s].y + 1);
                    targetCtx.lineTo(rightPts[s].x - 1, rightPts[s].y - 1);
                    targetCtx.stroke();
                }
            }

            // Graceful arching palm fronds radiating from crown (varied angles & sunlit tips)
            targetCtx.translate(topX, topY);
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

                targetCtx.save();
                const leafGrad = targetCtx.createLinearGradient(0, 0, endX, endY);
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
                targetCtx.fillStyle = leafGrad;
                targetCtx.beginPath();
                targetCtx.moveTo(0, 0);
                targetCtx.quadraticCurveTo(midX, midY - 11, endX, endY);
                // Feathered leaflet scallops along underside of frond
                for (let f = 4; f >= 1; f--) {
                    const ft = f / 5;
                    const inv = 1 - ft;
                    const fx = 2 * inv * ft * midX + ft * ft * endX;
                    const fy = 2 * inv * ft * midY + ft * ft * endY;
                    const dropLen = (1 - Math.abs(ft - 0.52) * 1.35) * 15;
                    targetCtx.lineTo(fx + Math.cos(ang + 0.55) * 4, fy + dropLen);
                    targetCtx.lineTo(fx - Math.cos(ang) * 4, fy + 2);
                }
                targetCtx.closePath();
                targetCtx.fill();

                // Sunlit central frond spine
                targetCtx.strokeStyle = isBackLayer ? 'rgba(116, 198, 157, 0.25)' : 'rgba(233, 249, 188, 0.55)';
                targetCtx.lineWidth = 1.6;
                targetCtx.beginPath();
                targetCtx.moveTo(0, 0);
                targetCtx.quadraticCurveTo(midX, midY - 3, endX * 0.94, endY * 0.94);
                targetCtx.stroke();
                targetCtx.restore();
            });

            // Cluster of glossy golden-amber & young-green coconuts under the crown
            if (!isBackLayer) {
                const cocoOffsets: [number, number, string][] = [
                    [-5.5, 5.5, '#C87D20'],
                    [5.5, 4.5, '#D9932B'],
                    [0, 9.5, '#529A48']
                ];
                cocoOffsets.forEach(([cx, cy, cCol]) => {
                    targetCtx.fillStyle = cCol;
                    targetCtx.strokeStyle = '#3B2312';
                    targetCtx.lineWidth = 1.3;
                    targetCtx.beginPath();
                    targetCtx.arc(cx, cy, 5.2, 0, Math.PI * 2);
                    targetCtx.fill();
                    targetCtx.stroke();

                    targetCtx.fillStyle = 'rgba(255, 250, 224, 0.45)';
                    targetCtx.beginPath();
                    targetCtx.arc(cx - 1.6, cy - 1.6, 1.8, 0, Math.PI * 2);
                    targetCtx.fill();
                });
            }

            targetCtx.restore();
        };

        // Pre-bake static wooden riverside piers onto the offscreen backdrop canvas
        const drawStaticRiversidePiers = (targetCtx: CanvasRenderingContext2D, w: number, horizonY: number) => {
            [0, 1].forEach(side => {
                const isLeft = side === 0;
                const pierW = Math.min(230, w * 0.195);
                const px = isLeft ? 0 : w - pierW;
                const py = horizonY + 4;

                targetCtx.save();
                const postPositions = isLeft
                    ? [pierW * 0.22, pierW * 0.58, pierW * 0.90]
                    : [px + pierW * 0.10, px + pierW * 0.42, px + pierW * 0.78];

                // Diagonal timber cross-braces between pier posts
                targetCtx.strokeStyle = '#4B2E19';
                targetCtx.lineWidth = 3.2;
                targetCtx.beginPath();
                targetCtx.moveTo(postPositions[0], py + 4);
                targetCtx.lineTo(postPositions[1], py + 15);
                targetCtx.moveTo(postPositions[1], py + 4);
                targetCtx.lineTo(postPositions[2], py + 15);
                targetCtx.stroke();

                postPositions.forEach(postX => {
                    // Shimmering vertical water reflection under post
                    const reflGrad = targetCtx.createLinearGradient(postX, py + 10, postX, py + 44);
                    reflGrad.addColorStop(0, 'rgba(32, 18, 9, 0.36)');
                    reflGrad.addColorStop(1, 'rgba(32, 18, 9, 0)');
                    targetCtx.fillStyle = reflGrad;
                    targetCtx.fillRect(postX - 5.5, py + 10, 11, 34);

                    // Subtle ripple ring at waterline
                    targetCtx.strokeStyle = 'rgba(224, 247, 250, 0.26)';
                    targetCtx.lineWidth = 1.2;
                    targetCtx.beginPath();
                    targetCtx.ellipse(postX, py + 15, 11, 2.8, 0, 0, Math.PI * 2);
                    targetCtx.stroke();

                    // Weathered teak timber post with sunlit highlight
                    const postGrad = targetCtx.createLinearGradient(postX - 6, 0, postX + 6, 0);
                    postGrad.addColorStop(0, '#462A16');
                    postGrad.addColorStop(0.6, '#704426');
                    postGrad.addColorStop(1, '#8E5B37');
                    targetCtx.fillStyle = postGrad;
                    targetCtx.strokeStyle = '#2B180A';
                    targetCtx.lineWidth = 1.7;
                    targetCtx.beginPath();
                    targetCtx.roundRect(postX - 6, py - 44, 12, 60, 3.5);
                    targetCtx.fill();
                    targetCtx.stroke();

                    // Rope lashing band & warm brass post cap
                    targetCtx.fillStyle = '#D9AE73';
                    targetCtx.fillRect(postX - 6.5, py - 35, 13, 3);
                    targetCtx.fillStyle = '#F2C166';
                    targetCtx.beginPath();
                    targetCtx.roundRect(postX - 7.5, py - 47, 15, 5, 2);
                    targetCtx.fill();
                });

                // Wooden boardwalk deck plank with beveled sunlight top edge
                const deckGrad = targetCtx.createLinearGradient(0, py - 7, 0, py + 9);
                deckGrad.addColorStop(0, '#A36B3B');
                deckGrad.addColorStop(0.45, '#7F4F24');
                deckGrad.addColorStop(1, '#4E2E14');
                targetCtx.fillStyle = deckGrad;
                targetCtx.strokeStyle = '#2E190B';
                targetCtx.lineWidth = 2;
                targetCtx.beginPath();
                targetCtx.roundRect(isLeft ? -8 : px, py - 6, pierW + 8, 14, 4);
                targetCtx.fill();
                targetCtx.stroke();

                // Sunlit top bevel highlight & plank seam lines
                targetCtx.strokeStyle = 'rgba(255, 236, 194, 0.34)';
                targetCtx.lineWidth = 1.4;
                targetCtx.beginPath();
                targetCtx.moveTo(isLeft ? 0 : px + 3, py - 4.2);
                targetCtx.lineTo(isLeft ? pierW - 3 : w, py - 4.2);
                targetCtx.stroke();

                targetCtx.strokeStyle = 'rgba(43, 24, 10, 0.38)';
                targetCtx.lineWidth = 1.2;
                for (let sx = (isLeft ? 18 : px + 18); sx < (isLeft ? pierW - 10 : w - 10); sx += 26) {
                    targetCtx.beginPath();
                    targetCtx.moveTo(sx, py - 5);
                    targetCtx.lineTo(sx, py + 7);
                    targetCtx.stroke();
                }

                // Graceful draped lantern cord between posts
                targetCtx.strokeStyle = '#2B180A';
                targetCtx.lineWidth = 1.6;
                targetCtx.beginPath();
                targetCtx.moveTo(postPositions[0], py - 39);
                targetCtx.quadraticCurveTo((postPositions[0] + postPositions[1]) * 0.5, py - 24, postPositions[1], py - 38);
                targetCtx.quadraticCurveTo((postPositions[1] + postPositions[2]) * 0.5, py - 24, postPositions[2], py - 39);
                targetCtx.stroke();
                targetCtx.restore();
            });
        };

        // Cached offscreen lantern glow halo sprite (replaces 18 radial gradients per frame!)
        const getLanternGlowSprite = (color: string): HTMLCanvasElement => {
            let sprite = lanternGlowCache.get(color);
            if (sprite) return sprite;
            sprite = document.createElement('canvas');
            const sz = 68;
            sprite.width = sz;
            sprite.height = sz;
            const sCtx = sprite.getContext('2d');
            if (sCtx) {
                const half = sz * 0.5;
                const glowGrad = sCtx.createRadialGradient(half, half, 2, half, half, 30);
                glowGrad.addColorStop(0, 'rgba(255, 250, 232, 0.95)');
                glowGrad.addColorStop(0.42, color + '88');
                glowGrad.addColorStop(1, 'rgba(255, 209, 102, 0)');
                sCtx.fillStyle = glowGrad;
                sCtx.beginPath();
                sCtx.arc(half, half, 30, 0, Math.PI * 2);
                sCtx.fill();
            }
            lanternGlowCache.set(color, sprite);
            return sprite;
        };

        // Cached offscreen botanical lotus pad + blossom sprite (replaces 80 radial/linear gradients per frame!)
        const getLotusPadSprite = (flower: string | null, pr: number, isOccupied: boolean): HTMLCanvasElement => {
            const qPr = Math.max(16, Math.round(pr));
            const key = `${flower || 'none'}|${qPr}|${isOccupied ? 1 : 0}`;
            let sprite = lotusSpriteCache.get(key);
            if (sprite) return sprite;

            const padMargin = Math.ceil(qPr * 1.25) + 8;
            const size = padMargin * 2;
            sprite = document.createElement('canvas');
            sprite.width = Math.round(size * currentDpr);
            sprite.height = Math.round(size * currentDpr);
            const sCtx = sprite.getContext('2d');
            if (sCtx) {
                sCtx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);
                sCtx.translate(padMargin, padMargin);

                // Soft submerged shadow beneath lily pad
                sCtx.fillStyle = 'rgba(5, 36, 48, 0.30)';
                sCtx.beginPath();
                sCtx.arc(3, 7, qPr * 1.02, 0.25, Math.PI * 2 - 0.25);
                sCtx.lineTo(3, 7);
                sCtx.closePath();
                sCtx.fill();

                // Rich sunlit botanical lily pad gradient
                const padGrad = sCtx.createRadialGradient(-qPr * 0.22, -qPr * 0.22, 2, 0, 0, qPr);
                padGrad.addColorStop(0, isOccupied ? '#B7E4C7' : '#80D4A2');
                padGrad.addColorStop(0.62, '#3D9970');
                padGrad.addColorStop(0.92, '#23644B');
                padGrad.addColorStop(1, '#174433');
                sCtx.fillStyle = padGrad;
                sCtx.strokeStyle = isOccupied ? '#D8F3DC' : 'rgba(18, 56, 42, 0.85)';
                sCtx.lineWidth = isOccupied ? 2.6 : 1.9;
                sCtx.beginPath();
                sCtx.arc(0, 0, qPr, 0.25, Math.PI * 2 - 0.25);
                sCtx.lineTo(0, 0);
                sCtx.closePath();
                sCtx.fill();
                sCtx.stroke();

                // Delicate radial leaf veins
                sCtx.strokeStyle = 'rgba(216, 243, 220, 0.36)';
                sCtx.lineWidth = 1.1;
                for (let v = 0; v < 7; v++) {
                    const va = 0.55 + (v / 7) * (Math.PI * 2 - 1.05);
                    sCtx.beginPath();
                    sCtx.moveTo(0, 0);
                    sCtx.lineTo(Math.cos(va) * qPr * 0.84, Math.sin(va) * qPr * 0.84);
                    sCtx.stroke();
                }

                // Tiny sunlit dewdrop on the lily pad
                sCtx.fillStyle = 'rgba(255, 255, 255, 0.65)';
                sCtx.beginPath();
                sCtx.ellipse(-qPr * 0.46, qPr * 0.22, qPr * 0.08, qPr * 0.06, -0.3, 0, Math.PI * 2);
                sCtx.fill();

                if (flower) {
                    const flowerOffset = isOccupied ? qPr * 0.42 : 0;
                    sCtx.save();
                    sCtx.translate(flowerOffset, -flowerOffset * 0.3);
                    const fScale = isOccupied ? 0.72 : 1;
                    sCtx.scale(fScale, fScale);

                    // Soft blossom shadow on leaf
                    sCtx.fillStyle = 'rgba(16, 48, 36, 0.24)';
                    sCtx.beginPath();
                    sCtx.arc(2, 4, qPr * 0.46, 0, Math.PI * 2);
                    sCtx.fill();

                    // Outer ring of lush lotus petals with delicate rose-tint shading
                    sCtx.strokeStyle = 'rgba(92, 44, 58, 0.42)';
                    sCtx.lineWidth = 1.1;
                    for (let p = 0; p < 8; p++) {
                        const pa = (p / 8) * Math.PI * 2;
                        sCtx.save();
                        sCtx.rotate(pa);
                        const petGrad = sCtx.createLinearGradient(0, 0, qPr * 0.56, 0);
                        petGrad.addColorStop(0, '#FFFDF7');
                        petGrad.addColorStop(0.55, flower);
                        petGrad.addColorStop(1, flower);
                        sCtx.fillStyle = petGrad;
                        sCtx.beginPath();
                        sCtx.ellipse(qPr * 0.31, 0, qPr * 0.26, qPr * 0.13, 0, 0, Math.PI * 2);
                        sCtx.fill();
                        sCtx.stroke();
                        sCtx.restore();
                    }

                    // Inner crown of smaller sunlit cream-tipped petals
                    for (let p = 0; p < 6; p++) {
                        const pa = (p / 6) * Math.PI * 2 + 0.3;
                        sCtx.save();
                        sCtx.rotate(pa);
                        sCtx.fillStyle = '#FFF7EB';
                        sCtx.strokeStyle = 'rgba(130, 68, 84, 0.32)';
                        sCtx.lineWidth = 0.9;
                        sCtx.beginPath();
                        sCtx.ellipse(qPr * 0.18, 0, qPr * 0.16, qPr * 0.09, 0, 0, Math.PI * 2);
                        sCtx.fill();
                        sCtx.stroke();
                        sCtx.restore();
                    }

                    // Warm golden glowing lotus stamen center
                    const stamenGrad = sCtx.createRadialGradient(-1, -1, 1, 0, 0, qPr * 0.16);
                    stamenGrad.addColorStop(0, '#FFF3B0');
                    stamenGrad.addColorStop(0.65, '#F5B700');
                    stamenGrad.addColorStop(1, '#D97706');
                    sCtx.fillStyle = stamenGrad;
                    sCtx.beginPath();
                    sCtx.arc(0, 0, qPr * 0.15, 0, Math.PI * 2);
                    sCtx.fill();
                    sCtx.restore();
                }
            }
            if (lotusSpriteCache.size > 48) lotusSpriteCache.clear();
            lotusSpriteCache.set(key, sprite);
            return sprite;
        };

        // Pre-bake the entire static Hoi An sky, sun, karst mountains, palm groves, mangrove shoreline, piers & lagoon base ONCE per resize!
        const ensureBackdropCache = (w: number, h: number): HTMLCanvasElement => {
            const key = `${w}x${h}@${currentDpr}`;
            if (backdropCanvas && backdropKey === key) return backdropCanvas;
            if (!backdropCanvas) backdropCanvas = document.createElement('canvas');
            backdropCanvas.width = Math.max(1, Math.round(w * currentDpr));
            backdropCanvas.height = Math.max(1, Math.round(h * currentDpr));
            backdropKey = key;

            const bCtx = backdropCanvas.getContext('2d', { alpha: false }) || backdropCanvas.getContext('2d');
            if (!bCtx) return backdropCanvas;
            bCtx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);

            const horizonY = Math.max(130, h * 0.25);

            // Golden-afternoon Hoi An sky gradient
            const skyGrad = bCtx.createLinearGradient(0, 0, 0, horizonY);
            skyGrad.addColorStop(0, '#238ED1');
            skyGrad.addColorStop(0.36, '#5CC3E8');
            skyGrad.addColorStop(0.68, '#B6EDF7');
            skyGrad.addColorStop(0.89, '#FCE9A8');
            skyGrad.addColorStop(1, '#F9D17A');
            bCtx.fillStyle = skyGrad;
            bCtx.fillRect(0, 0, w, horizonY + 2);

            // Glowing tropical sun with subtle volumetric golden sunbeams
            const sunX = w * 0.80;
            const sunY = horizonY * 0.42;
            bCtx.save();
            bCtx.translate(sunX, sunY);
            for (let r = 0; r < 5; r++) {
                const rayAngle = 1.9 + r * 0.28;
                bCtx.save();
                bCtx.rotate(rayAngle);
                const rayGrad = bCtx.createLinearGradient(0, 0, 260, 0);
                rayGrad.addColorStop(0, 'rgba(255, 248, 205, 0.16)');
                rayGrad.addColorStop(1, 'rgba(255, 248, 205, 0)');
                bCtx.fillStyle = rayGrad;
                bCtx.beginPath();
                bCtx.moveTo(0, -10);
                bCtx.lineTo(260, -34);
                bCtx.lineTo(260, 34);
                bCtx.lineTo(0, 10);
                bCtx.closePath();
                bCtx.fill();
                bCtx.restore();
            }

            const sunGlow = bCtx.createRadialGradient(0, 0, 14, 0, 0, 165);
            sunGlow.addColorStop(0, 'rgba(255, 252, 236, 0.98)');
            sunGlow.addColorStop(0.28, 'rgba(254, 233, 146, 0.52)');
            sunGlow.addColorStop(0.62, 'rgba(252, 211, 105, 0.16)');
            sunGlow.addColorStop(1, 'rgba(252, 211, 105, 0)');
            bCtx.fillStyle = sunGlow;
            bCtx.beginPath();
            bCtx.arc(0, 0, 165, 0, Math.PI * 2);
            bCtx.fill();

            bCtx.fillStyle = '#FFFDF2';
            bCtx.beginPath();
            bCtx.arc(0, 0, 28, 0, Math.PI * 2);
            bCtx.fill();
            bCtx.restore();

            // Two-layer misty limestone karst mountains (Marble Mountains / Hoi An backdrop)
            const farHillGrad = bCtx.createLinearGradient(0, horizonY - 82, 0, horizonY);
            farHillGrad.addColorStop(0, 'rgba(65, 134, 136, 0.34)');
            farHillGrad.addColorStop(1, 'rgba(218, 232, 185, 0.18)');
            bCtx.fillStyle = farHillGrad;
            bCtx.beginPath();
            bCtx.moveTo(0, horizonY);
            for (let mx = 0; mx <= w + 180; mx += 180) {
                const mh = 54 + Math.sin(mx * 0.009 + 1.2) * 26;
                bCtx.quadraticCurveTo(mx - 90, horizonY - mh, mx, horizonY);
            }
            bCtx.closePath();
            bCtx.fill();

            const nearHillGrad = bCtx.createLinearGradient(0, horizonY - 48, 0, horizonY);
            nearHillGrad.addColorStop(0, 'rgba(42, 114, 92, 0.36)');
            nearHillGrad.addColorStop(1, 'rgba(42, 114, 92, 0.08)');
            bCtx.fillStyle = nearHillGrad;
            bCtx.beginPath();
            bCtx.moveTo(0, horizonY);
            for (let mx = -40; mx <= w + 140; mx += 130) {
                const mh = 32 + Math.cos(mx * 0.015) * 18;
                bCtx.quadraticCurveTo(mx - 65, horizonY - mh, mx, horizonY);
            }
            bCtx.closePath();
            bCtx.fill();

            // Organic Bay Mau Hoi An Coconut Palm Grove (baked crisp once!)
            const backSpacing = 88;
            const backCount = Math.ceil(w / backSpacing) + 2;
            for (let i = 0; i < backCount; i++) {
                const jitter = Math.sin(i * 4.3) * 24;
                const px = i * backSpacing - 24 + jitter;
                const scale = 0.68 + ((Math.sin(i * 2.7) + 1) * 0.5) * 0.22;
                const lean = Math.sin(i * 1.9 + 0.4) * 0.62;
                drawCoconutPalmTree(bCtx, px, horizonY + 5, scale, lean, Math.sin(i * 0.9) * 2.2, true, i + 11);
            }

            // Dense low nipa water-palm bushes tucked along the lush mangrove shoreline
            const bushSpacing = 54;
            for (let bx = -10; bx <= w + 40; bx += bushSpacing) {
                const seed = bx * 0.07;
                const bW = 28 + Math.sin(seed * 3.1) * 9;
                const bH = 18 + Math.cos(seed * 2.3) * 6;
                const bushGrad = bCtx.createLinearGradient(bx, horizonY - bH, bx, horizonY + 4);
                bushGrad.addColorStop(0, '#52B788');
                bushGrad.addColorStop(0.55, '#2D6A4F');
                bushGrad.addColorStop(1, '#1B4332');
                bCtx.fillStyle = bushGrad;
                bCtx.beginPath();
                bCtx.ellipse(bx, horizonY + 1, bW, bH, 0, Math.PI, 0);
                bCtx.fill();
            }

            const frontSpacing = 112;
            const frontCount = Math.ceil(w / frontSpacing) + 2;
            for (let i = 0; i < frontCount; i++) {
                const jitter = Math.cos(i * 3.1 + 0.7) * 28;
                const px = i * frontSpacing + 22 + jitter;
                const scale = 0.80 + ((Math.cos(i * 2.2) + 1) * 0.5) * 0.24;
                const lean = Math.cos(i * 2.4) * 0.65;
                drawCoconutPalmTree(bCtx, px, horizonY + 9, scale, lean, Math.cos(i * 1.1) * 2.8, false, i + 37);
            }

            // Rich mossy riverbank edge with sunlit grassy highlight
            const bankGrad = bCtx.createLinearGradient(0, horizonY - 2, 0, horizonY + 11);
            bankGrad.addColorStop(0, '#62B87F');
            bankGrad.addColorStop(0.28, '#2D6A4F');
            bankGrad.addColorStop(0.65, '#4A311E');
            bankGrad.addColorStop(1, '#133429');
            bCtx.fillStyle = bankGrad;
            bCtx.fillRect(0, horizonY - 1, w, 11);

            // Crystal emerald-to-cerulean tropical lagoon water gradient
            const waterGrad = bCtx.createLinearGradient(0, horizonY + 8, 0, h);
            waterGrad.addColorStop(0, '#133C31');
            waterGrad.addColorStop(0.09, '#1B5E52');
            waterGrad.addColorStop(0.24, '#119895');
            waterGrad.addColorStop(0.54, '#12B3C8');
            waterGrad.addColorStop(0.84, '#0D94BE');
            waterGrad.addColorStop(1, '#086EA4');
            bCtx.fillStyle = waterGrad;
            bCtx.fillRect(0, horizonY + 8, w, h - horizonY);

            // Soft shoreline canopy reflection band on upper water
            const shoreReflGrad = bCtx.createLinearGradient(0, horizonY + 8, 0, horizonY + 68);
            shoreReflGrad.addColorStop(0, 'rgba(19, 60, 49, 0.55)');
            shoreReflGrad.addColorStop(0.55, 'rgba(29, 98, 82, 0.22)');
            shoreReflGrad.addColorStop(1, 'rgba(17, 152, 149, 0)');
            bCtx.fillStyle = shoreReflGrad;
            bCtx.fillRect(0, horizonY + 8, w, 64);

            // Warm golden sunlight reflection trail dancing across the lagoon from the sun
            const shimmerGrad = bCtx.createRadialGradient(sunX, horizonY + 34, 12, sunX, horizonY + 210, w * 0.36);
            shimmerGrad.addColorStop(0, 'rgba(255, 245, 178, 0.34)');
            shimmerGrad.addColorStop(0.42, 'rgba(186, 246, 252, 0.16)');
            shimmerGrad.addColorStop(1, 'rgba(18, 179, 200, 0)');
            bCtx.fillStyle = shimmerGrad;
            bCtx.fillRect(0, horizonY + 8, w, h - horizonY);

            // Static riverside piers baked onto backdrop
            drawStaticRiversidePiers(bCtx, w, horizonY);

            return backdropCanvas;
        };

        // Cached full-screen stormy atmospheric tint + edge vignette (rebuilt only on resize)
        const ensureStormOverlayCache = (w: number, h: number): HTMLCanvasElement => {
            const key = `${w}x${h}`;
            if (stormOverlayCanvas && stormOverlayKey === key) return stormOverlayCanvas;
            if (!stormOverlayCanvas) stormOverlayCanvas = document.createElement('canvas');
            stormOverlayCanvas.width = Math.max(1, Math.round(w * 0.5));
            stormOverlayCanvas.height = Math.max(1, Math.round(h * 0.5));
            stormOverlayKey = key;

            const sCtx = stormOverlayCanvas.getContext('2d');
            if (sCtx) {
                const sw = stormOverlayCanvas.width;
                const sh = stormOverlayCanvas.height;
                const stormOverlay = sCtx.createLinearGradient(0, 0, 0, sh);
                stormOverlay.addColorStop(0, 'rgba(15, 23, 42, 0.58)');
                stormOverlay.addColorStop(0.32, 'rgba(30, 41, 59, 0.42)');
                stormOverlay.addColorStop(1, 'rgba(15, 23, 42, 0.28)');
                sCtx.fillStyle = stormOverlay;
                sCtx.fillRect(0, 0, sw, sh);

                const vig = sCtx.createRadialGradient(sw * 0.5, sh * 0.52, Math.min(sw, sh) * 0.28, sw * 0.5, sh * 0.52, Math.max(sw, sh) * 0.72);
                vig.addColorStop(0, 'rgba(15, 23, 42, 0)');
                vig.addColorStop(1, 'rgba(2, 6, 23, 0.44)');
                sCtx.fillStyle = vig;
                sCtx.fillRect(0, 0, sw, sh);
            }
            return stormOverlayCanvas;
        };

        // Glowing ribbed Hoi An silk lanterns with shimmering water reflections (uses cached glow sprites!)
        const drawHoiAnRiversidePiersAndLanterns = (w: number, horizonY: number, time: number) => {
            const g = gameRef.current;

            g.lanterns.forEach((lan, idx) => {
                const swayX = Math.sin(time * 1.8 + lan.phase) * 2.8;
                const lx = lan.xRatio * w + swayX;
                const ly = horizonY + lan.yOffset;
                const glowPulse = 0.88 + Math.sin(time * 3.1 + idx * 1.3) * 0.12;
                const glowSprite = getLanternGlowSprite(lan.color);

                // Shimmering rippled water reflection beneath each lantern
                ctx.fillStyle = lan.color + '44';
                ctx.beginPath();
                ctx.ellipse(lx, horizonY + 30, 26, 9, 0, 0, Math.PI * 2);
                ctx.fill();

                if (perfTier >= 1) {
                    for (let r = 0; r < 2; r++) {
                        const rw = (14 - r * 4) + Math.sin(time * 4 + idx + r) * 2;
                        ctx.fillStyle = lan.color + (r === 0 ? '66' : '44');
                        ctx.beginPath();
                        ctx.ellipse(lx + Math.sin(time * 3 + r) * 2, horizonY + 23 + r * 6, rw, 1.7, 0, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }

                // Warm outer candlelight halo (blitted from cached offscreen sprite)
                const haloDraw = 60 * glowPulse;
                ctx.drawImage(glowSprite, lx - haloDraw * 0.5, ly - haloDraw * 0.5, haloDraw, haloDraw);

                // Hanging thread up to cord
                ctx.strokeStyle = 'rgba(43, 24, 10, 0.65)';
                ctx.lineWidth = 1.1;
                ctx.beginPath();
                ctx.moveTo(lx, ly - 17);
                ctx.lineTo(lx, ly - 9);
                ctx.stroke();

                // Silk oval lantern body with warm inner glow & delicate bamboo rib
                ctx.fillStyle = lan.color;
                ctx.strokeStyle = '#3B2312';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.ellipse(lx, ly, 10.5, 8.8, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                ctx.fillStyle = 'rgba(255, 251, 235, 0.62)';
                ctx.beginPath();
                ctx.ellipse(lx, ly - 1, 5.2, 4.4, 0, 0, Math.PI * 2);
                ctx.fill();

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
            });
        };

        const drawTropicalLagoon = (w: number, h: number, time: number) => {
            const g = gameRef.current;
            const horizonY = Math.max(130, h * 0.25);

            // 1 single drawImage blits the entire pre-baked sky, sun, karst mountains, palm groves, mangrove shoreline, piers & lagoon water!
            const cachedBackdrop = ensureBackdropCache(w, h);
            ctx.drawImage(cachedBackdrop, 0, 0, w, h);

            // Painterly drifting tropical clouds (fast solid layered puffs — zero per-frame gradients)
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

                ctx.fillStyle = 'rgba(255, 252, 244, 0.88)';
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
            const birdCount = perfTier === 0 ? 2 : 3;
            for (let b = 0; b < birdCount; b++) {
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

            // Subtle dappled sunlit water caustics & gentle specular sparkles (scaled cleanly by perfTier)
            if (perfTier >= 1) {
                const causticCount = perfTier === 2 ? 12 : 7;
                for (let c = 0; c < causticCount; c++) {
                    const depthP = Math.pow((c + 0.5) / causticCount, 1.35);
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
                const glintCount = perfTier === 2 ? 14 : 8;
                for (let s = 0; s < glintCount; s++) {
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
            }

            // Calico Koi Fish gliding beneath the clear lagoon surface with fins & soft shadows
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

            // Delicate sunlit water ripple ribbons (scaled cleanly by perfTier)
            const rippleRows = perfTier === 0 ? 5 : perfTier === 1 ? 7 : 10;
            ctx.lineCap = 'round';
            for (let i = 1; i <= rippleRows; i++) {
                const p = Math.pow(i / rippleRows, 1.5);
                const wy = horizonY + 18 + p * (h - horizonY - 26);
                const waveSpan = 68 + p * 115;
                const alpha = 0.06 + p * 0.11;
                ctx.strokeStyle = `rgba(224, 248, 255, ${alpha})`;
                ctx.lineWidth = 1.2 + p * 1.7;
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

            // Glowing Hoi An silk lanterns along the riverbanks (piers already baked into backdrop!)
            drawHoiAnRiversidePiersAndLanterns(w, horizonY, time);

            // Lush Botanical 3D Lotus Pads & Multi-Layered Blooming Lotus Flowers (blitted from cached offscreen sprites!)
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

                const basePr = Math.max(16, Math.round(pos.r));
                const sprite = getLotusPadSprite(pad.flower, basePr, isOccupied);
                const spriteHalf = (Math.ceil(basePr * 1.25) + 8) * (pr / basePr);
                ctx.drawImage(sprite, -spriteHalf, -spriteHalf, spriteHalf * 2, spriteHalf * 2);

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
                ctx.fillStyle = '#5D381E';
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
                const fontStr = t.isCaptain || t.priority === 'spotlight'
                    ? `900 ${fontSize}px 'Fredoka', 'Nunito', 'Segoe UI', sans-serif`
                    : `800 ${fontSize}px 'Fredoka', 'Nunito', 'Segoe UI', sans-serif`;
                const textW = measureTextCached(fontCtx, fontStr, label);
                const dotSpace = !t.isCaptain && t.accentColor ? 10 : 0;
                const maxW = t.maxWidth ?? 215;
                return {
                    tag: t,
                    w: Math.min(maxW, textW + paddingX * 2 + dotSpace),
                    h: boxH + 2
                };
            });

            const basePasses = tags.length > 32 ? 10 : tags.length > 18 ? 8 : 6;
            const passes = perfTier === 0 ? Math.min(4, basePasses) : perfTier === 1 ? Math.min(6, basePasses) : basePasses;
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

            const fontStr = item.isCaptain || isSpotlight
                ? `900 ${fontSize}px 'Fredoka', 'Nunito', 'Segoe UI', sans-serif`
                : `800 ${fontSize}px 'Fredoka', 'Nunito', 'Segoe UI', sans-serif`;
            ctx.font = fontStr;

            const hasDot = !item.isCaptain && Boolean(item.accentColor);
            const dotSpace = hasDot ? 10 : 0;
            const textW = measureTextCached(ctx, fontStr, label);
            const boxW = Math.min(item.maxWidth ?? 240, textW + paddingX * 2 + dotSpace);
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
                ctx.fillStyle = '#361E0E';
                ctx.strokeStyle = '#F6C453';
                ctx.lineWidth = 2.1;
            } else if (isSpotlight) {
                ctx.fillStyle = '#FFFDF4';
                ctx.strokeStyle = '#E67E22';
                ctx.lineWidth = 2.5;
            } else {
                ctx.fillStyle = '#FDF9F0';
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
                    ? '#361E0E'
                    : isSpotlight
                        ? '#FFFDF4'
                        : '#FDF9F0';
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

        const renderScene = (time: number, w: number, h: number) => {
            const g = gameRef.current;
            const fastHamster = perfTier === 0;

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

                    drawHamsterCharacter(ctx, fx, fy - 4 * depthScale, 16 * depthScale, ham, time, false, g.captainPaddlePhase, g.state === 'IDLE' || g.state === 'READY', fastHamster);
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
                if (flyingIds.has(ham.id) || ham.onLilyPadIndex !== null || ham.inStormWater) return;
                const lx = ham.curX * usableRadius;
                const ly = ham.curY * usableRadius;
                const rNorm = Math.min(1, Math.hypot(lx, ly) / Math.max(1, boatRadius));
                const seatZ = -bowlDepth * 0.14 * (1 - rNorm * 0.65) + hamRadius * 0.42;
                const proj = projectBoatPoint(lx, ly, seatZ, boatX, boatY);
                renderEntities.push({ type: 'student', ham, proj, depth: proj.depth });
            });

            const capBounce = Math.abs(Math.sin(g.captainPaddlePhase)) * 8.5 * Math.max(0.75, cameraScale);
            const capProj = projectBoatPoint(0, -boatRadius * 0.85, captainRadius * 0.56 + capBounce, boatX, boatY);
            renderEntities.push({ type: 'captain', proj: capProj, depth: capProj.depth });

            renderEntities.sort((a, b) => a.depth - b.depth);

            const isIdleLike = g.state === 'IDLE' || g.state === 'READY';

            renderEntities.forEach(ent => {
                if (ent.type === 'captain') {
                    const capR = captainRadius;
                    // Subtle golden captain aura glow behind the bigger Captain Coconut
                    ctx.save();
                    const capAura = ctx.createRadialGradient(ent.proj.x, ent.proj.y, capR * 0.2, ent.proj.x, ent.proj.y, capR * 1.45);
                    capAura.addColorStop(0, 'rgba(255, 224, 130, 0.32)');
                    capAura.addColorStop(1, 'rgba(255, 224, 130, 0)');
                    ctx.fillStyle = capAura;
                    ctx.beginPath();
                    ctx.arc(ent.proj.x, ent.proj.y, capR * 1.45, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();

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
                    const tagY = ent.proj.y - capR * 1.34 - 18;
                    nameTagQueue.push({
                        x: ent.proj.x,
                        y: tagY,
                        anchorX: ent.proj.x,
                        anchorY: tagY,
                        name: 'CAPTAIN COCONUT 🥥',
                        displayText: active.length > 36 ? 'CAPTAIN 🥥' : 'CAPTAIN COCONUT 🥥',
                        isCaptain: true,
                        priority: 'captain',
                        fontSize: active.length > 36 ? 13 : 15,
                        boxH: active.length > 36 ? 24 : 27,
                        paddingX: 11,
                        maxWidth: 230
                    });
                } else if (ent.ham) {
                    const ham = ent.ham;
                    const screenX = ent.proj.x;
                    const screenY = ent.proj.y + Math.sin(time * 5 + ham.bobOffset) * 2.0;
                    const depthFactor = Math.max(-1, Math.min(1, ent.proj.depth / Math.max(1, boatRadius)));
                    const scale = 0.92 + (depthFactor + 1) * 0.10;
                    const drawnR = hamRadius * scale;

                    drawHamsterCharacter(ctx, screenX, screenY, drawnR, ham, time, false, g.captainPaddlePhase, isIdleLike, fastHamster);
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

            // Stormy Mode: Draw players blasted into the water SWIMMING back to the boat (no jumping!)
            const drawStormWaterHamster = (ham: HamsterStudent) => {
                if (!ham.inStormWater) return;
                const arcScaleLocal = Math.max(0.68, cameraScale);

                // Phase A: Airborne lightning-blast arc from boat into the water
                if (ham.stormSwimPhase === 'ejecting' || ham.stormEjectT < 1) {
                    const t = Math.max(0, Math.min(1, ham.stormEjectT));
                    const curX = ham.stormStartX + (ham.stormWaterX - ham.stormStartX) * t;
                    const arcH = Math.sin(t * Math.PI) * 165 * arcScaleLocal;
                    const curY = ham.stormStartY + (ham.stormWaterY - ham.stormStartY) * t - arcH;
                    const flyR = Math.max(20, hamRadius * (1 + Math.sin(t * Math.PI) * 0.42));

                    ctx.save();
                    ctx.strokeStyle = 'rgba(56, 189, 248, 0.82)';
                    ctx.lineWidth = 3;
                    ctx.setLineDash([6, 5]);
                    ctx.beginPath();
                    ctx.moveTo(ham.stormStartX, ham.stormStartY);
                    ctx.quadraticCurveTo(
                        (ham.stormStartX + curX) * 0.5,
                        Math.min(ham.stormStartY, curY) - 60 * arcScaleLocal,
                        curX,
                        curY
                    );
                    ctx.stroke();
                    ctx.restore();

                    ham.wobbleAngle = t * Math.PI * 5;
                    ham.expression = 'scream';
                    drawHamsterCharacter(ctx, curX, curY, flyR, ham, time, false, g.captainPaddlePhase, false);
                    return;
                }

                // Phase B: Climbing smoothly over the coconut boat rim onto their seat (no jump!)
                if (ham.stormSwimPhase === 'climbing_in') {
                    const climbR = Math.max(20, Math.min(29, hamRadius * 1.04));
                    ham.expression = 'relieved_smug';
                    ham.wobbleAngle = Math.sin(time * 22 + ham.bobOffset) * 0.14;
                    drawHamsterCharacter(ctx, ham.stormWaterX, ham.stormWaterY - 4, climbR, ham, time, false, g.captainPaddlePhase, false);
                    return;
                }

                // Phase C: ALL players actively SWIMMING through the lagoon straight toward the coconut boat!
                const isStrandedTarget =
                    (g.state === 'CROCODILE_BITE' && g.biteTargetId === ham.id) ||
                    (g.stormStrandedAnnounced && !Number.isFinite(ham.stormReturnTime));
                const swimToBoatAngle = Math.atan2(layout.cy - ham.stormWaterY, layout.cx - ham.stormWaterX);
                const dirCos = Math.cos(swimToBoatAngle);
                const dirSin = Math.sin(swimToBoatAngle);
                const leanDir = dirCos >= 0 ? 1 : -1;
                const strokeFreq = isStrandedTarget ? 21 : 17;
                const strokePhase = time * strokeFreq + ham.bobOffset;
                const shiverX = Math.sin(strokePhase) * (isStrandedTarget ? 2.2 : 1.5);
                const bobY = Math.sin(strokePhase * 0.85) * 2.5;
                const sx = ham.stormWaterX + shiverX;
                const sy = ham.stormWaterY + bobY;
                const swimR = Math.max(20, Math.min(29, hamRadius * 1.04));

                // Draw foaming V-shaped water swim wake trail behind EVERY swimmer racing back to the boat!
                if (ham.stormSwimTrail.length > 1) {
                    ctx.save();
                    for (let ti = 0; ti < ham.stormSwimTrail.length - 1; ti++) {
                        const pt = ham.stormSwimTrail[ti];
                        const nextPt = ham.stormSwimTrail[ti + 1];
                        const ratio = (ti + 1) / ham.stormSwimTrail.length;
                        ctx.strokeStyle = `rgba(224, 242, 254, ${ratio * 0.78})`;
                        ctx.lineWidth = Math.max(2.5, ratio * 13);
                        ctx.lineCap = 'round';
                        ctx.beginPath();
                        ctx.moveTo(pt.x, pt.y + 5);
                        ctx.lineTo(nextPt.x, nextPt.y + 5);
                        ctx.stroke();

                        // Sparkling foam bubbles along the kicking wake
                        if (ti % 2 === 0) {
                            ctx.fillStyle = `rgba(255, 255, 255, ${ratio * 0.75})`;
                            ctx.beginPath();
                            ctx.arc(pt.x + Math.sin(time * 9 + ti) * 4, pt.y + 6, 1.8 + ratio * 2.5, 0, Math.PI * 2);
                            ctx.fill();
                        }
                    }
                    ctx.restore();
                }

                // Pulsing danger ring around the last player when everyone else has reached the boat!
                if (isStrandedTarget) {
                    ctx.save();
                    const pulseR = swimR * (1.62 + Math.sin(time * 18) * 0.16);
                    ctx.strokeStyle = 'rgba(239, 35, 60, 0.95)';
                    ctx.lineWidth = 3.5;
                    ctx.setLineDash([7, 5]);
                    ctx.beginPath();
                    ctx.ellipse(sx, sy + 6, pulseR, pulseR * 0.54, 0, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.restore();
                }

                // Animated turquoise & white water ripple rings around the swimming character
                ctx.save();
                const rip1 = swimR * (1.28 + Math.sin(time * 13 + ham.bobOffset) * 0.12);
                const rip2 = swimR * (1.66 + Math.cos(time * 10 + ham.bobOffset) * 0.15);
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
                ctx.lineWidth = 2.6;
                ctx.beginPath();
                ctx.ellipse(sx, sy + 6, rip1, rip1 * 0.46, 0, 0, Math.PI * 2);
                ctx.stroke();
                ctx.strokeStyle = 'rgba(56, 189, 248, 0.74)';
                ctx.lineWidth = 1.9;
                ctx.beginPath();
                ctx.ellipse(sx, sy + 7, rip2, rip2 * 0.46, 0, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();

                // Bubbly kick-foam churning behind the swimmer's kicking feet (opposite the boat direction!)
                ctx.save();
                const kickBaseX = sx - dirCos * swimR * 0.95;
                const kickBaseY = sy + 6 - dirSin * swimR * 0.45;
                ctx.fillStyle = 'rgba(240, 249, 255, 0.92)';
                for (let k = 0; k < 4; k++) {
                    const kickPulse = (Math.sin(strokePhase * 1.4 + k * 1.6) + 1) * 0.5;
                    const kx = kickBaseX - dirCos * (k * 4.5) + Math.sin(time * 14 + k) * 5;
                    const ky = kickBaseY - dirSin * (k * 2.5) + Math.cos(time * 12 + k) * 3;
                    ctx.beginPath();
                    ctx.arc(kx, ky, 2.4 + kickPulse * 3.0, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();

                // Draw the kawaii character genuinely SUBMERGED in the water (clipped neatly at the wavy waterline!)
                ham.expression = isStrandedTarget ? 'terrified' : 'excited';
                ham.wobbleAngle = leanDir * 0.28 + Math.sin(strokePhase) * 0.14;
                ctx.save();
                ctx.beginPath();
                ctx.rect(sx - swimR * 2.2, sy - swimR * 2.4, swimR * 4.4, swimR * 2.4 + 9);
                ctx.clip();
                drawHamsterCharacter(ctx, sx, sy + 2, swimR, ham, time, false, g.captainPaddlePhase, false);
                ctx.restore();

                // Cute alternating FREESTYLE PADDLING PAWS reaching toward the boat & splashing water!
                ctx.save();
                [-1, 1].forEach(side => {
                    const pCycle = strokePhase + (side > 0 ? Math.PI : 0);
                    const reach = Math.sin(pCycle);
                    const lift = Math.max(0, Math.cos(pCycle));
                    const pawX = sx + leanDir * (swimR * (0.48 + reach * 0.42)) + side * swimR * 0.22;
                    const pawY = sy + 4 - lift * swimR * 0.40 + (side > 0 ? 2 : -2);

                    // Cute chubby creamy swimming paw with pink pad
                    ctx.fillStyle = ham.palette?.belly || '#FFFDF8';
                    ctx.strokeStyle = '#5A3320';
                    ctx.lineWidth = Math.max(1.5, swimR * 0.068);
                    ctx.beginPath();
                    ctx.ellipse(pawX, pawY, swimR * 0.21, swimR * 0.15, leanDir * (0.45 - lift * 0.4), 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();

                    // Splash spray droplet bursting from each paddling stroke
                    if (lift > 0.2) {
                        ctx.fillStyle = 'rgba(224, 242, 254, 0.95)';
                        ctx.beginPath();
                        ctx.arc(pawX + leanDir * 6, pawY + 4, 2.8 + lift * 3.0, 0, Math.PI * 2);
                        ctx.fill();
                    }
                });

                // Rippling white foam waterline collar wrapping right across the swimmer's chest!
                ctx.fillStyle = 'rgba(232, 248, 255, 0.94)';
                for (let f = -2; f <= 2; f++) {
                    const fx = sx + f * (swimR * 0.35);
                    const fy = sy + 8 + Math.sin(time * 16 + f * 1.7 + ham.bobOffset) * 2.0;
                    const fr = (4.3 - Math.abs(f) * 0.45) * (0.9 + Math.sin(time * 14 + f) * 0.18);
                    ctx.beginPath();
                    ctx.arc(fx, fy, Math.max(2.2, fr), 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();

                // Clean readable swim status pill below the swimmer
                ctx.save();
                const statusBadge = isStrandedTarget
                    ? "😱 ALMOST THERE!!"
                    : '🏊 SWIMMING!';
                const badgeFill = isStrandedTarget ? '#EF233C' : '#0EA5E9';
                ctx.font = "800 10.5px 'Fredoka', sans-serif";
                const sbw = ctx.measureText(statusBadge).width + 12;
                const sbx = Math.max(safeLeft + sbw / 2, Math.min(safeRight - sbw / 2, sx));
                const sby = Math.min(h - 12, sy + swimR * 0.58 + 14);
                ctx.fillStyle = badgeFill;
                ctx.strokeStyle = '#FFFFFF';
                ctx.lineWidth = 1.8;
                ctx.beginPath();
                ctx.roundRect(sbx - sbw / 2, sby - 9, sbw, 18, 9);
                ctx.fill();
                ctx.stroke();
                ctx.fillStyle = '#FFFFFF';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(statusBadge, sbx, sby + 0.5);
                ctx.restore();

                const swimTagY = sy - swimR - 14;
                nameTagQueue.push({
                    x: sx,
                    y: swimTagY,
                    anchorX: sx,
                    anchorY: swimTagY,
                    name: ham.name,
                    displayText: formatSmartTagName(ham.name, Math.max(16, tagTier.maxChars)),
                    isCaptain: false,
                    priority: isStrandedTarget ? 'spotlight' : 'normal',
                    accentColor: isStrandedTarget ? '#EF233C' : '#38BDF8',
                    fontSize: Math.max(13, tagTier.fontSize),
                    boxH: Math.max(22, tagTier.boxH),
                    paddingX: Math.max(9, tagTier.paddingX),
                    maxWidth: Math.max(195, tagTier.maxWidth)
                });
            };

            const bitingTargetHamster =
                g.state === 'CROCODILE_BITE' && croc.phase === 'FINAL_BITE' && g.biteTargetId
                    ? active.find(
                          hItem =>
                              hItem.id === g.biteTargetId &&
                              (hItem.onLilyPadIndex !== null || hItem.inStormWater)
                      ) || null
                    : null;

            active.forEach(ham => {
                if (bitingTargetHamster && ham.id === bitingTargetHamster.id) return;
                if (ham.onLilyPadIndex !== null) {
                    drawLilyHamster(ham);
                } else if (ham.inStormWater) {
                    drawStormWaterHamster(ham);
                }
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
            if (bitingTargetHamster) {
                if (bitingTargetHamster.inStormWater) {
                    drawStormWaterHamster(bitingTargetHamster);
                } else {
                    drawLilyHamster(bitingTargetHamster);
                }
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

            // Expanding shockwave / water ripple impact rings (fast 2-pass glow — zero shadowBlur stall!)
            g.shockwaves.forEach(sw => {
                const a = Math.max(0, Math.min(1, sw.alpha));
                ctx.save();
                ctx.strokeStyle = sw.color;
                ctx.globalAlpha = a * 0.28;
                ctx.lineWidth = sw.lineWidth + 7;
                ctx.beginPath();
                ctx.ellipse(sw.x, sw.y, sw.radius, sw.radius * sw.ellipseRatio, 0, 0, Math.PI * 2);
                ctx.stroke();

                ctx.globalAlpha = a;
                ctx.lineWidth = sw.lineWidth;
                ctx.stroke();
                ctx.restore();
            });

            // Electrified cyan/gold crackling arcs around the coconut boat right after lightning strike!
            if (g.boatElectrifiedTimer > 0) {
                const elecAlpha = Math.min(1, g.boatElectrifiedTimer / 1.2);
                ctx.save();
                ctx.lineCap = 'round';
                ctx.beginPath();
                for (let arcIdx = 0; arcIdx < 6; arcIdx++) {
                    const baseAng = time * 5.2 + (arcIdx * Math.PI) / 3;
                    const p1x = boatX + Math.cos(baseAng) * boatRadius * 1.02;
                    const p1y = boatY + Math.sin(baseAng) * boatRadius * sinCam * 1.02;
                    const midAng = baseAng + 0.16;
                    const midX = boatX + Math.cos(midAng) * boatRadius * (1.10 + Math.sin(time * 38 + arcIdx) * 0.08);
                    const midY = boatY + Math.sin(midAng) * boatRadius * sinCam * (1.10 + Math.cos(time * 34 + arcIdx) * 0.08);
                    const endAng = baseAng + 0.34;
                    const p2x = boatX + Math.cos(endAng) * boatRadius * 1.02;
                    const p2y = boatY + Math.sin(endAng) * boatRadius * sinCam * 1.02;
                    ctx.moveTo(p1x, p1y);
                    ctx.lineTo(midX, midY);
                    ctx.lineTo(p2x, p2y);
                }
                ctx.strokeStyle = `rgba(56, 189, 248, ${elecAlpha * 0.32})`;
                ctx.lineWidth = 8.5;
                ctx.stroke();
                ctx.strokeStyle = `rgba(186, 230, 253, ${elecAlpha * 0.94})`;
                ctx.lineWidth = 2.6;
                ctx.stroke();
                ctx.restore();
            }

            // Splash & sparkle particles (single save/restore outside loop)
            if (g.particles.length > 0) {
                ctx.save();
                for (let pi = 0; pi < g.particles.length; pi++) {
                    const p = g.particles[pi];
                    ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
                    ctx.fillStyle = p.color;
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
            }

            // High-speed spin radial action lines around viewport edges!
            if (g.state === 'CHAOS_SPIN' && g.boatSpeed > 3.2) {
                const speedAlpha = Math.min(0.28, ((g.boatSpeed - 3.2) / 4.8) * 0.28);
                ctx.save();
                ctx.strokeStyle = g.stormIntensity > 0.5
                    ? `rgba(125, 211, 252, ${speedAlpha})`
                    : `rgba(255, 248, 220, ${speedAlpha})`;
                ctx.lineWidth = 2.2;
                ctx.lineCap = 'round';
                const outerR = Math.hypot(w, h) * 0.56;
                const innerR = outerR * 0.76;
                const lineCount = perfTier === 0 ? 12 : 18;
                ctx.beginPath();
                for (let sl = 0; sl < lineCount; sl++) {
                    const a = (sl / lineCount) * Math.PI * 2 + time * 1.6;
                    const lenJitter = 0.88 + Math.sin(time * 22 + sl * 2.1) * 0.12;
                    ctx.moveTo(w * 0.5 + Math.cos(a) * innerR * lenJitter, h * 0.5 + Math.sin(a) * innerR * lenJitter);
                    ctx.lineTo(w * 0.5 + Math.cos(a) * outerR, h * 0.5 + Math.sin(a) * outerR);
                }
                ctx.stroke();
                ctx.restore();
            }

            // Sunny Lagoon Effects: Shimmering golden diagonal sunbeams & drifting lotus petals!
            if (g.stormIntensity < 0.7) {
                const sunAlpha = 1 - g.stormIntensity / 0.7;
                ctx.save();
                // Soft golden tropical sunbeams slanting from upper-right sun
                if (perfTier >= 1) {
                    for (let b = 0; b < 3; b++) {
                        const bx = w * (0.72 + b * 0.09) + Math.sin(time * 0.4 + b) * 18;
                        const beamGrad = ctx.createLinearGradient(bx, 0, bx - 180, h * 0.65);
                        beamGrad.addColorStop(0, `rgba(255, 248, 200, ${0.11 * sunAlpha})`);
                        beamGrad.addColorStop(0.55, `rgba(255, 244, 180, ${0.04 * sunAlpha})`);
                        beamGrad.addColorStop(1, 'rgba(255, 244, 180, 0)');
                        ctx.fillStyle = beamGrad;
                        ctx.beginPath();
                        ctx.moveTo(bx - 22, 0);
                        ctx.lineTo(bx + 36, 0);
                        ctx.lineTo(bx - 120, h * 0.72);
                        ctx.lineTo(bx - 210, h * 0.72);
                        ctx.closePath();
                        ctx.fill();
                    }
                }
                // Gently drifting pink & gold tropical petals / sparkles
                const petalColors = ['rgba(255, 165, 190, 0.68)', 'rgba(255, 224, 130, 0.72)', 'rgba(255, 255, 255, 0.65)'];
                const petalCount = perfTier === 0 ? 7 : 14;
                ctx.globalAlpha = sunAlpha * 0.8;
                for (let pt = 0; pt < petalCount; pt++) {
                    const px = ((pt * 173 + time * (24 + (pt % 3) * 10)) % (w + 60)) - 30;
                    const py = ((pt * 97 + Math.sin(time * 1.4 + pt) * 28 + time * 14) % (h + 40)) - 20;
                    ctx.save();
                    ctx.translate(px, py);
                    ctx.rotate(time * 1.2 + pt);
                    ctx.fillStyle = petalColors[pt % petalColors.length];
                    ctx.beginPath();
                    ctx.ellipse(0, 0, 4.5, 2.2, 0, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                }
                ctx.restore();
            }

            // Stormy Mode Atmosphere: Dark thunderclouds, raindrop lagoon splashes, driving diagonal rain, jagged lightning bolts, vignette & sky flash
            if (g.stormIntensity > 0.01 || g.lightningBolts.length > 0 || g.stormFlashAlpha > 0.01) {
                const si = g.stormIntensity;
                const horizonY = Math.max(130, h * 0.25);

                if (si > 0.01) {
                    ctx.save();
                    // Raindrop surface splash rings across the stormy lagoon
                    g.rainSplashes.forEach(rs => {
                        ctx.strokeStyle = `rgba(186, 230, 253, ${rs.alpha * si * 0.65})`;
                        ctx.lineWidth = 1.4;
                        ctx.beginPath();
                        ctx.ellipse(rs.x, rs.y, rs.r, rs.r * 0.42, 0, 0, Math.PI * 2);
                        ctx.stroke();
                    });

                    // Cached moody slate-indigo storm tint + edge vignette (1 drawImage instead of 2 full-screen gradients!)
                    const stormOverlay = ensureStormOverlayCache(w, h);
                    ctx.globalAlpha = si;
                    ctx.drawImage(stormOverlay, 0, 0, w, h);
                    ctx.globalAlpha = 1;

                    // Rolling dark thunderclouds along the upper sky (glowing faintly during lightning!)
                    const stormClouds = [
                        { x: 0.12, y: 0.08, r: 95, spd: 18 },
                        { x: 0.32, y: 0.06, r: 115, spd: 14 },
                        { x: 0.54, y: 0.09, r: 125, spd: 21 },
                        { x: 0.76, y: 0.07, r: 110, spd: 16 },
                        { x: 0.94, y: 0.08, r: 98, spd: 19 }
                    ];
                    const flashGlow = Math.min(1, g.stormFlashAlpha * 1.4);
                    const cloudFillOuter = `rgba(51, 65, 85, ${0.46 * si})`;
                    const cloudFillInner = flashGlow > 0.1
                        ? `rgba(148, 197, 255, ${(0.48 + flashGlow * 0.32) * si})`
                        : `rgba(30, 41, 59, ${0.72 * si})`;
                    stormClouds.forEach((sc, cIdx) => {
                        const cloudX = ((sc.x * w + time * sc.spd) % (w + 260)) - 130;
                        const cloudY = horizonY * sc.y + Math.sin(time * 1.4 + cIdx) * 4;
                        ctx.fillStyle = cloudFillOuter;
                        ctx.beginPath();
                        ctx.ellipse(cloudX, cloudY, sc.r * 1.38, sc.r * 0.56, 0, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.fillStyle = cloudFillInner;
                        ctx.beginPath();
                        ctx.ellipse(cloudX, cloudY - 2, sc.r * 0.92, sc.r * 0.36, 0, 0, Math.PI * 2);
                        ctx.fill();
                    });

                    // Driving diagonal rain streaks across the viewport (scaled by perfTier)
                    ctx.strokeStyle = `rgba(186, 230, 253, ${0.46 * si})`;
                    ctx.lineWidth = 1.6;
                    ctx.lineCap = 'round';
                    ctx.beginPath();
                    const rainCount = perfTier === 0 ? 44 : perfTier === 1 ? 64 : 86;
                    for (let rIdx = 0; rIdx < rainCount; rIdx++) {
                        const seedX = (rIdx * 137.5) % w;
                        const seedY = (rIdx * 293.7) % h;
                        const fallSpeed = 720 + (rIdx % 5) * 95;
                        const rx = (seedX - time * 210 + w * 10) % w;
                        const ry = (seedY + time * fallSpeed) % h;
                        ctx.moveTo(rx, ry);
                        ctx.lineTo(rx - 10, ry + 30);
                    }
                    ctx.stroke();
                    ctx.restore();
                }

                // Jagged multi-branch lightning bolts (fast layered glow strokes — zero shadowBlur stall!)
                g.lightningBolts.forEach(bolt => {
                    ctx.save();
                    const a = Math.max(0, Math.min(1, bolt.alpha));
                    ctx.lineCap = 'round';
                    ctx.lineJoin = 'round';

                    // Wide soft electric cyan aura pass
                    ctx.beginPath();
                    bolt.points.forEach((pt, idx) => {
                        if (idx === 0) ctx.moveTo(pt.x, pt.y);
                        else ctx.lineTo(pt.x, pt.y);
                    });
                    ctx.strokeStyle = `rgba(56, 189, 248, ${a * 0.28})`;
                    ctx.lineWidth = bolt.width * 6.0;
                    ctx.stroke();

                    // Mid electric cyan glow
                    ctx.strokeStyle = `rgba(56, 189, 248, ${a * 0.85})`;
                    ctx.lineWidth = bolt.width * 2.8;
                    ctx.stroke();

                    // Forked side branches
                    ctx.lineWidth = bolt.width * 1.3;
                    bolt.branches.forEach(br => {
                        ctx.beginPath();
                        br.forEach((pt, idx) => {
                            if (idx === 0) ctx.moveTo(pt.x, pt.y);
                            else ctx.lineTo(pt.x, pt.y);
                        });
                        ctx.stroke();
                    });

                    // Inner white-gold high-voltage core
                    ctx.strokeStyle = `rgba(254, 252, 232, ${a})`;
                    ctx.lineWidth = bolt.width;
                    ctx.beginPath();
                    bolt.points.forEach((pt, idx) => {
                        if (idx === 0) ctx.moveTo(pt.x, pt.y);
                        else ctx.lineTo(pt.x, pt.y);
                    });
                    ctx.stroke();

                    // Impact corona burst at strike point
                    const endPt = bolt.points[bolt.points.length - 1];
                    if (endPt && bolt.width > 4) {
                        const corona = ctx.createRadialGradient(endPt.x, endPt.y, 4, endPt.x, endPt.y, 76);
                        corona.addColorStop(0, `rgba(254, 249, 195, ${a * 0.98})`);
                        corona.addColorStop(0.4, `rgba(56, 189, 248, ${a * 0.6})`);
                        corona.addColorStop(1, 'rgba(56, 189, 248, 0)');
                        ctx.fillStyle = corona;
                        ctx.beginPath();
                        ctx.arc(endPt.x, endPt.y, 76, 0, Math.PI * 2);
                        ctx.fill();
                    }
                    ctx.restore();
                });

                // Full-screen lightning flash overlay
                if (g.stormFlashAlpha > 0.01) {
                    ctx.save();
                    ctx.fillStyle = `rgba(224, 242, 254, ${Math.min(0.65, g.stormFlashAlpha * 0.55)})`;
                    ctx.fillRect(0, 0, w, h);
                    ctx.restore();
                }
            }

            ctx.restore();
        };

        const loop = (now: number) => {
            animId = requestAnimationFrame(loop);

            // Pause rendering completely when the browser tab is hidden
            if (typeof document !== 'undefined' && document.hidden) {
                lastFrameTime = now;
                return;
            }

            const frameDeltaMs = now - lastFrameTime;

            // Gently throttle to ~22 FPS while covered by setup/roster/winner modal to save GPU/battery
            if (isBackgroundModeRef.current && now - lastRenderTime < 44) {
                return;
            }

            const rawDt = Math.min(0.05, Math.max(0.001, frameDeltaMs / 1000));
            lastFrameTime = now;
            lastRenderTime = now;

            // Live adaptive performance monitor (only samples during active foreground gameplay)
            if (!isBackgroundModeRef.current && frameDeltaMs > 0 && frameDeltaMs < 200) {
                emaFrameMs = emaFrameMs * 0.92 + frameDeltaMs * 0.08;
                if (emaFrameMs > 28) {
                    slowFrameStreak++;
                    fastFrameStreak = 0;
                    if (slowFrameStreak > 45 && perfTier > 0) {
                        perfTier = (perfTier - 1) as 0 | 1 | 2;
                        slowFrameStreak = 0;
                        emaFrameMs = 18;
                        applyCanvasSize(false);
                    }
                } else if (emaFrameMs < 18.5) {
                    fastFrameStreak++;
                    slowFrameStreak = 0;
                    const maxTier: 0 | 1 | 2 = isConstrainedDevice ? 1 : 2;
                    if (fastFrameStreak > 240 && perfTier < maxTier) {
                        perfTier = (perfTier + 1) as 0 | 1 | 2;
                        fastFrameStreak = 0;
                        applyCanvasSize(false);
                    }
                } else {
                    slowFrameStreak = Math.max(0, slowFrameStreak - 1);
                }
            }

            const g = gameRef.current;
            const dt = rawDt * g.slowMoFactor;
            const time = now / 1000;

            updateGameLogic(dt, time, viewW, viewH);
            renderScene(time, viewW, viewH);
        };

        syncRoster(students);
        animId = requestAnimationFrame(loop);

        return () => {
            cancelAnimationFrame(animId);
            window.removeEventListener('resize', handleResize);
            if (resizeObserver) {
                resizeObserver.disconnect();
                resizeObserver = null;
            }
            lotusSpriteCache.clear();
            lanternGlowCache.clear();
            textWidthCache.clear();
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
