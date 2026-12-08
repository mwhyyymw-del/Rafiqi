import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  DeputyRecord,
  OwnerRecord,
  PlatformStore,
  StoredBot,
  StoredChallengeRoom,
  StoredChatMessage,
  StoredFile,
  StoredLesson,
  StoredQuiz,
  StoredStudentMemory,
  StoredStudentProfile,
  StoredStudyPlan,
  StudentDirectoryRecord,
  StudentNotificationRecord,
  SubscriptionRequestRecord,
} from './serverStore.ts';
import { DEFAULT_STORE, loadStore, setMemoryStore } from './serverStore.ts';

const SUPABASE_URL = (
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  'https://aikffvwrkwbsmgtssjwy.supabase.co'
).trim();
const SUPABASE_SERVICE_KEY = (
  process.env.SUPABASE_SERVICE_ROLE_KEY || ''
).trim();

let adminClient: SupabaseClient | null = null;
let lastSyncTime = 0;
let warnedPublishableKey = false;

function isVercelRuntime(): boolean {
  return process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
}

function isUuid(val: unknown): val is string {
  return (
    typeof val === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val)
  );
}

type SupabaseFormattedError = Error & { code?: string; details?: string };

function formatSupabaseError(
  table: string,
  error: { code?: string; message?: string; details?: string }
): SupabaseFormattedError {
  const code = error.code || 'unknown';
  const msg = error.message || 'خطأ غير معروف في قاعدة البيانات';
  const details = error.details ? ` (${error.details})` : '';
  let err: SupabaseFormattedError;
  if (
    code === '42501' ||
    msg.toLowerCase().includes('permission denied') ||
    msg.toLowerCase().includes('row-level security')
  ) {
    err = new Error(
      `تم رفض الاتصال بجدول "${table}" في Supabase بسبب الصلاحيات أو RLS (رمز ${code}): ${msg}`
    );
  } else {
    err = new Error(
      `فشل العملية في جدول "${table}" بقاعدة البيانات Supabase (رمز ${code}): ${msg}${details}`
    );
  }
  err.code = error.code;
  err.details = error.details;
  return err;
}

export function getServiceKeyFormat():
  | 'missing'
  | 'publishable_invalid'
  | 'secret'
  | 'jwt'
  | 'unknown' {
  if (!SUPABASE_SERVICE_KEY) return 'missing';
  if (SUPABASE_SERVICE_KEY.startsWith('sb_publishable_')) {
    return 'publishable_invalid';
  }
  if (SUPABASE_SERVICE_KEY.startsWith('sb_secret_')) return 'secret';
  if (SUPABASE_SERVICE_KEY.startsWith('eyJ')) return 'jwt';
  return 'unknown';
}

export function getSupabaseAdmin(): SupabaseClient | null {
  if (!SUPABASE_SERVICE_KEY) return null;
  if (SUPABASE_SERVICE_KEY.startsWith('sb_publishable_')) {
    if (!warnedPublishableKey) {
      warnedPublishableKey = true;
      console.warn(
        'SUPABASE_SERVICE_ROLE_KEY is set to a publishable key (sb_publishable_...). Please provide the Secret / Service Role key (sb_secret_... or service_role JWT) for cloud DB persistence.'
      );
    }
    return null;
  }
  if (!adminClient) {
    adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        headers: {
          apikey: SUPABASE_SERVICE_KEY,
        },
      },
    });
  }
  return adminClient;
}

type RawRow = Record<string, unknown>;

const COLUMN_FALLBACKS: Record<string, string[]> = {
  full_name: ['name', 'student_name', 'username'],
  avatar_url: ['avatar', 'photo_url', 'image_url'],
  bot_name: ['name', 'title'],
  greeting: ['personality', 'instructions', 'description', 'system_prompt'],
  video_url: ['url', 'link', 'video_link'],
  published_at: ['created_at', 'publish_date'],
  content: ['transcript', 'notes', 'description', 'body', 'text', 'message'],
  summary: ['description', 'notes'],
  author: ['channel', 'creator'],
  file_name: ['name', 'title'],
  file_type: ['mime_type', 'type'],
  extracted_text: ['content', 'text', 'analysis', 'summary'],
  message: ['content', 'text', 'body'],
  role: ['sender', 'author'],
  total_questions: ['total', 'max_score'],
  plan_data: ['schedule', 'tasks', 'content', 'days'],
  summary_note: ['note', 'description', 'title'],
  free_trial_days: ['trial_days', 'days'],
};

