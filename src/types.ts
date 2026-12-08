export type PageId =
  | 'home'
  | 'chat'
  | 'lessons'
  | 'quiz'
  | 'study-plan'
  | 'settings'
  | 'live-study'
  | 'podcast'
  | 'oral-exam'
  | 'mind-map'
  | 'challenge'
  | 'memory'
  | 'hero-journey'
  | 'study-alarm'
  | 'teacher-exam'
  | 'walking-mode'
  | 'family';

export type AppView =
  | 'landing'
  | 'student-auth'
  | 'owner-auth'
  | 'student-app'
  | 'owner-dashboard'
  | 'parent-portal';

export interface StudentProfile {
  id: string;
  userId: string;
  fullName: string;
  username?: string;
  age?: number;
  email: string;
  avatarUrl: string;
}

export interface MyBot {
  id: string;
  userId: string;
  botName: string;
  greeting: string;
}

export interface Lesson {
  id: string;
  userId: string;
  title: string;
  subject?: string;
  videoUrl: string;
  platform: string;
  author?: string;
  summary: string;
  content: string;
  publishedAt: string;
  createdAt: string;
}

export interface StudentFile {
  id: string;
  userId: string;
  lessonId?: string | null;
  fileName: string;
  fileType: string;
  summary: string;
  extractedText: string;
  previewDataUrl?: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  userId: string;
  lessonId?: string | null;
  role: 'user' | 'assistant';
  content: string;
  mode: 'text' | 'voice';
  createdAt: string;
}

