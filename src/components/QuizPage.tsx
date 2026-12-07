import React, { useEffect, useState } from 'react';
import {
  ClipboardCheck,
  CheckCircle2,
  XCircle,
  Loader2,
  RotateCcw,
  Award,
  AlertCircle,
} from 'lucide-react';
import { generateQuiz } from '../services/apiService';
import { saveQuizResult } from '../services/supabaseService';
import type { Lesson, QuizQuestion, QuizRecord, StudentFile } from '../types';

interface QuizPageProps {
  userId: string;
  lessons: Lesson[];
  files: StudentFile[];
  quizzes: QuizRecord[];
  selectedLessonId: string | null;
  onSelectLesson: (id: string | null) => void;
  onQuizSaved: (record: QuizRecord) => void;
  onOpenAddLesson: () => void;
}

export const QuizPage: React.FC<QuizPageProps> = ({
  userId,
  lessons,
  files,
  quizzes,
  selectedLessonId,
  onSelectLesson,
  onQuizSaved,
  onOpenAddLesson,
}) => {
  const activeLesson =
    lessons.find((l) => l.id === selectedLessonId) || lessons[0] || null;

  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!selectedLessonId && lessons.length > 0) {
      onSelectLesson(lessons[0].id);
    }
  }, [lessons, selectedLessonId, onSelectLesson]);

  const handleStartQuiz = async () => {
    if (!activeLesson) {
      setErrorMsg('يرجى إضافة درس أولاً لإنشاء الاختبار منه.');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setSubmitted(false);
    setAnswers({});
    try {
      const relatedFiles = files.filter(
        (f) => f.lessonId === activeLesson.id || !f.lessonId
      );
      const { questions: generated } = await generateQuiz({
        lesson: activeLesson,
        relatedFiles,
      });
      setQuestions(generated);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر إنشاء الاختبار حالياً.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitQuiz = async () => {
    if (questions.length === 0) return;
    setSubmitted(true);

    const score = questions.reduce((acc, q, idx) => {
      return acc + (answers[idx] === q.correctIndex ? 1 : 0);
    }, 0);

    setSaving(true);
    setErrorMsg('');
    try {
      const record = await saveQuizResult(userId, {
        lessonId: activeLesson?.id || null,
        lessonTitle: activeLesson?.title || 'اختبار درس',
        score,
        totalQuestions: questions.length,
        questions,
      });
      onQuizSaved(record);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر حفظ نتيجة الاختبار.'
      );
    } finally {
      setSaving(false);
    }
  };

  const scoreCount = questions.reduce(
    (acc, q, idx) => acc + (answers[idx] === q.correctIndex ? 1 : 0),
    0
  );

  const allAnswered =
    questions.length > 0 && Object.keys(answers).length === questions.length;

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      {/* Header & Lesson Picker */}
      <section className="rafiqi-card p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F1B4C]">
              اختبار الدرس (5 أسئلة)
            </h1>
            <p className="text-base text-[#0F1B4C]/75 mt-1">
              أسئلة متدرجة الصعوبة (سهل · متوسط · صعب) من محتوى درسك فقط
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            {lessons.length > 0 ? (
              <>
                <select
                  aria-label="اختر الدرس للاختبار"
                  value={activeLesson?.id || ''}
                  onChange={(e) => {
                    onSelectLesson(e.target.value);
                    setQuestions([]);
                    setSubmitted(false);
                    setAnswers({});
                  }}
                  className="min-h-[52px] px-4 rounded-2xl border border-slate-200 bg-slate-50 text-[#0F1B4C] font-bold text-base focus:outline-none focus:ring-2 focus:ring-[#1E2BD6]"
                >
                  {lessons.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleStartQuiz}
                  className="min-h-[52px] px-6 rounded-2xl rafiqi-btn-gold font-extrabold text-base flex items-center justify-center gap-2 shadow-sm shrink-0 cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>جاري إعداد الأسئلة...</span>
                    </>
                  ) : (
                    <>
                      <ClipboardCheck className="w-5 h-5" />
                      <span>
                        {questions.length > 0 ? 'اختبار جديد' : 'ابدأ الاختبار'}
                      </span>
                    </>
                  )}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenAddLesson}
                className="min-h-[52px] px-6 rounded-2xl rafiqi-btn-gold font-extrabold text-base cursor-pointer"
              >
                أضف درساً أولاً
              </button>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm font-medium flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {/* Score Banner after Submission */}
      {submitted && questions.length > 0 && (
        <section className="rafiqi-card p-6 bg-gradient-to-l from-[#1E2BD6] to-[#7C3AED] text-white">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                <Award className="w-9 h-9 text-[#FFC107]" />
              </div>
              <div>
                <h2 className="text-2xl font-extrabold tabular-nums">
                  نتيجتك: {scoreCount} من {questions.length}
                </h2>
                <p className="text-white/85 text-base mt-1">
                  {saving
                    ? 'جاري حفظ نتيجتك في سجل الاختبارات...'
                    : 'تم حفظ النتيجة بنجاح في سجل اختباراتك!'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleStartQuiz}
              className="min-h-[50px] px-5 rounded-2xl bg-[#FFC107] text-[#0F1B4C] font-extrabold text-base flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-5 h-5" />
              <span>إعادة الاختبار بأسئلة جديدة</span>
            </button>
          </div>
        </section>
      )}

      {/* Active Questions */}
      {questions.length > 0 && (
        <div className="space-y-4">
          {questions.map((q, qIdx) => {
            const chosen = answers[qIdx];
            return (
              <article key={qIdx} className="rafiqi-card p-6">
                <div className="flex items-center justify-between gap-3 text-sm font-bold text-[#7C3AED] mb-2 tabular-nums">
                  <span>السؤال {qIdx + 1} من {questions.length}</span>
                  <span>المستوى: {q.difficulty}</span>
                </div>

                <h3 className="text-lg sm:text-xl font-extrabold text-[#0F1B4C] leading-relaxed mb-4">
                  {q.question}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {q.options.map((opt, optIdx) => {
                    const isSelected = chosen === optIdx;
                    const isCorrect = q.correctIndex === optIdx;

                    let styleClass =
                      'bg-slate-50 hover:bg-[#AED6F1]/25 border-slate-200 text-[#0F1B4C]';

                    if (submitted) {
                      if (isCorrect) {
                        styleClass =
                          'bg-emerald-50 border-emerald-500 text-emerald-950 font-bold';
                      } else if (isSelected && !isCorrect) {
                        styleClass =
                          'bg-red-50 border-red-400 text-red-950';
                      }
                    } else if (isSelected) {
                      styleClass =
                        'bg-[#1E2BD6] border-[#1E2BD6] text-white font-bold shadow-sm';
                    }

                    return (
                      <button
                        key={optIdx}
                        type="button"
                        disabled={submitted}
                        onClick={() =>
                          setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))
                        }
                        className={`min-h-[56px] p-4 rounded-2xl border-2 text-right text-base transition-colors flex items-center justify-between gap-3 cursor-pointer ${styleClass}`}
                      >
                        <span>{opt}</span>
                        {submitted && isCorrect && (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                        )}
                        {submitted && isSelected && !isCorrect && (
                          <XCircle className="w-5 h-5 text-red-600 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {submitted && q.explanation && (
                  <p className="mt-4 pt-3 border-t border-slate-100 text-sm sm:text-base text-[#0F1B4C]/85 leading-relaxed">
                    <strong className="text-[#1E2BD6]">التوضيح من الدرس: </strong>
                    {q.explanation}
                  </p>
                )}
              </article>
            );
          })}

          {!submitted && (
            <button
              type="button"
              disabled={!allAnswered}
              onClick={handleSubmitQuiz}
              className="w-full min-h-[58px] rounded-2xl rafiqi-btn-primary font-extrabold text-lg shadow-md disabled:opacity-50 cursor-pointer"
            >
              {allAnswered
                ? 'تصحيح وحفظ النتيجة'
                : `أجب على جميع الأسئلة (${Object.keys(answers).length}/${questions.length})`}
            </button>
          )}
        </div>
      )}

      {/* Past Quiz Results */}
      <section className="rafiqi-card p-6">
        <h2 className="text-xl font-extrabold text-[#0F1B4C] mb-4">
          سجل نتائج اختباراتك السابقة
        </h2>
        {quizzes.length === 0 ? (
          <p className="text-base text-[#0F1B4C]/65 py-4">
            لم تكمل أي اختبار بعد. اختر درساً بالأعلى واضغط «ابدأ الاختبار».
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {quizzes.map((item) => {
              const relatedTitle =
                item.lessonTitle ||
                lessons.find((l) => l.id === item.lessonId)?.title ||
                'اختبار درس';
              return (
                <div
                  key={item.id}
                  className="py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-base text-[#0F1B4C] truncate">
                      {relatedTitle}
                    </p>
                    <p className="text-sm text-[#0F1B4C]/65 tabular-nums">
                      {new Date(item.createdAt).toLocaleDateString('ar-EG', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </p>
                  </div>
                  <div className="text-left shrink-0 font-extrabold text-lg text-[#1E2BD6] tabular-nums">
                    {item.score} / {item.totalQuestions}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
