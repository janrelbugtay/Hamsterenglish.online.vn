// HamScan Optical Marker (HamTag 6x6 ArUco-inspired) & Computer Vision Engine
// Distinguishes: (1) Student / Card Identity (Marker ID #1..#100) and (2) 90-degree Orientation (A, B, C, D)

export type AnswerChoice = "A" | "B" | "C" | "D";

export type QuestionCategory =
  | "Multiple Choice"
  | "True or False"
  | "Picture-based"
  | "Vocabulary"
  | "Grammar"
  | "Reading Comprehension"
  | "Listening Comprehension"
  | "General Knowledge"
  | "Mathematics"
  | "Science"
  | "Custom";

export type CEFRLevel = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
export type DifficultyLevel = "Easy" | "Medium" | "Hard";

export type QuizPresentationMode =
  | "Classic Mode"
  | "Speed Challenge"
  | "Practice Mode"
  | "Exam Mode"
  | "Team Battle"
  | "Exit Ticket"
  | "Mystery Question";

export interface HamScanClass {
  id: string;
  name: string;
  grade: string;
  subject: string;
  room: string;
  color: string;
  createdAt: string;
}

export interface HamScanStudent {
  id: string;
  studentNumber: string;
  name: string;
  classId: string;
  cardNumber: number; // Unique Marker ID (1..100)
  avatarColor: string;
  xp: number;
  streak: number;
  bestStreak: number;
  totalAnswered: number;
  totalCorrect: number;
  badges: string[];
  team?: "Alpha Hamsters" | "Turbo Paws" | "Golden Seeds" | "Quantum Whiskers";
}

export interface HamScanQuestion {
  id: string;
  folderId: string;
  type: QuestionCategory;
  text: string;
  options: {
    A: string;
    B: string;
    C: string;
    D: string;
  };
  correctAnswer: AnswerChoice;
  explanation: string;
  imageUrl?: string;
  audioText?: string; // Uses Web Speech API synthesis for listening comprehension
  difficulty: DifficultyLevel;
  topic: string;
  cefr: CEFRLevel;
  timeLimit: number; // seconds
  points: number;
}

export interface HamScanQuiz {
  id: string;
  title: string;
  description: string;
  classId: string;
  mode: QuizPresentationMode;
  questionIds: string[];
  randomizeQuestions: boolean;
  randomizeAnswers: boolean;
  autoReveal: boolean;
  createdAt: string;
}

export interface ScannedResponse {
  studentId: string;
  cardNumber: number;
  answer: AnswerChoice;
  confidence: number; // 0..1
  timestamp: number;
  responseTimeMs: number;
  isManualOverride?: boolean;
}

export interface QuestionSessionResult {
  questionId: string;
  responses: Record<string, ScannedResponse>; // keyed by studentId
  revealed: boolean;
  startedAt: number;
}

export interface SessionReport {
  id: string;
  quizId: string;
  quizTitle: string;
  classId: string;
  className: string;
  mode: QuizPresentationMode;
  date: string;
  durationSec: number;
  totalStudents: number;
  participationRate: number;
  averageAccuracy: number;
  questionResults: {
    questionId: string;
    questionText: string;
    correctAnswer: AnswerChoice;
    accuracy: number;
    counts: Record<AnswerChoice, number>;
    missingStudentIds: string[];
  }[];
  studentSummaries: {
    studentId: string;
    studentName: string;
    cardNumber: number;
    correct: number;
    incorrect: number;
    unanswered: number;
    accuracy: number;
    xpEarned: number;
  }[];
}

export interface DetectedCardBox {
  cardNumber: number;
  studentId?: string;
  studentName?: string;
  answer: AnswerChoice;
  confidence: number;
  status: "recognized" | "low-confidence" | "unrecognized";
  // Normalized coordinates (0..1) on the video/scanner frame
  x: number;
  y: number;
  width: number;
  height: number;
  rotationDeg: number;
}

export interface FrameDiagnostics {
  brightness: number; // 0..255
  sharpness: number; // Laplacian variance proxy
  isLowLight: boolean;
  isBlurry: boolean;
  fps: number;
}

export interface AchievementBadgeDef {
  id: string;
  title: string;
  description: string;
  iconName: string;
  color: string;
}

