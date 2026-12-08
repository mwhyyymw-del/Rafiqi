import React, { useEffect, useState } from 'react';
import {
  Brain,
  AlertTriangle,
  Clock,
  Sparkles,
  Loader2,
  CheckCircle2,
  TrendingDown,
  Zap,
  Eye,
  EyeOff,
  AlertCircle,
} from 'lucide-react';
import { fetchStudentMemory, generateQuickReview } from '../services/apiService';
import type {
  Lesson,
  QuickReviewData,
  StudentMemoryData,
} from '../types';

interface MemoryPageProps {
  lessons: Lesson[];
  memory: StudentMemoryData | null;
  quickReviewLessonId?: string | null;
  onQuickReviewConsumed?: () => void;
  onMemoryUpdated: (memory: StudentMemoryData) => void;
}

export const MemoryPage: React.FC<MemoryPageProps> = ({
  lessons,
  memory,
  quickReviewLessonId = null,
  onQuickReviewConsumed,
  onMemoryUpdated,
}) => {
  const [loadingMemory, setLoadingMemory] = useState(false);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [quickReview, setQuickReview] = useState<QuickReviewData | null>(null);
  const [showCheckAnswer, setShowCheckAnswer] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    setLoadingMemory(true);
    fetchStudentMemory()
      .then((res) => {
        if (active) onMemoryUpdated(res.memory);
      })
      .catch(() => {
        // Use existing memory state gracefully
      })
      .finally(() => {
        if (active) setLoadingMemory(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStartQuickReview = async (
    lessonId?: string,
    lessonTitle?: string
  ) => {
    setReviewLoading(true);
    setErrorMsg('');
    setShowCheckAnswer(false);
    const matched = lessons.find((l) => l.id === lessonId);
    try {
      const res = await generateQuickReview({
        lessonId: matched?.id || lessonId,
        lessonTitle: matched?.title || lessonTitle || 'مراجعة سريعة',
        lessonContent: matched?.content || matched?.summary || '',
      });
      setQuickReview(res.review);
      onMemoryUpdated(res.memory);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تحضير المراجعة السريعة حالياً.'
      );
    } finally {
      setReviewLoading(false);
    }
  };

  useEffect(() => {
    if (quickReviewLessonId) {
      onQuickReviewConsumed?.();
      void handleStartQuickReview(quickReviewLessonId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickReviewLessonId]);

  const mem: StudentMemoryData = memory || {
    lastStudiedAt: null,
    weakSubjects: [],
    mistakeLessons: [],
    alerts: [],
  };

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      <section className="rafiqi-card p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#7C3AED] text-white flex items-center justify-center shrink-0 shadow-sm">
            <Brain className="w-7 h-7 text-[#FFC107]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F1B4C]">
              ذاكرة الرفيق
            </h1>
            <p className="text-base text-[#0F1B4C]/75 mt-1">
              يحفظ رفيقي المواد التي تحتاج تركيزاً، الدروس التي تكررت فيها الأخطاء، وموعد نسيان كل درس.
            </p>
          </div>
        </div>

        <div className="px-4 py-3 rounded-2xl bg-[#E6F2FA] text-[#0F1B4C] shrink-0">
          <p className="text-xs font-bold text-[#0F1B4C]/65 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-[#1E2BD6]" />
            <span>آخر مرة ذاكرت فيها:</span>
          </p>
          <p className="text-sm font-extrabold mt-0.5 tabular-nums">
            {mem.lastStudiedAt
              ? new Date(mem.lastStudiedAt).toLocaleString('ar-EG')
              : 'لم تُسجّل جلسة مذاكرة بعد'}
          </p>
        </div>
      </section>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 font-bold text-sm flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Quick Review Panel */}
      {(reviewLoading || quickReview) && (
        <section className="rafiqi-card p-6 sm:p-8 bg-gradient-to-br from-[#E6F2FA] to-white border-2 border-[#1E2BD6]/25 space-y-5">
          {reviewLoading ? (
            <div className="py-8 text-center space-y-2">
              <Loader2 className="w-8 h-8 text-[#1E2BD6] animate-spin mx-auto" />
              <p className="font-extrabold text-[#0F1B4C]">
                يجهز رفيقي مراجعة سريعة لتنشيط ذاكرتك...
              </p>
            </div>
          ) : (
            quickReview && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Zap className="w-6 h-6 text-[#FFC107] fill-current" />
                    <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F1B4C]">
                      مراجعة سريعة: {quickReview.lessonTitle}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQuickReview(null)}
                    className="min-h-[40px] px-4 rounded-xl bg-white text-[#0F1B4C] font-bold text-sm border border-slate-200 cursor-pointer"
                  >
                    إغلاق المراجعة
                  </button>
                </div>

                <div className="space-y-2">
                  <h3 className="font-extrabold text-sm text-[#1E2BD6]">
                    أهم النقاط لتثبيت الدرس:
                  </h3>
                  <ul className="space-y-2">
                    {quickReview.keyPoints.map((pt, idx) => (
                      <li
                        key={idx}
                        className="p-3 rounded-xl bg-white border border-slate-200 text-base text-[#0F1B4C] flex items-start gap-2.5"
                      >
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {quickReview.quickCheckQuestion && (
                  <div className="p-5 rounded-2xl bg-white border border-[#7C3AED]/20 space-y-3">
                    <p className="font-extrabold text-[#7C3AED] text-sm">
                      سؤال سريع لتثبيت الحفظ:
                    </p>
                    <p className="text-lg font-bold text-[#0F1B4C]">
                      {quickReview.quickCheckQuestion}
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowCheckAnswer((v) => !v)}
                      className="min-h-[44px] px-4 rounded-xl bg-[#7C3AED]/10 text-[#7C3AED] font-extrabold text-sm flex items-center gap-2 cursor-pointer"
                    >
                      {showCheckAnswer ? (
                        <>
                          <EyeOff className="w-4 h-4" />
                          <span>إخفاء الإجابة</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-4 h-4" />
                          <span>اعرض الإجابة النموذجية</span>
                        </>
                      )}
                    </button>
                    {showCheckAnswer && (
                      <p className="p-3.5 rounded-xl bg-emerald-50 text-emerald-900 font-bold text-base">
                        {quickReview.quickCheckAnswer}
                      </p>
                    )}
                  </div>
                )}

                <p className="text-sm font-extrabold text-[#1E2BD6]">
                  {quickReview.encouragement}
                </p>
              </>
            )
          )}
        </section>
      )}

      {/* Forgetting Alerts */}
      <section className="rafiqi-card p-6 space-y-4">
        <h2 className="text-xl font-extrabold text-[#0F1B4C] flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-[#F59E0B]" />
          <span>تنبيهات النسيان والمراجعة السريعة</span>
        </h2>

        {loadingMemory && mem.alerts.length === 0 ? (
          <p className="text-sm font-bold text-[#0F1B4C]/65">
            جاري تحليل ذاكرة المذاكرة...
          </p>
        ) : mem.alerts.length === 0 ? (
          <p className="text-base text-[#0F1B4C]/70 py-4">
            ذاكرتك نشيطة حالياً! أضف دروساً أو أجرِ اختبارات لتظهر لك تنبيهات المراجعة الذكية هنا.
          </p>
        ) : (
          <div className="space-y-3">
            {mem.alerts.map((alert) => (
              <div
                key={alert.lessonId + alert.lessonTitle}
                className="p-4 sm:p-5 rounded-2xl bg-[#FFC107]/20 border border-[#FFC107] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <p className="font-extrabold text-[#0F1B4C] text-base">
                  {alert.message}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    handleStartQuickReview(alert.lessonId, alert.lessonTitle)
                  }
                  className="min-h-[44px] px-5 rounded-xl bg-[#0F1B4C] hover:bg-[#1E2BD6] text-white font-extrabold text-sm flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-[#FFC107]" />
                  <span>مراجعة سريعة</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Weak Subjects */}
        <section className="rafiqi-card p-6 space-y-4">
          <h2 className="text-xl font-extrabold text-[#0F1B4C] flex items-center gap-2">
            <TrendingDown className="w-5 h-5 text-rose-600" />
            <span>المواد التي تحتاج تقوية</span>
          </h2>

          {mem.weakSubjects.length === 0 ? (
            <p className="text-base text-[#0F1B4C]/70 py-4">
              لم تسجل نقاط ضعف بعد؛ ستظهر هنا تلقائياً بناءً على اختباراتك وجلسات المذاكرة.
            </p>
          ) : (
            <div className="space-y-3">
              {mem.weakSubjects.map((sub) => (
                <div
                  key={sub.subject}
                  className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-[#0F1B4C]">
                      {sub.subject}
                    </span>
                    <span className="text-sm font-extrabold text-rose-700 tabular-nums">
                      دقة {sub.accuracyPercent}% · {sub.mistakesCount} أخطاء
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full ${
                        sub.accuracyPercent < 60
                          ? 'bg-rose-500'
                          : 'bg-amber-500'
                      }`}
                      style={{ width: `${Math.max(8, sub.accuracyPercent)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Mistake Lessons */}
        <section className="rafiqi-card p-6 space-y-4">
          <h2 className="text-xl font-extrabold text-[#0F1B4C]">
            الدروس الأكثر أخطاءً
          </h2>

          {mem.mistakeLessons.length === 0 ? (
            <p className="text-base text-[#0F1B4C]/70 py-4">
              ممتاز! لا توجد دروس متكررة الأخطاء حالياً.
            </p>
          ) : (
            <div className="space-y-3">
              {mem.mistakeLessons.map((item) => (
                <div
                  key={item.lessonId + item.lessonTitle}
                  className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-extrabold text-[#0F1B4C] truncate">
                      {item.lessonTitle}
                    </p>
                    <p className="text-xs font-bold text-[#0F1B4C]/65 mt-0.5 tabular-nums">
                      الأخطاء المسجلة: {item.mistakesCount} · آخر درجة: {item.lastScoreLabel}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleStartQuickReview(item.lessonId, item.lessonTitle)
                    }
                    className="min-h-[44px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-bold text-xs shrink-0 cursor-pointer"
                  >
                    مراجعة سريعة
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
