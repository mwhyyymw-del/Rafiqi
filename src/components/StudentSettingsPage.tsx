import React, { useState } from 'react';
import {
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Bell,
} from 'lucide-react';
import { changeStudentPassword } from '../services/apiService';
import type {
  StudentDirectoryEntry,
  StudentNotification,
  StudentProfile,
} from '../types';

interface StudentSettingsPageProps {
  profile: StudentProfile;
  studentMeta: StudentDirectoryEntry | null;
  notifications: StudentNotification[];
}

export const StudentSettingsPage: React.FC<StudentSettingsPageProps> = ({
  profile,
  studentMeta,
  notifications,
}) => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (newPassword.length < 6) {
      setErrorMsg('يجب أن تتكون كلمة المرور الجديدة من 6 أحرف على الأقل.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('كلمتا المرور غير متطابقتين.');
      return;
    }

    setSaving(true);
    try {
      await changeStudentPassword({ newPassword, confirmPassword });
      setNewPassword('');
      setConfirmPassword('');
      setSuccessMsg('تم تحديث كلمة المرور بنجاح!');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'تعذر تحديث كلمة المرور، حاول مرة أخرى.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      <section className="rafiqi-card p-6">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1A1B4A]">
          إعدادات الطالب
        </h1>
        <p className="text-base text-[#1A1B4A]/75 mt-1">
          يمكنك تغيير كلمة المرور الخاصة بحسابك ومتابعة حالة اشتراكك بخصوصية تامة
        </p>

        <div className="mt-4 pt-4 border-t border-[#DCE8FF] flex flex-wrap items-center gap-4 text-sm font-bold text-[#1A1B4A]/80">
          <span>الاسم: {profile.fullName}</span>
          <span aria-hidden="true">·</span>
          <span>البريد: {profile.email}</span>
          {studentMeta && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#1E2AD3]">
                الحالة: {studentMeta.planName}
              </span>
            </>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rafiqi-card p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="rafiqi-icon-box bg-[#1E2AD3] text-white">
              <Lock className="w-6 h-6 text-[#FFC400]" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-[#1A1B4A]">
                تغيير كلمة المرور
              </h2>
              <p className="text-sm text-[#1A1B4A]/70">
                حدّث كلمة مرور حسابك الخاص
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="mb-4 p-3.5 rounded-2xl bg-[#8B3DFF]/10 border border-[#8B3DFF]/30 text-[#1A1B4A] text-sm font-bold flex items-center gap-2">
              <AlertCircle className="w-5 h-5 shrink-0 text-[#8B3DFF]" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="mb-4 p-3.5 rounded-2xl bg-[#DCE8FF] border border-[#1E2AD3]/30 text-[#1A1B4A] text-sm font-bold flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 shrink-0 text-[#1E2AD3]" />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handlePasswordChange} className="space-y-4">
            <div>
              <label
                htmlFor="student-new-pass"
                className="block text-sm font-bold text-[#1A1B4A] mb-1.5"
              >
                كلمة المرور الجديدة
              </label>
              <div className="relative">
                <input
                  id="student-new-pass"
                  type={showPass ? 'text' : 'password'}
                  dir="ltr"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[52px] px-4 pl-12 rounded-2xl border border-[#DCE8FF] bg-[#DCE8FF]/30 text-[#1A1B4A] text-base text-left focus:outline-none focus:ring-2 focus:ring-[#1E2AD3] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((p) => !p)}
                  aria-label={showPass ? 'إخفاء' : 'إظهار'}
                  className="absolute left-2 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#1A1B4A]/60 cursor-pointer"
                >
                  {showPass ? (
                    <EyeOff className="w-5 h-5" />
                  ) : (
                    <Eye className="w-5 h-5" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="student-confirm-pass"
                className="block text-sm font-bold text-[#1A1B4A] mb-1.5"
              >
                تأكيد كلمة المرور الجديدة
              </label>
              <input
                id="student-confirm-pass"
                type={showPass ? 'text' : 'password'}
                dir="ltr"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full min-h-[52px] px-4 rounded-2xl border border-[#DCE8FF] bg-[#DCE8FF]/30 text-[#1A1B4A] text-base text-left focus:outline-none focus:ring-2 focus:ring-[#1E2AD3] focus:bg-white"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[54px] rounded-2xl rafiqi-btn-gold font-extrabold text-base shadow-sm disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'جاري التحديث...' : 'حفظ كلمة المرور الجديدة'}
            </button>
          </form>
        </section>

        <section className="space-y-6">
          <div className="rafiqi-card p-6 bg-[#1E2AD3] text-white">
            <div className="flex items-start gap-3">
              <div className="rafiqi-icon-box bg-[#FFC400] text-[#1A1B4A]">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold">ضمان الخصوصية التامة</h2>
                <p className="text-white/90 text-sm sm:text-base mt-1 leading-relaxed">
                  جميع محادثاتك مع بوتي، دروسك المضافة، ملفاتك، ونتائج اختباراتك
                  خاصة بك وحدك ولا يطلع عليها أي طالب آخر أو إدارة المنصة.
                </p>
              </div>
            </div>
          </div>

          <div className="rafiqi-card p-6">
            <div className="flex items-center gap-3 mb-3">
              <div className="rafiqi-icon-box bg-[#8B3DFF] text-white">
                <Bell className="w-5 h-5 text-[#FFC400]" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-[#1A1B4A]">
                  إشعارات الاشتراك من الإدارة
                </h2>
                <p className="text-xs text-[#1A1B4A]/70">آخر التنبيهات الموجهة لحسابك</p>
              </div>
            </div>

            {notifications.length === 0 ? (
              <p className="text-sm sm:text-base text-[#1A1B4A]/65 py-3">
                لا توجد إشعارات جديدة حالياً.
              </p>
            ) : (
              <div className="divide-y divide-[#DCE8FF]">
                {notifications.map((note) => (
                  <div key={note.id} className="py-3">
                    <p className="font-bold text-base text-[#1A1B4A]">
                      {note.title}
                    </p>
                    <p className="text-sm text-[#1A1B4A]/80 mt-0.5">
                      {note.message}
                    </p>
                    <p className="text-xs text-[#1A1B4A]/55 mt-1 tabular-nums">
                      {new Date(note.createdAt).toLocaleDateString('ar-EG')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
