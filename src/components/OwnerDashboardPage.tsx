import React, { useCallback, useEffect, useState } from 'react';
import {
  Users,
  Sparkles,
  UserPlus,
  Bell,
  Crown,
  ShieldCheck,
  RefreshCw,
  Ban,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Send,
  LogOut,
  ArrowRight,
  UserCog,
  MessageCircle,
  Clock,
  Loader2,
  Database,
  Copy,
  Check,
} from 'lucide-react';
import {
  fetchOwnerDashboard,
  ownerAddDeputy,
  ownerAddStudent,
  ownerDeleteDeputy,
  ownerDeleteStudent,
  ownerHandleSubRequest,
  ownerRenewStudent,
  ownerSendNotification,
  ownerUpdateCredentials,
  ownerUpdateStudentStatus,
  updateTrialDays,
} from '../services/apiService';
import { RAFIQI_LOGO_URL } from '../services/supabaseService';
import type { OwnerDashboardData } from '../types';

interface OwnerDashboardPageProps {
  token: string;
  onTokenUpdated: (newToken: string, newUsername: string) => void;
  onTrialDaysUpdated: (days: number) => void;
  onBackToLanding: () => void;
  onSignOut: () => void;
}

type AdminTab = 'students' | 'requests' | 'notifications' | 'settings' | 'sql';

const SITE_DATABASE_SQL = `-- =====================================================
-- قاعدة بيانات منصة رفيقي (Rafiqi) - SQL الكامل
-- متوافق مع PostgreSQL / Supabase
-- =====================================================

-- تفعيل امتداد توليد المعرفات الفريدة UUID
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. جدول المستخدمين (users)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'owner', 'deputy')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. جدول الرفيق (companions)
CREATE TABLE IF NOT EXISTS companions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  companion_name TEXT NOT NULL DEFAULT 'رفيقي الشخصي',
  personality TEXT NOT NULL DEFAULT 'ذكي، مشجع، ومنظم في الشرح الدراسي',
  mood TEXT NOT NULL DEFAULT 'ودود ومتحمس'
);

-- 3. جدول المحادثات (conversations)
CREATE TABLE IF NOT EXISTS conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  companion_id UUID NOT NULL REFERENCES companions(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. جدول الرسائل (messages)
CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender TEXT NOT NULL CHECK (sender IN ('user', 'companion')),
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. جدول جلسات المذاكرة (study_sessions)
CREATE TABLE IF NOT EXISTS study_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  duration INTEGER NOT NULL CHECK (duration > 0),
  mode TEXT NOT NULL DEFAULT 'text' CHECK (mode IN ('text', 'voice', 'quiz', 'flashcards', 'plan'))
);

-- فهارس لتحسين سرعة الاستعلامات لكل طالب
CREATE INDEX IF NOT EXISTS idx_companions_user_id ON companions(user_id);
CREATE INDEX IF NOT EXISTS idx_conversations_user_id ON conversations(user_id);
CREATE INDEX IF NOT EXISTS idx_conversations_companion_id ON conversations(companion_id);
CREATE INDEX IF NOT EXISTS idx_messages_conversation_id ON messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_study_sessions_user_id ON study_sessions(user_id);`;

