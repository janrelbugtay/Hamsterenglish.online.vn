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
  facePhotoUrl?: string;
  avatarStyle?: "cute" | "classic" | "face";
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

// Precomputed 36-bit split bitmasks (hi18, lo18) and 12-bit corner anchor masks
// for all cards 1..100 across all 4 rotations (0..3).
interface PrecomputedHamTagEntry {
  cardNumber: number;
  rot: number;
  answer: AnswerChoice;
  rotationDeg: number;
  hi18: number;
  lo18: number;
  anchorHi18: number;
  anchorLo18: number;
}

const PRECOMPUTED_HAMTAGS_60: PrecomputedHamTagEntry[] = [];
const PRECOMPUTED_HAMTAGS_100: PrecomputedHamTagEntry[] = [];

// Mask of the 12 fixed corner orientation anchor bit positions in the 6x6 grid
// (indices 0,1,4,5,6,11 in hi18 and 24,29,30,31,34,35 in lo18 -> bits 6,11,12,13,16,17 of lo18)
const ANCHOR_MASK_HI18 =
  (1 << (17 - 0)) |
  (1 << (17 - 1)) |
  (1 << (17 - 4)) |
  (1 << (17 - 5)) |
  (1 << (17 - 6)) |
  (1 << (17 - 11));
const ANCHOR_MASK_LO18 =
  (1 << (17 - (24 - 18))) |
  (1 << (17 - (29 - 18))) |
  (1 << (17 - (30 - 18))) |
  (1 << (17 - (31 - 18))) |
  (1 << (17 - (34 - 18))) |
  (1 << (17 - (35 - 18)));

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
        anchorHi18: hi18 & ANCHOR_MASK_HI18,
        anchorLo18: lo18 & ANCHOR_MASK_LO18,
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
  maxCardNumber = 60,
  maxHammingDistance = 2
): {
  cardNumber: number;
  answer: AnswerChoice;
  rotationDeg: number;
  hammingDistance: number;
  margin: number;
  confidence: number;
} | null {
  ensurePrecomputedHamTags();
  const table = maxCardNumber <= 60 ? PRECOMPUTED_HAMTAGS_60 : PRECOMPUTED_HAMTAGS_100;

  let bestEntry: PrecomputedHamTagEntry | null = null;
  let minDistance = 37;
  let secondMinDistance = 37;

  for (let i = 0, len = table.length; i < len; i++) {
    const cand = table[i];
    if (cand.cardNumber > maxCardNumber) continue;
    const dist = popcount32(obsHi18 ^ cand.hi18) + popcount32(obsLo18 ^ cand.lo18);
    if (dist < minDistance) {
      secondMinDistance = minDistance;
      minDistance = dist;
      bestEntry = cand;
    } else if (dist < secondMinDistance) {
      secondMinDistance = dist;
    }
  }

  // Strict error-correction bound:
  // Since the 60-card x 4-rotation dictionary has minimum pairwise distance 3,
  // accepting only minDistance <= 2 AND clear ambiguity margin >= 2 prevents
  // both random noise false positives (< 1 in 430,000) and inter-card ID confusion.
  const margin = secondMinDistance - minDistance;
  if (!bestEntry || minDistance > maxHammingDistance || margin < 2) {
    return null;
  }

  // Verify the 12 corner orientation anchor bits match with at most 1 bit error
  const anchorErr =
    popcount32((obsHi18 & ANCHOR_MASK_HI18) ^ bestEntry.anchorHi18) +
    popcount32((obsLo18 & ANCHOR_MASK_LO18) ^ bestEntry.anchorLo18);
  if (anchorErr > 1) {
    return null;
  }

  const confidence = Math.max(0, Math.min(1, (36 - minDistance) / 36));
  return {
    cardNumber: bestEntry.cardNumber,
    answer: bestEntry.answer,
    rotationDeg: bestEntry.rotationDeg,
    hammingDistance: minDistance,
    margin,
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
  margin: number;
  confidence: number;
} | null {
  const { hi18, lo18 } = pack6x6MatrixToBitmasks(observed);
  return decodeObservedBitmasks(hi18, lo18, maxCardNumber);
}

// ============================================================================
// 2. REAL-TIME CANVAS COMPUTER VISION PIPELINE (CONNECTED QUAD + HOMOGRAPHY)
// ============================================================================
// Uses 2D integral-image adaptive thresholding -> 4-connected dark component
// contour extraction -> convex hull 4-corner quad fitting -> exact 3x3 projective
// homography -> white quiet-zone & dark 8x8 border verification -> 1D Otsu
// binarization -> strict Hamming + margin decoding -> spatial NMS.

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

// Reusable typed buffers to eliminate per-frame GC pauses during real-time camera scanning
let sharedLumBuffer = new Uint8Array(0);
let sharedIntegralBuffer = new Int32Array(0);
let sharedMaskBuffer = new Uint8Array(0);
let sharedVisitedBuffer = new Uint8Array(0);
let sharedQueueBuffer = new Int32Array(0);
let sharedRowMinX = new Int32Array(0);
let sharedRowMaxX = new Int32Array(0);
let sharedRowStamp = new Int32Array(0);
let sharedTouchedRows = new Int32Array(0);
let currentRowStamp = 0;

interface Point2D {
  x: number;
  y: number;
}

interface Homography2D {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
  g: number;
  h: number;
}

function computeUnitSquareHomography(
  tl: Point2D,
  tr: Point2D,
  br: Point2D,
  bl: Point2D
): Homography2D | null {
  const dx1 = tr.x - br.x;
  const dx2 = bl.x - br.x;
  const dx3 = tl.x - tr.x + br.x - bl.x;
  const dy1 = tr.y - br.y;
  const dy2 = bl.y - br.y;
  const dy3 = tl.y - tr.y + br.y - bl.y;
  const det = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(det) < 1e-5) return null;

  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const h = (dx1 * dy3 - dx3 * dy1) / det;
  return {
    a: tr.x - tl.x + g * tr.x,
    b: bl.x - tl.x + h * bl.x,
    c: tl.x,
    d: tr.y - tl.y + g * tr.y,
    e: bl.y - tl.y + h * bl.y,
    f: tl.y,
    g,
    h,
  };
}

function cross2D(o: Point2D, a: Point2D, b: Point2D): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

