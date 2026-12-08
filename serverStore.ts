import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const LOCAL_DATA_DIR = path.resolve(__dirname, 'data');
const TMP_DATA_DIR = path.resolve(os.tmpdir(), 'rafiqi-data');

function resolveWritableStorePath(): string {
  if (process.env.VERCEL === '1' || process.env.VERCEL_ENV) {
    return path.resolve(TMP_DATA_DIR, 'rafiqi-store.json');
  }
  try {
    if (!fs.existsSync(LOCAL_DATA_DIR)) {
      fs.mkdirSync(LOCAL_DATA_DIR, { recursive: true });
    }
    fs.accessSync(LOCAL_DATA_DIR, fs.constants.W_OK);
    return path.resolve(LOCAL_DATA_DIR, 'rafiqi-store.json');
  } catch {
    return path.resolve(TMP_DATA_DIR, 'rafiqi-store.json');
  }
}

const STORE_PATH = resolveWritableStorePath();

export interface OwnerRecord {
  username: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeputyRecord {
  id: string;
  username: string;
  passwordHash: string;
  createdAt: string;
}

export interface StudentDirectoryRecord {
  id: string;
  supabaseUserId?: string;
  username: string;
  email: string;
  age: number;
  passwordHash?: string;
  status: 'trial' | 'active' | 'suspended';
  planName: string;
  expiresAt: string;
  createdAt: string;
}

export interface StoredStudentProfile {
  id: string;
  userId: string;
  fullName: string;
  username: string;
  age: number;
  email: string;
  avatarUrl: string;
}

export interface StoredBot {
  id: string;
  userId: string;
  botName: string;
  greeting: string;
}

export interface StoredLesson {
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

export interface StoredFile {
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

export interface StoredChatMessage {
  id: string;
  userId: string;
  lessonId?: string | null;
  role: 'user' | 'assistant';
  content: string;
  mode: 'text' | 'voice';
  createdAt: string;
}

export interface StoredQuiz {
  id: string;
  userId: string;
  lessonId?: string | null;
  lessonTitle?: string;
  score: number;
  totalQuestions: number;
  questions?: Array<{
    question: string;
    difficulty: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
  createdAt: string;
}

export interface StoredStudyPlan {
  id: string;
  userId: string;
  summaryNote: string;
  days: Array<{
    day: string;
    focusLesson: string;
    task: string;
    duration: string;
    isOldLessonReminder: boolean;
    completed?: boolean;
  }>;
  createdAt: string;
}

export interface SubscriptionRequestRecord {
  id: string;
  studentName: string;
  contactInfo: string;
  planName: string;
  priceLabel: string;
  status: 'pending' | 'handled';
  createdAt: string;
}

export interface StudentNotificationRecord {
  id: string;
  target: string;
  title: string;
  message: string;
  createdAt: string;
}

export interface StoredStudentMemoryLessonStat {
  lessonId: string;
  lessonTitle: string;
  subject: string;
  mistakesCount: number;
  attemptsCount: number;
  totalCorrect: number;
  totalQuestions: number;
  lastScoreLabel: string;
  lastAttemptAt: string;
  lastReviewedAt: string;
}

export interface StoredStudentMemory {
  userId: string;
  lastStudiedAt: string | null;
  lessonStats: Record<string, StoredStudentMemoryLessonStat>;
  updatedAt: string;
}

export interface StoredChallengeParticipant {
  userId: string;
  displayName: string;
  joinedAt: string;
  finishedAt?: string | null;
  score?: number;
  totalQuestions?: number;
  accuracyPercent?: number;
  elapsedMs?: number;
}

export interface StoredChallengeRoom {
  code: string;
  hostUserId: string;
  hostName: string;
  lessonTitle: string;
  status: 'waiting' | 'active' | 'finished';
  durationSec: number;
  createdAt: string;
  startedAt?: string | null;
  endsAt?: string | null;
  questions: Array<{
    question: string;
    difficulty: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
  participants: StoredChallengeParticipant[];
}

export interface StoredHeroCrown {
  subject: string;
  title: string;
  earnedAt: string;
}

export interface StoredHeroCityStat {
  correctCount: number;
  lastDefendedAt: string;
  underAttack?: boolean;
}

export interface StoredHeroState {
  userId: string;
  character: 'warrior' | 'wizard' | 'scientist' | null;
  gold: number;
  power: number;
  crowns: StoredHeroCrown[];
  cityStats: Record<string, StoredHeroCityStat>;
  updatedAt: string;
}

export interface StoredStudyAlarmSession {
  id: string;
  lessonId?: string | null;
  lessonTitle: string;
  minutes: number;
  at: string;
}

export interface StoredStudyAlarm {
  userId: string;
  enabled: boolean;
  timeHHMM: string;
  lessonId: string | null;
  startedTodayAt?: string | null;
  todayDate: string;
  todayMinutes: number;
  weeklyMinutesByDay: Record<string, number>;
  sessions: StoredStudyAlarmSession[];
  updatedAt: string;
}

export interface StoredTeacherExam {
  id: string;
  userId: string;
  subject: string;
  styleSummary: string;
  questions: Array<{
    question: string;
    difficulty: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
  predictedQuestions: Array<{
    question: string;
    hint: string;
    modelAnswer: string;
  }>;
  createdAt: string;
}

export interface StoredParentEncouragement {
  id: string;
  parentName: string;
  message: string;
  audioBase64?: string | null;
  mimeType?: string | null;
  createdAt: string;
}

export interface StoredFamilyInvite {
  code: string;
  studentUserId: string;
  studentName: string;
  encouragements: StoredParentEncouragement[];
  createdAt: string;
  updatedAt: string;
}

export interface PlatformStore {
  siteSettings: {
    freeTrialDays: number;
    updatedAt: string;
  };
  owner: OwnerRecord | null;
  deputies: DeputyRecord[];
  students: StudentDirectoryRecord[];
  subscriptionRequests: SubscriptionRequestRecord[];
  notifications: StudentNotificationRecord[];
  studentProfiles: Record<string, StoredStudentProfile>;
  studentBots: Record<string, StoredBot>;
  studentLessons: StoredLesson[];
  studentFiles: StoredFile[];
  studentChats: StoredChatMessage[];
  studentQuizzes: StoredQuiz[];
  studentStudyPlans: StoredStudyPlan[];
  studentMemories: Record<string, StoredStudentMemory>;
  challengeRooms: Record<string, StoredChallengeRoom>;
  heroStates: Record<string, StoredHeroState>;
  studyAlarms: Record<string, StoredStudyAlarm>;
  teacherExams: Record<string, StoredTeacherExam[]>;
  familyInvites: Record<string, StoredFamilyInvite>;
}

export const DEFAULT_STORE: PlatformStore = {
  siteSettings: {
    freeTrialDays: 7,
    updatedAt: new Date().toISOString(),
  },
  owner: null,
  deputies: [],
  students: [],
  subscriptionRequests: [],
  notifications: [],
  studentProfiles: {},
  studentBots: {},
  studentLessons: [],
  studentFiles: [],
  studentChats: [],
  studentQuizzes: [],
  studentStudyPlans: [],
  studentMemories: {},
  challengeRooms: {},
  heroStates: {},
  studyAlarms: {},
  teacherExams: {},
  familyInvites: {},
};

let memoryCache: PlatformStore | null = null;

function ensureStoreDir(): void {
  const dir = path.dirname(STORE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function normalizeStore(parsed: Partial<PlatformStore>): PlatformStore {
  return {
    siteSettings: parsed.siteSettings || structuredClone(DEFAULT_STORE.siteSettings),
    owner: parsed.owner ?? null,
    deputies: Array.isArray(parsed.deputies) ? parsed.deputies : [],
    students: Array.isArray(parsed.students) ? parsed.students : [],
    subscriptionRequests: Array.isArray(parsed.subscriptionRequests)
      ? parsed.subscriptionRequests
      : [],
    notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
    studentProfiles: parsed.studentProfiles || {},
    studentBots: parsed.studentBots || {},
    studentLessons: Array.isArray(parsed.studentLessons) ? parsed.studentLessons : [],
    studentFiles: Array.isArray(parsed.studentFiles) ? parsed.studentFiles : [],
    studentChats: Array.isArray(parsed.studentChats) ? parsed.studentChats : [],
    studentQuizzes: Array.isArray(parsed.studentQuizzes) ? parsed.studentQuizzes : [],
    studentStudyPlans: Array.isArray(parsed.studentStudyPlans)
      ? parsed.studentStudyPlans
      : [],
    studentMemories: parsed.studentMemories || {},
    challengeRooms: parsed.challengeRooms || {},
    heroStates: parsed.heroStates || {},
    studyAlarms: parsed.studyAlarms || {},
    teacherExams: parsed.teacherExams || {},
    familyInvites: parsed.familyInvites || {},
  };
}

export function loadStore(): PlatformStore {
  if (memoryCache) {
    return memoryCache;
  }
  try {
    ensureStoreDir();
    if (!fs.existsSync(STORE_PATH)) {
      const fresh = structuredClone(DEFAULT_STORE);
      fs.writeFileSync(STORE_PATH, JSON.stringify(fresh, null, 2), 'utf8');
      memoryCache = fresh;
      return memoryCache;
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    memoryCache = normalizeStore(JSON.parse(raw) as Partial<PlatformStore>);
    return memoryCache;
  } catch {
    memoryCache = structuredClone(DEFAULT_STORE);
    return memoryCache;
  }
}

export function saveStore(store: PlatformStore): void {
  memoryCache = store;
  try {
    ensureStoreDir();
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.warn('File store write skipped, keeping in-memory/cloud state:', err);
  }
}

export function setMemoryStore(store: PlatformStore): void {
  memoryCache = store;
  saveStore(store);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

const STATIC_SESSION_SEED =
  'rafiqi-aikffvwrkwbsmgtssjwy-permanent-session-secret-v1';

function getSessionSecret(): string {
  const explicitSecret = (process.env.OWNER_SESSION_SECRET || '').trim();
  if (explicitSecret) {
    return explicitSecret;
  }
  const stableEntropy =
    (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim() ||
    (process.env.GEMINI_API_KEY || '').trim() ||
    STATIC_SESSION_SEED;
  return crypto
    .createHmac('sha256', STATIC_SESSION_SEED)
    .update(stableEntropy)
    .digest('hex');
}

const SESSION_SECRET = getSessionSecret();

export interface AdminTokenPayload {
  role: 'owner' | 'deputy';
  username: string;
  exp: number;
}

export interface StudentTokenPayload {
  role: 'student';
  studentId: string;
  username: string;
  email: string;
  exp: number;
}

export function signAdminToken(payload: Omit<AdminTokenPayload, 'exp'>): string {
  const fullPayload: AdminTokenPayload = {
    ...payload,
    exp: Date.now() + 365 * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAdminToken(token: string): AdminTokenPayload | null {
  try {
    const [encoded, sig] = token.split('.');
    if (!encoded || !sig) return null;
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    const decoded = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as AdminTokenPayload;
    if (
      (decoded.role !== 'owner' && decoded.role !== 'deputy') ||
      !decoded.exp ||
      decoded.exp < Date.now()
    ) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function signStudentToken(
  payload: Omit<StudentTokenPayload, 'exp' | 'role'>
): string {
  const fullPayload: StudentTokenPayload = {
    role: 'student',
    ...payload,
    exp: Date.now() + 365 * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyStudentToken(token: string): StudentTokenPayload | null {
  try {
    const [encoded, sig] = token.split('.');
    if (!encoded || !sig) return null;
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    const decoded = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as StudentTokenPayload;
    if (decoded.role !== 'student' || !decoded.exp || decoded.exp < Date.now()) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}
