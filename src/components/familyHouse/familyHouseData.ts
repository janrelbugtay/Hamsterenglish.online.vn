export type RoomId =
  | 'bedroom'
  | 'bathroom'
  | 'living-room'
  | 'kitchen'
  | 'dining-room'
  | 'garden';

export type FamilyMemberId =
  | 'grandpa'
  | 'grandma'
  | 'dad'
  | 'mum'
  | 'brother'
  | 'sister'
  | 'baby';

export type GameModeId = 'drag' | 'hide-seek' | 'rush' | 'listen';

export interface FloorSlot {
  x: number;
  y: number;
}

export interface RoomDefinition {
  id: RoomId;
  name: string;
  shortName: string;
  articlePhrase: string;
  floor: 'upstairs' | 'downstairs' | 'outside';
  image: string;
  accentColor: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  icon: string;
  clueTemplates: string[];
  floorSlots: FloorSlot[];
}

export interface FamilyMemberDefinition {
  id: FamilyMemberId;
  name: string;
  speakName: string;
  pronoun: string;
  image: string;
  accentColor: string;
  cardBg: string;
  cardBorder: string;
  heightRatio: number;
}

export interface GameModeDefinition {
  id: GameModeId;
  title: string;
  tag: string;
  icon: string;
  accentFrom: string;
  accentTo: string;
  taskCount: number;
}

export interface HouseTask {
  id: string;
  memberId: FamilyMemberId;
  roomId: RoomId;
  instructionText: string;
  spokenText: string;
  variant: 'direct' | 'buddy' | 'clue' | 'audio';
  clueIcon?: string;
}

export interface HideSpot {
  memberId: FamilyMemberId;
  roomId: RoomId;
  found: boolean;
}

export const ROOMS: RoomDefinition[] = [
  {
    id: 'bedroom',
    name: 'Bedroom',
    shortName: 'Bedroom',
    articlePhrase: 'in the bedroom',
    floor: 'upstairs',
    image: '/images/family-house/room-bedroom.jpg',
    accentColor: '#d97706',
    badgeBg: '#fef3c7',
    badgeBorder: '#f59e0b',
    badgeText: '#92400e',
    icon: '🛏️',
    clueTemplates: [
      '{name} is taking a nap.',
      '{name} is fluffing the pillows.',
      '{name} is going to sleep.',
    ],
    floorSlots: [
      { x: 64, y: 95 },
      { x: 42, y: 96 },
      { x: 78, y: 93 },
      { x: 26, y: 96 },
    ],
  },
  {
    id: 'bathroom',
    name: 'Bathroom',
    shortName: 'Bathroom',
    articlePhrase: 'in the bathroom',
    floor: 'upstairs',
    image: '/images/family-house/room-bathroom.jpg',
    accentColor: '#0284c7',
    badgeBg: '#e0f2fe',
    badgeBorder: '#38bdf8',
    badgeText: '#075985',
    icon: '🛁',
    clueTemplates: [
      '{name} is washing hands.',
      '{name} wants a bubble bath.',
      '{name} is taking a shower.',
    ],
    floorSlots: [
      { x: 54, y: 95 },
      { x: 32, y: 95 },
      { x: 74, y: 95 },
      { x: 44, y: 96 },
    ],
  },
  {
    id: 'living-room',
    name: 'Living Room',
    shortName: 'Living Room',
    articlePhrase: 'in the living room',
    floor: 'upstairs',
    image: '/images/family-house/room-living.jpg',
    accentColor: '#7c3aed',
    badgeBg: '#ede9fe',
    badgeBorder: '#a78bfa',
    badgeText: '#5b21b6',
    icon: '🛋️',
    clueTemplates: [
      '{name} is watching TV.',
      '{name} is relaxing on the sofa.',
      '{name} is watering the plants.',
    ],
    floorSlots: [
      { x: 58, y: 95 },
      { x: 36, y: 96 },
      { x: 77, y: 94 },
      { x: 48, y: 96 },
    ],
  },
  {
    id: 'kitchen',
    name: 'Kitchen',
    shortName: 'Kitchen',
    articlePhrase: 'in the kitchen',
    floor: 'downstairs',
    image: '/images/family-house/room-kitchen.jpg',
    accentColor: '#ea580c',
    badgeBg: '#ffedd5',
    badgeBorder: '#fb923c',
    badgeText: '#9a3412',
    icon: '🍳',
    clueTemplates: [
      '{name} is cooking soup.',
      '{name} is opening the fridge.',
      '{name} is washing the plates.',
    ],
    floorSlots: [
      { x: 52, y: 95 },
      { x: 34, y: 96 },
      { x: 70, y: 95 },
      { x: 60, y: 96 },
    ],
  },
  {
    id: 'dining-room',
    name: 'Dining Room',
    shortName: 'Dining Room',
    articlePhrase: 'in the dining room',
    floor: 'downstairs',
    image: '/images/family-house/room-dining.jpg',
    accentColor: '#db2777',
    badgeBg: '#fce7f3',
    badgeBorder: '#f472b6',
    badgeText: '#9d174d',
    icon: '🍽️',
    clueTemplates: [
      '{name} is setting the table.',
      '{name} is eating dinner.',
      '{name} is sitting on a chair.',
    ],
    floorSlots: [
      { x: 22, y: 95 },
      { x: 79, y: 95 },
      { x: 50, y: 96 },
      { x: 36, y: 96 },
    ],
  },
  {
    id: 'garden',
    name: 'Garden',
    shortName: 'Garden',
    articlePhrase: 'in the garden',
    floor: 'outside',
    image: '/images/family-house/room-garden.jpg',
    accentColor: '#059669',
    badgeBg: '#d1fae5',
    badgeBorder: '#34d399',
    badgeText: '#065f46',
    icon: '🌻',
    clueTemplates: [
      '{name} is smelling the flowers.',
      '{name} is sitting on the bench.',
      '{name} is walking outside.',
    ],
    floorSlots: [
      { x: 54, y: 94 },
      { x: 34, y: 95 },
      { x: 74, y: 93 },
      { x: 45, y: 96 },
    ],
  },
];