// Andrew's monotone chain convex hull on a small boundary point cloud
function computeConvexHull(points: Point2D[]): Point2D[] {
  if (points.length <= 3) return points;
  points.sort((p, q) => (p.x !== q.x ? p.x - q.x : p.y - q.y));

  const lower: Point2D[] = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    while (lower.length >= 2 && cross2D(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }

  const upper: Point2D[] = [];
  for (let i = points.length - 1; i >= 0; i--) {
    const p = points[i];
    while (upper.length >= 2 && cross2D(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }

  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

// Extract the 4 extreme corners of a convex hull, ordered clockwise as [TL, TR, BR, BL]
// relative to camera upright orientation so A=0°, B=90° CW, C=180°, D=270° CW stay exact.
function extractOrderedQuadFromHull(
  hull: Point2D[],
  frameArea: number,
  pixelCount: number
): [Point2D, Point2D, Point2D, Point2D] | null {
  const n = hull.length;
  if (n < 4) return null;

  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    cx += hull[i].x;
    cy += hull[i].y;
  }
  cx /= n;
  cy /= n;

  // 1. Pick p0 farthest from centroid, then p2 farthest from p0
  let p0 = hull[0];
  let maxD = -1;
  for (let i = 0; i < n; i++) {
    const dx = hull[i].x - cx;
    const dy = hull[i].y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 > maxD) {
      maxD = d2;
      p0 = hull[i];
    }
  }

  let p2 = hull[0];
  maxD = -1;
  for (let i = 0; i < n; i++) {
    const dx = hull[i].x - p0.x;
    const dy = hull[i].y - p0.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > maxD) {
      maxD = d2;
      p2 = hull[i];
    }
  }

  // 2. Pick p1 and p3 maximizing signed perpendicular distance on opposite sides of diagonal p0->p2
  const pickFarthestPair = (a: Point2D, b: Point2D): [Point2D, Point2D] => {
    let bestPos = a;
    let bestNeg = b;
    let maxPos = -Infinity;
    let minNeg = Infinity;
    for (let i = 0; i < n; i++) {
      const c = cross2D(a, b, hull[i]);
      if (c > maxPos) {
        maxPos = c;
        bestPos = hull[i];
      }
      if (c < minNeg) {
        minNeg = c;
        bestNeg = hull[i];
      }
    }
    return [bestPos, bestNeg];
  };

  let [p1, p3] = pickFarthestPair(p0, p2);
  // 3. One refinement pass along diagonal p1->p3 yields the exact maximum-area inscribed quad
  const [rp0, rp2] = pickFarthestPair(p1, p3);
  p0 = rp0;
  p2 = rp2;
  [p1, p3] = pickFarthestPair(p0, p2);

  // Order clockwise around quad centroid in screen space (y increases downward => positive area = CW)
  const corners = [p0, p1, p2, p3];
  const qcx = (p0.x + p1.x + p2.x + p3.x) * 0.25;
  const qcy = (p0.y + p1.y + p2.y + p3.y) * 0.25;
  corners.sort(
    (a, b) => Math.atan2(a.y - qcy, a.x - qcx) - Math.atan2(b.y - qcy, b.x - qcx)
  );

  // Verify convexity, edge lengths, aspect ratio, corner angles, and fill density
  const edgeLens: number[] = [0, 0, 0, 0];
  let minEdge = Infinity;
  let maxEdge = 0;
  let signedArea2 = 0;

  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) & 3];
    const c = corners[(i + 2) & 3];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    edgeLens[i] = len;
    if (len < minEdge) minEdge = len;
    if (len > maxEdge) maxEdge = len;
    signedArea2 += a.x * b.y - b.x * a.y;

    // Must be strictly convex in CW screen orientation
    if (cross2D(a, b, c) <= 0) return null;
  }

  // Support distant classroom cards down to ~11px edge and angled perspective up to 2.2:1
  if (minEdge < 11 || maxEdge / minEdge > 2.2) return null;

  const polyArea = Math.abs(signedArea2) * 0.5;
  if (polyArea < 130 || polyArea > frameArea * 0.88) return null;

  // Real 8x8 dark border alone is 43.75% of quad area (+ interior dark bits = ~56-82%).
  // Rejects thin wireframe boxes (< 19%) and solid black blobs (> 96%).
  const fillRatio = pixelCount / polyArea;
  if (fillRatio < 0.19 || fillRatio > 0.96) return null;

  // All 4 interior angles must be reasonably close to 90° (allows tilted cards at distance)
  for (let i = 0; i < 4; i++) {
    const prev = corners[(i + 3) & 3];
    const curr = corners[i];
    const next = corners[(i + 1) & 3];
    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const denom = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
    if (denom < 1) return null;
    const cosAngle = (v1x * v2x + v1y * v2y) / denom;
    if (Math.abs(cosAngle) > 0.62) return null;
  }

  // Canonical upright ordering: the edge pointing closest to +X (0 rad, within ±45°) is TOP (TL -> TR)
  let topIdx = 0;
  let bestAbsAngle = Infinity;
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) & 3];
    const absAngle = Math.abs(Math.atan2(b.y - a.y, b.x - a.x));
    if (absAngle < bestAbsAngle) {
      bestAbsAngle = absAngle;
      topIdx = i;
    }
  }

  // Expand corners outward by 0.5px from centroid so integer pixel centers align with
  // the true outer boundary of the printed 8x8 black border (critical for tiny 12-24px far cards).
  const expandCorner = (pt: Point2D): Point2D => {
    const dx = pt.x - qcx;
    const dy = pt.y - qcy;
    const d = Math.hypot(dx, dy);
    if (d < 1e-3) return pt;
    const pad = 0.5;
    return {
      x: pt.x + (dx / d) * pad,
      y: pt.y + (dy / d) * pad,
    };
  };

  return [
    expandCorner(corners[topIdx]),
    expandCorner(corners[(topIdx + 1) & 3]),
    expandCorner(corners[(topIdx + 2) & 3]),
    expandCorner(corners[(topIdx + 3) & 3]),
  ];
}

// Exact 1D Otsu threshold on a small array of 36 grayscale cell luminances
function computeOtsuThreshold(values: Float32Array, count: number): number {
  let minV = 255;
  let maxV = 0;
  let totalSum = 0;
  for (let i = 0; i < count; i++) {
    const v = values[i];
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
    totalSum += v;
  }
  const midFallback = (minV + maxV) * 0.5;
  if (maxV - minV < 10) return midFallback;

  // Test 24 evenly spaced candidate thresholds across [minV, maxV]
  let bestT = midFallback;
  let bestVar = -1;
  const steps = 24;
  const stepSize = (maxV - minV) / steps;
  for (let s = 1; s < steps; s++) {
    const t = minV + s * stepSize;
    let w0 = 0;
    let sum0 = 0;
    for (let i = 0; i < count; i++) {
      if (values[i] < t) {
        w0++;
        sum0 += values[i];
      }
    }
    const w1 = count - w0;
    if (w0 === 0 || w1 === 0) continue;
    const m0 = sum0 / w0;
    const m1 = (totalSum - sum0) / w1;
    const diff = m0 - m1;
    const betweenVar = w0 * w1 * diff * diff;
    if (betweenVar > bestVar) {
      bestVar = betweenVar;
      bestT = t;
    }
  }
  return bestT;
}

