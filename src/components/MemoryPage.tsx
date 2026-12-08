import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Check,
} from 'lucide-react';
import { fetchStudentMemory, generateQuickReview } from '../services/apiService';
import { useActionFeedback } from '../hooks/useActionFeedback';
import {
  formatDaysUntilForgetLabel,
  getRealLessonTitle,
  inferLessonSubject,
  isPlaceholderTitle,
  stripLeadingDarsWord,
} from '../utils/lessonDisplay';
import type {
  Lesson,
  QuickReviewData,
  StudentFile,
  StudentMemoryData,
} from '../types';

interface MemoryPageProps {
  lessons: Lesson[];
  files?: StudentFile[];
  memory: StudentMemoryData | null;
  quickReviewLessonId?: string | null;
  onQuickReviewConsumed?: () => void;
  onMemoryUpdated: (memory: StudentMemoryData) => void;
}

export const MemoryPage: React.FC<MemoryPageProps> = ({
  lessons,
  files = [],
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

  const reviewPanelRef = useRef<HTMLElement | null>(null);
  const { getState, isLoading, classForState, runAction } = useActionFeedback(1600);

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

  const findLessonMatch = (lessonId?: string, lessonTitle?: string): Lesson | undefined => {
    if (lessonId) {
      const byId = lessons.find((l) => l.id === lessonId);
      if (byId) return byId;
    }
    if (lessonTitle && !isPlaceholderTitle(lessonTitle)) {
      const cleanTarget = stripLeadingDarsWord(lessonTitle).toLowerCase();
      return lessons.find(
        (l) => stripLeadingDarsWord(getRealLessonTitle(l, files)).toLowerCase() === cleanTarget
      );
    }
    return undefined;
  };

  const handleStartQuickReview = async (
    buttonKey: string,
    lessonId?: string,
    lessonTitle?: string
  ) => {
    if (isLoading(buttonKey)) return;

    setErrorMsg('');
    setShowCheckAnswer(false);
    setReviewLoading(true);

    const matched = findLessonMatch(lessonId, lessonTitle);
    const resolvedTitle = matched
      ? getRealLessonTitle(matched, files)
      : lessonTitle && !isPlaceholderTitle(lessonTitle)
      ? lessonTitle
      : 'مراجعة درس';

    window.setTimeout(() => {
      reviewPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);

    await runAction(
      buttonKey,
      async () => {
        const res = await generateQuickReview({
          lessonId: matched?.id || lessonId,
          lessonTitle: resolvedTitle,
          lessonContent: matched?.content || matched?.summary || '',
        });
        setQuickReview(res.review);
        onMemoryUpdated(res.memory);
        return res;
      },
      (err) => {
        setErrorMsg(
          err instanceof Error ? err.message : 'تعذر تحضير المراجعة السريعة حالياً.'
        );
      }
    );

    setReviewLoading(false);
  };

  useEffect(() => {
    if (quickReviewLessonId) {
      onQuickReviewConsumed?.();
      void handleStartQuickReview(`home:${quickReviewLessonId}`, quickReviewLessonId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickReviewLessonId]);

  const mem: StudentMemoryData = memory || {
    lastStudiedAt: null,
    weakSubjects: [],
    mistakeLessons: [],
    alerts: [],
  };

  const normalizedAlerts = useMemo(() => {
    const seen = new Set<string>();
    return mem.alerts
      .filter((alert) => {
        const matched = findLessonMatch(alert.lessonId, alert.lessonTitle);
        const realTitle = matched
          ? getRealLessonTitle(matched, files)
          : stripLeadingDarsWord(alert.lessonTitle || '');
        const key = `${alert.lessonId || ''}::${realTitle.toLowerCase()}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((alert) => {
        const matched = findLessonMatch(alert.lessonId, alert.lessonTitle);
        const rawTitle = matched ? getRealLessonTitle(matched, files) : alert.lessonTitle;
        const cleanTitle = stripLeadingDarsWord(rawTitle || '') || 'الدرس المحفوظ';
        const daysLabel = formatDaysUntilForgetLabel(alert.daysUntilForget);
        return {
          ...alert,
          lessonId: matched?.id || alert.lessonId,
          lessonTitle: cleanTitle,
          message: `انت بتنسى درس ${cleanTitle} ${daysLabel}، راجعه الآن`,
        };
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mem.alerts, lessons, files]);

  const normalizedMistakeLessons = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<
      StudentMemoryData['mistakeLessons'][number] & { resolvedSubject: string }
    > = [];
    for (const item of mem.mistakeLessons) {
      const matched = findLessonMatch(item.lessonId, item.lessonTitle);
      const title = matched
        ? getRealLessonTitle(matched, files)
        : !isPlaceholderTitle(item.lessonTitle)
        ? item.lessonTitle
        : '';
      if (!title) continue;
      const dedupeKey = matched?.id
        ? `id:${matched.id}`
        : `title:${stripLeadingDarsWord(title).toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      const resolvedSubject =
        item.subject || (matched ? inferLessonSubject(matched, files) : '');
      list.push({
        ...item,
        lessonId: matched?.id || item.lessonId,
        lessonTitle: title,
        resolvedSubject,
      });
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mem.mistakeLessons, lessons, files]);

  const renderBtnContent = (
    state: ReturnType<typeof getState>,
    icon: React.ReactNode,
    label: string
  ) => {
    if (state === 'loading') {
      return (
        <>
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>جارٍ...</span>
        </>
      );
    }
    if (state === 'success') {
      return (
        <>
          <Check className="w-4 h-4 shrink-0" />
          <span>تم ✓</span>
        </>
      );
    }
    if (state === 'error') {
      return (
        <>
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>حاول مجدداً</span>
        </>
      );
    }
    return (
      <>
        {icon}
        <span>{label}</span>
      </>
    );
  };

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      <section className="rafiqi-card p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="rafiqi-icon-box w-14 h-14 bg-[#8B3DFF] text-white">
            <Brain className="w-7 h-7 text-[#FFC400]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1A1B4A]">
              ذاكرة الرفيق
            </h1>
            <p className="text-base text-[#1A1B4A]/75 mt-1">
              يحفظ رفيقي المواد التي تحتاج تركيزاً، الدروس التي تكررت فيها الأخطاء، وموعد نسيان كل درس.
            </p>
          </div>
        </div>

        <div className="px-4 py-3 rounded-2xl bg-[#DCE8FF] text-[#1A1B4A] shrink-0">
          <p className="text-xs font-bold text-[#1A1B4A]/70 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-[#1E2AD3]" />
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
        <div className="p-4 rounded-2xl bg-[#FFC400]/20 border border-[#FFC400] text-[#1A1B4A] font-bold text-sm flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 text-[#1E2AD3]" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Quick Review Panel */}
      {(reviewLoading || quickReview) && (
        <section
          ref={reviewPanelRef}
          className="rafiqi-card p-6 sm:p-8 bg-white border-2 border-[#1E2AD3]/25 space-y-5"
        >
          {reviewLoading ? (
            <div className="py-8 text-center space-y-2">
              <Loader2 className="w-8 h-8 text-[#1E2AD3] animate-spin mx-auto" />
              <p className="font-extrabold text-[#1A1B4A]">
                يجهز رفيقي مراجعة سريعة لتنشيط ذاكرتك...
              </p>
            </div>
          ) : (
            quickReview && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="rafiqi-icon-box w-10 h-10 bg-[#FFC400] text-[#1A1B4A]">
                      <Zap className="w-5 h-5 fill-current" />
                    </div>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-[#1A1B4A]">
                      مراجعة سريعة: {quickReview.lessonTitle}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQuickReview(null)}
                    className="min-h-[40px] px-4 rounded-2xl bg-[#DCE8FF] hover:bg-[#DCE8FF]/80 text-[#1A1B4A] font-bold text-sm cursor-pointer"
                  >
                    إغلاق المراجعة
                  </button>
                </div>

                <div className="space-y-2">
                  <h3 className="font-extrabold text-sm text-[#1E2AD3]">
                    أهم النقاط لتثبيت الدرس:
                  </h3>
                  <ul className="space-y-2">
                    {quickReview.keyPoints.map((pt, idx) => (
                      <li
                        key={idx}
                        className="p-3.5 rounded-2xl bg-[#DCE8FF]/45 border border-[#1A1B4A]/10 text-base text-[#1A1B4A] flex items-start gap-2.5"
                      >
                        <CheckCircle2 className="w-5 h-5 text-[#1E2AD3] shrink-0 mt-0.5" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {quickReview.quickCheckQuestion && (
                  <div className="p-5 rounded-2xl bg-[#DCE8FF]/45 border border-[#8B3DFF]/25 space-y-3">
                    <p className="font-extrabold text-[#8B3DFF] text-sm">
                      سؤال سريع لتثبيت الحفظ:
                    </p>
                    <p className="text-lg font-bold text-[#1A1B4A]">
                      {quickReview.quickCheckQuestion}
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowCheckAnswer((v) => !v)}
                      className="min-h-[44px] px-4 rounded-2xl rafiqi-btn-violet font-extrabold text-sm flex items-center gap-2 cursor-pointer"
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
                      <p className="p-3.5 rounded-2xl bg-[#FFC400]/25 border border-[#FFC400] text-[#1A1B4A] font-bold text-base">
                        {quickReview.quickCheckAnswer}
                      </p>
                    )}
                  </div>
                )}

                <p className="text-sm font-extrabold text-[#1E2AD3]">
                  {quickReview.encouragement}
                </p>
              </>
            )
          )}
        </section>
      )}

      {/* Forgetting Alerts */}
      <section className="rafiqi-card p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="rafiqi-icon-box w-11 h-11 bg-[#FFC400] text-[#1A1B4A]">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-[#1A1B4A]">
              تنبيهات النسيان والمراجعة السريعة
            </h2>
            <p className="text-xs sm:text-sm text-[#1A1B4A]/70">
              ينبهك رفيقي تلقائياً قبل نسيان أي درس لتراجعه في ثوانٍ.
            </p>
          </div>
        </div>

        {loadingMemory && normalizedAlerts.length === 0 ? (
          <p className="text-sm font-bold text-[#1A1B4A]/65">
            جاري تحليل ذاكرة المذاكرة...
          </p>
        ) : normalizedAlerts.length === 0 ? (
          <p className="text-base text-[#1A1B4A]/70 py-4">
            ذاكرتك نشيطة حالياً! أضف دروساً أو أجرِ اختبارات لتظهر لك تنبيهات المراجعة الذكية هنا.
          </p>
        ) : (
          <div className="space-y-3">
            {normalizedAlerts.map((alert, idx) => {
              const btnKey = `alert:${alert.lessonId}:${idx}`;
              const btnState = getState(btnKey);
              return (
                <div
                  key={`${alert.lessonId}-${alert.lessonTitle}-${idx}`}
                  className="p-4 sm:p-5 rounded-3xl bg-[#FFC400]/25 border border-[#FFC400] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <p className="font-extrabold text-[#1A1B4A] text-base">
                    {alert.message}
                  </p>
                  <button
                    type="button"
                    disabled={btnState === 'loading'}
                    onClick={() =>
                      void handleStartQuickReview(
                        btnKey,
                        alert.lessonId,
                        alert.lessonTitle
                      )
                    }
                    className={`min-h-[44px] px-5 rounded-2xl rafiqi-btn-navy font-extrabold text-sm flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-75 ${classForState(
                      btnState
                    )}`}
                  >
                    {renderBtnContent(
                      btnState,
                      <Sparkles className="w-4 h-4 text-[#FFC400] shrink-0" />,
                      'مراجعة سريعة'
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Weak Subjects */}
        <section className="rafiqi-card p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="rafiqi-icon-box w-11 h-11 bg-[#1E2AD3] text-white">
              <TrendingDown className="w-5 h-5 text-[#FFC400]" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-[#1A1B4A]">
                المواد التي تحتاج تقوية
              </h2>
              <p className="text-xs sm:text-sm text-[#1A1B4A]/70">
                نسب الدقة والأخطاء المسجلة في كل مادة ودرس.
              </p>
            </div>
          </div>

          {mem.weakSubjects.length === 0 ? (
            <p className="text-base text-[#1A1B4A]/70 py-4">
              لم تسجل نقاط ضعف بعد؛ ستظهر هنا تلقائياً بناءً على اختباراتك وجلسات المذاكرة.
            </p>
          ) : (
            <div className="space-y-3">
              {mem.weakSubjects.map((sub, idx) => {
                const matched = findLessonMatch(sub.lessonId, sub.lessonTitle);
                const cleanLessonName = stripLeadingDarsWord(
                  matched ? getRealLessonTitle(matched, files) : sub.lessonTitle || ''
                );
                const realSubject = matched
                  ? inferLessonSubject(matched, files)
                  : sub.subject && sub.subject !== cleanLessonName
                  ? sub.subject
                  : '';
                const titleWithSubject =
                  cleanLessonName && realSubject
                    ? `${cleanLessonName} - ${realSubject}`
                    : cleanLessonName || realSubject || 'درس للمراجعة';
                const summaryLine = `${titleWithSubject} · دقة ${sub.accuracyPercent}%`;
                const btnKey = `weak:${sub.subject}:${sub.lessonId || idx}`;
                const btnState = getState(btnKey);

                return (
                  <div
                    key={`${sub.subject}-${sub.lessonId || idx}`}
                    className="p-4 rounded-2xl bg-[#DCE8FF]/45 border border-[#1A1B4A]/10 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <span className="font-extrabold text-[#1A1B4A] block">
                          {summaryLine}
                        </span>
                        <span className="text-xs font-bold text-[#8B3DFF] tabular-nums">
                          {sub.mistakesCount} أخطاء مسجلة
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={btnState === 'loading'}
                        onClick={() =>
                          void handleStartQuickReview(
                            btnKey,
                            matched?.id || sub.lessonId,
                            cleanLessonName || sub.subject
                          )
                        }
                        className={`min-h-[44px] px-4 rounded-2xl rafiqi-btn-primary font-bold text-xs flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-75 ${classForState(
                          btnState
                        )}`}
                      >
                        {renderBtnContent(
                          btnState,
                          <Sparkles className="w-3.5 h-3.5 text-[#FFC400] shrink-0" />,
                          'مراجعة سريعة'
                        )}
                      </button>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-white overflow-hidden">
                      <div
                        className={`h-full ${
                          sub.accuracyPercent < 60
                            ? 'bg-[#8B3DFF]'
                            : 'bg-[#FFC400]'
                        }`}
                        style={{ width: `${Math.max(8, sub.accuracyPercent)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Mistake Lessons */}
        <section className="rafiqi-card p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="rafiqi-icon-box w-11 h-11 bg-[#8B3DFF] text-white">
              <Sparkles className="w-5 h-5 text-[#FFC400]" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-[#1A1B4A]">
                الدروس الأكثر أخطاءً
              </h2>
              <p className="text-xs sm:text-sm text-[#1A1B4A]/70">
                دروسك الحقيقية التي تحتاج جولة تثبيت سريعة.
              </p>
            </div>
          </div>

          {normalizedMistakeLessons.length === 0 ? (
            <p className="text-base text-[#1A1B4A]/70 py-4">
              ممتاز! لا توجد دروس متكررة الأخطاء حالياً.
            </p>
          ) : (
            <div className="space-y-3">
              {normalizedMistakeLessons.map((item, idx) => {
                const btnKey = `mistake:${item.lessonId}:${idx}`;
                const btnState = getState(btnKey);

                return (
                  <div
                    key={`${item.lessonId}-${item.lessonTitle}-${idx}`}
                    className="p-4 rounded-2xl bg-[#DCE8FF]/45 border border-[#1A1B4A]/10 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-extrabold text-[#1A1B4A] truncate">
                        {item.resolvedSubject
                          ? `${item.lessonTitle} - ${item.resolvedSubject}`
                          : item.lessonTitle}
                      </p>
                      <p className="text-xs font-bold text-[#1A1B4A]/65 mt-0.5 tabular-nums">
                        {item.resolvedSubject ? `${item.resolvedSubject} · ` : ''}
                        الأخطاء المسجلة: {item.mistakesCount} · آخر درجة: {item.lastScoreLabel}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={btnState === 'loading'}
                      onClick={() =>
                        void handleStartQuickReview(
                          btnKey,
                          item.lessonId,
                          item.lessonTitle
                        )
                      }
                      className={`min-h-[44px] px-4 rounded-2xl rafiqi-btn-violet font-bold text-xs flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-75 ${classForState(
                        btnState
                      )}`}
                    >
                      {renderBtnContent(
                        btnState,
                        <Sparkles className="w-3.5 h-3.5 text-[#FFC400] shrink-0" />,
                        'مراجعة سريعة'
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