async function adaptiveUpsert(
  client: SupabaseClient,
  table: string,
  initialPayload: RawRow
): Promise<void> {
  let payload: RawRow = { ...initialPayload };
  const triedSwaps = new Set<string>();

  for (let attempt = 0; attempt < 12; attempt++) {
    const { error } = await client.from(table).upsert(payload);
    if (!error) return;

    if (error.code === '22P02' && payload.id && !isUuid(payload.id)) {
      const nextPayload = { ...payload };
      nextPayload.id = crypto.randomUUID();
      payload = nextPayload;
      continue;
    }

    const missingMatch = error.message?.match(
      /Could not find the '([^']+)' column/
    );
    const pgMissingMatch = error.message?.match(
      /column "([^"]+)" of relation/
    );
    const missingCol = missingMatch?.[1] || pgMissingMatch?.[1];

    if (missingCol && Object.prototype.hasOwnProperty.call(payload, missingCol)) {
      const value = payload[missingCol];
      const nextPayload: RawRow = { ...payload };
      delete nextPayload[missingCol];

      const fallbacks = COLUMN_FALLBACKS[missingCol] || [];
      const nextAlt = fallbacks.find(
        (alt) =>
          !triedSwaps.has(`${missingCol}->${alt}`) &&
          !Object.prototype.hasOwnProperty.call(nextPayload, alt)
      );
      if (nextAlt) {
        triedSwaps.add(`${missingCol}->${nextAlt}`);
        nextPayload[nextAlt] = value;
      }
      payload = nextPayload;
      continue;
    }

    const formatted = formatSupabaseError(table, error);
    console.error(formatted.message);
    throw formatted;
  }

  throw new Error(`تعذر حفظ البيانات في جدول "${table}" بعد عدة محاولات.`);
}

const ALL_TABLES = [
  'site_settings',
  'owners',
  'deputies',
  'profiles',
  'my_bot',
  'lessons',
  'my_files',
  'chats',
  'quizzes',
  'study_plan',
  'subscriptions',
  'notifications',
] as const;

export async function checkSupabaseTables(): Promise<{
  keyFormat: string;
  allTablesReady: boolean;
  tableStatus: Record<string, string>;
}> {
  const keyFormat = getServiceKeyFormat();
  const client = getSupabaseAdmin();
  if (!client) {
    return { keyFormat, allTablesReady: false, tableStatus: {} };
  }
  const entries = await Promise.all(
    ALL_TABLES.map(async (table) => {
      const { error, status } = await client.from(table).select('*').limit(1);
      if (!error) return [table, 'ok'] as const;
      return [table, error.code || `http_${status || 'err'}`] as const;
    })
  );
  const tableStatus = Object.fromEntries(entries);
  const allTablesReady = entries.every(([, state]) => state === 'ok');
  return { keyFormat, allTablesReady, tableStatus };
}

