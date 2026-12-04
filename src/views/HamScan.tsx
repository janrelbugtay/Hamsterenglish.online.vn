import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  LayoutDashboard,
  GraduationCap,
  Users,
  BookOpen,
  PlusCircle,
  Play,
  QrCode,
  BarChart3,
  Settings,
  Camera,
  CheckCircle2,
  Clock,
  Award,
  Flame,
  Zap,
  Sparkles,
  Upload,
  Download,
  Printer,
  Copy,
  Trash2,
  Edit3,
  Eye,
  EyeOff,
  Volume2,
  ChevronRight,
  ChevronLeft,
  RotateCcw,
  Pause,
  SkipForward,
  ArrowLeft,
  Search,
  FolderPlus,
  HelpCircle,
  ShieldCheck,
  Trophy,
  RefreshCw,
  FileSpreadsheet,
  FileText,
  Sliders,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import Papa from "papaparse";
import Confetti from "react-confetti";
import { ViewState } from "../types";
import hamscanBannerImg from "../assets/images/hamscan_classroom_banner_1796363160201.jpg";
import {
  AnswerChoice,
  CEFRLevel,
  DifficultyLevel,
  HAMSCAN_BADGES,
  HamScanClass,
  HamScanQuestion,
  HamScanQuiz,
  HamScanStudent,
  INITIAL_HAMSCAN_CLASSES,
  INITIAL_HAMSCAN_QUESTIONS,
  INITIAL_HAMSCAN_QUIZZES,
  INITIAL_HAMSCAN_REPORTS,
  INITIAL_HAMSCAN_STUDENTS,
  QuestionCategory,
  QuestionSessionResult,
  QuizPresentationMode,
  ScannedResponse,
  SessionReport,
  WEEKLY_ACTIVITY_SERIES,
} from "../utils/hamscanEngine";
import { HamScanCardGenerator } from "../components/HamScanCardGenerator";
import { HamScanCameraModal } from "../components/HamScanCameraModal";

type NavSection =
  | "dashboard"
  | "classes"
  | "students"
  | "library"
  | "create-quiz"
  | "live-session"
  | "answer-cards"
  | "reports"
  | "settings";

interface HamScanProps {
  onViewChange: (view: ViewState) => void;
  initialGame?: unknown;
}

const STORAGE_KEYS = {
  classes: "hamscan_classes_v1",
  students: "hamscan_students_v1",
  questions: "hamscan_questions_v1",
  quizzes: "hamscan_quizzes_v1",
  reports: "hamscan_reports_v1",
};

const PRESENTATION_MODES: {
  id: QuizPresentationMode;
  label: string;
  desc: string;
}[] = [
  {
    id: "Classic Mode",
    label: "Classic Mode",
    desc: "Teacher controls pacing, scanning, and answer revelation step by step.",
  },
  {
    id: "Speed Challenge",
    label: "Speed Challenge",
    desc: "Fast-thinking students earn bonus XP for early optical card locks.",
  },
  {
    id: "Practice Mode",
    label: "Practice Mode",
    desc: "Low-stakes formative check with immediate explanations after every scan.",
  },
  {
    id: "Exam Mode",
    label: "Exam Mode",
    desc: "Formal assessment—correct answers remain hidden until the session ends.",
  },
  {
    id: "Team Battle",
    label: "Team Battle",
    desc: "Students contribute points to their 4 hamster squads (Alpha, Turbo, Golden, Quantum).",
  },
  {
    id: "Exit Ticket",
    label: "Exit Ticket",
    desc: "Quick 3–5 question end-of-lesson comprehension check.",
  },
  {
    id: "Mystery Question",
    label: "Mystery Question",
    desc: "Hidden bonus multiplier points revealed only after all cards are scanned.",
  },
];

const QUESTION_CATEGORIES: QuestionCategory[] = [
  "Multiple Choice",
  "True or False",
  "Picture-based",
  "Vocabulary",
  "Grammar",
  "Reading Comprehension",
  "Listening Comprehension",
  "General Knowledge",
  "Mathematics",
  "Science",
  "Custom",
];