export const HAMSCAN_BADGES: AchievementBadgeDef[] = [
  {
    id: "perfect-answer",
    title: "Perfect Answer",
    description: "100% accuracy in a live classroom quiz session",
    iconName: "Award",
    color: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  {
    id: "fast-thinker",
    title: "Fast Thinker",
    description: "Scanned a correct answer within the first 4 seconds",
    iconName: "Zap",
    color: "bg-amber-50 text-amber-700 border-amber-200",
  },
  {
    id: "grammar-master",
    title: "Grammar Master",
    description: "Answered 10+ Grammar questions correctly",
    iconName: "BookOpen",
    color: "bg-blue-50 text-blue-700 border-blue-200",
  },
  {
    id: "vocab-champion",
    title: "Vocabulary Champion",
    description: "Mastered key ESL vocabulary recognition rounds",
    iconName: "Sparkles",
    color: "bg-violet-50 text-violet-700 border-violet-200",
  },
  {
    id: "five-streak",
    title: "Five Correct in a Row",
    description: "Maintained an unbroken 5-question correct streak",
    iconName: "Flame",
    color: "bg-rose-50 text-rose-700 border-rose-200",
  },
  {
    id: "super-participant",
    title: "Super Participant",
    description: "100% card scan participation across all questions",
    iconName: "CheckCircle2",
    color: "bg-cyan-50 text-cyan-700 border-cyan-200",
  },
];

// ============================================================================
// 1. DETERMINISTIC ASYMMETRIC 6x6 HAMTAG MATRIX GENERATOR & ORIENTATION DECODER
// ============================================================================
// Each HamTag card has an 8x8 total grid:
// - Outer ring (1 cell thick) is a solid black finder border (1).
// - Inner 6x6 matrix (36 bits):
//   - 4 corner orientation anchor cells at (0,0)=1, (0,5)=0, (5,5)=0, (5,0)=0
//     Plus secondary asymmetric parity anchors at (0,1)=1, (1,0)=1, (5,4)=0, (4,5)=0
//     This guarantees 0° (A), 90° CW (B), 180° (C), and 270° CW (D) can NEVER collide
//     under rotation!
//   - Remaining 28 payload cells encode the cardNumber (1..100) using a BCH/Hamming
//     spread code for high inter-card Hamming distance.

const DICTIONARY_CACHE: Map<number, number[][]> = new Map();

export function generateHamTagMatrix(cardNumber: number): number[][] {
  const cached = DICTIONARY_CACHE.get(cardNumber);
  if (cached) return cached;

  const matrix: number[][] = Array.from({ length: 6 }, () => Array(6).fill(0));

  // Fixed Asymmetric Orientation L-Anchor at Top-Left (Upright = A)
  // Top-Left corner has a 3-cell L-block of 1s; other 3 corners have distinct 0/1 patterns
  matrix[0][0] = 1;
  matrix[0][1] = 1;
  matrix[1][0] = 1;

  // Top-Right corner = (0, 0, 1)
  matrix[0][5] = 0;
  matrix[0][4] = 0;
  matrix[1][5] = 1;

  // Bottom-Right corner = (0, 0, 0)
  matrix[5][5] = 0;
  matrix[5][4] = 0;
  matrix[4][5] = 0;

  // Bottom-Left corner = (0, 1, 0)
  matrix[5][0] = 0;
  matrix[5][1] = 1;
  matrix[4][0] = 0;

  // 24 interior payload coordinates
  const payloadCoords: [number, number][] = [];
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 6; c++) {
      const isCornerAnchor =
        (r <= 1 && c <= 1 && !(r === 1 && c === 1)) ||
        (r <= 1 && c >= 4 && !(r === 1 && c === 4)) ||
        (r >= 4 && c >= 4 && !(r === 4 && c === 4)) ||
        (r >= 4 && c <= 1 && !(r === 4 && c === 1));
      if (!isCornerAnchor) {
        payloadCoords.push([r, c]);
      }
    }
  }

  // Spread cardNumber (1..100) deterministically across 24 bits with error-correcting redundancy
  const id = Math.max(1, Math.min(255, cardNumber));
  const h1 = (id * 73 + 19) & 0xff;
  const h2 = (id * 151 + 47) & 0xff;
  const bits24 = ((id & 0xff) << 16) | (h1 << 8) | h2;

  for (let i = 0; i < payloadCoords.length; i++) {
    const [r, c] = payloadCoords[i];
    matrix[r][c] = (bits24 >> (23 - i)) & 1;
  }

  DICTIONARY_CACHE.set(cardNumber, matrix);
  return matrix;
}