function s(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

export async function verifyStudentInSupabase(studentId: string): Promise<{
  student: StudentDirectoryRecord;
  profile: StoredStudentProfile;
  bot: StoredBot | null;
} | null> {
  const client = getSupabaseAdmin();
  if (!client) {
    if (isVercelRuntime()) {
      const fmt = getServiceKeyFormat();
      throw new Error(
        `الاتصال بقاعدة البيانات Supabase مرفوض: مفتاح SUPABASE_SERVICE_ROLE_KEY (${fmt}) غير صالح.`
      );
    }
    return null;
  }

  const { data: rows, error: profileErr } = await client
    .from('profiles')
    .select('*')
    .or(`id.eq.${studentId},user_id.eq.${studentId}`)
    .limit(1);

  if (profileErr) {
    throw formatSupabaseError('profiles', profileErr);
  }

  const r = (rows?.[0] as RawRow | undefined) || undefined;
  if (!r) return null;

  const uid = s(r.user_id ?? r.id, studentId);
  const username = s(r.username ?? r.full_name ?? r.name, 'student');
  const email = s(r.email);
  const age = Number(r.age ?? 18);
  const statusRaw = s(r.status, 'trial');
  const status: 'trial' | 'active' | 'suspended' =
    statusRaw === 'active' || statusRaw === 'suspended' ? statusRaw : 'trial';

  const student: StudentDirectoryRecord = {
    id: uid,
    username,
    email,
    age: Number.isFinite(age) ? age : 18,
    passwordHash: s(r.password_hash) || undefined,
    status,
    planName: s(r.plan_name, 'تجربة مجانية'),
    expiresAt: s(r.expires_at, new Date().toISOString()),
    createdAt: s(r.created_at, new Date().toISOString()),
  };

  const profile: StoredStudentProfile = {
    id: uid,
    userId: uid,
    fullName: s(r.full_name ?? r.name, username),
    username,
    age: Number.isFinite(age) ? age : 18,
    email,
    avatarUrl: s(
      r.avatar_url,
      '/src/assets/images/student_avatar_default_1796600283256.jpg'
    ),
  };

  const { data: botRows, error: botErr } = await client
    .from('my_bot')
    .select('*')
    .eq('user_id', uid)
    .limit(1);

  if (botErr) {
    throw formatSupabaseError('my_bot', botErr);
  }

  const b = (botRows?.[0] as RawRow | undefined) || undefined;
  const bot: StoredBot | null = b
    ? {
        id: s(b.id, crypto.randomUUID()),
        userId: uid,
        botName: s(b.bot_name ?? b.name, 'رفيقي الشخصي'),
        greeting: s(
          b.greeting ?? b.personality,
          `أهلاً ${profile.fullName}! أنا رفيقي الخاص بك.`
        ),
      }
    : null;

  return { student, profile, bot };
}

export async function hydrateStoreFromSupabase(
  force = false
): Promise<PlatformStore> {
  const local = loadStore();
  const client = getSupabaseAdmin();
  if (!client) {
    if (isVercelRuntime()) {
      const fmt = getServiceKeyFormat();
      throw new Error(
        `الاتصال بقاعدة البيانات Supabase غير مهيأ (${fmt}). يرجى ضبط SUPABASE_SERVICE_ROLE_KEY الصحيح.`
      );
    }
    return local;
  }

  const now = Date.now();
  if (!force && now - lastSyncTime < 3500) {
    return local;
  }

  const [
    settingsRes,
    ownersRes,
    deputiesRes,
    profilesRes,
    botsRes,
    lessonsRes,
    filesRes,
    chatsRes,
    quizzesRes,
    plansRes,
    subsRes,
    notifsRes,
  ] = await Promise.all([
    client.from('site_settings').select('*').limit(1),
    client.from('owners').select('*').limit(1),
    client.from('deputies').select('*'),
    client.from('profiles').select('*'),
    client.from('my_bot').select('*'),
    client.from('lessons').select('*'),
    client.from('my_files').select('*'),
    client.from('chats').select('*'),
    client.from('quizzes').select('*'),
    client.from('study_plan').select('*'),
    client.from('subscriptions').select('*'),
    client.from('notifications').select('*'),
  ]);

  const queryResults: Array<[string, { error: { code?: string; message?: string } | null }]> = [
    ['site_settings', settingsRes],
    ['owners', ownersRes],
    ['deputies', deputiesRes],
    ['profiles', profilesRes],
    ['my_bot', botsRes],
    ['lessons', lessonsRes],
    ['my_files', filesRes],
    ['chats', chatsRes],
    ['quizzes', quizzesRes],
    ['study_plan', plansRes],
    ['subscriptions', subsRes],
    ['notifications', notifsRes],
  ];

  const firstFailure = queryResults.find(([, res]) => Boolean(res.error));
  if (firstFailure && firstFailure[1].error) {
    throw formatSupabaseError(firstFailure[0], firstFailure[1].error);
  }

  const merged: PlatformStore = structuredClone(DEFAULT_STORE);

    const settingRow = !settingsRes.error
      ? (settingsRes.data?.[0] as RawRow | undefined)
      : undefined;
    if (settingRow) {
      const daysVal = Number(
        settingRow.free_trial_days ?? settingRow.trial_days ?? settingRow.days
      );
      if (Number.isFinite(daysVal)) {
        merged.siteSettings.freeTrialDays = daysVal;
        merged.siteSettings.updatedAt = s(
          settingRow.updated_at,
          new Date().toISOString()
        );
      }
    } else {
      merged.siteSettings = local.siteSettings;
    }

    const ownerRow = !ownersRes.error
      ? (ownersRes.data?.[0] as RawRow | undefined)
      : undefined;
    if (ownerRow && ownerRow.username && ownerRow.password_hash) {
      merged.owner = {
        username: s(ownerRow.username),
        passwordHash: s(ownerRow.password_hash),
        createdAt: s(ownerRow.created_at, new Date().toISOString()),
        updatedAt: s(ownerRow.updated_at, new Date().toISOString()),
      } satisfies OwnerRecord;
    } else {
      merged.owner = local.owner;
    }

    if (
      !deputiesRes.error &&
      Array.isArray(deputiesRes.data) &&
      deputiesRes.data.length > 0
    ) {
      merged.deputies = (deputiesRes.data as RawRow[]).map(
        (r): DeputyRecord => ({
          id: s(r.id),
          username: s(r.username),
          passwordHash: s(r.password_hash),
          createdAt: s(r.created_at, new Date().toISOString()),
        })
      );
    } else {
      merged.deputies = local.deputies;
    }

    if (
      !profilesRes.error &&
      Array.isArray(profilesRes.data) &&
      profilesRes.data.length > 0
    ) {
      for (const r of profilesRes.data as RawRow[]) {
        const uid = s(r.user_id ?? r.id);
        if (!uid) continue;
        const username = s(r.username ?? r.full_name ?? r.name, 'student');
        const email = s(r.email);
        const age = Number(r.age ?? 18);
        const statusRaw = s(r.status, 'trial');
        const status: 'trial' | 'active' | 'suspended' =
          statusRaw === 'active' || statusRaw === 'suspended'
            ? statusRaw
            : 'trial';

        merged.students.push({
          id: uid,
          username,
          email,
          age: Number.isFinite(age) ? age : 18,
          passwordHash: s(r.password_hash) || undefined,
          status,
          planName: s(
            r.plan_name,
            `تجربة مجانية (${merged.siteSettings.freeTrialDays} أيام)`
          ),
          expiresAt: s(r.expires_at, new Date().toISOString()),
          createdAt: s(r.created_at, new Date().toISOString()),
        } satisfies StudentDirectoryRecord);

        merged.studentProfiles[uid] = {
          id: uid,
          userId: uid,
          fullName: s(r.full_name ?? r.name, username),
          username,
          age: Number.isFinite(age) ? age : 18,
          email,
          avatarUrl: s(
            r.avatar_url,
            '/src/assets/images/student_avatar_default_1796600283256.jpg'
          ),
        } satisfies StoredStudentProfile;
      }
    } else {
      merged.students = local.students;
      merged.studentProfiles = local.studentProfiles;
    }

    if (
      !botsRes.error &&
      Array.isArray(botsRes.data) &&
      botsRes.data.length > 0
    ) {
      for (const r of botsRes.data as RawRow[]) {
        const uid = s(r.user_id);
        if (!uid) continue;
        merged.studentBots[uid] = {
          id: s(r.id, `bot-${uid}`),
          userId: uid,
          botName: s(r.bot_name ?? r.name, 'رفيقي الشخصي'),
          greeting: s(
            r.greeting ?? r.personality,
            'أهلاً بك! أنا رفيقي الخاص بك.'
          ),
        } satisfies StoredBot;
      }
    } else {
      merged.studentBots = local.studentBots;
    }

    if (!lessonsRes.error && Array.isArray(lessonsRes.data)) {
      merged.studentLessons = (lessonsRes.data as RawRow[]).map(
        (r): StoredLesson => {
          const rawAuthor = s(r.author);
          const subjMatch = rawAuthor.match(/\[\[SUBJ:([^\]]+)\]\]/);
          const cleanAuthor = rawAuthor.replace(/\s*\[\[SUBJ:[^\]]+\]\]/g, '').trim();
          const explicitSubject = s(r.subject) || (subjMatch ? subjMatch[1].trim() : '');
          return {
            id: s(r.id),
            userId: s(r.user_id),
            title: s(r.title),
            subject: explicitSubject,
            videoUrl: s(r.video_url ?? r.url),
            platform: s(r.platform, 'يوتيوب'),
            author: cleanAuthor,
            summary: s(r.summary),
            content: s(r.content ?? r.transcript),
            publishedAt: s(r.published_at ?? r.created_at, new Date().toISOString()),
            createdAt: s(r.created_at, new Date().toISOString()),
          };
        }
      );
    } else {
      merged.studentLessons = local.studentLessons;
    }

    if (!filesRes.error && Array.isArray(filesRes.data)) {
      merged.studentFiles = (filesRes.data as RawRow[]).map(
        (r): StoredFile => ({
          id: s(r.id),
          userId: s(r.user_id),
          lessonId: (r.lesson_id as string | null) || null,
          fileName: s(r.file_name ?? r.name),
          fileType: s(r.file_type ?? r.mime_type),
          summary: s(r.summary),
          extractedText: s(r.extracted_text ?? r.content),
          previewDataUrl: s(r.file_url ?? r.url),
          createdAt: s(r.created_at, new Date().toISOString()),
        })
      );
    } else {
      merged.studentFiles = local.studentFiles;
    }

    if (!chatsRes.error && Array.isArray(chatsRes.data)) {
      merged.studentChats = (chatsRes.data as RawRow[]).map(
        (r): StoredChatMessage => ({
          id: s(r.id),
          userId: s(r.user_id),
          lessonId: (r.lesson_id as string | null) || null,
          role: s(r.role) === 'user' ? 'user' : 'assistant',
          content: s(r.message ?? r.content),
          mode: s(r.mode) === 'voice' ? 'voice' : 'text',
          createdAt: s(r.created_at, new Date().toISOString()),
        })
      );
    } else {
      merged.studentChats = local.studentChats;
    }

    if (!quizzesRes.error && Array.isArray(quizzesRes.data)) {
      merged.studentQuizzes = (quizzesRes.data as RawRow[]).map(
        (r): StoredQuiz => ({
          id: s(r.id),
          userId: s(r.user_id),
          lessonId: (r.lesson_id as string | null) || null,
          lessonTitle: s(r.lesson_title ?? r.title),
          score: Number(r.score ?? 0),
          totalQuestions: Number(r.total_questions ?? r.total ?? 5),
          questions: Array.isArray(r.questions)
            ? (r.questions as StoredQuiz['questions'])
            : undefined,
          createdAt: s(r.created_at, new Date().toISOString()),
        })
      );
    } else {
      merged.studentQuizzes = local.studentQuizzes;
    }

    if (!plansRes.error && Array.isArray(plansRes.data)) {
      const realPlans: StoredStudyPlan[] = [];
      for (const r of plansRes.data as RawRow[]) {
        const note = s(r.summary_note);
        const pd = r.plan_data as
          | {
              summaryNote?: string;
              days?: StoredStudyPlan['days'];
              memory?: StoredStudentMemory;
              room?: StoredChallengeRoom;
            }
          | StoredStudyPlan['days']
          | undefined;

        if (note.startsWith('__COMPANION_MEMORY__:')) {
          if (!Array.isArray(pd) && pd?.memory?.userId) {
            merged.studentMemories[pd.memory.userId] = pd.memory;
          }
          continue;
        }
        if (note.startsWith('__CHALLENGE_ROOM__:')) {
          if (!Array.isArray(pd) && pd?.room?.code) {
            merged.challengeRooms[pd.room.code] = pd.room;
          }
          continue;
        }

        realPlans.push({
          id: s(r.id),
          userId: s(r.user_id),
          summaryNote: s(
            r.summary_note,
            !Array.isArray(pd) ? pd?.summaryNote || '' : ''
          ),
          days: Array.isArray(pd) ? pd : pd?.days || [],
          createdAt: s(r.created_at, new Date().toISOString()),
        });
      }
      merged.studentStudyPlans = realPlans;
    } else {
      merged.studentStudyPlans = local.studentStudyPlans;
      merged.studentMemories = local.studentMemories;
      merged.challengeRooms = local.challengeRooms;
    }

    if (!subsRes.error && Array.isArray(subsRes.data)) {
      merged.subscriptionRequests = (subsRes.data as RawRow[]).map(
        (r): SubscriptionRequestRecord => ({
          id: s(r.id),
          studentName: s(r.student_name, 'زائر'),
          contactInfo: s(r.contact_info, 'واتساب'),
          planName: s(r.plan_name),
          priceLabel: s(r.price_label),
          status: s(r.status) === 'handled' ? 'handled' : 'pending',
          createdAt: s(r.created_at, new Date().toISOString()),
        })
      );
    } else {
      merged.subscriptionRequests = local.subscriptionRequests;
    }

    if (!notifsRes.error && Array.isArray(notifsRes.data)) {
      merged.notifications = (notifsRes.data as RawRow[]).map(
        (r): StudentNotificationRecord => ({
          id: s(r.id),
          target: s(r.target, 'all'),
          title: s(r.title),
          message: s(r.message),
          createdAt: s(r.created_at, new Date().toISOString()),
        })
      );
    } else {
      merged.notifications = local.notifications;
    }

  lastSyncTime = now;
  setMemoryStore(merged);
  return merged;
}