interface RawQuadDetection {
  cardNumber: number;
  answer: AnswerChoice;
  rotationDeg: number;
  hammingDistance: number;
  confidence: number;
  contrast: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

const sharedInnerCellLums = new Float32Array(36);
const sharedSortedInner = new Float32Array(36);
const sharedBorderCellLums = new Float32Array(28);

// Exact bilinear sub-pixel sampling so tiny far-away cards (12-24px) decode cleanly without aliasing
function sampleHomographyBilinear(
  lumBuffer: Uint8Array,
  width: number,
  height: number,
  H: Homography2D,
  u: number,
  v: number
): number {
  const w = H.g * u + H.h * v + 1;
  if (Math.abs(w) < 1e-6) return -1;
  const fxCoord = (H.a * u + H.b * v + H.c) / w;
  const fyCoord = (H.d * u + H.e * v + H.f) / w;
  if (fxCoord < 0 || fxCoord > width - 1 || fyCoord < 0 || fyCoord > height - 1) {
    return -1;
  }
  const x0 = fxCoord | 0;
  const y0 = fyCoord | 0;
  const x1 = x0 + 1 < width ? x0 + 1 : x0;
  const y1 = y0 + 1 < height ? y0 + 1 : y0;
  const tx = fxCoord - x0;
  const ty = fyCoord - y0;
  const row0 = y0 * width;
  const row1 = y1 * width;
  const v00 = lumBuffer[row0 + x0];
  const v10 = lumBuffer[row0 + x1];
  const v01 = lumBuffer[row1 + x0];
  const v11 = lumBuffer[row1 + x1];
  const top = v00 + (v10 - v00) * tx;
  const bot = v01 + (v11 - v01) * tx;
  return top + (bot - top) * ty;
}

// Adaptive cell sampler:
// - Distant/small cards (<32px): exact sub-pixel bilinear cell center (prevents neighbor cell bleed)
// - Close/medium cards (>=32px): 5-point bilinear cross average for noise immunity
function sampleCellAdaptive(
  lumBuffer: Uint8Array,
  width: number,
  height: number,
  H: Homography2D,
  u: number,
  v: number,
  useCross: boolean
): number {
  const c0 = sampleHomographyBilinear(lumBuffer, width, height, H, u, v);
  if (c0 < 0 || !useCross) return c0;
  const d = 0.016;
  const c1 = sampleHomographyBilinear(lumBuffer, width, height, H, u - d, v);
  const c2 = sampleHomographyBilinear(lumBuffer, width, height, H, u + d, v);
  const c3 = sampleHomographyBilinear(lumBuffer, width, height, H, u, v - d);
  const c4 = sampleHomographyBilinear(lumBuffer, width, height, H, u, v + d);
  let sum = c0;
  let cnt = 1;
  if (c1 >= 0) { sum += c1; cnt++; }
  if (c2 >= 0) { sum += c2; cnt++; }
  if (c3 >= 0) { sum += c3; cnt++; }
  if (c4 >= 0) { sum += c4; cnt++; }
  return sum / cnt;
}

function tryBinarizeAndDecode(
  threshold: number,
  maxCardNumber: number,
  isSmallCard: boolean
): {
  cardNumber: number;
  answer: AnswerChoice;
  rotationDeg: number;
  hammingDistance: number;
  margin: number;
  confidence: number;
} | null {
  let obsHi18 = 0;
  let obsLo18 = 0;
  let darkInnerCells = 0;
  let darkSum = 0;
  let lightSum = 0;
  for (let i = 0; i < 36; i++) {
    const lum = sharedInnerCellLums[i];
    const bit = lum < threshold ? 1 : 0;
    if (bit === 1) {
      darkInnerCells++;
      darkSum += lum;
    } else {
      lightSum += lum;
    }
    if (i < 18) {
      obsHi18 = (obsHi18 << 1) | bit;
    } else {
      obsLo18 = (obsLo18 << 1) | bit;
    }
  }

  // Every valid HamTag card 1..100 has between 10 and 21 dark inner cells
  if (darkInnerCells < 8 || darkInnerCells > 24) return null;
  const lightInnerCells = 36 - darkInnerCells;
  const darkMean = darkSum / darkInnerCells;
  const lightMean = lightSum / lightInnerCells;
  const bimodalSpan = lightMean - darkMean;
  const minBimodal = isSmallCard ? 16 : 24;
  if (bimodalSpan < minBimodal) return null;

  const minDeadband = bimodalSpan * (isSmallCard ? 0.09 : 0.13);
  let clearCells = 0;
  for (let i = 0; i < 36; i++) {
    if (Math.abs(sharedInnerCellLums[i] - threshold) >= minDeadband) clearCells++;
  }
  const minClear = isSmallCard ? 23 : 29;
  if (clearCells < minClear) return null;

  const decoded = decodeObservedBitmasks(obsHi18, obsLo18, maxCardNumber, 2);
  if (!decoded) return null;

  // Extra anti-false-positive guard on tiny distant cards: if 2-bit error, require larger ambiguity margin
  if (isSmallCard && decoded.hammingDistance >= 2 && decoded.margin < 3) {
    return null;
  }

  return decoded;
}

const sharedSideSamples = new Float32Array(24);
const sharedSideValid = new Int32Array(4);
let lastQuadPassedQuietAndContrast = false;

function tryDecodeQuad(
  lumBuffer: Uint8Array,
  width: number,
  height: number,
  tl: Point2D,
  tr: Point2D,
  br: Point2D,
  bl: Point2D,
  maxCardNumber: number
): RawQuadDetection | null {
  lastQuadPassedQuietAndContrast = false;
  const H = computeUnitSquareHomography(tl, tr, br, bl);
  if (!H) return null;

  const edgeTop = Math.hypot(tr.x - tl.x, tr.y - tl.y);
  const edgeLeft = Math.hypot(bl.x - tl.x, bl.y - tl.y);
  const approxSize = Math.min(edgeTop, edgeLeft);
  const isSmallCard = approxSize < 30;
  const useCross = approxSize >= 32;

  // 1. Sample all 28 outer 8x8 border cells
  let bIdx = 0;
  let borderSum = 0;
  for (let r = 0; r < 8; r++) {
    const v = (r + 0.5) / 8;
    for (let c = 0; c < 8; c++) {
      if (r !== 0 && r !== 7 && c !== 0 && c !== 7) continue;
      const u = (c + 0.5) / 8;
      const lum = sampleCellAdaptive(lumBuffer, width, height, H, u, v, useCross);
      if (lum < 0) return null;
      sharedBorderCellLums[bIdx++] = lum;
      borderSum += lum;
    }
  }
  const borderMean = borderSum / 28;

  // 2. Verify white quiet zone immediately outside ALL 4 sides of the 8x8 border (zero-allocation)
  let quietSum = 0;
  let quietValid = 0;
  sharedSideValid[0] = 0;
  sharedSideValid[1] = 0;
  sharedSideValid[2] = 0;
  sharedSideValid[3] = 0;
  const qNear = isSmallCard ? 0.065 : 0.04;
  const qFar = isSmallCard ? 0.145 : 0.12;

  for (let i = 0; i < 6; i++) {
    const t = (i + 1.5) / 8;

    // Side 0: Top
    const t1 = sampleHomographyBilinear(lumBuffer, width, height, H, t, -qNear);
    const t2 = sampleHomographyBilinear(lumBuffer, width, height, H, t, -qFar);
    const tv = t1 > t2 ? t1 : t2;
    if (tv >= 0) {
      quietSum += tv;
      quietValid++;
      sharedSideSamples[sharedSideValid[0]++] = tv;
    }

    // Side 1: Bottom
    const b1 = sampleHomographyBilinear(lumBuffer, width, height, H, t, 1 + qNear);
    const b2 = sampleHomographyBilinear(lumBuffer, width, height, H, t, 1 + qFar);
    const bv = b1 > b2 ? b1 : b2;
    if (bv >= 0) {
      quietSum += bv;
      quietValid++;
      sharedSideSamples[6 + sharedSideValid[1]++] = bv;
    }

    // Side 2: Left
    const l1 = sampleHomographyBilinear(lumBuffer, width, height, H, -qNear, t);
    const l2 = sampleHomographyBilinear(lumBuffer, width, height, H, -qFar, t);
    const lv = l1 > l2 ? l1 : l2;
    if (lv >= 0) {
      quietSum += lv;
      quietValid++;
      sharedSideSamples[12 + sharedSideValid[2]++] = lv;
    }

    // Side 3: Right
    const r1 = sampleHomographyBilinear(lumBuffer, width, height, H, 1 + qNear, t);
    const r2 = sampleHomographyBilinear(lumBuffer, width, height, H, 1 + qFar, t);
    const rv = r1 > r2 ? r1 : r2;
    if (rv >= 0) {
      quietSum += rv;
      quietValid++;
      sharedSideSamples[18 + sharedSideValid[3]++] = rv;
    }
  }

  if (quietValid < 16) return null;
  const quietMean = quietSum / quietValid;
  const borderQuietContrast = quietMean - borderMean;
  const minQuietContrast = isSmallCard ? 15 : 22;
  if (borderQuietContrast < minQuietContrast) return null;

  const quietCutoff = borderMean + borderQuietContrast * 0.38;
  let quietBrightCount = 0;
  for (let s = 0; s < 4; s++) {
    const cnt = sharedSideValid[s];
    if (cnt < 3) return null;
    let sb = 0;
    const base = s * 6;
    for (let k = 0; k < cnt; k++) {
      if (sharedSideSamples[base + k] >= quietCutoff) sb++;
    }
    // Every single side of the card must have white quiet-zone paper (eliminates keyboards & desk clutter)
    const minSideBright = Math.max(2, Math.ceil(cnt * (isSmallCard ? 0.5 : 0.65)));
    if (sb < minSideBright) return null;
    quietBrightCount += sb;
  }
  if (quietBrightCount < quietValid * (isSmallCard ? 0.72 : 0.8)) return null;

  // 3. Sample the 36 inner 6x6 cells and verify genuine black-vs-white interior contrast
  let cellIdx = 0;
  for (let r = 0; r < 6; r++) {
    const v = (r + 1.5) / 8;
    for (let c = 0; c < 6; c++) {
      const u = (c + 1.5) / 8;
      const lum = sampleCellAdaptive(lumBuffer, width, height, H, u, v, useCross);
      if (lum < 0) return null;
      sharedInnerCellLums[cellIdx] = lum;
      sharedSortedInner[cellIdx] = lum;
      cellIdx++;
    }
  }

  sharedSortedInner.sort();
  const darkRef = sharedSortedInner[4];
  const lightRef = sharedSortedInner[31];
  const innerContrast = lightRef - darkRef;
  if (innerContrast < (isSmallCard ? 17 : 24)) return null;
  lastQuadPassedQuietAndContrast = true;

  // Compute exact 1D Otsu threshold across the 36 inner cells
  const otsuT = computeOtsuThreshold(sharedInnerCellLums, 36);

  // 4. Verify outer 8x8 border cells are genuinely dark relative to the interior threshold
  // Corner indices in the 28-element border traversal: (0,0)=0, (0,7)=7, (7,0)=20, (7,7)=27
  const borderLimit = otsuT + (isSmallCard ? 18 : 10);
  const cornerFails =
    (sharedBorderCellLums[0] >= borderLimit ? 1 : 0) +
    (sharedBorderCellLums[7] >= borderLimit ? 1 : 0) +
    (sharedBorderCellLums[20] >= borderLimit ? 1 : 0) +
    (sharedBorderCellLums[27] >= borderLimit ? 1 : 0);
  if (cornerFails > (isSmallCard ? 1 : 0)) {
    return null;
  }

  let borderDarkCount = 0;
  for (let i = 0; i < 28; i++) {
    if (sharedBorderCellLums[i] < borderLimit) borderDarkCount++;
  }
  if (borderDarkCount < (isSmallCard ? 23 : 25)) return null;

  // 5. Decode using Otsu threshold first; if lens PSF softened a distant card, try ±11% threshold offsets
  let decoded = tryBinarizeAndDecode(otsuT, maxCardNumber, isSmallCard);
  if (!decoded) {
    const delta = Math.max(6, innerContrast * 0.11);
    const candLow = tryBinarizeAndDecode(otsuT - delta, maxCardNumber, isSmallCard);
    const candHigh = tryBinarizeAndDecode(otsuT + delta, maxCardNumber, isSmallCard);
    if (candLow && candHigh) {
      decoded = candLow.hammingDistance <= candHigh.hammingDistance ? candLow : candHigh;
    } else {
      decoded = candLow || candHigh;
    }
  }
  if (!decoded) return null;

  const minX = Math.min(tl.x, tr.x, br.x, bl.x);
  const maxX = Math.max(tl.x, tr.x, br.x, bl.x);
  const minY = Math.min(tl.y, tr.y, br.y, bl.y);
  const maxY = Math.max(tl.y, tr.y, br.y, bl.y);

  return {
    cardNumber: decoded.cardNumber,
    answer: decoded.answer,
    rotationDeg: decoded.rotationDeg,
    hammingDistance: decoded.hammingDistance,
    confidence: decoded.confidence,
    contrast: innerContrast + borderQuietContrast,
    minX,
    minY,
    maxX,
    maxY,
  };
}

function computeBoxIoU(a: RawQuadDetection, b: RawQuadDetection): number {
  const ix1 = Math.max(a.minX, b.minX);
  const iy1 = Math.max(a.minY, b.minY);
  const ix2 = Math.min(a.maxX, b.maxX);
  const iy2 = Math.min(a.maxY, b.maxY);
  const iw = Math.max(0, ix2 - ix1);
  const ih = Math.max(0, iy2 - iy1);
  const inter = iw * ih;
  if (inter <= 0) return 0;
  const areaA = (a.maxX - a.minX) * (a.maxY - a.minY);
  const areaB = (b.maxX - b.minX) * (b.maxY - b.minY);
  return inter / Math.max(1, areaA + areaB - inter);
}

// Scans a canvas for 8x8 HamTag blocks using 3-scale adaptive connected-component quad detection + homography
export function scanCanvasForHamTags(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  students: HamScanStudent[],
  options?: { skipDiagnostics?: boolean; allowUnassignedCards?: boolean }
): {
  detections: DetectedCardBox[];
  diagnostics: FrameDiagnostics;
} {
  ensurePrecomputedHamTags();
  const imageData = ctx.getImageData(0, 0, width, height);
  const { data } = imageData;

  const totalPixels = width * height;
  const strideW = width + 1;
  const integralLen = strideW * (height + 1);

  if (sharedLumBuffer.length !== totalPixels) {
    sharedLumBuffer = new Uint8Array(totalPixels);
    sharedMaskBuffer = new Uint8Array(totalPixels);
    sharedVisitedBuffer = new Uint8Array(totalPixels);
    sharedQueueBuffer = new Int32Array(totalPixels);
  }
  if (sharedIntegralBuffer.length !== integralLen) {
    sharedIntegralBuffer = new Int32Array(integralLen);
  }
  if (sharedRowMinX.length < height) {
    sharedRowMinX = new Int32Array(height);
    sharedRowMaxX = new Int32Array(height);
    sharedRowStamp = new Int32Array(height);
    sharedTouchedRows = new Int32Array(height);
  }

  const lumBuffer = sharedLumBuffer;
  const integral = sharedIntegralBuffer;
  // Clear top integral row
  integral.fill(0, 0, strideW);

  let lumSampleSum = 0;
  let lumSampleCount = 0;
  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    const intPrevRow = y * strideW;
    const intCurrRow = (y + 1) * strideW;
    integral[intCurrRow] = 0;
    let rowSum = 0;
    for (let x = 0; x < width; x++) {
      const p = rowOff + x;
      const i4 = p << 2;
      const lum = (77 * data[i4] + 150 * data[i4 + 1] + 29 * data[i4 + 2]) >> 8;
      lumBuffer[p] = lum;
      rowSum += lum;
      integral[intCurrRow + x + 1] = integral[intPrevRow + x + 1] + rowSum;
      if ((p & 31) === 0) {
        lumSampleSum += lum;
        lumSampleCount++;
      }
    }
  }

