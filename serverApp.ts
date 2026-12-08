import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction, Express } from 'express';
import crypto from 'crypto';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { createClient } from '@supabase/supabase-js';
import {
  hashPassword,
  loadStore,
  saveStore,
  signAdminToken,
  signStudentToken,
  verifyAdminToken,
  verifyPassword,
  verifyStudentToken,
} from './serverStore.ts';
import type {
  AdminTokenPayload,
  PlatformStore,
  StoredBot,
  StoredChallengeRoom,
  StoredStudentMemory,
  StoredStudentProfile,
  StudentDirectoryRecord,
} from './serverStore.ts';
import {
  checkSupabaseTables,
  fetchChallengeRoomFromSupabase,
  hydrateStoreFromSupabase,
  removeDeputyFromSupabase,
  removeLessonFromSupabase,
  removeStudentFromSupabase,
  syncChallengeRoom,
  syncChat,
  syncDeputy,
  syncFile,
  syncLesson,
  syncNotification,
  syncOwner,
  syncQuiz,
  syncSiteSettings,
  syncStudentAndBot,
  syncStudentMemory,
  syncStudyPlan,
  syncSubscriptionRequest,
  verifyStudentInSupabase,
} from './supabaseSync.ts';

const SUPABASE_URL = (
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  'https://aikffvwrkwbsmgtssjwy.supabase.co'
).trim();
const SUPABASE_ANON_KEY = (
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  'sb_publishable_NIObMzIX5_aHEGD-d3yBYg_JHHnReQi'
).trim();

const DEFAULT_AVATAR_URL =
  '/src/assets/images/student_avatar_default_1796600283256.jpg';

const CANONICAL_APP_URL = 'https://rafiqi-six.vercel.app';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const supabaseAuth = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

interface AuthenticatedRequest extends Request {
  userId?: string;
  userEmail?: string;
  userUsername?: string;
}

interface AdminAuthenticatedRequest extends Request {
  admin?: AdminTokenPayload;
}

type ChallengeBroadcaster = (code: string, room: StoredChallengeRoom) => void;
let challengeBroadcaster: ChallengeBroadcaster | null = null;

export function registerChallengeBroadcaster(fn: ChallengeBroadcaster): void {
  challengeBroadcaster = fn;
}

function broadcastChallengeRoom(room: StoredChallengeRoom): void {
  if (challengeBroadcaster) {
    challengeBroadcaster(room.code, room);
  }
}

function inferSubjectFromTitle(title: string): string {
  const t = title.trim();
  if (/فيزياء|حركة|طاقة|كهرباء|مغناطيس|ضوء/.test(t)) return 'الفيزياء';
  if (/كيمياء|ذرة|تفاعل|عنصر|محلول|حمض/.test(t)) return 'الكيمياء';
  if (/أحياء|خلية|جسم|نبات|وراثة|دم/.test(t)) return 'الأحياء';
  if (/علوم|تجربة|كون|طبيعة/.test(t)) return 'العلوم';
  if (/رياضيات|جبر|هندسة|تفاضل|تكامل|معادلة|حساب|نسبة/.test(t)) return 'الرياضيات';
  if (/عربي|نحو|صرف|بلاغة|إعراب|أدب|شعر/.test(t)) return 'اللغة العربية';
  if (/إنجليزي|english|grammar|vocabulary/i.test(t)) return 'اللغة الإنجليزية';
  if (/تاريخ|جغرافيا|اجتماعيات|حضارة|خريطة/.test(t)) return 'الدراسات الاجتماعية';
  if (/حاسوب|برمجة|خوارزمية|شبكة|بيانات/.test(t)) return 'الحاسوب والبرمجة';
  return t.split(/[\s\-:،]+/).slice(0, 2).join(' ') || 'مواد عامة';
}

function ensureStudentMemoryRecord(
  store: PlatformStore,
  userId: string
): StoredStudentMemory {
  if (!store.studentMemories[userId]) {
    store.studentMemories[userId] = {
      userId,
      lastStudiedAt: null,
      lessonStats: {},
      updatedAt: new Date().toISOString(),
    };
  }
  return store.studentMemories[userId];
}

function recordMemoryActivity(
  store: PlatformStore,
  userId: string,
  input: {
    lessonId?: string | null;
    lessonTitle: string;
    correctCount: number;
    totalCount: number;
    reviewedOnly?: boolean;
  }
): StoredStudentMemory {
  const now = new Date().toISOString();
  const mem = ensureStudentMemoryRecord(store, userId);
  mem.lastStudiedAt = now;
  mem.updatedAt = now;

  const key = input.lessonId || input.lessonTitle || 'general';
  const existing = mem.lessonStats[key] || {
    lessonId: key,
    lessonTitle: input.lessonTitle || 'درس عام',
    subject: inferSubjectFromTitle(input.lessonTitle || ''),
    mistakesCount: 0,
    attemptsCount: 0,
    totalCorrect: 0,
    totalQuestions: 0,
    lastScoreLabel: '0/0',
    lastAttemptAt: now,
    lastReviewedAt: now,
  };

  existing.lessonTitle = input.lessonTitle || existing.lessonTitle;
  existing.subject = inferSubjectFromTitle(existing.lessonTitle);
  existing.lastReviewedAt = now;

  if (!input.reviewedOnly && input.totalCount > 0) {
    const mistakes = Math.max(0, input.totalCount - input.correctCount);
    existing.mistakesCount += mistakes;
    existing.attemptsCount += 1;
    existing.totalCorrect += input.correctCount;
    existing.totalQuestions += input.totalCount;
    existing.lastScoreLabel = `${input.correctCount}/${input.totalCount}`;
    existing.lastAttemptAt = now;
  }

  mem.lessonStats[key] = existing;
  return mem;
}

function buildStudentMemoryView(store: PlatformStore, userId: string) {
  const mem = store.studentMemories[userId];
  const userLessons = store.studentLessons.filter((l) => l.userId === userId);
  const userQuizzes = store.studentQuizzes.filter((q) => q.userId === userId);

  const statsMap = new Map<
    string,
    {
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
  >();

  if (mem?.lessonStats) {
    for (const [k, v] of Object.entries(mem.lessonStats)) {
      statsMap.set(k, { ...v });
    }
  }

  // Merge quiz history if not already counted in memory stats
  for (const q of userQuizzes) {
    const key = q.lessonId || q.lessonTitle || q.id;
    if (!statsMap.has(key)) {
      const title = q.lessonTitle || 'درس من الاختبارات';
      const mistakes = Math.max(0, q.totalQuestions - q.score);
      statsMap.set(key, {
        lessonId: key,
        lessonTitle: title,
        subject: inferSubjectFromTitle(title),
        mistakesCount: mistakes,
        attemptsCount: 1,
        totalCorrect: q.score,
        totalQuestions: q.totalQuestions,
        lastScoreLabel: `${q.score}/${q.totalQuestions}`,
        lastAttemptAt: q.createdAt,
        lastReviewedAt: q.createdAt,
      });
    }
  }

  const allStats = Array.from(statsMap.values());
  const subjectBuckets = new Map<
    string,
    { correct: number; total: number; mistakes: number; attempts: number }
  >();
  for (const st of allStats) {
    if (st.totalQuestions <= 0) continue;
    const b = subjectBuckets.get(st.subject) || {
      correct: 0,
      total: 0,
      mistakes: 0,
      attempts: 0,
    };
    b.correct += st.totalCorrect;
    b.total += st.totalQuestions;
    b.mistakes += st.mistakesCount;
    b.attempts += st.attemptsCount;
    subjectBuckets.set(st.subject, b);
  }

  const weakSubjects = Array.from(subjectBuckets.entries())
    .map(([subject, b]) => ({
      subject,
      accuracyPercent: b.total > 0 ? Math.round((b.correct / b.total) * 100) : 100,
      mistakesCount: b.mistakes,
      attemptsCount: b.attempts,
    }))
    .filter((s) => s.accuracyPercent < 85 || s.mistakesCount > 0)
    .sort((a, b) => a.accuracyPercent - b.accuracyPercent)
    .slice(0, 6);

  const mistakeLessons = allStats
    .filter((st) => st.mistakesCount > 0)
    .sort((a, b) => b.mistakesCount - a.mistakesCount)
    .slice(0, 6)
    .map((st) => ({
      lessonId: st.lessonId,
      lessonTitle: st.lessonTitle,
      mistakesCount: st.mistakesCount,
      attemptsCount: st.attemptsCount,
      lastScoreLabel: st.lastScoreLabel,
      lastAttemptAt: st.lastAttemptAt,
    }));

  const nowMs = Date.now();
  const alerts = userLessons
    .map((lesson) => {
      const st = statsMap.get(lesson.id);
      const refIso = st?.lastReviewedAt || lesson.createdAt;
      const daysSince = Math.max(
        0,
        Math.floor((nowMs - new Date(refIso).getTime()) / (24 * 60 * 60 * 1000))
      );
      const baseInterval = st && st.mistakesCount > 0 ? 2 : 3;
      const daysUntilForget = Math.max(0, baseInterval - daysSince);
      const timeLabel =
        daysUntilForget === 0
          ? 'قريباً جداً'
          : daysUntilForget === 1
            ? 'بعد يوم واحد'
            : daysUntilForget === 2
              ? 'بعد يومين'
              : `بعد ${daysUntilForget} أيام`;

      return {
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        daysUntilForget,
        daysSinceReview: daysSince,
        message:
          daysUntilForget === 0
            ? `انت على وشك نسيان درس ${lesson.title}، راجعه الآن`
            : `انت بتنسى درس ${lesson.title} ${timeLabel}، راجعه الآن`,
      };
    })
    .sort((a, b) => a.daysUntilForget - b.daysUntilForget)
    .slice(0, 5);

  const lastStudiedAt =
    mem?.lastStudiedAt ||
    userQuizzes[0]?.createdAt ||
    userLessons[0]?.createdAt ||
    null;

  return {
    lastStudiedAt,
    weakSubjects,
    mistakeLessons,
    alerts,
  };
}

function parseJsonClean<T>(rawText: string | undefined, fallback: T): T {
  const cleaned = (rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '');
  if (!cleaned) return fallback;
  return JSON.parse(cleaned) as T;
}

function isAllowedOrigin(origin: string): boolean {
  const trimmed = origin.trim();
  if (
    trimmed === CANONICAL_APP_URL ||
    trimmed === 'http://localhost:3000' ||
    trimmed === 'http://127.0.0.1:3000' ||
    (process.env.APP_URL && trimmed === process.env.APP_URL.trim())
  ) {
    return true;
  }
  if (/^https:\/\/ais-[a-z0-9-]+\.[a-z0-9-]+\.run\.app$/i.test(trimmed)) {
    return true;
  }
  if (/^https:\/\/rafiqi-[a-z0-9-]+\.vercel\.app$/i.test(trimmed)) {
    return true;
  }
  return false;
}

async function safeCloudSync(task: () => Promise<void>): Promise<void> {
  try {
    await task();
  } catch (err) {
    console.error('Supabase cloud sync error:', err);
    throw err instanceof Error
      ? err
      : new Error('تعذر الحفظ في قاعدة البيانات (Supabase).');
  }
}

function isValidGmail(email: string): boolean {
  return /^[^\s@]+@gmail\.com$/i.test(email.trim());
}

async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';

    if (!token) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً للمتابعة.' });
      return;
    }

    const store = loadStore();

    // 1. Verify server-signed Student Bearer token
    const studentToken = verifyStudentToken(token);
    if (studentToken) {
      let matched = store.students.find((s) => s.id === studentToken.studentId);
      if (!matched) {
        // Check Supabase directly; NEVER create an empty fallback student in /tmp
        const cloudRecord = await verifyStudentInSupabase(
          studentToken.studentId
        );
        if (cloudRecord) {
          matched = cloudRecord.student;
          store.students.unshift(matched);
          store.studentProfiles[matched.id] = cloudRecord.profile;
          if (cloudRecord.bot) {
            store.studentBots[matched.id] = cloudRecord.bot;
          }
          saveStore(store);
        }
      }
      if (!matched) {
        res.status(401).json({
          error:
            'حساب الطالب غير موجود في قاعدة البيانات (Supabase). يرجى تسجيل الدخول أو إنشاء حساب جديد.',
        });
        return;
      }
      if (matched.status === 'suspended') {
        res.status(403).json({
          error:
            'تم إيقاف حسابك من قبل إدارة المنصة. تواصل عبر واتساب لتجديد الاشتراك.',
        });
        return;
      }
      req.userId = matched.id;
      req.userEmail = matched.email;
      req.userUsername = matched.username;
      next();
      return;
    }

    // 2. Fallback: verify Supabase JWT if present
    const { data, error } = await supabaseAuth.auth.getUser(token);
    if (error || !data?.user) {
      res
        .status(401)
        .json({ error: 'انتهت صلاحية الجلسة. يرجى تسجيل الدخول مرة أخرى.' });
      return;
    }

    const matchedStudent = store.students.find(
      (s) =>
        s.supabaseUserId === data.user.id ||
        s.email.toLowerCase() === (data.user.email || '').toLowerCase()
    );
    if (matchedStudent && matchedStudent.status === 'suspended') {
      res.status(403).json({
        error:
          'تم إيقاف حسابك من قبل إدارة المنصة. تواصل عبر واتساب لتجديد الاشتراك.',
      });
      return;
    }

    req.userId = matchedStudent?.id || data.user.id;
    req.userEmail = data.user.email || '';
    req.userUsername =
      matchedStudent?.username || data.user.email?.split('@')[0] || 'طالب';
    next();
  } catch (err) {
    console.error('Auth / Supabase verification error:', err);
    const message =
      err instanceof Error
        ? err.message
        : 'تعذر التحقق من هوية الطالب في قاعدة البيانات.';
    res.status(503).json({ error: message });
  }
}

