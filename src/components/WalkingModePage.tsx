import React, { useEffect, useRef, useState } from 'react';
import {
  Footprints,
  Play,
  Square,
  Mic,
  Volume2,
  Loader2,
  AlertCircle,
  BookOpen,
  SkipForward,
  CheckCircle2,
} from 'lucide-react';
import {
  AI_BUSY_MESSAGE,
  evaluateWalkingAnswer,
  logStudyAlarmMinutes,
  prepareWalkingStudy,
} from '../services/apiService';
import { useActionFeedback } from '../hooks/useActionFeedback';
import {
  formatLessonDropdownLabel,
  getRealLessonTitle,
} from '../utils/lessonDisplay';
import type { Lesson, StudentFile, WalkingStudyStep } from '../types';

interface WalkingModePageProps {
  lessons: Lesson[];
  files: StudentFile[];
  selectedLessonId: string | null;
  onSelectLesson: (id: string) => void;
  onGoToLessons: () => void;
}

interface SpeechRecLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

export const WalkingModePage: React.FC<WalkingModePageProps> = ({
  lessons,
  files,
  selectedLessonId,
  onSelectLesson,
  onGoToLessons,
}) => {
  const [chosenId, setChosenId] = useState<string>(
    selectedLessonId || lessons[0]?.id || ''
  );
  const [steps, setSteps] = useState<WalkingStudyStep[]>([]);
  const [stepIdx, setStepIdx] = useState(0);
  const [walkingActive, setWalkingActive] = useState(false);
  const [phase, setPhase] = useState<
    'idle' | 'reading' | 'question' | 'feedback' | 'summary'
  >('idle');

  const [elapsedSec, setElapsedSec] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [countdownToQuiz, setCountdownToQuiz] = useState(120);

  const [listening, setListening] = useState(false);
  const [spokenAnswer, setSpokenAnswer] = useState('');
  const [voiceFeedback, setVoiceFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [summaryMinutes, setSummaryMinutes] = useState(0);

  const recRef = useRef<SpeechRecLike | null>(null);
  const { getState, classForState, runAction } = useActionFeedback(1500);

  useEffect(() => {
    if (!chosenId && lessons[0]?.id) {
      setChosenId(lessons[0].id);
    }
  }, [lessons, chosenId]);

  const activeLesson = lessons.find((l) => l.id === chosenId) || null;
  const relatedFiles = files.filter((f) =>
    activeLesson ? f.lessonId === activeLesson.id || !f.lessonId : false
  );

  const speakArabic = (text: string, onDone?: () => void) => {
    if (!('speechSynthesis' in window)) {
      onDone?.();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'ar-SA';
      utter.rate = 0.96;
      const voices = window.speechSynthesis.getVoices();
      const arVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ar'));
      if (arVoice) utter.voice = arVoice;
      utter.onend = () => onDone?.();
      window.speechSynthesis.speak(utter);
    } catch {
      onDone?.();
    }
  };

  // Walking elapsed timer + 2-minute spoken question trigger
  useEffect(() => {
    if (!walkingActive) return;
    const id = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
      if (phase === 'reading') {
        setCountdownToQuiz((c) => {
          if (c <= 1) {
            const currentStep = steps[stepIdx];
            if (currentStep) {
              setPhase('question');
              speakArabic(`سؤال سريع وأنت تمشي: ${currentStep.quickQuestion}`);
            }
            return 120;
          }
          return c - 1;
        });
      }
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walkingActive, phase, stepIdx, steps]);

  useEffect(() => {
    return () => {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      recRef.current?.stop();
    };
  }, []);

  const handleStartWalking = async () => {
    if (!activeLesson) return;
    setErrorMsg('');
    setCorrectCount(0);
    setAnsweredCount(0);
    setElapsedSec(0);
    setSpokenAnswer('');
    setVoiceFeedback('');

    await runAction(
      'start-walking',
      async () => {
        const res = await prepareWalkingStudy({
          lesson: {
            ...activeLesson,
            title: getRealLessonTitle(activeLesson, files),
          },
          relatedFiles,
        });
        if (!res.steps.length) {
          throw new Error('تعذر تجهيز فقرات المشي لهذا الدرس.');
        }
        setSteps(res.steps);
        setStepIdx(0);
        setWalkingActive(true);
        setPhase('reading');
        setCountdownToQuiz(120);
        speakArabic(
          `أهلاً بك في وضع المشي! سنراجع معاً درس ${getRealLessonTitle(
            activeLesson,
            files
          )}. ${res.steps[0].spokenText}`
        );
        return res;
      },
      (err) => {
        setErrorMsg(err instanceof Error ? err.message : AI_BUSY_MESSAGE);
      }
    );
  };

  const handleTriggerQuestionNow = () => {
    const currentStep = steps[stepIdx];
    if (!currentStep) return;
    setPhase('question');
    setSpokenAnswer('');
    setVoiceFeedback('');
    setCountdownToQuiz(120);
    speakArabic(`سؤال سريع وأنت تمشي: ${currentStep.quickQuestion}`);
  };

  const handleToggleMic = () => {
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }

    const WinSpeech =
      (window as unknown as {
        SpeechRecognition?: new () => SpeechRecLike;
        webkitSpeechRecognition?: new () => SpeechRecLike;
      }).SpeechRecognition ||
      (window as unknown as {
        webkitSpeechRecognition?: new () => SpeechRecLike;
      }).webkitSpeechRecognition;

    if (!WinSpeech) {
      setErrorMsg('متصفحك لا يدعم التعرف على الصوت، يمكنك كتابة الإجابة أدناه.');
      return;
    }

    setErrorMsg('');
    try {
      const rec = new WinSpeech();
      rec.lang = 'ar-SA';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        setSpokenAnswer(transcript);
      };
      rec.onerror = () => {
        setListening(false);
      };
      rec.onend = () => {
        setListening(false);
      };
      recRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const handleSubmitVoiceAnswer = async () => {
    const currentStep = steps[stepIdx];
    if (!currentStep || !spokenAnswer.trim()) return;
    setErrorMsg('');

    await runAction(
      'eval-walking',
      async () => {
        const res = await evaluateWalkingAnswer({
          question: currentStep.quickQuestion,
          expectedAnswer: currentStep.expectedAnswer,
          simpleVoiceExplanation: currentStep.simpleVoiceExplanation,
          studentSpokenAnswer: spokenAnswer.trim(),
        });
        setAnsweredCount((c) => c + 1);
        if (res.isCorrect) {
          setCorrectCount((c) => c + 1);
        }
        setVoiceFeedback(res.voiceReply);
        setPhase('feedback');
        speakArabic(res.voiceReply);
        return res;
      },
      (err) => {
        setErrorMsg(err instanceof Error ? err.message : AI_BUSY_MESSAGE);
      }
    );
  };

  const handleNextSegment = () => {
    const nextIdx = stepIdx + 1;
    if (nextIdx >= steps.length) {
      void handleStopWalking();
      return;
    }
    setStepIdx(nextIdx);
    setPhase('reading');
    setSpokenAnswer('');
    setVoiceFeedback('');
    setCountdownToQuiz(120);
    speakArabic(steps[nextIdx].spokenText);
  };

  const handleStopWalking = async () => {
    setWalkingActive(false);
    setPhase('summary');
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    const mins = Math.max(1, Math.round(elapsedSec / 60));
    setSummaryMinutes(mins);
    const title = activeLesson
      ? getRealLessonTitle(activeLesson, files)
      : 'مذاكرة أثناء المشي';
    try {
      await logStudyAlarmMinutes({
        minutes: mins,
        lessonId: activeLesson?.id || null,
        lessonTitle: `مشي: ${title}`,
      });
    } catch {
      // Non-blocking
    }
    speakArabic(
      `انتهت جلسة المشي! ذاكرت اليوم ${mins} دقيقة وأجبت على ${correctCount} أسئلة بشكل صحيح.`
    );
  };

  const startState = getState('start-walking');
  const evalState = getState('eval-walking');
  const currentStep = steps[stepIdx];

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      <section className="rafiqi-card p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="rafiqi-icon-box w-14 h-14 bg-[#1E2AD3] text-white">
            <Footprints className="w-7 h-7 text-[#FFC400]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1A1B4A]">
              ذاكر معي وأنا أمشي (وضع المشي)
            </h1>
            <p className="text-base text-[#1A1B4A]/75 mt-1">
              واجهة عالية التباين بأزرار كبيرة: يقرأ رفيقي درسك بصوته، وكل دقيقتين يسألك بالصوت ليحفزك.
            </p>
          </div>
        </div>
      </section>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-[#FFC400]/20 border border-[#FFC400] text-[#1A1B4A] font-bold text-sm flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 text-[#1E2AD3]" />
          <span>{errorMsg}</span>
        </div>
      )}

      {lessons.length === 0 ? (
        <section className="rafiqi-card p-10 text-center space-y-4">
          <div className="rafiqi-icon-box w-14 h-14 bg-[#DCE8FF] text-[#1E2AD3] mx-auto">
            <BookOpen className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-extrabold text-[#1A1B4A]">
            ارفع درس أولاً من صفحة إدارة دروسي
          </h2>
          <button
            type="button"
            onClick={onGoToLessons}
            className="min-h-[52px] px-7 rounded-2xl rafiqi-btn-primary font-extrabold cursor-pointer"
          >
            الذهاب إلى إدارة دروسي
          </button>
        </section>
      ) : phase === 'idle' ? (
        <section className="rafiqi-card p-6 sm:p-8 space-y-5">
          <div className="space-y-2">
            <label className="block text-base font-extrabold text-[#1A1B4A]">
              اختر الدرس للاستماع أثناء المشي:
            </label>
            <select
              value={chosenId}
              onChange={(e) => {
                setChosenId(e.target.value);
                onSelectLesson(e.target.value);
              }}
              className="w-full min-h-[56px] px-4 rounded-2xl border border-[#1A1B4A]/20 bg-[#DCE8FF]/55 font-extrabold text-lg text-[#1A1B4A]"
            >
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {formatLessonDropdownLabel(l, files)}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={startState === 'loading' || !activeLesson}
            onClick={() => void handleStartWalking()}
            className={`min-h-[76px] w-full px-8 rounded-3xl rafiqi-btn-primary font-extrabold text-xl flex items-center justify-center gap-3 cursor-pointer ${classForState(
              startState
            )}`}
          >
            {startState === 'loading' ? (
              <>
                <Loader2 className="w-7 h-7 animate-spin" />
                <span>جارٍ تحضير الصوت والأسئلة...</span>
              </>
            ) : (
              <>
                <Footprints className="w-8 h-8 text-[#FFC400]" />
                <span>تشغيل وضع المشي الآن</span>
              </>
            )}
          </button>
        </section>
      ) : phase === 'summary' ? (
        <section className="rafiqi-card p-8 sm:p-10 bg-[#1A1B4A] text-white text-center space-y-6">
          <div className="rafiqi-icon-box w-16 h-16 bg-[#FFC400] text-[#1A1B4A] mx-auto">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <h2 className="text-3xl font-extrabold text-[#FFC400]">
            ملخص رحلة المشي والمذاكرة
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg mx-auto">
            <div className="p-5 rounded-3xl bg-white text-[#1A1B4A]">
              <p className="text-sm font-bold text-[#1A1B4A]/70">مدة المشي والمذاكرة</p>
              <p className="text-3xl font-extrabold text-[#1E2AD3] tabular-nums mt-1">
                {summaryMinutes} دقيقة
              </p>
            </div>
            <div className="p-5 rounded-3xl bg-white text-[#1A1B4A]">
              <p className="text-sm font-bold text-[#1A1B4A]/70">الإجابات الصحيحة</p>
              <p className="text-3xl font-extrabold text-[#8B3DFF] tabular-nums mt-1">
                {correctCount} / {Math.max(answeredCount, correctCount)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPhase('idle')}
            className="min-h-[64px] px-8 rounded-3xl rafiqi-btn-gold font-extrabold text-lg cursor-pointer"
          >
            البدء من جديد
          </button>
        </section>
      ) : (
        <section className="rafiqi-card p-6 sm:p-8 bg-[#1A1B4A] text-white space-y-6">
          {/* High Contrast Walking HUD */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/15">
            <div>
              <p className="text-xs font-extrabold text-[#FFC400]">
                وضع المشي نشط · فقرة {stepIdx + 1} من {steps.length}
              </p>
              <h2 className="text-xl sm:text-2xl font-extrabold mt-0.5">
                {currentStep?.title}
              </h2>
            </div>
            <div className="flex items-center gap-3 tabular-nums">
              <span className="px-4 py-2 rounded-2xl bg-[#1E2AD3] font-extrabold text-base">
                {Math.floor(elapsedSec / 60)}:
                {String(elapsedSec % 60).padStart(2, '0')}
              </span>
              <span className="px-4 py-2 rounded-2xl bg-[#FFC400] text-[#1A1B4A] font-extrabold text-base">
                صح: {correctCount}
              </span>
            </div>
          </div>

          {phase === 'reading' && currentStep && (
            <div className="space-y-5">
              <div className="p-6 rounded-3xl bg-white text-[#1A1B4A] text-lg sm:text-xl font-bold leading-relaxed">
                {currentStep.spokenText}
              </div>

              <div className="flex items-center justify-between text-sm font-bold text-[#FFC400] tabular-nums">
                <span>السؤال التلقائي القادم خلال: {countdownToQuiz} ثانية</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => speakArabic(currentStep.spokenText)}
                  className="min-h-[76px] rounded-3xl rafiqi-btn-primary font-extrabold text-lg flex items-center justify-center gap-3 cursor-pointer"
                >
                  <Volume2 className="w-7 h-7 text-[#FFC400]" />
                  <span>إعادة القراءة بالصوت</span>
                </button>
                <button
                  type="button"
                  onClick={handleTriggerQuestionNow}
                  className="min-h-[76px] rounded-3xl rafiqi-btn-gold font-extrabold text-lg flex items-center justify-center gap-3 cursor-pointer"
                >
                  <Play className="w-7 h-7 fill-current" />
                  <span>اسألني السؤال الآن</span>
                </button>
              </div>
            </div>
          )}

          {phase === 'question' && currentStep && (
            <div className="space-y-5">
              <div className="p-6 rounded-3xl bg-[#FFC400] text-[#1A1B4A] space-y-2">
                <p className="text-sm font-extrabold">سؤال رفيقي وأنت تمشي:</p>
                <p className="text-xl sm:text-2xl font-extrabold">
                  {currentStep.quickQuestion}
                </p>
              </div>

              <button
                type="button"
                onClick={handleToggleMic}
                className={`min-h-[84px] w-full rounded-3xl font-extrabold text-xl flex items-center justify-center gap-3 cursor-pointer ${
                  listening ? 'rafiqi-btn-gold' : 'rafiqi-btn-violet'
                }`}
              >
                <Mic className="w-8 h-8" />
                <span>
                  {listening
                    ? 'جاري الاستماع لإجابتك... اضغط للإيقاف'
                    : 'اضغط للتحدث وإجابة السؤال بصوتك'}
                </span>
              </button>

              <input
                type="text"
                value={spokenAnswer}
                onChange={(e) => setSpokenAnswer(e.target.value)}
                placeholder="أو اكتب إجابتك هنا..."
                className="w-full min-h-[56px] px-5 rounded-2xl bg-white text-[#1A1B4A] font-bold text-lg"
              />

              <button
                type="button"
                disabled={evalState === 'loading' || !spokenAnswer.trim()}
                onClick={() => void handleSubmitVoiceAnswer()}
                className={`min-h-[72px] w-full rounded-3xl rafiqi-btn-primary font-extrabold text-xl flex items-center justify-center gap-3 cursor-pointer disabled:opacity-50 ${classForState(
                  evalState
                )}`}
              >
                {evalState === 'loading' ? (
                  <>
                    <Loader2 className="w-6 h-6 animate-spin" />
                    <span>رفيقي يقيم إجابتك...</span>
                  </>
                ) : (
                  <span>إرسال الإجابة</span>
                )}
              </button>
            </div>
          )}

          {phase === 'feedback' && (
            <div className="space-y-5">
              <div className="p-6 rounded-3xl bg-white text-[#1A1B4A] text-xl font-extrabold leading-relaxed">
                {voiceFeedback}
              </div>
              <button
                type="button"
                onClick={handleNextSegment}
                className="min-h-[76px] w-full rounded-3xl rafiqi-btn-gold font-extrabold text-xl flex items-center justify-center gap-3 cursor-pointer"
              >
                <SkipForward className="w-7 h-7" />
                <span>
                  {stepIdx + 1 >= steps.length
                    ? 'إنهاء وعرض الملخص'
                    : 'الانتقال للفقرة التالية'}
                </span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleStopWalking()}
            className="min-h-[60px] w-full rounded-2xl bg-white/15 hover:bg-white/25 text-white font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer"
          >
            <Square className="w-5 h-5 fill-current text-[#FFC400]" />
            <span>إنهاء وضع المشي وعرض الملخص</span>
          </button>
        </section>
      )}
    </div>
  );
};
