import React, { useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
  Calendar,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
} from 'lucide-react';
import { RAFIQI_LOGO_URL } from '../services/supabaseService';
import {
  loginStudent,
  registerStudent,
  type StudentAuthResponse,
} from '../services/apiService';

interface AuthPageProps {
  initialMode?: 'login' | 'signup';
  onBackToLanding: () => void;
  onAuthenticated: (auth: StudentAuthResponse) => void;
}

const LAST_STUDENT_KEY = 'rafiqi_saved_student_identifier';

function isValidGmail(value: string): boolean {
  return /^[^\s@]+@gmail\.com$/i.test(value.trim());
}

async function storeDeviceCredential(id: string, password: string, name: string) {
  try {
    window.localStorage.setItem(LAST_STUDENT_KEY, id);
  } catch {
    // Ignore storage errors
  }

  try {
    const win = window as unknown as {
      PasswordCredential?: new (init: {
        id: string;
        password: string;
        name?: string;
      }) => Credential;
    };
    if (navigator.credentials && win.PasswordCredential) {
      const cred = new win.PasswordCredential({
        id,
        password,
        name,
      });
      await navigator.credentials.store(cred);
    }
  } catch {
    // Browser credential manager optional
  }
}

export const AuthPage: React.FC<AuthPageProps> = ({
  initialMode = 'login',
  onBackToLanding,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [username, setUsername] = useState('');
  const [gmail, setGmail] = useState('');
  const [age, setAge] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(LAST_STUDENT_KEY);
      if (saved) setIdentifier(saved);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (mode === 'login') {
      const cleanId = identifier.trim();
      if (!cleanId || !password) {
        setErrorMsg('يرجى إدخال اسم المستخدم أو الجيميل مع كلمة المرور.');
        return;
      }

      setLoading(true);
      try {
        const res = await loginStudent({
          identifier: cleanId,
          password,
        });
        await storeDeviceCredential(
          cleanId,
          password,
          res.student.username
        );
        onAuthenticated(res);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'تعذر تسجيل الدخول، تأكد من البيانات وحاول مرة أخرى.'
        );
      } finally {
        setLoading(false);
      }
      return;
    }

    const cleanUser = username.trim();
    const cleanGmail = gmail.trim().toLowerCase();
    const numAge = Number(age);

    if (!cleanUser || cleanUser.length < 2) {
      setErrorMsg('يرجى إدخال اسم مستخدم صحيح.');
      return;
    }
    if (!isValidGmail(cleanGmail)) {
      setErrorMsg(
        'يُقبل حساب الجيميل فقط! تأكد أن الحساب ينتهي بـ @gmail.com'
      );
      return;
    }
    if (!Number.isFinite(numAge) || numAge < 6 || numAge > 99) {
      setErrorMsg('يرجى إدخال عمر صحيح بين 6 و 99 سنة.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('كلمتا المرور غير متطابقتين.');
      return;
    }

    setLoading(true);
    try {
      const res = await registerStudent({
        username: cleanUser,
        gmail: cleanGmail,
        age: numAge,
        password,
        confirmPassword,
      });

      await storeDeviceCredential(cleanUser, password, cleanUser);
      onAuthenticated(res);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'تعذر إنشاء الحساب، حاول مرة أخرى.'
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
            <span className="text-sm font-extrabold text-[#1E2AD3]">
              بوابة الطالب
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
              رفيقي - Rafiqi
            </h1>
            <p className="text-sm sm:text-base text-[#1A1B4A]/75 mt-1">
              {mode === 'login'
                ? 'سجل دخولك باسم المستخدم أو الجيميل'
                : 'أنشئ حسابك بحساب الجيميل وادخل فوراً'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 p-1.5 bg-[#DCE8FF] rounded-2xl mb-5">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg('');
              }}
              className={`min-h-[48px] rounded-xl font-bold text-base transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'login'
                  ? 'bg-[#1E2AD3] text-white shadow-sm'
                  : 'text-[#1A1B4A]/80 hover:text-[#1A1B4A]'
              }`}
            >
              دخول الطالب
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setErrorMsg('');
              }}
              className={`min-h-[48px] rounded-xl font-bold text-base transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'signup'
                  ? 'bg-[#8B3DFF] text-white shadow-sm'
                  : 'text-[#1A1B4A]/80 hover:text-[#1A1B4A]'
              }`}
            >
              تسجيل جديد
            </button>
          </div>

          {errorMsg && (
            <div className="mb-4 p-3.5 rounded-2xl bg-[#8B3DFF]/10 border border-[#8B3DFF]/30 text-[#1A1B4A] text-sm font-bold flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#8B3DFF]" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'login' ? (
              <div>
                <label
                  htmlFor="login-identifier"
                  className="block text-sm font-bold text-[#1A1B4A] mb-1.5"
                >
                  اسم المستخدم أو الجيميل
                </label>
                <div className="relative">
                  <User className="w-5 h-5 text-[#1E2AD3]/70 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-identifier"
                    name="username"
                    type="text"
                    autoComplete="username"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="اسم المستخدم أو example@gmail.com"
                    className="w-full min-h-[52px] pr-11 pl-4 rounded-2xl border border-[#DCE8FF] bg-[#DCE8FF]/30 text-[#1A1B4A] text-base focus:outline-none focus:ring-2 focus:ring-[#1E2AD3] focus:bg-white"
                  />
                </div>
              </div>
            ) : (
              <>
                <div>
                  <label
                    htmlFor="signup-username"
                    className="block text-sm font-bold text-[#1A1B4A] mb-1.5"
                  >
                    اسم المستخدم *
                  </label>
                  <div className="relative">
                    <User className="w-5 h-5 text-[#1E2AD3]/70 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="signup-username"
                      name="username"
                      type="text"
                      autoComplete="username"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="مثال: ahmed_study"
                      className="w-full min-h-[52px] pr-11 pl-4 rounded-2xl border border-[#DCE8FF] bg-[#DCE8FF]/30 text-[#1A1B4A] text-base focus:outline-none focus:ring-2 focus:ring-[#8B3DFF] focus:bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="signup-gmail"
                      className="block text-sm font-bold text-[#1A1B4A] mb-1.5"
                    >
                      الجيميل (Gmail) *
                    </label>
                    <div className="relative">
                      <Mail className="w-5 h-5 text-[#1E2AD3]/70 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="signup-gmail"
                        name="email"
                        type="email"
                        dir="ltr"
                        autoComplete="email"
                        required
                        value={gmail}
                        onChange={(e) => setGmail(e.target.value)}
                        placeholder="name@gmail.com"
                        className="w-full min-h-[52px] pr-11 pl-3 rounded-2xl border border-[#DCE8FF] bg-[#DCE8FF]/30 text-[#1A1B4A] text-base text-left focus:outline-none focus:ring-2 focus:ring-[#8B3DFF] focus:bg-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="signup-age"
                      className="block text-sm font-bold text-[#1A1B4A] mb-1.5"
                    >
                      العمر *
                    </label>
                    <div className="relative">
                      <Calendar className="w-4 h-4 text-[#1E2AD3]/70 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="signup-age"
                        name="age"
                        type="number"
                        min={6}
                        max={99}
                        required
                        value={age}
                        onChange={(e) => setAge(e.target.value)}
                        placeholder="18"
                        className="w-full min-h-[52px] pr-9 pl-3 rounded-2xl border border-[#DCE8FF] bg-[#DCE8FF]/30 text-[#1A1B4A] text-base tabular-nums focus:outline-none focus:ring-2 focus:ring-[#8B3DFF] focus:bg-white"
                      />
                    </div>
                  </div>
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="auth-password"
                className="block text-sm font-bold text-[#1A1B4A] mb-1.5"
              >
                كلمة المرور *
              </label>
              <div className="relative">
                <Lock className="w-5 h-5 text-[#1E2AD3]/70 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete={
                    mode === 'login' ? 'current-password' : 'new-password'
                  }
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[52px] pr-11 pl-12 rounded-2xl border border-[#DCE8FF] bg-[#DCE8FF]/30 text-[#1A1B4A] text-base text-left focus:outline-none focus:ring-2 focus:ring-[#1E2AD3] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label={
                    showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'
                  }
                  className="absolute left-2 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#1A1B4A]/60 hover:text-[#1E2AD3] cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-5 h-5" />
                  ) : (
                    <Eye className="w-5 h-5" />
                  )}
                </button>
              </div>
            </div>

            {mode === 'signup' && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-sm font-bold text-[#1A1B4A] mb-1.5"
                >
                  تأكيد كلمة المرور *
                </label>
                <div className="relative">
                  <Lock className="w-5 h-5 text-[#8B3DFF]/70 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-confirm-password"
                    name="confirmPassword"
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete="new-password"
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
              className="w-full min-h-[56px] rounded-2xl rafiqi-btn-gold font-extrabold text-lg flex items-center justify-center gap-2 shadow-md mt-2 disabled:opacity-60 cursor-pointer"
            >
              <span>
                {loading
                  ? 'جاري التنفيذ...'
                  : mode === 'login'
                  ? 'دخول الطالب'
                  : 'إنشاء الحساب والدخول فوراً'}
              </span>
              {!loading && <ArrowLeft className="w-5 h-5" />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
