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
  | 'memory';

export type AppView =
  | 'landing'
  | 'student-auth'
  | 'owner-auth'
  | 'student-app'
  | 'owner-dashboard';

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
  accuracyPercent: number;
  mistakesCount: number;
  attemptsCount: number;
}

export interface MemoryMistakeLesson {
  lessonId: string;
  lessonTitle: string;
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

