import React, { useState } from 'react';
import {
  CalendarDays,
  CheckSquare,
  Square,
  Loader2,
  BellRing,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { generateStudyPlan } from '../services/apiService';
import { saveStudyPlan, updateStudyPlanDays } from '../services/supabaseService';
import type { Lesson, QuizRecord, StudyPlanRecord } from '../types';

interface StudyPlanPageProps {
  userId: string;
  lessons: Lesson[];
  quizzes: QuizRecord[];
  plans: StudyPlanRecord[];
  onPlansChanged: (plans: StudyPlanRecord[]) => void;
  onOpenAddLesson: () => void;
}

export const StudyPlanPage: React.FC<StudyPlanPageProps> = ({
  userId,
  lessons,
  quizzes,
  plans,
  onPlansChanged,
  onOpenAddLesson,
}) => {
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const latestPlan = plans[0] || null;

  const handleGeneratePlan = async () => {
    if (lessons.length === 0) {
      setErrorMsg('أضف درساً واحداً على الأقل لبناء خطتك الأسبوعية.');
      return;
    }

    setGenerating(true);
    setErrorMsg('');
    try {
      const result = await generateStudyPlan({ lessons, quizzes });
      const saved = await saveStudyPlan(userId, {
        summaryNote: result.summaryNote,
        days: result.days.map((d) => ({ ...d, completed: false })),
      });
      onPlansChanged([saved, ...plans]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر إنشاء الخطة الأسبوعية.'
      );
    } finally {
      setGenerating(false);
    }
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

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      <section className="rafiqi-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F1B4C]">
            خطتي الأسبوعية
          </h1>
          <p className="text-base text-[#0F1B4C]/75 mt-1">
            جدول مراجعة ذكي يقترحه رفيقي ويذكرك بدروسك القديمة بانتظام
          </p>
        </div>

        {lessons.length > 0 ? (
          <button
            type="button"
            disabled={generating}
            onClick={handleGeneratePlan}
            className="min-h-[54px] px-6 rounded-2xl rafiqi-btn-gold font-extrabold text-base flex items-center justify-center gap-2 shadow-sm shrink-0 cursor-pointer"
          >
            {generating ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>جاري إعداد الخطة...</span>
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
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm font-medium flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Reminder for Older Lessons */}
      {olderLessons.length > 0 && (
        <section className="rafiqi-card p-6 bg-gradient-to-l from-[#7C3AED] to-[#1E2BD6] text-white">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <BellRing className="w-6 h-6 text-[#FFC107]" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold">
                تذكير من رفيقي بدروسك القديمة
              </h2>
              <p className="text-white/85 text-sm sm:text-base mt-1 leading-relaxed">
                مر وقت منذ إضافتك لهذه الدروس، ومراجعتها الآن تثبتها في ذاكرتك:{' '}
                <strong className="text-[#FFC107]">
                  {olderLessons
                    .slice(0, 3)
                    .map((l) => l.title)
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
              <Sparkles className="w-6 h-6 text-[#7C3AED] shrink-0 mt-0.5" />
              <p className="text-base font-medium text-[#0F1B4C] leading-relaxed">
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
                  item.completed ? 'bg-emerald-50/90' : 'hover:bg-slate-50/90'
                }`}
              >
                <div className="pt-0.5 shrink-0">
                  {item.completed ? (
                    <CheckSquare className="w-6 h-6 text-emerald-600" />
                  ) : (
                    <Square className="w-6 h-6 text-[#1E2BD6]" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-lg font-extrabold ${
                        item.completed
                          ? 'line-through text-[#0F1B4C]/55'
                          : 'text-[#1E2BD6]'
                      }`}
                    >
                      {item.day}
                    </span>
                    <span className="text-sm font-medium text-[#0F1B4C]/65 tabular-nums">
                      {item.duration}
                    </span>
                  </div>

                  <p className="font-bold text-base text-[#0F1B4C] mt-1">
                    {item.focusLesson}
                  </p>
                  <p className="text-sm sm:text-base text-[#0F1B4C]/80 mt-1">
                    {item.task}
                  </p>

                  {item.isOldLessonReminder && (
                    <p className="mt-2 text-xs font-bold text-[#7C3AED]">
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
          <div className="w-16 h-16 rounded-2xl bg-[#C4B5FD]/40 text-[#7C3AED] flex items-center justify-center mx-auto mb-4">
            <CalendarDays className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-extrabold text-[#0F1B4C]">
            لا توجد خطة أسبوعية محفوظة بعد
          </h2>
          <p className="text-base text-[#0F1B4C]/70 mt-2 max-w-md mx-auto">
            اضغط على «أنشئ خطتي الأسبوعية» ليرتب لك رفيقي جدولاً مخصصاً من دروسك.
          </p>
        </section>
      )}
    </div>
  );
};