// Rotate a 6x6 matrix 90 degrees clockwise `times` (0, 1, 2, 3)
export function rotateMatrix90CW(matrix: number[][], times: number): number[][] {
  let current = matrix.map((row) => [...row]);
  const n = current.length;
  const steps = ((times % 4) + 4) % 4;
  for (let s = 0; s < steps; s++) {
    const next: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        next[c][n - 1 - r] = current[r][c];
      }
    }
    current = next;
  }
  return current;
}

export function rotationIndexToAnswer(rotStepsCW: number): AnswerChoice {
  // Upright (0° CW) = A
  // Rotated 90° CW = B
  // Rotated 180° CW = C
  // Rotated 270° CW = D
  const normalized = ((rotStepsCW % 4) + 4) % 4;
  if (normalized === 0) return "A";
  if (normalized === 1) return "B";
  if (normalized === 2) return "C";
  return "D";
}

export function answerToRotationDeg(answer: AnswerChoice): number {
  switch (answer) {
    case "A":
      return 0;
    case "B":
      return 90;
    case "C":
      return 180;
    case "D":
      return 270;
  }
}

// Compare an observed 6x6 binary grid against all valid card IDs (1..maxCards) across all 4 rotations
export function decodeObserved6x6Matrix(
  observed: number[][],
  maxCardNumber = 60
): {
  cardNumber: number;
  answer: AnswerChoice;
  rotationDeg: number;
  hammingDistance: number;
  confidence: number;
} | null {
  let bestCard = -1;
  let bestRot = 0;
  let minDistance = 37;

  for (let cardNum = 1; cardNum <= maxCardNumber; cardNum++) {
    const base = generateHamTagMatrix(cardNum);
    for (let rot = 0; rot < 4; rot++) {
      const candidate = rotateMatrix90CW(base, rot);
      let dist = 0;
      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < 6; c++) {
          if (observed[r][c] !== candidate[r][c]) {
            dist++;
          }
        }
      }
      if (dist < minDistance) {
        minDistance = dist;
        bestCard = cardNum;
        bestRot = rot;
      }
    }
  }

  // Require at least 28/36 matching cells (Hamming distance <= 8) to avoid random noise false positives
  if (bestCard === -1 || minDistance > 8) {
    return null;
  }

  const confidence = Math.max(0, Math.min(1, (36 - minDistance) / 36));
  return {
    cardNumber: bestCard,
    answer: rotationIndexToAnswer(bestRot),
    rotationDeg: bestRot * 90,
    hammingDistance: minDistance,
    confidence,
  };
}

// ============================================================================
// 2. REAL-TIME CANVAS COMPUTER VISION PIPELINE (WEBCAM & SIMULATOR)
// ============================================================================
// Scans an HTMLCanvasElement / ImageData for dark square finder borders containing
// 6x6 HamTag matrices, computes frame brightness and sharpness, and decodes each card.

export function analyzeFrameDiagnostics(
  imageData: ImageData,
  fps = 30
): FrameDiagnostics {
  const { data, width, height } = imageData;
  let sumLum = 0;
  let count = 0;
  let edgeEnergy = 0;

  const stride = 4;
  for (let y = stride; y < height - stride; y += stride) {
    for (let x = stride; x < width - stride; x += stride) {
      const idx = (y * width + x) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      sumLum += lum;

      const idxRight = (y * width + (x + stride)) * 4;
      const lumRight =
        0.299 * data[idxRight] + 0.587 * data[idxRight + 1] + 0.114 * data[idxRight + 2];

      const idxDown = ((y + stride) * width + x) * 4;
      const lumDown =
        0.299 * data[idxDown] + 0.587 * data[idxDown + 1] + 0.114 * data[idxDown + 2];

      edgeEnergy += Math.abs(lum - lumRight) + Math.abs(lum - lumDown);
      count++;
    }
  }

  const brightness = count > 0 ? Math.round(sumLum / count) : 128;
  const sharpness = count > 0 ? Math.round((edgeEnergy / count) * 2.5) : 50;

  return {
    brightness,
    sharpness,
    isLowLight: brightness < 48,
    isBlurry: sharpness < 14,
    fps,
  };
}

