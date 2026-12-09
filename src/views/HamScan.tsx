import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  ArrowLeft,
  Camera,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  Edit3,
  BookOpen,
  Check,
  GraduationCap,
  X,
} from "lucide-react";
import Confetti from "react-confetti";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { useAuth } from "../contexts/AuthContext";
import {
  scanAllLocalClassBackups,
  readClassSnapshotFromIDB,
  writeClassSnapshotToIDB,
  saveClassesToLocalStorage,
  fetchClassSnapshotFromServer,
  fetchClassSnapshotFromFirestore,
  pushClassSnapshotToServerReliable,
  syncClassSnapshotToFirestore,
  pickBestClassSnapshot,
} from "../lib/classPersistence";
import {
  DojoClass,
  getBestSavedClasses,
  isDefaultMockClasses,
  sortClassesByName,
} from "./ClassRecord";
import { ViewState } from "../types";
import {
  AnswerChoice,
  DetectedCardBox,
  HamScanClass,
  HamScanQuestion,
  HamScanStudent,
  INITIAL_HAMSCAN_QUESTIONS,
  QuestionSessionResult,
  ScannedResponse,
  scanCanvasForHamTags,
} from "../utils/hamscanEngine";
import { HamScanCardGenerator } from "../components/HamScanCardGenerator";
import { HamScanCameraModal } from "../components/HamScanCameraModal";

type NavSection = "live-session" | "roster-questions" | "answer-cards";

interface HamScanProps {
  onViewChange: (view: ViewState) => void;
  initialGame?: any;
}

const STORAGE_KEYS = {
  selectedClassId: "hamscan_selected_class_id_v2",
  questions: "hamscan_questions_v1",
};

const PREMADE_QUESTION_IDS = new Set([
  "q-esl-1",
  "q-esl-2",
  "q-sci-3",
  "q-math-4",
  "q-read-5",
  "q-listen-6",
]);

/**
 * Converts Class Rewards (DojoClass[]) into HamScanClass[] and HamScanStudent[]
 * so HamScan automatically uses the teacher's exact classes and students from Class Rewards.
 */
function convertDojoClassesToHamScan(dojoList: DojoClass[]): {
  classes: HamScanClass[];
  students: HamScanStudent[];
} {
  const activeDojo = sortClassesByName(
    (Array.isArray(dojoList) ? dojoList : []).filter(
      (c) => c && !c.deletedAt && !isDefaultMockClasses([c])
    )
  );
  const hsClasses: HamScanClass[] = [];
  const hsStudents: HamScanStudent[] = [];

  activeDojo.forEach((cls) => {
    const classId = String(cls.id);
    hsClasses.push({
      id: classId,
      name: String(cls.name || "Class"),
      grade: String(cls.grade || "Class"),
      subject: String(cls.icon || "🌐"),
      room: "",
      color: "#2563EB",
      createdAt: new Date().toISOString().slice(0, 10),
    });

    const rawStudents = Array.isArray(cls.students) ? cls.students : [];
    const usedNums = new Set<number>();
    rawStudents.forEach((stu, idx) => {
      let cardNum =
        typeof stu.number === "number" && stu.number >= 1 && stu.number <= 60
          ? stu.number
          : Math.min(60, idx + 1);
      if (usedNums.has(cardNum)) {
        for (let candidate = 1; candidate <= 60; candidate++) {
          if (!usedNums.has(candidate)) {
            cardNum = candidate;
            break;
          }
        }
      }
      usedNums.add(cardNum);

      hsStudents.push({
        id: String(stu.id || `stu-${classId}-${cardNum}`),
        name: String(stu.name || `Student ${cardNum}`),
        studentNumber: `S-${String(cardNum).padStart(2, "0")}`,
        classId,
        cardNumber: cardNum,
        avatarColor: "#2563EB",
        xp: (stu.dollars || 0) * 10,
        streak: 0,
        bestStreak: 0,
        badges: [],
        team: "Alpha Hamsters",
        totalAnswered: 0,
        totalCorrect: 0,
      });
    });
  });

  return { classes: hsClasses, students: hsStudents };
}

interface CloudRoomState {
  roomCode: string;
  updatedAt: number;
  questionIndex: number;
  totalQuestions: number;
  activeQuestion: {
    id: string;
    text: string;
    options: Record<AnswerChoice, string>;
    correctAnswer: AnswerChoice;
  };
  revealed: boolean;
  students: {
    id: string;
    name: string;
    cardNumber: number;
  }[];
  responses: Record<string, ScannedResponse>;
  phoneConnected?: boolean;
  lastPhonePingAt?: number;
  remoteCommand?: {
    type: "reveal" | "next" | "prev" | "reset";
    nonce: number;
  } | null;
}