export async function syncSiteSettings(days: number): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) {
    if (isVercelRuntime()) {
      throw new Error('تعذر الحفظ في Supabase: مفتاح الخدمة غير مهيأ.');
    }
    return;
  }
  const now = new Date().toISOString();
  const { data, error } = await client
    .from('site_settings')
    .select('id')
    .limit(1);
  if (error) {
    throw formatSupabaseError('site_settings', error);
  }
  if (data && data.length > 0 && data[0]?.id !== undefined) {
    await adaptiveUpsert(client, 'site_settings', {
      id: data[0].id,
      free_trial_days: days,
      updated_at: now,
    });
    return;
  }
  await adaptiveUpsert(client, 'site_settings', {
    free_trial_days: days,
    updated_at: now,
  });
}

export async function syncOwner(owner: OwnerRecord): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) {
    if (isVercelRuntime()) {
      throw new Error('تعذر حفظ حساب المالك في Supabase: مفتاح الخدمة غير مهيأ.');
    }
    return;
  }
  const { data, error } = await client.from('owners').select('id').limit(1);
  if (error) {
    throw formatSupabaseError('owners', error);
  }
  const existingId = data?.[0]?.id;
  await adaptiveUpsert(client, 'owners', {
    id: existingId ?? '00000000-0000-4000-8000-000000000001',
    username: owner.username,
    password_hash: owner.passwordHash,
    created_at: owner.createdAt,
    updated_at: owner.updatedAt,
  });
}

