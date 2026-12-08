import React, { useEffect, useRef, useState } from 'react';
import {
  Clock,
  Award,
  Mic,
  Square,
  Send,
  Loader2,
  AlertCircle,
  Check,
  Crown,
  Sparkles,
  Printer,
  HeartHandshake,
} from 'lucide-react';
import { RAFIQI_LOGO_URL } from '../services/supabaseService';
import {
  fetchPublicParentPortal,
  sendParentEncouragement,
} from '../services/apiService';
import { useActionFeedback } from '../hooks/useActionFeedback';
import type { ParentPortalReport } from '../types';

interface ParentPortalPageProps {
  code: string;
  onExitPortal: () => void;
}

export const ParentPortalPage: React.FC<ParentPortalPageProps> = ({
  code,
  onExitPortal,
}) => {
  const [report, setReport] = useState<ParentPortalReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [parentName, setParentName] = useState('ولي الأمر');
  const [message, setMessage] = useState('');
  const [recording, setRecording] = useState(false);
  const [audioBase64, setAudioBase64] = useState<string | null>(null);
  const [audioMime, setAudioMime] = useState<string | null>(null);
  const [sentSuccess, setSentSuccess] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const { getState, classForState, runAction } = useActionFeedback(1500);

  const loadReport = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetchPublicParentPortal(code);
      setReport(res.report);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تحميل بوابة ولي الأمر.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  const handleToggleRecord = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          const resStr = String(reader.result || '');
          const b64 = resStr.includes(',') ? resStr.split(',')[1] : resStr;
          setAudioBase64(b64);
          setAudioMime(blob.type || 'audio/webm');
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = mr;
      mr.start();
      setRecording(true);
    } catch {
      setErrorMsg('تعذر الوصول للميكروفون، يمكنك كتابة رسالة نصية بدلاً من ذلك.');
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSentSuccess('');

    await runAction(
      'send-encourage',
      async () => {
        const res = await sendParentEncouragement(code, {
          parentName: parentName.trim() || 'ولي الأمر',
          message: message.trim(),
          audioBase64,
          mimeType: audioMime,
        });
        setReport((prev) =>
          prev
            ? {
                ...prev,
                encouragements: [res.encouragement, ...prev.encouragements],
              }
            : prev
        );
        setMessage('');
        setAudioBase64(null);
        setAudioMime(null);
        setSentSuccess('تم إرسال رسالتك التشجيعية إلى حساب ابنك بنجاح!');
        return res;
      },
      (err) => {
        setErrorMsg(
          err instanceof Error ? err.message : 'تعذر إرسال الرسالة حالياً.'
        );
      }
    );
  };

  const sendState = getState('send-encourage');
  const maxDayMins = report
    ? Math.max(30, ...report.weeklyDays.map((d) => d.minutes))
    : 30;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Bar with Logo */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#1A1B4A]/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src={RAFIQI_LOGO_URL}
              alt="شعار منصة رفيقي"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-2xl object-cover shadow-sm"
            />
            <div>
              <span className="font-extrabold text-lg text-[#1A1B4A] block leading-tight">
                عائلة رفيقي — بوابة ولي الأمر
              </span>
              <span className="text-xs font-bold text-[#8B3DFF]">
                متابعة الإنجاز الدراسي والتشجيع
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onExitPortal}
            className="min-h-[44px] px-4 rounded-2xl bg-[#DCE8FF] text-[#1A1B4A] font-extrabold text-sm cursor-pointer"
          >
            فتح المنصة الرئيسية
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {loading ? (
          <section className="rafiqi-card p-12 text-center space-y-3">
            <Loader2 className="w-10 h-10 text-[#1E2AD3] animate-spin mx-auto" />
            <p className="text-lg font-extrabold text-[#1A1B4A]">
              جاري تحميل تقرير الإنجاز الدراسي...
            </p>
          </section>
        ) : errorMsg && !report ? (
          <section className="rafiqi-card p-10 text-center space-y-4">
            <AlertCircle className="w-12 h-12 text-[#1E2AD3] mx-auto" />
            <h1 className="text-xl font-extrabold text-[#1A1B4A]">{errorMsg}</h1>
            <button
              type="button"
              onClick={onExitPortal}
              className="min-h-[48px] px-6 rounded-2xl rafiqi-btn-primary font-extrabold cursor-pointer"
            >
              العودة للصفحة الرئيسية
            </button>
          </section>
        ) : (
          report && (
            <>
              {/* Hero Summary */}
              <section className="rafiqi-card p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="rafiqi-icon-box w-14 h-14 bg-[#FFC400] text-[#1A1B4A]">
                    <HeartHandshake className="w-7 h-7" />
                  </div>
                  <div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1A1B4A]">
                      تقرير متابعة الطالب: {report.studentName}
                    </h1>
                    <p className="text-base text-[#1A1B4A]/75 mt-1">
                      متابعة فورية لأوقات المذاكرة، الدرجات، وتنبيهات التميز الأسبوعية.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 shrink-0 tabular-nums">
                  <div className="px-4 py-3 rounded-2xl bg-[#DCE8FF] text-center">
                    <p className="text-xs font-bold text-[#1E2AD3]">اليوم</p>
                    <p className="text-xl font-extrabold text-[#1A1B4A]">
                      {report.todayMinutes} د
                    </p>
                  </div>
                  <div className="px-4 py-3 rounded-2xl bg-[#FFC400] text-center">
                    <p className="text-xs font-bold text-[#1A1B4A]">الأسبوع</p>
                    <p className="text-xl font-extrabold text-[#1A1B4A]">
                      {report.weeklyTotalMinutes} د
                    </p>
                  </div>
                </div>
              </section>

              {errorMsg && (
                <div className="p-4 rounded-2xl bg-[#FFC400]/20 border border-[#FFC400] text-[#1A1B4A] font-bold text-sm">
                  {errorMsg}
                </div>
              )}
              {sentSuccess && (
                <div className="p-4 rounded-2xl bg-[#DCE8FF] border border-[#1E2AD3]/30 text-[#1E2AD3] font-bold text-sm">
                  {sentSuccess}
                </div>
              )}

              {/* Friday Visual Weekly Report Card */}
              <section className="rafiqi-card p-6 sm:p-8 bg-[#1E2AD3] text-white space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="rafiqi-icon-box bg-[#FFC400] text-[#1A1B4A]">
                      <Crown className="w-6 h-6" />
                    </div>
                    <div>
                      <span className="text-xs font-extrabold text-[#FFC400]">
                        تقرير الجمعة الأسبوعي المصور
                      </span>
                      <h2 className="text-xl sm:text-2xl font-extrabold">
                        {report.fridaySummary.headline}
                      </h2>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="min-h-[44px] px-4 rounded-2xl rafiqi-btn-gold font-extrabold text-sm flex items-center gap-2 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>طباعة / حفظ التقرير</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
                  <div className="p-4 rounded-2xl bg-white text-[#1A1B4A]">
                    <p className="text-xs font-bold text-[#1A1B4A]/70">
                      مجموع دقائق المذاكرة
                    </p>
                    <p className="text-2xl font-extrabold text-[#1E2AD3] mt-1">
                      {report.fridaySummary.totalMinutes} دقيقة
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-white text-[#1A1B4A]">
                    <p className="text-xs font-bold text-[#1A1B4A]/70">
                      متوسط درجات الاختبارات
                    </p>
                    <p className="text-2xl font-extrabold text-[#8B3DFF] mt-1">
                      {report.fridaySummary.averageScorePercent}%
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#FFC400] text-[#1A1B4A]">
                    <p className="text-xs font-bold">وسام الأسبوع</p>
                    <p className="text-base font-extrabold mt-1">
                      {report.fridaySummary.badgeText}
                    </p>
                  </div>
                </div>

                {/* Visual Weekly Bar Chart */}
                <div className="p-5 rounded-3xl bg-white/10 space-y-3">
                  <p className="text-sm font-extrabold text-[#FFC400]">
                    توزيع دقائق المذاكرة خلال أيام الأسبوع:
                  </p>
                  <div className="grid grid-cols-7 gap-2 items-end h-32 pt-4">
                    {report.weeklyDays.map((day) => {
                      const heightPct = Math.max(
                        12,
                        Math.round((day.minutes / maxDayMins) * 100)
                      );
                      return (
                        <div
                          key={day.date}
                          className="flex flex-col items-center justify-end gap-1.5 h-full"
                        >
                          <span className="text-xs font-bold tabular-nums text-[#FFC400]">
                            {day.minutes}د
                          </span>
                          <div
                            className="w-full max-w-[36px] rounded-t-xl bg-[#FFC400]"
                            style={{ height: `${heightPct}%` }}
                          />
                          <span className="text-xs font-bold text-white/90">
                            {day.dayLabel}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Excellence Alerts & Grades */}
                <section className="rafiqi-card p-6 space-y-5">
                  <div className="flex items-center gap-3">
                    <div className="rafiqi-icon-box bg-[#8B3DFF] text-white">
                      <Sparkles className="w-6 h-6 text-[#FFC400]" />
                    </div>
                    <div>
                      <h2 className="text-xl font-extrabold text-[#1A1B4A]">
                        تنبيهات التميز والدرجات
                      </h2>
                      <p className="text-xs sm:text-sm text-[#1A1B4A]/70">
                        أحدث إنجازات ابنك ودرجاته في الاختبارات.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {report.excellenceAlerts.map((alert, i) => (
                      <div
                        key={i}
                        className="p-3.5 rounded-2xl bg-[#FFC400]/20 border border-[#FFC400] text-sm font-extrabold text-[#1A1B4A]"
                      >
                        {alert}
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2 pt-2">
                    <h3 className="text-sm font-extrabold text-[#1E2AD3] flex items-center gap-1.5">
                      <Award className="w-4 h-4" />
                      <span>درجات الاختبارات الأخيرة</span>
                    </h3>
                    {report.quizzes.length === 0 ? (
                      <p className="text-sm text-[#1A1B4A]/65">
                        لا توجد اختبارات مسجلة حتى الآن.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {report.quizzes.map((q, idx) => (
                          <div
                            key={idx}
                            className="p-3.5 rounded-2xl bg-[#DCE8FF]/45 flex items-center justify-between text-sm font-bold text-[#1A1B4A]"
                          >
                            <span className="truncate">{q.lessonTitle}</span>
                            <span className="px-3 py-1 rounded-xl bg-white text-[#1E2AD3] tabular-nums shrink-0">
                              {q.score} / {q.totalQuestions}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>

                {/* Parent Voice & Text Encouragement Form */}
                <section className="rafiqi-card p-6 space-y-5">
                  <div className="flex items-center gap-3">
                    <div className="rafiqi-icon-box bg-[#1E2AD3] text-white">
                      <Clock className="w-6 h-6 text-[#FFC400]" />
                    </div>
                    <div>
                      <h2 className="text-xl font-extrabold text-[#1A1B4A]">
                        أرسل رسالة تشجيعية لابنك
                      </h2>
                      <p className="text-xs sm:text-sm text-[#1A1B4A]/70">
                        اكتب رسالة أو سجّل صوتك ليسمعها الطالب داخل تطبيق رفيقي.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleSend} className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="block text-sm font-extrabold text-[#1A1B4A]">
                        اسمك (مثال: والدك / والدتك)
                      </label>
                      <input
                        type="text"
                        value={parentName}
                        onChange={(e) => setParentName(e.target.value)}
                        className="w-full min-h-[48px] px-4 rounded-2xl border border-[#1A1B4A]/15 bg-[#DCE8FF]/40 font-bold text-[#1A1B4A]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-sm font-extrabold text-[#1A1B4A]">
                        رسالة التشجيع
                      </label>
                      <textarea
                        rows={3}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="فخور بك يا بطل، واصل مجهودك اليوم!"
                        className="w-full p-4 rounded-2xl border border-[#1A1B4A]/15 bg-[#DCE8FF]/40 text-[#1A1B4A]"
                      />
                    </div>

                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => void handleToggleRecord()}
                        className={`min-h-[48px] px-5 rounded-2xl font-extrabold text-sm flex items-center gap-2 cursor-pointer ${
                          recording ? 'rafiqi-btn-gold' : 'rafiqi-btn-violet'
                        }`}
                      >
                        {recording ? (
                          <>
                            <Square className="w-4 h-4 fill-current" />
                            <span>إيقاف التسجيل</span>
                          </>
                        ) : (
                          <>
                            <Mic className="w-4 h-4 text-[#FFC400]" />
                            <span>
                              {audioBase64
                                ? 'تم تسجيل الصوت ✓ (أعد التسجيل)'
                                : 'تسجيل رسالة صوتية'}
                            </span>
                          </>
                        )}
                      </button>

                      <button
                        type="submit"
                        disabled={sendState === 'loading'}
                        className={`min-h-[48px] flex-1 px-5 rounded-2xl rafiqi-btn-primary font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer ${classForState(
                          sendState
                        )}`}
                      >
                        {sendState === 'loading' ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : sendState === 'success' ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <Send className="w-4 h-4 text-[#FFC400]" />
                        )}
                        <span>إرسال لابنك الآن</span>
                      </button>
                    </div>
                  </form>
                </section>
              </div>
            </>
          )
        )}
      </main>
    </div>
  );
};