function requireAdmin(
  req: AdminAuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const verified = token ? verifyAdminToken(token) : null;
  if (!verified) {
    res.status(401).json({ error: 'يرجى تسجيل الدخول بحساب المالك أو النائب.' });
    return;
  }
  req.admin = verified;
  next();
}

function ensureProfileAndBotInStore(
  store: ReturnType<typeof loadStore>,
  student: StudentDirectoryRecord
): { profile: StoredStudentProfile; bot: StoredBot; changed: boolean } {
  let profile = store.studentProfiles[student.id];
  let changed = false;
  if (!profile) {
    profile = {
      id: student.id,
      userId: student.id,
      fullName: student.username,
      username: student.username,
      age: student.age,
      email: student.email,
      avatarUrl: DEFAULT_AVATAR_URL,
    };
    store.studentProfiles[student.id] = profile;
    changed = true;
  }

  let bot = store.studentBots[student.id];
  if (!bot) {
    bot = {
      id: crypto.randomUUID(),
      userId: student.id,
      botName: 'رفيقي الشخصي',
      greeting: `أهلاً ${profile.fullName}! أنا رفيقي الخاص بك، أساعدك في فهم دروسك وملفاتك فقط.`,
    };
    store.studentBots[student.id] = bot;
    changed = true;
  }

  if (changed) {
    saveStore(store);
  }
  return { profile, bot, changed };
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

function detectPlatform(parsedUrl: URL): {
  platform: string;
  platformKey: string;
} {
  const host = parsedUrl.hostname.toLowerCase().replace(/^www\./, '');
  if (host.includes('youtube.com') || host === 'youtu.be') {
    return { platform: 'يوتيوب', platformKey: 'youtube' };
  }
  if (host.includes('vimeo.com')) {
    return { platform: 'فيميو', platformKey: 'vimeo' };
  }
  if (host.includes('drive.google.com')) {
    return { platform: 'جوجل درايف', platformKey: 'drive' };
  }
  if (host.includes('loom.com')) {
    return { platform: 'لوم', platformKey: 'loom' };
  }
  if (host.includes('coursera.org')) {
    return { platform: 'كورسيرا', platformKey: 'coursera' };
  }
  if (host.includes('udemy.com')) {
    return { platform: 'يوديمي', platformKey: 'udemy' };
  }
  if (host.includes('khanacademy.org')) {
    return { platform: 'أكاديمية خان', platformKey: 'khan' };
  }
  if (host.includes('edraak.org')) {
    return { platform: 'إدراك', platformKey: 'edraak' };
  }
  if (host.includes('ien.edu.sa')) {
    return { platform: 'بوابة عين التعليمية', platformKey: 'ien' };
  }
  return { platform: host, platformKey: 'web' };
}

function extractYouTubeId(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl);
    if (u.hostname.includes('youtu.be')) {
      return u.pathname.slice(1).split('/')[0] || null;
    }
    if (u.searchParams.get('v')) {
      return u.searchParams.get('v');
    }
    const embedMatch = u.pathname.match(/\/(?:embed|shorts|live)\/([^/?]+)/);
    return embedMatch ? embedMatch[1] : null;
  } catch {
    return null;
  }
}

const AI_BUSY_MESSAGE =
  'الرفيق مشغول الآن من كثرة الطلب، انتظر دقيقة وحاول مرة ثانية';

function isGeminiBusyError(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('429') ||
    msg.includes('503') ||
    lower.includes('overloaded') ||
    lower.includes('high demand') ||
    lower.includes('quota') ||
    lower.includes('try again later')
  );
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message:
        'مفتاح الذكاء الاصطناعي غير صالح أو غير مضبوط. يرجى التحقق من متغيرات البيئة.',
    };
  }
  if (isGeminiBusyError(msg)) {
    return {
      status: 503,
      message: AI_BUSY_MESSAGE,
    };
  }
  return {
    status: 500,
    message: 'حدث خطأ أثناء معالجة طلبك. يرجى المحاولة مرة أخرى.',
  };
}

async function generateWithRetry(
  params: Parameters<typeof ai.models.generateContent>[0],
  useTtsClient = false
) {
  const client = useTtsClient ? ttsAi : ai;
  let currentParams = params;
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await client.models.generateContent(currentParams);
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (
        (msg.includes('INVALID_ARGUMENT') || msg.includes('400')) &&
        currentParams.config?.thinkingConfig
      ) {
        const nextConfig = { ...currentParams.config };
        delete nextConfig.thinkingConfig;
        currentParams = { ...currentParams, config: nextConfig };
        continue;
      }
      const isTransient =
        isGeminiBusyError(msg) ||
        msg.includes('500') ||
        msg.includes('INTERNAL') ||
        msg.includes('fetch');
      if (!isTransient || attempt === 2) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 700 * Math.pow(2, attempt)));
    }
  }
  throw lastErr;
}

