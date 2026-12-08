import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Square,
  Volume2,
  Loader2,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  Award,
  ArrowLeft,
  RotateCcw,
  AlertCircle,
  Check,
} from 'lucide-react';
import {
  completeOralExam,
  generateOralExamQuestions,
  gradeOralExamAnswer,
} from '../services/apiService';
import { useActionFeedback } from '../hooks/useActionFeedback';
import {
  formatLessonDropdownLabel,
  getRealLessonTitle,
} from '../utils/lessonDisplay';
import type {
  Lesson,
  OralExamGradeResult,
  OralExamQuestion,
  StudentFile,
  StudentMemoryData,
} from '../types';

interface OralExamPageProps {
  lessons: Lesson[];
  files: StudentFile[];
  selectedLessonId: string | null;
  onSelectLesson: (lessonId: string) => void;
  onOpenAddLesson: () => void;
  onMemoryUpdated: (memory: StudentMemoryData) => void;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<{ [index: number]: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

interface GradedEntry {
  question: string;
  studentAnswer: string;
  result: OralExamGradeResult;
}

export const OralExamPage: React.FC<OralExamPageProps> = ({
  lessons,
  files,
  selectedLessonId,
  onSelectLesson,
  onOpenAddLesson,
  onMemoryUpdated,
}) => {
  const activeLesson =
    lessons.find((l) => l.id === selectedLessonId) || lessons[0] || null;
  const relatedFiles = files.filter((f) =>
    activeLesson ? f.lessonId === activeLesson.id || !f.lessonId : false
  );

  const [questions, setQuestions] = useState<OralExamQuestion[]>([]);
  const [loadingExam, setLoadingExam] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [currentIdx, setCurrentIdx] = useState(0);
  const [spokenAnswer, setSpokenAnswer] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [grading, setGrading] = useState(false);
  const [currentGrade, setCurrentGrade] = useState<OralExamGradeResult | null>(null);
  const [history, setHistory] = useState<GradedEntry[]>([]);
  const [finished, setFinished] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const { getState, classForState, runAction } = useActionFeedback(1500);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speakArabic = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.replace(/[*#_`~]/g, ' ').trim());
    utter.lang = 'ar-SA';
    const voices = window.speechSynthesis.getVoices();
    const arVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ar'));
    if (arVoice) utter.voice = arVoice;
    window.speechSynthesis.speak(utter);
  };

  const handleStartExam = async () => {
    if (!activeLesson || loadingExam) return;
    setLoadingExam(true);
    setErrorMsg('');
    setQuestions([]);
    setCurrentIdx(0);
    setSpokenAnswer('');
    setCurrentGrade(null);
    setHistory([]);
    setFinished(false);

    const normalizedLesson: Lesson = {
      ...activeLesson,
      title: getRealLessonTitle(activeLesson, files),
    };

    await runAction(
      'start-oral',
      async () => {
        const res = await generateOralExamQuestions({
          lesson: normalizedLesson,
          relatedFiles,
        });
        if (!res.questions || res.questions.length === 0) {
          throw new Error('تعذر توليد أسئلة الامتحان الشفوي، حاول مرة أخرى.');
        }
        setQuestions(res.questions);
        speakArabic(`السؤال الأول: ${res.questions[0].question}`);
        return res;
      },
      (err) => {
        setErrorMsg(
          err instanceof Error ? err.message : 'حدث خطأ أثناء بدء الامتحان الشفوي.'
        );
      }
    );

    setLoadingExam(false);
  };

  const toggleRecording = () => {
    if (isRecording) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      setIsRecording(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMsg('متصفحك لا يدعم التعرف على الصوت، يمكنك كتابة إجابتك بالأسفل.');
      return;
    }

    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setErrorMsg('');
    const rec = new SpeechRec();
    rec.lang = 'ar-SA';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      let full = '';
      for (let i = 0; i < ev.results.length; i++) {
        const piece = ev.results[i]?.[0]?.transcript || '';
        full += (full ? ' ' : '') + piece.trim();
      }
      setSpokenAnswer(full.trim());
    };
    rec.onerror = () => setIsRecording(false);
    rec.onend = () => setIsRecording(false);
    recognitionRef.current = rec;
    try {
      rec.start();
      setIsRecording(true);
    } catch {
      setIsRecording(false);
      setErrorMsg('تعذر تشغيل الميكروفون، تأكد من السماح بالوصول إليه.');
    }
  };

  const currentQuestion = questions[currentIdx] || null;

  const handleGradeAnswer = async () => {
    if (!currentQuestion || !spokenAnswer.trim() || grading) return;
    if (isRecording) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      setIsRecording(false);
    }

    setGrading(true);
    setErrorMsg('');
    await runAction(
      'grade-oral',
      async () => {
        const result = await gradeOralExamAnswer({
          question: currentQuestion.question,
          modelAnswer: currentQuestion.modelAnswer,
          keyPoints: currentQuestion.keyPoints,
          studentSpokenAnswer: spokenAnswer.trim(),
        });
        setCurrentGrade(result);
        setHistory((prev) => [
          ...prev,
          {
            question: currentQuestion.question,
            studentAnswer: spokenAnswer.trim(),
            result,
          },
        ]);
        speakArabic(result.spokenFeedback);
        return result;
      },
      (err) => {
        setErrorMsg(
          err instanceof Error ? err.message : 'حدث خطأ أثناء تصحيح الإجابة.'
        );
      }
    );
    setGrading(false);
  };

  const handleNextQuestion = async () => {
    if (currentIdx + 1 < questions.length) {
      const nextIdx = currentIdx + 1;
      setCurrentIdx(nextIdx);
      setSpokenAnswer('');
      setCurrentGrade(null);
      speakArabic(`السؤال رقم ${nextIdx + 1}: ${questions[nextIdx].question}`);
      return;
    }

    setFinished(true);
    const totalScore = history.reduce(
      (sum, item) => sum + item.result.scoreOutOfTwo,
      0
    );
    const maxPossible = Math.max(1, questions.length * 2);
    const normalizedOutOfTen = Math.round((totalScore / maxPossible) * 10);
    speakArabic(`انتهى الامتحان الشفوي. درجتك النهائية هي ${normalizedOutOfTen} من 10.`);

    if (activeLesson) {
      try {
        const res = await completeOralExam({
          lessonId: activeLesson.id,
          lessonTitle: getRealLessonTitle(activeLesson, files),
          scoreOutOfTen: normalizedOutOfTen,
        });
        onMemoryUpdated(res.memory);
      } catch {
        // Non-blocking
      }
    }
  };

  const totalScoreRaw = history.reduce(
    (sum, item) => sum + item.result.scoreOutOfTwo,
    0
  );
  const finalScoreOutOfTen =
    questions.length > 0
      ? Math.round((totalScoreRaw / (questions.length * 2)) * 10)
      : 0;

  const startState = getState('start-oral');
  const gradeState = getState('grade-oral');

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      <section className="rafiqi-card p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="rafiqi-icon-box bg-[#FFC400] text-[#1A1B4A]">
            <Mic className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1A1B4A]">
              امتحان شفوي بالصوت
            </h1>
            <p className="text-base text-[#1A1B4A]/75 mt-1">
              يسألك رفيقي بالصوت، وتجيب بالميكروفون، ويوضح لك وش الصح ووش الغلط ثم يعطيك درجة من 10.
            </p>
          </div>
        </div>

        {lessons.length > 0 && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <select
              value={activeLesson?.id || ''}
              onChange={(e) => {
                onSelectLesson(e.target.value);
                setQuestions([]);
                setFinished(false);
              }}
              aria-label="اختر الدرس للامتحان الشفوي"
              className="min-h-[48px] px-4 rounded-xl border border-[#DCE8FF] bg-[#DCE8FF]/40 font-bold text-[#1A1B4A] focus:outline-none focus:border-[#1E2AD3]"
            >
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {formatLessonDropdownLabel(l, files)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void handleStartExam()}
              disabled={loadingExam || !activeLesson}
              className={`min-h-[48px] px-5 rounded-xl rafiqi-btn-primary font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${classForState(
                startState
              )}`}
            >
              {startState === 'loading' || loadingExam ? (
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
                  <Mic className="w-5 h-5 text-[#FFC400]" />
                  <span>ابدأ امتحان شفوي</span>
                </>
              )}
            </button>
          </div>
        )}
      </section>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-[#8B3DFF]/10 border border-[#8B3DFF]/30 text-[#1A1B4A] font-bold text-sm flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 text-[#8B3DFF]" />
          <span>{errorMsg}</span>
        </div>
      )}

      {lessons.length === 0 ? (
        <section className="rafiqi-card p-10 text-center space-y-4">
          <BookOpen className="w-12 h-12 text-[#1E2AD3] mx-auto" />
          <h2 className="text-xl font-extrabold text-[#1A1B4A]">
            أضف درساً أولاً لبدء الامتحان الشفوي
          </h2>
          <button
            type="button"
            onClick={onOpenAddLesson}
            className="min-h-[48px] px-6 rounded-2xl rafiqi-btn-gold font-extrabold cursor-pointer"
          >
            + أضف درس جديد
          </button>
        </section>
      ) : loadingExam ? (
        <section className="rafiqi-card p-12 text-center space-y-3">
          <Loader2 className="w-10 h-10 text-[#1E2AD3] animate-spin mx-auto" />
          <p className="text-lg font-extrabold text-[#1A1B4A]">
            يحضر رفيقي 5 أسئلة شفوية من درس «{activeLesson ? getRealLessonTitle(activeLesson, files) : ''}»...
          </p>
        </section>
      ) : finished ? (
        <section className="rafiqi-card p-8 space-y-6">
          <div className="text-center space-y-3">
            <div className="w-20 h-20 rounded-3xl bg-[#FFC400]/25 text-[#1A1B4A] flex items-center justify-center mx-auto">
              <Award className="w-10 h-10 text-[#1E2AD3]" />
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1A1B4A]">
              الدرجة النهائية: {finalScoreOutOfTen} / 10
            </h2>
            <p className="text-base text-[#1A1B4A]/75">
              أكملت جميع الأسئلة الشفوية الخمسة في درس: {activeLesson ? formatLessonDropdownLabel(activeLesson, files) : ''}
            </p>
          </div>

          <div className="space-y-3">
            {history.map((item, idx) => (
              <div
                key={idx}
                className="p-4 rounded-2xl bg-[#DCE8FF]/40 border border-[#DCE8FF] space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-extrabold text-[#1A1B4A]">
                    س{idx + 1}: {item.question}
                  </p>
                  <span className="px-3 py-1 rounded-lg bg-[#1E2AD3] text-white text-xs font-extrabold tabular-nums shrink-0">
                    {item.result.scoreOutOfTwo} / 2
                  </span>
                </div>
                <p className="text-sm text-[#1E2AD3] font-bold">
                  وش الصح: {item.result.whatWasRight}
                </p>
                <p className="text-sm text-[#8B3DFF] font-bold">
                  وش الغلط: {item.result.whatWasWrong}
                </p>
              </div>
            ))}
          </div>

          <div className="text-center">
            <button
              type="button"
              onClick={() => void handleStartExam()}
              className="min-h-[48px] px-7 rounded-2xl rafiqi-btn-primary font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-5 h-5" />
              <span>امتحان شفوي جديد</span>
            </button>
          </div>
        </section>
      ) : currentQuestion ? (
        <section className="rafiqi-card p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="px-3.5 py-1.5 rounded-xl bg-[#DCE8FF] text-[#1E2AD3] font-extrabold text-sm tabular-nums">
              السؤال {currentIdx + 1} من {questions.length}
            </span>
            <button
              type="button"
              onClick={() => speakArabic(currentQuestion.question)}
              className="min-h-[44px] px-4 rounded-xl bg-[#FFC400]/25 text-[#1A1B4A] font-bold text-sm flex items-center gap-2 hover:bg-[#FFC400] cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              <span>أعد نطق السؤال</span>
            </button>
          </div>

          <h2 className="text-xl sm:text-2xl font-extrabold text-[#1A1B4A] leading-relaxed">
            {currentQuestion.question}
          </h2>

          {!currentGrade ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={toggleRecording}
                  className={`min-h-[54px] px-6 rounded-2xl font-extrabold flex items-center gap-2.5 cursor-pointer ${
                    isRecording
                      ? 'rafiqi-btn-navy'
                      : 'rafiqi-btn-primary'
                  }`}
                >
                  {isRecording ? (
                    <>
                      <Square className="w-5 h-5 text-[#FFC400] fill-current" />
                      <span>إيقاف الميكروفون</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-5 h-5 text-[#FFC400]" />
                      <span>أجب بصوتك الآن</span>
                    </>
                  )}
                </button>
                {isRecording && (
                  <span className="text-sm font-bold text-[#8B3DFF]">
                    جاري الاستماع إلى إجابتك باللغة العربية...
                  </span>
                )}
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-bold text-[#1A1B4A]/75">
                  نص إجابتك (يظهر تلقائياً عند التحدث ويمكنك تعديله):
                </label>
                <textarea
                  rows={3}
                  value={spokenAnswer}
                  onChange={(e) => setSpokenAnswer(e.target.value)}
                  placeholder="تحدث بالميكروفون أو اكتب إجابتك هنا..."
                  className="w-full p-4 rounded-2xl border border-[#DCE8FF] bg-[#DCE8FF]/25 text-[#1A1B4A] text-base focus:outline-none focus:border-[#1E2AD3] focus:bg-white"
                />
              </div>

              <button
                type="button"
                onClick={() => void handleGradeAnswer()}
                disabled={grading || !spokenAnswer.trim()}
                className={`min-h-[48px] px-6 rounded-2xl rafiqi-btn-gold font-extrabold flex items-center gap-2 cursor-pointer disabled:opacity-50 ${classForState(
                  gradeState
                )}`}
              >
                {gradeState === 'loading' || grading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>جارٍ...</span>
                  </>
                ) : gradeState === 'success' ? (
                  <>
                    <Check className="w-5 h-5" />
                    <span>تم ✓</span>
                  </>
                ) : (
                  <span>تصحيح الإجابة بالصوت</span>
                )}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 rounded-2xl bg-[#1E2AD3] text-white">
                <span className="font-extrabold">درجة هذا السؤال:</span>
                <span className="text-2xl font-extrabold text-[#FFC400] tabular-nums">
                  {currentGrade.scoreOutOfTwo} / 2
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-5 rounded-2xl bg-[#DCE8FF] border border-[#1E2AD3]/30 space-y-1.5">
                  <div className="flex items-center gap-2 font-extrabold text-[#1E2AD3]">
                    <CheckCircle2 className="w-5 h-5" />
                    <span>وش الصح في إجابتك:</span>
                  </div>
                  <p className="text-base text-[#1A1B4A] leading-relaxed">
                    {currentGrade.whatWasRight}
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-[#FFC400]/20 border border-[#FFC400] space-y-1.5">
                  <div className="flex items-center gap-2 font-extrabold text-[#1A1B4A]">
                    <AlertTriangle className="w-5 h-5 text-[#8B3DFF]" />
                    <span>وش الغلط أو الناقص:</span>
                  </div>
                  <p className="text-base text-[#1A1B4A] leading-relaxed">
                    {currentGrade.whatWasWrong}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => speakArabic(currentGrade.spokenFeedback)}
                  className="min-h-[48px] px-4 rounded-xl bg-[#DCE8FF] text-[#1E2AD3] font-bold flex items-center gap-2 cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>اسمع التقييم مرة أخرى</span>
                </button>
                <button
                  type="button"
                  onClick={handleNextQuestion}
                  className="min-h-[48px] px-6 rounded-xl rafiqi-btn-primary font-extrabold flex items-center gap-2 cursor-pointer"
                >
                  <span>
                    {currentIdx + 1 < questions.length
                      ? 'السؤال التالي'
                      : 'عرض الدرجة النهائية من 10'}
                  </span>
                  <ArrowLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </section>
      ) : (
        <section className="rafiqi-card p-8 text-center">
          <p className="text-lg font-bold text-[#1A1B4A]">
            {activeLesson
              ? `الدرس المختار: ${formatLessonDropdownLabel(activeLesson, files)} — اضغط «ابدأ امتحان شفوي» للبدء.`
              : 'اختر درساً واضغط «ابدأ امتحان شفوي» ليبدأ رفيقي بسؤالك صوتياً.'}
          </p>
        </section>
      )}
    </div>
  );
};
