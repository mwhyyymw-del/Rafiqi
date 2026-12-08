import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  DeputyRecord,
  OwnerRecord,
  PlatformStore,
  StoredBot,
  StoredChatMessage,
  StoredFile,
  StoredLesson,
  StoredQuiz,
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

function formatSupabaseError(
  table: string,
  error: { code?: string; message?: string }
): Error {
  const code = error.code || 'unknown';
  const msg = error.message || 'خطأ غير معروف في قاعدة البيانات';
  if (
    code === '42501' ||
    msg.toLowerCase().includes('permission denied') ||
    msg.toLowerCase().includes('row-level security')
  ) {
    return new Error(
      `تم رفض الاتصال بجدول "${table}" في Supabase بسبب الصلاحيات أو RLS (رمز ${code}): ${msg}`
    );
  }
  return new Error(
    `فشل العملية في جدول "${table}" بقاعدة البيانات Supabase (رمز ${code}): ${msg}`
  );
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
        (r): StoredLesson => ({
          id: s(r.id),
          userId: s(r.user_id),
          title: s(r.title, 'درس'),
          videoUrl: s(r.video_url ?? r.url),
          platform: s(r.platform, 'يوتيوب'),
          author: s(r.author),
          summary: s(r.summary),
          content: s(r.content ?? r.transcript),
          publishedAt: s(r.published_at ?? r.created_at, new Date().toISOString()),
          createdAt: s(r.created_at, new Date().toISOString()),
        })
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
      merged.studentStudyPlans = (plansRes.data as RawRow[]).map(
        (r): StoredStudyPlan => {
          const pd = r.plan_data as
            | { summaryNote?: string; days?: StoredStudyPlan['days'] }
            | StoredStudyPlan['days']
            | undefined;
          return {
            id: s(r.id),
            userId: s(r.user_id),
            summaryNote: s(
              r.summary_note,
              !Array.isArray(pd) ? pd?.summaryNote || '' : ''
            ),
            days: Array.isArray(pd) ? pd : pd?.days || [],
            createdAt: s(r.created_at, new Date().toISOString()),
          };
        }
      );
    } else {
      merged.studentStudyPlans = local.studentStudyPlans;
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

  // Ensure auth.users record exists if profiles has FK to auth.users, with email_confirm: true (no email sent)
  if (plainPassword && student.email) {
    try {
      const { error: authErr } = await client.auth.admin.createUser({
        id: student.id,
        email: student.email,
        password: plainPassword,
        email_confirm: true,
        user_metadata: {
          username: student.username,
          age: student.age,
        },
      });
      if (
        authErr &&
        !authErr.message?.toLowerCase().includes('already') &&
        !authErr.message?.toLowerCase().includes('exists')
      ) {
        console.warn('Supabase auth.admin.createUser notice:', authErr.message);
      }
    } catch (err) {
      console.warn('Supabase auth.admin.createUser exception:', err);
    }
  }

  await adaptiveUpsert(client, 'profiles', {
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
  });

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
  await adaptiveUpsert(client, 'lessons', {
    id: lesson.id,
    user_id: lesson.userId,
    title: lesson.title,
    video_url: lesson.videoUrl,
    platform: lesson.platform,
    author: lesson.author || '',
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
