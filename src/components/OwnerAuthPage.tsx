import React, { useEffect, useState } from 'react';
import {
  Crown,
  Lock,
  User,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import {
  getOwnerStatus,
  loginOwnerOrDeputy,
  setupOwner,
} from '../services/apiService';
import { RAFIQI_LOGO_URL } from '../services/supabaseService';

interface OwnerAuthPageProps {
  onBackToLanding: () => void;
  onAuthenticated: (auth: {
    token: string;
    role: 'owner' | 'deputy';
    username: string;
  }) => void;
}

export const OwnerAuthPage: React.FC<OwnerAuthPageProps> = ({
  onBackToLanding,
  onAuthenticated,
}) => {
  const [checking, setChecking] = useState(true);
  const [initialized, setInitialized] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    getOwnerStatus()
      .then((res) => {
        if (active) setInitialized(res.initialized);
      })
      .catch(() => {
        if (active) setInitialized(true);
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!username.trim() || !password) {
      setErrorMsg('يرجى إدخال اسم المستخدم وكلمة المرور.');
      return;
    }

    if (!initialized && password !== confirmPassword) {
      setErrorMsg('كلمتا المرور غير متطابقتين.');
      return;
    }

    setLoading(true);
    try {
      if (!initialized) {
        const res = await setupOwner({
          username: username.trim(),
          password,
          confirmPassword,
        });
        onAuthenticated(res);
      } else {
        const res = await loginOwnerOrDeputy({
          username: username.trim(),
          password,
        });
        onAuthenticated(res);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تسجيل الدخول، حاول مرة أخرى.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md rafiqi-card p-6 sm:p-8 border border-white/80">
        <div className="flex items-center justify-between mb-4">
          <button
            type="button"
            onClick={onBackToLanding}
            className="min-h-[44px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F1B4C] font-bold text-sm flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>الرئيسية</span>
          </button>
          <span className="text-sm font-extrabold text-[#7C3AED] flex items-center gap-1">
            <Crown className="w-4 h-4 text-[#FFC107]" />
            <span>إدارة المنصة</span>
          </span>
        </div>

        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-24 h-24 rounded-3xl overflow-hidden bg-white shadow-md border border-[#AED6F1]/60 mb-3">
            <img
              src={RAFIQI_LOGO_URL}
              alt="شعار رفيقي"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F1B4C]">
            {initialized ? 'دخول المالك أو النائب' : 'إعداد حساب المالك'}
          </h1>
          <p className="text-sm sm:text-base text-[#0F1B4C]/75 mt-1">
            {initialized
              ? 'أدخل اسم المستخدم وكلمة المرور لإدارة منصة رفيقي'
              : 'أول دخول للمالك: أنشئ اسم المستخدم وكلمة المرور الخاصة بك'}
          </p>
        </div>

        {checking ? (
          <div className="py-10 flex items-center justify-center gap-2 text-[#0F1B4C]/70">
            <Loader2 className="w-5 h-5 animate-spin text-[#1E2BD6]" />
            <span>جاري التحقق...</span>
          </div>
        ) : (
          <>
            {errorMsg && (
              <div className="mb-4 p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm font-medium flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="owner-username"
                  className="block text-sm font-bold text-[#0F1B4C] mb-1.5"
                >
                  اسم المستخدم
                </label>
                <div className="relative">
                  <User className="w-5 h-5 text-[#1E2BD6]/70 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="owner-username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="اسم المستخدم"
                    className="w-full min-h-[52px] pr-11 pl-4 rounded-2xl border border-slate-200 bg-slate-50/70 text-[#0F1B4C] text-base focus:outline-none focus:ring-2 focus:ring-[#1E2BD6] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="owner-password"
                  className="block text-sm font-bold text-[#0F1B4C] mb-1.5"
                >
                  كلمة المرور
                </label>
                <div className="relative">
                  <Lock className="w-5 h-5 text-[#1E2BD6]/70 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="owner-password"
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[52px] pr-11 pl-12 rounded-2xl border border-slate-200 bg-slate-50/70 text-[#0F1B4C] text-base text-left focus:outline-none focus:ring-2 focus:ring-[#1E2BD6] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    aria-label={showPassword ? 'إخفاء' : 'إظهار'}
                    className="absolute left-2 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#0F1B4C]/60 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-5 h-5" />
                    ) : (
                      <Eye className="w-5 h-5" />
                    )}
                  </button>
                </div>
              </div>

              {!initialized && (
                <div>
                  <label
                    htmlFor="owner-confirm"
                    className="block text-sm font-bold text-[#0F1B4C] mb-1.5"
                  >
                    تأكيد كلمة المرور
                  </label>
                  <div className="relative">
                    <Lock className="w-5 h-5 text-[#7C3AED]/70 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="owner-confirm"
                      type={showPassword ? 'text' : 'password'}
                      dir="ltr"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full min-h-[52px] pr-11 pl-4 rounded-2xl border border-slate-200 bg-slate-50/70 text-[#0F1B4C] text-base text-left focus:outline-none focus:ring-2 focus:ring-[#7C3AED] focus:bg-white"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[56px] rounded-2xl rafiqi-btn-gold font-extrabold text-lg flex items-center justify-center gap-2 shadow-md disabled:opacity-60 cursor-pointer"
              >
                <span>
                  {loading
                    ? 'جاري التحقق...'
                    : initialized
                    ? 'دخول إلى لوحة الإدارة'
                    : 'حفظ بيانات المالك والدخول'}
                </span>
                {!loading && <ArrowLeft className="w-5 h-5" />}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
