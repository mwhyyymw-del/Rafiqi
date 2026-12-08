import React, { useEffect, useRef, useState } from 'react';
import {
  Radio,
  BookOpen,
  CheckCircle2,
  XCircle,
  Loader2,
  Mic,
  Square,
  Volume2,
  ArrowLeft,
  RotateCcw,
  Sparkles,
  Trophy,
  Lightbulb,
  AlertCircle,
} from 'lucide-react';
import {
  completeLiveStudy,
  evaluateLiveStudy,
  prepareLiveStudy,
} from '../services/apiService';
import type {
  Lesson,
  LiveStudyEvalResult,
  LiveStudySegment,
  StudentFile,
  StudentMemoryData,
} from '../types';

interface LiveStudyPageProps {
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

export const LiveStudyPage: React.FC<LiveStudyPageProps> = ({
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

  const [segments, setSegments] = useState<LiveStudySegment[]>([]);
  const [loadingSegments, setLoadingSegments] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answerText, setAnswerText] = useState('');
  const [evaluating, setEvaluating] = useState(false);
  const [evalResult, setEvalResult] = useState<LiveStudyEvalResult | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [retryCountOnSegment, setRetryCountOnSegment] = useState(0);
  const [firstTryCorrectMap, setFirstTryCorrectMap] = useState<Record<number, boolean>>({});
  const [completedSegments, setCompletedSegments] = useState(0);
  const [finished, setFinished] = useState(false);
  const [savingCompletion, setSavingCompletion] = useState(false);

  const [isRecording, setIsRecording] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup errors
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

  const handleStartSession = async () => {
    if (!activeLesson) return;
    setLoadingSegments(true);
    setErrorMsg('');
    setSegments([]);
    setCurrentIndex(0);
    setAnswerText('');
    setEvalResult(null);
    setShowHint(false);
    setRetryCountOnSegment(0);
    setFirstTryCorrectMap({});
    setCompletedSegments(0);
    setFinished(false);

    try {
      const res = await prepareLiveStudy({
        lesson: activeLesson,
        relatedFiles,
      });
      if (!res.segments || res.segments.length === 0) {
        throw new Error('لم يتمكن رفيقي من تقسيم الدرس، حاول مرة أخرى.');
      }
      setSegments(res.segments);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر بدء جلسة المذاكرة الحية.'
      );
    } finally {
      setLoadingSegments(false);
    }
  };