export async function syncDeputy(deputy: DeputyRecord): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) {
    if (isVercelRuntime()) {
      throw new Error('تعذر حفظ النائب في Supabase: مفتاح الخدمة غير مهيأ.');
    }
    return;
  }
  await adaptiveUpsert(client, 'deputies', {
    id: deputy.id,
    username: deputy.username,
    password_hash: deputy.passwordHash,
    created_at: deputy.createdAt,
  });
}

export async function removeDeputyFromSupabase(id: string): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) return;
  const { error } = await client.from('deputies').delete().eq('id', id);
  if (error) {
    throw formatSupabaseError('deputies', error);
  }
}

async function findAuthUserByEmail(
  client: SupabaseClient,
  email: string
): Promise<{ id: string } | null> {
  const target = email.trim().toLowerCase();
  if (!target) return null;
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await client.auth.admin.listUsers({
      page,
      perPage: 1000,
    });
    if (error || !data?.users?.length) break;
    const match = data.users.find(
      (u) => (u.email || '').trim().toLowerCase() === target
    );
    if (match) return { id: match.id };
    if (data.users.length < 1000) break;
  }
  return null;
}

async function ensureAuthUserId(
  client: SupabaseClient,
  student: StudentDirectoryRecord,
  plainPassword?: string
): Promise<{ verifiedId: string; authVerified: boolean; authError?: string }> {
  // 1. Check if current student.id already exists in auth.users
  try {
    const { data: existingById } = await client.auth.admin.getUserById(
      student.id
    );
    if (existingById?.user?.id) {
      return { verifiedId: existingById.user.id, authVerified: true };
    }
  } catch {
    // Proceed to create or lookup by email
  }

  if (!student.email) {
    return { verifiedId: student.id, authVerified: false };
  }

  // 2. Create user in auth.users (instant confirmation, zero emails sent)
  let createErrorMsg: string | undefined;
  try {
    const { data: created, error: authErr } =
      await client.auth.admin.createUser({
        id: student.id,
        email: student.email,
        password: plainPassword || `${crypto.randomUUID()}Aa1!`,
        email_confirm: true,
        user_metadata: {
          username: student.username,
          age: student.age,
        },
      });

    if (created?.user?.id) {
      const { data: confirmed } = await client.auth.admin.getUserById(
        created.user.id
      );
      if (confirmed?.user?.id) {
        return { verifiedId: confirmed.user.id, authVerified: true };
      }
      return { verifiedId: created.user.id, authVerified: true };
    }

    if (authErr) {
      createErrorMsg = authErr.message;
      const errLower = authErr.message.toLowerCase();
      if (
        errLower.includes('already') ||
        errLower.includes('exists') ||
        errLower.includes('registered') ||
        errLower.includes('duplicate')
      ) {
        const existingByEmail = await findAuthUserByEmail(
          client,
          student.email
        );
        if (existingByEmail?.id) {
          await client.auth.admin.updateUserById(existingByEmail.id, {
            ...(plainPassword ? { password: plainPassword } : {}),
            email_confirm: true,
            user_metadata: {
              username: student.username,
              age: student.age,
            },
          });
          return { verifiedId: existingByEmail.id, authVerified: true };
        }
      }
    }
  } catch (err) {
    createErrorMsg = err instanceof Error ? err.message : String(err);
  }

  return {
    verifiedId: student.id,
    authVerified: false,
    authError: createErrorMsg,
  };
}

