import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'rafiqi-store.json');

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
}

const DEFAULT_STORE: PlatformStore = {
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
};

function ensureStoreDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadStore(): PlatformStore {
  try {
    ensureStoreDir();
    if (!fs.existsSync(STORE_PATH)) {
      fs.writeFileSync(STORE_PATH, JSON.stringify(DEFAULT_STORE, null, 2), 'utf8');
      return structuredClone(DEFAULT_STORE);
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PlatformStore>;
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
    };
  } catch {
    return structuredClone(DEFAULT_STORE);
  }
}

export function saveStore(store: PlatformStore): void {
  ensureStoreDir();
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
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

const SESSION_SECRET =
  process.env.OWNER_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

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
    exp: Date.now() + 12 * 60 * 60 * 1000,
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
    exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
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
