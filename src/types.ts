export type PageId =
  | 'home'
  | 'chat'
  | 'lessons'
  | 'quiz'
  | 'study-plan'
  | 'settings';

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