async function ensurePublicUsersRowIfPresent(
  client: SupabaseClient,
  student: StudentDirectoryRecord,
  profile?: StoredStudentProfile,
  bot?: StoredBot
): Promise<boolean> {
  try {
    const { data: existingByEmail, error: lookupErr } = await client
      .from('users')
      .select('id')
      .eq('email', student.email)
      .limit(1);

    if (lookupErr) {
      return false;
    }

    if (existingByEmail && existingByEmail.length > 0 && existingByEmail[0]?.id) {
      const existingId = String(existingByEmail[0].id);
      student.id = existingId;
      if (profile) {
        profile.id = existingId;
        profile.userId = existingId;
      }
      if (bot) {
        bot.userId = existingId;
      }
      return true;
    }

    await adaptiveUpsert(client, 'users', {
      id: student.id,
      name: student.username,
      email: student.email,
      password: student.passwordHash || '',
      role: 'student',
      created_at: student.createdAt,
    });
    return true;
  } catch {
    return false;
  }
}

export async function syncStudentAndBot(
  student: StudentDirectoryRecord,
  profile?: StoredStudentProfile,
  bot?: StoredBot,
  plainPassword?: string
): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) {
    if (isVercelRuntime()) {
      throw new Error('تعذر حفظ بيانات الطالب في Supabase: مفتاح الخدمة غير مهيأ.');
    }
    return;
  }

  // Ensure auth.users record exists and verify its actual id BEFORE creating/updating profiles
  const { verifiedId, authVerified, authError } = await ensureAuthUserId(
    client,
    student,
    plainPassword
  );
  if (verifiedId && verifiedId !== student.id) {
    student.id = verifiedId;
    if (profile) {
      profile.id = verifiedId;
      profile.userId = verifiedId;
    }
    if (bot) {
      bot.userId = verifiedId;
    }
  }

  const profilePayload: RawRow = {
    id: student.id,
    user_id: student.id,
    username: student.username,
    full_name: profile?.fullName || student.username,
    email: student.email,
    age: student.age,
    password_hash: student.passwordHash || '',
    avatar_url: profile?.avatarUrl || '',
    status: student.status,
    plan_name: student.planName,
    expires_at: student.expiresAt,
    created_at: student.createdAt,
  };

  try {
    await adaptiveUpsert(client, 'profiles', profilePayload);
  } catch (err) {
    const supaErr = err as SupabaseFormattedError;
    const isFkError =
      supaErr.code === '23503' ||
      supaErr.message.includes('23503') ||
      supaErr.message.includes('profiles_id_fkey');

    if (!isFkError) {
      throw err;
    }

    // If profiles_id_fkey points to public.users instead of auth.users, ensure user row exists first
    const detailsLower = (supaErr.details || supaErr.message).toLowerCase();
    if (detailsLower.includes('users')) {
      const publicUserCreated = await ensurePublicUsersRowIfPresent(
        client,
        student,
        profile,
        bot
      );
      if (publicUserCreated) {
        profilePayload.id = student.id;
        profilePayload.user_id = student.id;
        await adaptiveUpsert(client, 'profiles', profilePayload);
      } else if (!authVerified && authError) {
        throw new Error(
          `تعذر إنشاء سجل المصادقة قبل حفظ الملف الشخصي (23503 profiles_id_fkey): ${authError}`
        );
      } else {
        throw new Error(
          `جدول profiles يحتوي على قيد Foreign Key (profiles_id_fkey) يشير إلى جدول غير متاح أو فارغ. قم بإزالة القيد في Supabase SQL: ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_id_fkey;`
        );
      }
    } else {
      throw new Error(
        `جدول profiles يحتوي على قيد Foreign Key (profiles_id_fkey) يشير إلى جدول غير موجود. قم بإزالة القيد في Supabase SQL: ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_id_fkey;`
      );
    }
  }

  if (bot) {
    const { data: existingBot, error: botLookupErr } = await client
      .from('my_bot')
      .select('id')
      .eq('user_id', bot.userId)
      .limit(1);
    if (botLookupErr) {
      throw formatSupabaseError('my_bot', botLookupErr);
    }
    const botId =
      existingBot?.[0]?.id ?? (isUuid(bot.id) ? bot.id : crypto.randomUUID());

    await adaptiveUpsert(client, 'my_bot', {
      id: botId,
      user_id: bot.userId,
      bot_name: bot.botName,
      greeting: bot.greeting,
    });
  }
}

