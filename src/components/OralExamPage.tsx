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
} from 'lucide-react';
import {
  completeOralExam,
  generateOralExamQuestions,
  gradeOralExamAnswer,
} from '../services/apiService';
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

    try {
      const res = await generateOralExamQuestions({
        lesson: activeLesson,
        relatedFiles,
      });
      if (!res.questions || res.questions.length === 0) {
        throw new Error('تعذر توليد أسئلة الامتحان الشفوي، حاول مرة أخرى.');
      }
      setQuestions(res.questions);
      speakArabic(`السؤال الأول: ${res.questions[0].question}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'حدث خطأ أثناء بدء الامتحان الشفوي.'
      );
    } finally {
      setLoadingExam(false);
    }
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
    try {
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
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'حدث خطأ أثناء تصحيح الإجابة.'
      );
    } finally {
      setGrading(false);
    }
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
          lessonTitle: activeLesson.title,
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

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      <section className="rafiqi-card p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#FFC107] text-[#0F1B4C] flex items-center justify-center shrink-0 shadow-sm">
            <Mic className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F1B4C]">
              امتحان شفوي بالصوت
            </h1>
            <p className="text-base text-[#0F1B4C]/75 mt-1">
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
              className="min-h-[48px] px-4 rounded-xl border border-[#0F1B4C]/15 bg-[#E6F2FA]/60 font-bold text-[#0F1B4C] focus:outline-none focus:border-[#1E2BD6]"
            >
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleStartExam}
              disabled={loadingExam || !activeLesson}
              className="min-h-[48px] px-5 rounded-xl rafiqi-btn-primary font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {loadingExam ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Mic className="w-5 h-5 text-[#FFC107]" />
              )}
              <span>ابدأ امتحان شفوي</span>
            </button>
          </div>
        )}
      </section>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 font-bold text-sm flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {lessons.length === 0 ? (
        <section className="rafiqi-card p-10 text-center space-y-4">
          <BookOpen className="w-12 h-12 text-[#1E2BD6] mx-auto" />
          <h2 className="text-xl font-extrabold text-[#0F1B4C]">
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
          <Loader2 className="w-10 h-10 text-[#1E2BD6] animate-spin mx-auto" />
          <p className="text-lg font-extrabold text-[#0F1B4C]">
            يحضر رفيقي 5 أسئلة شفوية من درسك...
          </p>
        </section>
      ) : finished ? (
        <section className="rafiqi-card p-8 space-y-6">
          <div className="text-center space-y-3">
            <div className="w-20 h-20 rounded-3xl bg-[#FFC107]/20 text-[#0F1B4C] flex items-center justify-center mx-auto">
              <Award className="w-10 h-10 text-[#1E2BD6]" />
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F1B4C]">
              الدرجة النهائية: {finalScoreOutOfTen} / 10
            </h2>
            <p className="text-base text-[#0F1B4C]/75">
              أكملت جميع الأسئلة الشفوية الخمسة في درس: {activeLesson?.title}
            </p>
          </div>

          <div className="space-y-3">
            {history.map((item, idx) => (
              <div
                key={idx}
                className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-extrabold text-[#0F1B4C]">
                    س{idx + 1}: {item.question}
                  </p>
                  <span className="px-3 py-1 rounded-lg bg-[#1E2BD6] text-white text-xs font-extrabold tabular-nums shrink-0">
                    {item.result.scoreOutOfTwo} / 2
                  </span>
                </div>
                <p className="text-sm text-emerald-700 font-bold">
                  وش الصح: {item.result.whatWasRight}
                </p>
                <p className="text-sm text-amber-800 font-bold">
                  وش الغلط: {item.result.whatWasWrong}
                </p>
              </div>
            ))}
          </div>

          <div className="text-center">
            <button
              type="button"
              onClick={handleStartExam}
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
            <span className="px-3.5 py-1.5 rounded-xl bg-[#E6F2FA] text-[#1E2BD6] font-extrabold text-sm tabular-nums">
              السؤال {currentIdx + 1} من {questions.length}
            </span>
            <button
              type="button"
              onClick={() => speakArabic(currentQuestion.question)}
              className="min-h-[44px] px-4 rounded-xl bg-[#FFC107]/25 text-[#0F1B4C] font-bold text-sm flex items-center gap-2 hover:bg-[#FFC107]/40 cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              <span>أعد نطق السؤال</span>
            </button>
          </div>

          <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F1B4C] leading-relaxed">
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
                      ? 'bg-red-600 text-white'
                      : 'rafiqi-btn-primary'
                  }`}
                >
                  {isRecording ? (
                    <>
                      <Square className="w-5 h-5 fill-current" />
                      <span>إيقاف الميكروفون</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-5 h-5 text-[#FFC107]" />
                      <span>أجب بصوتك الآن</span>
                    </>
                  )}
                </button>
                {isRecording && (
                  <span className="text-sm font-bold text-red-600">
                    جاري الاستماع إلى إجابتك باللغة العربية...
                  </span>
                )}
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-bold text-[#0F1B4C]/75">
                  نص إجابتك (يظهر تلقائياً عند التحدث ويمكنك تعديله):
                </label>
                <textarea
                  rows={3}
                  value={spokenAnswer}
                  onChange={(e) => setSpokenAnswer(e.target.value)}
                  placeholder="تحدث بالميكروفون أو اكتب إجابتك هنا..."
                  className="w-full p-4 rounded-2xl border border-[#0F1B4C]/15 bg-white text-[#0F1B4C] text-base focus:outline-none focus:border-[#1E2BD6]"
                />
              </div>

              <button
                type="button"
                onClick={handleGradeAnswer}
                disabled={grading || !spokenAnswer.trim()}
                className="min-h-[48px] px-6 rounded-2xl rafiqi-btn-gold font-extrabold flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {grading && <Loader2 className="w-5 h-5 animate-spin" />}
                <span>تصحيح الإجابة بالصوت</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 rounded-2xl bg-[#1E2BD6] text-white">
                <span className="font-extrabold">درجة هذا السؤال:</span>
                <span className="text-2xl font-extrabold text-[#FFC107] tabular-nums">
                  {currentGrade.scoreOutOfTwo} / 2
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-1.5">
                  <div className="flex items-center gap-2 font-extrabold text-emerald-800">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    <span>وش الصح في إجابتك:</span>
                  </div>
                  <p className="text-base text-emerald-950 leading-relaxed">
                    {currentGrade.whatWasRight}
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 space-y-1.5">
                  <div className="flex items-center gap-2 font-extrabold text-amber-900">
                    <AlertTriangle className="w-5 h-5 text-amber-600" />
                    <span>وش الغلط أو الناقص:</span>
                  </div>
                  <p className="text-base text-amber-950 leading-relaxed">
                    {currentGrade.whatWasWrong}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => speakArabic(currentGrade.spokenFeedback)}
                  className="min-h-[48px] px-4 rounded-xl bg-[#E6F2FA] text-[#1E2BD6] font-bold flex items-center gap-2 cursor-pointer"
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
          <p className="text-lg font-bold text-[#0F1B4C]">
            اختر درساً واضغط «ابدأ امتحان شفوي» ليبدأ رفيقي بسؤالك صوتياً.
          </p>
        </section>
      )}
    </div>
  );
};