export interface QuizQuestion {
  question: string;
  difficulty: 'سهل' | 'متوسط' | 'صعب' | string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface QuizRecord {
  id: string;
  userId: string;
  lessonId?: string | null;
  lessonTitle?: string;
  score: number;
  totalQuestions: number;
  questions?: QuizQuestion[];
  createdAt: string;
}

export interface Flashcard {
  front: string;
  back: string;
  hint: string;
}

export interface StudyPlanDay {
  day: string;
  focusLesson: string;
  task: string;
  duration: string;
  isOldLessonReminder: boolean;
  completed?: boolean;
}

export interface StudyPlanRecord {
  id: string;
  userId: string;
  summaryNote: string;
  days: StudyPlanDay[];
  createdAt: string;
}

export interface StudentDirectoryEntry {
  id: string;
  supabaseUserId?: string;
  username: string;
  email: string;
  age: number;
  status: 'trial' | 'active' | 'suspended';
  planName: string;
  expiresAt: string;
  createdAt: string;
}

export interface SubscriptionRequest {
  id: string;
  studentName: string;
  contactInfo: string;
  planName: string;
  priceLabel: string;
  status: 'pending' | 'handled';
  createdAt: string;
}

export interface StudentNotification {
  id: string;
  target: string;
  title: string;
  message: string;
  createdAt: string;
}

export interface DeputyEntry {
  id: string;
  username: string;
  createdAt: string;
}

export interface OwnerDashboardData {
  role: 'owner' | 'deputy';
  username: string;
  freeTrialDays: number;
  stats: {
    activeSubscribersCount: number;
    trialStudentsCount: number;
    totalStudentsCount: number;
    pendingRequestsCount: number;
  };
  students: StudentDirectoryEntry[];
  subscriptionRequests: SubscriptionRequest[];
  notifications: StudentNotification[];
  deputies: DeputyEntry[];
}

export interface LiveStudySegment {
  id: string;
  title: string;
  explanation: string;
  question: string;
  expectedAnswer: string;
  hint: string;
}

export interface LiveStudyEvalResult {
  isCorrect: boolean;
  feedback: string;
  simplerExplanation: string;
  newExample: string;
}

export interface PodcastTurn {
  speaker: 'المعلم' | 'الطالب';
  text: string;
}

export interface PodcastData {
  title: string;
  turns: PodcastTurn[];
  audioBase64?: string | null;
  mimeType?: string | null;
  estimatedDurationSec: number;
}

export interface OralExamQuestion {
  question: string;
  modelAnswer: string;
  keyPoints: string[];
}

export interface OralExamGradeResult {
  scoreOutOfTwo: number;
  whatWasRight: string;
  whatWasWrong: string;
  spokenFeedback: string;
}

export interface MindMapSubBranch {
  id: string;
  title: string;
  explanation: string;
}

export interface MindMapBranch {
  id: string;
  title: string;
  explanation: string;
  children: MindMapSubBranch[];
}

export interface MindMapData {
  centerTitle: string;
  centerSummary: string;
  branches: MindMapBranch[];
}

export interface ChallengeParticipant {
  userId: string;
  displayName: string;
  joinedAt: string;
  finishedAt?: string | null;
  score?: number;
  totalQuestions?: number;
  accuracyPercent?: number;
  elapsedMs?: number;
}

export interface ChallengeRoom {
  code: string;
  hostUserId: string;
  hostName: string;
  lessonTitle: string;
  status: 'waiting' | 'active' | 'finished';
  durationSec: number;
  createdAt: string;
  startedAt?: string | null;
  endsAt?: string | null;
  questions: QuizQuestion[];
  participants: ChallengeParticipant[];
}

export interface MemoryWeakSubject {
  subject: string;
  lessonId?: string;
  lessonTitle?: string;
  accuracyPercent: number;
  mistakesCount: number;
  attemptsCount: number;
}

export interface MemoryMistakeLesson {
  lessonId: string;
  lessonTitle: string;
  subject?: string;
  mistakesCount: number;
  attemptsCount: number;
  lastScoreLabel: string;
  lastAttemptAt: string;
}

export interface MemoryForgettingAlert {
  lessonId: string;
  lessonTitle: string;
  daysUntilForget: number;
  daysSinceReview: number;
  message: string;
}

export interface StudentMemoryData {
  lastStudiedAt: string | null;
  weakSubjects: MemoryWeakSubject[];
  mistakeLessons: MemoryMistakeLesson[];
  alerts: MemoryForgettingAlert[];
}

export interface QuickReviewData {
  lessonTitle: string;
  keyPoints: string[];
  quickCheckQuestion: string;
  quickCheckAnswer: string;
  encouragement: string;
}

// --- New 5 Features ---

export type HeroCharacterId = 'warrior' | 'wizard' | 'scientist';

export interface HeroCrown {
  subject: string;
  title: string;
  earnedAt: string;
}

export interface HeroCity {
  lessonId: string;
  title: string;
  subject: string;
  unlocked: boolean;
  correctCount: number;
  underAttack: boolean;
  lastDefendedAt: string | null;
}

export interface HeroSubjectProgress {
  subject: string;
  lessonCount: number;
  defendedCount: number;
  crownEarned: boolean;
  bossUnlocked: boolean;
}

export interface HeroJourneyState {
  character: HeroCharacterId | null;
  gold: number;
  power: number;
  crowns: HeroCrown[];
  cities: HeroCity[];
  subjects: HeroSubjectProgress[];
}

export interface StudyAlarmSession {
  id: string;
  lessonId?: string | null;
  lessonTitle: string;
  minutes: number;
  at: string;
}

export interface StudyAlarmState {
  enabled: boolean;
  timeHHMM: string;
  lessonId: string | null;
  lessonTitle: string;
  startedTodayAt?: string | null;
  todayDate: string;
  todayMinutes: number;
  weeklyMinutesByDay: Record<string, number>;
  sessions: StudyAlarmSession[];
}

export interface TeacherExamPredictedQuestion {
  question: string;
  hint: string;
  modelAnswer: string;
}

export interface TeacherExamRecord {
  id: string;
  subject: string;
  styleSummary: string;
  questions: QuizQuestion[];
  predictedQuestions: TeacherExamPredictedQuestion[];
  createdAt: string;
}

export interface WalkingStudyStep {
  id: string;
  title: string;
  spokenText: string;
  quickQuestion: string;
  expectedAnswer: string;
  simpleVoiceExplanation: string;
}

export interface ParentEncouragement {
  id: string;
  parentName: string;
  message: string;
  audioBase64?: string | null;
  mimeType?: string | null;
  createdAt: string;
}

export interface FamilyInviteData {
  code: string;
  studentName: string;
  encouragements: ParentEncouragement[];
}

export interface ParentPortalReport {
  code: string;
  studentName: string;
  todayMinutes: number;
  weeklyTotalMinutes: number;
  weeklyDays: Array<{ date: string; dayLabel: string; minutes: number }>;
  quizzes: Array<{
    lessonTitle: string;
    score: number;
    totalQuestions: number;
    createdAt: string;
  }>;
  excellenceAlerts: string[];
  crowns: HeroCrown[];
  gold: number;
  power: number;
  encouragements: ParentEncouragement[];
  fridaySummary: {
    headline: string;
    lessonsStudiedCount: number;
    averageScorePercent: number;
    totalMinutes: number;
    badgeText: string;
  };
}