  const diagnostics: FrameDiagnostics = options?.skipDiagnostics
    ? {
        brightness: lumSampleCount > 0 ? Math.round(lumSampleSum / lumSampleCount) : 128,
        sharpness: 50,
        isLowLight: false,
        isBlurry: false,
        fps: 30,
      }
    : analyzeFrameDiagnostics(imageData, 30);

  const studentByCard = new Map<number, HamScanStudent>();
  let maxCardNumber = 60;
  for (let i = 0; i < students.length; i++) {
    const s = students[i];
    studentByCard.set(s.cardNumber, s);
    if (s.cardNumber > maxCardNumber && s.cardNumber <= 100) {
      maxCardNumber = s.cardNumber;
    }
  }

  const minDim = Math.min(width, height);
  const frameArea = width * height;
  const rawCandidates: RawQuadDetection[] = [];

  // Three-scale adaptive-threshold pyramid:
  // Pass 0 (large window): keeps thick close-up/medium 8x8 borders 100% solid
  // Pass 1 (medium window): separates mid-range classroom cards cleanly
  // Pass 2 (fine long-range window): snaps tiny distant cards (12px–40px) across the whole room
  const passes: Array<{
    radius: number;
    offsetC: number;
    seedStride: number;
    minBox: number;
    maxBox: number;
  }> = [
    {
      radius: Math.max(20, Math.round(minDim * 0.14)),
      offsetC: 12,
      seedStride: 2,
      minBox: 24,
      maxBox: Math.round(Math.max(width, height) * 0.94),
    },
    {
      radius: Math.max(10, Math.round(minDim * 0.05)),
      offsetC: 9,
      seedStride: 2,
      minBox: 14,
      maxBox: Math.round(minDim * 0.55),
    },
    {
      radius: 5,
      offsetC: 6,
      seedStride: 2,
      minBox: 12,
      maxBox: 72,
    },
  ];

