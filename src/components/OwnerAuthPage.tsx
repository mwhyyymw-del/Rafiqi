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
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#1A1B4A]/10 shadow-sm">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src={RAFIQI_LOGO_URL}
              alt="شعار رفيقي"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-xl object-cover border border-[#DCE8FF]"
            />
            <span className="text-xl font-extrabold text-[#1A1B4A]">
              رفيقي - Rafiqi
            </span>
          </div>
          <button
            type="button"
            onClick={onBackToLanding}
            className="min-h-[44px] px-4 rounded-xl bg-[#DCE8FF] hover:bg-[#1E2AD3] text-[#1A1B4A] hover:text-white font-bold text-sm flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>الرئيسية</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md rafiqi-card p-6 sm:p-8">
          <div className="flex items-center justify-between mb-4">
            <span className="text-sm font-extrabold text-[#8B3DFF] flex items-center gap-1.5">
              <Crown className="w-4 h-4 text-[#FFC400]" />
              <span>إدارة المنصة</span>
            </span>
          </div>

          <div className="flex flex-col items-center text-center mb-6">
            <div className="w-24 h-24 rounded-3xl overflow-hidden bg-white shadow-md border border-[#DCE8FF] mb-3">
              <img
                src={RAFIQI_LOGO_URL}
                alt="شعار رفيقي"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1A1B4A]">
              {initialized ? 'دخول المالك أو النائب' : 'إعداد حساب المالك'}
            </h1>
            <p className="text-sm sm:text-base text-[#1A1B4A]/75 mt-1">
              {initialized
                ? 'أدخل اسم المستخدم وكلمة المرور لإدارة منصة رفيقي'
                : 'أول دخول للمالك: أنشئ اسم المستخدم وكلمة المرور الخاصة بك'}
            </p>
          </div>

          {checking ? (
            <div className="py-10 flex items-center justify-center gap-2 text-[#1A1B4A]/70">
              <Loader2 className="w-5 h-5 animate-spin text-[#1E2AD3]" />
              <span>جاري التحقق...</span>
            </div>
          ) : (
            <>
              {errorMsg && (
                <div className="mb-4 p-3.5 rounded-2xl bg-[#8B3DFF]/10 border border-[#8B3DFF]/30 text-[#1A1B4A] text-sm font-bold flex items-start gap-2.5">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#8B3DFF]" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="owner-username"
                    className="block text-sm font-bold text-[#1A1B4A] mb-1.5"
                  >
                    اسم المستخدم
                  </label>
                  <div className="relative">
                    <User className="w-5 h-5 text-[#1E2AD3]/70 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="owner-username"
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="اسم المستخدم"
                      className="w-full min-h-[52px] pr-11 pl-4 rounded-2xl border border-[#DCE8FF] bg-[#DCE8FF]/30 text-[#1A1B4A] text-base focus:outline-none focus:ring-2 focus:ring-[#1E2AD3] focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="owner-password"
                    className="block text-sm font-bold text-[#1A1B4A] mb-1.5"
                  >
                    كلمة المرور
                  </label>
                  <div className="relative">
                    <Lock className="w-5 h-5 text-[#1E2AD3]/70 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="owner-password"
                      type={showPassword ? 'text' : 'password'}
                      dir="ltr"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full min-h-[52px] pr-11 pl-12 rounded-2xl border border-[#DCE8FF] bg-[#DCE8FF]/30 text-[#1A1B4A] text-base text-left focus:outline-none focus:ring-2 focus:ring-[#1E2AD3] focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      aria-label={showPassword ? 'إخفاء' : 'إظهار'}
                      className="absolute left-2 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#1A1B4A]/60 cursor-pointer"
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
                      className="block text-sm font-bold text-[#1A1B4A] mb-1.5"
                    >
                      تأكيد كلمة المرور
                    </label>
                    <div className="relative">
                      <Lock className="w-5 h-5 text-[#8B3DFF]/70 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="owner-confirm"
                        type={showPassword ? 'text' : 'password'}
                        dir="ltr"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full min-h-[52px] pr-11 pl-4 rounded-2xl border border-[#DCE8FF] bg-[#DCE8FF]/30 text-[#1A1B4A] text-base text-left focus:outline-none focus:ring-2 focus:ring-[#8B3DFF] focus:bg-white"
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
    </div>
  );
};