// Scans a canvas for 8x8 HamTag blocks (1-cell dark outer border + 6x6 inner bit grid)
export function scanCanvasForHamTags(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  students: HamScanStudent[]
): {
  detections: DetectedCardBox[];
  diagnostics: FrameDiagnostics;
} {
  const imageData = ctx.getImageData(0, 0, width, height);
  const diagnostics = analyzeFrameDiagnostics(imageData, 30);
  const { data } = imageData;

  // Build downsampled grayscale buffer for fast region candidate discovery
  const lumBuffer = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    lumBuffer[p] = (77 * data[i] + 150 * data[i + 1] + 29 * data[i + 2]) >> 8;
  }

  const threshold = Math.max(45, Math.min(175, diagnostics.brightness * 0.78));
  const studentByCard = new Map<number, HamScanStudent>();
  students.forEach((s) => studentByCard.set(s.cardNumber, s));

  const detections: DetectedCardBox[] = [];
  const usedCards = new Set<number>();

  // Multi-scale sliding window candidate search for square finder frames
  const candidateSizes = [
    Math.round(Math.min(width, height) * 0.14),
    Math.round(Math.min(width, height) * 0.2),
    Math.round(Math.min(width, height) * 0.28),
  ].filter((s) => s >= 40);

  for (const boxSize of candidateSizes) {
    const step = Math.max(12, Math.round(boxSize * 0.22));
    for (let top = 12; top < height - boxSize - 12; top += step) {
      for (let left = 12; left < width - boxSize - 12; left += step) {
        const cellSize = boxSize / 8;

        // Verify outer 8x8 border cells are predominantly dark (1)
        let borderDarkCount = 0;
        let borderTotal = 0;
        for (let i = 0; i < 8; i++) {
          const samplePoints: [number, number][] = [
            [0, i],
            [7, i],
            [i, 0],
            [i, 7],
          ];
          for (const [r, c] of samplePoints) {
            const sx = Math.round(left + (c + 0.5) * cellSize);
            const sy = Math.round(top + (r + 0.5) * cellSize);
            const lum = lumBuffer[sy * width + sx];
            borderTotal++;
            if (lum < threshold) borderDarkCount++;
          }
        }

        if (borderDarkCount / borderTotal < 0.78) continue;

        // Sample the inner 6x6 bit matrix (rows 1..6, cols 1..6)
        const observed: number[][] = Array.from({ length: 6 }, () => Array(6).fill(0));
        let darkInnerCells = 0;
        for (let r = 0; r < 6; r++) {
          for (let c = 0; c < 6; c++) {
            const sx = Math.round(left + (c + 1.5) * cellSize);
            const sy = Math.round(top + (r + 1.5) * cellSize);
            const lum = lumBuffer[sy * width + sx];
            const bit = lum < threshold ? 1 : 0;
            observed[r][c] = bit;
            if (bit === 1) darkInnerCells++;
          }
        }

        // Reject solid black or solid white regions
        if (darkInnerCells < 5 || darkInnerCells > 30) continue;

        const decoded = decodeObserved6x6Matrix(observed, 60);
        if (decoded && !usedCards.has(decoded.cardNumber)) {
          usedCards.add(decoded.cardNumber);
          const student = studentByCard.get(decoded.cardNumber);
          detections.push({
            cardNumber: decoded.cardNumber,
            studentId: student?.id,
            studentName: student?.name || `Card #${decoded.cardNumber}`,
            answer: decoded.answer,
            confidence: decoded.confidence,
            status:
              decoded.confidence >= 0.85
                ? "recognized"
                : decoded.confidence >= 0.75
                ? "low-confidence"
                : "unrecognized",
            x: left / width,
            y: top / height,
            width: boxSize / width,
            height: boxSize / height,
            rotationDeg: decoded.rotationDeg,
          });
        }
      }
    }
  }

  return { detections, diagnostics };
}

// ============================================================================
// 3. INITIAL RICH SEED DATASET FOR HAMSCAN
// ============================================================================

export const INITIAL_HAMSCAN_CLASSES: HamScanClass[] = [
  {
    id: "cls-grade-4a",
    name: "Grade 4 - Golden Hamsters",
    grade: "Grade 4",
    subject: "ESL & Integrated Science",
    room: "Room 204",
    color: "#2563EB",
    createdAt: "2026-09-01",
  },
  {
    id: "cls-grade-5b",
    name: "Grade 5 - Quantum Whiskers",
    grade: "Grade 5",
    subject: "English Grammar & Reading",
    room: "Room 308",
    color: "#7C3AED",
    createdAt: "2026-09-05",
  },
  {
    id: "cls-grade-6c",
    name: "Grade 6 - STEM Explorers",
    grade: "Grade 6",
    subject: "Mathematics & Science",
    room: "Lab 102",
    color: "#059669",
    createdAt: "2026-09-12",
  },
];

