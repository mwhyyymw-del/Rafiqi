import { supabase } from '../lib/supabase';
import { readAuthSession } from './sessionStorage';
import type {
  ChatMessage,
  ChallengeRoom,
  DeputyEntry,
  FamilyInviteData,
  Flashcard,
  HeroCharacterId,
  HeroJourneyState,
  Lesson,
  LiveStudyEvalResult,
  LiveStudySegment,
  MindMapData,
  MyBot,
  OralExamGradeResult,
  OralExamQuestion,
  OwnerDashboardData,
  ParentEncouragement,
  ParentPortalReport,
  PodcastData,
  QuickReviewData,
  QuizQuestion,
  QuizRecord,
  StudentDirectoryEntry,
  StudentFile,
  StudentMemoryData,
  StudentNotification,
  StudentProfile,
  StudyAlarmState,
  StudyPlanDay,
  StudyPlanRecord,
  SubscriptionRequest,
  TeacherExamRecord,
  WalkingStudyStep,
} from '../types';

let inMemoryStudentToken: string | null = null;

export function setStudentAuthToken(token: string | null): void {
  inMemoryStudentToken = token;
}

export function getStudentAuthToken(): string | null {
  if (inMemoryStudentToken) return inMemoryStudentToken;
  const saved = readAuthSession();
  if (saved?.role === 'student' && saved.token) {
    return saved.token;
  }
  return null;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const activeToken = getStudentAuthToken();
  if (activeToken) {
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${activeToken}`,
    };
  }
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new Error('يرجى تسجيل الدخول أولاً.');
  }
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export const AI_BUSY_MESSAGE =
  'الرفيق مشغول الآن من كثرة الطلب، انتظر دقيقة وحاول مرة ثانية';

function isBusyOrRawError(status: number, rawText: string, errStr?: string): boolean {
  const combined = `${errStr || ''} ${rawText || ''}`.trim();
  const lower = combined.toLowerCase();
  if (status === 429 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  return (
    combined.includes('503') ||
    combined.includes('429') ||
    combined.includes('UNAVAILABLE') ||
    combined.includes('RESOURCE_EXHAUSTED') ||
    lower.includes('overloaded') ||
    lower.includes('high demand') ||
    combined.includes('مشغول') ||
    (errStr ? errStr.trim().startsWith('{') : false)
  );
}

export class FriendlyApiError extends Error {
  status: number;
  isRetryable: boolean;

  constructor(message: string, status: number, isRetryable: boolean) {
    super(message);
    this.status = status;
    this.isRetryable = isRetryable;
  }
}

async function parseApiJson<T>(res: Response, fallbackError: string): Promise<T> {
  const text = await res.text();
  let parsed: (T & { error?: unknown }) | null = null;
  if (text) {
    try {
      parsed = JSON.parse(text) as T & { error?: unknown };
    } catch {
      parsed = null;
    }
  }
  if (!res.ok) {
    const rawErr =
      typeof parsed?.error === 'string'
        ? parsed.error
        : parsed?.error !== undefined
        ? JSON.stringify(parsed.error)
        : '';
    if (isBusyOrRawError(res.status, text, rawErr)) {
      throw new FriendlyApiError(AI_BUSY_MESSAGE, res.status, true);
    }
    const cleanMsg =
      rawErr && !rawErr.trim().startsWith('{') ? rawErr : fallbackError;
    throw new FriendlyApiError(cleanMsg, res.status, res.status >= 500);
  }
  if (!parsed) {
    throw new FriendlyApiError(fallbackError, 500, false);
  }
  return parsed;
}

async function authRequest<T>(
  url: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET',
  body?: unknown
): Promise<T> {
  const headers = await getAuthHeaders();
  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  return parseApiJson<T>(res, 'حدث خطأ غير متوقع في الاتصال بالخادم.');
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  return authRequest<T>(url, 'POST', body);
}

async function postAiWithRetry<T>(
  url: string,
  body: unknown,
  maxAttempts = 3
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await authRequest<T>(url, 'POST', body);
    } catch (err) {
      lastErr = err;
      const retryable =
        err instanceof FriendlyApiError
          ? err.isRetryable
          : err instanceof Error && isBusyOrRawError(0, err.message, err.message);
      if (!retryable || attempt === maxAttempts) {
        if (
          err instanceof Error &&
          isBusyOrRawError(
            err instanceof FriendlyApiError ? err.status : 0,
            err.message,
            err.message
          )
        ) {
          throw new Error(AI_BUSY_MESSAGE);
        }
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(AI_BUSY_MESSAGE);
}

async function publicRequest<T>(
  url: string,
  method: 'GET' | 'POST' = 'GET',
  body?: unknown
): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return parseApiJson<T>(res, 'حدث خطأ في الاتصال بالخادم.');
}

async function adminRequest<T>(
  url: string,
  token: string,
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'GET',
  body?: unknown
): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return parseApiJson<T>(res, 'تعذر تنفيذ الطلب.');
}

// --- Public Site Settings & Subscription Requests ---

export async function fetchSiteSettings(): Promise<{ freeTrialDays: number }> {
  try {
    const res = await publicRequest<{ freeTrialDays: number }>(
      '/api/site-settings'
    );
    return { freeTrialDays: res.freeTrialDays };
  } catch {
    return { freeTrialDays: 7 };
  }
}

export async function logSubscriptionRequest(payload: {
  studentName?: string;
  contactInfo?: string;
  planName: string;
  priceLabel: string;
}): Promise<{ request: SubscriptionRequest }> {
  return publicRequest('/api/subscription-requests', 'POST', payload);
}

// --- Student Instant Gmail Auth ---

export interface StudentAuthResponse {
  token: string;
  student: StudentDirectoryEntry;
  profile: StudentProfile;
  bot: MyBot;
}

export async function registerStudent(payload: {
  username: string;
  gmail: string;
  age: number;
  password: string;
  confirmPassword: string;
}): Promise<StudentAuthResponse> {
  return publicRequest('/api/students/register', 'POST', payload);
}

export async function loginStudent(payload: {
  identifier: string;
  password: string;
}): Promise<StudentAuthResponse> {
  return publicRequest('/api/students/login', 'POST', payload);
}

export async function changeStudentPassword(payload: {
  newPassword: string;
  confirmPassword: string;
}): Promise<{ ok: boolean }> {
  return authRequest('/api/students/change-password', 'POST', payload);
}

export async function fetchStudentBootstrap(): Promise<{
  profile: StudentProfile;
  bot: MyBot;
  lessons: Lesson[];
  files: StudentFile[];
  quizzes: QuizRecord[];
  plans: StudyPlanRecord[];
  memory: StudentMemoryData;
  studentMeta: StudentDirectoryEntry | null;
  notifications: StudentNotification[];
}> {
  return authRequest('/api/student-data/bootstrap', 'GET');
}

export async function apiUpdateProfile(updates: {
  fullName?: string;
  avatarUrl?: string;
}): Promise<{ profile: StudentProfile }> {
  return authRequest('/api/student-data/profile', 'PUT', updates);
}

export async function apiFetchStudentLessons(): Promise<{
  lessons: Lesson[];
}> {
  return authRequest('/api/student-data/lessons', 'GET');
}

export async function apiCreateLesson(input: {
  title: string;
  subject: string;
  videoUrl: string;
  platform: string;
  author?: string;
  summary: string;
  content: string;
  publishedAt?: string;
}): Promise<{ lesson: Lesson }> {
  return authRequest('/api/student-data/lessons', 'POST', input);
}

export async function apiUpdateLesson(
  lessonId: string,
  input: {
    title: string;
    subject: string;
  }
): Promise<{ lesson: Lesson; memory: StudentMemoryData }> {
  return authRequest(`/api/student-data/lessons/${lessonId}`, 'PUT', input);
}

export async function apiDeleteLesson(
  lessonId: string
): Promise<{ ok: boolean; memory?: StudentMemoryData }> {
  return authRequest(`/api/student-data/lessons/${lessonId}`, 'DELETE');
}

export async function apiSaveFile(input: {
  lessonId?: string | null;
  fileName: string;
  fileType: string;
  summary: string;
  extractedText: string;
  previewDataUrl?: string;
}): Promise<{ file: StudentFile }> {
  return authRequest('/api/student-data/files', 'POST', input);
}

export async function apiFetchChats(
  lessonId?: string | null
): Promise<{ chats: ChatMessage[] }> {
  const query = lessonId ? `?lessonId=${encodeURIComponent(lessonId)}` : '';
  return authRequest(`/api/student-data/chats${query}`, 'GET');
}

export async function apiSaveChat(input: {
  lessonId?: string | null;
  role: 'user' | 'assistant';
  content: string;
  mode: 'text' | 'voice';
}): Promise<{ chat: ChatMessage }> {
  return authRequest('/api/student-data/chats', 'POST', input);
}

export async function apiSaveQuiz(input: {
  lessonId?: string | null;
  lessonTitle: string;
  score: number;
  totalQuestions: number;
  questions: QuizQuestion[];
}): Promise<{ quiz: QuizRecord }> {
  return authRequest('/api/student-data/quizzes', 'POST', input);
}

export async function apiSaveStudyPlan(input: {
  summaryNote: string;
  days: StudyPlanDay[];
}): Promise<{ plan: StudyPlanRecord }> {
  return authRequest('/api/student-data/study-plans', 'POST', input);
}

export async function apiUpdateStudyPlan(
  planId: string,
  summaryNote: string,
  days: StudyPlanDay[]
): Promise<{ plan: StudyPlanRecord }> {
  return authRequest(`/api/student-data/study-plans/${planId}`, 'PUT', {
    summaryNote,
    days,
  });
}

// --- Owner & Deputy APIs ---

export async function getOwnerStatus(): Promise<{ initialized: boolean }> {
  return publicRequest('/api/owner/status');
}

export async function setupOwner(payload: {
  username: string;
  password: string;
  confirmPassword: string;
}): Promise<{ token: string; role: 'owner'; username: string }> {
  return publicRequest('/api/owner/setup', 'POST', payload);
}

export async function loginOwnerOrDeputy(payload: {
  username: string;
  password: string;
}): Promise<{ token: string; role: 'owner' | 'deputy'; username: string }> {
  return publicRequest('/api/owner/login', 'POST', payload);
}

export async function fetchOwnerDashboard(
  token: string
): Promise<OwnerDashboardData> {
  return adminRequest('/api/owner/dashboard', token, 'GET');
}

export async function updateTrialDays(
  token: string,
  days: number
): Promise<{ freeTrialDays: number }> {
  return adminRequest('/api/owner/trial-days', token, 'PUT', { days });
}

export async function ownerAddStudent(
  token: string,
  payload: {
    username: string;
    email: string;
    age: number;
    password: string;
    status: 'trial' | 'active';
    planName?: string;
  }
): Promise<{ student: StudentDirectoryEntry }> {
  return adminRequest('/api/owner/students', token, 'POST', payload);
}

export async function ownerUpdateStudentStatus(
  token: string,
  studentId: string,
  status: 'trial' | 'active' | 'suspended'
): Promise<{ student: StudentDirectoryEntry }> {
  return adminRequest(
    `/api/owner/students/${studentId}/status`,
    token,
    'PATCH',
    { status }
  );
}

export async function ownerDeleteStudent(
  token: string,
  studentId: string
): Promise<void> {
  await adminRequest(`/api/owner/students/${studentId}`, token, 'DELETE');
}

export async function ownerRenewStudent(
  token: string,
  studentId: string,
  planName: string
): Promise<{ student: StudentDirectoryEntry }> {
  return adminRequest(
    `/api/owner/students/${studentId}/renew`,
    token,
    'POST',
    { planName }
  );
}

export async function ownerSendNotification(
  token: string,
  payload: { target: string; title: string; message: string }
): Promise<{ notification: StudentNotification }> {
  return adminRequest('/api/owner/notifications', token, 'POST', payload);
}

export async function ownerHandleSubRequest(
  token: string,
  requestId: string
): Promise<{ request: SubscriptionRequest }> {
  return adminRequest(
    `/api/owner/subscription-requests/${requestId}`,
    token,
    'PATCH'
  );
}

export async function ownerUpdateCredentials(
  token: string,
  payload: {
    currentPassword: string;
    newUsername?: string;
    newPassword?: string;
  }
): Promise<{ username: string; token: string }> {
  return adminRequest('/api/owner/credentials', token, 'PUT', payload);
}

export async function ownerAddDeputy(
  token: string,
  payload: { username: string; password: string }
): Promise<{ deputy: DeputyEntry }> {
  return adminRequest('/api/owner/deputies', token, 'POST', payload);
}

export async function ownerDeleteDeputy(
  token: string,
  deputyId: string
): Promise<void> {
  await adminRequest(`/api/owner/deputies/${deputyId}`, token, 'DELETE');
}

// --- Student AI Endpoints ---

export async function analyzeLessonUrl(payload: {
  url: string;
  title?: string;
  notes?: string;
}): Promise<{
  title: string;
  platform: string;
  author: string;
  publishedAt: string;
  summary: string;
  content: string;
}> {
  return postJson('/api/lessons/analyze', payload);
}

export async function analyzeUploadedFile(payload: {
  fileName: string;
  mimeType: string;
  base64Data?: string;
  textContent?: string;
  lessonTitle?: string;
}): Promise<{
  suggestedTitle: string;
  summary: string;
  extractedText: string;
}> {
  return postJson('/api/files/analyze', payload);
}

export async function sendBotChat(payload: {
  message: string;
  lesson: Lesson | null;
  relatedFiles: StudentFile[];
  history: Array<{ role: string; content: string }>;
  botName: string;
  mode: 'text' | 'voice';
  actionType?: 'chat' | 'summarize';
}): Promise<{ reply: string }> {
  return postJson('/api/chat', payload);
}

export async function generateQuiz(payload: {
  lesson: Lesson | null;
  relatedFiles: StudentFile[];
}): Promise<{ questions: QuizQuestion[] }> {
  return postJson('/api/quiz/generate', payload);
}

export async function generateFlashcards(payload: {
  lesson: Lesson | null;
  relatedFiles: StudentFile[];
}): Promise<{ cards: Flashcard[] }> {
  return postJson('/api/flashcards', payload);
}

export async function generateStudyPlan(payload: {
  lessons: Lesson[];
  quizzes: QuizRecord[];
}): Promise<{ summaryNote: string; days: StudyPlanDay[] }> {
  return postJson('/api/study-plan', payload);
}

export async function transcribeAudio(payload: {
  base64Audio: string;
  mimeType: string;
}): Promise<{ text: string }> {
  return postJson('/api/transcribe', payload);
}

export async function synthesizeSpeech(payload: {
  text: string;
}): Promise<{ audioBase64: string; mimeType: string }> {
  return postJson('/api/tts', payload);
}

// --- 1. Live Study ("رفيقي يذاكر معي Live") ---

export async function prepareLiveStudy(payload: {
  lesson: Lesson;
  relatedFiles: StudentFile[];
}): Promise<{ segments: LiveStudySegment[] }> {
  return postJson('/api/live-study/prepare', payload);
}

export async function evaluateLiveStudy(payload: {
  segmentTitle: string;
  explanation: string;
  question: string;
  expectedAnswer: string;
  studentAnswer: string;
}): Promise<LiveStudyEvalResult> {
  return postJson('/api/live-study/evaluate', payload);
}

export async function completeLiveStudy(payload: {
  lessonId?: string | null;
  lessonTitle: string;
  correctCount: number;
  totalCount: number;
}): Promise<{ memory: StudentMemoryData }> {
  return postJson('/api/live-study/complete', payload);
}

// --- 2. Lesson to Podcast ("حوّل درسك لبودكاست") ---

export async function generateLessonPodcast(payload: {
  lesson: Lesson;
  relatedFiles: StudentFile[];
}): Promise<PodcastData> {
  return postAiWithRetry('/api/podcast/generate', payload, 3);
}

// --- 3. Oral Voice Exam ("امتحان شفوي بالصوت") ---

export async function generateOralExamQuestions(payload: {
  lesson: Lesson;
  relatedFiles: StudentFile[];
}): Promise<{ questions: OralExamQuestion[] }> {
  return postAiWithRetry('/api/oral-exam/questions', payload, 3);
}

export async function gradeOralExamAnswer(payload: {
  question: string;
  modelAnswer: string;
  keyPoints: string[];
  studentSpokenAnswer: string;
}): Promise<OralExamGradeResult> {
  return postAiWithRetry('/api/oral-exam/grade', payload, 3);
}

export async function completeOralExam(payload: {
  lessonId?: string | null;
  lessonTitle: string;
  scoreOutOfTen: number;
}): Promise<{ memory: StudentMemoryData }> {
  return postJson('/api/oral-exam/complete', payload);
}

// --- 4. Automatic Mind Map ("خريطة ذهنية تلقائية") ---

export async function generateLessonMindMap(payload: {
  lesson: Lesson;
  relatedFiles: StudentFile[];
}): Promise<MindMapData> {
  return postAiWithRetry('/api/mind-map/generate', payload, 3);
}

// --- 5. Friends Challenge ("تحدي الأصدقاء") ---

export async function createChallengeRoom(payload: {
  lesson?: Lesson | null;
  topic?: string;
  displayName?: string;
}): Promise<{ room: ChallengeRoom }> {
  return postJson('/api/challenges/create', payload);
}

export async function joinChallengeRoom(payload: {
  code: string;
  displayName?: string;
}): Promise<{ room: ChallengeRoom }> {
  return postJson('/api/challenges/join', payload);
}

export async function fetchChallengeRoom(
  code: string
): Promise<{ room: ChallengeRoom }> {
  return authRequest(`/api/challenges/${encodeURIComponent(code)}`, 'GET');
}

export async function startChallengeRoom(
  code: string
): Promise<{ room: ChallengeRoom }> {
  return postJson(`/api/challenges/${encodeURIComponent(code)}/start`, {});
}

export async function submitChallengeAnswers(
  code: string,
  answers: Record<string, number>
): Promise<{ room: ChallengeRoom }> {
  return postJson(`/api/challenges/${encodeURIComponent(code)}/submit`, {
    answers,
  });
}

// --- 6. Companion Memory ("ذاكرة الرفيق") ---

export async function fetchStudentMemory(): Promise<{
  memory: StudentMemoryData;
}> {
  return authRequest('/api/memory', 'GET');
}

export async function generateQuickReview(payload: {
  lessonId?: string;
  lessonTitle?: string;
  lessonContent?: string;
}): Promise<{ review: QuickReviewData; memory: StudentMemoryData }> {
  return postJson('/api/memory/quick-review', payload);
}

// --- 7. Hero Journey ("رحلة البطل") ---

export async function fetchHeroState(): Promise<{ hero: HeroJourneyState }> {
  return authRequest('/api/hero/state', 'GET');
}

export async function selectHeroCharacter(
  character: HeroCharacterId
): Promise<{ hero: HeroJourneyState }> {
  return postJson('/api/hero/character', { character });
}

export async function generateHeroCityQuiz(
  lessonId: string
): Promise<{ lessonTitle: string; questions: QuizQuestion[] }> {
  return postAiWithRetry('/api/hero/city-question', { lessonId }, 3);
}

export async function submitHeroCityAnswer(payload: {
  lessonId: string;
  correctCount: number;
  totalQuestions: number;
}): Promise<{ hero: HeroJourneyState; earnedGold: number; earnedPower: number }> {
  return postJson('/api/hero/answer', payload);
}

export async function generateHeroBossQuiz(
  subject: string
): Promise<{ subject: string; questions: QuizQuestion[] }> {
  return postAiWithRetry('/api/hero/boss-quiz', { subject }, 3);
}

export async function submitHeroBossQuiz(payload: {
  subject: string;
  correctCount: number;
  totalQuestions: number;
}): Promise<{
  hero: HeroJourneyState;
  won: boolean;
  crownTitle?: string;
  earnedGold: number;
  earnedPower: number;
}> {
  return postJson('/api/hero/boss-submit', payload);
}

// --- 8. Study Alarm ("منبه رفيقي - يتصل فيني") ---

export async function fetchStudyAlarmState(): Promise<{
  alarm: StudyAlarmState;
}> {
  return authRequest('/api/study-alarm/state', 'GET');
}

export async function saveStudyAlarmConfig(payload: {
  enabled: boolean;
  timeHHMM: string;
  lessonId: string | null;
}): Promise<{ alarm: StudyAlarmState }> {
  return authRequest('/api/study-alarm/config', 'PUT', payload);
}

export async function startStudyAlarmSession(payload: {
  lessonId?: string | null;
}): Promise<{ alarm: StudyAlarmState }> {
  return postJson('/api/study-alarm/start-session', payload);
}

export async function logStudyAlarmMinutes(payload: {
  minutes: number;
  lessonId?: string | null;
  lessonTitle?: string;
}): Promise<{ alarm: StudyAlarmState }> {
  return postJson('/api/study-alarm/log-minutes', payload);
}

// --- 9. Teacher Exam Mimic ("امتحان يحاكي أستاذك") ---

export async function fetchTeacherExamHistory(): Promise<{
  exams: TeacherExamRecord[];
}> {
  return authRequest('/api/teacher-exam/history', 'GET');
}

export async function analyzeTeacherExam(payload: {
  subject?: string;
  notes?: string;
  examFiles: Array<{
    fileName: string;
    mimeType: string;
    base64Data?: string;
    textContent?: string;
  }>;
}): Promise<{ exam: TeacherExamRecord }> {
  return postAiWithRetry('/api/teacher-exam/analyze', payload, 3);
}

// --- 10. Walking Study Mode ("ذاكر معي وأنا أمشي") ---

export async function prepareWalkingStudy(payload: {
  lesson: Lesson;
  relatedFiles: StudentFile[];
}): Promise<{ steps: WalkingStudyStep[] }> {
  return postAiWithRetry('/api/walking-study/prepare', payload, 3);
}

export async function evaluateWalkingAnswer(payload: {
  question: string;
  expectedAnswer: string;
  simpleVoiceExplanation: string;
  studentSpokenAnswer: string;
}): Promise<{ isCorrect: boolean; voiceReply: string }> {
  return postAiWithRetry('/api/walking-study/evaluate', payload, 3);
}

// --- 11. Rafiqi Family & Parent Portal ("عائلة رفيقي") ---

export async function fetchFamilyInvite(): Promise<{
  invite: FamilyInviteData;
}> {
  return authRequest('/api/family/invite', 'GET');
}

export async function fetchPublicParentPortal(
  code: string
): Promise<{ report: ParentPortalReport }> {
  return publicRequest(`/api/family/public/${encodeURIComponent(code)}`, 'GET');
}

export async function sendParentEncouragement(
  code: string,
  payload: {
    parentName: string;
    message: string;
    audioBase64?: string | null;
    mimeType?: string | null;
  }
): Promise<{ encouragement: ParentEncouragement }> {
  return publicRequest(
    `/api/family/public/${encodeURIComponent(code)}/encourage`,
    'POST',
    payload
  );
}