  const toggleMic = () => {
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
      setErrorMsg('متصفحك لا يدعم الإملاء الصوتي، يمكنك كتابة إجابتك مباشرة.');
      return;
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
      setAnswerText(full.trim());
    };
    rec.onerror = () => {
      setIsRecording(false);
    };
    rec.onend = () => {
      setIsRecording(false);
    };
    recognitionRef.current = rec;
    try {
      rec.start();
      setIsRecording(true);
    } catch {
      setIsRecording(false);
      setErrorMsg('تعذر تشغيل الميكروفون، تأكد من منح الإذن في المتصفح.');
    }
  };

  const currentSegment = segments[currentIndex] || null;

  const handleCheckAnswer = async () => {
    if (!currentSegment || !answerText.trim() || evaluating) return;
    if (isRecording) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      setIsRecording(false);
    }

    setEvaluating(true);
    setErrorMsg('');
    try {
      const result = await evaluateLiveStudy({
        segmentTitle: currentSegment.title,
        explanation: currentSegment.explanation,
        question: currentSegment.question,
        expectedAnswer: currentSegment.expectedAnswer,
        studentAnswer: answerText.trim(),
      });
      setEvalResult(result);
      if (result.isCorrect) {
        setFirstTryCorrectMap((prev) =>
          prev[currentIndex] !== undefined
            ? prev
            : { ...prev, [currentIndex]: retryCountOnSegment === 0 }
        );
      } else {
        setFirstTryCorrectMap((prev) => ({ ...prev, [currentIndex]: false }));
        setRetryCountOnSegment((c) => c + 1);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'حدث خطأ أثناء تقييم الإجابة.'
      );
    } finally {
      setEvaluating(false);
    }
  };

  const handleAdvanceSegment = async () => {
    if (!activeLesson || segments.length === 0) return;
    const nextCompleted = completedSegments + 1;
    setCompletedSegments(nextCompleted);

    if (currentIndex + 1 < segments.length) {
      setCurrentIndex((i) => i + 1);
      setAnswerText('');
      setEvalResult(null);
      setShowHint(false);
      setRetryCountOnSegment(0);
      return;
    }

    // Finish session & record in Companion Memory
    const correctFirstTry = Object.values(firstTryCorrectMap).filter(Boolean).length;
    setFinished(true);
    setSavingCompletion(true);
    try {
      const res = await completeLiveStudy({
        lessonId: activeLesson.id,
        lessonTitle: activeLesson.title,
        correctCount: correctFirstTry,
        totalCount: segments.length,
      });
      onMemoryUpdated(res.memory);
    } catch {
      // Keep UI summary visible even if memory sync fails silently
    } finally {
      setSavingCompletion(false);
    }
  };

  const correctFirstTryTotal = Object.values(firstTryCorrectMap).filter(Boolean).length;
  const finalPercent =
    segments.length > 0
      ? Math.round((correctFirstTryTotal / segments.length) * 100)
      : 0;

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      {/* Header Banner */}
      <section className="rafiqi-card p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#1E2BD6] text-white flex items-center justify-center shrink-0 shadow-sm">
            <Radio className="w-7 h-7 text-[#FFC107]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F1B4C]">
              رفيقي يذاكر معي Live
            </h1>
            <p className="text-base text-[#0F1B4C]/75 mt-1">
              نشرح الدرس مقطعاً مقطعاً، ونتأكد من فهمك بسؤال بعد كل جزء مع تبسيط فوري إذا احتجت.
            </p>
          </div>
        </div>

        {lessons.length > 0 && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <select
              value={activeLesson?.id || ''}
              onChange={(e) => {
                onSelectLesson(e.target.value);
                setSegments([]);
                setFinished(false);
              }}
              aria-label="اختر الدرس للمذاكرة الحية"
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
              onClick={handleStartSession}
              disabled={loadingSegments || !activeLesson}
              className="min-h-[48px] px-5 rounded-xl rafiqi-btn-primary font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {loadingSegments ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Sparkles className="w-5 h-5 text-[#FFC107]" />
              )}
              <span>{segments.length > 0 ? 'جلسة جديدة' : 'ابدأ الجلسة الآن'}</span>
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
            أضف درساً أولاً لتبدأ المذاكرة الحية
          </h2>
          <p className="text-base text-[#0F1B4C]/70 max-w-md mx-auto">
            أضف رابط فيديو أو ملخص درس، وسيقوم رفيقي بتقسيمه إلى مقاطع سهلة مع أسئلة تفاعلية.
          </p>
          <button
            type="button"
            onClick={onOpenAddLesson}
            className="min-h-[48px] px-6 rounded-2xl rafiqi-btn-gold font-extrabold cursor-pointer"
          >
            + أضف درس جديد
          </button>
        </section>
      ) : loadingSegments ? (
        <section className="rafiqi-card p-12 text-center space-y-3">
          <Loader2 className="w-10 h-10 text-[#1E2BD6] animate-spin mx-auto" />
          <p className="text-lg font-extrabold text-[#0F1B4C]">
            يقوم رفيقي بتقسيم الدرس إلى مقاطع مركزة...
          </p>
        </section>
      ) : finished ? (
        <section className="rafiqi-card p-8 text-center space-y-6">
          <div className="w-20 h-20 rounded-3xl bg-[#FFC107]/20 text-[#0F1B4C] flex items-center justify-center mx-auto">
            <Trophy className="w-10 h-10 text-[#F5B500]" />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F1B4C]">
              أحسنت! أنهيت جلسة المذاكرة الحية
            </h2>
            <p className="text-base text-[#0F1B4C]/75">
              الدرس: {activeLesson?.title}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl mx-auto">
            <div className="p-4 rounded-2xl bg-[#E6F2FA]/70">
              <p className="text-sm font-bold text-[#0F1B4C]/70">درجتك</p>
              <p className="text-3xl font-extrabold text-[#1E2BD6] tabular-nums mt-1">
                {finalPercent}%
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-emerald-50">
              <p className="text-sm font-bold text-emerald-900/75">إتقان من أول مرة</p>
              <p className="text-3xl font-extrabold text-emerald-700 tabular-nums mt-1">
                {correctFirstTryTotal} / {segments.length}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#7C3AED]/10">
              <p className="text-sm font-bold text-[#7C3AED]">المقاطع المكتملة</p>
              <p className="text-3xl font-extrabold text-[#7C3AED] tabular-nums mt-1">
                {segments.length}
              </p>
            </div>
          </div>

          <div className="max-w-2xl mx-auto text-right p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <h3 className="font-extrabold text-[#0F1B4C] text-base">
              ملخص ما تعلمته اليوم:
            </h3>
            <ul className="space-y-1.5 text-sm sm:text-base text-[#0F1B4C]/85 list-disc pr-5">
              {segments.map((seg) => (
                <li key={seg.id}>
                  <span className="font-bold">{seg.title}:</span> {seg.explanation}
                </li>
              ))}
            </ul>
          </div>

          {savingCompletion && (
            <p className="text-sm font-bold text-[#0F1B4C]/60">
              جاري حفظ تقدمك في ذاكرة الرفيق...
            </p>
          )}

          <button
            type="button"
            onClick={handleStartSession}
            className="min-h-[48px] px-7 rounded-2xl rafiqi-btn-primary font-extrabold inline-flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-5 h-5" />
            <span>إعادة مذاكرة الدرس</span>
          </button>
        </section>
      ) : currentSegment ? (
        <div className="space-y-6">
          {/* Progress Tracker */}
          <section className="rafiqi-card p-5 space-y-3">
            <div className="flex items-center justify-between text-sm font-bold text-[#0F1B4C] tabular-nums">
              <span>
                المقطع {currentIndex + 1} من {segments.length}: {currentSegment.title}
              </span>
              <span>
                {Math.round(((currentIndex + 1) / segments.length) * 100)}%
              </span>
            </div>
            <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-[#1E2BD6] transition-all duration-300"
                style={{
                  width: `${Math.round(((currentIndex + 1) / segments.length) * 100)}%`,
                }}
              />
            </div>
          </section>

          {/* Explanation Card */}
          <section className="rafiqi-card p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F1B4C]">
                {currentSegment.title}
              </h2>
              <button
                type="button"
                onClick={() =>
                  speakArabic(
                    `${currentSegment.title}. ${currentSegment.explanation}. السؤال: ${currentSegment.question}`
                  )
                }
                className="min-h-[44px] px-4 rounded-xl bg-[#E6F2FA] text-[#1E2BD6] font-bold text-sm flex items-center gap-2 hover:bg-[#D4EBF8] cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                <span>اسمع الشرح والسؤال</span>
              </button>
            </div>

            <p className="text-base sm:text-lg text-[#0F1B4C]/90 leading-relaxed bg-[#E6F2FA]/45 p-5 rounded-2xl">
              {currentSegment.explanation}
            </p>

            {/* Re-explanation if previous attempt was wrong */}
            {evalResult && !evalResult.isCorrect && (
              <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 space-y-3">
                <div className="flex items-center gap-2 text-amber-900 font-extrabold">
                  <XCircle className="w-5 h-5 text-amber-700 shrink-0" />
                  <span>{evalResult.feedback}</span>
                </div>
                <div>
                  <p className="text-sm font-extrabold text-[#0F1B4C]">
                    شرح أبسط بنفس الفكرة:
                  </p>
                  <p className="text-base text-[#0F1B4C]/90 mt-1 leading-relaxed">
                    {evalResult.simplerExplanation}
                  </p>
                </div>
                {evalResult.newExample && (
                  <div className="p-3.5 rounded-xl bg-white border border-amber-200">
                    <p className="text-sm font-extrabold text-[#7C3AED]">
                      مثال جديد يوضحها:
                    </p>
                    <p className="text-base text-[#0F1B4C]/90 mt-1">
                      {evalResult.newExample}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Success Feedback */}
            {evalResult && evalResult.isCorrect && (
              <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-3">
                <div className="flex items-center gap-2 text-emerald-900 font-extrabold text-lg">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                  <span>{evalResult.feedback}</span>
                </div>
                {evalResult.simplerExplanation && (
                  <p className="text-sm sm:text-base text-emerald-900/85">
                    {evalResult.simplerExplanation}
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleAdvanceSegment}
                  className="min-h-[48px] px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>
                    {currentIndex + 1 < segments.length
                      ? 'الانتقال للمقطع التالي'
                      : 'إنهاء الجلسة وعرض الدرجة'}
                  </span>
                  <ArrowLeft className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Question Box */}
            {(!evalResult || !evalResult.isCorrect) && (
              <div className="pt-4 border-t border-slate-100 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-extrabold text-[#1E2BD6]">
                    سؤال المقطع:
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowHint((v) => !v)}
                    className="min-h-[40px] px-3 rounded-xl bg-slate-100 text-[#0F1B4C]/80 font-bold text-xs flex items-center gap-1.5 hover:bg-slate-200 cursor-pointer"
                  >
                    <Lightbulb className="w-4 h-4 text-[#FFC107]" />
                    <span>{showHint ? 'إخفاء التلميح' : 'تلميح'}</span>
                  </button>
                </div>

                <p className="text-lg font-bold text-[#0F1B4C]">
                  {currentSegment.question}
                </p>

                {showHint && (
                  <p className="text-sm font-medium text-[#7C3AED] bg-[#7C3AED]/8 p-3 rounded-xl">
                    تلميح: {currentSegment.hint}
                  </p>
                )}

                <div className="space-y-3">
                  <textarea
                    rows={3}
                    value={answerText}
                    onChange={(e) => setAnswerText(e.target.value)}
                    placeholder="اكتب إجابتك هنا أو استخدم زر الميكروفون..."
                    className="w-full p-4 rounded-2xl border border-[#0F1B4C]/15 bg-white text-[#0F1B4C] text-base focus:outline-none focus:border-[#1E2BD6]"
                  />

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={toggleMic}
                      className={`min-h-[48px] px-4 rounded-xl font-bold flex items-center gap-2 cursor-pointer ${
                        isRecording
                          ? 'bg-red-600 text-white'
                          : 'bg-[#E6F2FA] text-[#1E2BD6] hover:bg-[#D4EBF8]'
                      }`}
                    >
                      {isRecording ? (
                        <>
                          <Square className="w-4 h-4 fill-current" />
                          <span>إيقاف التسجيل</span>
                        </>
                      ) : (
                        <>
                          <Mic className="w-4 h-4" />
                          <span>أجب بصوتك</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleCheckAnswer}
                      disabled={evaluating || !answerText.trim()}
                      className="min-h-[48px] px-6 rounded-xl rafiqi-btn-primary font-extrabold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {evaluating && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>
                        {retryCountOnSegment > 0 ? 'أعد التحقق من إجابتي' : 'تحقق من إجابتي'}
                      </span>
                    </button>

                    {retryCountOnSegment >= 2 && (
                      <button
                        type="button"
                        onClick={handleAdvanceSegment}
                        className="min-h-[48px] px-4 rounded-xl bg-slate-100 text-[#0F1B4C] font-bold text-sm hover:bg-slate-200 cursor-pointer"
                      >
                        تخطي للمقطع التالي
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      ) : (
        <section className="rafiqi-card p-8 text-center space-y-4">
          <p className="text-lg font-bold text-[#0F1B4C]">
            اختر درساً من الأعلى واضغط «ابدأ الجلسة الآن» للمذاكرة خطوة بخطوة مع رفيقي.
          </p>
        </section>
      )}
    </div>
  );
};