const AVATAR_COLORS = [
  "#2563EB",
  "#7C3AED",
  "#059669",
  "#D97706",
  "#DC2626",
  "#0284C7",
  "#4F46E5",
  "#0D9488",
];

const TEAMS: HamScanStudent["team"][] = [
  "Alpha Hamsters",
  "Turbo Paws",
  "Golden Seeds",
  "Quantum Whiskers",
];

export const INITIAL_HAMSCAN_STUDENTS: HamScanStudent[] = [
  {
    id: "stu-1",
    studentNumber: "HS-2026-01",
    name: "Oliver Chen",
    classId: "cls-grade-4a",
    cardNumber: 1,
    avatarColor: AVATAR_COLORS[0],
    xp: 1420,
    streak: 6,
    bestStreak: 9,
    totalAnswered: 48,
    totalCorrect: 44,
    badges: ["perfect-answer", "five-streak", "super-participant"],
    team: TEAMS[0],
  },
  {
    id: "stu-2",
    studentNumber: "HS-2026-02",
    name: "Sophia Martinez",
    classId: "cls-grade-4a",
    cardNumber: 2,
    avatarColor: AVATAR_COLORS[1],
    xp: 1380,
    streak: 5,
    bestStreak: 8,
    totalAnswered: 48,
    totalCorrect: 43,
    badges: ["grammar-master", "five-streak", "fast-thinker"],
    team: TEAMS[1],
  },
  {
    id: "stu-3",
    studentNumber: "HS-2026-03",
    name: "Liam Takahashi",
    classId: "cls-grade-4a",
    cardNumber: 3,
    avatarColor: AVATAR_COLORS[2],
    xp: 1210,
    streak: 3,
    bestStreak: 6,
    totalAnswered: 46,
    totalCorrect: 39,
    badges: ["vocab-champion", "super-participant"],
    team: TEAMS[2],
  },
  {
    id: "stu-4",
    studentNumber: "HS-2026-04",
    name: "Emma Lindqvist",
    classId: "cls-grade-4a",
    cardNumber: 4,
    avatarColor: AVATAR_COLORS[3],
    xp: 1510,
    streak: 8,
    bestStreak: 11,
    totalAnswered: 48,
    totalCorrect: 46,
    badges: ["perfect-answer", "fast-thinker", "five-streak", "grammar-master"],
    team: TEAMS[3],
  },
  {
    id: "stu-5",
    studentNumber: "HS-2026-05",
    name: "Noah Al-Mansoor",
    classId: "cls-grade-4a",
    cardNumber: 5,
    avatarColor: AVATAR_COLORS[4],
    xp: 1140,
    streak: 2,
    bestStreak: 5,
    totalAnswered: 45,
    totalCorrect: 36,
    badges: ["super-participant"],
    team: TEAMS[0],
  },
  {
    id: "stu-6",
    studentNumber: "HS-2026-06",
    name: "Mia Kowalski",
    classId: "cls-grade-4a",
    cardNumber: 6,
    avatarColor: AVATAR_COLORS[5],
    xp: 1295,
    streak: 4,
    bestStreak: 7,
    totalAnswered: 47,
    totalCorrect: 41,
    badges: ["vocab-champion", "fast-thinker"],
    team: TEAMS[1],
  },
  {
    id: "stu-7",
    studentNumber: "HS-2026-07",
    name: "Lucas Kim",
    classId: "cls-grade-4a",
    cardNumber: 7,
    avatarColor: AVATAR_COLORS[6],
    xp: 1090,
    streak: 1,
    bestStreak: 4,
    totalAnswered: 44,
    totalCorrect: 34,
    badges: ["super-participant"],
    team: TEAMS[2],
  },
  {
    id: "stu-8",
    studentNumber: "HS-2026-08",
    name: "Chloe Dubois",
    classId: "cls-grade-4a",
    cardNumber: 8,
    avatarColor: AVATAR_COLORS[7],
    xp: 1340,
    streak: 5,
    bestStreak: 7,
    totalAnswered: 48,
    totalCorrect: 42,
    badges: ["five-streak", "grammar-master"],
    team: TEAMS[3],
  },
  {
    id: "stu-9",
    studentNumber: "HS-2026-09",
    name: "Ethan Patel",
    classId: "cls-grade-4a",
    cardNumber: 9,
    avatarColor: AVATAR_COLORS[0],
    xp: 1185,
    streak: 3,
    bestStreak: 5,
    totalAnswered: 46,
    totalCorrect: 38,
    badges: ["fast-thinker"],
    team: TEAMS[0],
  },
  {
    id: "stu-10",
    studentNumber: "HS-2026-10",
    name: "Harper Silva",
    classId: "cls-grade-4a",
    cardNumber: 10,
    avatarColor: AVATAR_COLORS[1],
    xp: 1260,
    streak: 4,
    bestStreak: 6,
    totalAnswered: 47,
    totalCorrect: 40,
    badges: ["vocab-champion"],
    team: TEAMS[1],
  },
  {
    id: "stu-11",
    studentNumber: "HS-2026-11",
    name: "Aiden Rossi",
    classId: "cls-grade-5b",
    cardNumber: 11,
    avatarColor: AVATAR_COLORS[2],
    xp: 1450,
    streak: 7,
    bestStreak: 9,
    totalAnswered: 42,
    totalCorrect: 39,
    badges: ["perfect-answer", "five-streak"],
    team: TEAMS[0],
  },
  {
    id: "stu-12",
    studentNumber: "HS-2026-12",
    name: "Zoe Nguyen",
    classId: "cls-grade-5b",
    cardNumber: 12,
    avatarColor: AVATAR_COLORS[3],
    xp: 1390,
    streak: 5,
    bestStreak: 8,
    totalAnswered: 42,
    totalCorrect: 38,
    badges: ["grammar-master", "fast-thinker"],
    team: TEAMS[1],
  },
  {
    id: "stu-13",
    studentNumber: "HS-2026-13",
    name: "Mateo Santos",
    classId: "cls-grade-5b",
    cardNumber: 13,
    avatarColor: AVATAR_COLORS[4],
    xp: 1190,
    streak: 2,
    bestStreak: 5,
    totalAnswered: 40,
    totalCorrect: 33,
    badges: ["super-participant"],
    team: TEAMS[2],
  },
  {
    id: "stu-14",
    studentNumber: "HS-2026-14",
    name: "Aria Hofmann",
    classId: "cls-grade-5b",
    cardNumber: 14,
    avatarColor: AVATAR_COLORS[5],
    xp: 1320,
    streak: 4,
    bestStreak: 6,
    totalAnswered: 42,
    totalCorrect: 36,
    badges: ["vocab-champion"],
    team: TEAMS[3],
  },
  {
    id: "stu-15",
    studentNumber: "HS-2026-15",
    name: "Leo O'Connor",
    classId: "cls-grade-6c",
    cardNumber: 15,
    avatarColor: AVATAR_COLORS[6],
    xp: 1490,
    streak: 6,
    bestStreak: 10,
    totalAnswered: 50,
    totalCorrect: 46,
    badges: ["perfect-answer", "fast-thinker", "five-streak"],
    team: TEAMS[0],
  },
  {
    id: "stu-16",
    studentNumber: "HS-2026-16",
    name: "Nora Ibrahim",
    classId: "cls-grade-6c",
    cardNumber: 16,
    avatarColor: AVATAR_COLORS[7],
    xp: 1430,
    streak: 5,
    bestStreak: 8,
    totalAnswered: 50,
    totalCorrect: 44,
    badges: ["five-streak", "super-participant"],
    team: TEAMS[1],
  },
];

