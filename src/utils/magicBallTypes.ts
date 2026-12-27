import { getInstantCartoonPng } from './mediaAndPresets';

export type MagicBallPhase =
  | 'LOBBY'
  | 'QUESTION'
  | 'COUNTDOWN'
  | 'REVEAL'
  | 'SCOREBOARD'
  | 'CHAMPION';

export type MagicBallFormat = 'teams' | 'solo';
export type MagicBallOrder = 'random' | 'ordered';
export type MagicBallGameMode = 'guess' | 'quiz' | 'listening';

export interface MagicBallCard {
  id: string;
  word: string;
  media: string;
  clueText?: string;
  questionText?: string;
  questionImage?: string;
  speakText?: string;
  customOptions?: string[];
  optionImages?: string[];
  correctOptionIndex?: number;
  isQuestionCard?: boolean;
  isListeningCard?: boolean;
  audioTranscript?: string;
  audioDurationSec?: number; // capped at 5s max
  ieltsSection?: string;
  ieltsTopic?: string;
}

export interface MagicBallWordCheckItem {
  expected: string;
  typed: string;
  correct: boolean;
}

export interface MagicBallListeningResult {
  typedText: string;
  correctWordsCount: number;
  totalWordsCount: number;
  allCorrect: boolean;
  words: MagicBallWordCheckItem[];
}

export interface MagicBallTopicPreset {
  id: string;
  title: string;
  emoji: string;
  accent: string;
  description: string;
  cards: MagicBallCard[];
}

export interface MagicBallOption {
  id: string;
  label: string;
  image?: string;
}

export interface MagicBallTeamConfig {
  id: string;
  name: string;
  color: string;
  bgClass: string;
  ringClass: string;
  emoji: string;
}

export interface MagicBallSettings {
  matchFormat: MagicBallFormat;
  teamCount: number;
  optionCount: 4 | 6;
  questionOrder: MagicBallOrder;
  maxRounds: number; // 0 = all cards
  roundTimerSec: number; // 0 = untimed (host clicks Show)
  autoAdvanceScoreboard: boolean;
  scoreboardPauseSec: number;
  autoRevealWhenAllAnswered: boolean; // default false so Host clicks "Show"
  gameMode: MagicBallGameMode; // 'guess' for preloaded topics, 'quiz' for structured questions with strict answers
}

export interface MagicBallPlayerPublic {
  id: string;
  name: string;
  avatar: string;
  teamId: string | null;
  score: number;
  correctCount: number;
  answeredCount: number;
  connected: boolean;
  isBot: boolean;
  hasAnsweredCurrentRound: boolean;
  currentChoiceId?: string | null;
  wonLastRound?: boolean;
  lastRoundPoints?: number;
  isFastestLastRound?: boolean;
  lastAnswerCorrect?: boolean;
  lastAnswerMs?: number | null;
  typedAnswer?: string;
  listeningResult?: MagicBallListeningResult | null;
  joinedAt: number;
}

export interface MagicBallTeamStanding {
  id: string;
  name: string;
  color: string;
  emoji: string;
  score: number;
  memberCount: number;
  answeredMemberCount: number;
  isTeamReady: boolean;
  wonLastRound: boolean;
  lastRoundPoints?: number;
  isFastestLastRound?: boolean;
  chosenOptionId?: string | null;
}

export interface MagicBallRoomPublicState {
  roomCode: string;
  title: string;
  phase: MagicBallPhase;
  gameMode: MagicBallGameMode;
  settings: MagicBallSettings;
  roundIndex: number;
  totalRounds: number;
  roundStartedAt: number;
  phaseStartedAt: number;
  phaseEndsAt: number;
  countdownSecondsLeft: number;
  roundTimerSecondsLeft: number;
  scoreboardSecondsLeft: number;
  autoPaused: boolean;
  allUnitsAnswered: boolean;
  roundOptions: MagicBallOption[];
  roundClueText: string;
  roundQuestionText: string;
  roundQuestionImage: string;
  revealedCard: MagicBallCard | null;
  correctOptionId: string | null;
  fastestWinnerId: string | null;
  fastestWinnerName: string | null;
  fastestAnswerMs: number | null;
  hostSpeakText?: string;
  listeningTranscript?: string;
  audioDurationSec?: number;
  audioPlaySeq?: number;
  audioSpeed?: number;
  ieltsSection?: string;
  ieltsTopic?: string;
  players: MagicBallPlayerPublic[];
  teams: MagicBallTeamStanding[];
  answeredUnitsCount: number;
  totalActiveUnitsCount: number;
  roundWinnerIds: string[];
  roundTeamWinnerIds: string[];
  closed: boolean;
  updatedAt: number;
  serverNow: number;
}