export async function removeStudentFromSupabase(id: string): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) return;
  const { error } = await client.from('profiles').delete().eq('id', id);
  if (error) {
    throw formatSupabaseError('profiles', error);
  }
  try {
    await client.auth.admin.deleteUser(id);
  } catch {
    // Ignore if user wasn't in auth.users
  }
}

export async function syncLesson(lesson: StoredLesson): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) {
    if (isVercelRuntime()) {
      throw new Error('تعذر حفظ الدرس في Supabase: مفتاح الخدمة غير مهيأ.');
    }
    return;
  }
  const cleanAuthor = (lesson.author || '').replace(/\s*\[\[SUBJ:[^\]]+\]\]/g, '').trim();
  const cleanSubject = (lesson.subject || '').trim();
  const packedAuthor = cleanSubject
    ? `${cleanAuthor ? `${cleanAuthor} ` : ''}[[SUBJ:${cleanSubject}]]`
    : cleanAuthor;

  await adaptiveUpsert(client, 'lessons', {
    id: lesson.id,
    user_id: lesson.userId,
    title: lesson.title,
    subject: cleanSubject,
    video_url: lesson.videoUrl,
    platform: lesson.platform,
    author: packedAuthor,
    summary: lesson.summary,
    content: lesson.content,
    published_at: lesson.publishedAt,
    created_at: lesson.createdAt,
  });
}

export async function removeLessonFromSupabase(
  id: string,
  userId: string
): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) return;
  const { error } = await client
    .from('lessons')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);
  if (error) {
    throw formatSupabaseError('lessons', error);
  }
}

export async function syncFile(file: StoredFile): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) {
    if (isVercelRuntime()) {
      throw new Error('تعذر حفظ الملف في Supabase: مفتاح الخدمة غير مهيأ.');
    }
    return;
  }
  await adaptiveUpsert(client, 'my_files', {
    id: file.id,
    user_id: file.userId,
    lesson_id: file.lessonId || null,
    file_name: file.fileName,
    file_type: file.fileType,
    summary: file.summary,
    extracted_text: file.extractedText,
    file_url: file.previewDataUrl || '',
    created_at: file.createdAt,
  });
}