export const HamScan: React.FC<HamScanProps> = ({ onViewChange }) => {
  const [activeNav, setActiveNav] = useState<NavSection>("dashboard");

  // Persistent State
  const [classes, setClasses] = useState<HamScanClass[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.classes);
      return saved ? JSON.parse(saved) : INITIAL_HAMSCAN_CLASSES;
    } catch {
      return INITIAL_HAMSCAN_CLASSES;
    }
  });

  const [students, setStudents] = useState<HamScanStudent[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.students);
      return saved ? JSON.parse(saved) : INITIAL_HAMSCAN_STUDENTS;
    } catch {
      return INITIAL_HAMSCAN_STUDENTS;
    }
  });

  const [questions, setQuestions] = useState<HamScanQuestion[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.questions);
      return saved ? JSON.parse(saved) : INITIAL_HAMSCAN_QUESTIONS;
    } catch {
      return INITIAL_HAMSCAN_QUESTIONS;
    }
  });

  const [quizzes, setQuizzes] = useState<HamScanQuiz[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.quizzes);
      return saved ? JSON.parse(saved) : INITIAL_HAMSCAN_QUIZZES;
    } catch {
      return INITIAL_HAMSCAN_QUIZZES;
    }
  });

  const [reports, setReports] = useState<SessionReport[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.reports);
      return saved ? JSON.parse(saved) : INITIAL_HAMSCAN_REPORTS;
    } catch {
      return INITIAL_HAMSCAN_REPORTS;
    }
  });

  // Sync to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.classes, JSON.stringify(classes));
    } catch {}
  }, [classes]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.students, JSON.stringify(students));
    } catch {}
  }, [students]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.questions, JSON.stringify(questions));
    } catch {}
  }, [questions]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.quizzes, JSON.stringify(quizzes));
    } catch {}
  }, [quizzes]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.reports, JSON.stringify(reports));
    } catch {}
  }, [reports]);

  // Selected class & report state
  const [selectedClassId, setSelectedClassId] = useState<string>(
    () => classes[0]?.id || "cls-grade-4a"
  );
  const [selectedReportId, setSelectedReportId] = useState<string>(
    () => reports[0]?.id || "rep-101"
  );

  // Settings & Privacy Flags
  const [hideNamesOnProjector, setHideNamesOnProjector] = useState<boolean>(true);
  const [allowRescanUpdate, setAllowRescanUpdate] = useState<boolean>(true);
  const [autoRevealWhenAllScanned, setAutoRevealWhenAllScanned] = useState<boolean>(false);

  // Class Creation Form State
  const [newClassName, setNewClassName] = useState("");
  const [newClassGrade, setNewClassGrade] = useState("Grade 4");
  const [newClassSubject, setNewClassSubject] = useState("ESL & Science");
  const [newClassRoom, setNewClassRoom] = useState("Room 105");

  // Student Management Form State
  const [studentSearch, setStudentSearch] = useState("");
  const [newStudentName, setNewStudentName] = useState("");
  const [newStudentNumber, setNewStudentNumber] = useState("");
  const [newStudentCard, setNewStudentCard] = useState<number>(17);
  const [studentFormError, setStudentFormError] = useState<string | null>(null);

  // Question Library Form State
  const [questionSearch, setQuestionSearch] = useState("");
  const [selectedFolder, setSelectedFolder] = useState<string>("All");
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [qForm, setQForm] = useState<{
    folderId: string;
    type: QuestionCategory;
    text: string;
    A: string;
    B: string;
    C: string;
    D: string;
    correctAnswer: AnswerChoice;
    explanation: string;
    audioText: string;
    difficulty: DifficultyLevel;
    topic: string;
    cefr: CEFRLevel;
    timeLimit: number;
    points: number;
  }>({
    folderId: "ESL Grammar & Tenses",
    type: "Multiple Choice",
    text: "",
    A: "",
    B: "",
    C: "",
    D: "",
    correctAnswer: "A",
    explanation: "",
    audioText: "",
    difficulty: "Medium",
    topic: "Core Curriculum",
    cefr: "B1",
    timeLimit: 25,
    points: 100,
  });

  // Create Quiz Form State
  const [quizTitle, setQuizTitle] = useState("");
  const [quizDesc, setQuizDesc] = useState("");
  const [quizClassId, setQuizClassId] = useState(classes[0]?.id || "cls-grade-4a");
  const [quizMode, setQuizMode] = useState<QuizPresentationMode>("Classic Mode");
  const [quizQuestionIds, setQuizQuestionIds] = useState<string[]>(() =>
    questions.slice(0, 4).map((q) => q.id)
  );
  const [quizRandomizeQ, setQuizRandomizeQ] = useState(false);
  const [quizRandomizeA, setQuizRandomizeA] = useState(false);

  // Live Classroom Session State
  const [activeQuizId, setActiveQuizId] = useState<string>(
    () => quizzes[0]?.id || "quiz-esl-core"
  );
  const [liveClassId, setLiveClassId] = useState<string>(
    () => classes[0]?.id || "cls-grade-4a"
  );
  const [liveMode, setLiveMode] = useState<QuizPresentationMode>("Classic Mode");
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState<number>(0);
  const [isQuestionRunning, setIsQuestionRunning] = useState<boolean>(true);
  const [timeRemaining, setTimeRemaining] = useState<number>(25);
  const [showExplanation, setShowExplanation] = useState<boolean>(false);
  const [isScannerModalOpen, setIsScannerModalOpen] = useState<boolean>(false);
  const [showConfetti, setShowConfetti] = useState<boolean>(false);
  const [roomCode] = useState<string>(() =>
    Math.random().toString(36).substring(2, 8).toUpperCase()
  );

  // Map of questionId -> QuestionSessionResult
  const [sessionResults, setSessionResults] = useState<
    Record<string, QuestionSessionResult>
  >({});

  const activeQuiz = useMemo(
    () => quizzes.find((q) => q.id === activeQuizId) || quizzes[0],
    [quizzes, activeQuizId]
  );

  const liveClass = useMemo(
    () => classes.find((c) => c.id === liveClassId) || classes[0],
    [classes, liveClassId]
  );

  const liveStudents = useMemo(
    () =>
      students
        .filter((s) => s.classId === liveClass?.id)
        .sort((a, b) => a.cardNumber - b.cardNumber),
    [students, liveClass]
  );

  const liveQuestions = useMemo(() => {
    if (!activeQuiz) return questions;
    const list = activeQuiz.questionIds
      .map((id) => questions.find((q) => q.id === id))
      .filter((q): q is HamScanQuestion => Boolean(q));
    return list.length > 0 ? list : questions;
  }, [activeQuiz, questions]);

  const activeQuestion =
    liveQuestions[Math.min(currentQuestionIndex, Math.max(0, liveQuestions.length - 1))] ||
    questions[0];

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

  // Reset countdown timer when switching questions
  useEffect(() => {
    if (activeQuestion) {
      setTimeRemaining(activeQuestion.timeLimit || 25);
      setShowExplanation(false);
    }
  }, [activeQuestion?.id, activeQuestion?.timeLimit]);

  // Countdown interval during live session
  useEffect(() => {
    if (activeNav !== "live-session" || !isQuestionRunning || currentQuestionResult.revealed) {
      return;
    }
    const timer = window.setInterval(() => {
      setTimeRemaining((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeNav, isQuestionRunning, currentQuestionResult.revealed]);

  // Record a batch of scanned responses from the camera / simulator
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
          nextResponses[item.studentId] = item;
        });

        const allScanned =
          liveStudents.length > 0 &&
          Object.keys(nextResponses).length >= liveStudents.length;

        return {
          ...prev,
          [activeQuestion.id]: {
            ...existing,
            responses: nextResponses,
            revealed: existing.revealed || (autoRevealWhenAllScanned && allScanned),
          },
        };
      });
    },
    [activeQuestion, liveStudents.length, autoRevealWhenAllScanned]
  );

  // Reveal Answers & Award Student XP + Streaks
  const handleRevealAnswers = useCallback(() => {
    if (!activeQuestion) return;
    const currentResp = sessionResults[activeQuestion.id]?.responses || {};

    setSessionResults((prev) => ({
      ...prev,
      [activeQuestion.id]: {
        questionId: activeQuestion.id,
        responses: currentResp,
        revealed: true,
        startedAt: prev[activeQuestion.id]?.startedAt || Date.now(),
      },
    }));

    // Update student XP & streaks
    setStudents((prevStudents) =>
      prevStudents.map((stu) => {
        const r = currentResp[stu.id];
        if (!r) return stu;
        const isCorrect = r.answer === activeQuestion.correctAnswer;
        const speedBonus =
          liveMode === "Speed Challenge" && r.responseTimeMs < 3500 ? 40 : 15;
        const mysteryMultiplier = liveMode === "Mystery Question" ? 2 : 1;
        const gainedXp = isCorrect
          ? (activeQuestion.points + speedBonus) * mysteryMultiplier
          : 20;
        const nextStreak = isCorrect ? stu.streak + 1 : 0;
        return {
          ...stu,
          xp: stu.xp + gainedXp,
          streak: nextStreak,
          bestStreak: Math.max(stu.bestStreak, nextStreak),
          totalAnswered: stu.totalAnswered + 1,
          totalCorrect: stu.totalCorrect + (isCorrect ? 1 : 0),
        };
      })
    );

    setShowConfetti(true);
    window.setTimeout(() => setShowConfetti(false), 3800);
  }, [activeQuestion, sessionResults, liveMode]);

  // Save Completed Session Report
  const handleEndAndSaveSession = () => {
    if (!activeQuiz || !liveClass) return;

    const qResults = liveQuestions.map((q) => {
      const res = sessionResults[q.id]?.responses || {};
      const counts: Record<AnswerChoice, number> = { A: 0, B: 0, C: 0, D: 0 };
      let correctCount = 0;
      const missingIds: string[] = [];

      liveStudents.forEach((stu) => {
        const ans = res[stu.id]?.answer;
        if (ans) {
          counts[ans] = (counts[ans] || 0) + 1;
          if (ans === q.correctAnswer) correctCount++;
        } else {
          missingIds.push(stu.id);
        }
      });

      const answeredCount = Object.keys(res).length;
      return {
        questionId: q.id,
        questionText: q.text,
        correctAnswer: q.correctAnswer,
        accuracy: answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0,
        counts,
        missingStudentIds: missingIds,
      };
    });

    const studentSummaries = liveStudents.map((stu) => {
      let correct = 0;
      let incorrect = 0;
      let unanswered = 0;
      liveQuestions.forEach((q) => {
        const ans = sessionResults[q.id]?.responses[stu.id]?.answer;
        if (!ans) unanswered++;
        else if (ans === q.correctAnswer) correct++;
        else incorrect++;
      });
      const totalQ = Math.max(1, liveQuestions.length);
      return {
        studentId: stu.id,
        studentName: stu.name,
        cardNumber: stu.cardNumber,
        correct,
        incorrect,
        unanswered,
        accuracy: Math.round((correct / totalQ) * 100),
        xpEarned: correct * 120 + incorrect * 20,
      };
    });

    const avgAcc =
      qResults.length > 0
        ? Math.round(qResults.reduce((acc, r) => acc + r.accuracy, 0) / qResults.length)
        : 0;

    const newReport: SessionReport = {
      id: `rep-${Date.now()}`,
      quizId: activeQuiz.id,
      quizTitle: activeQuiz.title,
      classId: liveClass.id,
      className: liveClass.name,
      mode: liveMode,
      date: new Date().toISOString().slice(0, 16).replace("T", " "),
      durationSec: liveQuestions.length * 45,
      totalStudents: liveStudents.length,
      participationRate: 100,
      averageAccuracy: avgAcc,
      questionResults: qResults,
      studentSummaries,
    };

    setReports((prev) => [newReport, ...prev]);
    setSelectedReportId(newReport.id);
    setActiveNav("reports");
  };

  // Keyboard shortcuts for Live Session Teacher Control Panel
  useEffect(() => {
    if (activeNav !== "live-session" || isScannerModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA" ||
        document.activeElement?.tagName === "SELECT"
      ) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        setIsQuestionRunning((p) => !p);
      } else if (e.key === "s" || e.key === "S") {
        e.preventDefault();
        setIsScannerModalOpen(true);
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        handleRevealAnswers();
      } else if (e.key === "e" || e.key === "E") {
        e.preventDefault();
        setShowExplanation((p) => !p);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setCurrentQuestionIndex((idx) => Math.min(liveQuestions.length - 1, idx + 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setCurrentQuestionIndex((idx) => Math.max(0, idx - 1));
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeNav, isScannerModalOpen, liveQuestions.length, handleRevealAnswers]);

  // Dashboard Aggregate Metrics
  const dashboardMetrics = useMemo(() => {
    const totalAnswered = students.reduce((acc, s) => acc + s.totalAnswered, 0);
    const totalCorrect = students.reduce((acc, s) => acc + s.totalCorrect, 0);
    const avgAccuracy =
      totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 88;
    const avgParticipation =
      reports.length > 0
        ? Math.round(
            reports.reduce((acc, r) => acc + r.participationRate, 0) / reports.length
          )
        : 98;
    return {
      totalStudents: students.length,
      totalClasses: classes.length,
      totalQuizzes: quizzes.length,
      questionsAnsweredWeek: totalAnswered,
      avgAccuracy,
      avgParticipation,
    };
  }, [students, classes, quizzes, reports]);

  // Add Student Handler (prevents duplicate student IDs or duplicate card assignments)
  const handleAddStudent = (e: React.FormEvent) => {
    e.preventDefault();
    setStudentFormError(null);
    const trimmedName = newStudentName.trim();
    const trimmedNum =
      newStudentNumber.trim() || `HS-2026-${String(students.length + 1).padStart(2, "0")}`;

    if (!trimmedName) {
      setStudentFormError("Please enter the student's full name.");
      return;
    }
    if (students.some((s) => s.studentNumber.toLowerCase() === trimmedNum.toLowerCase())) {
      setStudentFormError(`Duplicate Student ID "${trimmedNum}" already exists.`);
      return;
    }
    if (
      students.some(
        (s) => s.classId === selectedClassId && s.cardNumber === Number(newStudentCard)
      )
    ) {
      setStudentFormError(
        `Card Marker #${newStudentCard} is already assigned to another student in this class.`
      );
      return;
    }

    const teams: HamScanStudent["team"][] = [
      "Alpha Hamsters",
      "Turbo Paws",
      "Golden Seeds",
      "Quantum Whiskers",
    ];

    const created: HamScanStudent = {
      id: `stu-${Date.now()}`,
      studentNumber: trimmedNum,
      name: trimmedName,
      classId: selectedClassId,
      cardNumber: Number(newStudentCard),
      avatarColor: "#2563EB",
      xp: 100,
      streak: 0,
      bestStreak: 0,
      totalAnswered: 0,
      totalCorrect: 0,
      badges: ["super-participant"],
      team: teams[students.length % 4],
    };

    setStudents((prev) => [...prev, created]);
    setNewStudentName("");
    setNewStudentNumber("");
    setNewStudentCard(Number(newStudentCard) + 1);
  };

  // Import Students via CSV
  const handleImportStudentsCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const usedCardsInClass = new Set(
          students.filter((s) => s.classId === selectedClassId).map((s) => s.cardNumber)
        );
        const usedNumbers = new Set(students.map((s) => s.studentNumber.toLowerCase()));
        let nextFreeCard = 1;

        const imported: HamScanStudent[] = [];
        results.data.forEach((row, idx) => {
          const name = (row.Name || row.name || row.Student || "").trim();
          if (!name) return;

          while (usedCardsInClass.has(nextFreeCard)) {
            nextFreeCard++;
          }
          const requestedCard = Number(row.Card || row.cardNumber || nextFreeCard);
          const assignedCard = usedCardsInClass.has(requestedCard)
            ? nextFreeCard
            : requestedCard;
          usedCardsInClass.add(assignedCard);

          let stuNum = (
            row.ID ||
            row.studentNumber ||
            `HS-CSV-${students.length + idx + 1}`
          ).trim();
          if (usedNumbers.has(stuNum.toLowerCase())) {
            stuNum = `${stuNum}-${assignedCard}`;
          }
          usedNumbers.add(stuNum.toLowerCase());

          imported.push({
            id: `stu-csv-${Date.now()}-${idx}`,
            studentNumber: stuNum,
            name,
            classId: selectedClassId,
            cardNumber: assignedCard,
            avatarColor: "#7C3AED",
            xp: 100,
            streak: 0,
            bestStreak: 0,
            totalAnswered: 0,
            totalCorrect: 0,
            badges: [],
            team: "Alpha Hamsters",
          });
        });

        if (imported.length > 0) {
          setStudents((prev) => [...prev, ...imported]);
        }
      },
    });
    e.target.value = "";
  };

  // Save or Update Question in Library
  const handleSaveQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!qForm.text.trim()) return;

    const payload: HamScanQuestion = {
      id: editingQuestionId || `q-${Date.now()}`,
      folderId: qForm.folderId.trim() || "General",
      type: qForm.type,
      text: qForm.text.trim(),
      options: {
        A: qForm.A.trim() || "Option A",
        B: qForm.B.trim() || "Option B",
        C: qForm.C.trim() || "Option C",
        D: qForm.D.trim() || "Option D",
      },
      correctAnswer: qForm.correctAnswer,
      explanation: qForm.explanation.trim() || "Correct answer verified.",
      audioText: qForm.audioText.trim() || undefined,
      difficulty: qForm.difficulty,
      topic: qForm.topic.trim() || "Core Topic",
      cefr: qForm.cefr,
      timeLimit: Number(qForm.timeLimit) || 25,
      points: Number(qForm.points) || 100,
    };

    if (editingQuestionId) {
      setQuestions((prev) =>
        prev.map((q) => (q.id === editingQuestionId ? payload : q))
      );
      setEditingQuestionId(null);
    } else {
      setQuestions((prev) => [payload, ...prev]);
    }

    setQForm((prev) => ({
      ...prev,
      text: "",
      A: "",
      B: "",
      C: "",
      D: "",
      explanation: "",
      audioText: "",
    }));
  };

  // Export Session Report to CSV or Excel TSV
  const handleExportReport = (report: SessionReport, format: "csv" | "excel") => {
    const separator = format === "excel" ? "\t" : ",";
    const headers = [
      "Card #",
      "Student Name",
      "Correct Answers",
      "Incorrect Answers",
      "Unanswered",
      "Accuracy %",
      "XP Earned",
    ];
    const rows = report.studentSummaries.map((s) =>
      [
        s.cardNumber,
        `"${s.studentName.replace(/"/g, '""')}"`,
        s.correct,
        s.incorrect,
        s.unanswered,
        `${s.accuracy}%`,
        s.xpEarned,
      ].join(separator)
    );
    const content = [headers.join(separator), ...rows].join("\n");
    const blob = new Blob([content], {
      type:
        format === "excel"
          ? "application/vnd.ms-excel;charset=utf-8;"
          : "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${report.quizTitle.replace(/\s+/g, "_")}_${report.date}.${
      format === "excel" ? "xls" : "csv"
    }`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Speak Audio Prompt for Listening Comprehension Questions
  const speakAudioPrompt = (text: string) => {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.95;
    window.speechSynthesis.speak(utter);
  };

  const navItems: {
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ size?: number; className?: string }>;
    badge?: string;
  }[] = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "classes", label: "My Classes", icon: GraduationCap, badge: String(classes.length) },
    { id: "students", label: "Students", icon: Users, badge: String(students.length) },
    { id: "library", label: "Question Library", icon: BookOpen, badge: String(questions.length) },
    { id: "create-quiz", label: "Create Quiz", icon: PlusCircle },
    { id: "live-session", label: "Live Sessions", icon: Play, badge: "LIVE" },
    { id: "answer-cards", label: "Answer Cards", icon: QrCode },
    { id: "reports", label: "Reports & Analytics", icon: BarChart3 },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  const folders = useMemo(() => {
    const set = new Set<string>(["All"]);
    questions.forEach((q) => set.add(q.folderId));
    return Array.from(set);
  }, [questions]);

  const selectedReport =
    reports.find((r) => r.id === selectedReportId) || reports[0];

  // Live Session Response Stats for current question
  const liveAnswerCounts = useMemo(() => {
    const counts: Record<AnswerChoice, number> = { A: 0, B: 0, C: 0, D: 0 };
    Object.values(currentQuestionResult.responses).forEach((r) => {
      counts[r.answer] = (counts[r.answer] || 0) + 1;
    });
    return counts;
  }, [currentQuestionResult.responses]);

  const totalLiveResponses = Object.keys(currentQuestionResult.responses).length;

  return (
    <div className="min-h-screen w-full bg-[#F8FAFC] text-[#0F172A] flex flex-col lg:flex-row font-sans">
      {showConfetti && <Confetti recycle={false} numberOfPieces={240} />}

      {/* Advanced Camera & Multi-Card Optical Simulator Modal */}
      {activeQuestion && (
        <HamScanCameraModal
          isOpen={isScannerModalOpen}
          onClose={() => setIsScannerModalOpen(false)}
          students={liveStudents}
          activeQuestion={activeQuestion}
          currentResponses={currentQuestionResult.responses}
          onRecordResponses={handleRecordScannedResponses}
          allowRescanUpdate={allowRescanUpdate}
          roomCode={roomCode}
          bannerImageUrl={hamscanBannerImg}
        />
      )}

      {/* LEFT SIDEBAR NAVIGATION (260px Enterprise SaaS Architecture) */}
      <aside className="w-full lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 shrink-0 flex flex-col justify-between print:hidden">
        <div>
          {/* Brand Header */}
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <img
                src={hamscanBannerImg}
                alt="HamScan"
                className="w-10 h-10 rounded-xl object-cover border border-slate-200"
              />
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-black text-base tracking-tight text-slate-900">
                    HamScan
                  </span>
                  <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-blue-50 text-blue-700 border border-blue-200 rounded-xs">
                    CV 2.4
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 font-medium">
                  Optical Classroom Response
                </p>
              </div>
            </div>

            <button
              onClick={() => onViewChange("home")}
              title="Back to Studio Home"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
            >
              <ArrowLeft size={18} />
            </button>
          </div>

          {/* 9 Sidebar Navigation Links */}
          <nav className="p-3 space-y-1 flex lg:flex-col overflow-x-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveNav(item.id)}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer whitespace-nowrap ${
                    isActive
                      ? "bg-blue-600 text-white shadow-2xs"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon size={17} />
                    <span>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded-md tabular-nums ${
                        isActive
                          ? "bg-white/20 text-white"
                          : item.badge === "LIVE"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Quick Scanner Launch Card */}
        <div className="hidden lg:block p-4 border-t border-slate-200">
          <div className="bg-slate-900 text-white rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <Camera size={14} className="text-blue-400" />
                <span>Optical Scanner Ready</span>
              </span>
              <span className="text-[10px] font-mono text-emerald-400">● 60 FPS</span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              Scan 25+ rotated student HamTag cards simultaneously via webcam or smartphone.
            </p>
            <button
              onClick={() => {
                setActiveNav("live-session");
                setIsScannerModalOpen(true);
              }}
              className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition cursor-pointer"
            >
              Open Camera Scanner
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT VIEWPORT */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Contextual Top Bar */}
        <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-2 text-xs sm:text-sm">
            <span className="text-slate-400 font-medium">HamScan Control Center</span>
            <span className="text-slate-300">/</span>
            <span className="font-bold text-slate-900">
              {navItems.find((n) => n.id === activeNav)?.label}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setActiveNav("answer-cards")}
              className="px-3.5 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer size={15} />
              <span>Print Class Cards</span>
            </button>
            <button
              onClick={() => setActiveNav("live-session")}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-bold text-white flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play size={15} />
              <span>Launch Live Quiz</span>
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Area */}
        <div className="flex-1 p-5 sm:p-7 overflow-y-auto space-y-6">
          {/* ================================================================
              1. DASHBOARD VIEW
             ================================================================ */}
          {activeNav === "dashboard" && (
            <div className="space-y-6">
              {/* Hero Banner with Generated Cute Hamster Teacher Scanning Student Hamsters */}
              <div className="bg-slate-900 rounded-2xl overflow-hidden border border-slate-800 grid grid-cols-1 lg:grid-cols-12">
                <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between text-white space-y-4">
                  <div className="space-y-2.5">
                    <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-blue-500/20 border border-blue-400/30 text-blue-300 text-xs font-mono font-bold">
                      <Sparkles size={13} />
                      <span>NEXT-GEN OPTICAL CLASSROOM RESPONSE SYSTEM</span>
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                      Instant Classroom Quizzes—Zero Student Devices Required.
                    </h1>
                    <p className="text-sm text-slate-300 leading-relaxed max-w-xl">
                      Students hold up their unique 6×6 HamTag optical cards and rotate them to{" "}
                      <strong className="text-white">A (0°), B (90°), C (180°), or D (270°)</strong>.
                      Professor Hammy scans the entire room in seconds with real-time analytics.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      onClick={() => setActiveNav("live-session")}
                      className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs sm:text-sm flex items-center gap-2 transition cursor-pointer"
                    >
                      <Play size={16} />
                      <span>Start Live Classroom Quiz</span>
                    </button>
                    <button
                      onClick={() => {
                        setActiveNav("live-session");
                        setIsScannerModalOpen(true);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-xs sm:text-sm flex items-center gap-2 border border-slate-700 transition cursor-pointer"
                    >
                      <Camera size={16} className="text-blue-400" />
                      <span>Test Multi-Card Optical Scanner</span>
                    </button>
                    <button
                      onClick={() => setActiveNav("answer-cards")}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-xs sm:text-sm flex items-center gap-2 border border-slate-700 transition cursor-pointer"
                    >
                      <QrCode size={16} className="text-violet-400" />
                      <span>Generate Printable Cards</span>
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-5 relative min-h-[240px]">
                  <img
                    src={hamscanBannerImg}
                    alt="Cute teacher hamster scanning student hamsters holding QR optical cards in classroom"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>

              {/* 6 Primary KPI Cards */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-semibold text-slate-500">Total Students</div>
                  <div className="text-2xl font-black text-slate-900 mt-1 font-mono tabular-nums">
                    {dashboardMetrics.totalStudents}
                  </div>
                  <div className="text-[11px] text-emerald-600 font-semibold mt-1">
                    100% Unique Cards Assigned
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-semibold text-slate-500">Active Classes</div>
                  <div className="text-2xl font-black text-slate-900 mt-1 font-mono tabular-nums">
                    {dashboardMetrics.totalClasses}
                  </div>
                  <div className="text-[11px] text-slate-500 font-medium mt-1">
                    Grades 4–6 Rosters
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-semibold text-slate-500">Question Sets</div>
                  <div className="text-2xl font-black text-slate-900 mt-1 font-mono tabular-nums">
                    {dashboardMetrics.totalQuizzes}
                  </div>
                  <div className="text-[11px] text-blue-600 font-semibold mt-1">
                    {questions.length} Library Items
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-semibold text-slate-500">
                    Answers This Week
                  </div>
                  <div className="text-2xl font-black text-slate-900 mt-1 font-mono tabular-nums">
                    {dashboardMetrics.questionsAnsweredWeek}
                  </div>
                  <div className="text-[11px] text-emerald-600 font-semibold mt-1">
                    +18% vs last week
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-semibold text-slate-500">
                    Average Accuracy
                  </div>
                  <div className="text-2xl font-black text-blue-600 mt-1 font-mono tabular-nums">
                    {dashboardMetrics.avgAccuracy}%
                  </div>
                  <div className="text-[11px] text-slate-500 font-medium mt-1">
                    CEFR A2–B2 Mastery
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs font-semibold text-slate-500">
                    Participation Rate
                  </div>
                  <div className="text-2xl font-black text-violet-600 mt-1 font-mono tabular-nums">
                    {dashboardMetrics.avgParticipation}%
                  </div>
                  <div className="text-[11px] text-emerald-600 font-semibold mt-1">
                    Zero missing cards
                  </div>
                </div>
              </div>

              {/* Activity Chart + Leaderboard / Frequently Missed Questions */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Engagement & Accuracy Chart */}
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        Classroom Engagement & Optical Scan Accuracy
                      </h3>
                      <p className="text-xs text-slate-500">
                        Daily cards scanned and class comprehension rate over the past 7 days
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 text-xs font-mono font-bold tabular-nums">
                      1,395 Total Scans
                    </span>
                  </div>

                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={WEEKLY_ACTIVITY_SERIES}>
                        <defs>
                          <linearGradient id="colorResponses" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#2563EB" stopOpacity={0.28} />
                            <stop offset="95%" stopColor="#2563EB" stopOpacity={0.0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="day" tick={{ fontSize: 12, fill: "#64748B" }} />
                        <YAxis tick={{ fontSize: 12, fill: "#64748B" }} />
                        <Tooltip />
                        <Area
                          type="monotone"
                          dataKey="responses"
                          name="Scanned Answers"
                          stroke="#2563EB"
                          strokeWidth={2.5}
                          fillOpacity={1}
                          fill="url(#colorResponses)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Top Student Champions & Gamification Badges */}
                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        <Trophy size={17} className="text-amber-500" />
                        <span>Weekly Hamster Champions</span>
                      </h3>
                      <p className="text-xs text-slate-500">
                        Ranked by live session XP, accuracy, and active answer streaks
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {[...students]
                      .sort((a, b) => b.xp - a.xp)
                      .slice(0, 5)
                      .map((stu, idx) => {
                        const acc =
                          stu.totalAnswered > 0
                            ? Math.round((stu.totalCorrect / stu.totalAnswered) * 100)
                            : 100;
                        return (
                          <div
                            key={stu.id}
                            className="p-2.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3 hover:bg-slate-50 transition"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`w-6 h-6 rounded-md font-mono text-xs font-black flex items-center justify-center tabular-nums ${
                                  idx === 0
                                    ? "bg-amber-100 text-amber-800"
                                    : idx === 1
                                    ? "bg-slate-200 text-slate-800"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-900 truncate">
                                  {stu.name}{" "}
                                  <span className="font-mono text-slate-400">
                                    (#{String(stu.cardNumber).padStart(2, "0")})
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {stu.team} • {stu.badges.length} Badges
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 shrink-0 font-mono text-xs tabular-nums">
                              <span className="text-amber-600 font-bold flex items-center gap-0.5">
                                <Flame size={13} />
                                {stu.streak}
                              </span>
                              <span className="text-emerald-600 font-bold">{acc}%</span>
                              <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-bold">
                                {stu.xp} XP
                              </span>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              </div>

              {/* Recent Sessions & Frequently Missed Questions */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-base font-bold text-slate-900">
                      Recent Classroom Sessions
                    </h3>
                    <button
                      onClick={() => setActiveNav("reports")}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                    >
                      View All Reports →
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                          <th className="py-2.5 pr-3">Quiz Session</th>
                          <th className="py-2.5 px-3">Class</th>
                          <th className="py-2.5 px-3">Mode</th>
                          <th className="py-2.5 px-3 text-right">Participation</th>
                          <th className="py-2.5 pl-3 text-right">Accuracy</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {reports.map((rep) => (
                          <tr
                            key={rep.id}
                            onClick={() => {
                              setSelectedReportId(rep.id);
                              setActiveNav("reports");
                            }}
                            className="hover:bg-slate-50 cursor-pointer transition"
                          >
                            <td className="py-3 pr-3 font-bold text-slate-900">
                              {rep.quizTitle}
                              <div className="text-[11px] font-normal text-slate-400 font-mono">
                                {rep.date}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-slate-600">{rep.className}</td>
                            <td className="py-3 px-3">
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold">
                                {rep.mode}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right font-mono font-bold text-slate-700 tabular-nums">
                              {rep.participationRate}%
                            </td>
                            <td className="py-3 pl-3 text-right font-mono font-bold text-emerald-600 tabular-nums">
                              {rep.averageAccuracy}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Frequently Missed Questions */}
                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <h3 className="text-base font-bold text-slate-900">
                    Frequently Missed Questions (Review Queue)
                  </h3>
                  {questions.slice(0, 3).map((q, i) => (
                    <div
                      key={q.id}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-blue-600">
                          {q.topic} ({q.cefr})
                        </span>
                        <span className="font-mono font-bold text-amber-600 tabular-nums">
                          {74 + i * 4}% Accuracy
                        </span>
                      </div>
                      <p className="text-xs font-bold text-slate-900 line-clamp-2">
                        {q.text}
                      </p>
                      <div className="text-[11px] text-slate-600">
                        Correct: <strong className="text-emerald-700">{q.correctAnswer}</strong> —{" "}
                        {q.options[q.correctAnswer]}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              2. MY CLASSES VIEW
             ================================================================ */}
          {activeNav === "classes" && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <h2 className="text-base font-bold text-slate-900 mb-3">
                  Create New Classroom Roster (Grade 1 – Grade 12)
                </h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newClassName.trim()) return;
                    const created: HamScanClass = {
                      id: `cls-${Date.now()}`,
                      name: newClassName.trim(),
                      grade: newClassGrade,
                      subject: newClassSubject.trim() || "General Studies",
                      room: newClassRoom.trim() || "Room 101",
                      color: "#2563EB",
                      createdAt: new Date().toISOString().slice(0, 10),
                    };
                    setClasses((prev) => [...prev, created]);
                    setSelectedClassId(created.id);
                    setNewClassName("");
                  }}
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
                >
                  <input
                    type="text"
                    placeholder="Class Name (e.g. Grade 3 - Sunflowers)"
                    value={newClassName}
                    onChange={(e) => setNewClassName(e.target.value)}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-blue-600"
                  />
                  <select
                    value={newClassGrade}
                    onChange={(e) => setNewClassGrade(e.target.value)}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:border-blue-600"
                  >
                    {Array.from({ length: 12 }, (_, i) => `Grade ${i + 1}`).map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Subject (e.g. ESL & Reading)"
                    value={newClassSubject}
                    onChange={(e) => setNewClassSubject(e.target.value)}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-blue-600"
                  />
                  <input
                    type="text"
                    placeholder="Room (e.g. Room 205)"
                    value={newClassRoom}
                    onChange={(e) => setNewClassRoom(e.target.value)}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-blue-600"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <PlusCircle size={16} />
                    <span>Add Class</span>
                  </button>
                </form>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {classes.map((cls) => {
                  const classRoster = students.filter((s) => s.classId === cls.id);
                  const totalAns = classRoster.reduce((a, b) => a + b.totalAnswered, 0);
                  const totalCorr = classRoster.reduce((a, b) => a + b.totalCorrect, 0);
                  const acc = totalAns > 0 ? Math.round((totalCorr / totalAns) * 100) : 90;

                  return (
                    <div
                      key={cls.id}
                      className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 text-xs font-bold">
                            {cls.grade}
                          </span>
                          <span className="text-xs font-mono text-slate-400">{cls.room}</span>
                        </div>
                        <h3 className="text-lg font-bold text-slate-900 mt-2">{cls.name}</h3>
                        <p className="text-xs text-slate-500">{cls.subject}</p>
                      </div>

                      <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs font-mono tabular-nums">
                        <div>
                          <div className="text-slate-400 font-sans">STUDENTS</div>
                          <div className="text-base font-bold text-slate-900">
                            {classRoster.length} Cards
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400 font-sans">AVG ACCURACY</div>
                          <div className="text-base font-bold text-emerald-600">{acc}%</div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-2">
                        <button
                          onClick={() => {
                            setSelectedClassId(cls.id);
                            setActiveNav("students");
                          }}
                          className="flex-1 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          Manage Roster
                        </button>
                        <button
                          onClick={() => {
                            setSelectedClassId(cls.id);
                            setActiveNav("answer-cards");
                          }}
                          className="flex-1 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          Print Cards
                        </button>
                        <button
                          onClick={() => {
                            setLiveClassId(cls.id);
                            setActiveNav("live-session");
                          }}
                          className="py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-bold text-white cursor-pointer"
                        >
                          Launch
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================================================================
              3. STUDENTS MANAGEMENT VIEW
             ================================================================ */}
          {activeNav === "students" && (
            <div className="space-y-6">
              {/* Top Class Selector & CSV Import */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Active Class:
                  </label>
                  <select
                    value={selectedClassId}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-bold text-slate-900 bg-slate-50"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.grade})
                      </option>
                    ))}
                  </select>

                  <div className="relative">
                    <Search
                      size={15}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      type="text"
                      placeholder="Filter students by name or ID..."
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      className="pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs w-56 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <label className="px-3.5 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer">
                    <Upload size={14} />
                    <span>Import CSV Roster</span>
                    <input
                      type="file"
                      accept=".csv"
                      onChange={handleImportStudentsCsv}
                      className="hidden"
                    />
                  </label>
                  <button
                    onClick={() => setActiveNav("answer-cards")}
                    className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <QrCode size={14} />
                    <span>View Class Answer Cards</span>
                  </button>
                </div>
              </div>

              {/* Add Student Form with Duplicate Card & ID Guard */}
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <h3 className="text-sm font-bold text-slate-900 mb-3">
                  Assign New Student & Unique Optical Answer Card
                </h3>
                <form
                  onSubmit={handleAddStudent}
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
                >
                  <input
                    type="text"
                    placeholder="Student Full Name"
                    value={newStudentName}
                    onChange={(e) => setNewStudentName(e.target.value)}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Student ID (e.g. HS-2026-19)"
                    value={newStudentNumber}
                    onChange={(e) => setNewStudentNumber(e.target.value)}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-mono"
                  />
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">
                      Card Marker #:
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={newStudentCard}
                      onChange={(e) => setNewStudentCard(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono font-bold"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <PlusCircle size={16} />
                    <span>Add Student & Assign Card</span>
                  </button>
                </form>
                {studentFormError && (
                  <p className="mt-2.5 text-xs font-semibold text-rose-600">
                    {studentFormError}
                  </p>
                )}
              </div>

              {/* High-Density Student Table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                        <th className="py-3 px-4">Optical Card</th>
                        <th className="py-3 px-4">Student ID</th>
                        <th className="py-3 px-4">Full Name</th>
                        <th className="py-3 px-4">Team</th>
                        <th className="py-3 px-4">Transfer Class</th>
                        <th className="py-3 px-4 text-right">Streak</th>
                        <th className="py-3 px-4 text-right">Accuracy</th>
                        <th className="py-3 px-4 text-right">XP</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {students
                        .filter(
                          (s) =>
                            s.classId === selectedClassId &&
                            (s.name.toLowerCase().includes(studentSearch.toLowerCase()) ||
                              s.studentNumber
                                .toLowerCase()
                                .includes(studentSearch.toLowerCase()))
                        )
                        .sort((a, b) => a.cardNumber - b.cardNumber)
                        .map((stu) => {
                          const acc =
                            stu.totalAnswered > 0
                              ? Math.round((stu.totalCorrect / stu.totalAnswered) * 100)
                              : 100;
                          return (
                            <tr key={stu.id} className="hover:bg-slate-50 transition">
                              <td className="py-3 px-4 font-mono font-black text-blue-600 tabular-nums">
                                Marker #{String(stu.cardNumber).padStart(2, "0")}
                              </td>
                              <td className="py-3 px-4 font-mono text-slate-500 tabular-nums">
                                {stu.studentNumber}
                              </td>
                              <td className="py-3 px-4 font-bold text-slate-900">
                                {stu.name}
                              </td>
                              <td className="py-3 px-4 text-slate-600">{stu.team}</td>
                              <td className="py-3 px-4">
                                <select
                                  value={stu.classId}
                                  onChange={(e) => {
                                    const targetClassId = e.target.value;
                                    setStudents((prev) =>
                                      prev.map((item) =>
                                        item.id === stu.id
                                          ? { ...item, classId: targetClassId }
                                          : item
                                      )
                                    );
                                  }}
                                  className="px-2 py-1 rounded-md border border-slate-200 text-xs bg-white"
                                >
                                  {classes.map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {c.name}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-bold text-amber-600 tabular-nums">
                                {stu.streak} 🔥
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-bold text-emerald-600 tabular-nums">
                                {acc}% ({stu.totalCorrect}/{stu.totalAnswered})
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                                {stu.xp}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  onClick={() =>
                                    setStudents((prev) =>
                                      prev.filter((item) => item.id !== stu.id)
                                    )
                                  }
                                  title="Remove student"
                                  className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              4. QUESTION LIBRARY VIEW
             ================================================================ */}
          {activeNav === "library" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left 5 cols: Create / Edit Question Form */}
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4 h-fit">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-900">
                    {editingQuestionId ? "Edit Question" : "Create New Question"}
                  </h3>
                  {editingQuestionId && (
                    <button
                      onClick={() => setEditingQuestionId(null)}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <form onSubmit={handleSaveQuestion} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                        Question Type
                      </label>
                      <select
                        value={qForm.type}
                        onChange={(e) =>
                          setQForm({ ...qForm, type: e.target.value as QuestionCategory })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
                      >
                        {QUESTION_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                        Folder / Set
                      </label>
                      <input
                        type="text"
                        value={qForm.folderId}
                        onChange={(e) => setQForm({ ...qForm, folderId: e.target.value })}
                        placeholder="e.g. ESL Grammar"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                      Question Prompt
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={qForm.text}
                      onChange={(e) => setQForm({ ...qForm, text: e.target.value })}
                      placeholder="Enter clear classroom question text..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(["A", "B", "C", "D"] as AnswerChoice[]).map((letter) => (
                      <div key={letter}>
                        <label className="block text-[11px] font-mono font-bold text-slate-600 mb-1">
                          Option {letter} ({letter === "A" ? "0°" : letter === "B" ? "90°" : letter === "C" ? "180°" : "270°"})
                        </label>
                        <input
                          type="text"
                          required
                          value={qForm[letter]}
                          onChange={(e) => setQForm({ ...qForm, [letter]: e.target.value })}
                          placeholder={`Choice ${letter}`}
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                        Correct Card
                      </label>
                      <select
                        value={qForm.correctAnswer}
                        onChange={(e) =>
                          setQForm({
                            ...qForm,
                            correctAnswer: e.target.value as AnswerChoice,
                          })
                        }
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-mono font-bold bg-white"
                      >
                        <option value="A">A (Upright)</option>
                        <option value="B">B (90° CW)</option>
                        <option value="C">C (180°)</option>
                        <option value="D">D (270° CW)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                        CEFR Level
                      </label>
                      <select
                        value={qForm.cefr}
                        onChange={(e) =>
                          setQForm({ ...qForm, cefr: e.target.value as CEFRLevel })
                        }
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
                      >
                        {(["A1", "A2", "B1", "B2", "C1", "C2"] as CEFRLevel[]).map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                        Difficulty
                      </label>
                      <select
                        value={qForm.difficulty}
                        onChange={(e) =>
                          setQForm({
                            ...qForm,
                            difficulty: e.target.value as DifficultyLevel,
                          })
                        }
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
                      >
                        <option value="Easy">Easy</option>
                        <option value="Medium">Medium</option>
                        <option value="Hard">Hard</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                        Topic
                      </label>
                      <input
                        type="text"
                        value={qForm.topic}
                        onChange={(e) => setQForm({ ...qForm, topic: e.target.value })}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                        Time (sec)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={180}
                        value={qForm.timeLimit}
                        onChange={(e) =>
                          setQForm({ ...qForm, timeLimit: Number(e.target.value) })
                        }
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                        Points
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={500}
                        step={10}
                        value={qForm.points}
                        onChange={(e) =>
                          setQForm({ ...qForm, points: Number(e.target.value) })
                        }
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                      Explanation (Shown on Reveal)
                    </label>
                    <input
                      type="text"
                      value={qForm.explanation}
                      onChange={(e) => setQForm({ ...qForm, explanation: e.target.value })}
                      placeholder="Why is this answer correct?"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
                      Optional Listening Audio Script (TTS)
                    </label>
                    <input
                      type="text"
                      value={qForm.audioText}
                      onChange={(e) => setQForm({ ...qForm, audioText: e.target.value })}
                      placeholder="Spoken script for Listening Comprehension..."
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs cursor-pointer transition"
                  >
                    {editingQuestionId ? "Save Changes" : "Add Question to Library"}
                  </button>
                </form>
              </div>

              {/* Right 7 cols: Question Library Browser */}
              <div className="lg:col-span-7 space-y-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {folders.map((folder) => (
                      <button
                        key={folder}
                        onClick={() => setSelectedFolder(folder)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                          selectedFolder === folder
                            ? "bg-blue-600 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {folder}
                      </button>
                    ))}
                  </div>

                  <input
                    type="text"
                    placeholder="Search questions..."
                    value={questionSearch}
                    onChange={(e) => setQuestionSearch(e.target.value)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs w-48"
                  />
                </div>

                <div className="space-y-3">
                  {questions
                    .filter(
                      (q) =>
                        (selectedFolder === "All" || q.folderId === selectedFolder) &&
                        (q.text.toLowerCase().includes(questionSearch.toLowerCase()) ||
                          q.topic.toLowerCase().includes(questionSearch.toLowerCase()))
                    )
                    .map((q) => (
                      <div
                        key={q.id}
                        className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[11px] font-bold">
                              {q.type}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-violet-50 text-violet-700 text-[11px] font-mono font-bold">
                              CEFR {q.cefr}
                            </span>
                            <span className="text-xs text-slate-500 font-medium">
                              {q.folderId} • {q.topic}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {q.audioText && (
                              <button
                                onClick={() => speakAudioPrompt(q.audioText!)}
                                title="Play listening audio"
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                              >
                                <Volume2 size={14} />
                              </button>
                            )}
                            <button
                              onClick={() => {
                                setEditingQuestionId(q.id);
                                setQForm({
                                  folderId: q.folderId,
                                  type: q.type,
                                  text: q.text,
                                  A: q.options.A,
                                  B: q.options.B,
                                  C: q.options.C,
                                  D: q.options.D,
                                  correctAnswer: q.correctAnswer,
                                  explanation: q.explanation,
                                  audioText: q.audioText || "",
                                  difficulty: q.difficulty,
                                  topic: q.topic,
                                  cefr: q.cefr,
                                  timeLimit: q.timeLimit,
                                  points: q.points,
                                });
                              }}
                              title="Edit question"
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                            >
                              <Edit3 size={14} />
                            </button>
                            <button
                              onClick={() => {
                                const dup: HamScanQuestion = {
                                  ...q,
                                  id: `q-dup-${Date.now()}`,
                                  text: `${q.text} (Copy)`,
                                };
                                setQuestions((prev) => [dup, ...prev]);
                              }}
                              title="Duplicate question"
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                            >
                              <Copy size={14} />
                            </button>
                            <button
                              onClick={() =>
                                setQuestions((prev) => prev.filter((item) => item.id !== q.id))
                              }
                              title="Delete question"
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-500 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        <p className="text-sm font-bold text-slate-900">{q.text}</p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                          {(["A", "B", "C", "D"] as AnswerChoice[]).map((letter) => {
                            const isCorrect = q.correctAnswer === letter;
                            return (
                              <div
                                key={letter}
                                className={`px-3 py-2 rounded-lg border flex items-center gap-2 ${
                                  isCorrect
                                    ? "bg-emerald-50 border-emerald-300 text-emerald-900 font-bold"
                                    : "bg-slate-50 border-slate-200 text-slate-700"
                                }`}
                              >
                                <span className="font-mono font-black">{letter}.</span>
                                <span className="truncate">{q.options[letter]}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              5. CREATE QUIZ VIEW
             ================================================================ */}
          {activeNav === "create-quiz" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                <h2 className="text-lg font-bold text-slate-900">
                  Assemble Live Classroom Quiz & Presentation Mode
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                      Quiz Title
                    </label>
                    <input
                      type="text"
                      value={quizTitle}
                      onChange={(e) => setQuizTitle(e.target.value)}
                      placeholder="e.g. Unit 4 ESL & Science Checkpoint"
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                      Target Class
                    </label>
                    <select
                      value={quizClassId}
                      onChange={(e) => setQuizClassId(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                    >
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.grade})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* 7 Presentation Mode Cards */}
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-500 mb-2">
                    Select Classroom Presentation Mode (7 Modes)
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {PRESENTATION_MODES.map((m) => (
                      <div
                        key={m.id}
                        onClick={() => setQuizMode(m.id)}
                        className={`p-3 rounded-xl border cursor-pointer transition ${
                          quizMode === m.id
                            ? "border-blue-600 bg-blue-50/60"
                            : "border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        <div className="text-xs font-bold text-slate-900">{m.label}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{m.desc}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Question Picker */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-semibold uppercase text-slate-500">
                      Select Questions ({quizQuestionIds.length} Selected)
                    </label>
                    <div className="flex items-center gap-3 text-xs">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={quizRandomizeQ}
                          onChange={(e) => setQuizRandomizeQ(e.target.checked)}
                        />
                        <span>Randomize Order</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={quizRandomizeA}
                          onChange={(e) => setQuizRandomizeA(e.target.checked)}
                        />
                        <span>Randomize A/B/C/D</span>
                      </label>
                    </div>
                  </div>

                  <div className="max-h-64 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                    {questions.map((q) => {
                      const checked = quizQuestionIds.includes(q.id);
                      return (
                        <label
                          key={q.id}
                          className="p-3 flex items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                setQuizQuestionIds((prev) =>
                                  checked ? prev.filter((id) => id !== q.id) : [...prev, q.id]
                                );
                              }}
                            />
                            <span className="font-semibold text-slate-900 truncate">
                              {q.text}
                            </span>
                          </div>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-mono text-[10px] shrink-0">
                            {q.type} • {q.cefr}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <button
                  onClick={() => {
                    if (!quizTitle.trim() || quizQuestionIds.length === 0) return;
                    const created: HamScanQuiz = {
                      id: `quiz-${Date.now()}`,
                      title: quizTitle.trim(),
                      description:
                        quizDesc.trim() || `${quizMode} classroom assessment session.`,
                      classId: quizClassId,
                      mode: quizMode,
                      questionIds: quizQuestionIds,
                      randomizeQuestions: quizRandomizeQ,
                      randomizeAnswers: quizRandomizeA,
                      autoReveal: autoRevealWhenAllScanned,
                      createdAt: new Date().toISOString().slice(0, 10),
                    };
                    setQuizzes((prev) => [created, ...prev]);
                    setActiveQuizId(created.id);
                    setLiveClassId(created.classId);
                    setLiveMode(created.mode);
                    setCurrentQuestionIndex(0);
                    setActiveNav("live-session");
                  }}
                  className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm cursor-pointer transition"
                >
                  Save & Launch Live Classroom Session
                </button>
              </div>

              {/* Saved Quizzes List */}
              <div className="lg:col-span-5 space-y-4">
                <h3 className="text-base font-bold text-slate-900">
                  Ready-to-Launch Question Sets ({quizzes.length})
                </h3>
                {quizzes.map((qz) => (
                  <div
                    key={qz.id}
                    className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 text-xs font-bold">
                        {qz.mode}
                      </span>
                      <span className="text-xs font-mono text-slate-400">
                        {qz.questionIds.length} Questions
                      </span>
                    </div>
                    <h4 className="text-base font-bold text-slate-900">{qz.title}</h4>
                    <p className="text-xs text-slate-500">{qz.description}</p>
                    <button
                      onClick={() => {
                        setActiveQuizId(qz.id);
                        setLiveClassId(qz.classId);
                        setLiveMode(qz.mode);
                        setCurrentQuestionIndex(0);
                        setActiveNav("live-session");
                      }}
                      className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Play size={14} />
                      <span>Launch on Classroom Projector</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ================================================================
              6. LIVE CLASSROOM QUIZ – MAIN PROJECTOR EXPERIENCE
             ================================================================ */}
          {activeNav === "live-session" && activeQuestion && (
            <div className="space-y-6 pb-20">
              {/* TOP SECTION: Quiz Title, Class Name, Question #, Progress, Countdown Timer, Participating Count */}
              <div className="bg-slate-900 text-white rounded-2xl p-5 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-md bg-blue-500/20 border border-blue-400/30 text-blue-300 text-xs font-mono font-bold">
                      {liveMode}
                    </span>
                    <select
                      value={activeQuizId}
                      onChange={(e) => {
                        setActiveQuizId(e.target.value);
                        setCurrentQuestionIndex(0);
                      }}
                      className="bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1 text-xs font-bold text-white"
                    >
                      {quizzes.map((qz) => (
                        <option key={qz.id} value={qz.id}>
                          {qz.title}
                        </option>
                      ))}
                    </select>
                    <select
                      value={liveClassId}
                      onChange={(e) => setLiveClassId(e.target.value)}
                      className="bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1 text-xs font-bold text-white"
                    >
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="text-xs text-slate-400">
                    Topic: <strong className="text-slate-200">{activeQuestion.topic}</strong> •{" "}
                    CEFR <strong className="text-slate-200">{activeQuestion.cefr}</strong> •{" "}
                    {activeQuestion.points} PTS
                  </div>
                </div>

                {/* Progress, Timer, & Participation Counters */}
                <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                  <div className="bg-slate-800/90 border border-slate-700 px-3.5 py-2 rounded-xl text-center">
                    <div className="text-[10px] text-slate-400">QUESTION</div>
                    <div className="text-base font-black text-white">
                      {currentQuestionIndex + 1} / {liveQuestions.length}
                    </div>
                  </div>

                  <div
                    className={`border px-4 py-2 rounded-xl text-center ${
                      timeRemaining <= 5
                        ? "bg-rose-950/60 border-rose-500 text-rose-300"
                        : "bg-slate-800/90 border-slate-700 text-white"
                    }`}
                  >
                    <div className="text-[10px] text-slate-400">TIMER</div>
                    <div className="text-base font-black flex items-center gap-1">
                      <Clock size={14} />
                      <span>{timeRemaining}s</span>
                    </div>
                  </div>

                  <div className="bg-slate-800/90 border border-slate-700 px-3.5 py-2 rounded-xl text-center">
                    <div className="text-[10px] text-slate-400">PARTICIPATING</div>
                    <div className="text-base font-black text-emerald-400">
                      {totalLiveResponses} / {liveStudents.length}
                    </div>
                  </div>
                </div>
              </div>

              {/* CENTER SECTION: Large Classroom-Readable Question & 4 Visually Distinct Answer Choices */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
                <div className="flex items-start justify-between gap-4">
                  <h2 className="text-xl sm:text-3xl font-black text-slate-900 leading-snug">
                    {activeQuestion.text}
                  </h2>
                  {activeQuestion.audioText && (
                    <button
                      onClick={() => speakAudioPrompt(activeQuestion.audioText!)}
                      className="px-4 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs flex items-center gap-2 shrink-0 cursor-pointer"
                    >
                      <Volume2 size={18} />
                      <span>Play Audio Prompt</span>
                    </button>
                  )}
                </div>

                {/* 4 Visually Distinct Answer Choices (A, B, C, D) + Live Bar Visualization */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(["A", "B", "C", "D"] as AnswerChoice[]).map((letter) => {
                    const isCorrect = activeQuestion.correctAnswer === letter;
                    const count = liveAnswerCounts[letter] || 0;
                    const pct =
                      totalLiveResponses > 0
                        ? Math.round((count / totalLiveResponses) * 100)
                        : 0;
                    const revealed = currentQuestionResult.revealed && liveMode !== "Exam Mode";

                    const letterColors: Record<AnswerChoice, string> = {
                      A: "bg-blue-600 text-white",
                      B: "bg-violet-600 text-white",
                      C: "bg-emerald-600 text-white",
                      D: "bg-amber-600 text-white",
                    };

                    const rotLabels: Record<AnswerChoice, string> = {
                      A: "Upright 0°",
                      B: "90° CW",
                      C: "180°",
                      D: "270° CW",
                    };

                    return (
                      <div
                        key={letter}
                        className={`relative overflow-hidden rounded-2xl border-2 p-5 transition ${
                          revealed
                            ? isCorrect
                              ? "border-emerald-500 bg-emerald-50/70"
                              : "border-slate-200 bg-slate-50/60 opacity-75"
                            : "border-slate-200 bg-white hover:border-blue-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3.5 min-w-0">
                            <span
                              className={`w-11 h-11 rounded-xl font-mono text-xl font-black flex items-center justify-center shrink-0 ${letterColors[letter]}`}
                            >
                              {letter}
                            </span>
                            <div className="min-w-0">
                              <div className="text-base sm:text-lg font-bold text-slate-900">
                                {activeQuestion.options[letter]}
                              </div>
                              <div className="text-xs font-mono text-slate-400">
                                Card Orientation: {rotLabels[letter]}
                              </div>
                            </div>
                          </div>

                          {revealed && (
                            <div className="text-right font-mono shrink-0 tabular-nums">
                              <div className="text-lg font-black text-slate-900">
                                {pct}%
                              </div>
                              <div className="text-xs text-slate-500">
                                {count} {count === 1 ? "card" : "cards"}
                              </div>
                            </div>
                          )}
                        </div>

                        {revealed && (
                          <div className="mt-3 w-full h-2 bg-slate-200 rounded-full overflow-hidden">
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

                {/* Explanation Callout */}
                {(showExplanation ||
                  (currentQuestionResult.revealed && liveMode === "Practice Mode")) && (
                  <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-blue-950 text-sm flex items-start gap-3">
                    <HelpCircle size={18} className="text-blue-600 shrink-0 mt-0.5" />
                    <div>
                      <strong className="font-bold">
                        Correct Answer: {activeQuestion.correctAnswer}
                      </strong>{" "}
                      — {activeQuestion.explanation}
                    </div>
                  </div>
                )}
              </div>

              {/* BOTTOM SECTION: Student Response Grid & Privacy Toggle */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Live Classroom Card Recognition Grid ({totalLiveResponses} Scanned •{" "}
                      {Math.max(0, liveStudents.length - totalLiveResponses)} Remaining)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Privacy protection hides individual choices on the projector until toggled
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setHideNamesOnProjector(!hideNamesOnProjector)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
                    >
                      {hideNamesOnProjector ? <EyeOff size={14} /> : <Eye size={14} />}
                      <span>
                        {hideNamesOnProjector
                          ? "Individual Choices Hidden (Safe)"
                          : "Showing Student Choices"}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                  {liveStudents.map((stu) => {
                    const resp = currentQuestionResult.responses[stu.id];
                    const isCorrect = resp?.answer === activeQuestion.correctAnswer;
                    const showChoice =
                      !hideNamesOnProjector && currentQuestionResult.revealed;

                    return (
                      <div
                        key={stu.id}
                        className={`px-3 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 transition ${
                          !resp
                            ? "bg-slate-50 border-slate-200 text-slate-400"
                            : showChoice
                            ? isCorrect
                              ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                              : "bg-rose-50 border-rose-300 text-rose-900"
                            : "bg-blue-50 border-blue-300 text-blue-900"
                        }`}
                      >
                        <div className="truncate font-semibold">
                          <span className="font-mono font-bold mr-1 tabular-nums">
                            #{String(stu.cardNumber).padStart(2, "0")}
                          </span>
                          <span>{stu.name}</span>
                        </div>
                        <span className="font-mono font-black shrink-0">
                          {!resp ? "WAIT" : showChoice ? resp.answer : "✓"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* FLOATING TEACHER CONTROL PANEL (Bottom Dock with Keyboard Shortcuts) */}
              <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 bg-slate-950/95 text-white border border-slate-800 rounded-2xl px-4 py-2.5 shadow-2xl flex flex-wrap items-center gap-2 max-w-[96vw]">
                <button
                  onClick={() =>
                    setCurrentQuestionIndex((idx) => Math.max(0, idx - 1))
                  }
                  disabled={currentQuestionIndex === 0}
                  title="Previous Question (Left Arrow)"
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft size={16} />
                </button>

                <button
                  onClick={() => setIsQuestionRunning(!isQuestionRunning)}
                  title="Start / Pause Timer (Space)"
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {isQuestionRunning ? <Pause size={14} /> : <Play size={14} />}
                  <span>{isQuestionRunning ? "Pause" : "Resume"}</span>
                </button>

                <button
                  onClick={() => setIsScannerModalOpen(true)}
                  title="Open Optical Camera Scanner (Shortcut: S)"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <Camera size={15} />
                  <span>Scan Answers (S)</span>
                </button>

                <button
                  onClick={handleRevealAnswers}
                  title="Reveal Correct Answer & Class Chart (Shortcut: R)"
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 size={15} />
                  <span>Reveal Answers (R)</span>
                </button>

                <button
                  onClick={() => setShowExplanation(!showExplanation)}
                  title="Toggle Explanation (Shortcut: E)"
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Explanation (E)
                </button>

                <button
                  onClick={() => {
                    if (!activeQuestion) return;
                    setSessionResults((prev) => {
                      const copy = { ...prev };
                      delete copy[activeQuestion.id];
                      return copy;
                    });
                    setTimeRemaining(activeQuestion.timeLimit);
                  }}
                  title="Reset Question Responses"
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                >
                  <RotateCcw size={15} />
                </button>

                <button
                  onClick={() =>
                    setCurrentQuestionIndex((idx) =>
                      Math.min(liveQuestions.length - 1, idx + 1)
                    )
                  }
                  disabled={currentQuestionIndex >= liveQuestions.length - 1}
                  title="Next Question (Right Arrow)"
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight size={15} />
                </button>

                <div className="h-5 w-px bg-slate-800 mx-1" />

                <button
                  onClick={handleEndAndSaveSession}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold cursor-pointer"
                >
                  End & Save Report
                </button>
              </div>
            </div>
          )}

          {/* ================================================================
              7. ANSWER CARDS GENERATOR VIEW
             ================================================================ */}
          {activeNav === "answer-cards" && (
            <HamScanCardGenerator
              classes={classes}
              students={students}
              selectedClassId={selectedClassId}
              onSelectClassId={setSelectedClassId}
            />
          )}

          {/* ================================================================
              8. REPORTS & ANALYTICS VIEW
             ================================================================ */}
          {activeNav === "reports" && selectedReport && (
            <div className="space-y-6">
              {/* Top Report Picker & Export Toolbar */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4 print:hidden">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="text-xs font-bold uppercase text-slate-500">
                    Session Report:
                  </label>
                  <select
                    value={selectedReport.id}
                    onChange={(e) => setSelectedReportId(e.target.value)}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 text-sm font-bold text-slate-900 bg-slate-50"
                  >
                    {reports.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.quizTitle} — {r.className} ({r.date})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={() => handleExportReport(selectedReport, "csv")}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download size={14} />
                    <span>Export CSV</span>
                  </button>
                  <button
                    onClick={() => handleExportReport(selectedReport, "excel")}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileSpreadsheet size={14} />
                    <span>Export Excel (.xls)</span>
                  </button>
                  <button
                    onClick={() => window.print()}
                    className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText size={14} />
                    <span>Print PDF Report</span>
                  </button>
                </div>
              </div>

              {/* Report Overview KPIs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500 font-semibold">Class & Mode</div>
                  <div className="text-base font-bold text-slate-900 mt-1">
                    {selectedReport.className}
                  </div>
                  <div className="text-xs text-blue-600 font-semibold">
                    {selectedReport.mode}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500 font-semibold">
                    Average Class Score
                  </div>
                  <div className="text-2xl font-black text-emerald-600 mt-1 font-mono tabular-nums">
                    {selectedReport.averageAccuracy}%
                  </div>
                  <div className="text-xs text-slate-400 font-mono">
                    {selectedReport.date}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500 font-semibold">
                    Participation Rate
                  </div>
                  <div className="text-2xl font-black text-blue-600 mt-1 font-mono tabular-nums">
                    {selectedReport.participationRate}%
                  </div>
                  <div className="text-xs text-slate-500">
                    {selectedReport.totalStudents} Students Scanned
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500 font-semibold">
                    Questions Analyzed
                  </div>
                  <div className="text-2xl font-black text-slate-900 mt-1 font-mono tabular-nums">
                    {selectedReport.questionResults.length}
                  </div>
                  <div className="text-xs text-slate-500">
                    Duration: {Math.round(selectedReport.durationSec / 60)} mins
                  </div>
                </div>
              </div>

              {/* Question-by-Question Analysis */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <h3 className="text-base font-bold text-slate-900">
                  Question Item Analysis (A / B / C / D Distribution)
                </h3>
                <div className="space-y-3">
                  {selectedReport.questionResults.map((qr, i) => (
                    <div
                      key={qr.questionId}
                      className="p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="space-y-1 max-w-2xl">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-slate-400">
                            Q{i + 1}
                          </span>
                          <span className="font-bold text-slate-900">{qr.questionText}</span>
                        </div>
                        <div className="text-xs text-emerald-700 font-semibold">
                          Correct Orientation: {qr.correctAnswer}
                        </div>
                      </div>

                      <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                        {(["A", "B", "C", "D"] as AnswerChoice[]).map((letter) => (
                          <span
                            key={letter}
                            className={`px-2.5 py-1 rounded-md border ${
                              qr.correctAnswer === letter
                                ? "bg-emerald-50 border-emerald-300 text-emerald-800 font-bold"
                                : "bg-slate-50 border-slate-200 text-slate-600"
                            }`}
                          >
                            {letter}: {qr.counts[letter] || 0}
                          </span>
                        ))}
                        <span className="px-3 py-1 rounded-md bg-blue-50 text-blue-700 font-bold">
                          {qr.accuracy}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Individual Student Report Matrix */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-5 border-b border-slate-200">
                  <h3 className="text-base font-bold text-slate-900">
                    Individual Student Performance Report
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                        <th className="py-3 px-4">Card #</th>
                        <th className="py-3 px-4">Student Name</th>
                        <th className="py-3 px-4 text-right">Correct</th>
                        <th className="py-3 px-4 text-right">Incorrect</th>
                        <th className="py-3 px-4 text-right">Unanswered</th>
                        <th className="py-3 px-4 text-right">Accuracy</th>
                        <th className="py-3 px-4 text-right">XP Earned</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {selectedReport.studentSummaries.map((s) => (
                        <tr key={s.studentId} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-mono font-bold text-blue-600 tabular-nums">
                            #{String(s.cardNumber).padStart(2, "0")}
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-900">
                            {s.studentName}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-emerald-600 tabular-nums">
                            {s.correct}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-rose-600 tabular-nums">
                            {s.incorrect}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-slate-400 tabular-nums">
                            {s.unanswered}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-black text-slate-900 tabular-nums">
                            {s.accuracy}%
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-blue-600 tabular-nums">
                            +{s.xpEarned} XP
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              9. SETTINGS & GAMIFICATION CONFIGURATION VIEW
             ================================================================ */}
          {activeNav === "settings" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                <h2 className="text-lg font-bold text-slate-900">
                  Classroom Privacy, Optical Scanner & Gamification Settings
                </h2>

                <div className="space-y-4 divide-y divide-slate-100">
                  <label className="pt-3 flex items-center justify-between gap-4 cursor-pointer">
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        Projector Student Privacy Protection
                      </div>
                      <div className="text-xs text-slate-500">
                        Hide individual student answer letters on the public projector screen by default so no student is embarrassed.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={hideNamesOnProjector}
                      onChange={(e) => setHideNamesOnProjector(e.target.checked)}
                      className="w-4 h-4 accent-blue-600"
                    />
                  </label>

                  <label className="pt-4 flex items-center justify-between gap-4 cursor-pointer">
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        Allow Answer Update on Rescan
                      </div>
                      <div className="text-xs text-slate-500">
                        If a student rotates their card to a new orientation before answers are locked, update their recorded choice.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={allowRescanUpdate}
                      onChange={(e) => setAllowRescanUpdate(e.target.checked)}
                      className="w-4 h-4 accent-blue-600"
                    />
                  </label>

                  <label className="pt-4 flex items-center justify-between gap-4 cursor-pointer">
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        Auto-Reveal Results When 100% Scanned
                      </div>
                      <div className="text-xs text-slate-500">
                        Automatically reveal the correct answer and bar chart as soon as all participating student cards are recognized.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={autoRevealWhenAllScanned}
                      onChange={(e) => setAutoRevealWhenAllScanned(e.target.checked)}
                      className="w-4 h-4 accent-blue-600"
                    />
                  </label>
                </div>

                <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      Reset Sample Classroom Data
                    </div>
                    <div className="text-xs text-slate-500">
                      Restore default classes, 16 hamster students, and sample question sets.
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setClasses(INITIAL_HAMSCAN_CLASSES);
                      setStudents(INITIAL_HAMSCAN_STUDENTS);
                      setQuestions(INITIAL_HAMSCAN_QUESTIONS);
                      setQuizzes(INITIAL_HAMSCAN_QUIZZES);
                      setReports(INITIAL_HAMSCAN_REPORTS);
                    }}
                    className="px-4 py-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold cursor-pointer"
                  >
                    Restore Defaults
                  </button>
                </div>
              </div>

              {/* Achievement Badges Catalog */}
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Award size={18} className="text-blue-600" />
                  <span>Classroom Achievement Badges</span>
                </h3>
                <div className="space-y-2.5">
                  {HAMSCAN_BADGES.map((b) => (
                    <div
                      key={b.id}
                      className={`p-3 rounded-xl border flex items-start justify-between gap-3 ${b.color}`}
                    >
                      <div>
                        <div className="text-xs font-bold">{b.title}</div>
                        <div className="text-[11px] opacity-85 mt-0.5">{b.description}</div>
                      </div>
                      <ShieldCheck size={16} className="shrink-0 mt-0.5" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default HamScan;