export const HamScan: React.FC<HamScanProps> = ({ onViewChange, initialGame }) => {
  const { user } = useAuth();

  // Detect if launched via QR code (?game=hamscan&scanRoom=XXXXXX)
  const initialUrlRoom = useMemo(() => {
    if (initialGame?.scanRoom) {
      return String(initialGame.scanRoom).trim().toUpperCase().slice(0, 6);
    }
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const r = params.get("scanRoom") || (params.get("game") === "hamscan" ? params.get("room") : null);
      if (r) return r.trim().toUpperCase().slice(0, 6);
    }
    return "";
  }, [initialGame]);

  const [activeNav, setActiveNav] = useState<NavSection>("live-session");
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isPhoneScannerMode, setIsPhoneScannerMode] = useState<boolean>(Boolean(initialUrlRoom));
  const [phoneRoomInput, setPhoneRoomInput] = useState<string>(initialUrlRoom);
  const [activePhoneRoomCode, setActivePhoneRoomCode] = useState<string>(initialUrlRoom);
  const [showJoinPhoneModal, setShowJoinPhoneModal] = useState<boolean>(false);

  // Load initial Class Rewards classes synchronously (never fall back to hardcoded 6A2/7A1/8B mock classes)
  const initialDojoClasses = useMemo(() => {
    const saved = getBestSavedClasses(user?.uid).filter(
      (c) => c && !c.deletedAt && !isDefaultMockClasses([c])
    );
    return saved;
  }, [user?.uid]);

  const [dojoClassesList, setDojoClassesList] = useState<DojoClass[]>(initialDojoClasses);
  const dojoClassesRef = useRef<DojoClass[]>(initialDojoClasses);

  const initialConverted = useMemo(
    () => convertDojoClassesToHamScan(initialDojoClasses),
    [initialDojoClasses]
  );

  const [classes, setClasses] = useState<HamScanClass[]>(initialConverted.classes);
  const [students, setStudents] = useState<HamScanStudent[]>(initialConverted.students);

  const [selectedClassId, setSelectedClassId] = useState<string>(() => {
    try {
      const savedId = localStorage.getItem(STORAGE_KEYS.selectedClassId);
      if (savedId && initialConverted.classes.some((c) => c.id === savedId)) {
        return savedId;
      }
    } catch {}
    return initialConverted.classes[0]?.id || "";
  });

  // Player Roster Modal State (Matches Name Picker Player Roster)
  const [isPlayerRosterModalOpen, setIsPlayerRosterModalOpen] = useState<boolean>(false);
  const [rosterModalTab, setRosterModalTab] = useState<"manual" | "classes">("classes");
  const [rosterManualInput, setRosterManualInput] = useState<string>("");
  const [rosterModalClassId, setRosterModalClassId] = useState<string>("");
  const [checkedStudentIdsByClass, setCheckedStudentIdsByClass] = useState<Record<string, string[]>>({});
  const [customRosterOverride, setCustomRosterOverride] = useState<{
    title: string;
    students: HamScanStudent[];
  } | null>(null);

  // Synchronize with Class Rewards across LocalStorage, IndexedDB, Server, and Firestore
  useEffect(() => {
    let cancelled = false;

    const syncFromClassRewards = async () => {
      const uid = user?.uid;
      const email = user?.email;

      const localScan = scanAllLocalClassBackups<DojoClass>(uid, isDefaultMockClasses);
      const localSnapshot =
        localScan && Array.isArray(localScan.classes) && localScan.classes.length > 0
          ? {
              userId: uid || undefined,
              email: email || undefined,
              classes: localScan.classes,
              updatedAt: localScan.updatedAt || 0,
              intentionalEmptyReset: false,
            }
          : null;

      const [idbSnap, serverSnap, cloudResult] = await Promise.all([
        readClassSnapshotFromIDB(uid).catch(() => null),
        uid || email ? fetchClassSnapshotFromServer(uid, email).catch(() => null) : Promise.resolve(null),
        uid ? fetchClassSnapshotFromFirestore(uid, 3500).catch(() => null) : Promise.resolve(null),
      ]);

      if (cancelled) return;

      const winner = pickBestClassSnapshot<DojoClass>(
        [
          { source: "firestore", snapshot: (cloudResult?.snapshot as any) || null },
          { source: "server", snapshot: (serverSnap as any) || null },
          { source: "idb", snapshot: (idbSnap as any) || null },
          { source: "local", snapshot: localSnapshot },
        ],
        isDefaultMockClasses
      );

      const savedFallback = getBestSavedClasses(uid);
      const rawResolved: DojoClass[] =
        winner && Array.isArray(winner.snapshot.classes) && winner.snapshot.classes.length > 0
          ? sortClassesByName<DojoClass>(winner.snapshot.classes)
          : savedFallback;

      const resolvedDojo = rawResolved.filter(
        (c) => c && !c.deletedAt && !isDefaultMockClasses([c])
      );

      dojoClassesRef.current = resolvedDojo;
      setDojoClassesList(resolvedDojo);
      const converted = convertDojoClassesToHamScan(resolvedDojo);

      setClasses(converted.classes);
      setStudents(converted.students);
      setSelectedClassId((prev) => {
        if (prev && converted.classes.some((c) => c.id === prev)) {
          return prev;
        }
        try {
          const savedId = localStorage.getItem(STORAGE_KEYS.selectedClassId);
          if (savedId && converted.classes.some((c) => c.id === savedId)) {
            return savedId;
          }
        } catch {}
        return converted.classes[0]?.id || "";
      });
    };

    syncFromClassRewards();

    return () => {
      cancelled = true;
    };
  }, [user?.uid, user?.email]);

  useEffect(() => {
    if (!selectedClassId) return;
    try {
      localStorage.setItem(STORAGE_KEYS.selectedClassId, selectedClassId);
    } catch {}
  }, [selectedClassId]);

  // Persist any class/student additions or deletions made inside HamScan back to Class Rewards
  const persistUpdatedDojoClasses = useCallback(
    (nextDojoList: DojoClass[]) => {
      const sorted = sortClassesByName<DojoClass>(nextDojoList);
      dojoClassesRef.current = sorted;
      setDojoClassesList(sorted);
      const converted = convertDojoClassesToHamScan(sorted);
      setClasses(converted.classes);
      setStudents(converted.students);

      const now = Date.now();
      const uid = user?.uid;
      const email = user?.email;
      saveClassesToLocalStorage(sorted, uid, now, false);
      writeClassSnapshotToIDB(uid, {
        userId: uid || undefined,
        email: email || undefined,
        classes: sorted,
        updatedAt: now,
        intentionalEmptyReset: false,
      }).catch(() => {});
      if (uid && !user?.isAnonymous) {
        pushClassSnapshotToServerReliable(uid, {
          email,
          classes: sorted,
          updatedAt: now,
          intentionalEmptyReset: false,
        }).catch(() => {});
        syncClassSnapshotToFirestore(uid, {
          classes: sorted,
          updatedAt: now,
          intentionalEmptyReset: false,
        }).catch(() => {});
      }
    },
    [user?.uid, user?.email, user?.isAnonymous]
  );

  // Track native Fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullScreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const [questions, setQuestions] = useState<HamScanQuestion[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.questions);
      const loaded = saved ? JSON.parse(saved) : INITIAL_HAMSCAN_QUESTIONS;
      if (!Array.isArray(loaded)) return INITIAL_HAMSCAN_QUESTIONS;
      return loaded.filter(
        (q: any) => q && typeof q.id === "string" && !PREMADE_QUESTION_IDS.has(q.id)
      );
    } catch {
      return INITIAL_HAMSCAN_QUESTIONS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.questions, JSON.stringify(questions));
    } catch {}
  }, [questions]);

  // Host Live Session State
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState<number>(0);
  const [hideNamesOnProjector, setHideNamesOnProjector] = useState<boolean>(false);
  const [allowRescanUpdate] = useState<boolean>(true);
  const [isScannerModalOpen, setIsScannerModalOpen] = useState<boolean>(false);
  const [showConfetti, setShowConfetti] = useState<boolean>(false);
  const [roomCode] = useState<string>(() => {
    if (initialUrlRoom) return initialUrlRoom;
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  });

  const [sessionResults, setSessionResults] = useState<Record<string, QuestionSessionResult>>({});
  const [phoneConnected, setPhoneConnected] = useState<boolean>(false);
  const [lastPhonePingAt, setLastPhonePingAt] = useState<number | null>(null);
  const lastProcessedCommandNonceRef = useRef<number>(0);

  // Roster & Questions Editor State
  const [newClassName, setNewClassName] = useState("");
  const [newStudentName, setNewStudentName] = useState("");
  const [bulkStudentsText, setBulkStudentsText] = useState("");
  const [showBulkAddStudents, setShowBulkAddStudents] = useState(false);

  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [qText, setQText] = useState("");
  const [optA, setOptA] = useState("");
  const [optB, setOptB] = useState("");
  const [optC, setOptC] = useState("");
  const [optD, setOptD] = useState("");
  const [correctAns, setCorrectAns] = useState<AnswerChoice>("A");

  // Import custom questions if launched from Universal Game Creator / Library / GameModeModal
  useEffect(() => {
    const rawCustom = initialGame?.customQuestions || initialGame?.questions;
    if (Array.isArray(rawCustom) && rawCustom.length > 0) {
      const converted: HamScanQuestion[] = rawCustom
        .map((q: any, idx: number) => {
          const text = String(q?.question || q?.text || q?.prompt || "").trim();
          if (!text) return null;
          const opts = Array.isArray(q?.options) ? q.options : [];
          const getOpt = (i: number, fallback: string) => {
            const raw = opts[i];
            if (typeof raw === "string" && raw.trim()) return raw.trim();
            if (raw && typeof raw === "object" && raw.text) return String(raw.text).trim();
            return fallback;
          };
          const letters: AnswerChoice[] = ["A", "B", "C", "D"];
          let corr: AnswerChoice = "A";
          if (typeof q?.answerIndex === "number" && letters[q.answerIndex]) {
            corr = letters[q.answerIndex];
          } else if (typeof q?.correctIndex === "number" && letters[q.correctIndex]) {
            corr = letters[q.correctIndex];
          } else if (typeof q?.correct === "number" && letters[q.correct]) {
            corr = letters[q.correct];
          } else if (typeof q?.correctAnswer === "string") {
            const up = q.correctAnswer.trim().toUpperCase();
            if (letters.includes(up as AnswerChoice)) {
              corr = up as AnswerChoice;
            } else {
              const matchIdx = opts.findIndex(
                (o: any) => String(typeof o === "string" ? o : o?.text || "").trim() === q.correctAnswer.trim()
              );
              if (matchIdx >= 0 && letters[matchIdx]) corr = letters[matchIdx];
            }
          } else if (typeof q?.correctAnswerText === "string" && q.correctAnswerText.trim()) {
            const matchIdx = opts.findIndex(
              (o: any) => String(typeof o === "string" ? o : o?.text || "").trim() === q.correctAnswerText.trim()
            );
            if (matchIdx >= 0 && letters[matchIdx]) corr = letters[matchIdx];
          }
          return {
            id: `q-custom-${idx}-${Date.now()}`,
            folderId: "General",
            type: "Multiple Choice" as const,
            text,
            options: {
              A: getOpt(0, "Option A"),
              B: getOpt(1, "Option B"),
              C: getOpt(2, "Option C"),
              D: getOpt(3, "Option D"),
            },
            correctAnswer: corr,
            explanation: "",
            difficulty: "Medium" as const,
            topic: String(initialGame?.title || initialGame?.name || initialGame?.topic || "Custom"),
            cefr: "B1" as const,
            timeLimit: 30,
            points: 100,
          };
        })
        .filter(Boolean) as HamScanQuestion[];

      if (converted.length > 0) {
        setQuestions(converted);
        setCurrentQuestionIndex(0);
      }
    }
  }, [initialGame]);

  const activeClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || classes[0],
    [classes, selectedClassId]
  );

  const classStudents = useMemo(() => {
    if (customRosterOverride) {
      return customRosterOverride.students;
    }
    const allInClass = students
      .filter((s) => s.classId === activeClass?.id)
      .sort((a, b) => a.cardNumber - b.cardNumber);
    const checkedIds = activeClass?.id ? checkedStudentIdsByClass[activeClass.id] : undefined;
    if (Array.isArray(checkedIds)) {
      const idSet = new Set(checkedIds);
      return allInClass.filter((s) => idSet.has(s.id));
    }
    return allInClass;
  }, [students, activeClass, customRosterOverride, checkedStudentIdsByClass]);

  const openPlayerRosterModal = useCallback(() => {
    const initialClassId = activeClass?.id || dojoClassesList[0]?.id || "";
    setRosterModalClassId(initialClassId);
    setRosterModalTab(dojoClassesList.length > 0 ? "classes" : "manual");
    setRosterManualInput(classStudents.map((s) => s.name).join("\n"));
    setCheckedStudentIdsByClass((prev) => {
      const next = { ...prev };
      dojoClassesList.forEach((cls) => {
        const cid = String(cls.id);
        if (!next[cid]) {
          const clsStudents = students.filter((s) => s.classId === cid);
          next[cid] = clsStudents.map((s) => s.id);
        }
      });
      return next;
    });
    setIsPlayerRosterModalOpen(true);
  }, [activeClass?.id, dojoClassesList, classStudents, students]);

  const activeQuestion =
    questions[Math.min(currentQuestionIndex, Math.max(0, questions.length - 1))] || questions[0];

  const currentQuestionResult: QuestionSessionResult = useMemo(() => {
    if (!activeQuestion) {
      return { questionId: "", responses: {}, revealed: false, startedAt: Date.now() };
    }
    return (
      sessionResults[activeQuestion.id] || {
        questionId: activeQuestion.id,
        responses: {},
        revealed: false,
        startedAt: Date.now(),
      }
    );
  }, [sessionResults, activeQuestion]);

  const handleRecordScannedResponses = useCallback(
    (batch: ScannedResponse[]) => {
      if (!activeQuestion) return;
      setSessionResults((prev) => {
        const existing = prev[activeQuestion.id] || {
          questionId: activeQuestion.id,
          responses: {},
          revealed: false,
          startedAt: Date.now(),
        };
        const nextResponses = { ...existing.responses };
        batch.forEach((item) => {
          const matchedStu = classStudents.find((s) => s.cardNumber === item.cardNumber);
          const targetId = matchedStu ? matchedStu.id : item.studentId || `card_${item.cardNumber}`;
          nextResponses[targetId] = {
            ...item,
            studentId: targetId,
          };
        });

        return {
          ...prev,
          [activeQuestion.id]: {
            ...existing,
            responses: nextResponses,
          },
        };
      });
    },
    [activeQuestion, classStudents]
  );

  const handleToggleReveal = useCallback(
    (forceState?: boolean) => {
      if (!activeQuestion) return;
      const nextRevealed =
        typeof forceState === "boolean" ? forceState : !currentQuestionResult.revealed;

      setSessionResults((prev) => {
        const existing = prev[activeQuestion.id] || {
          questionId: activeQuestion.id,
          responses: {},
          revealed: false,
          startedAt: Date.now(),
        };
        return {
          ...prev,
          [activeQuestion.id]: {
            ...existing,
            revealed: nextRevealed,
          },
        };
      });

      if (nextRevealed) {
        setShowConfetti(true);
        window.setTimeout(() => setShowConfetti(false), 3200);
      }
    },
    [activeQuestion, currentQuestionResult.revealed]
  );

  const handleClearCurrentQuestionResponses = useCallback(() => {
    if (!activeQuestion) return;
    setSessionResults((prev) => ({
      ...prev,
      [activeQuestion.id]: {
        questionId: activeQuestion.id,
        responses: {},
        revealed: false,
        startedAt: Date.now(),
      },
    }));
  }, [activeQuestion]);

  // ============================================================================
  // HOST REAL-TIME FIRESTORE SYNC (Host computer <-> Teacher Smartphone Scanner)
  // ============================================================================
  const isPublishingFromHostRef = useRef(false);

  // 1. Host publishes current question, student roster, and responses to Firestore room
  useEffect(() => {
    if (isPhoneScannerMode || !activeQuestion || !roomCode) return;

    const roomDocRef = doc(db, "ttt_rooms", `hamscan_${roomCode}`);
    isPublishingFromHostRef.current = true;

    const payload: Partial<CloudRoomState> = {
      roomCode,
      updatedAt: Date.now(),
      questionIndex: currentQuestionIndex,
      totalQuestions: questions.length,
      activeQuestion: {
        id: activeQuestion.id,
        text: activeQuestion.text,
        options: activeQuestion.options,
        correctAnswer: activeQuestion.correctAnswer,
      },
      revealed: currentQuestionResult.revealed,
      students: classStudents.map((s) => ({
        id: s.id,
        name: s.name,
        cardNumber: s.cardNumber,
      })),
      responses: currentQuestionResult.responses,
    };

    setDoc(roomDocRef, payload, { merge: true }).catch(() => {});
  }, [
    isPhoneScannerMode,
    roomCode,
    currentQuestionIndex,
    questions.length,
    activeQuestion,
    currentQuestionResult.revealed,
    currentQuestionResult.responses,
    classStudents,
  ]);

  // 2. Host listens for scanned responses and remote control commands from Teacher's Phone
  useEffect(() => {
    if (isPhoneScannerMode || !roomCode) return;

    const roomDocRef = doc(db, "ttt_rooms", `hamscan_${roomCode}`);
    const unsub = onSnapshot(
      roomDocRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as CloudRoomState;

        if (data.phoneConnected) {
          setPhoneConnected(true);
          if (data.lastPhonePingAt) setLastPhonePingAt(data.lastPhonePingAt);
        }

        // Merge any new responses scanned by the phone for the active question
        // Automatically connect universal cardNumber (1..60) to the matching student in classStudents
        if (
          data.activeQuestion?.id &&
          activeQuestion &&
          data.activeQuestion.id === activeQuestion.id &&
          data.responses
        ) {
          const incomingList = Object.values(data.responses);
          if (incomingList.length > 0) {
            setSessionResults((prev) => {
              const existing = prev[activeQuestion.id] || {
                questionId: activeQuestion.id,
                responses: {},
                revealed: false,
                startedAt: Date.now(),
              };
              let changed = false;
              const merged = { ...existing.responses };
              incomingList.forEach((item) => {
                const matchedStu = classStudents.find((s) => s.cardNumber === item.cardNumber);
                const key = matchedStu ? matchedStu.id : item.studentId || `card_${item.cardNumber}`;
                const curr = merged[key];
                if (!curr || curr.answer !== item.answer || curr.timestamp < item.timestamp) {
                  merged[key] = {
                    ...item,
                    studentId: key,
                  };
                  changed = true;
                }
              });
              if (!changed) return prev;
              return {
                ...prev,
                [activeQuestion.id]: {
                  ...existing,
                  responses: merged,
                },
              };
            });
          }
        }

        // Process remote commands (Reveal / Next / Prev / Reset) tapped on the teacher's phone
        if (
          data.remoteCommand &&
          data.remoteCommand.nonce > lastProcessedCommandNonceRef.current
        ) {
          lastProcessedCommandNonceRef.current = data.remoteCommand.nonce;
          const cmd = data.remoteCommand.type;
          if (cmd === "reveal") {
            handleToggleReveal(true);
          } else if (cmd === "next") {
            setCurrentQuestionIndex((prev) =>
              Math.min(questions.length - 1, prev + 1)
            );
          } else if (cmd === "prev") {
            setCurrentQuestionIndex((prev) => Math.max(0, prev - 1));
          } else if (cmd === "reset") {
            handleClearCurrentQuestionResponses();
          }
        }
      },
      () => {}
    );

    return () => unsub();
  }, [
    isPhoneScannerMode,
    roomCode,
    activeQuestion,
    questions.length,
    classStudents,
    handleToggleReveal,
    handleClearCurrentQuestionResponses,
  ]);

  // ============================================================================
  // ROSTER & QUESTIONS MANAGEMENT HANDLERS (Two-Way Synced with Class Rewards)
  // ============================================================================
  const handleAddClass = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newClassName.trim();
    if (!trimmed) return;
    const newId = `class_${Date.now()}`;
    const createdDojo: DojoClass = {
      id: newId,
      name: trimmed,
      icon: "🌟",
      grade: "Class",
      students: [],
    };
    const nextDojo = [...dojoClassesRef.current, createdDojo];
    persistUpdatedDojoClasses(nextDojo);
    setSelectedClassId(newId);
    setNewClassName("");
  };

  const handleAddStudent = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newStudentName.trim();
    if (!trimmed || !activeClass) return;

    const nextDojo = dojoClassesRef.current.map((cls) => {
      if (String(cls.id) !== activeClass.id) return cls;
      const existingStudents = Array.isArray(cls.students) ? cls.students : [];
      const nextNum = ((existingStudents.length) % 50) + 1;
      return {
        ...cls,
        students: [
          ...existingStudents,
          {
            id: `stu_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: trimmed,
            dollars: 0,
            number: nextNum,
          },
        ],
      };
    });

    persistUpdatedDojoClasses(nextDojo);
    setNewStudentName("");
  };

  const handleBulkAddStudents = () => {
    if (!activeClass || !bulkStudentsText.trim()) return;
    const lines = bulkStudentsText
      .split(/\r?\n|,/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const nextDojo = dojoClassesRef.current.map((cls) => {
      if (String(cls.id) !== activeClass.id) return cls;
      const existingStudents = Array.isArray(cls.students) ? cls.students : [];
      const added = lines.map((name, idx) => ({
        id: `stu_${Date.now()}_${idx}`,
        name,
        dollars: 0,
        number: ((existingStudents.length + idx) % 50) + 1,
      }));
      return {
        ...cls,
        students: [...existingStudents, ...added],
      };
    });

    persistUpdatedDojoClasses(nextDojo);
    setBulkStudentsText("");
    setShowBulkAddStudents(false);
  };

  const handleDeleteStudent = (studentId: string) => {
    if (!activeClass) return;
    const nextDojo = dojoClassesRef.current.map((cls) => {
      if (String(cls.id) !== activeClass.id) return cls;
      return {
        ...cls,
        students: (cls.students || []).filter((s) => String(s.id) !== studentId),
      };
    });
    persistUpdatedDojoClasses(nextDojo);
  };

  const handleSaveQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!qText.trim()) return;

    const payload: HamScanQuestion = {
      id: editingQuestionId || `q-${Date.now()}`,
      folderId: "General",
      type: "Multiple Choice",
      text: qText.trim(),
      options: {
        A: optA.trim() || "Option A",
        B: optB.trim() || "Option B",
        C: optC.trim() || "Option C",
        D: optD.trim() || "Option D",
      },
      correctAnswer: correctAns,
      explanation: "",
      difficulty: "Medium",
      topic: "General",
      cefr: "B1",
      timeLimit: 30,
      points: 100,
    };

    if (editingQuestionId) {
      setQuestions((prev) => prev.map((q) => (q.id === editingQuestionId ? payload : q)));
    } else {
      setQuestions((prev) => [...prev, payload]);
    }

    setEditingQuestionId(null);
    setQText("");
    setOptA("");
    setOptB("");
    setOptC("");
    setOptD("");
    setCorrectAns("A");
  };

  const handleEditQuestion = (q: HamScanQuestion) => {
    setEditingQuestionId(q.id);
    setQText(q.text);
    setOptA(q.options.A);
    setOptB(q.options.B);
    setOptC(q.options.C);
    setOptD(q.options.D);
    setCorrectAns(q.correctAnswer);
  };

  const handleDeleteQuestion = (id: string) => {
    setQuestions((prev) => prev.filter((q) => q.id !== id));
    setCurrentQuestionIndex(0);
  };

  // Connect any scanned card number (1..60) automatically to the student with that cardNumber in the active class
  const getStudentResponse = useCallback(
    (stu: HamScanStudent): ScannedResponse | undefined => {
      const direct = currentQuestionResult.responses[stu.id];
      if (direct) return direct;
      return Object.values(currentQuestionResult.responses).find(
        (r) => r.cardNumber === stu.cardNumber
      );
    },
    [currentQuestionResult.responses]
  );

  const matchedClassResponses = useMemo(() => {
    const list: ScannedResponse[] = [];
    classStudents.forEach((stu) => {
      const resp = getStudentResponse(stu);
      if (resp) list.push(resp);
    });
    return list;
  }, [classStudents, getStudentResponse]);

  const liveAnswerDistribution = useMemo(() => {
    const counts: Record<AnswerChoice, number> = { A: 0, B: 0, C: 0, D: 0 };
    matchedClassResponses.forEach((r) => {
      counts[r.answer] = (counts[r.answer] || 0) + 1;
    });
    return counts;
  }, [matchedClassResponses]);

  const totalLiveResponses = matchedClassResponses.length;

  // ============================================================================
  // FULL-SCREEN MOBILE PHONE SCANNER MODE (When opened on Teacher's Smartphone)
  // ============================================================================
  if (isPhoneScannerMode && activePhoneRoomCode) {
    return (
      <MobilePhoneScannerHUD
        roomCode={activePhoneRoomCode}
        fallbackStudents={classStudents}
        fallbackQuestion={activeQuestion}
        onExitPhoneMode={() => {
          setIsPhoneScannerMode(false);
          setActivePhoneRoomCode("");
        }}
      />
    );
  }

  return (
    <div className="min-h-screen w-full bg-slate-100 text-slate-900 flex flex-col font-sans">
      {showConfetti && <Confetti recycle={false} numberOfPieces={220} />}

      {/* Camera & Phone QR Pairing Modal */}
      {activeQuestion && (
        <HamScanCameraModal
          isOpen={isScannerModalOpen}
          onClose={() => setIsScannerModalOpen(false)}
          students={classStudents}
          activeQuestion={activeQuestion}
          currentResponses={currentQuestionResult.responses}
          onRecordResponses={handleRecordScannedResponses}
          allowRescanUpdate={allowRescanUpdate}
          roomCode={roomCode}
          phoneConnected={phoneConnected}
          lastPhonePingAt={lastPhonePingAt}
        />
      )}

      {/* Modal to manually type Room Code on a Phone */}
      {showJoinPhoneModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                Use This Device as Phone Scanner
              </h3>
              <button
                onClick={() => setShowJoinPhoneModal(false)}
                className="text-slate-400 hover:text-slate-700 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Enter the 6-character <strong>Room Code</strong> displayed on your computer or smartboard screen to connect this phone&apos;s camera as a wireless scanner and remote.
            </p>
            <div className="space-y-3">
              <input
                type="text"
                value={phoneRoomInput}
                onChange={(e) => setPhoneRoomInput(e.target.value.toUpperCase().slice(0, 6))}
                placeholder="Enter 6-digit Room Code (e.g. K7M9P2)"
                className="w-full px-4 py-3 rounded-xl border border-slate-300 font-mono text-lg font-bold uppercase tracking-widest text-center text-slate-900 focus:outline-none focus:border-blue-600"
              />
              <button
                onClick={() => {
                  const clean = phoneRoomInput.trim().toUpperCase();
                  if (!clean) return;
                  setActivePhoneRoomCode(clean);
                  setIsPhoneScannerMode(true);
                  setShowJoinPhoneModal(false);
                }}
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm transition cursor-pointer"
              >
                Launch Mobile Camera Scanner
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Player Roster Modal (Matches Name Picker Player Roster — Enter Names & Choose from Classes) */}
      {isPlayerRosterModalOpen && (() => {
        const modalClass =
          dojoClassesList.find((c) => String(c.id) === rosterModalClassId) ||
          dojoClassesList[0] ||
          null;
        const modalClassAllStudents = modalClass
          ? students
              .filter((s) => s.classId === String(modalClass.id))
              .sort((a, b) => a.cardNumber - b.cardNumber)
          : [];
        const currentClassCheckedIds = modalClass
          ? checkedStudentIdsByClass[String(modalClass.id)] ??
            modalClassAllStudents.map((s) => s.id)
          : [];
        const manualLinesCount = rosterManualInput
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean).length;
        const headerCount =
          rosterModalTab === "manual" ? manualLinesCount : currentClassCheckedIds.length;

        const handleSelectModalClass = (cls: DojoClass) => {
          const cid = String(cls.id);
          setRosterModalClassId(cid);
          const clsStudents = students
            .filter((s) => s.classId === cid)
            .sort((a, b) => a.cardNumber - b.cardNumber);
          const checkedIds =
            checkedStudentIdsByClass[cid] ?? clsStudents.map((s) => s.id);
          const checkedSet = new Set(checkedIds);
          setRosterManualInput(
            clsStudents
              .filter((s) => checkedSet.has(s.id))
              .map((s) => s.name)
              .join("\n")
          );
        };

        const handleToggleModalStudent = (stuId: string) => {
          if (!modalClass) return;
          const cid = String(modalClass.id);
          const currentList =
            checkedStudentIdsByClass[cid] ??
            modalClassAllStudents.map((s) => s.id);
          const exists = currentList.includes(stuId);
          const updated = exists
            ? currentList.filter((id) => id !== stuId)
            : [...currentList, stuId];
          setCheckedStudentIdsByClass((prev) => ({
            ...prev,
            [cid]: updated,
          }));
          const updatedSet = new Set(updated);
          setRosterManualInput(
            modalClassAllStudents
              .filter((s) => updatedSet.has(s.id))
              .map((s) => s.name)
              .join("\n")
          );
        };

        const handleSelectAllModalStudents = (selectAll: boolean) => {
          if (!modalClass) return;
          const cid = String(modalClass.id);
          const updated = selectAll ? modalClassAllStudents.map((s) => s.id) : [];
          setCheckedStudentIdsByClass((prev) => ({
            ...prev,
            [cid]: updated,
          }));
          setRosterManualInput(
            selectAll ? modalClassAllStudents.map((s) => s.name).join("\n") : ""
          );
        };

        const handleSavePlayerRoster = () => {
          if (rosterModalTab === "classes" && modalClass) {
            setCustomRosterOverride(null);
            setSelectedClassId(String(modalClass.id));
          } else {
            const list = rosterManualInput
              .split("\n")
              .map((s) => s.trim())
              .filter((s) => s.length > 0);
            if (list.length > 0) {
              const customStudents: HamScanStudent[] = list.map((name, idx) => {
                const cardNum = Math.min(60, idx + 1);
                return {
                  id: `custom-stu-${cardNum}-${idx}`,
                  name,
                  studentNumber: `S-${String(cardNum).padStart(2, "0")}`,
                  classId: "custom-roster",
                  cardNumber: cardNum,
                  avatarColor: "#2563EB",
                  xp: 0,
                  streak: 0,
                  bestStreak: 0,
                  badges: [],
                  team: "Alpha Hamsters",
                  totalAnswered: 0,
                  totalCorrect: 0,
                };
              });
              setCustomRosterOverride({
                title: "Custom Roster",
                students: customStudents,
              });
            }
          }
          setIsPlayerRosterModalOpen(false);
        };

        return (
          <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md p-4 sm:p-6 flex flex-col items-center justify-center overflow-y-auto">
            <div className="bg-slate-900 border-2 border-slate-700 p-5 sm:p-7 rounded-3xl w-full max-w-2xl shadow-2xl relative flex flex-col max-h-[90vh] text-white">
              {/* HEADER */}
              <div className="flex items-center justify-between pb-4 border-b border-slate-800 shrink-0">
                <div className="flex items-center gap-3">
                  <h2 className="text-2xl text-white font-bold tracking-tight">
                    Player Roster
                  </h2>
                  <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-slate-800 text-emerald-400 border border-slate-700">
                    {headerCount}
                  </span>
                </div>
                <button
                  onClick={() => setIsPlayerRosterModalOpen(false)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Close"
                >
                  <X size={20} />
                </button>
              </div>

              {/* TABS: ENTER NAMES / CHOOSE FROM CLASSES */}
              <div className="flex items-center gap-2 my-4 p-1 bg-slate-950 rounded-2xl border border-slate-800 shrink-0">
                <button
                  type="button"
                  onClick={() => setRosterModalTab("manual")}
                  className={`flex-1 py-2.5 px-4 rounded-xl font-bold text-sm transition-all cursor-pointer ${
                    rosterModalTab === "manual"
                      ? "bg-rose-600 text-white shadow-md"
                      : "text-slate-400 hover:text-white hover:bg-slate-800/60"
                  }`}
                >
                  Enter Names
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setRosterModalTab("classes");
                    if (modalClass) {
                      handleSelectModalClass(modalClass);
                    }
                  }}
                  className={`flex-1 py-2.5 px-4 rounded-xl font-bold text-sm transition-all cursor-pointer ${
                    rosterModalTab === "classes"
                      ? "bg-emerald-500 text-slate-950 shadow-md"
                      : "text-slate-400 hover:text-white hover:bg-slate-800/60"
                  }`}
                >
                  Choose from Classes
                </button>
              </div>

              {/* TAB 1: ENTER NAMES */}
              {rosterModalTab === "manual" && (
                <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                  <textarea
                    className="w-full h-80 min-h-[220px] bg-slate-950 text-emerald-400 p-4 rounded-2xl border border-slate-800 focus:border-rose-500 outline-none font-mono text-sm leading-relaxed resize-none shadow-inner"
                    value={rosterManualInput}
                    onChange={(e) => setRosterManualInput(e.target.value)}
                    placeholder="Enter student names (one per line)..."
                    autoFocus
                  />
                </div>
              )}

              {/* TAB 2: CHOOSE FROM CLASSES */}
              {rosterModalTab === "classes" && (
                <div className="flex-1 flex flex-col min-h-0 overflow-hidden space-y-3">
                  {dojoClassesList.length === 0 ? (
                    <div className="flex-1 py-14 flex flex-col items-center justify-center text-center p-6 bg-slate-950/50 rounded-2xl border border-slate-800">
                      <GraduationCap size={40} className="text-slate-500 mb-3" />
                      <p className="text-base font-bold text-slate-200 mb-1">
                        Please create classes on Class Rewards section.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setIsPlayerRosterModalOpen(false);
                          onViewChange("class-rewards");
                        }}
                        className="mt-4 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-all cursor-pointer shadow-md"
                      >
                        Go to Class Rewards
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* CLASS LIST SELECTION */}
                      <div className="space-y-2 max-h-44 overflow-y-auto pr-1 shrink-0">
                        {dojoClassesList.map((cls) => {
                          const isSelected = String(cls.id) === String(modalClass?.id);
                          return (
                            <div
                              key={cls.id}
                              onClick={() => handleSelectModalClass(cls)}
                              className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                                isSelected
                                  ? "bg-emerald-950/40 border-emerald-500 shadow-xs"
                                  : "bg-slate-950/60 border-slate-800 hover:border-slate-700"
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <span className="text-2xl">{cls.icon || "🌐"}</span>
                                <div>
                                  <h4 className="font-bold text-sm text-white">{cls.name}</h4>
                                  <p className="text-xs text-slate-400">
                                    {cls.grade || "Class"} • {(cls.students || []).length} students
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                {isSelected ? (
                                  <span className="text-xs font-bold text-emerald-400 px-3 py-1 rounded-xl bg-emerald-900/50 border border-emerald-700/50 flex items-center gap-1.5">
                                    <Check size={14} className="stroke-[3]" /> Selected
                                  </span>
                                ) : (
                                  <span className="text-xs font-bold text-slate-300 px-3 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 hover:text-white transition-colors">
                                    Select
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* STUDENTS WITH CHECKMARKS FOR SELECTED CLASS */}
                      {modalClass && (
                        <div className="flex-1 flex flex-col min-h-0 bg-slate-950/70 rounded-2xl border border-slate-800/80 p-3 overflow-hidden">
                          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800/60 shrink-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-200">
                                {modalClass.name} Students
                              </span>
                              <span className="text-[11px] font-mono font-bold text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-800/50">
                                {currentClassCheckedIds.length} / {modalClassAllStudents.length}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleSelectAllModalStudents(true)}
                                className="text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 transition-colors cursor-pointer"
                              >
                                Check all
                              </button>
                              <span className="text-slate-600 text-xs">•</span>
                              <button
                                type="button"
                                onClick={() => handleSelectAllModalStudents(false)}
                                className="text-[11px] font-semibold text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                              >
                                Uncheck all
                              </button>
                            </div>
                          </div>

                          {modalClassAllStudents.length === 0 ? (
                            <p className="text-xs text-slate-500 text-center py-6">
                              No students found in this class.
                            </p>
                          ) : (
                            <div className="flex-1 overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {modalClassAllStudents.map((student) => {
                                const isChecked = currentClassCheckedIds.includes(student.id);
                                return (
                                  <div
                                    key={student.id}
                                    onClick={() => handleToggleModalStudent(student.id)}
                                    className={`flex items-center gap-2.5 p-2 rounded-xl border cursor-pointer transition-all ${
                                      isChecked
                                        ? "bg-emerald-950/30 border-emerald-600/50 text-white"
                                        : "bg-slate-900/40 border-slate-800/60 text-slate-400 hover:border-slate-700"
                                    }`}
                                  >
                                    <div
                                      className={`w-4 h-4 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
                                        isChecked
                                          ? "bg-emerald-500 border-emerald-400 text-slate-950"
                                          : "border-slate-600 bg-slate-950"
                                      }`}
                                    >
                                      {isChecked && <Check size={12} className="stroke-[3]" />}
                                    </div>
                                    <span className="text-xs font-medium break-words flex-1 leading-snug">
                                      {student.name}
                                    </span>
                                    <span className="text-[11px] font-mono font-normal text-slate-400 bg-slate-950 px-1.5 py-0.5 rounded border border-slate-800 shrink-0">
                                      #{student.cardNumber}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* FOOTER */}
              <div className="pt-4 mt-4 border-t border-slate-800 shrink-0 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsPlayerRosterModalOpen(false)}
                  className="px-6 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-bold text-sm transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSavePlayerRoster}
                  className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm flex items-center gap-2 transition cursor-pointer shadow-md"
                >
                  <Check size={16} className="stroke-[3]" />
                  <span>Update Roster</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* FULL-WIDTH 3-ZONE TOP BAR */}
      <header className="bg-white border-b border-slate-200 px-5 sm:px-8 py-3 flex items-center justify-between gap-4 print:hidden shrink-0">
        {/* Zone 1: Brand Title + Class Selector */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => onViewChange("home")}
            title="Back to Home"
            className="p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
          >
            <ArrowLeft size={18} />
          </button>
          <span className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            HamScan
          </span>
        </div>

        {/* Zone 2: 3 Essential Single-Line Navigation Links */}
        <nav className="flex items-center gap-6 text-sm font-bold">
          <button
            onClick={() => setActiveNav("live-session")}
            className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeNav === "live-session"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            Live Quiz
          </button>
          <button
            onClick={() => setActiveNav("roster-questions")}
            className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeNav === "roster-questions"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            Roster & Questions
          </button>
          <button
            onClick={() => setActiveNav("answer-cards")}
            className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeNav === "answer-cards"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            Print Cards
          </button>
        </nav>

        {/* Zone 3: Phone Scanner Pairing & Full-Screen Toggle */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => {
              setActiveNav("live-session");
              setIsScannerModalOpen(true);
            }}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0 shadow-2xs"
          >
            <QrCode size={15} />
            <span>Connect Phone Scanner ({roomCode})</span>
          </button>
          <button
            onClick={toggleFullScreen}
            title={isFullscreen ? "Exit Full Screen" : "Full Screen Mode"}
            className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            <span className="hidden sm:inline">
              {isFullscreen ? "Exit Full Screen" : "Full Screen"}
            </span>
          </button>
        </div>
      </header>

      {/* FULL-SCREEN MAIN WORKSPACE */}
      <main className="flex-1 w-full px-4 sm:px-6 py-4 flex flex-col">
        {/* ====================================================================
            TAB 1: LIVE QUIZ (Full-Screen Smartboard Stage + Live Class Roster)
           ==================================================================== */}
        {activeNav === "live-session" && !activeQuestion && (
          <div className="flex-1 bg-white border border-slate-200 rounded-3xl p-8 sm:p-12 shadow-2xs flex flex-col items-center justify-center text-center gap-6">
            <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <BookOpen size={32} />
            </div>
            <div className="max-w-lg space-y-2">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                No Multiple-Choice Questions Loaded Yet
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Open any multiple-choice game from <strong>Games Library</strong> and click <strong>Play in HamScan</strong>, or create your own multiple-choice questions right here.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => onViewChange("games")}
                className="px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold flex items-center gap-2 transition cursor-pointer shadow-2xs"
              >
                <BookOpen size={16} />
                <span>Choose a Multiple-Choice Game</span>
              </button>
              <button
                onClick={() => setActiveNav("roster-questions")}
                className="px-5 py-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-bold flex items-center gap-2 transition cursor-pointer"
              >
                <Plus size={16} />
                <span>Add Questions Manually</span>
              </button>
            </div>
          </div>
        )}

        {activeNav === "live-session" && activeQuestion && (
          <div className="flex-1 flex flex-col gap-4">
            {/* Top Controls & Player Roster Selector Bar */}
            <div className="bg-white border border-slate-200 rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 shadow-2xs shrink-0">
              <div className="flex flex-wrap items-center gap-3">
                {/* Player Roster / Class Selector Button (Opens Name Picker-style Player Roster Modal) */}
                <button
                  type="button"
                  onClick={openPlayerRosterModal}
                  className="flex items-center gap-2.5 bg-slate-50 hover:bg-blue-50/70 border border-slate-200 hover:border-blue-300 rounded-xl px-3.5 py-2 transition cursor-pointer"
                >
                  <Users size={15} className="text-blue-600 shrink-0" />
                  <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">
                    Class:
                  </span>
                  <span className="text-sm font-extrabold text-slate-900 whitespace-nowrap">
                    {customRosterOverride
                      ? customRosterOverride.title
                      : activeClass?.name || "Choose Class"}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 font-mono text-xs font-semibold tabular-nums">
                    {classStudents.length} students
                  </span>
                </button>

                {/* Live Phone Connection Status */}
                <button
                  onClick={() => setIsScannerModalOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Wifi
                    size={14}
                    className={phoneConnected ? "text-emerald-400" : "text-amber-400"}
                  />
                  <span>
                    {phoneConnected
                      ? `Phone Connected (Room ${roomCode})`
                      : `Pair Phone Scanner • Room ${roomCode}`}
                  </span>
                </button>

                <button
                  onClick={() => {
                    setPhoneRoomInput("");
                    setShowJoinPhoneModal(true);
                  }}
                  className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                  title="On your phone? Enter a Room Code here to turn this device into the camera scanner"
                >
                  <Smartphone size={14} />
                  <span>Enter Room Code on Phone</span>
                </button>
              </div>

              {/* Question Navigation & Reveal Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setCurrentQuestionIndex((p) => Math.max(0, p - 1))}
                  disabled={currentQuestionIndex === 0}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 disabled:opacity-40 text-xs font-bold text-slate-700 flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ChevronLeft size={15} />
                  <span>Prev</span>
                </button>

                <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-mono font-bold text-slate-800 tabular-nums">
                  Question {currentQuestionIndex + 1} / {questions.length}
                </span>

                <button
                  onClick={() =>
                    setCurrentQuestionIndex((p) => Math.min(questions.length - 1, p + 1))
                  }
                  disabled={currentQuestionIndex >= questions.length - 1}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 disabled:opacity-40 text-xs font-bold text-slate-700 flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Next</span>
                  <ChevronRight size={15} />
                </button>

                <button
                  onClick={() => handleToggleReveal()}
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                    currentQuestionResult.revealed
                      ? "bg-emerald-600 text-white"
                      : "bg-amber-500 hover:bg-amber-400 text-slate-950"
                  }`}
                >
                  {currentQuestionResult.revealed ? <EyeOff size={15} /> : <Eye size={15} />}
                  <span>
                    {currentQuestionResult.revealed ? "Hide Answer" : "Reveal Answer"}
                  </span>
                </button>

                <button
                  onClick={handleClearCurrentQuestionResponses}
                  title="Reset scanned answers for this question"
                  className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 transition cursor-pointer"
                >
                  <RotateCcw size={15} />
                </button>
              </div>
            </div>

            {/* FULL-VIEWPORT 12-COLUMN CLASSROOM STAGE */}
            <div className="flex-1 grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
              {/* Left 8 Columns: Balanced Projector Question & Large 2x2 Answer Stage */}
              <div className="xl:col-span-8 bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 lg:p-10 shadow-2xs flex flex-col justify-between gap-7">
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="px-3.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 font-mono text-xs sm:text-sm font-bold uppercase tracking-wider">
                        Question {currentQuestionIndex + 1} of {questions.length}
                      </span>
                      {(customRosterOverride || activeClass) && (
                        <button
                          type="button"
                          onClick={openPlayerRosterModal}
                          className="px-3.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-bold transition cursor-pointer"
                        >
                          {customRosterOverride
                            ? customRosterOverride.title
                            : `Class ${activeClass?.name}`}
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2 px-4 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 font-mono text-sm sm:text-base font-bold text-slate-800 tabular-nums">
                      <span>Scanned:</span>
                      <span className="text-emerald-700 font-black">
                        {totalLiveResponses} / {classStudents.length}
                      </span>
                    </div>
                  </div>

                  {/* Enlarged, Balanced Question Prompt */}
                  <div className="py-3 sm:py-5 px-2">
                    <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 leading-tight tracking-tight">
                      {activeQuestion.text}
                    </h2>
                  </div>
                </div>

                {/* 4 Balanced, High-Visibility Classroom Answer Choices Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-5 my-auto">
                  {(["A", "B", "C", "D"] as AnswerChoice[]).map((letter) => {
                    const isCorrect = activeQuestion.correctAnswer === letter;
                    const count = liveAnswerDistribution[letter] || 0;
                    const pct =
                      totalLiveResponses > 0
                        ? Math.round((count / totalLiveResponses) * 100)
                        : 0;

                    const badgeColor =
                      currentQuestionResult.revealed && isCorrect
                        ? "bg-emerald-600 text-white"
                        : letter === "A"
                        ? "bg-blue-600 text-white"
                        : letter === "B"
                        ? "bg-violet-600 text-white"
                        : letter === "C"
                        ? "bg-teal-600 text-white"
                        : "bg-amber-600 text-white";

                    const cardStyle = currentQuestionResult.revealed
                      ? isCorrect
                        ? "border-emerald-500 bg-emerald-50/80 ring-2 ring-emerald-500/20"
                        : "border-slate-200 bg-slate-50/70 opacity-75"
                      : "border-slate-200 bg-slate-50/50 hover:bg-white hover:border-blue-300";

                    return (
                      <div
                        key={letter}
                        className={`rounded-2xl border-2 px-6 py-6 sm:px-7 sm:py-7 transition flex flex-col justify-center gap-4 min-h-[140px] sm:min-h-[164px] ${cardStyle}`}
                      >
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-4 sm:gap-5 min-w-0">
                            <span
                              className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl font-mono text-2xl sm:text-3xl font-black flex items-center justify-center shrink-0 shadow-2xs ${badgeColor}`}
                            >
                              {letter}
                            </span>
                            <div className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-slate-900 leading-snug break-words">
                              {activeQuestion.options[letter]}
                            </div>
                          </div>

                          {currentQuestionResult.revealed && (
                            <div className="text-right font-mono shrink-0 tabular-nums">
                              <div className="text-xl sm:text-2xl font-black text-slate-900">
                                {count} ({pct}%)
                              </div>
                              {isCorrect && (
                                <div className="text-xs sm:text-sm font-bold text-emerald-700">
                                  ✓ Correct
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {currentQuestionResult.revealed && (
                          <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className={`h-full transition-all duration-500 ${
                                isCorrect ? "bg-emerald-500" : "bg-slate-400"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right 4 Columns: Live Student Roster with Full Student Names & Small Non-Bold Card Numbers */}
              <div className="xl:col-span-4 bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-2xs flex flex-col justify-between gap-4">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-extrabold text-slate-900">
                          {customRosterOverride
                            ? customRosterOverride.title
                            : activeClass?.name || "Class"}{" "}
                          Roster ({totalLiveResponses}/{classStudents.length})
                        </h3>
                        <button
                          type="button"
                          onClick={openPlayerRosterModal}
                          className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold transition cursor-pointer"
                        >
                          Change Class
                        </button>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Cards #1–#60 automatically connect to student numbers.
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setHideNamesOnProjector(!hideNamesOnProjector)}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {hideNamesOnProjector ? <Eye size={14} /> : <EyeOff size={14} />}
                        <span>{hideNamesOnProjector ? "Show Names" : "Hide Names"}</span>
                      </button>
                      <button
                        onClick={() => setIsScannerModalOpen(true)}
                        className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Camera size={14} />
                        <span>Open Scanner</span>
                      </button>
                    </div>
                  </div>

                  {/* Live Scanned Progress Bar */}
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-300"
                      style={{
                        width: `${
                          classStudents.length > 0
                            ? Math.round((totalLiveResponses / classStudents.length) * 100)
                            : 0
                        }%`,
                      }}
                    />
                  </div>

                  {/* Student Tiles Grid: Full Student Name Displayed + Small Non-Bold Card Number */}
                  {classStudents.length === 0 ? (
                    <div className="py-12 px-4 text-center rounded-2xl border border-dashed border-slate-200 space-y-3">
                      <p className="text-sm font-semibold text-slate-700">
                        No students selected in roster yet.
                      </p>
                      <button
                        type="button"
                        onClick={openPlayerRosterModal}
                        className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition cursor-pointer"
                      >
                        Choose from Classes / Enter Names
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[560px] overflow-y-auto pr-1">
                      {classStudents.map((stu) => {
                        const resp = getStudentResponse(stu);
                        const isCorrect =
                          resp && resp.answer === activeQuestion.correctAnswer;

                        const tileClass = !resp
                          ? "bg-slate-50/90 border-slate-200 text-slate-800"
                          : currentQuestionResult.revealed
                          ? isCorrect
                            ? "bg-emerald-50 border-emerald-500 text-emerald-950"
                            : "bg-rose-50 border-rose-400 text-rose-950"
                          : "bg-emerald-50 border-emerald-500 text-slate-900";

                        return (
                          <div
                            key={stu.id}
                            className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2.5 transition ${tileClass}`}
                          >
                            <div className="text-xs sm:text-sm font-medium leading-snug break-words flex-1 min-w-0">
                              {hideNamesOnProjector ? `Student #${stu.cardNumber}` : stu.name}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {resp && (
                                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-white border border-current/20 shadow-2xs">
                                  {currentQuestionResult.revealed ? resp.answer : "✓"}
                                </span>
                              )}
                              <span className="text-[11px] font-mono font-normal text-slate-500 bg-white/90 px-1.5 py-0.5 rounded border border-slate-200/90 tabular-nums">
                                #{stu.cardNumber}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ====================================================================
            TAB 2: SIMPLE ROSTER & QUESTIONS (Synced with Class Rewards)
           ==================================================================== */}
        {activeNav === "roster-questions" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full">
            {/* Left 5 Cols: Class & Student Roster */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5 h-fit">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <Users size={18} className="text-blue-600" />
                    <span>Class Rewards Roster & Card Numbers</span>
                  </h2>
                  <p className="text-xs text-slate-500">
                    Synced with your classes in Class Rewards. Universal cards #01–#60 automatically connect to student numbers when scanning.
                  </p>
                </div>
              </div>

              {/* Class Selector + Quick Add Class */}
              <div className="space-y-2 pb-4 border-b border-slate-200">
                <label className="text-xs font-bold text-slate-700 block">
                  Choose Class (Synced with Class Rewards)
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={activeClass?.id || ""}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-slate-900"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <form onSubmit={handleAddClass} className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={newClassName}
                    onChange={(e) => setNewClassName(e.target.value)}
                    placeholder="New class name (e.g. 6A1)"
                    className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    + Add Class
                  </button>
                </form>
              </div>

              {/* Add Student Form */}
              <form onSubmit={handleAddStudent} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newStudentName}
                  onChange={(e) => setNewStudentName(e.target.value)}
                  placeholder="Add student name..."
                  className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-blue-600"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus size={15} />
                  <span>Add Student</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowBulkAddStudents(!showBulkAddStudents)}
                  className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Bulk Paste
                </button>
              </form>

              {showBulkAddStudents && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <textarea
                    rows={3}
                    value={bulkStudentsText}
                    onChange={(e) => setBulkStudentsText(e.target.value)}
                    placeholder="Paste student names (one per line or comma-separated)..."
                    className="w-full p-2.5 rounded-lg border border-slate-200 text-xs bg-white"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowBulkAddStudents(false)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleBulkAddStudents}
                      className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold cursor-pointer"
                    >
                      Add All Names
                    </button>
                  </div>
                </div>
              )}

              {/* Student List with Full Names & Small Non-Bold Card Numbers */}
              <div className="max-h-[520px] overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-2xl">
                {classStudents.map((stu) => {
                  return (
                    <div
                      key={stu.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 transition"
                    >
                      <div className="flex items-center justify-between gap-3 flex-1 min-w-0">
                        <div className="text-sm font-medium text-slate-900 break-words leading-snug">
                          {stu.name}
                        </div>
                        <span className="text-xs font-mono font-normal text-slate-500 bg-slate-100 px-2 py-0.5 rounded border border-slate-200 shrink-0 tabular-nums">
                          #{stu.cardNumber}
                        </span>
                      </div>
                      <button
                        onClick={() => handleDeleteStudent(stu.id)}
                        className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer shrink-0"
                        title="Remove student"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right 7 Cols: Simple Quiz Questions Editor & List */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <BookOpen size={18} className="text-blue-600" />
                  <span>Quiz Questions ({questions.length})</span>
                </h2>
                <p className="text-xs text-slate-500">
                  Create or edit multiple-choice questions for your live HamScan session.
                </p>
              </div>

              {/* Clean Add / Edit Question Form */}
              <form
                onSubmit={handleSaveQuestion}
                className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">
                    {editingQuestionId ? "Edit Question" : "Add New Question"}
                  </span>
                  {editingQuestionId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingQuestionId(null);
                        setQText("");
                        setOptA("");
                        setOptB("");
                        setOptC("");
                        setOptD("");
                      }}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <input
                  type="text"
                  required
                  value={qText}
                  onChange={(e) => setQText(e.target.value)}
                  placeholder="Enter question prompt..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-blue-600"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(
                    [
                      { letter: "A" as AnswerChoice, val: optA, set: setOptA },
                      { letter: "B" as AnswerChoice, val: optB, set: setOptB },
                      { letter: "C" as AnswerChoice, val: optC, set: setOptC },
                      { letter: "D" as AnswerChoice, val: optD, set: setOptD },
                    ] as const
                  ).map((item) => (
                    <div
                      key={item.letter}
                      className={`flex items-center gap-2 p-2 rounded-xl border bg-white ${
                        correctAns === item.letter
                          ? "border-emerald-500 ring-2 ring-emerald-500/20"
                          : "border-slate-200"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setCorrectAns(item.letter)}
                        title="Click to mark as Correct Answer"
                        className={`w-8 h-8 rounded-lg font-mono text-xs font-black flex items-center justify-center shrink-0 cursor-pointer ${
                          correctAns === item.letter
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        }`}
                      >
                        {item.letter}
                      </button>
                      <input
                        type="text"
                        required
                        value={item.val}
                        onChange={(e) => item.set(e.target.value)}
                        placeholder={`Option ${item.letter}`}
                        className="flex-1 text-xs font-medium text-slate-900 focus:outline-none"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-slate-500">
                    Click A, B, C, or D next to an option to set the correct answer (currently{" "}
                    <strong className="text-emerald-700">{correctAns}</strong>).
                  </span>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
                  >
                    {editingQuestionId ? "Save Changes" : "+ Add Question"}
                  </button>
                </div>
              </form>

              {/* Questions List */}
              {questions.length === 0 ? (
                <div className="p-8 rounded-2xl border border-dashed border-slate-200 text-center space-y-3">
                  <p className="text-sm font-bold text-slate-700">
                    No custom questions added yet.
                  </p>
                  <p className="text-xs text-slate-500">
                    Use the form above to add multiple-choice questions, or launch any multiple-choice game from your Games Library in HamScan.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
                  {questions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="p-4 rounded-xl border border-slate-200 hover:border-slate-300 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="text-sm font-bold text-slate-900">
                          {idx + 1}. {q.text}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                          {(["A", "B", "C", "D"] as AnswerChoice[]).map((l) => (
                            <span
                              key={l}
                              className={
                                q.correctAnswer === l
                                  ? "font-bold text-emerald-700"
                                  : "text-slate-500"
                              }
                            >
                              {l}: {q.options[l]}
                              {q.correctAnswer === l ? " ✓" : ""}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => handleEditQuestion(q)}
                          className="p-2 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                          title="Edit question"
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          onClick={() => handleDeleteQuestion(q.id)}
                          className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          title="Delete question"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ====================================================================
            TAB 3: PRINT CARDS (6x6 HamTag Printable Answer Cards)
           ==================================================================== */}
        {activeNav === "answer-cards" && (
          <HamScanCardGenerator
            classes={classes}
            students={students}
            selectedClassId={selectedClassId}
            onSelectClassId={setSelectedClassId}
          />
        )}
      </main>
    </div>
  );
};

/* ============================================================================
 * MOBILE PHONE SCANNER HUD — Full-Screen Teacher Smartphone Camera + Remote
 * ============================================================================ */
interface MobilePhoneScannerHUDProps {
  roomCode: string;
  fallbackStudents: HamScanStudent[];
  fallbackQuestion: HamScanQuestion;
  onExitPhoneMode: () => void;
}

const MobilePhoneScannerHUD: React.FC<MobilePhoneScannerHUDProps> = ({
  roomCode,
  fallbackStudents,
  fallbackQuestion,
  onExitPhoneMode,
}) => {
  const [roomState, setRoomState] = useState<CloudRoomState | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [detections, setDetections] = useState<DetectedCardBox[]>([]);
  const [showManualSheet, setShowManualSheet] = useState(false);
  const [lastScannedBanner, setLastScannedBanner] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastBeepRef = useRef<number>(0);

  const playBeep = useCallback(() => {
    if (!soundEnabled) return;
    const now = Date.now();
    if (now - lastBeepRef.current < 180) return;
    lastBeepRef.current = now;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(920, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1380, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.09);
    } catch {}
  }, [soundEnabled]);

  // 1. Subscribe to Firestore room document & announce phoneConnected = true
  useEffect(() => {
    if (!roomCode) return;
    const roomDocRef = doc(db, "ttt_rooms", `hamscan_${roomCode}`);

    // Mark phone connected immediately
    setDoc(
      roomDocRef,
      {
        roomCode,
        phoneConnected: true,
        lastPhonePingAt: Date.now(),
      },
      { merge: true }
    ).catch(() => {});

    const unsub = onSnapshot(
      roomDocRef,
      (snap) => {
        if (snap.exists()) {
          setRoomState(snap.data() as CloudRoomState);
        }
      },
      () => {}
    );

    return () => unsub();
  }, [roomCode]);

  // 2. Start Rear Smartphone Camera
  useEffect(() => {
    let cancelled = false;
    setCameraError(null);

    navigator.mediaDevices
      ?.getUserMedia({
        video: {
          facingMode,
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setCameraError(
            err?.message ||
              "Please allow camera access on your phone to scan student cards, or tap 'Student Checklist' below to mark answers manually."
          );
        }
      });

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [facingMode]);

  const activeStudents: HamScanStudent[] = useMemo(() => {
    if (roomState?.students && roomState.students.length > 0) {
      return roomState.students.map((s) => ({
        id: s.id,
        name: s.name,
        studentNumber: `S-${s.cardNumber}`,
        classId: "live",
        cardNumber: s.cardNumber,
        avatarColor: "#2563EB",
        xp: 0,
        streak: 0,
        bestStreak: 0,
        badges: [],
        team: "Alpha Hamsters",
        totalAnswered: 0,
        totalCorrect: 0,
      }));
    }
    return fallbackStudents;
  }, [roomState?.students, fallbackStudents]);

  const activeResponses = useMemo(() => roomState?.responses || {}, [roomState?.responses]);
  const activeQ = roomState?.activeQuestion || {
    id: fallbackQuestion.id,
    text: fallbackQuestion.text,
    options: fallbackQuestion.options,
    correctAnswer: fallbackQuestion.correctAnswer,
  };

  const pushResponsesToCloud = useCallback(
    (batch: ScannedResponse[]) => {
      if (!roomCode || batch.length === 0) return;
      const roomDocRef = doc(db, "ttt_rooms", `hamscan_${roomCode}`);
      const nextMap: Record<string, ScannedResponse> = { ...activeResponses };
      batch.forEach((item) => {
        nextMap[item.studentId] = item;
      });

      setDoc(
        roomDocRef,
        {
          responses: nextMap,
          phoneConnected: true,
          lastPhonePingAt: Date.now(),
        },
        { merge: true }
      ).catch(() => {});
    },
    [roomCode, activeResponses]
  );

  const sendRemoteCommand = (type: "reveal" | "next" | "prev" | "reset") => {
    if (!roomCode) return;
    const roomDocRef = doc(db, "ttt_rooms", `hamscan_${roomCode}`);
    setDoc(
      roomDocRef,
      {
        remoteCommand: {
          type,
          nonce: Date.now(),
        },
        phoneConnected: true,
        lastPhonePingAt: Date.now(),
      },
      { merge: true }
    ).catch(() => {});
  };

  // 3. Real-Time 6x6 HamTag Optical Recognition Loop on Phone Camera
  useEffect(() => {
    const interval = window.setInterval(() => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;

      const width = 480;
      const height = 270;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, width, height);
      const result = scanCanvasForHamTags(ctx, width, height, activeStudents);
      setDetections(result.detections);

      if (result.detections.length > 0) {
        const validBatch: ScannedResponse[] = [];
        const now = Date.now();
        result.detections.forEach((d) => {
          if (d.status === "recognized") {
            const matchedStu = activeStudents.find((s) => s.cardNumber === d.cardNumber);
            const targetId = matchedStu?.id || d.studentId || `card_${d.cardNumber}`;
            const targetName = matchedStu?.name || d.studentName || `Student #${d.cardNumber}`;
            const existing =
              activeResponses[targetId] ||
              Object.values(activeResponses).find((r) => r.cardNumber === d.cardNumber);
            if (!existing || existing.answer !== d.answer) {
              validBatch.push({
                studentId: targetId,
                cardNumber: d.cardNumber,
                answer: d.answer,
                confidence: d.confidence,
                timestamp: now,
                responseTimeMs: 1800,
              });
              setLastScannedBanner(
                `#${String(d.cardNumber).padStart(2, "0")} ${targetName} → ${d.answer}`
              );
            }
          }
        });
        if (validBatch.length > 0) {
          playBeep();
          pushResponsesToCloud(validBatch);
        }
      }
    }, 250);

    return () => window.clearInterval(interval);
  }, [activeStudents, activeResponses, playBeep, pushResponsesToCloud]);

  const scannedCount = Object.keys(activeResponses).length;
  const totalCount = activeStudents.length;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col justify-between select-none overflow-hidden">
      {/* Compact Mobile Top Bar */}
      <div className="px-4 py-3 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={onExitPhoneMode}
            className="p-2 rounded-xl bg-slate-800 text-slate-200 cursor-pointer"
            title="Exit Mobile Scanner"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold text-emerald-400">
                ROOM {roomCode}
              </span>
              <span className="text-xs text-slate-400">·</span>
              <span className="text-xs font-mono font-bold text-white tabular-nums">
                Q{(roomState?.questionIndex ?? 0) + 1}/{roomState?.totalQuestions ?? 1}
              </span>
            </div>
            <div className="text-xs font-semibold text-slate-200 truncate">
              {activeQ.text}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="px-2.5 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 font-mono text-xs font-bold text-emerald-300 tabular-nums">
            {scannedCount}/{totalCount}
          </div>
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="p-2 rounded-xl bg-slate-800 text-slate-200 cursor-pointer"
          >
            {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
          <button
            onClick={() =>
              setFacingMode(facingMode === "environment" ? "user" : "environment")
            }
            className="p-2 rounded-xl bg-slate-800 text-slate-200 cursor-pointer"
            title="Flip Camera"
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      {/* Center Live Camera Viewport */}
      <div className="relative flex-1 bg-black flex items-center justify-center overflow-hidden">
        <video
          ref={videoRef}
          playsInline
          muted
          className="w-full h-full object-cover"
        />
        <canvas ref={canvasRef} className="hidden" />

        {/* Aiming Reticle Overlay */}
        <div className="pointer-events-none absolute inset-6 border-2 border-white/25 rounded-3xl flex flex-col justify-between p-4">
          <div className="flex items-center justify-between">
            <span className="px-2.5 py-1 rounded-lg bg-slate-950/80 text-[11px] font-mono text-slate-200">
              Point camera at student HamTag cards
            </span>
            {lastScannedBanner && (
              <span className="px-3 py-1 rounded-lg bg-emerald-500 text-slate-950 text-xs font-mono font-black shadow-lg">
                ✓ {lastScannedBanner}
              </span>
            )}
          </div>
        </div>

        {/* Live AR Bounding Boxes */}
        {detections.map((det) => {
          const color =
            det.status === "recognized"
              ? "border-emerald-400 bg-emerald-500/25 text-emerald-100"
              : "border-amber-400 bg-amber-500/25 text-amber-100";
          return (
            <div
              key={det.cardNumber}
              className={`absolute border-2 rounded-xl p-1.5 pointer-events-none transition-all ${color}`}
              style={{
                left: `${det.x * 100}%`,
                top: `${det.y * 100}%`,
                width: `${det.width * 100}%`,
                height: `${det.height * 100}%`,
              }}
            >
              <div className="text-xs font-mono font-black bg-slate-950/90 px-2 py-0.5 rounded inline-block">
                #{det.cardNumber} {det.studentName} → {det.answer}
              </div>
            </div>
          );
        })}

        {cameraError && (
          <div className="absolute inset-0 bg-slate-950/90 p-6 flex flex-col items-center justify-center text-center">
            <p className="text-sm font-semibold text-white max-w-sm mb-4">
              {cameraError}
            </p>
            <button
              onClick={() => setShowManualSheet(true)}
              className="px-4 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
            >
              Open Student Tap Checklist
            </button>
          </div>
        )}
      </div>

      {/* Bottom Ergonomic Thumb-Zone Remote Control Bar (Reveal Answer + Next Question) */}
      <div className="bg-slate-900 border-t border-slate-800 p-3.5 space-y-2.5 shrink-0">
        <div className="grid grid-cols-3 gap-2.5">
          <button
            onClick={() => sendRemoteCommand("prev")}
            className="min-h-[48px] rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition"
          >
            <ChevronLeft size={16} />
            <span>Prev Q</span>
          </button>

          <button
            onClick={() => sendRemoteCommand("reveal")}
            className={`min-h-[48px] rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition ${
              roomState?.revealed
                ? "bg-emerald-600 text-white"
                : "bg-amber-400 text-slate-950"
            }`}
          >
            <Eye size={16} />
            <span>{roomState?.revealed ? "Revealed ✓" : "Reveal Answer"}</span>
          </button>

          <button
            onClick={() => sendRemoteCommand("next")}
            className="min-h-[48px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition"
          >
            <span>Next Q</span>
            <ChevronRight size={16} />
          </button>
        </div>

        <button
          onClick={() => setShowManualSheet(!showManualSheet)}
          className="w-full min-h-[44px] rounded-xl bg-slate-800/90 hover:bg-slate-800 text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
        >
          <Users size={15} className="text-blue-400" />
          <span>
            {showManualSheet
              ? "Hide Student Tap List"
              : `Student Tap Checklist (${scannedCount}/${totalCount} Scanned)`}
          </span>
        </button>
      </div>

      {/* Slide-Up Student Manual Tap Drawer */}
      {showManualSheet && (
        <div className="fixed inset-x-0 bottom-0 z-50 bg-slate-900 border-t border-slate-700 rounded-t-3xl max-h-[68vh] flex flex-col shadow-2xl">
          <div className="p-4 border-b border-slate-800 flex items-center justify-between">
            <span className="text-sm font-bold text-white">
              Tap A/B/C/D for Any Student ({scannedCount}/{totalCount})
            </span>
            <button
              onClick={() => setShowManualSheet(false)}
              className="px-3 py-1 rounded-lg bg-slate-800 text-xs font-bold text-slate-300 cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {activeStudents.map((stu) => {
              const resp = activeResponses[stu.id];
              return (
                <div
                  key={stu.id}
                  className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-xs font-bold text-slate-400 mr-2 tabular-nums">
                      #{String(stu.cardNumber).padStart(2, "0")}
                    </span>
                    <span className="text-xs font-bold text-white truncate">
                      {stu.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {(["A", "B", "C", "D"] as AnswerChoice[]).map((letter) => {
                      const isSel = resp?.answer === letter;
                      return (
                        <button
                          key={letter}
                          onClick={() => {
                            playBeep();
                            pushResponsesToCloud([
                              {
                                studentId: stu.id,
                                cardNumber: stu.cardNumber,
                                answer: letter,
                                confidence: 1,
                                timestamp: Date.now(),
                                responseTimeMs: 1000,
                                isManualOverride: true,
                              },
                            ]);
                          }}
                          className={`w-9 h-9 rounded-lg font-mono text-xs font-black cursor-pointer ${
                            isSel
                              ? "bg-emerald-500 text-slate-950"
                              : "bg-slate-800 text-slate-300"
                          }`}
                        >
                          {letter}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default HamScan;
