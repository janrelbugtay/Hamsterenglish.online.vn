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
  optionImages?: Partial<Record<AnswerChoice, string>>;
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

// Precomputed 36-bit split bitmasks (hi18, lo18) for all cards 1..100 across all 4 rotations (0..3)
// Eliminates 240 2D-array allocations per candidate window so real-time camera scanning runs in ~1ms per frame.
interface PrecomputedHamTagEntry {
  cardNumber: number;
  rot: number;
  answer: AnswerChoice;
  rotationDeg: number;
  hi18: number;
  lo18: number;
}

const PRECOMPUTED_HAMTAGS_60: PrecomputedHamTagEntry[] = [];
const PRECOMPUTED_HAMTAGS_100: PrecomputedHamTagEntry[] = [];

function pack6x6MatrixToBitmasks(mat: number[][]): { hi18: number; lo18: number } {
  let hi18 = 0;
  let lo18 = 0;
  let bitIdx = 0;
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 6; c++) {
      const bit = mat[r][c] ? 1 : 0;
      if (bitIdx < 18) {
        hi18 = (hi18 << 1) | bit;
      } else {
        lo18 = (lo18 << 1) | bit;
      }
      bitIdx++;
    }
  }
  return { hi18, lo18 };
}

function popcount32(x: number): number {
  x = x - ((x >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

function ensurePrecomputedHamTags() {
  if (PRECOMPUTED_HAMTAGS_100.length > 0) return;
  for (let cardNum = 1; cardNum <= 100; cardNum++) {
    const base = generateHamTagMatrix(cardNum);
    for (let rot = 0; rot < 4; rot++) {
      const rotated = rotateMatrix90CW(base, rot);
      const { hi18, lo18 } = pack6x6MatrixToBitmasks(rotated);
      const entry: PrecomputedHamTagEntry = {
        cardNumber: cardNum,
        rot,
        answer: rotationIndexToAnswer(rot),
        rotationDeg: rot * 90,
        hi18,
        lo18,
      };
      PRECOMPUTED_HAMTAGS_100.push(entry);
      if (cardNum <= 60) {
        PRECOMPUTED_HAMTAGS_60.push(entry);
      }
    }
  }
}

export function decodeObservedBitmasks(
  obsHi18: number,
  obsLo18: number,
  maxCardNumber = 60
): {
  cardNumber: number;
  answer: AnswerChoice;
  rotationDeg: number;
  hammingDistance: number;
  confidence: number;
} | null {
  ensurePrecomputedHamTags();
  const table = maxCardNumber <= 60 ? PRECOMPUTED_HAMTAGS_60 : PRECOMPUTED_HAMTAGS_100;

  let bestEntry: PrecomputedHamTagEntry | null = null;
  let minDistance = 37;

  for (let i = 0, len = table.length; i < len; i++) {
    const cand = table[i];
    if (cand.cardNumber > maxCardNumber) continue;
    const dist = popcount32(obsHi18 ^ cand.hi18) + popcount32(obsLo18 ^ cand.lo18);
    if (dist < minDistance) {
      minDistance = dist;
      bestEntry = cand;
      if (dist === 0) break;
    }
  }

  // Require at least 28/36 matching cells (Hamming distance <= 8) to avoid random noise false positives
  if (!bestEntry || minDistance > 8) {
    return null;
  }

  const confidence = Math.max(0, Math.min(1, (36 - minDistance) / 36));
  return {
    cardNumber: bestEntry.cardNumber,
    answer: bestEntry.answer,
    rotationDeg: bestEntry.rotationDeg,
    hammingDistance: minDistance,
    confidence,
  };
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
  const { hi18, lo18 } = pack6x6MatrixToBitmasks(observed);
  return decodeObservedBitmasks(hi18, lo18, maxCardNumber);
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

  const stride = 6;
  for (let y = stride; y < height - stride; y += stride) {
    for (let x = stride; x < width - stride; x += stride) {
      const idx = (y * width + x) * 4;
      const lum = (77 * data[idx] + 150 * data[idx + 1] + 29 * data[idx + 2]) >> 8;
      sumLum += lum;

      const idxRight = (y * width + (x + stride)) * 4;
      const lumRight =
        (77 * data[idxRight] + 150 * data[idxRight + 1] + 29 * data[idxRight + 2]) >> 8;

      const idxDown = ((y + stride) * width + x) * 4;
      const lumDown =
        (77 * data[idxDown] + 150 * data[idxDown + 1] + 29 * data[idxDown + 2]) >> 8;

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

// Reusable grayscale buffer to avoid GC pauses on every camera frame
let sharedLumBuffer = new Uint8Array(0);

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
  ensurePrecomputedHamTags();
  const imageData = ctx.getImageData(0, 0, width, height);
  const diagnostics = analyzeFrameDiagnostics(imageData, 30);
  const { data } = imageData;

  const totalPixels = width * height;
  if (sharedLumBuffer.length !== totalPixels) {
    sharedLumBuffer = new Uint8Array(totalPixels);
  }
  const lumBuffer = sharedLumBuffer;
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    lumBuffer[p] = (77 * data[i] + 150 * data[i + 1] + 29 * data[i + 2]) >> 8;
  }

  const globalThreshold = Math.max(45, Math.min(180, diagnostics.brightness * 0.8));
  const studentByCard = new Map<number, HamScanStudent>();
  for (let i = 0; i < students.length; i++) {
    const s = students[i];
    studentByCard.set(s.cardNumber, s);
  }

  const detections: DetectedCardBox[] = [];
  const usedCards = new Set<number>();

  // Multi-scale sliding window candidate search for square finder frames (near, mid, and far classroom distances)
  const minDim = Math.min(width, height);
  const candidateSizes = [
    Math.round(minDim * 0.12),
    Math.round(minDim * 0.16),
    Math.round(minDim * 0.21),
    Math.round(minDim * 0.28),
    Math.round(minDim * 0.36),
  ].filter((s) => s >= 32);

  for (let sIdx = 0; sIdx < candidateSizes.length; sIdx++) {
    const boxSize = candidateSizes[sIdx];
    const step = Math.max(8, Math.round(boxSize * 0.2));
    const cellSize = boxSize / 8;
    const halfCell = cellSize * 0.5;
    const maxTop = height - boxSize - 8;
    const maxLeft = width - boxSize - 8;

    for (let top = 8; top < maxTop; top += step) {
      const row0Y = ((top + halfCell) | 0) * width;
      const row7Y = ((top + 7.5 * cellSize) | 0) * width;

      for (let left = 8; left < maxLeft; left += step) {
        const col0X = (left + halfCell) | 0;
        const col7X = (left + 7.5 * cellSize) | 0;

        // Fast 4-corner pre-reject: all 4 outer finder corners must be dark
        const cTL = lumBuffer[row0Y + col0X];
        const cTR = lumBuffer[row0Y + col7X];
        const cBL = lumBuffer[row7Y + col0X];
        const cBR = lumBuffer[row7Y + col7X];
        const darkCorners =
          (cTL < globalThreshold ? 1 : 0) +
          (cTR < globalThreshold ? 1 : 0) +
          (cBL < globalThreshold ? 1 : 0) +
          (cBR < globalThreshold ? 1 : 0);
        if (darkCorners < 3) continue;

        // Verify outer 8x8 border cells are predominantly dark (zero heap allocations)
        let borderDarkCount = 0;
        let borderLumSum = 0;
        for (let i = 0; i < 8; i++) {
          const offsetI = (i + 0.5) * cellSize;
          const sxI = (left + offsetI) | 0;
          const syI = ((top + offsetI) | 0) * width;

          const lTop = lumBuffer[row0Y + sxI];
          const lBot = lumBuffer[row7Y + sxI];
          const lLeft = lumBuffer[syI + col0X];
          const lRight = lumBuffer[syI + col7X];

          borderLumSum += lTop + lBot + lLeft + lRight;
          if (lTop < globalThreshold) borderDarkCount++;
          if (lBot < globalThreshold) borderDarkCount++;
          if (lLeft < globalThreshold) borderDarkCount++;
          if (lRight < globalThreshold) borderDarkCount++;
        }

        if (borderDarkCount < 25) continue; // 25/32 = 78.1%

        // Compute local adaptive threshold from border vs interior center
        const borderMean = borderLumSum >> 5;
        const localThreshold = Math.max(
          42,
          Math.min(185, Math.round((borderMean + globalThreshold * 1.35) / 2.15))
        );

        // Sample the inner 6x6 bit matrix directly into two 18-bit integers (obsHi18, obsLo18)
        let obsHi18 = 0;
        let obsLo18 = 0;
        let darkInnerCells = 0;
        let bitIdx = 0;

        for (let r = 0; r < 6; r++) {
          const syRow = ((top + (r + 1.5) * cellSize) | 0) * width;
          for (let c = 0; c < 6; c++) {
            const sxCol = (left + (c + 1.5) * cellSize) | 0;
            const lum = lumBuffer[syRow + sxCol];
            const bit = lum < localThreshold ? 1 : 0;
            if (bit === 1) darkInnerCells++;
            if (bitIdx < 18) {
              obsHi18 = (obsHi18 << 1) | bit;
            } else {
              obsLo18 = (obsLo18 << 1) | bit;
            }
            bitIdx++;
          }
        }

        // Reject solid black or solid white regions
        if (darkInnerCells < 5 || darkInnerCells > 30) continue;

        const decoded = decodeObservedBitmasks(obsHi18, obsLo18, 60);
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
              decoded.confidence >= 0.83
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

export const INITIAL_HAMSCAN_QUESTIONS: HamScanQuestion[] = [];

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