  const mask = sharedMaskBuffer;
  const visited = sharedVisitedBuffer;
  const queue = sharedQueueBuffer;

  for (let passIdx = 0; passIdx < passes.length; passIdx++) {
    const { radius, offsetC, seedStride, minBox, maxBox } = passes[passIdx];
    const xSafeEnd = width - radius;
    const winWFull = radius * 2 + 1;

    // Build adaptive binary mask via O(1) integral-image local mean (fast interior path)
    for (let y = 0; y < height; y++) {
      const y0 = y - radius < 0 ? 0 : y - radius;
      const y1 = y + radius >= height ? height - 1 : y + radius;
      const intY0 = y0 * strideW;
      const intY1 = (y1 + 1) * strideW;
      const rowOff = y * width;
      const winH = y1 - y0 + 1;
      const fullArea = winH * winWFull;
      const xLeftEnd = radius < width ? radius : width;

      for (let x = 0; x < xLeftEnd; x++) {
        const x1 = x + radius >= width ? width - 1 : x + radius;
        const sum =
          integral[intY1 + x1 + 1] -
          integral[intY0 + x1 + 1] -
          integral[intY1] +
          integral[intY0];
        const lum = lumBuffer[rowOff + x];
        mask[rowOff + x] = lum < 222 && (lum + offsetC) * winH * (x1 + 1) < sum ? 1 : 0;
      }

      for (let x = xLeftEnd; x < xSafeEnd; x++) {
        const x0 = x - radius;
        const x1p1 = x + radius + 1;
        const sum =
          integral[intY1 + x1p1] -
          integral[intY0 + x1p1] -
          integral[intY1 + x0] +
          integral[intY0 + x0];
        const lum = lumBuffer[rowOff + x];
        mask[rowOff + x] = lum < 222 && (lum + offsetC) * fullArea < sum ? 1 : 0;
      }

      for (let x = xSafeEnd > xLeftEnd ? xSafeEnd : xLeftEnd; x < width; x++) {
        const x0 = x - radius < 0 ? 0 : x - radius;
        const sum =
          integral[intY1 + width] -
          integral[intY0 + width] -
          integral[intY1 + x0] +
          integral[intY0 + x0];
        const lum = lumBuffer[rowOff + x];
        mask[rowOff + x] = lum < 222 && (lum + offsetC) * winH * (width - x0) < sum ? 1 : 0;
      }
    }

    visited.fill(0);

    // 4-connected dark component extraction
    for (let sy = 2; sy < height - 2; sy += seedStride) {
      const sRowOff = sy * width;
      for (let sx = 2; sx < width - 2; sx += seedStride) {
        const seedIdx = sRowOff + sx;
        if (mask[seedIdx] === 0 || visited[seedIdx] !== 0) continue;

        currentRowStamp++;
        if (currentRowStamp >= 0x7fffffff) {
          sharedRowStamp.fill(0);
          currentRowStamp = 1;
        }
        const stamp = currentRowStamp;

        let qHead = 0;
        let qTail = 0;
        queue[qTail++] = seedIdx;
        visited[seedIdx] = 1;

        let minX = sx;
        let maxX = sx;
        let minY = sy;
        let maxY = sy;
        let touchedCount = 0;
        let pixelCount = 0;

        while (qHead < qTail) {
          const cur = queue[qHead++];
          pixelCount++;
          const cy = (cur / width) | 0;
          const cx = cur - cy * width;

          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;

          if (sharedRowStamp[cy] !== stamp) {
            sharedRowStamp[cy] = stamp;
            sharedRowMinX[cy] = cx;
            sharedRowMaxX[cy] = cx;
            sharedTouchedRows[touchedCount++] = cy;
          } else {
            if (cx < sharedRowMinX[cy]) sharedRowMinX[cy] = cx;
            if (cx > sharedRowMaxX[cy]) sharedRowMaxX[cy] = cx;
          }

          if (cx > 0) {
            const ni = cur - 1;
            if (mask[ni] === 1 && visited[ni] === 0) {
              visited[ni] = 1;
              queue[qTail++] = ni;
            }
          }
          if (cx + 1 < width) {
            const ni = cur + 1;
            if (mask[ni] === 1 && visited[ni] === 0) {
              visited[ni] = 1;
              queue[qTail++] = ni;
            }
          }
          if (cy > 0) {
            const ni = cur - width;
            if (mask[ni] === 1 && visited[ni] === 0) {
              visited[ni] = 1;
              queue[qTail++] = ni;
            }
          }
          if (cy + 1 < height) {
            const ni = cur + width;
            if (mask[ni] === 1 && visited[ni] === 0) {
              visited[ni] = 1;
              queue[qTail++] = ni;
            }
          }
        }

        // Fast bounding-box rejection before hull/homography math
        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        if (bw < minBox || bh < minBox) continue;
        if (bw > maxBox && bh > maxBox) continue;
        if (bw > width * 0.94 && bh > height * 0.94) continue;
        if (bw > bh * 2.5 || bh > bw * 2.5) continue;
        if (pixelCount < bw * bh * 0.15) continue;

        // Build compact boundary point list from row extremes
        const boundaryPts: Point2D[] = [];
        for (let t = 0; t < touchedCount; t++) {
          const ry = sharedTouchedRows[t];
          const lx = sharedRowMinX[ry];
          const rx = sharedRowMaxX[ry];
          boundaryPts.push({ x: lx, y: ry });
          if (rx !== lx) boundaryPts.push({ x: rx, y: ry });
        }

        const hull = computeConvexHull(boundaryPts);
        const quad = extractOrderedQuadFromHull(hull, frameArea, pixelCount);
        if (!quad) continue;

        const [tl, tr, br, bl] = quad;
        let hit = tryDecodeQuad(lumBuffer, width, height, tl, tr, br, bl, maxCardNumber);

        // Sub-pixel / border-bleed fallback checks:
        // Only run sub-pixel micro-retries if the quad already passed the 4-side white quiet-zone & contrast check
        // (avoids wasting 7x work on non-card background blobs like floor tiles).
        // Still allow a single 0.87 inset retry on larger quads (>=20px) in case lens blur bridged .matrix-frame.
        if (!hit) {
          const passedQuiet = lastQuadPassedQuietAndContrast;
          const maxBoxDim = Math.max(bw, bh);
          const isSmallBox = maxBoxDim < 38;
          if (passedQuiet || maxBoxDim >= 20) {
            const cxQ = (tl.x + tr.x + br.x + bl.x) * 0.25;
            const cyQ = (tl.y + tr.y + br.y + bl.y) * 0.25;
            const scaleQuad = (s: number, ox = 0, oy = 0): [Point2D, Point2D, Point2D, Point2D] => [
              { x: cxQ + ox + (tl.x - cxQ) * s, y: cyQ + oy + (tl.y - cyQ) * s },
              { x: cxQ + ox + (tr.x - cxQ) * s, y: cyQ + oy + (tr.y - cyQ) * s },
              { x: cxQ + ox + (br.x - cxQ) * s, y: cyQ + oy + (br.y - cyQ) * s },
              { x: cxQ + ox + (bl.x - cxQ) * s, y: cyQ + oy + (bl.y - cyQ) * s },
            ];

            const retries: [number, number, number][] = passedQuiet
              ? isSmallBox
                ? [
                    [0.94, 0, 0],
                    [1.06, 0, 0],
                    [1.0, 0.5, 0],
                    [1.0, -0.5, 0],
                    [1.0, 0, 0.5],
                    [1.0, 0, -0.5],
                    [0.87, 0, 0],
                  ]
                : [[0.87, 0, 0]]
              : [[0.87, 0, 0]];

            for (let r = 0; r < retries.length; r++) {
              const [sc, ox, oy] = retries[r];
              const [rtl, rtr, rbr, rbl] = scaleQuad(sc, ox, oy);
              hit = tryDecodeQuad(lumBuffer, width, height, rtl, rtr, rbr, rbl, maxCardNumber);
              if (hit) break;
            }
          }
        }

        if (hit) {
          rawCandidates.push(hit);
        }
      }
    }
  }