export const ROOM_BY_ID: Record<RoomId, RoomDefinition> = ROOMS.reduce(
  (acc, room) => {
    acc[room.id] = room;
    return acc;
  },
  {} as Record<RoomId, RoomDefinition>,
);

export const FAMILY_MEMBERS: FamilyMemberDefinition[] = [
  {
    id: 'grandpa',
    name: 'Grandpa',
    speakName: 'Grandpa',
    pronoun: 'He',
    image: '/images/family-house/char-grandpa.png',
    accentColor: '#15803d',
    cardBg: '#f0fdf4',
    cardBorder: '#86efac',
    heightRatio: 0.98,
  },
  {
    id: 'grandma',
    name: 'Grandma',
    speakName: 'Grandma',
    pronoun: 'She',
    image: '/images/family-house/char-grandma.png',
    accentColor: '#047857',
    cardBg: '#ecfdf5',
    cardBorder: '#6ee7b7',
    heightRatio: 0.94,
  },
  {
    id: 'dad',
    name: 'Dad',
    speakName: 'Dad',
    pronoun: 'He',
    image: '/images/family-house/char-dad.png',
    accentColor: '#dc2626',
    cardBg: '#fef2f2',
    cardBorder: '#fca5a5',
    heightRatio: 1.0,
  },
  {
    id: 'mum',
    name: 'Mum',
    speakName: 'Mum',
    pronoun: 'She',
    image: '/images/family-house/char-mum.png',
    accentColor: '#db2777',
    cardBg: '#fdf2f8',
    cardBorder: '#f9a8d4',
    heightRatio: 0.96,
  },
  {
    id: 'brother',
    name: 'Brother',
    speakName: 'Brother',
    pronoun: 'He',
    image: '/images/family-house/char-brother.png',
    accentColor: '#ea580c',
    cardBg: '#fff7ed',
    cardBorder: '#fdba74',
    heightRatio: 0.82,
  },
  {
    id: 'sister',
    name: 'Sister',
    speakName: 'Sister',
    pronoun: 'She',
    image: '/images/family-house/char-sister.png',
    accentColor: '#0284c7',
    cardBg: '#f0f9ff',
    cardBorder: '#7dd3fc',
    heightRatio: 0.8,
  },
  {
    id: 'baby',
    name: 'Baby',
    speakName: 'the baby',
    pronoun: 'Baby',
    image: '/images/family-house/char-baby.png',
    accentColor: '#65a30d',
    cardBg: '#f7fee7',
    cardBorder: '#bef264',
    heightRatio: 0.66,
  },
];

export const MEMBER_BY_ID: Record<FamilyMemberId, FamilyMemberDefinition> =
  FAMILY_MEMBERS.reduce((acc, m) => {
    acc[m.id] = m;
    return acc;
  }, {} as Record<FamilyMemberId, FamilyMemberDefinition>);