export const MAGIC_BALL_TEAMS: MagicBallTeamConfig[] = [
  {
    id: 'red',
    name: 'Team 1',
    color: '#ef4444',
    bgClass: 'from-red-500 to-rose-600',
    ringClass: 'ring-red-400',
    emoji: '🔴',
  },
  {
    id: 'blue',
    name: 'Team 2',
    color: '#3b82f6',
    bgClass: 'from-sky-500 to-blue-600',
    ringClass: 'ring-sky-400',
    emoji: '🔵',
  },
  {
    id: 'gold',
    name: 'Team 3',
    color: '#f59e0b',
    bgClass: 'from-amber-400 to-orange-500',
    ringClass: 'ring-amber-300',
    emoji: '🟡',
  },
  {
    id: 'green',
    name: 'Team 4',
    color: '#10b981',
    bgClass: 'from-emerald-500 to-teal-600',
    ringClass: 'ring-emerald-400',
    emoji: '🟢',
  },
  {
    id: 'purple',
    name: 'Team 5',
    color: '#8b5cf6',
    bgClass: 'from-violet-500 to-purple-600',
    ringClass: 'ring-violet-400',
    emoji: '🟣',
  },
  {
    id: 'pink',
    name: 'Team 6',
    color: '#ec4899',
    bgClass: 'from-pink-500 to-fuchsia-600',
    ringClass: 'ring-pink-400',
    emoji: '🩷',
  },
];

export const MAGIC_BALL_AVATARS = [
  '🐹',
  '🦊',
  '🐱',
  '🐶',
  '🐼',
  '🦁',
  '🐸',
  '🐰',
  '🦄',
  '🦖',
  '🐧',
  '🦉',
];

export const DEFAULT_MAGIC_BALL_SETTINGS: MagicBallSettings = {
  matchFormat: 'teams',
  teamCount: 4,
  optionCount: 4,
  questionOrder: 'random',
  maxRounds: 10,
  roundTimerSec: 0,
  autoAdvanceScoreboard: true,
  scoreboardPauseSec: 5,
  autoRevealWhenAllAnswered: false,
  gameMode: 'guess',
};

export interface MagicBallMysteryOutcome {
  id: string;
  delta: number;
  label: string;
  emoji: string;
  badge: string;
  tone: 'positive' | 'jackpot' | 'negative';
}

export const MAGIC_BALL_MYSTERY_SCORE_OUTCOMES: MagicBallMysteryOutcome[] = [
  { id: 'plus_100_a', delta: 100, label: '+100', emoji: '⭐', badge: 'Magic Star!', tone: 'positive' },
  { id: 'plus_100_b', delta: 100, label: '+100', emoji: '✨', badge: 'Lucky Ball!', tone: 'positive' },
  { id: 'plus_150', delta: 150, label: '+150', emoji: '🌟', badge: 'Super Spark!', tone: 'positive' },
  { id: 'plus_200', delta: 200, label: '+200', emoji: '💎', badge: 'Crystal Bonus!', tone: 'jackpot' },
  { id: 'plus_50', delta: 50, label: '+50', emoji: '🍀', badge: 'Nice Catch!', tone: 'positive' },
  { id: 'plus_250', delta: 250, label: '+250', emoji: '🏆', badge: 'Mega Bonus!', tone: 'jackpot' },
  { id: 'plus_300', delta: 300, label: '+300', emoji: '👑', badge: 'JACKPOT!', tone: 'jackpot' },
  { id: 'minus_50_a', delta: -50, label: '-50', emoji: '💣', badge: 'Sneaky Bomb!', tone: 'negative' },
  { id: 'minus_50_b', delta: -50, label: '-50', emoji: '👻', badge: 'Trickster Ball!', tone: 'negative' },
  { id: 'minus_100', delta: -100, label: '-100', emoji: '💥', badge: 'Oh No! Trap!', tone: 'negative' },
];

export function rollMagicBallMysteryOutcome(): MagicBallMysteryOutcome {
  const pool = MAGIC_BALL_MYSTERY_SCORE_OUTCOMES;
  return pool[Math.floor(Math.random() * pool.length)];
}