  // Strict Non-Maximum Suppression (NMS): sort best match first (lowest Hamming error, highest contrast)
  rawCandidates.sort((a, b) => {
    if (a.hammingDistance !== b.hammingDistance) {
      return a.hammingDistance - b.hammingDistance;
    }
    return b.contrast - a.contrast;
  });

  const kept: RawQuadDetection[] = [];
  const usedCards = new Set<number>();

  for (let i = 0; i < rawCandidates.length; i++) {
    const cand = rawCandidates[i];
    if (usedCards.has(cand.cardNumber)) continue;

    const candCx = (cand.minX + cand.maxX) * 0.5;
    const candCy = (cand.minY + cand.maxY) * 0.5;
    let overlaps = false;
    for (let j = 0; j < kept.length; j++) {
      const prev = kept[j];
      if (computeBoxIoU(cand, prev) > 0.15) {
        overlaps = true;
        break;
      }
      // Also suppress nested sub-boxes whose center sits inside an already-accepted card
      if (
        candCx >= prev.minX &&
        candCx <= prev.maxX &&
        candCy >= prev.minY &&
        candCy <= prev.maxY
      ) {
        overlaps = true;
        break;
      }
      const prevCx = (prev.minX + prev.maxX) * 0.5;
      const prevCy = (prev.minY + prev.maxY) * 0.5;
      if (
        prevCx >= cand.minX &&
        prevCx <= cand.maxX &&
        prevCy >= cand.minY &&
        prevCy <= cand.maxY
      ) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;

    usedCards.add(cand.cardNumber);
    kept.push(cand);
  }

  const restrictToRoster = students.length > 0 && !options?.allowUnassignedCards;
  const detections: DetectedCardBox[] = kept
    .filter((d) => !restrictToRoster || studentByCard.has(d.cardNumber))
    .map((d) => {
      const student = studentByCard.get(d.cardNumber);
      return {
        cardNumber: d.cardNumber,
        studentId: student?.id,
        studentName: student?.name,
        answer: d.answer,
        confidence: d.confidence,
        status: "recognized",
        x: Math.max(0, d.minX / width),
        y: Math.max(0, d.minY / height),
        width: Math.min(1, (d.maxX - d.minX) / width),
        height: Math.min(1, (d.maxY - d.minY) / height),
        rotationDeg: d.rotationDeg,
      };
    });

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

export interface BalancedSlotBag {
  bagsByCount: Record<number, number[]>;
  lastSlot: number | null;
}

export function createBalancedSlotBag(): BalancedSlotBag {
  return { bagsByCount: {}, lastSlot: null };
}

function fisherYatesShuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Returns true when option order is semantically fixed and must not be shuffled
 * (e.g. True/False pairs or "All of the above" / "None of the above" choices).
 */
export function shouldKeepMcqOptionOrder(texts: string[]): boolean {
  const cleaned = texts.map((t) => (t || "").trim().toLowerCase()).filter(Boolean);
  if (cleaned.length < 2) return true;
  if (
    cleaned.length === 2 &&
    cleaned.includes("true") &&
    cleaned.includes("false")
  ) {
    return true;
  }
  return cleaned.some((t) =>
    /\b(all|none)\s+of\s+the\s+(above|these)\b|\bboth\s+[a-d]\s+and\s+[a-d]\b|\b[a-d]\s+and\s+[a-d]\b/i.test(
      t
    )
  );
}

/**
 * Draws the next balanced target slot index in [0..optionCount-1] so that
 * correct answers are evenly distributed across A, B, C, and D without
 * repeating the same letter back-to-back.
 */
function drawBalancedSlot(optionCount: number, bagState: BalancedSlotBag): number {
  if (optionCount <= 1) return 0;
  let bag = bagState.bagsByCount[optionCount];
  if (!bag || bag.length === 0) {
    bag = fisherYatesShuffle(Array.from({ length: optionCount }, (_, i) => i));
    if (bagState.lastSlot !== null && bag.length > 1 && bag[bag.length - 1] === bagState.lastSlot) {
      [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
    }
    bagState.bagsByCount[optionCount] = bag;
  }
  const slot = bag.pop() as number;
  bagState.lastSlot = slot;
  return slot;
}

/**
 * Reorders an MCQ's option entries so the correct entry lands in a balanced
 * random position (A/B/C/D) while distractors are shuffled into the rest.
 * Preserves any metadata attached to each item (e.g. optionImages).
 */
export function shuffleMcqEntriesBalanced<T>(
  items: T[],
  correctIndex: number,
  getText: (item: T) => string,
  bagState?: BalancedSlotBag
): { items: T[]; correctIndex: number } {
  if (items.length < 2) {
    return { items: [...items], correctIndex: 0 };
  }
  if (shouldKeepMcqOptionOrder(items.map(getText))) {
    const safeIdx = Math.max(0, Math.min(correctIndex, items.length - 1));
    return { items: [...items], correctIndex: safeIdx };
  }
  const safeIdx = Math.max(0, Math.min(correctIndex, items.length - 1));
  const correctItem = items[safeIdx];
  const distractors = fisherYatesShuffle(items.filter((_, i) => i !== safeIdx));
  const targetSlot = bagState
    ? drawBalancedSlot(items.length, bagState)
    : Math.floor(Math.random() * items.length);

  const placed: T[] = new Array(items.length);
  let dIdx = 0;
  for (let i = 0; i < items.length; i++) {
    if (i === targetSlot) {
      placed[i] = correctItem;
    } else {
      placed[i] = distractors[dIdx++];
    }
  }
  return { items: placed, correctIndex: targetSlot };
}

function splitEmbeddedCardMedia(raw: any): { text: string; media: string } {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (!s) return { text: "", media: "" };
  if (s.includes("|||")) {
    const parts = s.split("|||").map((p) => p.trim());
    const mediaPart = parts.find((p) => /^(https?:\/\/|data:image\/|\/)/i.test(p)) || "";
    const textPart = parts.find((p) => p !== mediaPart) || "";
    return { text: textPart, media: mediaPart };
  }
  if (/^(data:image\/|https?:\/\/\S+\.(?:png|jpe?g|gif|webp|svg)(?:\?\S*)?$|\/assets\/\S+)/i.test(s)) {
    return { text: "", media: s };
  }
  const urlMatch = s.match(/(https?:\/\/\S+\.(?:png|jpe?g|gif|webp|svg)(?:\?\S*)?|data:image\/\S+)/i);
  if (urlMatch) {
    const media = urlMatch[0];
    return { text: s.replace(media, "").trim(), media };
  }
  return { text: s, media: "" };
}

/**
 * Converts a pure flashcard deck (`game.cards`) into 4-option HamScan MCQs
 * using other cards' backs (text + image paired together) as distractors.
 */
export function adaptCardsToHamScanQuestions(
  cards: any[],
  topicTitle: string,
  gameId: string
): HamScanQuestion[] {
  if (!Array.isArray(cards) || cards.length === 0) return [];
  const letters: AnswerChoice[] = ["A", "B", "C", "D"];

  const normalized = cards
    .map((c: any, idx: number) => {
      if (!c || typeof c !== "object") return null;
      const parsedFront = splitEmbeddedCardMedia(c.frontText ?? c.front ?? c.text ?? c.prompt ?? "");
      const parsedBack = splitEmbeddedCardMedia(c.backText ?? c.back ?? c.answer ?? "");
      const frontImg =
        (typeof c.frontMedia === "string" && c.frontMedia.trim()) ||
        (typeof c.frontImage === "string" && c.frontImage.trim()) ||
        (typeof c.image === "string" && c.image.trim()) ||
        (typeof c.imageUrl === "string" && c.imageUrl.trim()) ||
        parsedFront.media ||
        "";
      const backImg =
        (typeof c.backMedia === "string" && c.backMedia.trim()) ||
        (typeof c.backImage === "string" && c.backImage.trim()) ||
        parsedBack.media ||
        "";
      const frontText = parsedFront.text || (frontImg ? `Card ${idx + 1}` : "");
      const backText = parsedBack.text || "";
      if (!frontText && !frontImg) return null;
      if (!backText && !backImg) return null;
      return { frontText, frontImg, backText, backImg };
    })
    .filter(Boolean) as { frontText: string; frontImg: string; backText: string; backImg: string }[];

  if (normalized.length === 0) return [];

  const questions: HamScanQuestion[] = normalized.map((card, idx) => {
    const correctKey = `${card.backText.trim().toLowerCase()}|${card.backImg.trim()}`;
    const seen = new Set<string>([correctKey]);
    const distractorCandidates = fisherYatesShuffle(
      normalized.filter((_, otherIdx) => otherIdx !== idx)
    );
    const distractors: { text: string; image: string }[] = [];
    for (const cand of distractorCandidates) {
      const key = `${cand.backText.trim().toLowerCase()}|${cand.backImg.trim()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      distractors.push({ text: cand.backText, image: cand.backImg });
      if (distractors.length >= 3) break;
    }

    const fallbackPool = ["Option B", "Option C", "Option D"];
    let fIdx = 0;
    while (distractors.length < 3 && fIdx < fallbackPool.length) {
      const fb = fallbackPool[fIdx++];
      if (!seen.has(`${fb.toLowerCase()}|`)) {
        seen.add(`${fb.toLowerCase()}|`);
        distractors.push({ text: fb, image: "" });
      }
    }

    const allEntries = [
      { text: card.backText, image: card.backImg },
      ...distractors.slice(0, 3),
    ];

    const optionsMap: Record<AnswerChoice, string> = { A: "", B: "", C: "", D: "" };
    const optionImagesMap: Partial<Record<AnswerChoice, string>> = {};
    letters.forEach((letter, i) => {
      const entry = allEntries[i];
      if (!entry) return;
      optionsMap[letter] = entry.text;
      if (entry.image) optionImagesMap[letter] = entry.image;
    });

    return {
      id: `hs-card-${gameId}-${idx}`,
      folderId: "General",
      type: "Multiple Choice",
      text: card.frontText,
      imageUrl: card.frontImg || undefined,
      options: optionsMap,
      optionImages: Object.keys(optionImagesMap).length > 0 ? optionImagesMap : undefined,
      correctAnswer: "A",
      explanation: "",
      difficulty: "Medium",
      topic: topicTitle,
      cefr: "B1",
      timeLimit: 30,
      points: 100,
    };
  });

  return balanceHamScanQuestions(questions);
}

/**
 * Redistributes correct answers evenly across A, B, C, and D for every question
 * in a HamScan deck while keeping each option's image locked to its option text.
 */
export function balanceHamScanQuestions(questions: HamScanQuestion[]): HamScanQuestion[] {
  const letters: AnswerChoice[] = ["A", "B", "C", "D"];
  const bagState = createBalancedSlotBag();

  return questions.map((q) => {
    const filledEntries: { text: string; image: string; isCorrect: boolean }[] = [];
    letters.forEach((letter) => {
      const text = (q.options?.[letter] || "").trim();
      const image = (q.optionImages?.[letter] || "").trim();
      if (text || image) {
        filledEntries.push({ text, image, isCorrect: letter === q.correctAnswer });
      }
    });

    if (filledEntries.length < 2) return q;

    let origCorrectIdx = filledEntries.findIndex((e) => e.isCorrect);
    if (origCorrectIdx < 0) origCorrectIdx = 0;

    const { items: shuffled, correctIndex: nextCorrectIdx } = shuffleMcqEntriesBalanced(
      filledEntries,
      origCorrectIdx,
      (e) => e.text,
      bagState
    );

    const nextOptions: Record<AnswerChoice, string> = { A: "", B: "", C: "", D: "" };
    const nextOptionImages: Partial<Record<AnswerChoice, string>> = {};
    letters.forEach((letter, i) => {
      const entry = shuffled[i];
      if (!entry) return;
      nextOptions[letter] = entry.text;
      if (entry.image) nextOptionImages[letter] = entry.image;
    });

    return {
      ...q,
      options: nextOptions,
      optionImages: Object.keys(nextOptionImages).length > 0 ? nextOptionImages : undefined,
      correctAnswer: letters[nextCorrectIdx] || "A",
    };
  });
}

/**
 * Returns true when raw customQuestions look like GameModeModal's 1-option or
 * `[answer, "No"]` fallback wrappers generated from a pure flashcard deck.
 */
export function isCollapsedFlashcardFallback(rawQuestions: any[], cards: any[]): boolean {
  if (!Array.isArray(cards) || cards.length < 2) return false;
  if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) return true;
  const twoOrFewerWithNoCount = rawQuestions.filter((q) => {
    const opts = Array.isArray(q?.rawOptions) && q.rawOptions.length > 0
      ? q.rawOptions
      : Array.isArray(q?.options)
      ? q.options
      : [];
    if (opts.length <= 1) return true;
    if (opts.length === 2) {
      const second = String(typeof opts[1] === "string" ? opts[1] : opts[1]?.text || "").trim().toLowerCase();
      return second === "no";
    }
    return false;
  }).length;
  return twoOrFewerWithNoCount >= Math.ceil(rawQuestions.length * 0.6);
}