export const OwnerDashboardPage: React.FC<OwnerDashboardPageProps> = ({
  token,
  onTokenUpdated,
  onTrialDaysUpdated,
  onBackToLanding,
  onSignOut,
}) => {
  const [data, setData] = useState<OwnerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminTab>('students');
  const [sqlCopied, setSqlCopied] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Free trial days editor
  const [trialInput, setTrialInput] = useState('7');
  const [savingTrial, setSavingTrial] = useState(false);

  // Student search & add student form
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'active' | 'trial' | 'suspended'
  >('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newStuUsername, setNewStuUsername] = useState('');
  const [newStuEmail, setNewStuEmail] = useState('');
  const [newStuAge, setNewStuAge] = useState('18');
  const [newStuPassword, setNewStuPassword] = useState('');
  const [newStuStatus, setNewStuStatus] = useState<'trial' | 'active'>('trial');
  const [newStuPlan, setNewStuPlan] = useState('اشتراك شهري');
  const [addingStudent, setAddingStudent] = useState(false);

  // Renewal plan picker per student
  const [renewTargetId, setRenewTargetId] = useState<string | null>(null);
  const [renewPlan, setRenewPlan] = useState('اشتراك شهري');

  // Notification form
  const [notifTarget, setNotifTarget] = useState('all');
  const [notifTitle, setNotifTitle] = useState('تذكير بتجديد الاشتراك');
  const [notifMsg, setNotifMsg] = useState(
    'عزيزي الطالب، يرجى تجديد اشتراكك في منصة رفيقي للاستمرار في الاستفادة من كافة المميزات.'
  );
  const [sendingNotif, setSendingNotif] = useState(false);

  // Owner credentials & Deputy management
  const [currentPass, setCurrentPass] = useState('');
  const [newOwnerUser, setNewOwnerUser] = useState('');
  const [newOwnerPass, setNewOwnerPass] = useState('');
  const [deputyUser, setDeputyUser] = useState('');
  const [deputyPass, setDeputyPass] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchOwnerDashboard(token);
      setData(res);
      setTrialInput(String(res.freeTrialDays));
      onTrialDaysUpdated(res.freeTrialDays);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'تعذر تحميل لوحة الإدارة.',
      });
    } finally {
      setLoading(false);
    }
  }, [token, onTrialDaysUpdated]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const showSuccess = (text: string) => setFeedback({ type: 'success', text });
  const showError = (text: string) => setFeedback({ type: 'error', text });

  const handleConfirmTrialDays = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(trialInput);
    setSavingTrial(true);
    try {
      const res = await updateTrialDays(token, num);
      onTrialDaysUpdated(res.freeTrialDays);
      setData((prev) =>
        prev ? { ...prev, freeTrialDays: res.freeTrialDays } : prev
      );
      showSuccess(
        `تم تحديث مدة التجربة المجانية إلى ${res.freeTrialDays} أيام وظهرت في الصفحة الرئيسية فوراً.`
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر تحديث الأيام.');
    } finally {
      setSavingTrial(false);
    }
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingStudent(true);
    try {
      const { student } = await ownerAddStudent(token, {
        username: newStuUsername,
        email: newStuEmail,
        age: Number(newStuAge) || 18,
        password: newStuPassword,
        status: newStuStatus,
        planName: newStuPlan,
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              students: [student, ...prev.students],
              stats: {
                ...prev.stats,
                totalStudentsCount: prev.stats.totalStudentsCount + 1,
                activeSubscribersCount:
                  student.status === 'active'
                    ? prev.stats.activeSubscribersCount + 1
                    : prev.stats.activeSubscribersCount,
                trialStudentsCount:
                  student.status === 'trial'
                    ? prev.stats.trialStudentsCount + 1
                    : prev.stats.trialStudentsCount,
              },
            }
          : prev
      );
      setNewStuUsername('');
      setNewStuEmail('');
      setNewStuPassword('');
      setShowAddForm(false);
      showSuccess(`تمت إضافة الطالب "${student.username}" بنجاح.`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر إضافة الطالب.');
    } finally {
      setAddingStudent(false);
    }
  };

  const handleToggleSuspend = async (
    studentId: string,
    currentStatus: 'trial' | 'active' | 'suspended'
  ) => {
    const nextStatus = currentStatus === 'suspended' ? 'active' : 'suspended';
    try {
      await ownerUpdateStudentStatus(token, studentId, nextStatus);
      await loadDashboard();
      showSuccess(
        nextStatus === 'suspended'
          ? 'تم إيقاف حساب الطالب بنجاح.'
          : 'تم إعادة تفعيل حساب الطالب.'
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر تحديث الحالة.');
    }
  };

  const handleDeleteStudent = async (studentId: string, username: string) => {
    try {
      await ownerDeleteStudent(token, studentId);
      await loadDashboard();
      showSuccess(`تم إلغاء وحذف حساب الطالب "${username}".`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر حذف الحساب.');
    }
  };

  const handleRenewStudent = async (studentId: string) => {
    try {
      await ownerRenewStudent(token, studentId, renewPlan);
      setRenewTargetId(null);
      await loadDashboard();
      showSuccess(`تم تجديد اشتراك الطالب بنجاح (${renewPlan}).`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر تجديد الاشتراك.');
    }
  };

  const handleSendNotif = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingNotif(true);
    try {
      await ownerSendNotification(token, {
        target: notifTarget,
        title: notifTitle,
        message: notifMsg,
      });
      await loadDashboard();
      showSuccess('تم إرسال الإشعار للطلاب بنجاح.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر إرسال الإشعار.');
    } finally {
      setSendingNotif(false);
    }
  };

  const handleMarkRequestHandled = async (requestId: string) => {
    try {
      await ownerHandleSubRequest(token, requestId);
      await loadDashboard();
      showSuccess('تم تحديث حالة طلب الاشتراك.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر تحديث الطلب.');
    }
  };

  const handleUpdateOwnerCreds = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await ownerUpdateCredentials(token, {
        currentPassword: currentPass,
        newUsername: newOwnerUser.trim() || undefined,
        newPassword: newOwnerPass || undefined,
      });
      onTokenUpdated(res.token, res.username);
      setCurrentPass('');
      setNewOwnerPass('');
      showSuccess('تم تحديث بيانات المالك بنجاح.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر تحديث البيانات.');
    }
  };

  const handleAddDeputy = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await ownerAddDeputy(token, {
        username: deputyUser.trim(),
        password: deputyPass,
      });
      setDeputyUser('');
      setDeputyPass('');
      await loadDashboard();
      showSuccess('تمت إضافة النائب بنجاح ويمكنه الدخول الآن.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر إضافة النائب.');
    }
  };

  const handleRemoveDeputy = async (id: string) => {
    try {
      await ownerDeleteDeputy(token, id);
      await loadDashboard();
      showSuccess('تم حذف النائب.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'تعذر حذف النائب.');
    }
  };

  const handleCopySql = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(SITE_DATABASE_SQL);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = SITE_DATABASE_SQL;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setSqlCopied(true);
      showSuccess('تم نسخ كود SQL بالكامل بنجاح.');
      window.setTimeout(() => setSqlCopied(false), 2500);
    } catch {
      showError('تعذر نسخ الكود تلقائياً، يمكنك تحديده ونسخه يدوياً.');
    }
  };

  if (loading && !data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="w-8 h-8 animate-spin text-[#1E2BD6]" />
        <p className="font-bold text-[#0F1B4C]">جاري تحميل لوحة المالك...</p>
      </div>
    );
  }

  const filteredStudents = (data?.students || []).filter((s) => {
    const matchesStatus = statusFilter === 'all' || s.status === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      s.username.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  return (
    <div className="min-h-screen flex flex-col pb-12">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/92 backdrop-blur-md border-b border-[#0F1B4C]/10 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src={RAFIQI_LOGO_URL}
              alt="رفيقي"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-xl object-cover border border-[#AED6F1]"
            />
            <div>
              <span className="font-extrabold text-lg text-[#0F1B4C] block leading-tight">
                لوحة إدارة رفيقي
              </span>
              <span className="text-xs font-bold text-[#7C3AED]">
                {data?.role === 'owner' ? 'المالك' : 'نائب المالك'}: {data?.username}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBackToLanding}
              className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F1B4C] font-bold text-sm flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span className="hidden sm:inline">الصفحة الرئيسية</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[44px] px-3.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 font-bold text-sm flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>تسجيل خروج</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Privacy Guarantee Notice */}
        <section className="rafiqi-card p-5 bg-gradient-to-l from-[#1E2BD6] to-[#7C3AED] text-white">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-7 h-7 text-[#FFC107] shrink-0 mt-0.5" />
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold">
                خصوصية تامة للطلاب
              </h1>
              <p className="text-sm sm:text-base text-white/90 mt-0.5">
                تدير هذه اللوحة الحسابات والاشتراكات والإعدادات فقط؛ محادثات
                الطلاب ودروسهم وملفاتهم الخاصة محمية ولا تظهر هنا أبداً.
              </p>
            </div>
          </div>
        </section>

        {feedback && (
          <div
            className={`p-4 rounded-2xl font-bold text-sm sm:text-base flex items-center justify-between gap-3 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                : 'bg-red-50 border border-red-200 text-red-800'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs underline cursor-pointer"
            >
              إخفاء
            </button>
          </div>
        )}

        {/* KPI Grid + Free Trial Editor */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rafiqi-card p-5">
            <div className="flex items-center justify-between text-[#1E2BD6] mb-2">
              <span className="text-sm font-bold text-[#0F1B4C]/70">
                عدد الطلاب المشتركين
              </span>
              <Crown className="w-6 h-6 text-[#FFC107]" />
            </div>
            <p className="text-3xl font-extrabold text-[#1E2BD6] tabular-nums">
              {data?.stats.activeSubscribersCount ?? 0}
            </p>
          </div>

          <div className="rafiqi-card p-5">
            <div className="flex items-center justify-between text-[#7C3AED] mb-2">
              <span className="text-sm font-bold text-[#0F1B4C]/70">
                طلاب التجربة المجانية
              </span>
              <Clock className="w-6 h-6" />
            </div>
            <p className="text-3xl font-extrabold text-[#7C3AED] tabular-nums">
              {data?.stats.trialStudentsCount ?? 0}
            </p>
          </div>

          <div className="rafiqi-card p-5">
            <div className="flex items-center justify-between text-[#0F1B4C] mb-2">
              <span className="text-sm font-bold text-[#0F1B4C]/70">
                إجمالي حسابات الطلاب
              </span>
              <Users className="w-6 h-6 text-[#1E2BD6]" />
            </div>
            <p className="text-3xl font-extrabold text-[#0F1B4C] tabular-nums">
              {data?.stats.totalStudentsCount ?? 0}
            </p>
          </div>

          {/* Free Trial Days Card */}
          <form
            onSubmit={handleConfirmTrialDays}
            className="rafiqi-card p-5 border-2 border-[#FFC107]"
          >
            <label
              htmlFor="trial-days-input"
              className="flex items-center gap-1.5 text-sm font-extrabold text-[#0F1B4C] mb-2"
            >
              <Sparkles className="w-4 h-4 text-[#FFC107]" />
              <span>أيام التجربة المجانية</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                id="trial-days-input"
                type="number"
                min={0}
                max={365}
                value={trialInput}
                onChange={(e) => setTrialInput(e.target.value)}
                className="w-24 min-h-[46px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-[#0F1B4C] font-extrabold text-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1E2BD6]"
              />
              <button
                type="submit"
                disabled={savingTrial}
                className="flex-1 min-h-[46px] px-4 rounded-xl rafiqi-btn-gold font-extrabold text-sm cursor-pointer"
              >
                {savingTrial ? 'حفظ...' : 'تأكيد'}
              </button>
            </div>
          </form>
        </div>

        {/* Navigation Tabs */}
        <div className="rafiqi-card p-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('students')}
            className={`min-h-[48px] px-4 rounded-xl font-extrabold text-sm sm:text-base flex items-center gap-2 cursor-pointer ${
              activeTab === 'students'
                ? 'bg-[#1E2BD6] text-white'
                : 'text-[#0F1B4C]/80 hover:bg-slate-100'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>إدارة الطلاب</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`min-h-[48px] px-4 rounded-xl font-extrabold text-sm sm:text-base flex items-center gap-2 cursor-pointer ${
              activeTab === 'requests'
                ? 'bg-[#7C3AED] text-white'
                : 'text-[#0F1B4C]/80 hover:bg-slate-100'
            }`}
          >
            <MessageCircle className="w-4 h-4" />
            <span>
              طلبات الاشتراك ({data?.stats.pendingRequestsCount ?? 0})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('notifications')}
            className={`min-h-[48px] px-4 rounded-xl font-extrabold text-sm sm:text-base flex items-center gap-2 cursor-pointer ${
              activeTab === 'notifications'
                ? 'bg-[#1E2BD6] text-white'
                : 'text-[#0F1B4C]/80 hover:bg-slate-100'
            }`}
          >
            <Bell className="w-4 h-4" />
            <span>إشعارات التجديد</span>
          </button>

          {data?.role === 'owner' && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className={`min-h-[48px] px-4 rounded-xl font-extrabold text-sm sm:text-base flex items-center gap-2 cursor-pointer ${
                  activeTab === 'settings'
                    ? 'bg-[#FFC107] text-[#0F1B4C]'
                    : 'text-[#0F1B4C]/80 hover:bg-slate-100'
                }`}
              >
                <UserCog className="w-4 h-4" />
                <span>إعدادات المالك والنائب</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('sql')}
                className={`min-h-[48px] px-4 rounded-xl font-extrabold text-sm sm:text-base flex items-center gap-2 cursor-pointer ${
                  activeTab === 'sql'
                    ? 'bg-[#0F1B4C] text-white'
                    : 'text-[#0F1B4C]/80 hover:bg-slate-100'
                }`}
              >
                <Database className="w-4 h-4" />
                <span>قاعدة بيانات الموقع - SQL</span>
              </button>
            </>
          )}
        </div>

        {/* Tab 1: Students Management */}
        {activeTab === 'students' && (
          <section className="rafiqi-card p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث باسم الطالب أو الإيميل..."
                  className="min-h-[48px] flex-1 min-w-[200px] px-4 rounded-xl border border-slate-200 bg-slate-50 text-[#0F1B4C] text-base focus:outline-none focus:ring-2 focus:ring-[#1E2BD6]"
                />
                <select
                  aria-label="تصفية حسب الحالة"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(
                      e.target.value as 'all' | 'active' | 'trial' | 'suspended'
                    )
                  }
                  className="min-h-[48px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-[#0F1B4C] font-bold text-sm"
                >
                  <option value="all">جميع الطلاب</option>
                  <option value="active">مشترك نشط</option>
                  <option value="trial">تجربة مجانية</option>
                  <option value="suspended">موقوف</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => setShowAddForm((s) => !s)}
                className="min-h-[48px] px-5 rounded-xl rafiqi-btn-gold font-extrabold text-base flex items-center justify-center gap-2 shrink-0 cursor-pointer"
              >
                <UserPlus className="w-5 h-5" />
                <span>إضافة طالب جديد</span>
              </button>
            </div>

            {showAddForm && (
              <form
                onSubmit={handleAddStudent}
                className="p-5 rounded-2xl bg-[#AED6F1]/25 border border-[#1E2BD6]/20 space-y-4"
              >
                <h3 className="text-lg font-extrabold text-[#0F1B4C]">
                  إضافة حساب طالب جديد
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={newStuUsername}
                    onChange={(e) => setNewStuUsername(e.target.value)}
                    placeholder="اسم المستخدم"
                    className="min-h-[48px] px-3.5 rounded-xl border border-slate-200 bg-white text-[#0F1B4C]"
                  />
                  <input
                    type="email"
                    dir="ltr"
                    required
                    value={newStuEmail}
                    onChange={(e) => setNewStuEmail(e.target.value)}
                    placeholder="name@gmail.com"
                    className="min-h-[48px] px-3.5 rounded-xl border border-slate-200 bg-white text-[#0F1B4C] text-left"
                  />
                  <input
                    type="number"
                    min={6}
                    max={99}
                    required
                    value={newStuAge}
                    onChange={(e) => setNewStuAge(e.target.value)}
                    placeholder="العمر"
                    className="min-h-[48px] px-3.5 rounded-xl border border-slate-200 bg-white text-[#0F1B4C]"
                  />
                  <input
                    type="password"
                    dir="ltr"
                    required
                    value={newStuPassword}
                    onChange={(e) => setNewStuPassword(e.target.value)}
                    placeholder="كلمة المرور (6+ أحرف)"
                    className="min-h-[48px] px-3.5 rounded-xl border border-slate-200 bg-white text-[#0F1B4C] text-left"
                  />
                  <select
                    value={newStuStatus}
                    onChange={(e) =>
                      setNewStuStatus(e.target.value as 'trial' | 'active')
                    }
                    className="min-h-[48px] px-3.5 rounded-xl border border-slate-200 bg-white text-[#0F1B4C] font-bold"
                  >
                    <option value="trial">تجربة مجانية</option>
                    <option value="active">اشتراك مدفوع نشط</option>
                  </select>
                  {newStuStatus === 'active' && (
                    <select
                      value={newStuPlan}
                      onChange={(e) => setNewStuPlan(e.target.value)}
                      className="min-h-[48px] px-3.5 rounded-xl border border-slate-200 bg-white text-[#0F1B4C] font-bold"
                    >
                      <option value="اشتراك شهري">شهري (3000 ر.ي)</option>
                      <option value="اشتراك 3 أشهر">3 أشهر (8000 ر.ي)</option>
                      <option value="اشتراك 6 أشهر">6 أشهر (15000 ر.ي)</option>
                      <option value="اشتراك سنوي">سنوي (25000 ر.ي)</option>
                    </select>
                  )}
                </div>
                <div className="flex gap-2.5">
                  <button
                    type="submit"
                    disabled={addingStudent}
                    className="min-h-[48px] px-6 rounded-xl rafiqi-btn-primary font-bold text-base cursor-pointer"
                  >
                    {addingStudent ? 'جاري الإضافة...' : 'حفظ وإضافة الطالب'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="min-h-[48px] px-5 rounded-xl bg-white text-[#0F1B4C] font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            )}

            {filteredStudents.length === 0 ? (
              <p className="py-8 text-center text-[#0F1B4C]/65 text-base">
                لا يوجد طلاب مطابقون للبحث حالياً.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredStudents.map((stu) => {
                  const statusLabel =
                    stu.status === 'active'
                      ? 'مشترك نشط'
                      : stu.status === 'trial'
                      ? 'تجربة مجانية'
                      : 'موقوف';

                  const statusColor =
                    stu.status === 'active'
                      ? 'text-emerald-700'
                      : stu.status === 'trial'
                      ? 'text-[#7C3AED]'
                      : 'text-red-700';

                  return (
                    <div
                      key={stu.id}
                      className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-lg font-extrabold text-[#0F1B4C]">
                            {stu.username}
                          </span>
                          <span className={`text-sm font-extrabold ${statusColor}`}>
                            · {statusLabel}
                          </span>
                        </div>
                        <p className="text-sm text-[#0F1B4C]/70 tabular-nums">
                          {stu.email} · العمر: {stu.age} · الباقة: {stu.planName} ·
                          ينتهي:{' '}
                          {new Date(stu.expiresAt).toLocaleDateString('ar-EG')}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {renewTargetId === stu.id ? (
                          <div className="flex items-center gap-2">
                            <select
                              value={renewPlan}
                              onChange={(e) => setRenewPlan(e.target.value)}
                              className="min-h-[44px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold"
                            >
                              <option value="اشتراك شهري">شهري</option>
                              <option value="اشتراك 3 أشهر">3 أشهر</option>
                              <option value="اشتراك 6 أشهر">6 أشهر</option>
                              <option value="اشتراك سنوي">سنوي</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => handleRenewStudent(stu.id)}
                              className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-white font-bold text-sm cursor-pointer"
                            >
                              تأكيد
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenewTargetId(null)}
                              className="min-h-[44px] px-3 rounded-xl bg-slate-100 text-[#0F1B4C] text-sm font-bold cursor-pointer"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setRenewTargetId(stu.id)}
                            className="min-h-[44px] px-3.5 rounded-xl bg-[#1E2BD6]/10 hover:bg-[#1E2BD6]/20 text-[#1E2BD6] font-bold text-sm flex items-center gap-1.5 cursor-pointer"
                          >
                            <RefreshCw className="w-4 h-4" />
                            <span>تجديد</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setNotifTarget(stu.username);
                            setActiveTab('notifications');
                          }}
                          className="min-h-[44px] px-3.5 rounded-xl bg-[#FFC107]/25 hover:bg-[#FFC107]/40 text-[#0F1B4C] font-bold text-sm flex items-center gap-1.5 cursor-pointer"
                        >
                          <Bell className="w-4 h-4" />
                          <span>إشعار</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleSuspend(stu.id, stu.status)}
                          className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F1B4C] font-bold text-sm flex items-center gap-1.5 cursor-pointer"
                        >
                          <Ban className="w-4 h-4" />
                          <span>
                            {stu.status === 'suspended' ? 'تفعيل' : 'إيقاف'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteStudent(stu.id, stu.username)}
                          aria-label={`حذف ${stu.username}`}
                          className="min-h-[44px] px-3 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 font-bold text-sm flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                          <span>حذف</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Tab 2: Subscription Requests Notifications */}
        {activeTab === 'requests' && (
          <section className="rafiqi-card p-6 space-y-4">
            <h2 className="text-xl font-extrabold text-[#0F1B4C]">
              إشعارات طلبات الاشتراك الواردة
            </h2>
            {(data?.subscriptionRequests || []).length === 0 ? (
              <p className="py-8 text-center text-[#0F1B4C]/65">
                لا توجد طلبات اشتراك جديدة حتى الآن. عندما يضغط أي زائر على
                «اشترك عبر واتساب» سيصلك إشعار هنا فوراً.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {data?.subscriptionRequests.map((reqItem) => (
                  <div
                    key={reqItem.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-extrabold text-base text-[#0F1B4C]">
                        طلب {reqItem.planName} ({reqItem.priceLabel})
                      </p>
                      <p className="text-sm text-[#0F1B4C]/70 tabular-nums mt-0.5">
                        {reqItem.studentName} · {reqItem.contactInfo} ·{' '}
                        {new Date(reqItem.createdAt).toLocaleString('ar-EG')}
                      </p>
                    </div>
                    {reqItem.status === 'pending' ? (
                      <button
                        type="button"
                        onClick={() => handleMarkRequestHandled(reqItem.id)}
                        className="min-h-[44px] px-4 rounded-xl rafiqi-btn-primary font-bold text-sm cursor-pointer"
                      >
                        تأكيد المعالجة
                      </button>
                    ) : (
                      <span className="text-sm font-bold text-emerald-700">
                        تمت المعالجة
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Tab 3: Send Renewal Notifications */}
        {activeTab === 'notifications' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rafiqi-card p-6 space-y-4">
              <h2 className="text-xl font-extrabold text-[#0F1B4C]">
                إرسال إشعار للطلاب بتجديد الاشتراك
              </h2>
              <form onSubmit={handleSendNotif} className="space-y-4">
                <div>
                  <label
                    htmlFor="notif-target"
                    className="block text-sm font-bold text-[#0F1B4C] mb-1.5"
                  >
                    المستلم
                  </label>
                  <select
                    id="notif-target"
                    value={notifTarget}
                    onChange={(e) => setNotifTarget(e.target.value)}
                    className="w-full min-h-[50px] px-4 rounded-xl border border-slate-200 bg-slate-50 font-bold text-[#0F1B4C]"
                  >
                    <option value="all">جميع الطلاب</option>
                    {(data?.students || []).map((s) => (
                      <option key={s.id} value={s.username}>
                        الطالب: {s.username} ({s.email})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="notif-title"
                    className="block text-sm font-bold text-[#0F1B4C] mb-1.5"
                  >
                    عنوان الإشعار
                  </label>
                  <input
                    id="notif-title"
                    type="text"
                    required
                    value={notifTitle}
                    onChange={(e) => setNotifTitle(e.target.value)}
                    className="w-full min-h-[50px] px-4 rounded-xl border border-slate-200 bg-slate-50 text-[#0F1B4C]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="notif-msg"
                    className="block text-sm font-bold text-[#0F1B4C] mb-1.5"
                  >
                    نص الرسالة
                  </label>
                  <textarea
                    id="notif-msg"
                    rows={3}
                    required
                    value={notifMsg}
                    onChange={(e) => setNotifMsg(e.target.value)}
                    className="w-full p-4 rounded-xl border border-slate-200 bg-slate-50 text-[#0F1B4C]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={sendingNotif}
                  className="w-full min-h-[52px] rounded-xl rafiqi-btn-gold font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-5 h-5" />
                  <span>{sendingNotif ? 'جاري الإرسال...' : 'إرسال الإشعار'}</span>
                </button>
              </form>
            </section>

            <section className="rafiqi-card p-6 space-y-4">
              <h2 className="text-xl font-extrabold text-[#0F1B4C]">
                سجل الإشعارات المرسلة
              </h2>
              {(data?.notifications || []).length === 0 ? (
                <p className="py-6 text-[#0F1B4C]/65">
                  لم يتم إرسال إشعارات بعد.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
                  {data?.notifications.map((n) => (
                    <div key={n.id} className="py-3">
                      <p className="font-bold text-base text-[#0F1B4C]">
                        {n.title}{' '}
                        <span className="text-xs font-bold text-[#7C3AED]">
                          ({n.target === 'all' ? 'للجميع' : n.target})
                        </span>
                      </p>
                      <p className="text-sm text-[#0F1B4C]/80 mt-0.5">
                        {n.message}
                      </p>
                      <p className="text-xs text-[#0F1B4C]/55 mt-1 tabular-nums">
                        {new Date(n.createdAt).toLocaleString('ar-EG')}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* Tab 4: Owner Settings & Deputy Management */}
        {activeTab === 'settings' && data?.role === 'owner' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rafiqi-card p-6 space-y-4">
              <h2 className="text-xl font-extrabold text-[#0F1B4C]">
                إعدادات المالك (تغيير اسم المستخدم وكلمة المرور)
              </h2>
              <form onSubmit={handleUpdateOwnerCreds} className="space-y-4">
                <input
                  type="password"
                  dir="ltr"
                  required
                  value={currentPass}
                  onChange={(e) => setCurrentPass(e.target.value)}
                  placeholder="كلمة المرور الحالية *"
                  className="w-full min-h-[50px] px-4 rounded-xl border border-slate-200 bg-slate-50 text-left"
                />
                <input
                  type="text"
                  value={newOwnerUser}
                  onChange={(e) => setNewOwnerUser(e.target.value)}
                  placeholder="اسم المستخدم الجديد (اختياري)"
                  className="w-full min-h-[50px] px-4 rounded-xl border border-slate-200 bg-slate-50"
                />
                <input
                  type="password"
                  dir="ltr"
                  value={newOwnerPass}
                  onChange={(e) => setNewOwnerPass(e.target.value)}
                  placeholder="كلمة المرور الجديدة (6+ أحرف، اختياري)"
                  className="w-full min-h-[50px] px-4 rounded-xl border border-slate-200 bg-slate-50 text-left"
                />
                <button
                  type="submit"
                  className="w-full min-h-[52px] rounded-xl rafiqi-btn-primary font-extrabold text-base cursor-pointer"
                >
                  حفظ تحديثات المالك
                </button>
              </form>
            </section>

            <section className="rafiqi-card p-6 space-y-4">
              <h2 className="text-xl font-extrabold text-[#0F1B4C]">
                إضافة نائب للمالك (لإدارة الموقع عند غيابك)
              </h2>
              <form onSubmit={handleAddDeputy} className="space-y-3">
                <input
                  type="text"
                  required
                  value={deputyUser}
                  onChange={(e) => setDeputyUser(e.target.value)}
                  placeholder="اسم مستخدم النائب"
                  className="w-full min-h-[50px] px-4 rounded-xl border border-slate-200 bg-slate-50"
                />
                <input
                  type="password"
                  dir="ltr"
                  required
                  value={deputyPass}
                  onChange={(e) => setDeputyPass(e.target.value)}
                  placeholder="كلمة مرور النائب (6+ أحرف)"
                  className="w-full min-h-[50px] px-4 rounded-xl border border-slate-200 bg-slate-50 text-left"
                />
                <button
                  type="submit"
                  className="w-full min-h-[52px] rounded-xl rafiqi-btn-gold font-extrabold text-base cursor-pointer"
                >
                  إضافة النائب
                </button>
              </form>

              <div className="pt-4 border-t border-slate-100">
                <h3 className="text-sm font-extrabold text-[#0F1B4C]/70 mb-2">
                  النواب المسجلون:
                </h3>
                {data.deputies.length === 0 ? (
                  <p className="text-sm text-[#0F1B4C]/60">
                    لا يوجد نواب مضافون حالياً.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {data.deputies.map((dep) => (
                      <div
                        key={dep.id}
                        className="py-2.5 flex items-center justify-between"
                      >
                        <div>
                          <p className="font-bold text-[#0F1B4C]">
                            {dep.username}
                          </p>
                          <p className="text-xs text-[#0F1B4C]/55 tabular-nums">
                            أضيف بتاريخ{' '}
                            {new Date(dep.createdAt).toLocaleDateString('ar-EG')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveDeputy(dep.id)}
                          className="min-h-[40px] px-3 rounded-xl bg-red-50 text-red-700 font-bold text-xs cursor-pointer"
                        >
                          إزالة
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {/* Tab 5: Site Database SQL (Owner Only) */}
        {activeTab === 'sql' && data?.role === 'owner' && (
          <section className="rafiqi-card p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Database className="w-6 h-6 text-[#1E2BD6]" />
                  <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F1B4C]">
                    قاعدة بيانات الموقع - SQL
                  </h2>
                </div>
                <p className="text-sm sm:text-base text-[#0F1B4C]/75">
                  هيكل الجداول الكامل للموقع (المستخدمين، الرفيق، المحادثات،
                  الرسائل، وجلسات المذاكرة) — يظهر للمالك فقط.
                </p>
              </div>

              <button
                type="button"
                onClick={handleCopySql}
                className="min-h-[48px] px-5 rounded-xl rafiqi-btn-gold font-extrabold text-base flex items-center justify-center gap-2 shrink-0 shadow-sm cursor-pointer"
              >
                {sqlCopied ? (
                  <>
                    <Check className="w-5 h-5 text-emerald-700" />
                    <span>تم النسخ!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-5 h-5" />
                    <span>نسخ الكود</span>
                  </>
                )}
              </button>
            </div>

            <div
              dir="ltr"
              className="rounded-2xl bg-[#0F1B4C] text-slate-100 border border-[#1E2BD6]/40 shadow-inner overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-[#0A1336] border-b border-white/10 flex items-center justify-between text-xs font-bold text-[#AED6F1]">
                <span>rafiqi_schema.sql</span>
                <span>PostgreSQL / Supabase</span>
              </div>
              <pre className="p-4 sm:p-5 text-xs sm:text-sm leading-relaxed overflow-x-auto font-mono select-all">
                <code>{SITE_DATABASE_SQL}</code>
              </pre>
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
