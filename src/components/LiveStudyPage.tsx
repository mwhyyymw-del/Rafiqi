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
  Check,
} from 'lucide-react';
import {
  completeLiveStudy,
  evaluateLiveStudy,
  prepareLiveStudy,
} from '../services/apiService';
import { useActionFeedback } from '../hooks/useActionFeedback';
import {
  formatLessonDropdownLabel,
  getRealLessonTitle,
} from '../utils/lessonDisplay';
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

  const { getState, classForState, runAction } = useActionFeedback(1500);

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
    if (!activeLesson || loadingSegments) return;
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

    const normalizedLesson: Lesson = {
      ...activeLesson,
      title: getRealLessonTitle(activeLesson, files),
    };

    await runAction(
      'start-live',
      async () => {
        const res = await prepareLiveStudy({
          lesson: normalizedLesson,
          relatedFiles,
        });
        if (!res.segments || res.segments.length === 0) {
          throw new Error('لم يتمكن رفيقي من تقسيم الدرس، حاول مرة أخرى.');
        }
        setSegments(res.segments);
        return res;
      },
      (err) => {
        setErrorMsg(
          err instanceof Error ? err.message : 'تعذر بدء جلسة المذاكرة الحية.'
        );
      }
    );

    setLoadingSegments(false);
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
    await runAction(
      'check-live',
      async () => {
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
        return result;
      },
      (err) => {
        setErrorMsg(
          err instanceof Error ? err.message : 'حدث خطأ أثناء تقييم الإجابة.'
        );
      }
    );
    setEvaluating(false);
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

    const correctFirstTry = Object.values(firstTryCorrectMap).filter(Boolean).length;
    setFinished(true);
    setSavingCompletion(true);
    try {
      const res = await completeLiveStudy({
        lessonId: activeLesson.id,
        lessonTitle: getRealLessonTitle(activeLesson, files),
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

  const startState = getState('start-live');
  const checkState = getState('check-live');

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      <section className="rafiqi-card p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="rafiqi-icon-box bg-[#1E2AD3] text-white">
            <Radio className="w-6 h-6 text-[#FFC400]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1A1B4A]">
              رفيقي يذاكر معي Live
            </h1>
            <p className="text-base text-[#1A1B4A]/75 mt-1">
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
              onClick={() => void handleStartSession()}
              disabled={loadingSegments || !activeLesson}
              className={`min-h-[48px] px-5 rounded-xl rafiqi-btn-primary font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${classForState(
                startState
              )}`}
            >
              {startState === 'loading' || loadingSegments ? (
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
                  <Sparkles className="w-5 h-5 text-[#FFC400]" />
                  <span>{segments.length > 0 ? 'جلسة جديدة' : 'ابدأ الجلسة الآن'}</span>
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
            أضف درساً أولاً لتبدأ المذاكرة الحية
          </h2>
          <p className="text-base text-[#1A1B4A]/70 max-w-md mx-auto">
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
          <Loader2 className="w-10 h-10 text-[#1E2AD3] animate-spin mx-auto" />
          <p className="text-lg font-extrabold text-[#1A1B4A]">
            يقوم رفيقي بتقسيم درس «{activeLesson ? getRealLessonTitle(activeLesson, files) : ''}» إلى مقاطع مركزة...
          </p>
        </section>
      ) : finished ? (
        <section className="rafiqi-card p-8 text-center space-y-6">
          <div className="w-20 h-20 rounded-3xl bg-[#FFC400]/25 text-[#1A1B4A] flex items-center justify-center mx-auto">
            <Trophy className="w-10 h-10 text-[#1E2AD3]" />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1A1B4A]">
              أحسنت! أنهيت جلسة المذاكرة الحية
            </h2>
            <p className="text-base text-[#1A1B4A]/75">
              الدرس: {activeLesson ? formatLessonDropdownLabel(activeLesson, files) : ''}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl mx-auto">
            <div className="p-4 rounded-2xl bg-[#DCE8FF]">
              <p className="text-sm font-bold text-[#1A1B4A]/70">درجتك</p>
              <p className="text-3xl font-extrabold text-[#1E2AD3] tabular-nums mt-1">
                {finalPercent}%
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#FFC400]/20">
              <p className="text-sm font-bold text-[#1A1B4A]/75">إتقان من أول مرة</p>
              <p className="text-3xl font-extrabold text-[#1A1B4A] tabular-nums mt-1">
                {correctFirstTryTotal} / {segments.length}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#8B3DFF]/15">
              <p className="text-sm font-bold text-[#8B3DFF]">المقاطع المكتملة</p>
              <p className="text-3xl font-extrabold text-[#8B3DFF] tabular-nums mt-1">
                {segments.length}
              </p>
            </div>
          </div>

          <div className="max-w-2xl mx-auto text-right p-5 rounded-2xl bg-[#DCE8FF]/40 border border-[#DCE8FF] space-y-2">
            <h3 className="font-extrabold text-[#1A1B4A] text-base">
              ملخص ما تعلمته اليوم:
            </h3>
            <ul className="space-y-1.5 text-sm sm:text-base text-[#1A1B4A]/85 list-disc pr-5">
              {segments.map((seg) => (
                <li key={seg.id}>
                  <span className="font-bold">{seg.title}:</span> {seg.explanation}
                </li>
              ))}
            </ul>
          </div>

          {savingCompletion && (
            <p className="text-sm font-bold text-[#1A1B4A]/60">
              جاري حفظ تقدمك في ذاكرة الرفيق...
            </p>
          )}

          <button
            type="button"
            onClick={() => void handleStartSession()}
            className="min-h-[48px] px-7 rounded-2xl rafiqi-btn-primary font-extrabold inline-flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-5 h-5" />
            <span>إعادة مذاكرة الدرس</span>
          </button>
        </section>
      ) : currentSegment ? (
        <div className="space-y-6">
          <section className="rafiqi-card p-5 space-y-3">
            <div className="flex items-center justify-between text-sm font-bold text-[#1A1B4A] tabular-nums">
              <span>
                المقطع {currentIndex + 1} من {segments.length}: {currentSegment.title}
              </span>
              <span>
                {Math.round(((currentIndex + 1) / segments.length) * 100)}%
              </span>
            </div>
            <div className="w-full h-3 rounded-full bg-[#DCE8FF] overflow-hidden">
              <div
                className="h-full bg-[#1E2AD3] transition-all duration-300"
                style={{
                  width: `${Math.round(((currentIndex + 1) / segments.length) * 100)}%`,
                }}
              />
            </div>
          </section>

          <section className="rafiqi-card p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#1A1B4A]">
                {currentSegment.title}
              </h2>
              <button
                type="button"
                onClick={() =>
                  speakArabic(
                    `${currentSegment.title}. ${currentSegment.explanation}. السؤال: ${currentSegment.question}`
                  )
                }
                className="min-h-[44px] px-4 rounded-xl bg-[#DCE8FF] text-[#1E2AD3] font-bold text-sm flex items-center gap-2 hover:bg-[#1E2AD3] hover:text-white cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                <span>اسمع الشرح والسؤال</span>
              </button>
            </div>

            <p className="text-base sm:text-lg text-[#1A1B4A]/90 leading-relaxed bg-[#DCE8FF]/45 p-5 rounded-2xl">
              {currentSegment.explanation}
            </p>

            {evalResult && !evalResult.isCorrect && (
              <div className="p-5 rounded-2xl bg-[#FFC400]/20 border border-[#FFC400] space-y-3">
                <div className="flex items-center gap-2 text-[#1A1B4A] font-extrabold">
                  <XCircle className="w-5 h-5 text-[#8B3DFF] shrink-0" />
                  <span>{evalResult.feedback}</span>
                </div>
                <div>
                  <p className="text-sm font-extrabold text-[#1A1B4A]">
                    شرح أبسط بنفس الفكرة:
                  </p>
                  <p className="text-base text-[#1A1B4A]/90 mt-1 leading-relaxed">
                    {evalResult.simplerExplanation}
                  </p>
                </div>
                {evalResult.newExample && (
                  <div className="p-3.5 rounded-xl bg-white border border-[#FFC400]">
                    <p className="text-sm font-extrabold text-[#8B3DFF]">
                      مثال جديد يوضحها:
                    </p>
                    <p className="text-base text-[#1A1B4A]/90 mt-1">
                      {evalResult.newExample}
                    </p>
                  </div>
                )}
              </div>
            )}

            {evalResult && evalResult.isCorrect && (
              <div className="p-5 rounded-2xl bg-[#DCE8FF] border-2 border-[#1E2AD3] space-y-3">
                <div className="flex items-center gap-2 text-[#1A1B4A] font-extrabold text-lg">
                  <CheckCircle2 className="w-6 h-6 text-[#1E2AD3] shrink-0" />
                  <span>{evalResult.feedback}</span>
                </div>
                {evalResult.simplerExplanation && (
                  <p className="text-sm sm:text-base text-[#1A1B4A]/85">
                    {evalResult.simplerExplanation}
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleAdvanceSegment}
                  className="min-h-[48px] px-6 rounded-xl rafiqi-btn-primary font-extrabold inline-flex items-center gap-2 cursor-pointer"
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

            {(!evalResult || !evalResult.isCorrect) && (
              <div className="pt-4 border-t border-[#DCE8FF] space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-extrabold text-[#1E2AD3]">
                    سؤال المقطع:
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowHint((v) => !v)}
                    className="min-h-[40px] px-3 rounded-xl bg-[#DCE8FF] text-[#1A1B4A] font-bold text-xs flex items-center gap-1.5 hover:bg-[#FFC400] cursor-pointer"
                  >
                    <Lightbulb className="w-4 h-4 text-[#1E2AD3]" />
                    <span>{showHint ? 'إخفاء التلميح' : 'تلميح'}</span>
                  </button>
                </div>

                <p className="text-lg font-bold text-[#1A1B4A]">
                  {currentSegment.question}
                </p>

                {showHint && (
                  <p className="text-sm font-medium text-[#8B3DFF] bg-[#8B3DFF]/10 p-3 rounded-xl">
                    تلميح: {currentSegment.hint}
                  </p>
                )}

                <div className="space-y-3">
                  <textarea
                    rows={3}
                    value={answerText}
                    onChange={(e) => setAnswerText(e.target.value)}
                    placeholder="اكتب إجابتك هنا أو استخدم زر الميكروفون..."
                    className="w-full p-4 rounded-2xl border border-[#DCE8FF] bg-[#DCE8FF]/25 text-[#1A1B4A] text-base focus:outline-none focus:border-[#1E2AD3] focus:bg-white"
                  />

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={toggleMic}
                      className={`min-h-[48px] px-4 rounded-xl font-bold flex items-center gap-2 cursor-pointer ${
                        isRecording
                          ? 'rafiqi-btn-navy'
                          : 'bg-[#DCE8FF] text-[#1E2AD3] hover:bg-[#1E2AD3] hover:text-white'
                      }`}
                    >
                      {isRecording ? (
                        <>
                          <Square className="w-4 h-4 text-[#FFC400] fill-current" />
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
                      onClick={() => void handleCheckAnswer()}
                      disabled={evaluating || !answerText.trim()}
                      className={`min-h-[48px] px-6 rounded-xl rafiqi-btn-primary font-extrabold flex items-center gap-2 cursor-pointer disabled:opacity-50 ${classForState(
                        checkState
                      )}`}
                    >
                      {checkState === 'loading' || evaluating ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>جارٍ...</span>
                        </>
                      ) : checkState === 'success' ? (
                        <>
                          <Check className="w-4 h-4" />
                          <span>تم ✓</span>
                        </>
                      ) : (
                        <span>
                          {retryCountOnSegment > 0 ? 'أعد التحقق من إجابتي' : 'تحقق من إجابتي'}
                        </span>
                      )}
                    </button>

                    {retryCountOnSegment >= 2 && (
                      <button
                        type="button"
                        onClick={handleAdvanceSegment}
                        className="min-h-[48px] px-4 rounded-xl bg-[#DCE8FF] text-[#1A1B4A] font-bold text-sm hover:bg-[#1E2AD3] hover:text-white cursor-pointer"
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
          <p className="text-lg font-bold text-[#1A1B4A]">
            {activeLesson
              ? `الدرس المختار: ${formatLessonDropdownLabel(activeLesson, files)} — اضغط «ابدأ الجلسة الآن» للمذاكرة خطوة بخطوة.`
              : 'اختر درساً من الأعلى واضغط «ابدأ الجلسة الآن» للمذاكرة خطوة بخطوة مع رفيقي.'}
          </p>
        </section>
      )}
    </div>
  );
};