export const GAME_MODES: GameModeDefinition[] = [
  {
    id: 'drag',
    title: 'Drag & Drop',
    tag: 'Read & clues',
    icon: '✋',
    accentFrom: '#f97316',
    accentTo: '#fb923c',
    taskCount: 6,
  },
  {
    id: 'hide-seek',
    title: 'Hide & Seek',
    tag: 'Memory game',
    icon: '👀',
    accentFrom: '#8b5cf6',
    accentTo: '#a855f7',
    taskCount: 4,
  },
  {
    id: 'rush',
    title: 'Speed Rush',
    tag: '60s challenge',
    icon: '⚡',
    accentFrom: '#10b981',
    accentTo: '#34d399',
    taskCount: 12,
  },
  {
    id: 'listen',
    title: 'Listen & Find',
    tag: 'Audio game',
    icon: '🎧',
    accentFrom: '#0ea5e9',
    accentTo: '#38bdf8',
    taskCount: 6,
  },
];

export const PRAISE_MESSAGES = [
  'Excellent!',
  'Amazing!',
  'Well done!',
  'Great job!',
  'Super star!',
];

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

let taskSeq = 0;

function makeTaskId(prefix: string): string {
  taskSeq += 1;
  return `${prefix}-${taskSeq}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Mode 1: Drag & Drop — mixes direct commands, buddy placement ("with Grandma"),
 * and short room action clues so every turn feels fresh instead of repeating the same sentence.
 */
export function generateDragRoundTasks(count = 6): HouseTask[] {
  const members = shuffleArray(FAMILY_MEMBERS).slice(0, count);
  const rooms = shuffleArray(ROOMS);
  const tasks: HouseTask[] = [];
  const placed: Array<{ memberId: FamilyMemberId; roomId: RoomId }> = [];

  members.forEach((member, idx) => {
    // Turn 2 & Turn 4: buddy placement referencing an already-placed character!
    if (placed.length > 0 && (idx === 2 || idx === 4)) {
      const buddy = placed[Math.floor(Math.random() * placed.length)];
      const buddyDef = MEMBER_BY_ID[buddy.memberId];
      const text = `Put ${member.speakName} with ${buddyDef.speakName}.`;
      tasks.push({
        id: makeTaskId('drag-buddy'),
        memberId: member.id,
        roomId: buddy.roomId,
        instructionText: text,
        spokenText: text,
        variant: 'buddy',
        clueIcon: '🤝',
      });
      placed.push({ memberId: member.id, roomId: buddy.roomId });
      return;
    }

    const room = rooms[idx % rooms.length];
    // Turn 1 & Turn 5: fun short activity clue!
    if (idx === 1 || idx === 5) {
      const template =
        room.clueTemplates[Math.floor(Math.random() * room.clueTemplates.length)];
      const text = template.replace('{name}', member.name);
      tasks.push({
        id: makeTaskId('drag-clue'),
        memberId: member.id,
        roomId: room.id,
        instructionText: text,
        spokenText: text,
        variant: 'clue',
        clueIcon: room.icon,
      });
      placed.push({ memberId: member.id, roomId: room.id });
      return;
    }

    const text = `Put ${member.speakName} ${room.articlePhrase}.`;
    tasks.push({
      id: makeTaskId('drag-direct'),
      memberId: member.id,
      roomId: room.id,
      instructionText: text,
      spokenText: text,
      variant: 'direct',
    });
    placed.push({ memberId: member.id, roomId: room.id });
  });

  return tasks;
}

/**
 * Mode 2: Hide & Seek — pick unique family members hiding in unique rooms.
 * Students get 3.5 seconds to memorize, then curtains drop and they tap to find each one!
 */
export function generateHideSeekSpots(count: number): HideSpot[] {
  const safeCount = Math.min(Math.max(count, 3), ROOMS.length);
  const members = shuffleArray(FAMILY_MEMBERS).slice(0, safeCount);
  const rooms = shuffleArray(ROOMS).slice(0, safeCount);
  return members.map((m, i) => ({
    memberId: m.id,
    roomId: rooms[i].id,
    found: false,
  }));
}

/**
 * Mode 3: Speed Rush — fast single task generator excluding already-active members
 */
export function generateRushTask(excludedMembers: Set<FamilyMemberId>): HouseTask {
  const available = FAMILY_MEMBERS.filter((m) => !excludedMembers.has(m.id));
  const pool = available.length > 0 ? available : FAMILY_MEMBERS;
  const member = pool[Math.floor(Math.random() * pool.length)];
  const room = ROOMS[Math.floor(Math.random() * ROOMS.length)];
  const useClue = Math.random() < 0.35;

  if (useClue) {
    const template =
      room.clueTemplates[Math.floor(Math.random() * room.clueTemplates.length)];
    const clue = template.replace('{name}', member.name);
    return {
      id: makeTaskId('rush-clue'),
      memberId: member.id,
      roomId: room.id,
      instructionText: clue,
      spokenText: clue,
      variant: 'clue',
      clueIcon: room.icon,
    };
  }

  const text = `${member.name} → ${room.name}`;
  return {
    id: makeTaskId('rush-direct'),
    memberId: member.id,
    roomId: room.id,
    instructionText: text,
    spokenText: `Put ${member.speakName} ${room.articlePhrase}.`,
    variant: 'direct',
    clueIcon: room.icon,
  };
}

/**
 * Mode 4: Listen & Find — alternates between direct commands and short activity clues
 */
export function generateListenRoundTasks(count = 6): HouseTask[] {
  const members = shuffleArray(FAMILY_MEMBERS).slice(0, count);
  const rooms = shuffleArray(ROOMS);
  return members.map((member, idx) => {
    const room = rooms[idx % rooms.length];
    if (idx % 2 === 1) {
      const template =
        room.clueTemplates[Math.floor(Math.random() * room.clueTemplates.length)];
      const clue = template.replace('{name}', member.name);
      return {
        id: makeTaskId('listen-clue'),
        memberId: member.id,
        roomId: room.id,
        instructionText: clue,
        spokenText: clue,
        variant: 'clue',
        clueIcon: room.icon,
      };
    }
    const text = `Put ${member.speakName} ${room.articlePhrase}.`;
    return {
      id: makeTaskId('listen-audio'),
      memberId: member.id,
      roomId: room.id,
      instructionText: text,
      spokenText: text,
      variant: 'audio',
    };
  });
}

// ---------- Synthesized Web Audio SFX & Speech Narration ----------

class FamilyHouseAudioEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.14,
    delay = 0,
    endFreq?: number,
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playPickup() {
    this.playTone(360, 0.1, 'sine', 0.13, 0, 560);
  }

  public playHover() {
    this.playTone(620, 0.045, 'triangle', 0.05, 0, 700);
  }

  public playTick(urgent = false) {
    this.playTone(urgent ? 880 : 520, 0.07, 'triangle', urgent ? 0.11 : 0.06);
  }

  public playPeek() {
    this.playTone(440, 0.12, 'triangle', 0.11, 0, 660);
  }

  public playSuccess() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.24, 'triangle', 0.16, idx * 0.075);
      this.playTone(n * 2, 0.18, 'sine', 0.05, idx * 0.075);
    });
  }

  public playTryAgain() {
    this.playTone(349.23, 0.14, 'sine', 0.11, 0, 311.13);
    this.playTone(293.66, 0.18, 'sine', 0.1, 0.11, 261.63);
  }

  public playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.51];
    const times = [0, 0.09, 0.18, 0.28, 0.42, 0.52, 0.64];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.34, 'triangle', 0.16, times[idx]);
      this.playTone(n * 0.5, 0.28, 'sine', 0.06, times[idx]);
    });
  }

  public stopSpeech() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore speech cancel errors
      }
    }
  }

  public speak(text: string, options?: { slow?: boolean; interrupt?: boolean }) {
    if (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    try {
      const synth = window.speechSynthesis;
      if (options?.interrupt !== false) {
        synth.cancel();
      }
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'en-US';
      utter.rate = options?.slow ? 0.72 : 0.94;
      utter.pitch = 1.08;
      utter.volume = 1;

      const voices = synth.getVoices();
      const preferred =
        voices.find(
          (v) =>
            /en[-_](US|GB|AU)/i.test(v.lang) &&
            /(Samantha|Google US English|Google UK English Female|Karen|Aria|Jenny|Zira|Female)/i.test(
              v.name,
            ),
        ) ||
        voices.find((v) => /en[-_](US|GB)/i.test(v.lang)) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));

      if (preferred) {
        utter.voice = preferred;
      }
      synth.speak(utter);
    } catch {
      // gracefully ignore speech errors on unsupported browsers
    }
  }
}

export const familyHouseAudio = new FamilyHouseAudioEngine();
