import React, { useState } from 'react';
import {
  CalendarDays,
  CheckSquare,
  Square,
  Loader2,
  BellRing,
  Sparkles,
  AlertCircle,
  Check,
} from 'lucide-react';
import { generateStudyPlan } from '../services/apiService';
import { saveStudyPlan, updateStudyPlanDays } from '../services/supabaseService';
import { useActionFeedback } from '../hooks/useActionFeedback';
import { formatLessonDropdownLabel } from '../utils/lessonDisplay';
import type { Lesson, QuizRecord, StudentFile, StudyPlanRecord } from '../types';

interface StudyPlanPageProps {
  userId: string;
  lessons: Lesson[];
  files?: StudentFile[];
  quizzes: QuizRecord[];
  plans: StudyPlanRecord[];
  onPlansChanged: (plans: StudyPlanRecord[]) => void;
  onOpenAddLesson: () => void;
}

export const StudyPlanPage: React.FC<StudyPlanPageProps> = ({
  userId,
  lessons,
  files = [],
  quizzes,
  plans,
  onPlansChanged,
  onOpenAddLesson,
}) => {
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const { getState, classForState, runAction } = useActionFeedback(1500);

  const latestPlan = plans[0] || null;

  const handleGeneratePlan = async () => {
    if (lessons.length === 0) {
      setErrorMsg('أضف درساً واحداً على الأقل لبناء خطتك الأسبوعية.');
      return;
    }

    setGenerating(true);
    setErrorMsg('');
    const normalizedLessons = lessons.map((l) => ({
      ...l,
      title: formatLessonDropdownLabel(l, files),
    }));

    await runAction(
      'generate-plan',
      async () => {
        const result = await generateStudyPlan({
          lessons: normalizedLessons,
          quizzes,
        });
        const saved = await saveStudyPlan(userId, {
          summaryNote: result.summaryNote,
          days: result.days.map((d) => ({ ...d, completed: false })),
        });
        onPlansChanged([saved, ...plans]);
        return saved;
      },
      (err) => {
        setErrorMsg(
          err instanceof Error ? err.message : 'تعذر إنشاء الخطة الأسبوعية.'
        );
      }
    );

    setGenerating(false);
  };

  const handleToggleDay = async (dayIdx: number) => {
    if (!latestPlan) return;
    const updatedDays = latestPlan.days.map((d, i) =>
      i === dayIdx ? { ...d, completed: !d.completed } : d
    );
    const updatedPlan: StudyPlanRecord = { ...latestPlan, days: updatedDays };
    onPlansChanged(
      plans.map((p) => (p.id === latestPlan.id ? updatedPlan : p))
    );
    try {
      await updateStudyPlanDays(
        userId,
        latestPlan.id,
        latestPlan.summaryNote,
        updatedDays
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تحديث حالة اليوم.'
      );
    }
  };

  const olderLessons = lessons.slice(2);
  const genPlanState = getState('generate-plan');

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      <section className="rafiqi-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="rafiqi-icon-box bg-[#8B3DFF] text-white">
            <CalendarDays className="w-6 h-6 text-[#FFC400]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1A1B4A]">
              خطتي الأسبوعية
            </h1>
            <p className="text-base text-[#1A1B4A]/75 mt-1">
              جدول مراجعة ذكي يقترحه رفيقي ويذكرك بدروسك القديمة بانتظام
            </p>
          </div>
        </div>

        {lessons.length > 0 ? (
          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGeneratePlan()}
            className={`min-h-[54px] px-6 rounded-2xl rafiqi-btn-gold font-extrabold text-base flex items-center justify-center gap-2 shadow-sm shrink-0 cursor-pointer ${classForState(
              genPlanState
            )}`}
          >
            {genPlanState === 'loading' || generating ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>جارٍ...</span>
              </>
            ) : genPlanState === 'success' ? (
              <>
                <Check className="w-5 h-5" />
                <span>تم ✓</span>
              </>
            ) : (
              <>
                <CalendarDays className="w-5 h-5" />
                <span>
                  {latestPlan ? 'تحديث الخطة الأسبوعية' : 'أنشئ خطتي الأسبوعية'}
                </span>
              </>
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenAddLesson}
            className="min-h-[54px] px-6 rounded-2xl rafiqi-btn-gold font-extrabold text-base cursor-pointer"
          >
            أضف درساً أولاً
          </button>
        )}
      </section>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-[#8B3DFF]/10 border border-[#8B3DFF]/30 text-[#1A1B4A] text-sm font-bold flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 text-[#8B3DFF]" />
          <span>{errorMsg}</span>
        </div>
      )}

      {olderLessons.length > 0 && (
        <section className="rafiqi-card p-6 bg-[#1E2AD3] text-white">
          <div className="flex items-start gap-4">
            <div className="rafiqi-icon-box bg-[#FFC400] text-[#1A1B4A]">
              <BellRing className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold">
                تذكير من رفيقي بدروسك القديمة
              </h2>
              <p className="text-white/90 text-sm sm:text-base mt-1 leading-relaxed">
                مر وقت منذ إضافتك لهذه الدروس، ومراجعتها الآن تثبتها في ذاكرتك:{' '}
                <strong className="text-[#FFC400]">
                  {olderLessons
                    .slice(0, 3)
                    .map((l) => formatLessonDropdownLabel(l, files))
                    .join(' · ')}
                </strong>
              </p>
            </div>
          </div>
        </section>
      )}

      {latestPlan ? (
        <div className="space-y-4">
          {latestPlan.summaryNote && (
            <section className="rafiqi-card p-5 flex items-start gap-3">
              <Sparkles className="w-6 h-6 text-[#8B3DFF] shrink-0 mt-0.5" />
              <p className="text-base font-medium text-[#1A1B4A] leading-relaxed">
                {latestPlan.summaryNote}
              </p>
            </section>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {latestPlan.days.map((item, idx) => (
              <button
                key={`${item.day}-${idx}`}
                type="button"
                onClick={() => handleToggleDay(idx)}
                className={`rafiqi-card p-5 text-right flex items-start gap-4 transition-colors cursor-pointer ${
                  item.completed ? 'bg-[#DCE8FF]' : 'hover:bg-[#DCE8FF]/40'
                }`}
              >
                <div className="pt-0.5 shrink-0">
                  {item.completed ? (
                    <CheckSquare className="w-6 h-6 text-[#1E2AD3]" />
                  ) : (
                    <Square className="w-6 h-6 text-[#1E2AD3]" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-lg font-extrabold ${
                        item.completed
                          ? 'line-through text-[#1A1B4A]/55'
                          : 'text-[#1E2AD3]'
                      }`}
                    >
                      {item.day}
                    </span>
                    <span className="text-sm font-medium text-[#1A1B4A]/65 tabular-nums">
                      {item.duration}
                    </span>
                  </div>

                  <p className="font-bold text-base text-[#1A1B4A] mt-1">
                    {item.focusLesson}
                  </p>
                  <p className="text-sm sm:text-base text-[#1A1B4A]/80 mt-1">
                    {item.task}
                  </p>

                  {item.isOldLessonReminder && (
                    <p className="mt-2 text-xs font-bold text-[#8B3DFF]">
                      مراجعة متباعدة لدرس قديم
                    </p>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <section className="rafiqi-card p-10 text-center">
          <div className="w-16 h-16 rounded-2xl bg-[#DCE8FF] text-[#8B3DFF] flex items-center justify-center mx-auto mb-4">
            <CalendarDays className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-extrabold text-[#1A1B4A]">
            لا توجد خطة أسبوعية محفوظة بعد
          </h2>
          <p className="text-base text-[#1A1B4A]/70 mt-2 max-w-md mx-auto">
            اضغط على «أنشئ خطتي الأسبوعية» ليرتب لك رفيقي جدولاً مخصصاً من دروسك.
          </p>
        </section>
      )}
    </div>
  );
};