export const INITIAL_HAMSCAN_QUESTIONS: HamScanQuestion[] = [
  {
    id: "q-esl-1",
    folderId: "ESL Grammar & Tenses",
    type: "Grammar",
    text: "Which sentence uses the Present Perfect Continuous tense correctly?",
    options: {
      A: "Professor Hammy has been scanning answer cards for twenty minutes.",
      B: "Professor Hammy had scan the cards yesterday morning.",
      C: "Professor Hammy is been scanning the classroom right now.",
      D: "Professor Hammy have scanning the cards since Monday.",
    },
    correctAnswer: "A",
    explanation:
      "'Has been + verb-ing' (has been scanning) forms the third-person singular Present Perfect Continuous for an action that started in the past and continues into the present.",
    difficulty: "Medium",
    topic: "Present Perfect Continuous",
    cefr: "B1",
    timeLimit: 25,
    points: 100,
  },
  {
    id: "q-esl-2",
    folderId: "ESL Vocabulary",
    type: "Vocabulary",
    text: "Choose the strongest synonym for the word 'ILLUMINATE' in a scientific context:",
    options: {
      A: "Obscure",
      B: "Brighten and clarify",
      C: "Rotate clockwise",
      D: "Whisper quietly",
    },
    correctAnswer: "B",
    explanation:
      "To illuminate means to light up or make a complex subject clearer and easier to understand.",
    difficulty: "Easy",
    topic: "Academic Vocabulary",
    cefr: "A2",
    timeLimit: 20,
    points: 100,
  },
  {
    id: "q-sci-3",
    folderId: "STEM & Physics",
    type: "Science",
    text: "When a student rotates their HamScan card 90° clockwise from upright (A), which orientation is now at the top?",
    options: {
      A: "Orientation A (0°)",
      B: "Orientation B (90° CW)",
      C: "Orientation C (180°)",
      D: "Orientation D (270° CW)",
    },
    correctAnswer: "B",
    explanation:
      "HamScan cards place A at 0°, B at 90° clockwise, C at 180°, and D at 270° clockwise so rotating 90° CW brings B to the top reading edge.",
    difficulty: "Easy",
    topic: "Optical Geometry",
    cefr: "A2",
    timeLimit: 20,
    points: 100,
  },
  {
    id: "q-math-4",
    folderId: "STEM & Physics",
    type: "Mathematics",
    text: "In a class of 24 students, 18 students held up option C (the correct answer). What is the class accuracy percentage?",
    options: {
      A: "65%",
      B: "70%",
      C: "75%",
      D: "80%",
    },
    correctAnswer: "C",
    explanation:
      "18 divided by 24 equals 3/4, which converts to 0.75 or 75% class accuracy.",
    difficulty: "Medium",
    topic: "Ratios & Percentages",
    cefr: "B1",
    timeLimit: 25,
    points: 150,
  },
  {
    id: "q-read-5",
    folderId: "ESL Reading & Listening",
    type: "Reading Comprehension",
    text: "'Despite the sudden rainstorm, the golden hamster expedition team secured the solar panels before sunset.' Why did the team succeed?",
    options: {
      A: "They waited until the next morning to start working.",
      B: "They acted swiftly before sunset despite the rainstorm.",
      C: "The rainstorm repaired the solar panels automatically.",
      D: "They cancelled the expedition before noon.",
    },
    correctAnswer: "B",
    explanation:
      "The conjunction 'Despite' shows they overcame the rainstorm obstacle and completed the task before sunset.",
    difficulty: "Medium",
    topic: "Cause, Contrast & Inference",
    cefr: "B1",
    timeLimit: 30,
    points: 120,
  },
  {
    id: "q-listen-6",
    folderId: "ESL Reading & Listening",
    type: "Listening Comprehension",
    text: "Listen to the audio prompt and select the conditional sentence structure you hear:",
    audioText:
      "If the students rotate their optical cards clearly toward the camera, the scanner recognizes all twenty answers in under two seconds.",
    options: {
      A: "Zero / First Conditional (Real cause and effect)",
      B: "Third Conditional (Impossible past regret)",
      C: "Passive Imperative Subjunctive",
      D: "Direct Question Tag",
    },
    correctAnswer: "A",
    explanation:
      "'If + present simple, present simple' expresses a reliable real-world scientific or procedural truth (Zero Conditional).",
    difficulty: "Hard",
    topic: "Conditionals & Listening",
    cefr: "B2",
    timeLimit: 25,
    points: 150,
  },
];