export async function syncChat(chat: StoredChatMessage): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) {
    if (isVercelRuntime()) {
      throw new Error('تعذر حفظ الرسالة في Supabase: مفتاح الخدمة غير مهيأ.');
    }
    return;
  }
  await adaptiveUpsert(client, 'chats', {
    id: chat.id,
    user_id: chat.userId,
    lesson_id: chat.lessonId || null,
    role: chat.role,
    message: chat.content,
    mode: chat.mode,
    created_at: chat.createdAt,
  });
}

export async function syncQuiz(quiz: StoredQuiz): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) {
    if (isVercelRuntime()) {
      throw new Error('تعذر حفظ الاختبار في Supabase: مفتاح الخدمة غير مهيأ.');
    }
    return;
  }
  await adaptiveUpsert(client, 'quizzes', {
    id: quiz.id,
    user_id: quiz.userId,
    lesson_id: quiz.lessonId || null,
    lesson_title: quiz.lessonTitle || '',
    score: quiz.score,
    total_questions: quiz.totalQuestions,
    questions: quiz.questions || [],
    created_at: quiz.createdAt,
  });
}

export async function syncStudyPlan(plan: StoredStudyPlan): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) {
    if (isVercelRuntime()) {
      throw new Error('تعذر حفظ خطة المذاكرة في Supabase: مفتاح الخدمة غير مهيأ.');
    }
    return;
  }
  await adaptiveUpsert(client, 'study_plan', {
    id: plan.id,
    user_id: plan.userId,
    summary_note: plan.summaryNote,
    plan_data: { summaryNote: plan.summaryNote, days: plan.days },
    created_at: plan.createdAt,
  });
}

export async function syncSubscriptionRequest(
  reqItem: SubscriptionRequestRecord
): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) {
    if (isVercelRuntime()) {
      throw new Error('تعذر حفظ طلب الاشتراك في Supabase: مفتاح الخدمة غير مهيأ.');
    }
    return;
  }
  await adaptiveUpsert(client, 'subscriptions', {
    id: reqItem.id,
    student_name: reqItem.studentName,
    contact_info: reqItem.contactInfo,
    plan_name: reqItem.planName,
    price_label: reqItem.priceLabel,
    status: reqItem.status,
    created_at: reqItem.createdAt,
  });
}

export async function syncNotification(
  note: StudentNotificationRecord
): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) {
    if (isVercelRuntime()) {
      throw new Error('تعذر حفظ الإشعار في Supabase: مفتاح الخدمة غير مهيأ.');
    }
    return;
  }
  await adaptiveUpsert(client, 'notifications', {
    id: note.id,
    target: note.target,
    title: note.title,
    message: note.message,
    created_at: note.createdAt,
  });
}

function deterministicUuid(seed: string): string {
  const hex = crypto.createHash('sha256').update(seed).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export async function syncStudentMemory(
  memory: StoredStudentMemory
): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) return;
  try {
    await adaptiveUpsert(client, 'study_plan', {
      id: deterministicUuid(`__COMPANION_MEMORY__:${memory.userId}`),
      user_id: memory.userId,
      summary_note: `__COMPANION_MEMORY__:${memory.userId}`,
      plan_data: { memory },
      created_at: memory.updatedAt || new Date().toISOString(),
    });
  } catch (err) {
    console.warn('Companion memory cloud sync notice:', err);
  }
}

export async function syncChallengeRoom(
  room: StoredChallengeRoom
): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) return;
  try {
    await adaptiveUpsert(client, 'study_plan', {
      id: deterministicUuid(`__CHALLENGE_ROOM__:${room.code}`),
      user_id: room.hostUserId,
      summary_note: `__CHALLENGE_ROOM__:${room.code}`,
      plan_data: { room },
      created_at: room.createdAt,
    });
  } catch (err) {
    console.warn('Challenge room cloud sync notice:', err);
  }
}

export async function fetchChallengeRoomFromSupabase(
  code: string
): Promise<StoredChallengeRoom | null> {
  const client = getSupabaseAdmin();
  if (!client) return null;
  try {
    const cleanCode = code.trim().toUpperCase();
    const rowId = deterministicUuid(`__CHALLENGE_ROOM__:${cleanCode}`);
    const { data, error } = await client
      .from('study_plan')
      .select('plan_data')
      .eq('id', rowId)
      .limit(1);
    if (error || !data?.length) return null;
    const pd = data[0]?.plan_data as { room?: StoredChallengeRoom } | undefined;
    return pd?.room || null;
  } catch {
    return null;
  }
}
