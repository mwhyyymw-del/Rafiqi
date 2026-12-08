import React, { useEffect, useState } from 'react';
import {
  ClipboardCheck,
  CheckCircle2,
  XCircle,
  Loader2,
  RotateCcw,
  Award,
  AlertCircle,
  Check,
} from 'lucide-react';
import { generateQuiz } from '../services/apiService';
import { saveQuizResult } from '../services/supabaseService';
import { useActionFeedback } from '../hooks/useActionFeedback';
import {
  formatLessonDropdownLabel,
  getRealLessonTitle,
  isPlaceholderTitle,
} from '../utils/lessonDisplay';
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

  const { getState, classForState, runAction } = useActionFeedback(1500);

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

    const normalizedLesson: Lesson = {
      ...activeLesson,
      title: getRealLessonTitle(activeLesson, files),
    };

    await runAction(
      'start-quiz',
      async () => {
        const relatedFiles = files.filter(
          (f) => f.lessonId === activeLesson.id || !f.lessonId
        );
        const { questions: generated } = await generateQuiz({
          lesson: normalizedLesson,
          relatedFiles,
        });
        setQuestions(generated);
        return generated;
      },
      (err) => {
        setErrorMsg(
          err instanceof Error ? err.message : 'تعذر إنشاء الاختبار حالياً.'
        );
      }
    );

    setLoading(false);
  };

  const handleSubmitQuiz = async () => {
    if (questions.length === 0 || saving) return;
    setSubmitted(true);

    const score = questions.reduce((acc, q, idx) => {
      return acc + (answers[idx] === q.correctIndex ? 1 : 0);
    }, 0);

    setSaving(true);
    setErrorMsg('');
    await runAction(
      'submit-quiz',
      async () => {
        const realTitle = activeLesson
          ? getRealLessonTitle(activeLesson, files)
          : 'اختبار تدريبي';
        const record = await saveQuizResult(userId, {
          lessonId: activeLesson?.id || null,
          lessonTitle: realTitle,
          score,
          totalQuestions: questions.length,
          questions,
        });
        onQuizSaved(record);
        return record;
      },
      (err) => {
        setErrorMsg(
          err instanceof Error ? err.message : 'تعذر حفظ نتيجة الاختبار.'
        );
      }
    );
    setSaving(false);
  };

  const scoreCount = questions.reduce(
    (acc, q, idx) => acc + (answers[idx] === q.correctIndex ? 1 : 0),
    0
  );

  const allAnswered =
    questions.length > 0 && Object.keys(answers).length === questions.length;

  const startState = getState('start-quiz');
  const submitState = getState('submit-quiz');

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      <section className="rafiqi-card p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="rafiqi-icon-box bg-[#FFC400] text-[#1A1B4A]">
              <ClipboardCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1A1B4A]">
                اختبار الدرس (5 أسئلة)
              </h1>
              <p className="text-base text-[#1A1B4A]/75 mt-1">
                أسئلة متدرجة الصعوبة (سهل · متوسط · صعب) من محتوى درسك فقط
              </p>
            </div>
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
                  className="min-h-[52px] px-4 rounded-2xl border border-[#DCE8FF] bg-[#DCE8FF]/35 text-[#1A1B4A] font-bold text-base focus:outline-none focus:ring-2 focus:ring-[#1E2AD3]"
                >
                  {lessons.map((l) => (
                    <option key={l.id} value={l.id}>
                      {formatLessonDropdownLabel(l, files)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleStartQuiz()}
                  className={`min-h-[52px] px-6 rounded-2xl rafiqi-btn-gold font-extrabold text-base flex items-center justify-center gap-2 shadow-sm shrink-0 cursor-pointer ${classForState(
                    startState
                  )}`}
                >
                  {startState === 'loading' || loading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>جارٍ...</span>
                    </>
                  ) : startState === 'success' ? (
                    <>
                      <Check className="w-5 h-5" />
                      <span>تم ✓</span>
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
          <div className="mt-4 p-3.5 rounded-2xl bg-[#8B3DFF]/10 border border-[#8B3DFF]/30 text-[#1A1B4A] text-sm font-bold flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 text-[#8B3DFF]" />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {submitted && questions.length > 0 && (
        <section className="rafiqi-card p-6 bg-[#1E2AD3] text-white">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                <Award className="w-9 h-9 text-[#FFC400]" />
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
              onClick={() => void handleStartQuiz()}
              className="min-h-[50px] px-5 rounded-2xl rafiqi-btn-gold font-extrabold text-base flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-5 h-5" />
              <span>إعادة الاختبار بأسئلة جديدة</span>
            </button>
          </div>
        </section>
      )}

      {questions.length > 0 && (
        <div className="space-y-4">
          {questions.map((q, qIdx) => {
            const chosen = answers[qIdx];
            return (
              <article key={qIdx} className="rafiqi-card p-6">
                <div className="flex items-center justify-between gap-3 text-sm font-bold text-[#8B3DFF] mb-2 tabular-nums">
                  <span>السؤال {qIdx + 1} من {questions.length}</span>
                  <span>المستوى: {q.difficulty}</span>
                </div>

                <h3 className="text-lg sm:text-xl font-extrabold text-[#1A1B4A] leading-relaxed mb-4">
                  {q.question}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {q.options.map((opt, optIdx) => {
                    const isSelected = chosen === optIdx;
                    const isCorrect = q.correctIndex === optIdx;

                    let styleClass =
                      'bg-[#DCE8FF]/30 hover:bg-[#DCE8FF]/65 border-[#DCE8FF] text-[#1A1B4A]';

                    if (submitted) {
                      if (isCorrect) {
                        styleClass =
                          'bg-[#1E2AD3] border-[#1E2AD3] text-white font-bold';
                      } else if (isSelected && !isCorrect) {
                        styleClass =
                          'bg-[#8B3DFF]/15 border-[#8B3DFF] text-[#1A1B4A] font-bold';
                      }
                    } else if (isSelected) {
                      styleClass =
                        'bg-[#1E2AD3] border-[#1E2AD3] text-white font-bold shadow-sm';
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
                          <CheckCircle2 className="w-5 h-5 text-[#FFC400] shrink-0" />
                        )}
                        {submitted && isSelected && !isCorrect && (
                          <XCircle className="w-5 h-5 text-[#8B3DFF] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {submitted && q.explanation && (
                  <p className="mt-4 pt-3 border-t border-[#DCE8FF] text-sm sm:text-base text-[#1A1B4A]/85 leading-relaxed">
                    <strong className="text-[#1E2AD3]">التوضيح من الدرس: </strong>
                    {q.explanation}
                  </p>
                )}
              </article>
            );
          })}

          {!submitted && (
            <button
              type="button"
              disabled={!allAnswered || saving}
              onClick={() => void handleSubmitQuiz()}
              className={`w-full min-h-[58px] rounded-2xl rafiqi-btn-primary font-extrabold text-lg shadow-md disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2 ${classForState(
                submitState
              )}`}
            >
              {submitState === 'loading' || saving ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>جارٍ...</span>
                </>
              ) : (
                <span>
                  {allAnswered
                    ? 'تصحيح وحفظ النتيجة'
                    : `أجب على جميع الأسئلة (${Object.keys(answers).length}/${questions.length})`}
                </span>
              )}
            </button>
          )}
        </div>
      )}

      <section className="rafiqi-card p-6">
        <h2 className="text-xl font-extrabold text-[#1A1B4A] mb-4">
          سجل نتائج اختباراتك السابقة
        </h2>
        {quizzes.length === 0 ? (
          <p className="text-base text-[#1A1B4A]/65 py-4">
            لم تكمل أي اختبار بعد. اختر درساً بالأعلى واضغط «ابدأ الاختبار».
          </p>
        ) : (
          <div className="divide-y divide-[#DCE8FF]">
            {quizzes.map((item) => {
              const matchedLesson = item.lessonId
                ? lessons.find((l) => l.id === item.lessonId)
                : undefined;
              const relatedTitle = matchedLesson
                ? formatLessonDropdownLabel(matchedLesson, files)
                : !isPlaceholderTitle(item.lessonTitle)
                ? item.lessonTitle
                : 'محتوى تدريبي';
              return (
                <div
                  key={item.id}
                  className="py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-base text-[#1A1B4A] truncate">
                      {relatedTitle}
                    </p>
                    <p className="text-sm text-[#1A1B4A]/65 tabular-nums">
                      {new Date(item.createdAt).toLocaleDateString('ar-EG', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </p>
                  </div>
                  <div className="text-left shrink-0 font-extrabold text-lg text-[#1E2AD3] tabular-nums">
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