function addDaysIso(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function planToDays(planName: string): number {
  if (planName.includes('سنوي')) return 365;
  if (planName.includes('6')) return 180;
  if (planName.includes('3')) return 90;
  return 30;
}

export function createExpressApiApp(): Express {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  const handleAsync =
    <Req extends Request = Request>(
      fn: (req: Req, res: Response, next: NextFunction) => Promise<void>
    ) =>
    (req: Request, res: Response, next: NextFunction) => {
      Promise.resolve(fn(req as Req, res, next)).catch(next);
    };

  // Origin-allowlisted CORS for https://rafiqi-six.vercel.app and local dev
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    res.setHeader('Vary', 'Origin');
    if (origin && isAllowedOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader(
        'Access-Control-Allow-Methods',
        'GET, POST, PUT, PATCH, DELETE, OPTIONS'
      );
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization'
      );
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', async (_req: Request, res: Response) => {
    const supabaseDiag = await checkSupabaseTables();
    res.json({
      status: 'ok',
      appUrl: CANONICAL_APP_URL,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      cloudPersistence: Boolean(
        supabaseDiag.keyFormat === 'secret' || supabaseDiag.keyFormat === 'jwt'
      ),
      keyFormat: supabaseDiag.keyFormat,
      tablesReady: supabaseDiag.allTablesReady,
      tableStatus: supabaseDiag.tableStatus,
    });
  });

  // Hydrate store from Supabase on cold starts and cross-lambda auth/admin/bootstrap requests
  app.use('/api', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const forceFresh =
        req.path === '/site-settings' ||
        req.path === '/student-data/bootstrap' ||
        req.path === '/student-data/lessons' ||
        req.path.startsWith('/students/') ||
        req.path.startsWith('/owner/') ||
        req.method === 'PUT' ||
        req.method === 'PATCH' ||
        req.method === 'DELETE';
      await hydrateStoreFromSupabase(forceFresh);
      next();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'فشل الاتصال بقاعدة البيانات (Supabase).';
      console.error('Supabase hydration error:', message);
      if (req.path === '/site-settings') {
        next();
        return;
      }
      res.status(503).json({ error: message });
    }
  });

  // Public Site Settings (reads freeTrialDays for the Landing Page badge)
  app.get('/api/site-settings', (_req: Request, res: Response) => {
    const store = loadStore();
    res.json({
      freeTrialDays: store.siteSettings.freeTrialDays,
      updatedAt: store.siteSettings.updatedAt,
    });
  });

  // Public Subscription Request Logger (triggered when clicking "اشترك عبر واتساب")
  app.post(
    '/api/subscription-requests',
    handleAsync(async (req: Request, res: Response) => {
      const { studentName, contactInfo, planName, priceLabel } = req.body as {
        studentName?: string;
        contactInfo?: string;
        planName?: string;
        priceLabel?: string;
      };

      if (!planName || !priceLabel) {
        res.status(400).json({ error: 'بيانات الباقة مطلوبة.' });
        return;
      }

      const store = loadStore();
      const record = {
        id: crypto.randomUUID(),
        studentName: (studentName || 'زائر جديد').trim().slice(0, 80),
        contactInfo: (contactInfo || 'عبر واتساب').trim().slice(0, 120),
        planName: planName.trim().slice(0, 60),
        priceLabel: priceLabel.trim().slice(0, 40),
        status: 'pending' as const,
        createdAt: new Date().toISOString(),
      };
      await safeCloudSync(() => syncSubscriptionRequest(record));
      store.subscriptionRequests.unshift(record);
      saveStore(store);

      res.json({ request: record });
    })
  );

  // ---------------- STUDENT INSTANT GMAIL REGISTRATION & LOGIN (NO EMAIL CONFIRMATION) ----------------

  app.post(
    '/api/students/register',
    handleAsync(async (req: Request, res: Response) => {
      const { username, gmail, age, password, confirmPassword } = req.body as {
        username?: string;
        gmail?: string;
        age?: number;
        password?: string;
        confirmPassword?: string;
      };

      const cleanUsername = (username || '').trim();
      const cleanGmail = (gmail || '').trim().toLowerCase();
      const numAge = Number(age);

      if (!cleanUsername || cleanUsername.length < 2) {
        res.status(400).json({ error: 'يرجى إدخال اسم مستخدم صحيح.' });
        return;
      }
      if (!isValidGmail(cleanGmail)) {
        res.status(400).json({
          error: 'يُسمح بحسابات الجيميل فقط (يجب أن ينتهي بـ @gmail.com).',
        });
        return;
      }
      if (!Number.isFinite(numAge) || numAge < 6 || numAge > 99) {
        res.status(400).json({ error: 'يرجى إدخال عمر صحيح بين 6 و 99 سنة.' });
        return;
      }
      if (!password || password.length < 6) {
        res
          .status(400)
          .json({ error: 'يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.' });
        return;
      }
      if (password !== confirmPassword) {
        res.status(400).json({ error: 'كلمتا المرور غير متطابقتين.' });
        return;
      }

      const store = loadStore();
      const duplicate = store.students.find(
        (s) =>
          s.email.toLowerCase() === cleanGmail ||
          s.username.toLowerCase() === cleanUsername.toLowerCase()
      );
      if (duplicate) {
        res.status(409).json({
          error:
            duplicate.email.toLowerCase() === cleanGmail
              ? 'حساب الجيميل هذا مسجل مسبقاً. يمكنك تسجيل الدخول مباشرة.'
              : 'اسم المستخدم هذا مستخدم بالفعل. اختر اسماً آخر.',
        });
        return;
      }

      const trialDays = store.siteSettings.freeTrialDays;
      const studentId = crypto.randomUUID();
      const newStudent: StudentDirectoryRecord = {
        id: studentId,
        username: cleanUsername,
        email: cleanGmail,
        age: numAge,
        passwordHash: hashPassword(password),
        status: 'trial',
        planName: `تجربة مجانية (${trialDays} أيام)`,
        expiresAt: addDaysIso(trialDays),
        createdAt: new Date().toISOString(),
      };

      const profile: StoredStudentProfile = {
        id: studentId,
        userId: studentId,
        fullName: cleanUsername,
        username: cleanUsername,
        age: numAge,
        email: cleanGmail,
        avatarUrl: DEFAULT_AVATAR_URL,
      };
      const bot: StoredBot = {
        id: crypto.randomUUID(),
        userId: studentId,
        botName: 'رفيقي الشخصي',
        greeting: `أهلاً ${profile.fullName}! أنا رفيقي الخاص بك، أساعدك في فهم دروسك وملفاتك فقط.`,
      };

      await safeCloudSync(() =>
        syncStudentAndBot(newStudent, profile, bot, password)
      );

      store.students.unshift(newStudent);
      store.studentProfiles[newStudent.id] = profile;
      store.studentBots[newStudent.id] = bot;
      saveStore(store);

      const token = signStudentToken({
        studentId: newStudent.id,
        username: newStudent.username,
        email: newStudent.email,
      });

      res.json({
        token,
        student: {
          id: newStudent.id,
          username: newStudent.username,
          email: newStudent.email,
          age: newStudent.age,
          status: newStudent.status,
          planName: newStudent.planName,
          expiresAt: newStudent.expiresAt,
          createdAt: newStudent.createdAt,
        },
        profile,
        bot,
      });
    })
  );

  app.post(
    '/api/students/login',
    handleAsync(async (req: Request, res: Response) => {
      const { identifier, password } = req.body as {
        identifier?: string;
        password?: string;
      };

      const cleanId = (identifier || '').trim().toLowerCase();
      if (!cleanId || !password) {
        res.status(400).json({
          error: 'يرجى إدخال اسم المستخدم أو الجيميل مع كلمة المرور.',
        });
        return;
      }

      const store = loadStore();
      const found = store.students.find(
        (s) =>
          s.email.toLowerCase() === cleanId ||
          s.username.toLowerCase() === cleanId
      );

      if (!found) {
        res.status(401).json({
          error: 'اسم المستخدم أو الجيميل أو كلمة المرور غير صحيحة.',
        });
        return;
      }

      if (found.status === 'suspended') {
        res.status(403).json({
          error:
            'تم إيقاف حسابك من قبل إدارة المنصة. تواصل عبر واتساب لإعادة التفعيل.',
        });
        return;
      }

      let valid = false;
      let shouldSync = false;
      if (found.passwordHash) {
        valid = verifyPassword(password, found.passwordHash);
      } else if (found.email) {
        const { data } = await supabaseAuth.auth.signInWithPassword({
          email: found.email,
          password,
        });
        if (data?.user) {
          valid = true;
          found.passwordHash = hashPassword(password);
          saveStore(store);
          shouldSync = true;
        }
      }

      if (!valid) {
        res.status(401).json({
          error: 'اسم المستخدم أو الجيميل أو كلمة المرور غير صحيحة.',
        });
        return;
      }

      const { profile, bot, changed } = ensureProfileAndBotInStore(store, found);
      if (shouldSync || changed) {
        await safeCloudSync(() => syncStudentAndBot(found, profile, bot));
      }

      const token = signStudentToken({
        studentId: found.id,
        username: found.username,
        email: found.email,
      });

      res.json({
        token,
        student: {
          id: found.id,
          username: found.username,
          email: found.email,
          age: found.age,
          status: found.status,
          planName: found.planName,
          expiresAt: found.expiresAt,
          createdAt: found.createdAt,
        },
        profile,
        bot,
      });
    })
  );

  // Change Student Password Only
  app.post(
    '/api/students/change-password',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const { newPassword, confirmPassword } = req.body as {
        newPassword?: string;
        confirmPassword?: string;
      };

      if (!newPassword || newPassword.length < 6) {
        res
          .status(400)
          .json({ error: 'يجب أن تتكون كلمة المرور الجديدة من 6 أحرف على الأقل.' });
        return;
      }
      if (newPassword !== confirmPassword) {
        res.status(400).json({ error: 'كلمتا المرور غير متطابقتين.' });
        return;
      }

      const store = loadStore();
      const student = store.students.find((s) => s.id === req.userId);
      if (!student) {
        res.status(404).json({ error: 'حساب الطالب غير موجود.' });
        return;
      }

      student.passwordHash = hashPassword(newPassword);
      await safeCloudSync(() =>
        syncStudentAndBot(
          student,
          store.studentProfiles[student.id],
          store.studentBots[student.id]
        )
      );
      saveStore(store);
      res.json({ ok: true });
    })
  );

  // ---------------- STUDENT ISOLATED DATA ENDPOINTS ----------------

  app.get(
    '/api/student-data/bootstrap',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const store = loadStore();
      const userId = req.userId!;
      const student = store.students.find((s) => s.id === userId) || null;

      let profile = store.studentProfiles[userId];
      let bot = store.studentBots[userId];
      if (!profile || !bot) {
        if (student) {
          const ensured = ensureProfileAndBotInStore(store, student);
          profile = ensured.profile;
          bot = ensured.bot;
          if (ensured.changed) {
            await safeCloudSync(() => syncStudentAndBot(student, profile, bot));
          }
        } else {
          profile = {
            id: userId,
            userId,
            fullName: req.userUsername || 'طالب رفيقي',
            username: req.userUsername || 'student',
            age: 18,
            email: req.userEmail || '',
            avatarUrl: DEFAULT_AVATAR_URL,
          };
          bot = {
            id: crypto.randomUUID(),
            userId,
            botName: 'رفيقي الشخصي',
            greeting: `أهلاً ${profile.fullName}! أنا رفيقي الخاص بك، أساعدك في فهم دروسك وملفاتك فقط.`,
          };
        }
      }

      const lessons = store.studentLessons
        .filter((l) => l.userId === userId)
        .sort(
          (a, b) =>
            new Date(b.publishedAt || b.createdAt).getTime() -
            new Date(a.publishedAt || a.createdAt).getTime()
        );
      const files = store.studentFiles
        .filter((f) => f.userId === userId)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      const quizzes = store.studentQuizzes
        .filter((q) => q.userId === userId)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      const plans = store.studentStudyPlans
        .filter((p) => p.userId === userId)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );

      const emailLower = (req.userEmail || '').toLowerCase();
      const notifications = store.notifications.filter(
        (n) =>
          n.target === 'all' ||
          n.target === userId ||
          n.target.toLowerCase() === emailLower ||
          n.target.toLowerCase() === (student?.username || '').toLowerCase()
      );

      const memory = buildStudentMemoryView(store, userId);

      res.json({
        profile,
        bot,
        lessons,
        files,
        quizzes,
        plans,
        memory,
        studentMeta: student
          ? {
              id: student.id,
              username: student.username,
              email: student.email,
              age: student.age,
              status: student.status,
              planName: student.planName,
              expiresAt: student.expiresAt,
              createdAt: student.createdAt,
            }
          : null,
        notifications,
      });
    })
  );

  app.put(
    '/api/student-data/profile',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const { fullName, avatarUrl } = req.body as {
        fullName?: string;
        avatarUrl?: string;
      };
      const store = loadStore();
      const userId = req.userId!;
      const profile = store.studentProfiles[userId];
      if (!profile) {
        res.status(404).json({ error: 'الملف الشخصي غير موجود.' });
        return;
      }
      if (fullName !== undefined && fullName.trim()) {
        profile.fullName = fullName.trim();
      }
      if (avatarUrl !== undefined) {
        profile.avatarUrl = avatarUrl;
      }

      const student = store.students.find((s) => s.id === userId);
      if (student) {
        await safeCloudSync(() =>
          syncStudentAndBot(student, profile, store.studentBots[userId])
        );
      }
      saveStore(store);
      res.json({ profile });
    })
  );

  app.get(
    '/api/student-data/lessons',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const store = loadStore();
      const userId = req.userId!;
      const lessons = store.studentLessons
        .filter((l) => l.userId === userId)
        .sort(
          (a, b) =>
            new Date(b.publishedAt || b.createdAt).getTime() -
            new Date(a.publishedAt || a.createdAt).getTime()
        );
      res.json({ lessons });
    }
  );

  app.post(
    '/api/student-data/lessons',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const { title, videoUrl, platform, author, summary, content, publishedAt } =
        req.body as {
          title: string;
          videoUrl: string;
          platform: string;
          author?: string;
          summary: string;
          content: string;
          publishedAt?: string;
        };

      const now = new Date().toISOString();
      const lesson = {
        id: crypto.randomUUID(),
        userId: req.userId!,
        title: title || 'درس بدون عنوان',
        videoUrl: videoUrl || '',
        platform: platform || 'منصة تعليمية',
        author: author || '',
        summary: summary || '',
        content: content || '',
        publishedAt: publishedAt || now,
        createdAt: now,
      };
      const store = loadStore();
      await safeCloudSync(() => syncLesson(lesson));
      store.studentLessons.unshift(lesson);
      saveStore(store);
      res.json({ lesson });
    })
  );

  app.delete(
    '/api/student-data/lessons/:id',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const id = String(req.params.id || '');
      const store = loadStore();
      await safeCloudSync(() => removeLessonFromSupabase(id, req.userId!));
      store.studentLessons = store.studentLessons.filter(
        (l) => !(l.id === id && l.userId === req.userId)
      );
      saveStore(store);
      res.json({ ok: true });
    })
  );

  app.post(
    '/api/student-data/files',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const {
        lessonId,
        fileName,
        fileType,
        summary,
        extractedText,
        previewDataUrl,
      } = req.body as {
        lessonId?: string | null;
        fileName: string;
        fileType: string;
        summary: string;
        extractedText: string;
        previewDataUrl?: string;
      };

      const file = {
        id: crypto.randomUUID(),
        userId: req.userId!,
        lessonId: lessonId || null,
        fileName,
        fileType,
        summary,
        extractedText,
        previewDataUrl:
          previewDataUrl && previewDataUrl.length < 180000 ? previewDataUrl : '',
        createdAt: new Date().toISOString(),
      };
      const store = loadStore();
      await safeCloudSync(() => syncFile(file));
      store.studentFiles.unshift(file);
      saveStore(store);
      res.json({ file });
    })
  );

  app.get(
    '/api/student-data/chats',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const lessonId =
        typeof req.query.lessonId === 'string' ? req.query.lessonId : null;
      const store = loadStore();
      const chats = store.studentChats
        .filter(
          (c) => c.userId === req.userId && (!lessonId || c.lessonId === lessonId)
        )
        .sort(
          (a, b) =>
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );
      res.json({ chats });
    }
  );

  app.post(
    '/api/student-data/chats',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const { lessonId, role, content, mode } = req.body as {
        lessonId?: string | null;
        role: 'user' | 'assistant';
        content: string;
        mode: 'text' | 'voice';
      };

      const msg = {
        id: crypto.randomUUID(),
        userId: req.userId!,
        lessonId: lessonId || null,
        role: role === 'user' ? ('user' as const) : ('assistant' as const),
        content,
        mode: mode === 'voice' ? ('voice' as const) : ('text' as const),
        createdAt: new Date().toISOString(),
      };
      const store = loadStore();
      await safeCloudSync(() => syncChat(msg));
      store.studentChats.push(msg);
      saveStore(store);
      res.json({ chat: msg });
    })
  );

  app.post(
    '/api/student-data/quizzes',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const { lessonId, lessonTitle, score, totalQuestions, questions } =
        req.body as {
          lessonId?: string | null;
          lessonTitle: string;
          score: number;
          totalQuestions: number;
          questions: Array<{
            question: string;
            difficulty: string;
            options: string[];
            correctIndex: number;
            explanation: string;
          }>;
        };

      const quiz = {
        id: crypto.randomUUID(),
        userId: req.userId!,
        lessonId: lessonId || null,
        lessonTitle,
        score,
        totalQuestions,
        questions,
        createdAt: new Date().toISOString(),
      };
      const store = loadStore();
      await safeCloudSync(() => syncQuiz(quiz));
      store.studentQuizzes.unshift(quiz);
      const updatedMem = recordMemoryActivity(store, req.userId!, {
        lessonId: quiz.lessonId,
        lessonTitle: quiz.lessonTitle || 'اختبار درس',
        correctCount: quiz.score,
        totalCount: quiz.totalQuestions,
      });
      saveStore(store);
      void syncStudentMemory(updatedMem);
      res.json({ quiz });
    })
  );

  app.post(
    '/api/student-data/study-plans',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const { summaryNote, days } = req.body as {
        summaryNote: string;
        days: Array<{
          day: string;
          focusLesson: string;
          task: string;
          duration: string;
          isOldLessonReminder: boolean;
          completed?: boolean;
        }>;
      };

      const plan = {
        id: crypto.randomUUID(),
        userId: req.userId!,
        summaryNote,
        days,
        createdAt: new Date().toISOString(),
      };
      const store = loadStore();
      await safeCloudSync(() => syncStudyPlan(plan));
      store.studentStudyPlans.unshift(plan);
      saveStore(store);
      res.json({ plan });
    })
  );

  app.put(
    '/api/student-data/study-plans/:id',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const id = String(req.params.id || '');
      const { summaryNote, days } = req.body as {
        summaryNote?: string;
        days?: Array<{
          day: string;
          focusLesson: string;
          task: string;
          duration: string;
          isOldLessonReminder: boolean;
          completed?: boolean;
        }>;
      };

      const store = loadStore();
      const plan = store.studentStudyPlans.find(
        (p) => p.id === id && p.userId === req.userId
      );
      if (!plan) {
        res.status(404).json({ error: 'الخطة غير موجودة.' });
        return;
      }
      if (summaryNote !== undefined) plan.summaryNote = summaryNote;
      if (days !== undefined) plan.days = days;
      await safeCloudSync(() => syncStudyPlan(plan));
      saveStore(store);
      res.json({ plan });
    })
  );

  // ---------------- OWNER & DEPUTY AUTH + DASHBOARD APIs ----------------
  // Strict Privacy: Owner/Deputy endpoints ONLY expose account metadata, NEVER student chats, lessons, files, or quizzes.

  app.get('/api/owner/status', (_req: Request, res: Response) => {
    const store = loadStore();
    res.json({ initialized: Boolean(store.owner) });
  });

  app.post(
    '/api/owner/setup',
    handleAsync(async (req: Request, res: Response) => {
      const { username, password, confirmPassword } = req.body as {
        username?: string;
        password?: string;
        confirmPassword?: string;
      };

      const store = loadStore();
      if (store.owner) {
        res.status(409).json({
          error: 'تم إعداد حساب المالك مسبقاً. يرجى تسجيل الدخول.',
        });
        return;
      }

      const cleanUser = (username || '').trim();
      if (!cleanUser || cleanUser.length < 2) {
        res.status(400).json({ error: 'يرجى إدخال اسم مستخدم صحيح للمالك.' });
        return;
      }
      if (!password || password.length < 6) {
        res
          .status(400)
          .json({ error: 'يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.' });
        return;
      }
      if (password !== confirmPassword) {
        res.status(400).json({ error: 'كلمتا المرور غير متطابقتين.' });
        return;
      }

      const now = new Date().toISOString();
      const ownerRecord = {
        username: cleanUser,
        passwordHash: hashPassword(password),
        createdAt: now,
        updatedAt: now,
      };
      await safeCloudSync(() => syncOwner(ownerRecord));
      store.owner = ownerRecord;
      saveStore(store);

      const token = signAdminToken({ role: 'owner', username: cleanUser });
      res.json({ token, role: 'owner', username: cleanUser });
    })
  );

  app.post('/api/owner/login', (req: Request, res: Response) => {
    const { username, password } = req.body as {
      username?: string;
      password?: string;
    };

    const store = loadStore();
    if (!store.owner) {
      res
        .status(400)
        .json({ error: 'لم يتم إنشاء حساب المالك بعد. قم بالإعداد أولاً.' });
      return;
    }

    const cleanUser = (username || '').trim();
    if (!cleanUser || !password) {
      res.status(400).json({ error: 'يرجى إدخال اسم المستخدم وكلمة المرور.' });
      return;
    }

    if (
      cleanUser.toLowerCase() === store.owner.username.toLowerCase() &&
      verifyPassword(password, store.owner.passwordHash)
    ) {
      const token = signAdminToken({
        role: 'owner',
        username: store.owner.username,
      });
      res.json({ token, role: 'owner', username: store.owner.username });
      return;
    }

    const deputy = store.deputies.find(
      (d) =>
        d.username.toLowerCase() === cleanUser.toLowerCase() &&
        verifyPassword(password, d.passwordHash)
    );
    if (deputy) {
      const token = signAdminToken({
        role: 'deputy',
        username: deputy.username,
      });
      res.json({ token, role: 'deputy', username: deputy.username });
      return;
    }

    res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' });
  });

  app.get(
    '/api/owner/dashboard',
    requireAdmin,
    (req: AdminAuthenticatedRequest, res: Response) => {
      const store = loadStore();
      const activeSubscribersCount = store.students.filter(
        (s) => s.status === 'active'
      ).length;
      const trialStudentsCount = store.students.filter(
        (s) => s.status === 'trial'
      ).length;

      res.json({
        role: req.admin?.role,
        username: req.admin?.username,
        freeTrialDays: store.siteSettings.freeTrialDays,
        stats: {
          activeSubscribersCount,
          trialStudentsCount,
          totalStudentsCount: store.students.length,
          pendingRequestsCount: store.subscriptionRequests.filter(
            (r) => r.status === 'pending'
          ).length,
        },
        students: store.students.map((s) => ({
          id: s.id,
          username: s.username,
          email: s.email,
          age: s.age,
          status: s.status,
          planName: s.planName,
          expiresAt: s.expiresAt,
          createdAt: s.createdAt,
        })),
        subscriptionRequests: store.subscriptionRequests,
        notifications: store.notifications,
        deputies:
          req.admin?.role === 'owner'
            ? store.deputies.map((d) => ({
                id: d.id,
                username: d.username,
                createdAt: d.createdAt,
              }))
            : [],
      });
    }
  );

  app.put(
    '/api/owner/trial-days',
    requireAdmin,
    handleAsync(async (req: AdminAuthenticatedRequest, res: Response) => {
      const days = Number((req.body as { days?: number }).days);
      if (!Number.isFinite(days) || days < 0 || days > 365) {
        res
          .status(400)
          .json({ error: 'يرجى إدخال عدد أيام صحيح بين 0 و 365.' });
        return;
      }

      const store = loadStore();
      const nextDays = Math.round(days);
      await safeCloudSync(() => syncSiteSettings(nextDays));
      store.siteSettings.freeTrialDays = nextDays;
      store.siteSettings.updatedAt = new Date().toISOString();
      saveStore(store);

      res.json({ freeTrialDays: store.siteSettings.freeTrialDays });
    })
  );

  app.post(
    '/api/owner/students',
    requireAdmin,
    handleAsync(async (req: AdminAuthenticatedRequest, res: Response) => {
      const { username, email, age, password, status, planName } = req.body as {
        username?: string;
        email?: string;
        age?: number;
        password?: string;
        status?: 'trial' | 'active';
        planName?: string;
      };

      const cleanEmail = (email || '').trim().toLowerCase();
      const cleanUsername = (username || '').trim();
      if (
        !cleanUsername ||
        !isValidGmail(cleanEmail) ||
        !password ||
        password.length < 6
      ) {
        res.status(400).json({
          error:
            'يرجى إدخال اسم المستخدم وحساب جيميل (@gmail.com) وكلمة مرور (6 أحرف على الأقل).',
        });
        return;
      }

      const store = loadStore();
      if (
        store.students.some(
          (s) =>
            s.email.toLowerCase() === cleanEmail ||
            s.username.toLowerCase() === cleanUsername.toLowerCase()
        )
      ) {
        res
          .status(409)
          .json({ error: 'يوجد طالب مسجل بنفس اسم المستخدم أو الجيميل.' });
        return;
      }

      const chosenStatus = status === 'active' ? 'active' : 'trial';
      const chosenPlan =
        chosenStatus === 'active'
          ? planName || 'اشتراك شهري'
          : `تجربة مجانية (${store.siteSettings.freeTrialDays} أيام)`;
      const days =
        chosenStatus === 'active'
          ? planToDays(chosenPlan)
          : store.siteSettings.freeTrialDays;

      const studentId = crypto.randomUUID();
      const student: StudentDirectoryRecord = {
        id: studentId,
        username: cleanUsername,
        email: cleanEmail,
        age: Number(age) || 18,
        passwordHash: hashPassword(password),
        status: chosenStatus,
        planName: chosenPlan,
        expiresAt: addDaysIso(days),
        createdAt: new Date().toISOString(),
      };

      const profile: StoredStudentProfile = {
        id: studentId,
        userId: studentId,
        fullName: cleanUsername,
        username: cleanUsername,
        age: student.age,
        email: cleanEmail,
        avatarUrl: DEFAULT_AVATAR_URL,
      };
      const bot: StoredBot = {
        id: crypto.randomUUID(),
        userId: studentId,
        botName: 'رفيقي الشخصي',
        greeting: `أهلاً ${profile.fullName}! أنا رفيقي الخاص بك، أساعدك في فهم دروسك وملفاتك فقط.`,
      };

      await safeCloudSync(() =>
        syncStudentAndBot(student, profile, bot, password)
      );

      store.students.unshift(student);
      store.studentProfiles[student.id] = profile;
      store.studentBots[student.id] = bot;
      saveStore(store);

      res.json({
        student: {
          id: student.id,
          username: student.username,
          email: student.email,
          age: student.age,
          status: student.status,
          planName: student.planName,
          expiresAt: student.expiresAt,
          createdAt: student.createdAt,
        },
      });
    })
  );

  app.patch(
    '/api/owner/students/:id/status',
    requireAdmin,
    handleAsync(async (req: AdminAuthenticatedRequest, res: Response) => {
      const id = String(req.params.id || '');
      const { status } = req.body as {
        status?: 'trial' | 'active' | 'suspended';
      };

      if (status !== 'trial' && status !== 'active' && status !== 'suspended') {
        res.status(400).json({ error: 'حالة الحساب غير صالحة.' });
        return;
      }

      const store = loadStore();
      const student = store.students.find((s) => s.id === id);
      if (!student) {
        res.status(404).json({ error: 'لم يتم العثور على الطالب.' });
        return;
      }

      student.status = status;
      await safeCloudSync(() =>
        syncStudentAndBot(
          student,
          store.studentProfiles[student.id],
          store.studentBots[student.id]
        )
      );
      saveStore(store);
      res.json({ student });
    })
  );

  app.delete(
    '/api/owner/students/:id',
    requireAdmin,
    handleAsync(async (req: AdminAuthenticatedRequest, res: Response) => {
      const id = String(req.params.id || '');
      const store = loadStore();
      const before = store.students.length;
      if (!store.students.some((s) => s.id === id)) {
        res.status(404).json({ error: 'لم يتم العثور على الطالب.' });
        return;
      }
      await safeCloudSync(() => removeStudentFromSupabase(id));
      store.students = store.students.filter((s) => s.id !== id);
      if (store.students.length === before) {
        res.status(404).json({ error: 'لم يتم العثور على الطالب.' });
        return;
      }
      delete store.studentProfiles[id];
      delete store.studentBots[id];
      store.studentLessons = store.studentLessons.filter((l) => l.userId !== id);
      store.studentFiles = store.studentFiles.filter((f) => f.userId !== id);
      store.studentChats = store.studentChats.filter((c) => c.userId !== id);
      store.studentQuizzes = store.studentQuizzes.filter((q) => q.userId !== id);
      store.studentStudyPlans = store.studentStudyPlans.filter(
        (p) => p.userId !== id
      );
      saveStore(store);
      res.json({ deletedId: id });
    })
  );

  app.post(
    '/api/owner/students/:id/renew',
    requireAdmin,
    handleAsync(async (req: AdminAuthenticatedRequest, res: Response) => {
      const id = String(req.params.id || '');
      const { planName } = req.body as { planName?: string };
      const chosenPlan = planName || 'اشتراك شهري';
      const days = planToDays(chosenPlan);

      const store = loadStore();
      const student = store.students.find((s) => s.id === id);
      if (!student) {
        res.status(404).json({ error: 'لم يتم العثور على الطالب.' });
        return;
      }

      student.status = 'active';
      student.planName = chosenPlan;
      student.expiresAt = addDaysIso(days);
      await safeCloudSync(() =>
        syncStudentAndBot(
          student,
          store.studentProfiles[student.id],
          store.studentBots[student.id]
        )
      );
      saveStore(store);

      res.json({ student });
    })
  );

  app.post(
    '/api/owner/notifications',
    requireAdmin,
    handleAsync(async (req: AdminAuthenticatedRequest, res: Response) => {
      const { target, title, message } = req.body as {
        target?: string;
        title?: string;
        message?: string;
      };

      if (!message || !message.trim()) {
        res.status(400).json({ error: 'يرجى كتابة نص الإشعار.' });
        return;
      }

      const store = loadStore();
      const note = {
        id: crypto.randomUUID(),
        target: (target || 'all').trim(),
        title: (title || 'تذكير بتجديد الاشتراك').trim(),
        message: message.trim(),
        createdAt: new Date().toISOString(),
      };
      await safeCloudSync(() => syncNotification(note));
      store.notifications.unshift(note);
      saveStore(store);

      res.json({ notification: note });
    })
  );

  app.patch(
    '/api/owner/subscription-requests/:id',
    requireAdmin,
    handleAsync(async (req: AdminAuthenticatedRequest, res: Response) => {
      const id = String(req.params.id || '');
      const store = loadStore();
      const reqItem = store.subscriptionRequests.find((r) => r.id === id);
      if (!reqItem) {
        res.status(404).json({ error: 'الطلب غير موجود.' });
        return;
      }
      reqItem.status = 'handled';
      await safeCloudSync(() => syncSubscriptionRequest(reqItem));
      saveStore(store);
      res.json({ request: reqItem });
    })
  );

  app.put(
    '/api/owner/credentials',
    requireAdmin,
    handleAsync(async (req: AdminAuthenticatedRequest, res: Response) => {
      if (req.admin?.role !== 'owner') {
        res.status(403).json({ error: 'هذا الإجراء متاح للمالك الأساسي فقط.' });
        return;
      }

      const { currentPassword, newUsername, newPassword } = req.body as {
        currentPassword?: string;
        newUsername?: string;
        newPassword?: string;
      };

      const store = loadStore();
      if (!store.owner || !currentPassword) {
        res.status(400).json({ error: 'يرجى إدخال كلمة المرور الحالية.' });
        return;
      }

      if (!verifyPassword(currentPassword, store.owner.passwordHash)) {
        res.status(401).json({ error: 'كلمة المرور الحالية غير صحيحة.' });
        return;
      }

      if (newUsername && newUsername.trim().length >= 2) {
        store.owner.username = newUsername.trim();
      }
      if (newPassword) {
        if (newPassword.length < 6) {
          res
            .status(400)
            .json({ error: 'كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل.' });
          return;
        }
        store.owner.passwordHash = hashPassword(newPassword);
      }
      store.owner.updatedAt = new Date().toISOString();
      await safeCloudSync(() => syncOwner(store.owner!));
      saveStore(store);

      const newToken = signAdminToken({
        role: 'owner',
        username: store.owner.username,
      });
      res.json({ username: store.owner.username, token: newToken });
    })
  );

  app.post(
    '/api/owner/deputies',
    requireAdmin,
    handleAsync(async (req: AdminAuthenticatedRequest, res: Response) => {
      if (req.admin?.role !== 'owner') {
        res.status(403).json({ error: 'إضافة نائب متاحة للمالك الأساسي فقط.' });
        return;
      }

      const { username, password } = req.body as {
        username?: string;
        password?: string;
      };

      const cleanUser = (username || '').trim();
      if (!cleanUser || !password || password.length < 6) {
        res.status(400).json({
          error: 'أدخل اسم مستخدم وكلمة مرور (6 أحرف على الأقل) للنائب.',
        });
        return;
      }

      const store = loadStore();
      if (
        store.owner?.username.toLowerCase() === cleanUser.toLowerCase() ||
        store.deputies.some(
          (d) => d.username.toLowerCase() === cleanUser.toLowerCase()
        )
      ) {
        res.status(409).json({ error: 'اسم المستخدم مستخدم بالفعل.' });
        return;
      }

      const deputy = {
        id: crypto.randomUUID(),
        username: cleanUser,
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString(),
      };
      await safeCloudSync(() => syncDeputy(deputy));
      store.deputies.push(deputy);
      saveStore(store);

      res.json({
        deputy: {
          id: deputy.id,
          username: deputy.username,
          createdAt: deputy.createdAt,
        },
      });
    })
  );

  app.delete(
    '/api/owner/deputies/:id',
    requireAdmin,
    handleAsync(async (req: AdminAuthenticatedRequest, res: Response) => {
      if (req.admin?.role !== 'owner') {
        res.status(403).json({ error: 'هذا الإجراء متاح للمالك الأساسي فقط.' });
        return;
      }
      const id = String(req.params.id || '');
      const store = loadStore();
      await safeCloudSync(() => removeDeputyFromSupabase(id));
      store.deputies = store.deputies.filter((d) => d.id !== id);
      saveStore(store);
      res.json({ deletedId: id });
    })
  );

  // ---------------- STUDENT AI ENDPOINTS ----------------

  app.post(
    '/api/lessons/analyze',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { url, title, notes } = req.body as {
          url?: string;
          title?: string;
          notes?: string;
        };

        if (!url || typeof url !== 'string' || !url.trim()) {
          res.status(400).json({ error: 'يرجى إدخال رابط الدرس الصحيح.' });
          return;
        }

        let parsed: URL;
        try {
          parsed = new URL(url.trim());
        } catch {
          res.status(400).json({ error: 'صيغة الرابط غير صحيحة.' });
          return;
        }

        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          res.status(400).json({ error: 'يجب أن يبدأ الرابط بـ https أو http.' });
          return;
        }

        if (isBlockedHostname(parsed.hostname)) {
          res.status(400).json({ error: 'هذا الرابط غير مسموح به.' });
          return;
        }

        const { platform, platformKey } = detectPlatform(parsed);
        let detectedTitle = typeof title === 'string' ? title.trim() : '';
        let author = '';
        let publishedAt = new Date().toISOString();

        if (platformKey === 'youtube') {
          const ytId = extractYouTubeId(parsed.toString());
          const canonical = ytId
            ? `https://www.youtube.com/watch?v=${encodeURIComponent(ytId)}`
            : parsed.toString();
          try {
            const oembedRes = await fetch(
              `https://www.youtube.com/oembed?url=${encodeURIComponent(canonical)}&format=json`,
              { signal: AbortSignal.timeout(6000) }
            );
            if (oembedRes.ok) {
              const oembed = (await oembedRes.json()) as {
                title?: string;
                author_name?: string;
              };
              if (!detectedTitle && oembed.title) {
                detectedTitle = oembed.title;
              }
              if (oembed.author_name) {
                author = oembed.author_name;
              }
            }
          } catch {
            // Continue gracefully
          }
        } else if (platformKey === 'vimeo') {
          try {
            const oembedRes = await fetch(
              `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(parsed.toString())}`,
              { signal: AbortSignal.timeout(6000) }
            );
            if (oembedRes.ok) {
              const oembed = (await oembedRes.json()) as {
                title?: string;
                author_name?: string;
                upload_date?: string;
              };
              if (!detectedTitle && oembed.title) {
                detectedTitle = oembed.title;
              }
              if (oembed.author_name) {
                author = oembed.author_name;
              }
              if (oembed.upload_date) {
                const parsedDate = new Date(oembed.upload_date);
                if (!Number.isNaN(parsedDate.getTime())) {
                  publishedAt = parsedDate.toISOString();
                }
              }
            }
          } catch {
            // Continue gracefully
          }
        }

        if (!process.env.GEMINI_API_KEY) {
          const finalTitle =
            detectedTitle || `درس من ${platform}`;
          const fallbackSummary = notes?.trim()
            ? notes.trim().slice(0, 320)
            : `درس مضاف من منصة ${platform}${author ? ` (${author})` : ''}.`;
          const combinedContent = [
            `عنوان الدرس: ${finalTitle}`,
            author ? `المقدم / القناة: ${author}` : '',
            notes?.trim() ? `ملاحظات الطالب:\n${notes.trim()}` : '',
          ]
            .filter(Boolean)
            .join('\n\n');

          res.json({
            title: finalTitle,
            platform,
            author,
            publishedAt,
            summary: fallbackSummary,
            content: combinedContent,
          });
          return;
        }

        const prompt = `أنت مساعد دراسي ذكي باللغة العربية اسمك "رفيقي".
قام الطالب بإضافة درس جديد من منصة "${platform}":
- الرابط: ${parsed.toString()}
- العنوان المبدئي: ${detectedTitle || 'غير محدد'}
- اسم القناة أو المقدم: ${author || 'غير محدد'}
- ملاحظات أو نص الدرس الذي أضافه الطالب: ${notes?.trim() || 'لا توجد ملاحظات إضافية'}

المطلوب بصيغة JSON:
1. "title": عنوان واضح وجذاب ومباشر للدرس باللغة العربية (استخدم العنوان المبدئي أو ترجمه/صغه بوضوح إذا كان إنجليزياً مع الحفاظ على المصطلحات الأساسية).
2. "summary": ملخص تعليمي منظم ومفيد لما يتناوله الدرس باللغة العربية (3-5 جمل مركزة).
3. "studyContent": نص دراسي منظم يتضمن المفاهيم الأساسية والنقاط المهمة المستفادة من عنوان الدرس وملاحظات الطالب وموضوعه التعليمي ليكون مرجعاً للبوت لاحقاً.`;

        const response = await generateWithRetry({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                summary: { type: Type.STRING },
                studyContent: { type: Type.STRING },
              },
              required: ['title', 'summary', 'studyContent'],
            },
          },
        });

        const rawLessonText = (response.text || '{}')
          .trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '');
        const parsedJson = JSON.parse(rawLessonText) as {
          title?: string;
          summary?: string;
          studyContent?: string;
        };

        const finalTitle =
          detectedTitle || parsedJson.title || `درس من ${platform}`;
        const combinedContent = [
          notes?.trim() ? `ملاحظات الطالب:\n${notes.trim()}` : '',
          parsedJson.studyContent || '',
          parsedJson.summary ? `\nملخص الدرس:\n${parsedJson.summary}` : '',
        ]
          .filter(Boolean)
          .join('\n\n');

        res.json({
          title: finalTitle,
          platform,
          author,
          publishedAt,
          summary: parsedJson.summary || '',
          content: combinedContent,
        });
      } catch (err) {
        console.error('Lesson analyze error:', err);
        const formatted = formatGeminiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  app.post(
    '/api/files/analyze',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { fileName, mimeType, base64Data, textContent, lessonTitle } =
          req.body as {
            fileName?: string;
            mimeType?: string;
            base64Data?: string;
            textContent?: string;
            lessonTitle?: string;
          };

        if (!fileName || (!base64Data && !textContent)) {
          res
            .status(400)
            .json({ error: 'يرجى اختيار ملف أو صورة صالحة للتحليل.' });
          return;
        }

        const safeMime = (mimeType || 'application/octet-stream').toLowerCase();
        const isMultimodal =
          safeMime.startsWith('image/') || safeMime === 'application/pdf';

        if (!process.env.GEMINI_API_KEY) {
          if (!isMultimodal) {
            const plainText = (
              textContent ||
              (base64Data
                ? Buffer.from(base64Data, 'base64').toString('utf8')
                : '')
            ).trim();
            res.json({
              suggestedTitle: fileName,
              summary: plainText.slice(0, 280) || `ملف نصي: ${fileName}`,
              extractedText: plainText.slice(0, 30000),
            });
            return;
          }
          res.status(503).json({
            error:
              'يلزم إضافة مفتاح الذكاء الاصطناعي (GEMINI_API_KEY) في إعدادات Vercel لقراءة الصور وملفات PDF تلقائياً.',
          });
          return;
        }

        const instructionText = `أنت "رفيقي"، مساعد دراسي ذكي للطالب.
قام الطالب برفع ملف بعنوان "${fileName}"${lessonTitle ? ` مرتبط بالدرس "${lessonTitle}"` : ''}.
اقرأ محتوى الملف أو الصورة بدقة تامة واستخرج كل النصوص والمعلومات العلمية والمفاهيم الموجودة فيه.
أعد النتيجة بصيغة JSON تحتوي على:
- "suggestedTitle": عنوان دراسي مناسب للملف باللغة العربية.
- "summary": ملخص واضح ومرتب لأهم نقاط الملف باللغة العربية.
- "extractedText": النص والمحتوى الدراسي الكامل المستخرج من الملف أو الصورة بدقة لكي يعتمد عليه البوت في الإجابة والاختبارات.`;

        const parts: Array<
          | { text: string }
          | { inlineData: { mimeType: string; data: string } }
        > = [];

        if (isMultimodal && base64Data) {
          parts.push({
            inlineData: {
              mimeType: safeMime,
              data: base64Data,
            },
          });
          parts.push({ text: instructionText });
        } else {
          const decodedText =
            textContent ||
            (base64Data
              ? Buffer.from(base64Data, 'base64').toString('utf8')
              : '');
          parts.push({
            text: `${instructionText}\n\nمحتوى الملف النصي:\n${decodedText.slice(0, 30000)}`,
          });
        }

        const response = await generateWithRetry({
          model: 'gemini-4-hydrogen',
          contents: { parts },
          config: {
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                suggestedTitle: { type: Type.STRING },
                summary: { type: Type.STRING },
                extractedText: { type: Type.STRING },
              },
              required: ['suggestedTitle', 'summary', 'extractedText'],
            },
          },
        });

        const rawFileText = (response.text || '{}')
          .trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '');
        const parsedJson = JSON.parse(rawFileText) as {
          suggestedTitle?: string;
          summary?: string;
          extractedText?: string;
        };

        res.json({
          suggestedTitle: parsedJson.suggestedTitle || fileName,
          summary: parsedJson.summary || '',
          extractedText: parsedJson.extractedText || '',
        });
      } catch (err) {
        console.error('File analyze error:', err);
        const formatted = formatGeminiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  app.post(
    '/api/chat',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const {
          message,
          lesson,
          relatedFiles,
          history,
          botName,
          mode,
          actionType,
        } = req.body as {
          message?: string;
          lesson?: {
            title?: string;
            platform?: string;
            videoUrl?: string;
            content?: string;
            summary?: string;
          } | null;
          relatedFiles?: Array<{
            fileName?: string;
            extractedText?: string;
            summary?: string;
          }>;
          history?: Array<{ role: string; content: string }>;
          botName?: string;
          mode?: 'text' | 'voice';
          actionType?: 'chat' | 'summarize';
        };

        if (!message || typeof message !== 'string') {
          res.status(400).json({ error: 'يرجى كتابة سؤالك أولاً.' });
          return;
        }

        const filesContext = (relatedFiles || [])
          .map(
            (f, idx) =>
              `ملف مرفق ${idx + 1} (${f.fileName || 'ملف'}):\n${f.extractedText || f.summary || ''}`
          )
          .join('\n\n');

        const lessonContext = lesson
          ? `عنوان الدرس: ${lesson.title || 'غير محدد'}
المنصة: ${lesson.platform || 'غير محدد'}
محتوى الدرس وملخصه:
${lesson.content || lesson.summary || 'لا يوجد نص تفصيلي مضاف بعد.'}`
          : 'لم يحدد الطالب درساً بعد.';

        const hasContext = Boolean(
          (lesson && (lesson.content || lesson.summary || lesson.title)) ||
            filesContext.trim()
        );

        const systemInstruction = `أنت "${botName || 'رفيقي'}"، البوت الدراسي الشخصي والخاص بهذا الطالب فقط.
قواعدك الصارمة:
1. أجب باللغة العربية الواضحة، الودودة، والمشجعة للطالب.
2. التزم التزاماً صارماً بالإجابة من محتوى الدرس والملفات المرفقة الخاصة بهذا الطالب فقط، ولا تخرج عن موضوع الدرس أبداً.
3. إذا سأل الطالب سؤالاً خارج نطاق الدرس الحالي أو لا توجد معلومات عنه في الدرس، اعتذر بلطف وأخبره أنك مخصص للإجابة من الدرس الحالي فقط، واقترح عليه نقاطاً من داخل الدرس ليسأل عنها.
4. ${
          mode === 'voice'
            ? 'الوضع الحالي هو الوضع الصوتي: اجعل إجابتك مركزة ومباشرة وطبيعية للقراءة الصوتية دون رموز تنسيق مثل النجوم ** أو القوائم المعقدة.'
            : 'نظم إجابتك بنقاط واضحة وسهلة القراءة على شاشة الجوال.'
        }
${
  actionType === 'summarize'
    ? '5. طلب الطالب تلخيص الدرس: قدم ملخصاً شاملاً ومرتباً للنقاط الرئيسية والمفاهيم الأساسية في الدرس الحالي فقط.'
    : ''
}

--- بيانات الدرس الحالي للطالب ---
${lessonContext}

${filesContext ? `--- الملفات والصور المرفوعة من الطالب ---\n${filesContext}` : ''}`;

        if (!hasContext) {
          res.json({
            reply:
              'أهلاً بك! لم تضف درساً أو ملفاً بعد لأشرح لك منه. أضف رابط درس جديد أو ارفع صورة أو ملفاً من صفحتك الشخصية وسأكون جاهزاً لمساعدتك فوراً!',
          });
          return;
        }

        if (!process.env.GEMINI_API_KEY) {
          res.status(503).json({
            error:
              'مفتاح الذكاء الاصطناعي (GEMINI_API_KEY) غير مضبوط في إعدادات Vercel حالياً.',
          });
          return;
        }

        const conversationText = (history || [])
          .slice(-8)
          .map(
            (h) =>
              `${h.role === 'user' ? 'الطالب' : 'رفيقي'}: ${h.content}`
          )
          .join('\n');

        const fullPrompt = conversationText
          ? `${conversationText}\nالطالب: ${message}\nرفيقي:`
          : `الطالب: ${message}`;

        const response = await generateWithRetry({
          model: 'gemini-4-hydrogen',
          contents: fullPrompt,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });

        res.json({
          reply:
            response.text?.trim() ||
            'لم أتمكن من صياغة إجابة الآن، حاول طرح السؤال بطريقة أخرى من الدرس.',
        });
      } catch (err) {
        console.error('Chat error:', err);
        const formatted = formatGeminiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  app.post(
    '/api/quiz/generate',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { lesson, relatedFiles } = req.body as {
          lesson?: {
            title?: string;
            content?: string;
            summary?: string;
          } | null;
          relatedFiles?: Array<{
            fileName?: string;
            extractedText?: string;
            summary?: string;
          }>;
        };

        if (!lesson && (!relatedFiles || relatedFiles.length === 0)) {
          res
            .status(400)
            .json({ error: 'يرجى اختيار درس لإنشاء الاختبار منه.' });
          return;
        }

        if (!process.env.GEMINI_API_KEY) {
          res.status(503).json({
            error:
              'مفتاح الذكاء الاصطناعي (GEMINI_API_KEY) غير مضبوط في إعدادات Vercel حالياً.',
          });
          return;
        }

        const filesText = (relatedFiles || [])
          .map((f) => `${f.fileName}: ${f.extractedText || f.summary || ''}`)
          .join('\n');

        const prompt = `أنشئ اختباراً تعليمياً من 5 أسئلة اختيار من متعدد باللغة العربية اعتماداً على محتوى هذا الدرس فقط:
عنوان الدرس: ${lesson?.title || 'درس الطالب'}
المحتوى:
${lesson?.content || lesson?.summary || ''}
${filesText}

شروط الأسئلة الصارمة:
- بالضبط 5 أسئلة.
- السؤال 1 والسؤال 2 بمستوى: "سهل"
- السؤال 3 والسؤال 4 بمستوى: "متوسط"
- السؤال 5 بمستوى: "صعب"
- لكل سؤال 4 خيارات واضحة ومختلفة (options)، ورقم الإجابة الصحيحة (correctIndex من 0 إلى 3)، وشرح مختصر للإجابة من الدرس (explanation).`;

        const response = await generateWithRetry({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                questions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      question: { type: Type.STRING },
                      difficulty: { type: Type.STRING },
                      options: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      correctIndex: { type: Type.INTEGER },
                      explanation: { type: Type.STRING },
                    },
                    required: [
                      'question',
                      'difficulty',
                      'options',
                      'correctIndex',
                      'explanation',
                    ],
                  },
                },
              },
              required: ['questions'],
            },
          },
        });

        const rawQuizText = (response.text || '{}')
          .trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '');
        const parsed = JSON.parse(rawQuizText) as {
          questions?: Array<{
            question: string;
            difficulty: string;
            options: string[];
            correctIndex: number;
            explanation: string;
          }>;
        };

        res.json({ questions: (parsed.questions || []).slice(0, 5) });
      } catch (err) {
        console.error('Quiz generate error:', err);
        const formatted = formatGeminiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  app.post(
    '/api/flashcards',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { lesson, relatedFiles } = req.body as {
          lesson?: {
            title?: string;
            content?: string;
            summary?: string;
          } | null;
          relatedFiles?: Array<{
            fileName?: string;
            extractedText?: string;
            summary?: string;
          }>;
        };

        if (!lesson && (!relatedFiles || relatedFiles.length === 0)) {
          res
            .status(400)
            .json({ error: 'يرجى اختيار درس لإنشاء بطاقات المراجعة.' });
          return;
        }

        if (!process.env.GEMINI_API_KEY) {
          res.status(503).json({
            error:
              'مفتاح الذكاء الاصطناعي (GEMINI_API_KEY) غير مضبوط في إعدادات Vercel حالياً.',
          });
          return;
        }

        const filesText = (relatedFiles || [])
          .map((f) => `${f.fileName}: ${f.extractedText || f.summary || ''}`)
          .join('\n');

        const prompt = `أنشئ 6 بطاقات مراجعة ذكية (Flashcards) باللغة العربية من هذا الدرس فقط لمساعدة الطالب على الحفظ والفهم السريع:
عنوان الدرس: ${lesson?.title || 'درس الطالب'}
المحتوى:
${lesson?.content || lesson?.summary || ''}
${filesText}

كل بطاقة تحتوي على:
- "front": سؤال قصير أو مصطلح أساسي.
- "back": الإجابة أو الشرح الدقيق من الدرس.
- "hint": تلميح سريع من كلمة أو جملة قصيرة.`;

        const response = await generateWithRetry({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                cards: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      front: { type: Type.STRING },
                      back: { type: Type.STRING },
                      hint: { type: Type.STRING },
                    },
                    required: ['front', 'back', 'hint'],
                  },
                },
              },
              required: ['cards'],
            },
          },
        });

        const rawCardsText = (response.text || '{}')
          .trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '');
        const parsed = JSON.parse(rawCardsText) as {
          cards?: Array<{ front: string; back: string; hint: string }>;
        };

        res.json({ cards: parsed.cards || [] });
      } catch (err) {
        console.error('Flashcards error:', err);
        const formatted = formatGeminiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  app.post(
    '/api/study-plan',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { lessons, quizzes } = req.body as {
          lessons?: Array<{
            id: string;
            title: string;
            platform?: string;
            createdAt?: string;
            summary?: string;
          }>;
          quizzes?: Array<{
            lessonId?: string;
            score: number;
            totalQuestions: number;
            createdAt?: string;
          }>;
        };

        const studentLessons = lessons || [];
        if (studentLessons.length === 0) {
          res.status(400).json({
            error:
              'أضف درساً واحداً على الأقل ليتمكن رفيقي من بناء خطة أسبوعية مخصصة لك.',
          });
          return;
        }

        if (!process.env.GEMINI_API_KEY) {
          res.status(503).json({
            error:
              'مفتاح الذكاء الاصطناعي (GEMINI_API_KEY) غير مضبوط في إعدادات Vercel حالياً.',
          });
          return;
        }

        const lessonsList = studentLessons
          .map(
            (l, i) =>
              `${i + 1}. "${l.title}" (${l.platform || 'درس'}) - أضيف بتاريخ: ${l.createdAt ? new Date(l.createdAt).toLocaleDateString('ar-EG') : 'سابقاً'}`
          )
          .join('\n');

        const quizList = (quizzes || [])
          .map(
            (q) =>
              `اختبار: ${q.score}/${q.totalQuestions} بتاريخ ${q.createdAt ? new Date(q.createdAt).toLocaleDateString('ar-EG') : ''}`
          )
          .join('\n');

        const prompt = `أنت "رفيقي"، المستشار الدراسي الخاص بهذا الطالب.
لدى الطالب الدروس التالية (مرتبة من الأحدث للأقدم):
${lessonsList}

نتائج اختباراته السابقة:
${quizList || 'لم يجرِ اختبارات بعد.'}

أنشئ خطة مراجعة أسبوعية ذكية من 7 أيام (السبت إلى الجمعة) باللغة العربية، مع التركيز على تذكير الطالب بدروسه القديمة (المتباعدة زمنياً) حتى لا ينساها!
أعد النتيجة بصيغة JSON تحتوي على:
- "summaryNote": رسالة تشجيعية من رفيقي تذكر الطالب بأهم الدروس القديمة التي حان وقت مراجعتها.
- "days": مصفوفة من 7 عناصر (من السبت للجمعة)، كل عنصر يحتوي على:
  - "day": اسم اليوم (مثلاً: السبت).
  - "focusLesson": اسم الدرس الذي يراجعه اليوم (مع الإشارة إذا كان درساً قديماً للمراجعة).
  - "task": المهمة الدراسية المقترحة (مثلاً: تلخيص النقاط، حل اختبار 5 أسئلة، مراجعة البطاقات).
  - "duration": المدة المقترحة (مثلاً: 25 دقيقة).
  - "isOldLessonReminder": قيمة منطقية (true إذا كان تذكيراً بدرس قديم).`;

        const response = await generateWithRetry({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summaryNote: { type: Type.STRING },
                days: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      day: { type: Type.STRING },
                      focusLesson: { type: Type.STRING },
                      task: { type: Type.STRING },
                      duration: { type: Type.STRING },
                      isOldLessonReminder: { type: Type.BOOLEAN },
                    },
                    required: [
                      'day',
                      'focusLesson',
                      'task',
                      'duration',
                      'isOldLessonReminder',
                    ],
                  },
                },
              },
              required: ['summaryNote', 'days'],
            },
          },
        });

        const rawPlanText = (response.text || '{}')
          .trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '');
        const parsed = JSON.parse(rawPlanText) as {
          summaryNote?: string;
          days?: Array<{
            day: string;
            focusLesson: string;
            task: string;
            duration: string;
            isOldLessonReminder: boolean;
          }>;
        };

        res.json({
          summaryNote: parsed.summaryNote || '',
          days: parsed.days || [],
        });
      } catch (err) {
        console.error('Study plan error:', err);
        const formatted = formatGeminiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  app.post(
    '/api/transcribe',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { base64Audio, mimeType } = req.body as {
          base64Audio?: string;
          mimeType?: string;
        };

        if (!base64Audio) {
          res.status(400).json({ error: 'لم يتم استلام التسجيل الصوتي.' });
          return;
        }
        if (!process.env.GEMINI_API_KEY) {
          res.status(503).json({
            error:
              'مفتاح الذكاء الاصطناعي (GEMINI_API_KEY) غير مضبوط في إعدادات Vercel حالياً.',
          });
          return;
        }

        const response = await generateWithRetry({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: mimeType || 'audio/webm',
                  data: base64Audio,
                },
              },
              {
                text: 'فرّغ هذا الصوت باللغة العربية بدقة بدون إضافة أي تعليق إضافي.',
              },
            ],
          },
        });

        res.json({ text: (response.text || '').trim() });
      } catch (err) {
        console.error('Transcribe error:', err);
        const formatted = formatGeminiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  app.post(
    '/api/tts',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { text } = req.body as { text?: string };
        if (!text || !text.trim()) {
          res.status(400).json({ error: 'لا يوجد نص لتحويله لصوت.' });
          return;
        }
        if (!process.env.GEMINI_API_KEY) {
          res.status(503).json({
            error:
              'مفتاح الذكاء الاصطناعي (GEMINI_API_KEY) غير مضبوط في إعدادات Vercel حالياً.',
          });
          return;
        }

        const cleanText = text
          .replace(/[*#_`~]/g, '')
          .slice(0, 1200)
          .trim();

        const response = await generateWithRetry(
          {
            model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: cleanText,
                  speechMetadata: {
                    style:
                      'Warm, encouraging Arabic tutor voice, clear pronunciation',
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'Kore' },
              },
            },
          },
          },
          true
        );

        const base64Audio =
          response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

        if (!base64Audio) {
          res.status(500).json({ error: 'تعذر توليد الصوت حالياً.' });
          return;
        }

        res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
      } catch (err) {
        console.error('TTS error:', err);
        const formatted = formatGeminiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  // ---------------- 6 NEW STUDENT FEATURES ENDPOINTS ----------------

  // 1. Live Study Session ("رفيقي يذاكر معي Live")
  app.post(
    '/api/live-study/prepare',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const { lesson, relatedFiles } = req.body as {
        lesson?: { title?: string; content?: string; summary?: string } | null;
        relatedFiles?: Array<{
          fileName?: string;
          extractedText?: string;
          summary?: string;
        }>;
      };

      if (!lesson) {
        res.status(400).json({ error: 'يرجى اختيار درس لبدء جلسة المذاكرة.' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'مفتاح الذكاء الاصطناعي (GEMINI_API_KEY) غير مضبوط حالياً.',
        });
        return;
      }

      const filesContext = (relatedFiles || [])
        .map((f) => `${f.fileName || 'ملف'}: ${f.extractedText || f.summary || ''}`)
        .join('\n');

      const prompt = `أنت "رفيقي"، معلم خصوصي تشرح الدرس للطالب مقطعاً بمقطع بأسلوب ودود وواضح.
عنوان الدرس: ${lesson.title || 'درس الطالب'}
محتوى الدرس:
${lesson.content || lesson.summary || ''}
${filesContext}

قسّم الدرس إلى 4 مقاطع تعليمية متسلسلة (segments).
لكل مقطع:
- "id": معرف فريد مثل "seg-1"
- "title": عنوان قصير للمقطع
- "explanation": شرح مبسط وممتع للمقطع (3-5 جمل)
- "question": سؤال واحد فقط واضح يختبر فهم الطالب لهذا المقطع
- "expectedAnswer": الإجابة النموذجية المختصرة
- "hint": تلميح سريع يساعد الطالب`;

      const response = await generateWithRetry({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              segments: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    title: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                    question: { type: Type.STRING },
                    expectedAnswer: { type: Type.STRING },
                    hint: { type: Type.STRING },
                  },
                  required: [
                    'id',
                    'title',
                    'explanation',
                    'question',
                    'expectedAnswer',
                    'hint',
                  ],
                },
              },
            },
            required: ['segments'],
          },
        },
      });

      const parsed = parseJsonClean<{
        segments?: Array<{
          id: string;
          title: string;
          explanation: string;
          question: string;
          expectedAnswer: string;
          hint: string;
        }>;
      }>(response.text, {});

      res.json({ segments: (parsed.segments || []).slice(0, 5) });
    })
  );

  app.post(
    '/api/live-study/evaluate',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const { segmentTitle, explanation, question, expectedAnswer, studentAnswer } =
        req.body as {
          segmentTitle?: string;
          explanation?: string;
          question?: string;
          expectedAnswer?: string;
          studentAnswer?: string;
        };

      if (!studentAnswer || !studentAnswer.trim()) {
        res.status(400).json({ error: 'يرجى كتابة أو نطق إجابتك أولاً.' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'مفتاح الذكاء الاصطناعي (GEMINI_API_KEY) غير مضبوط حالياً.',
        });
        return;
      }

      const prompt = `أنت "رفيقي"، معلم خصوصي لطالب عربي في جلسة مذاكرة مباشرة.
المقطع: ${segmentTitle || ''}
الشرح السابق: ${explanation || ''}
السؤال المطروح: ${question || ''}
الإجابة النموذجية: ${expectedAnswer || ''}
إجابة الطالب: ${studentAnswer.trim()}

قيّم إجابة الطالب بمرونة وإنصاف (اقبل المعنى الصحيح حتى لو اختلف الصياغة):
- "isCorrect": true إذا كانت الإجابة صحيحة أو توصل الفكرة الأساسية، و false إذا كانت خاطئة أو ناقصة جداً.
- "feedback": تعليق مشجع ومباشر للطالب باللغة العربية.
- "simplerExplanation": إذا كانت خطأ، اشرح نفس المقطع بطريقة أبسط بكثير ومختلفة؛ وإذا كانت صح، لخّص النقطة في جملة تعزيزية.
- "newExample": مثال جديد واقعي وبسيط يوضح الفكرة أكثر.`;

      const response = await generateWithRetry({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isCorrect: { type: Type.BOOLEAN },
              feedback: { type: Type.STRING },
              simplerExplanation: { type: Type.STRING },
              newExample: { type: Type.STRING },
            },
            required: [
              'isCorrect',
              'feedback',
              'simplerExplanation',
              'newExample',
            ],
          },
        },
      });

      const parsed = parseJsonClean<{
        isCorrect?: boolean;
        feedback?: string;
        simplerExplanation?: string;
        newExample?: string;
      }>(response.text, {});

      res.json({
        isCorrect: Boolean(parsed.isCorrect),
        feedback: parsed.feedback || 'إجابة ممتازة!',
        simplerExplanation: parsed.simplerExplanation || '',
        newExample: parsed.newExample || '',
      });
    })
  );

  app.post(
    '/api/live-study/complete',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const { lessonId, lessonTitle, correctCount, totalCount } = req.body as {
        lessonId?: string | null;
        lessonTitle?: string;
        correctCount?: number;
        totalCount?: number;
      };
      const store = loadStore();
      const mem = recordMemoryActivity(store, req.userId!, {
        lessonId,
        lessonTitle: lessonTitle || 'جلسة مذاكرة حية',
        correctCount: Number(correctCount) || 0,
        totalCount: Math.max(1, Number(totalCount) || 1),
      });
      saveStore(store);
      await syncStudentMemory(mem);
      res.json({ memory: buildStudentMemoryView(store, req.userId!) });
    })
  );

  // 2. Lesson to Podcast ("حوّل درسك لبودكاست")
  app.post(
    '/api/podcast/generate',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const { lesson, relatedFiles } = req.body as {
        lesson?: { title?: string; content?: string; summary?: string } | null;
        relatedFiles?: Array<{
          fileName?: string;
          extractedText?: string;
          summary?: string;
        }>;
      };

      if (!lesson) {
        res.status(400).json({ error: 'يرجى اختيار درس لتحويله إلى بودكاست.' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'مفتاح الذكاء الاصطناعي (GEMINI_API_KEY) غير مضبوط حالياً.',
        });
        return;
      }

      const filesContext = (relatedFiles || [])
        .map((f) => `${f.fileName || 'ملف'}: ${f.extractedText || f.summary || ''}`)
        .join('\n');

      const scriptPrompt = `حوّل هذا الدرس إلى حوار بودكاست تعليمي ممتع وطبيعي باللغة العربية بين شخصيتين:
- "المعلم": يشرح ويسأل أسئلة ذكية تقود الحوار.
- "الطالب": يسأل أو يجيب بحماس ويلخص الفكرة بأسلوب بسيط.

عنوان الدرس: ${lesson.title || 'درس تعليمي'}
محتوى الدرس:
${lesson.content || lesson.summary || ''}
${filesContext}

المطلوب مصفوفة turns من 6 إلى 8 فقرات حوارية متبادلة (المعلم يسأل ثم الطالب يجيب). اجعل كل جملة واضحة وطبيعية للقراءة الصوتية دون رموز تنسيق.`;

      try {
        const scriptRes = await generateWithRetry({
          model: 'gemini-4-hydrogen',
          contents: scriptPrompt,
          config: {
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                turns: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      speaker: { type: Type.STRING },
                      text: { type: Type.STRING },
                    },
                    required: ['speaker', 'text'],
                  },
                },
              },
              required: ['title', 'turns'],
            },
          },
        });

        const parsedScript = parseJsonClean<{
          title?: string;
          turns?: Array<{ speaker: string; text: string }>;
        }>(scriptRes.text, {});

        const turns = (parsedScript.turns || []).slice(0, 10).map((t) => ({
          speaker: (t.speaker.includes('طالب') ? 'الطالب' : 'المعلم') as
            | 'المعلم'
            | 'الطالب',
          text: t.text.replace(/[*#_`~]/g, '').trim(),
        }));

        const totalWords = turns.reduce(
          (acc, t) => acc + t.text.split(/\s+/).length,
          0
        );
        const estimatedDurationSec = Math.max(25, Math.round(totalWords * 0.55));

        let audioBase64: string | null = null;
        let mimeType: string | null = null;

        // Generate dual-speaker WAV podcast audio via Gemini 3.8 Flash TTS so background / lock-screen playback works natively
        if (turns.length >= 2) {
          try {
            const parts = turns.slice(0, 8).map((t) => {
              const sp = t.speaker === 'المعلم' ? 'Teacher' : 'Student';
              return {
                text: `${sp}: ${t.text.slice(0, 260)}`,
                speechMetadata: {
                  speaker: sp,
                  style:
                    sp === 'Teacher'
                      ? 'Warm, clear Arabic educator podcast host'
                      : 'Curious, articulate Arabic student co-host',
                },
              };
            });

            const ttsRes = await generateWithRetry(
              {
                model: 'gemini-3.8-flash-tts',
                contents: [{ role: 'user', parts }],
                config: {
                  responseModalities: ['AUDIO'],
                  speechConfig: {
                    multiSpeakerVoiceConfig: {
                      speakerVoiceConfigs: [
                        {
                          speaker: 'Teacher',
                          voiceConfig: {
                            prebuiltVoiceConfig: { voiceName: 'Puck' },
                          },
                        },
                        {
                          speaker: 'Student',
                          voiceConfig: {
                            prebuiltVoiceConfig: { voiceName: 'Kore' },
                          },
                        },
                      ],
                    },
                  },
                },
              },
              true
            );

            const rawAudio =
              ttsRes.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
            if (rawAudio) {
              audioBase64 = rawAudio;
              mimeType = 'audio/wav';
            }
          } catch (ttsErr) {
            console.warn(
              'Podcast multi-speaker TTS fallback to dialogue player:',
              ttsErr instanceof Error ? ttsErr.message : ttsErr
            );
          }
        }

        res.json({
          title: parsedScript.title || `بودكاست: ${lesson.title || 'درسك'}`,
          turns,
          audioBase64,
          mimeType,
          estimatedDurationSec,
        });
      } catch (err) {
        console.error('Podcast generation error:', err);
        const formatted = formatGeminiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    })
  );

  // 3. Oral Voice Exam ("امتحان شفوي بالصوت")
  app.post(
    '/api/oral-exam/questions',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const { lesson, relatedFiles } = req.body as {
        lesson?: { title?: string; content?: string; summary?: string } | null;
        relatedFiles?: Array<{
          fileName?: string;
          extractedText?: string;
          summary?: string;
        }>;
      };

      if (!lesson) {
        res.status(400).json({ error: 'يرجى اختيار درس لبدء الامتحان الشفوي.' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'مفتاح الذكاء الاصطناعي (GEMINI_API_KEY) غير مضبوط حالياً.',
        });
        return;
      }

      const filesContext = (relatedFiles || [])
        .map((f) => `${f.fileName || 'ملف'}: ${f.extractedText || f.summary || ''}`)
        .join('\n');

      const prompt = `أنشئ 5 أسئلة امتحان شفوي واضحة ومباشرة باللغة العربية من هذا الدرس فقط:
عنوان الدرس: ${lesson.title || 'درس الطالب'}
المحتوى:
${lesson.content || lesson.summary || ''}
${filesContext}

لكل سؤال من الـ 5:
- "question": نص السؤال المناسب للنطق الصوتي (قصير وواضح).
- "modelAnswer": الإجابة النموذجية الكاملة.
- "keyPoints": 2 إلى 3 نقاط مفتاحية يجب ذكرها في الإجابة.`;

      const response = await generateWithRetry({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    modelAnswer: { type: Type.STRING },
                    keyPoints: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: ['question', 'modelAnswer', 'keyPoints'],
                },
              },
            },
            required: ['questions'],
          },
        },
      });

      const parsed = parseJsonClean<{
        questions?: Array<{
          question: string;
          modelAnswer: string;
          keyPoints: string[];
        }>;
      }>(response.text, {});

      res.json({ questions: (parsed.questions || []).slice(0, 5) });
    })
  );

  app.post(
    '/api/oral-exam/grade',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const { question, modelAnswer, keyPoints, studentSpokenAnswer } =
        req.body as {
          question?: string;
          modelAnswer?: string;
          keyPoints?: string[];
          studentSpokenAnswer?: string;
        };

      if (!studentSpokenAnswer || !studentSpokenAnswer.trim()) {
        res.status(400).json({ error: 'لم تصل إجابتك الصوتية، حاول التحدث مرة أخرى.' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'مفتاح الذكاء الاصطناعي (GEMINI_API_KEY) غير مضبوط حالياً.',
        });
        return;
      }

      const prompt = `أنت ممتحن شفوي ودود باللغة العربية اسمك "رفيقي".
السؤال: ${question || ''}
الإجابة النموذجية: ${modelAnswer || ''}
النقاط المفتاحية: ${(keyPoints || []).join('، ')}
إجابة الطالب الشفوية: ${studentSpokenAnswer.trim()}

قيّم الإجابة من درجتين (0 أو 1 أو 2 فقط — لأن الامتحان من 5 أسئلة والدرجة النهائية من 10):
- "scoreOutOfTwo": 2 إذا أصاب الفكرة بوضوح، 1 إذا أصاب جزءاً وترك جزءاً، 0 إذا أخطأ تماماً.
- "whatWasRight": اذكر بوضوح ما أصاب فيه الطالب ("وش الصح").
- "whatWasWrong": اذكر بوضوح ما أخطأ فيه أو نقص من إجابته ("وش الغلط").
- "spokenFeedback": رد صوتي طبيعي وودود يُقرأ للطالب بالعربية بدون رموز تنسيق، يخبره بالصح والخطأ ودرجته في السؤال.`;

      const response = await generateWithRetry({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              scoreOutOfTwo: { type: Type.INTEGER },
              whatWasRight: { type: Type.STRING },
              whatWasWrong: { type: Type.STRING },
              spokenFeedback: { type: Type.STRING },
            },
            required: [
              'scoreOutOfTwo',
              'whatWasRight',
              'whatWasWrong',
              'spokenFeedback',
            ],
          },
        },
      });

      const parsed = parseJsonClean<{
        scoreOutOfTwo?: number;
        whatWasRight?: string;
        whatWasWrong?: string;
        spokenFeedback?: string;
      }>(response.text, {});

      const clampedScore = Math.max(
        0,
        Math.min(2, Math.round(Number(parsed.scoreOutOfTwo) || 0))
      );

      res.json({
        scoreOutOfTwo: clampedScore,
        whatWasRight: parsed.whatWasRight || 'أحسنت المحاولة.',
        whatWasWrong: parsed.whatWasWrong || 'لا توجد أخطاء جوهرية.',
        spokenFeedback: parsed.spokenFeedback || 'شكراً لإجابتك.',
      });
    })
  );

  app.post(
    '/api/oral-exam/complete',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const { lessonId, lessonTitle, scoreOutOfTen } = req.body as {
        lessonId?: string | null;
        lessonTitle?: string;
        scoreOutOfTen?: number;
      };
      const clamped = Math.max(0, Math.min(10, Math.round(Number(scoreOutOfTen) || 0)));
      const store = loadStore();
      const mem = recordMemoryActivity(store, req.userId!, {
        lessonId,
        lessonTitle: lessonTitle || 'امتحان شفوي',
        correctCount: clamped,
        totalCount: 10,
      });
      saveStore(store);
      await syncStudentMemory(mem);
      res.json({ memory: buildStudentMemoryView(store, req.userId!) });
    })
  );

  // 4. Automatic Mind Map ("خريطة ذهنية تلقائية")
  app.post(
    '/api/mind-map/generate',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const { lesson, relatedFiles } = req.body as {
        lesson?: { title?: string; content?: string; summary?: string } | null;
        relatedFiles?: Array<{
          fileName?: string;
          extractedText?: string;
          summary?: string;
        }>;
      };

      if (!lesson) {
        res.status(400).json({ error: 'يرجى اختيار درس لإنشاء الخريطة الذهنية.' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'مفتاح الذكاء الاصطناعي (GEMINI_API_KEY) غير مضبوط حالياً.',
        });
        return;
      }

      const filesContext = (relatedFiles || [])
        .map((f) => `${f.fileName || 'ملف'}: ${f.extractedText || f.summary || ''}`)
        .join('\n');

      const prompt = `حوّل هذا الدرس إلى خريطة ذهنية هرمية باللغة العربية:
عنوان الدرس: ${lesson.title || 'درس الطالب'}
المحتوى:
${lesson.content || lesson.summary || ''}
${filesContext}

المطلوب بصيغة JSON:
- "centerTitle": عنوان الدرس المركزي
- "centerSummary": وصف مختصر للفكرة المركزية (جملتان)
- "branches": مصفوفة من 4 إلى 6 فروع رئيسية، كل فرع يحتوي على:
  - "id": مثل "b1"
  - "title": عنوان الفرع الرئيسي
  - "explanation": شرح وافٍ وواضح لهذا الفرع عند الضغط عليه
  - "children": مصفوفة من 2 إلى 3 فروع صغيرة، كل فرع صغير يحتوي على:
    - "id": مثل "b1-1"
    - "title": عنوان الفرع الصغير
    - "explanation": شرح مفيد للفرع الصغير ومثال سريع عند الضغط عليه`;

      try {
        const response = await generateWithRetry({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                centerTitle: { type: Type.STRING },
                centerSummary: { type: Type.STRING },
                branches: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      title: { type: Type.STRING },
                      explanation: { type: Type.STRING },
                      children: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            id: { type: Type.STRING },
                            title: { type: Type.STRING },
                            explanation: { type: Type.STRING },
                          },
                          required: ['id', 'title', 'explanation'],
                        },
                      },
                    },
                    required: ['id', 'title', 'explanation', 'children'],
                  },
                },
              },
              required: ['centerTitle', 'centerSummary', 'branches'],
            },
          },
        });

        const parsed = parseJsonClean<{
          centerTitle?: string;
          centerSummary?: string;
          branches?: Array<{
            id: string;
            title: string;
            explanation: string;
            children: Array<{ id: string; title: string; explanation: string }>;
          }>;
        }>(response.text, {});

        res.json({
          centerTitle: parsed.centerTitle || lesson.title || 'خريطة الدرس',
          centerSummary: parsed.centerSummary || lesson.summary || '',
          branches: parsed.branches || [],
        });
      } catch (err) {
        console.error('Mind map generation error:', err);
        const formatted = formatGeminiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    })
  );

  // 5. Friends Challenge Rooms ("تحدي الأصدقاء")
  app.post(
    '/api/challenges/create',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const { lesson, topic, displayName } = req.body as {
        lesson?: { title?: string; content?: string; summary?: string } | null;
        topic?: string;
        displayName?: string;
      };

      const challengeTitle =
        lesson?.title || (topic || '').trim() || 'تحدي المعلومات العامة';
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'مفتاح الذكاء الاصطناعي (GEMINI_API_KEY) غير مضبوط حالياً.',
        });
        return;
      }

      const prompt = `أنشئ تحدي اختبار سريع من 5 أسئلة اختيار من متعدد باللغة العربية لمسابقة جماعية بين الأصدقاء (المدة 5 دقائق):
موضوع التحدي: ${challengeTitle}
المحتوى:
${lesson?.content || lesson?.summary || topic || challengeTitle}

لكل سؤال من الـ 5:
- "question": نص السؤال
- "difficulty": "متوسط"
- "options": 4 خيارات واضحة
- "correctIndex": رقم الإجابة الصحيحة (0 إلى 3)
- "explanation": شرح مختصر جداً`;

      const response = await generateWithRetry({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    difficulty: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    correctIndex: { type: Type.INTEGER },
                    explanation: { type: Type.STRING },
                  },
                  required: [
                    'question',
                    'difficulty',
                    'options',
                    'correctIndex',
                    'explanation',
                  ],
                },
              },
            },
            required: ['questions'],
          },
        },
      });

      const parsed = parseJsonClean<{
        questions?: StoredChallengeRoom['questions'];
      }>(response.text, {});

      const questions = (parsed.questions || []).slice(0, 5);
      if (questions.length === 0) {
        res.status(500).json({ error: 'تعذر توليد أسئلة التحدي، حاول مرة أخرى.' });
        return;
      }

      const store = loadStore();
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let code = '';
      for (let attempt = 0; attempt < 10; attempt++) {
        let candidate = '';
        for (let i = 0; i < 6; i++) {
          candidate += chars[Math.floor(Math.random() * chars.length)];
        }
        if (!store.challengeRooms[candidate]) {
          code = candidate;
          break;
        }
      }
      if (!code) {
        code = crypto.randomBytes(3).toString('hex').toUpperCase();
      }

      const hostName =
        (displayName || '').trim() ||
        store.studentProfiles[req.userId!]?.fullName ||
        req.userUsername ||
        'المضيف';
      const now = new Date().toISOString();

      const room: StoredChallengeRoom = {
        code,
        hostUserId: req.userId!,
        hostName,
        lessonTitle: challengeTitle,
        status: 'waiting',
        durationSec: 300,
        createdAt: now,
        startedAt: null,
        endsAt: null,
        questions,
        participants: [
          {
            userId: req.userId!,
            displayName: hostName,
            joinedAt: now,
            finishedAt: null,
          },
        ],
      };

      store.challengeRooms[code] = room;
      saveStore(store);
      await syncChallengeRoom(room);
      broadcastChallengeRoom(room);

      res.json({ room });
    })
  );

  app.post(
    '/api/challenges/join',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const { code, displayName } = req.body as {
        code?: string;
        displayName?: string;
      };
      const cleanCode = (code || '').trim().toUpperCase();
      if (!cleanCode) {
        res.status(400).json({ error: 'يرجى إدخال كود الغرفة.' });
        return;
      }

      const store = loadStore();
      let room: StoredChallengeRoom | null =
        store.challengeRooms[cleanCode] ||
        (await fetchChallengeRoomFromSupabase(cleanCode));

      if (!room) {
        res.status(404).json({ error: 'لم يتم العثور على غرفة بهذا الكود.' });
        return;
      }

      const playerName =
        (displayName || '').trim() ||
        store.studentProfiles[req.userId!]?.fullName ||
        req.userUsername ||
        'طالب';

      if (!room.participants.some((p) => p.userId === req.userId)) {
        room.participants.push({
          userId: req.userId!,
          displayName: playerName,
          joinedAt: new Date().toISOString(),
          finishedAt: null,
        });
      }

      store.challengeRooms[cleanCode] = room;
      saveStore(store);
      await syncChallengeRoom(room);
      broadcastChallengeRoom(room);

      res.json({ room });
    })
  );

  app.get(
    '/api/challenges/:code',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const cleanCode = String(req.params.code || '').trim().toUpperCase();
      const store = loadStore();
      const remoteRoom = await fetchChallengeRoomFromSupabase(cleanCode);
      const room = remoteRoom || store.challengeRooms[cleanCode];
      if (!room) {
        res.status(404).json({ error: 'الغرفة غير موجودة.' });
        return;
      }

      // Auto-finish if 5 minutes expired
      if (
        room.status === 'active' &&
        room.endsAt &&
        Date.now() >= new Date(room.endsAt).getTime()
      ) {
        room.status = 'finished';
        store.challengeRooms[cleanCode] = room;
        saveStore(store);
        await syncChallengeRoom(room);
      } else {
        store.challengeRooms[cleanCode] = room;
      }

      res.json({ room });
    })
  );

  app.post(
    '/api/challenges/:code/start',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const cleanCode = String(req.params.code || '').trim().toUpperCase();
      const store = loadStore();
      const room =
        (await fetchChallengeRoomFromSupabase(cleanCode)) ||
        store.challengeRooms[cleanCode];

      if (!room) {
        res.status(404).json({ error: 'الغرفة غير موجودة.' });
        return;
      }
      if (room.hostUserId !== req.userId) {
        res.status(403).json({ error: 'منشئ الغرفة فقط يمكنه بدء التحدي.' });
        return;
      }

      if (room.status === 'waiting') {
        const startMs = Date.now();
        room.status = 'active';
        room.startedAt = new Date(startMs).toISOString();
        room.endsAt = new Date(startMs + room.durationSec * 1000).toISOString();
        store.challengeRooms[cleanCode] = room;
        saveStore(store);
        await syncChallengeRoom(room);
        broadcastChallengeRoom(room);
      }

      res.json({ room });
    })
  );

  app.post(
    '/api/challenges/:code/submit',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const cleanCode = String(req.params.code || '').trim().toUpperCase();
      const { answers } = req.body as { answers?: Record<string, number> };

      const store = loadStore();
      const room =
        (await fetchChallengeRoomFromSupabase(cleanCode)) ||
        store.challengeRooms[cleanCode];

      if (!room) {
        res.status(404).json({ error: 'الغرفة غير موجودة.' });
        return;
      }

      const player = room.participants.find((p) => p.userId === req.userId);
      if (!player) {
        res.status(403).json({ error: 'أنت غير مسجل في هذه الغرفة.' });
        return;
      }

      if (!player.finishedAt) {
        const answerMap = answers || {};
        const score = room.questions.reduce(
          (acc, q, idx) =>
            acc + (answerMap[String(idx)] === q.correctIndex ? 1 : 0),
          0
        );
        const total = room.questions.length || 1;
        const accuracyPercent = Math.round((score / total) * 100);
        const startMs = room.startedAt
          ? new Date(room.startedAt).getTime()
          : Date.now();
        const elapsedMs = Math.max(
          1000,
          Math.min(room.durationSec * 1000, Date.now() - startMs)
        );

        player.score = score;
        player.totalQuestions = total;
        player.accuracyPercent = accuracyPercent;
        player.elapsedMs = elapsedMs;
        player.finishedAt = new Date().toISOString();
      }

      if (
        room.participants.every((p) => Boolean(p.finishedAt)) ||
        (room.endsAt && Date.now() >= new Date(room.endsAt).getTime())
      ) {
        room.status = 'finished';
      }

      store.challengeRooms[cleanCode] = room;
      saveStore(store);
      await syncChallengeRoom(room);
      broadcastChallengeRoom(room);

      res.json({ room });
    })
  );

  // 6. Companion Memory ("ذاكرة الرفيق")
  app.get(
    '/api/memory',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const store = loadStore();
      res.json({ memory: buildStudentMemoryView(store, req.userId!) });
    }
  );

  app.post(
    '/api/memory/quick-review',
    requireAuth,
    handleAsync(async (req: AuthenticatedRequest, res: Response) => {
      const { lessonId, lessonTitle, lessonContent } = req.body as {
        lessonId?: string;
        lessonTitle?: string;
        lessonContent?: string;
      };

      const store = loadStore();
      const matchedLesson = store.studentLessons.find(
        (l) => l.userId === req.userId && l.id === lessonId
      );
      const title = matchedLesson?.title || lessonTitle || 'مراجعة سريعة';
      const content =
        matchedLesson?.content ||
        matchedLesson?.summary ||
        lessonContent ||
        title;

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'مفتاح الذكاء الاصطناعي (GEMINI_API_KEY) غير مضبوط حالياً.',
        });
        return;
      }

      const prompt = `أنشئ مراجعة سريعة جداً (دقيقة واحدة) باللغة العربية لتثبيت هذا الدرس قبل نسيانه:
عنوان الدرس: ${title}
المحتوى:
${content}

المطلوب بصيغة JSON:
- "lessonTitle": عنوان الدرس
- "keyPoints": 3 إلى 4 نقاط مركزة تلخص أهم ما في الدرس
- "quickCheckQuestion": سؤال سريع واحد للتأكد من التذكر
- "quickCheckAnswer": إجابته النموذجية المختصرة
- "encouragement": رسالة تشجيعية دافئة للطالب`;

      const response = await generateWithRetry({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              lessonTitle: { type: Type.STRING },
              keyPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              quickCheckQuestion: { type: Type.STRING },
              quickCheckAnswer: { type: Type.STRING },
              encouragement: { type: Type.STRING },
            },
            required: [
              'lessonTitle',
              'keyPoints',
              'quickCheckQuestion',
              'quickCheckAnswer',
              'encouragement',
            ],
          },
        },
      });

      const parsed = parseJsonClean<{
        lessonTitle?: string;
        keyPoints?: string[];
        quickCheckQuestion?: string;
        quickCheckAnswer?: string;
        encouragement?: string;
      }>(response.text, {});

      const mem = recordMemoryActivity(store, req.userId!, {
        lessonId: matchedLesson?.id || lessonId || null,
        lessonTitle: title,
        correctCount: 0,
        totalCount: 0,
        reviewedOnly: true,
      });
      saveStore(store);
      await syncStudentMemory(mem);

      res.json({
        review: {
          lessonTitle: parsed.lessonTitle || title,
          keyPoints: parsed.keyPoints || [],
          quickCheckQuestion: parsed.quickCheckQuestion || '',
          quickCheckAnswer: parsed.quickCheckAnswer || '',
          encouragement:
            parsed.encouragement || 'ممتاز! تمت مراجعة الدرس وتنشيط ذاكرتك.',
        },
        memory: buildStudentMemoryView(store, req.userId!),
      });
    })
  );

  app.use(
    (
      err: unknown,
      _req: Request,
      res: Response,
      _next: NextFunction
    ) => {
      const rawMessage =
        err instanceof Error
          ? err.message
          : 'حدث خطأ غير متوقع في الخادم أو قاعدة البيانات.';
      console.error('API route error:', rawMessage);
      if (!res.headersSent) {
        if (
          isGeminiBusyError(rawMessage) ||
          rawMessage.trim().startsWith('{') ||
          rawMessage.includes('API_KEY_INVALID')
        ) {
          const formatted = formatGeminiError(err);
          res.status(formatted.status).json({ error: formatted.message });
          return;
        }
        res.status(503).json({ error: rawMessage });
      }
    }
  );

  return app;
}