function makeCard(
  prefix: string,
  word: string,
  fallbackEmoji: string,
  clueText: string,
  customOptions?: string[],
  preferEmojiOnly = false
): MagicBallCard {
  const autoArt = preferEmojiOnly ? '' : getInstantCartoonPng(word.toLowerCase()) || '';
  return {
    id: `${prefix}_${word.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
    word,
    media: autoArt || fallbackEmoji,
    clueText,
    speakText: word,
    ...(customOptions ? { customOptions } : {}),
  };
}

function buildRockPaperScissorsCards(): MagicBallCard[] {
  const rpsOptions = ['Rock', 'Paper', 'Scissors'];
  const entries: Array<{ word: string; emoji: string; clue: string }> = [
    { word: 'Rock', emoji: '✊', clue: 'Crushes Scissors!' },
    { word: 'Paper', emoji: '✋', clue: 'Covers Rock!' },
    { word: 'Scissors', emoji: '✌️', clue: 'Cuts Paper!' },
  ];
  const deck: MagicBallCard[] = [];
  for (let i = 0; i < 12; i++) {
    const pick = entries[i % 3];
    deck.push({
      id: `rps_round_${i + 1}_${pick.word.toLowerCase()}`,
      word: pick.word,
      media: pick.emoji,
      clueText: 'Guess what is inside: Rock, Paper, or Scissors!',
      speakText: pick.word,
      customOptions: rpsOptions,
    });
  }
  return deck;
}

export const MAGIC_BALL_TOPIC_PRESETS: MagicBallTopicPreset[] = [
  {
    id: 'christmas',
    title: 'Christmas',
    emoji: '🎄',
    accent: 'from-red-500 to-emerald-600',
    description: 'Santa, Snowman, Reindeer & festive holiday vocabulary',
    cards: [
      makeCard('xmas', 'Santa Claus', '🎅', 'Jolly man in a red suit who delivers gifts', undefined, true),
      makeCard('xmas', 'Christmas Tree', '🎄', 'Evergreen tree decorated with lights and ornaments', undefined, true),
      makeCard('xmas', 'Snowman', '⛄', 'Frosty friend built from snowballs with a carrot nose', undefined, true),
      makeCard('xmas', 'Reindeer', '🦌', 'Pulls Santa’s sleigh across the winter sky', undefined, true),
      makeCard('xmas', 'Gift Box', '🎁', 'Wrapped present tied with a shiny ribbon', undefined, true),
      makeCard('xmas', 'Candy Cane', '🍬', 'Red-and-white striped peppermint treat', undefined, true),
      makeCard('xmas', 'Bell', '🔔', 'Rings jingle-jingle on Christmas Eve', undefined, true),
      makeCard('xmas', 'Star', '⭐', 'Shines brightly on top of the Christmas tree', undefined, true),
      makeCard('xmas', 'Gingerbread', '🍪', 'Spiced cookie shaped like a little person', undefined, true),
      makeCard('xmas', 'Sleigh', '🛷', 'Magical flying sled driven by Santa', undefined, true),
      makeCard('xmas', 'Stocking', '🧦', 'Hung by the fireplace to hold small surprises', undefined, true),
      makeCard('xmas', 'Snowflake', '❄️', 'Tiny icy crystal falling from winter clouds', undefined, true),
    ],
  },
  {
    id: 'colors',
    title: 'Colors',
    emoji: '🎨',
    accent: 'from-pink-500 via-amber-400 to-sky-500',
    description: 'Vibrant colors for young learners & ESL warm-ups',
    cards: [
      makeCard('col', 'Red', '🔴', 'The color of apples, strawberries, and fire trucks', undefined, true),
      makeCard('col', 'Blue', '🔵', 'The color of the clear daytime sky and deep ocean', undefined, true),
      makeCard('col', 'Yellow', '🟡', 'The bright color of sunshine, lemons, and bananas', undefined, true),
      makeCard('col', 'Green', '🟢', 'The color of grass, leaves, and frogs', undefined, true),
      makeCard('col', 'Orange', '🟠', 'The color of carrots, pumpkins, and basketballs', undefined, true),
      makeCard('col', 'Purple', '🟣', 'The color of grapes, eggplants, and royal robes', undefined, true),
      makeCard('col', 'Pink', '🩷', 'The color of cotton candy and flamingos', undefined, true),
      makeCard('col', 'Black', '⚫', 'The color of the night sky and panthers', undefined, true),
      makeCard('col', 'White', '⚪', 'The color of fresh snow, milk, and fluffy clouds', undefined, true),
      makeCard('col', 'Brown', '🟤', 'The color of chocolate, tree trunks, and teddy bears', undefined, true),
      makeCard('col', 'Gold', '🌟', 'The shiny color of first-place medals and crowns', undefined, true),
      makeCard('col', 'Silver', '🩶', 'The shiny metallic color of moons and coins', undefined, true),
    ],
  },
  {
    id: 'rock-paper-scissors',
    title: 'Rock Paper Scissors',
    emoji: '✊',
    accent: 'from-amber-500 to-rose-600',
    description: 'Classic classroom Rock, Paper, Scissors mystery ball!',
    cards: buildRockPaperScissorsCards(),
  },
  {
    id: 'vehicles',
    title: 'Vehicles',
    emoji: '🚗',
    accent: 'from-sky-500 to-indigo-600',
    description: 'Cars, rockets, trains, planes & boats',
    cards: [
      makeCard('veh', 'Car', '🚗', 'Four-wheeled family vehicle on the road'),
      makeCard('veh', 'Bus', '🚌', 'Big yellow or city vehicle carrying many passengers'),
      makeCard('veh', 'Train', '🚆', 'Rides fast along steel railroad tracks'),
      makeCard('veh', 'Airplane', '✈️', 'Flies high above the clouds with wings'),
      makeCard('veh', 'Helicopter', '🚁', 'Flies with spinning blades on top'),
      makeCard('veh', 'Rocket', '🚀', 'Blasts astronauts into outer space'),
      makeCard('veh', 'Bicycle', '🚲', 'Two wheels powered by pedaling your feet'),
      makeCard('veh', 'Boat', '⛵', 'Floats on lakes and rivers'),
      makeCard('veh', 'Ship', '🚢', 'Giant vessel that sails across oceans'),
      makeCard('veh', 'Fire Truck', '🚒', 'Red emergency truck with ladders and sirens', undefined, true),
      makeCard('veh', 'Police Car', '🚓', 'Flashing blue-and-red patrol car', undefined, true),
      makeCard('veh', 'Ambulance', '🚑', 'Rushes patients safely to the hospital', undefined, true),
    ],
  },
  {
    id: 'animals',
    title: 'Animals',
    emoji: '🦁',
    accent: 'from-emerald-500 to-teal-600',
    description: 'Wild, farm & ocean animals kids love',
    cards: [
      makeCard('ani', 'Lion', '🦁', 'King of the jungle with a golden mane'),
      makeCard('ani', 'Elephant', '🐘', 'Huge gray animal with a long trunk'),
      makeCard('ani', 'Penguin', '🐧', 'Black-and-white bird that loves icy water'),
      makeCard('ani', 'Dolphin', '🐬', 'Smart ocean jumper that clicks and whistles'),
      makeCard('ani', 'Butterfly', '🦋', 'Insect with colorful fluttering wings'),
      makeCard('ani', 'Tiger', '🐯', 'Orange big cat with bold black stripes'),
      makeCard('ani', 'Giraffe', '🦒', 'Tallest land animal with a very long neck'),
      makeCard('ani', 'Panda', '🐼', 'Black-and-white bear that eats bamboo'),
      makeCard('ani', 'Monkey', '🐵', 'Playful climber that swings in trees'),
      makeCard('ani', 'Owl', '🦉', 'Wise night bird with big round eyes'),
      makeCard('ani', 'Frog', '🐸', 'Green jumper that lives near ponds'),
      makeCard('ani', 'Whale', '🐋', 'Biggest mammal swimming in the sea'),
    ],
  },
  {
    id: 'food-drinks',
    title: 'Food & Drinks',
    emoji: '🍕',
    accent: 'from-orange-500 to-red-500',
    description: 'Tasty meals, snacks & sweet treats',
    cards: [
      makeCard('food', 'Pizza', '🍕', 'Cheesy round slice baked in an oven'),
      makeCard('food', 'Burger', '🍔', 'Juicy patty tucked inside a soft bun'),
      makeCard('food', 'Ice Cream', '🍦', 'Cold sweet scoop served in a cone', undefined, true),
      makeCard('food', 'Cake', '🎂', 'Frosted dessert with birthday candles'),
      makeCard('food', 'Donut', '🍩', 'Sweet ring-shaped pastry with sprinkles'),
      makeCard('food', 'Sushi', '🍣', 'Japanese rice roll wrapped in seaweed'),
      makeCard('food', 'Cookie', '🍪', 'Crunchy baked treat with chocolate chips'),
      makeCard('food', 'Sandwich', '🥪', 'Tasty fillings between two slices of bread'),
      makeCard('food', 'Noodles', '🍜', 'Long slurpy strands in warm soup'),
      makeCard('food', 'French Fries', '🍟', 'Crispy golden potato sticks', undefined, true),
      makeCard('food', 'Popcorn', '🍿', 'Puffed crunchy snack for movie night'),
      makeCard('food', 'Milk', '🥛', 'Cold white dairy drink for strong bones'),
    ],
  },
  {
    id: 'fruits-veggies',
    title: 'Fruits & Veggies',
    emoji: '🍓',
    accent: 'from-lime-500 to-emerald-600',
    description: 'Healthy fruits and crunchy vegetables',
    cards: [
      makeCard('fv', 'Apple', '🍎', 'Crunchy red or green orchard fruit'),
      makeCard('fv', 'Banana', '🍌', 'Sweet yellow fruit you peel to eat'),
      makeCard('fv', 'Strawberry', '🍓', 'Red berry covered in tiny seeds'),
      makeCard('fv', 'Watermelon', '🍉', 'Giant juicy green-and-red summer fruit'),
      makeCard('fv', 'Grapes', '🍇', 'Small sweet purple or green fruit bunch'),
      makeCard('fv', 'Pineapple', '🍍', 'Spiky tropical fruit with sweet yellow inside'),
      makeCard('fv', 'Carrot', '🥕', 'Crunchy orange root loved by rabbits'),
      makeCard('fv', 'Broccoli', '🥦', 'Green vegetable that looks like a tiny tree'),
      makeCard('fv', 'Corn', '🌽', 'Yellow kernels growing on a cob'),
      makeCard('fv', 'Tomato', '🍅', 'Juicy red ingredient in pasta sauce'),
      makeCard('fv', 'Avocado', '🥑', 'Creamy green fruit with a big pit'),
      makeCard('fv', 'Cherry', '🍒', 'Tiny sweet red fruit on a stem'),
    ],
  },
  {
    id: 'sports',
    title: 'Sports',
    emoji: '⚽',
    accent: 'from-blue-500 to-cyan-500',
    description: 'Action sports & Olympic games',
    cards: [
      makeCard('spt', 'Soccer', '⚽', 'Kick the ball into the goal without hands', undefined, true),
      makeCard('spt', 'Basketball', '🏀', 'Dribble and shoot hoops on a court', undefined, true),
      makeCard('spt', 'Tennis', '🎾', 'Hit a fuzzy yellow ball over a net with a racket', undefined, true),
      makeCard('spt', 'Baseball', '⚾', 'Swing a bat and run around four bases', undefined, true),
      makeCard('spt', 'Swimming', '🏊', 'Race through water in a pool', undefined, true),
      makeCard('spt', 'Boxing', '🥊', 'Wear padded gloves inside a ring', undefined, true),
      makeCard('spt', 'Bowling', '🎳', 'Roll a heavy ball to knock down ten pins', undefined, true),
      makeCard('spt', 'Cycling', '🚴', 'Speed racing on two wheels', undefined, true),
      makeCard('spt', 'Skiing', '⛷️', 'Glide down snowy mountain slopes', undefined, true),
      makeCard('spt', 'Volleyball', '🏐', 'Bump, set, and spike over a high net', undefined, true),
      makeCard('spt', 'Golf', '⛳', 'Tap a tiny ball into a distant hole', undefined, true),
      makeCard('spt', 'Karate', '🥋', 'Martial art of kicks, blocks, and belts', undefined, true),
    ],
  },
  {
    id: 'weather-nature',
    title: 'Weather & Nature',
    emoji: '🌈',
    accent: 'from-cyan-500 to-blue-600',
    description: 'Sky, seasons & natural wonders',
    cards: [
      makeCard('wn', 'Rainbow', '🌈', 'Colorful seven-band arc after rain'),
      makeCard('wn', 'Sun', '☀️', 'Bright warm star shining in the daytime sky'),
      makeCard('wn', 'Cloud', '☁️', 'Fluffy white puff floating overhead'),
      makeCard('wn', 'Rain', '🌧️', 'Water droplets falling from gray clouds'),
      makeCard('wn', 'Snow', '❄️', 'Soft white flakes on freezing winter days'),
      makeCard('wn', 'Lightning', '⚡', 'Bright electric flash during a thunderstorm'),
      makeCard('wn', 'Volcano', '🌋', 'Mountain that erupts hot glowing lava'),
      makeCard('wn', 'Mountain', '⛰️', 'Tall rocky peak reaching the clouds'),
      makeCard('wn', 'Ocean', '🌊', 'Vast salty blue water covering Earth'),
      makeCard('wn', 'Moon', '🌙', 'Glows softly in the night sky'),
      makeCard('wn', 'Tornado', '🌪️', 'Fast spinning funnel of strong wind'),
      makeCard('wn', 'Tree', '🌳', 'Tall plant with roots, trunk, and leaves'),
    ],
  },
  {
    id: 'school',
    title: 'School Supplies',
    emoji: '🎒',
    accent: 'from-indigo-500 to-violet-600',
    description: 'Classroom items & study tools',
    cards: [
      makeCard('sch', 'Book', '📘', 'Pages filled with stories and knowledge'),
      makeCard('sch', 'Pencil', '✏️', 'Wooden writing tool with an eraser tip'),
      makeCard('sch', 'Backpack', '🎒', 'Bag you wear on your shoulders to school'),
      makeCard('sch', 'Scissors', '✂️', 'Two sharp blades used to cut paper'),
      makeCard('sch', 'Ruler', '📏', 'Measures straight lines and centimeters'),
      makeCard('sch', 'Crayon', '🖍️', 'Colorful wax stick for drawing'),
      makeCard('sch', 'Globe', '🌍', 'Round spinning map of the whole world'),
      makeCard('sch', 'Clock', '⏰', 'Tells you the hours and minutes'),
      makeCard('sch', 'Calculator', '🧮', 'Helps solve math numbers quickly'),
      makeCard('sch', 'Notebook', '📓', 'Lined pages for writing class notes'),
      makeCard('sch', 'Paint', '🎨', 'Bright colors brushed onto art paper'),
      makeCard('sch', 'Microscope', '🔬', 'Zooms in on tiny invisible science cells'),
    ],
  },
  {
    id: 'jobs',
    title: 'Jobs & Heroes',
    emoji: '👨‍🚒',
    accent: 'from-amber-500 to-orange-600',
    description: 'Community helpers & dream careers',
    cards: [
      makeCard('job', 'Doctor', '👩‍⚕️', 'Helps sick people feel healthy again', undefined, true),
      makeCard('job', 'Firefighter', '👨‍🚒', 'Puts out fires and rescues people', undefined, true),
      makeCard('job', 'Police Officer', '👮', 'Keeps neighborhoods safe and orderly', undefined, true),
      makeCard('job', 'Astronaut', '👩‍🚀', 'Explores space and walks on the Moon', undefined, true),
      makeCard('job', 'Chef', '👨‍🍳', 'Cooks delicious meals in a kitchen', undefined, true),
      makeCard('job', 'Teacher', '👩‍🏫', 'Helps students learn new skills every day', undefined, true),
      makeCard('job', 'Pilot', '👨‍✈️', 'Flies airplanes across the sky', undefined, true),
      makeCard('job', 'Farmer', '👩‍🌾', 'Grows fresh food and cares for farm animals', undefined, true),
      makeCard('job', 'Artist', '👩‍🎨', 'Creates paintings, drawings, and sculptures', undefined, true),
      makeCard('job', 'Scientist', '👩‍🔬', 'Runs experiments and makes discoveries', undefined, true),
      makeCard('job', 'Musician', '🎸', 'Plays instruments and composes songs', undefined, true),
      makeCard('job', 'Builder', '👷', 'Constructs houses, bridges, and towers', undefined, true),
    ],
  },
  {
    id: 'halloween-fantasy',
    title: 'Fantasy & Magic',
    emoji: '🐉',
    accent: 'from-purple-600 to-fuchsia-600',
    description: 'Dragons, castles, wizards & mythical treasures',
    cards: [
      makeCard('fan', 'Dragon', '🐉', 'Winged mythical beast that breathes fire'),
      makeCard('fan', 'Castle', '🏰', 'Stone fortress with tall towers'),
      makeCard('fan', 'Wizard', '🧙', 'Casts magical spells with a wand', undefined, true),
      makeCard('fan', 'Unicorn', '🦄', 'Magical white horse with a spiral horn', undefined, true),
      makeCard('fan', 'Crown', '👑', 'Jeweled golden hat worn by royalty', undefined, true),
      makeCard('fan', 'Ghost', '👻', 'Spooky floating white spirit that says Boo!', undefined, true),
      makeCard('fan', 'Pumpkin', '🎃', 'Carved orange Halloween lantern', undefined, true),
      makeCard('fan', 'Treasure', '💎', 'Sparkling gems hidden in a secret chest', undefined, true),
      makeCard('fan', 'Fairy', '🧚', 'Tiny magical helper with shimmering wings', undefined, true),
      makeCard('fan', 'Pirate', '🏴‍☠️', 'Sails the high seas hunting for gold', undefined, true),
      makeCard('fan', 'Robot', '🤖', 'Futuristic metal helper powered by gears', undefined, true),
      makeCard('fan', 'Alien', '👽', 'Friendly visitor from a distant galaxy', undefined, true),
    ],
  },
];

export const STARTER_MAGIC_BALL_CARDS: MagicBallCard[] = MAGIC_BALL_TOPIC_PRESETS[0].cards;

function splitEmbeddedMedia(raw: unknown): { text: string; media: string } {
  if (typeof raw !== 'string') return { text: '', media: '' };
  const trimmed = raw.trim();
  if (!trimmed) return { text: '', media: '' };
  if (trimmed.includes('|||')) {
    const parts = trimmed.split('|||').map((p) => p.trim()).filter(Boolean);
    let text = '';
    let media = '';
    for (const part of parts) {
      if (
        part.startsWith('http://') ||
        part.startsWith('https://') ||
        part.startsWith('data:image') ||
        part.startsWith('/assets/') ||
        part.startsWith('/images/')
      ) {
        media = part;
      } else if (!text) {
        text = part;
      }
    }
    return { text, media };
  }
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:image') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/images/')
  ) {
    return { text: '', media: trimmed };
  }
  return { text: trimmed, media: '' };
}

export function hasCustomLoadedDeck(initialGame: any): boolean {
  if (!initialGame || typeof initialGame !== 'object') return false;
  return Boolean(
    (Array.isArray(initialGame.customQuestions) && initialGame.customQuestions.length >= 1) ||
      (Array.isArray(initialGame.questions) && initialGame.questions.length >= 1) ||
      (Array.isArray(initialGame.cards) && initialGame.cards.length >= 2)
  );
}

export function isMagicBallQuizDeck(cards: MagicBallCard[]): boolean {
  if (!Array.isArray(cards) || cards.length === 0) return false;
  return cards.some((c) => Boolean(c?.isQuestionCard));
}

export function isMagicBallListeningDeck(cards: MagicBallCard[]): boolean {
  if (!Array.isArray(cards) || cards.length === 0) return false;
  return cards.some((c) => Boolean(c?.isListeningCard));
}

const UK_US_SPELLING_MAP: Record<string, string> = {
  colour: 'color',
  colours: 'colors',
  coloured: 'colored',
  colouring: 'coloring',
  colourful: 'colorful',
  favourite: 'favorite',
  favourites: 'favorites',
  centre: 'center',
  centres: 'centers',
  harbour: 'harbor',
  harbours: 'harbors',
  neighbourhood: 'neighborhood',
  neighbourhoods: 'neighborhoods',
  practise: 'practice',
  practises: 'practices',
  practised: 'practiced',
  practising: 'practicing',
  realise: 'realize',
  realises: 'realizes',
  realised: 'realized',
  organise: 'organize',
  organised: 'organized',
  artefact: 'artifact',
  artefacts: 'artifacts',
  woollen: 'woolen',
  programme: 'program',
  programmes: 'programs',
  theatre: 'theater',
  theatres: 'theaters',
  travelled: 'traveled',
  travelling: 'traveling',
  cancelled: 'canceled',
  towards: 'toward',
  grey: 'gray',
  cheque: 'check',
  catalogue: 'catalog',
  dialogue: 'dialog',
  metre: 'meter',
  metres: 'meters',
  kilometre: 'kilometer',
  kilometres: 'kilometers',
  litre: 'liter',
  litres: 'liters',
  mum: 'mom',
  mums: 'moms',
  checkup: 'checkup',
  oclock: 'oclock',
};

function normalizeDictationWord(raw: string): string {
  const cleaned = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]/g, '');
  return UK_US_SPELLING_MAP[cleaned] || cleaned;
}

function tokenizeDictationText(raw: string): string[] {
  return String(raw || '')
    .trim()
    .replace(/([a-zA-Z0-9])-([a-zA-Z0-9])/g, '$1 $2')
    .split(/\s+/)
    .map((w) => w.replace(/^[.,!?;:"()[\]—–-]+|[.,!?;:"()[\]—–-]+$/g, ''))
    .filter(Boolean);
}

/**
 * Word-by-word LCS alignment grading for Cambridge Listening dictation.
 * Awards +1 point per correctly matched word without cascading penalties when a word is skipped,
 * while fairly accepting UK/US spelling variants, contractions, accents, and hyphen spacing.
 */
export function scoreDictationWords(
  typedRaw: string,
  expectedRaw: string
): MagicBallListeningResult {
  const expectedDisplay = tokenizeDictationText(expectedRaw);
  const typedDisplay = tokenizeDictationText(typedRaw);

  const expNorm = expectedDisplay.map(normalizeDictationWord);
  const typNorm = typedDisplay.map(normalizeDictationWord);

  const m = expNorm.length;
  const n = typNorm.length;

  // LCS DP table
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (expNorm[i] && expNorm[i] === typNorm[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const matchedExpected = new Array<boolean>(m).fill(false);
  const matchedTypedForExpected = new Array<string>(m).fill('');
  let i = 0;
  let j = 0;
  let firstUnmatchedStart = 0;
  while (i < m && j < n) {
    if (expNorm[i] && expNorm[i] === typNorm[j]) {
      matchedExpected[i] = true;
      matchedTypedForExpected[i] = typedDisplay[j];
      i++;
      j++;
      firstUnmatchedStart = j;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      if (!matchedTypedForExpected[i] && j < n && dp[i + 1][j] === dp[i][j + 1]) {
        matchedTypedForExpected[i] = typedDisplay[j] || '';
      }
      i++;
    } else {
      j++;
    }
  }
  // Keep reference clean without lint warning
  void firstUnmatchedStart;

  const words: MagicBallWordCheckItem[] = expectedDisplay.map((expWord, idx) => ({
    expected: expWord,
    typed: matchedTypedForExpected[idx] || '',
    correct: matchedExpected[idx],
  }));

  const correctWordsCount = matchedExpected.filter(Boolean).length;
  const totalWordsCount = expectedDisplay.length;

  return {
    typedText: String(typedRaw || '').trim(),
    correctWordsCount,
    totalWordsCount,
    allCorrect: totalWordsCount > 0 && correctWordsCount === totalWordsCount,
    words,
  };
}

export function isStudioGameMultipleChoice(game: any): boolean {
  if (!game || typeof game !== 'object') return false;
  const rawQs =
    Array.isArray(game.customQuestions) && game.customQuestions.length > 0
      ? game.customQuestions
      : Array.isArray(game.questions) && game.questions.length > 0
      ? game.questions
      : [];
  if (rawQs.length === 0) return false;
  return rawQs.some(
    (q: any) =>
      q &&
      ((Array.isArray(q.options) && q.options.length >= 2) ||
        (Array.isArray(q.answers) && q.answers.length >= 2))
  );
}

export function magicBallCardsToStudioQuestions(cards: MagicBallCard[]): Array<{
  id: string;
  text: string;
  question: string;
  image: string;
  options: string[];
  optionImages: string[];
  answerIndex: number;
  correctAnswerText: string;
}> {
  return (Array.isArray(cards) ? cards : []).map((c, idx) => {
    const cleanOptions =
      Array.isArray(c.customOptions) && c.customOptions.length >= 2
        ? c.customOptions.map((o) => String(o || '').trim()).filter(Boolean)
        : [c.word || `Answer ${idx + 1}`, 'Option B', 'Option C', 'Option D'];
    let ansIdx =
      typeof c.correctOptionIndex === 'number' &&
      c.correctOptionIndex >= 0 &&
      c.correctOptionIndex < cleanOptions.length
        ? c.correctOptionIndex
        : cleanOptions.findIndex(
            (o) => o.toLowerCase() === String(c.word || '').trim().toLowerCase()
          );
    if (ansIdx < 0) ansIdx = 0;
    const correctWord = cleanOptions[ansIdx] || c.word || `Answer ${idx + 1}`;
    const qText = (c.questionText || c.clueText || `Question ${idx + 1}`).trim();
    const qImage = (c.questionImage || c.media || '').trim();
    return {
      id: c.id || `mb_q_${idx + 1}`,
      text: qText,
      question: qText,
      image: qImage,
      options: cleanOptions,
      optionImages: Array.isArray(c.optionImages) ? c.optionImages : [],
      answerIndex: ansIdx,
      correctAnswerText: correctWord,
    };
  });
}

export function adaptStudioGameToMagicBallCards(initialGame: any): MagicBallCard[] {
  if (!initialGame || typeof initialGame !== 'object') {
    return STARTER_MAGIC_BALL_CARDS;
  }

  const out: MagicBallCard[] = [];

  const rawQs =
    Array.isArray(initialGame.customQuestions) && initialGame.customQuestions.length > 0
      ? initialGame.customQuestions
      : Array.isArray(initialGame.questions) && initialGame.questions.length > 0
      ? initialGame.questions
      : [];

  const hasMultipleChoiceQs = rawQs.some(
    (q: any) =>
      q &&
      ((Array.isArray(q.options) && q.options.length >= 2) ||
        (Array.isArray(q.answers) && q.answers.length >= 2))
  );

  // Prefer structured multiple-choice questions first so ANY multiple-choice game
  // from My Games / Community runs in strict Question Mode ('quiz').
  if (rawQs.length > 0 && hasMultipleChoiceQs) {
    rawQs.forEach((q: any, idx: number) => {
      if (!q || typeof q !== 'object') return;
      const promptParsed = splitEmbeddedMedia(q.text || q.question || q.frontText || '');
      const rawOptionList: any[] = Array.isArray(q.options) && q.options.length > 0
        ? q.options
        : Array.isArray(q.answers)
        ? q.answers
        : [];

      const rawOptions: string[] = [];
      const extractedOptImages: string[] = [];
      let objCorrectIdx = -1;

      rawOptionList.forEach((o: any, oIdx: number) => {
        if (typeof o === 'object' && o && o.isCorrect && objCorrectIdx < 0) {
          objCorrectIdx = rawOptions.length;
        }
        const rawStr = typeof o === 'string' ? o : o?.text || o?.label || o?.image || o?.imageUrl || '';
        const parsed = splitEmbeddedMedia(rawStr);
        const optText = (parsed.text || rawStr || '').trim();
        const optImg =
          (typeof o === 'object' && o ? o.image || o.imageUrl || '' : '') ||
          (Array.isArray(q.optionImages) ? q.optionImages[oIdx] || '' : '') ||
          parsed.media ||
          '';
        if (optText || optImg) {
          rawOptions.push(optText || `Choice ${rawOptions.length + 1}`);
          extractedOptImages.push(String(optImg || '').trim());
        }
      });

      let ansIdx =
        typeof q.answerIndex === 'number'
          ? q.answerIndex
          : typeof q.correctIndex === 'number'
          ? q.correctIndex
          : typeof q.correct === 'number'
          ? q.correct
          : objCorrectIdx >= 0
          ? objCorrectIdx
          : 0;

      if (
        (typeof q.answerIndex !== 'number' &&
          typeof q.correctIndex !== 'number' &&
          typeof q.correct !== 'number' &&
          objCorrectIdx < 0) &&
        (q.correctAnswerText || q.correctAnswer || q.answer)
      ) {
        const expected = String(q.correctAnswerText || q.correctAnswer || q.answer)
          .trim()
          .toLowerCase();
        const found = rawOptions.findIndex((o) => o.toLowerCase() === expected);
        if (found >= 0) ansIdx = found;
      }

      const safeAnsIdx = ansIdx >= 0 && ansIdx < rawOptions.length ? ansIdx : 0;
      const correctWord = (
        rawOptions[safeAnsIdx] ||
        q.correctAnswerText ||
        q.correctAnswer ||
        q.answer ||
        q.word ||
        promptParsed.text ||
        `Answer ${idx + 1}`
      ).trim();

      const questionImage = String(
        q.image ||
          q.imageUrl ||
          q.mediaUrl ||
          q.gifUrl ||
          q.frontMedia ||
          promptParsed.media ||
          ''
      ).trim();

      const revealMedia = (
        extractedOptImages[safeAnsIdx] ||
        questionImage ||
        (correctWord ? getInstantCartoonPng(correctWord.toLowerCase()) || '' : '')
      ).trim();

      const questionText = (
        promptParsed.text ||
        (questionImage ? 'Choose the correct answer!' : `Question ${idx + 1}`)
      ).trim();

      out.push({
        id: String(q.id || `mb_q_${idx + 1}`),
        word: correctWord,
        media: revealMedia,
        clueText: questionText,
        questionText,
        questionImage,
        speakText: questionText,
        customOptions: rawOptions.length >= 2 ? rawOptions : undefined,
        optionImages: extractedOptImages.some(Boolean) ? extractedOptImages : undefined,
        correctOptionIndex: rawOptions.length >= 2 ? safeAnsIdx : undefined,
        isQuestionCard: rawOptions.length >= 2,
      });
    });
  }

  if (out.length === 0 && Array.isArray(initialGame.cards) && initialGame.cards.length > 0) {
    initialGame.cards.forEach((c: any, idx: number) => {
      if (!c) return;
      const front = splitEmbeddedMedia(c.frontText ?? c.front ?? c.text ?? '');
      const back = splitEmbeddedMedia(c.backText ?? c.back ?? c.answer ?? '');
      const word = (front.text || back.text || c.word || `Card ${idx + 1}`).trim();
      const existingMedia =
        (c.frontMedia || c.backMedia || c.image || c.imageUrl || front.media || back.media || '').trim();
      const autoCartoon = !existingMedia && word ? getInstantCartoonPng(word.toLowerCase()) || '' : '';
      const clueText =
        back.text && back.text.toLowerCase() !== word.toLowerCase() ? back.text : '';
      if (word) {
        out.push({
          id: String(c.id || `mb_card_${idx + 1}`),
          word,
          media: existingMedia || autoCartoon,
          clueText,
          speakText: word,
          isQuestionCard: false,
        });
      }
    });
  }

  if (out.length === 0 && rawQs.length > 0) {
    rawQs.forEach((q: any, idx: number) => {
      if (!q || typeof q !== 'object') return;
      const promptParsed = splitEmbeddedMedia(q.text || q.question || q.frontText || '');
      const correctWord = String(
        q.correctAnswerText || q.correctAnswer || q.answer || q.backText || promptParsed.text || `Card ${idx + 1}`
      ).trim();
      const existingMedia = String(
        q.image || q.imageUrl || q.frontMedia || q.backMedia || promptParsed.media || ''
      ).trim();
      const autoCartoon =
        !existingMedia && correctWord ? getInstantCartoonPng(correctWord.toLowerCase()) || '' : '';
      const clueText =
        promptParsed.text && promptParsed.text.toLowerCase() !== correctWord.toLowerCase()
          ? promptParsed.text
          : '';
      out.push({
        id: String(q.id || `mb_q_${idx + 1}`),
        word: correctWord,
        media: existingMedia || autoCartoon,
        clueText,
        speakText: correctWord,
        isQuestionCard: false,
      });
    });
  }

  if (out.length >= 1 && out.some((c) => c.isQuestionCard)) {
    return out;
  }
  return out.length >= 2 ? out : STARTER_MAGIC_BALL_CARDS;
}