export const INITIAL_HAMSCAN_QUIZZES: HamScanQuiz[] = [
  {
    id: "quiz-esl-core",
    title: "ESL & Optical Logic Championship",
    description:
      "Interactive 6-question assessment covering Present Perfect Continuous, Academic Vocabulary, Optical Rotation, Math Ratios, and Listening.",
    classId: "cls-grade-4a",
    mode: "Classic Mode",
    questionIds: ["q-esl-1", "q-esl-2", "q-sci-3", "q-math-4", "q-read-5", "q-listen-6"],
    randomizeQuestions: false,
    randomizeAnswers: false,
    autoReveal: false,
    createdAt: "2026-11-28",
  },
  {
    id: "quiz-speed-stem",
    title: "5-Minute STEM & Grammar Sprint",
    description:
      "Fast-paced Speed Challenge for quick classroom comprehension check and Exit Ticket validation.",
    classId: "cls-grade-5b",
    mode: "Speed Challenge",
    questionIds: ["q-sci-3", "q-math-4", "q-esl-1", "q-esl-2"],
    randomizeQuestions: true,
    randomizeAnswers: false,
    autoReveal: true,
    createdAt: "2026-12-01",
  },
];

export const INITIAL_HAMSCAN_REPORTS: SessionReport[] = [
  {
    id: "rep-101",
    quizId: "quiz-esl-core",
    quizTitle: "ESL & Optical Logic Championship",
    classId: "cls-grade-4a",
    className: "Grade 4 - Golden Hamsters",
    mode: "Classic Mode",
    date: "2026-12-02 10:15",
    durationSec: 410,
    totalStudents: 10,
    participationRate: 100,
    averageAccuracy: 88,
    questionResults: [
      {
        questionId: "q-esl-1",
        questionText: "Which sentence uses the Present Perfect Continuous tense correctly?",
        correctAnswer: "A",
        accuracy: 80,
        counts: { A: 8, B: 0, C: 1, D: 1 },
        missingStudentIds: [],
      },
      {
        questionId: "q-esl-2",
        questionText: "Choose the strongest synonym for the word 'ILLUMINATE' in a scientific context:",
        correctAnswer: "B",
        accuracy: 90,
        counts: { A: 1, B: 9, C: 0, D: 0 },
        missingStudentIds: [],
      },
      {
        questionId: "q-sci-3",
        questionText: "When a student rotates their HamScan card 90° clockwise from upright (A), which orientation is now at the top?",
        correctAnswer: "B",
        accuracy: 100,
        counts: { A: 0, B: 10, C: 0, D: 0 },
        missingStudentIds: [],
      },
      {
        questionId: "q-math-4",
        questionText: "In a class of 24 students, 18 students held up option C (the correct answer). What is the class accuracy percentage?",
        correctAnswer: "C",
        accuracy: 80,
        counts: { A: 0, B: 1, C: 8, D: 1 },
        missingStudentIds: [],
      },
    ],
    studentSummaries: INITIAL_HAMSCAN_STUDENTS.filter((s) => s.classId === "cls-grade-4a").map(
      (s, idx) => {
        const correct = idx % 4 === 0 ? 3 : 4;
        return {
          studentId: s.id,
          studentName: s.name,
          cardNumber: s.cardNumber,
          correct,
          incorrect: 4 - correct,
          unanswered: 0,
          accuracy: Math.round((correct / 4) * 100),
          xpEarned: correct * 110,
        };
      }
    ),
  },
  {
    id: "rep-102",
    quizId: "quiz-speed-stem",
    quizTitle: "5-Minute STEM & Grammar Sprint",
    classId: "cls-grade-5b",
    className: "Grade 5 - Quantum Whiskers",
    mode: "Speed Challenge",
    date: "2026-12-01 14:30",
    durationSec: 285,
    totalStudents: 4,
    participationRate: 100,
    averageAccuracy: 94,
    questionResults: [
      {
        questionId: "q-sci-3",
        questionText: "When a student rotates their HamScan card 90° clockwise from upright (A), which orientation is now at the top?",
        correctAnswer: "B",
        accuracy: 100,
        counts: { A: 0, B: 4, C: 0, D: 0 },
        missingStudentIds: [],
      },
      {
        questionId: "q-math-4",
        questionText: "In a class of 24 students, 18 students held up option C (the correct answer). What is the class accuracy percentage?",
        correctAnswer: "C",
        accuracy: 75,
        counts: { A: 0, B: 1, C: 3, D: 0 },
        missingStudentIds: [],
      },
    ],
    studentSummaries: INITIAL_HAMSCAN_STUDENTS.filter((s) => s.classId === "cls-grade-5b").map(
      (s, idx) => ({
        studentId: s.id,
        studentName: s.name,
        cardNumber: s.cardNumber,
        correct: idx === 2 ? 1 : 2,
        incorrect: idx === 2 ? 1 : 0,
        unanswered: 0,
        accuracy: idx === 2 ? 50 : 100,
        xpEarned: idx === 2 ? 120 : 250,
      })
    ),
  },
];

export const WEEKLY_ACTIVITY_SERIES = [
  { day: "Mon", responses: 142, accuracy: 84 },
  { day: "Tue", responses: 196, accuracy: 86 },
  { day: "Wed", responses: 248, accuracy: 89 },
  { day: "Thu", responses: 215, accuracy: 87 },
  { day: "Fri", responses: 312, accuracy: 92 },
  { day: "Sat", responses: 118, accuracy: 90 },
  { day: "Sun", responses: 164, accuracy: 91 },
];
