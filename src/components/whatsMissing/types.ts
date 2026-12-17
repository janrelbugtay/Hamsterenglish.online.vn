import { FlashcardPlayMode, NormalizedFlashcard } from '../flashcardGames/flashcardGameUtils';

export type WhatsMissingThemeId = 'london' | 'cyber' | 'jungle' | 'space' | 'classroom';

export type WhatsMissingPhase =
  | 'MEMORIZE'
  | 'FLIP_BACK'
  | 'SHUFFLING'
  | 'ANSWERING'
  | 'FEEDBACK'
  | 'RESULTS';

export interface WhatsMissingTeam {
  idx: number;
  id: string;
  name: string;
  score: number;
  avatarId: number;
}

export type WhatsMissingDisplayMode = 'both' | 'pictures' | 'words';

export interface WhatsMissingSettings {
  cardsPerRound: number;
  memorizeSeconds: number;
  totalRounds: number;
  pointsPerCorrect: number;
  displayMode: WhatsMissingDisplayMode;
}

export const WHATS_MISSING_COLORS = {
  mainBg: '#24105B',
  secondaryBg: '#101B58',
  team1: '#087BFF',
  team2: '#E91E91',
  primaryAccent: '#FFC400',
  timerOrange: '#FFB000',
  cardBg: '#FFFFFF',
  cardBorder: '#54BFFF',
  text: '#FFFFFF',
  secondaryText: '#CBD5FF',
} as const;

export const WHATS_MISSING_THEME_OPTIONS: Array<{
  id: WhatsMissingThemeId;
  label: string;
}> = [
  { id: 'london', label: 'London Sunset' },
  { id: 'cyber', label: 'Cyber Neon' },
  { id: 'jungle', label: 'Jungle Safari' },
  { id: 'space', label: 'Space Odyssey' },
  { id: 'classroom', label: 'Chalkboard' },
];

export interface WhatsMissingStageProps {
  cards: NormalizedFlashcard[];
  fullDeckCards?: NormalizedFlashcard[];
  initialTotalRounds?: number;
  topic: string;
  teams: WhatsMissingTeam[];
  activeTeamIndex: number;
  theme: WhatsMissingThemeId;
  themeStageNode: React.ReactNode;
  soundEnabled: boolean;
  soundVolume: number;
  onChangeTheme: (theme: WhatsMissingThemeId) => void;
  onSelectTeam: (index: number) => void;
  onAwardTeam: (teamIndex: number, points: number, label?: string) => void;
  onNextTurn: () => void;
  onResetScores: () => void;
  onBackToLobby: () => void;
  onSwitchMode: (mode: FlashcardPlayMode) => void;
  onSpeakText: (text: string, rate?: number) => void;
  onChangeSoundVolume: (vol: number) => void;
  onToggleSoundMute: () => void;
  onTriggerConfetti: (mode: 'match' | 'win') => void;
  forceShowResults?: boolean;
  onClearForceResults?: () => void;
}
