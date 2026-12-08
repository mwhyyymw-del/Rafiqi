import React, { useEffect, useRef, useState } from 'react';
import {
  AlarmClock,
  BellRing,
  Play,
  Square,
  Volume2,
  Check,
  Loader2,
  Clock,
  AlertCircle,
  BookOpen,
} from 'lucide-react';
import {
  fetchStudyAlarmState,
  logStudyAlarmMinutes,
  saveStudyAlarmConfig,
  startStudyAlarmSession,
} from '../services/apiService';
import { useActionFeedback } from '../hooks/useActionFeedback';
import {
  formatLessonDropdownLabel,
  getRealLessonTitle,
} from '../utils/lessonDisplay';
import type { Lesson, StudentFile, StudyAlarmState } from '../types';

interface StudyAlarmPageProps {
  lessons: Lesson[];
  files: StudentFile[];
  onAlarmUpdated: (alarm: StudyAlarmState) => void;
  onGoToLessons: () => void;
}

export function playRafiqiAlarmChime(lessonTitle: string, isSecond = false): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      const notes = isSecond ? [587.33, 783.99, 987.77] : [523.25, 659.25, 783.99];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.18);
        gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + i * 0.18 + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.18 + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.18);
        osc.stop(ctx.currentTime + i * 0.18 + 0.27);
      });
    }
  } catch {
    // Ignore audio context block
  }

  try {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const text = isSecond
        ? `تذكير ثاني من رفيقي! مر خمس دقائق، يلا قوم اليوم عندنا درس ${lessonTitle}`
        : `يلا قوم، اليوم عندنا درس ${lessonTitle}`;
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'ar-SA';
      utter.rate = 0.96;
      const voices = window.speechSynthesis.getVoices();
      const arVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ar'));
      if (arVoice) utter.voice = arVoice;
      window.speechSynthesis.speak(utter);
    }
  } catch {
    // Ignore speech synthesis fallback
  }
}

export const StudyAlarmPage: React.FC<StudyAlarmPageProps> = ({
  lessons,
  files,
  onAlarmUpdated,
  onGoToLessons,
}) => {
  const [alarm, setAlarm] = useState<StudyAlarmState | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [timeHHMM, setTimeHHMM] = useState('17:00');
  const [lessonId, setLessonId] = useState<string>(lessons[0]?.id || '');

  const [studyingActive, setStudyingActive] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const timerRef = useRef<number | null>(null);

  const { getState, classForState, runAction } = useActionFeedback(1500);

  useEffect(() => {
    let active = true;
    fetchStudyAlarmState()
      .then((res) => {
        if (!active) return;
        setAlarm(res.alarm);
        setEnabled(res.alarm.enabled);
        setTimeHHMM(res.alarm.timeHHMM || '17:00');
        setLessonId(res.alarm.lessonId || lessons[0]?.id || '');
        onAlarmUpdated(res.alarm);
      })
      .catch(() => {
        // Keep defaults
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!lessonId && lessons[0]?.id) {
      setLessonId(lessons[0].id);
    }
  }, [lessons, lessonId]);

  useEffect(() => {
    if (!studyingActive) {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }
    timerRef.current = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [studyingActive]);

  const selectedLesson = lessons.find((l) => l.id === lessonId) || null;
  const activeLessonTitle = selectedLesson
    ? getRealLessonTitle(selectedLesson, files)
    : alarm?.lessonTitle || 'درسك المحفوظ';

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setStatusMsg('');

    try {
      if ('Notification' in window && Notification.permission === 'default') {
        await Notification.requestPermission();
      }
    } catch {
      // Ignore notification permission errors
    }

    await runAction(
      'save-alarm',
      async () => {
        const res = await saveStudyAlarmConfig({
          enabled,
          timeHHMM,
          lessonId: lessonId || null,
        });
        setAlarm(res.alarm);
        onAlarmUpdated(res.alarm);
        setStatusMsg(
          enabled
            ? `تم تفعيل منبه رفيقي يومياً الساعة ${res.alarm.timeHHMM} لدرس «${activeLessonTitle}».`
            : 'تم إيقاف المنبه مؤقتاً.'
        );
      },
      (err) => {
        setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ المنبه.');
      }
    );
  };

  const handleTestAlarm = () => {
    setStatusMsg(`«يلا قوم، اليوم عندنا درس ${activeLessonTitle}»`);
    playRafiqiAlarmChime(activeLessonTitle, false);
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification('رفيقي يتصل فيك!', {
          body: `يلا قوم، اليوم عندنا درس ${activeLessonTitle}`,
        });
      } catch {
        // Ignore
      }
    }
  };

  const handleStartStudying = async () => {
    setErrorMsg('');
    setElapsedSeconds(0);
    setStudyingActive(true);
    try {
      const res = await startStudyAlarmSession({ lessonId: lessonId || null });
      setAlarm(res.alarm);
      onAlarmUpdated(res.alarm);
      setStatusMsg(`بدأت جلسة مذاكرة درس «${activeLessonTitle}» — تم إيقاف التذكير الثاني.`);
    } catch {
      // Non-blocking
    }
  };

  const handleFinishSession = async () => {
    setStudyingActive(false);
    const minutesLogged = Math.max(1, Math.round(elapsedSeconds / 60));
    await runAction(
      'log-minutes',
      async () => {
        const res = await logStudyAlarmMinutes({
          minutes: minutesLogged,
          lessonId: lessonId || null,
          lessonTitle: activeLessonTitle,
        });
        setAlarm(res.alarm);
        onAlarmUpdated(res.alarm);
        setElapsedSeconds(0);
        setStatusMsg(`أحسنت! تم تسجيل ${minutesLogged} دقيقة لمذاكرة اليوم.`);
      },
      (err) => {
        setErrorMsg(err instanceof Error ? err.message : 'تعذر تسجيل الدقائق.');
      }
    );
  };

  const saveState = getState('save-alarm');
  const finishState = getState('log-minutes');

  const minsDisplay = Math.floor(elapsedSeconds / 60);
  const secsDisplay = elapsedSeconds % 60;

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      <section className="rafiqi-card p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="rafiqi-icon-box w-14 h-14 bg-[#1E2AD3] text-white">
            <AlarmClock className="w-7 h-7 text-[#FFC400]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1A1B4A]">
              منبه رفيقي — رفيقي يتصل فيني
            </h1>
            <p className="text-base text-[#1A1B4A]/75 mt-1">
              حدد وقت المذاكرة اليومي ليذكرك رفيقي بصوته، ويرسل تذكيراً ثانياً بعد 5 دقائق إذا لم تبدأ، ويحسب دقائق إنجازك.
            </p>
          </div>
        </div>

        <div className="px-5 py-3.5 rounded-3xl bg-[#FFC400] text-[#1A1B4A] shrink-0 text-center">
          <p className="text-xs font-extrabold">ملخص اليوم</p>
          <p className="text-xl font-extrabold tabular-nums mt-0.5">
            اليوم ذاكرت {alarm?.todayMinutes ?? 0} دقيقة
          </p>
        </div>
      </section>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-[#FFC400]/20 border border-[#FFC400] text-[#1A1B4A] font-bold text-sm flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 text-[#1E2AD3]" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMsg && (
        <div className="p-4 rounded-2xl bg-[#DCE8FF] border border-[#1E2AD3]/30 text-[#1E2AD3] font-bold text-sm flex items-center gap-2.5">
          <BellRing className="w-5 h-5 shrink-0 text-[#8B3DFF]" />
          <span>{statusMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Alarm Config Form */}
        <section className="rafiqi-card p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3">
            <div className="rafiqi-icon-box bg-[#FFC400] text-[#1A1B4A]">
              <BellRing className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-[#1A1B4A]">
                ضبط منبه المذاكرة اليومي
              </h2>
              <p className="text-xs sm:text-sm text-[#1A1B4A]/70">
                اختر الساعة والدرس ليقوم رفيقي بمناداتك بصوته.
              </p>
            </div>
          </div>

          {lessons.length === 0 ? (
            <div className="p-5 rounded-2xl bg-[#DCE8FF]/50 text-center space-y-3">
              <BookOpen className="w-9 h-9 text-[#1E2AD3] mx-auto" />
              <p className="font-bold text-[#1A1B4A]">
                ارفع درس أولاً من صفحة إدارة دروسي لاختياره في المنبه
              </p>
              <button
                type="button"
                onClick={onGoToLessons}
                className="min-h-[44px] px-5 rounded-2xl rafiqi-btn-primary font-extrabold text-sm cursor-pointer"
              >
                الذهاب إلى إدارة دروسي
              </button>
            </div>
          ) : (
            <form onSubmit={handleSaveConfig} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-extrabold text-[#1A1B4A]">
                  وقت المذاكرة اليومي
                </label>
                <input
                  type="time"
                  value={timeHHMM}
                  onChange={(e) => setTimeHHMM(e.target.value)}
                  className="w-full min-h-[50px] px-4 rounded-2xl border border-[#1A1B4A]/15 bg-[#DCE8FF]/45 font-extrabold text-lg text-[#1E2AD3] tabular-nums focus:outline-none focus:border-[#1E2AD3]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-extrabold text-[#1A1B4A]">
                  الدرس الذي سينبهك عليه رفيقي
                </label>
                <select
                  value={lessonId}
                  onChange={(e) => setLessonId(e.target.value)}
                  className="w-full min-h-[50px] px-4 rounded-2xl border border-[#1A1B4A]/15 bg-[#DCE8FF]/45 font-bold text-[#1A1B4A] focus:outline-none focus:border-[#1E2AD3]"
                >
                  {lessons.map((l) => (
                    <option key={l.id} value={l.id}>
                      {formatLessonDropdownLabel(l, files)}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center justify-between p-4 rounded-2xl bg-[#DCE8FF]/40 border border-[#1A1B4A]/10 cursor-pointer">
                <span className="font-extrabold text-[#1A1B4A] text-sm sm:text-base">
                  تفعيل تنبيه رفيقي وتذكير الـ 5 دقائق
                </span>
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="w-5 h-5 accent-[#1E2AD3] cursor-pointer"
                />
              </label>

              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="submit"
                  disabled={saveState === 'loading'}
                  className={`min-h-[48px] flex-1 px-5 rounded-2xl rafiqi-btn-primary font-extrabold flex items-center justify-center gap-2 cursor-pointer ${classForState(
                    saveState
                  )}`}
                >
                  {saveState === 'loading' ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : saveState === 'success' ? (
                    <Check className="w-5 h-5" />
                  ) : (
                    <AlarmClock className="w-5 h-5 text-[#FFC400]" />
                  )}
                  <span>
                    {saveState === 'success' ? 'تم الحفظ ✓' : 'حفظ وقت المنبه'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleTestAlarm}
                  className="min-h-[48px] px-5 rounded-2xl rafiqi-btn-gold font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Volume2 className="w-5 h-5" />
                  <span>جرّب الصوت</span>
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Live Study Timer & End of Day Summary */}
        <section className="rafiqi-card p-6 sm:p-8 space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="rafiqi-icon-box bg-[#8B3DFF] text-white">
                <Clock className="w-6 h-6 text-[#FFC400]" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-[#1A1B4A]">
                  عداد جلسة المذاكرة الآن
                </h2>
                <p className="text-xs sm:text-sm text-[#1A1B4A]/70">
                  اضغط «ابدأ المذاكرة الآن» لإيقاف التذكير الثاني وحساب وقتك بدقة.
                </p>
              </div>
            </div>

            <div className="p-6 rounded-3xl bg-[#1A1B4A] text-white text-center space-y-2">
              <p className="text-xs font-bold text-[#FFC400]">
                الدرس المختار: {activeLessonTitle}
              </p>
              <p className="text-5xl font-extrabold tabular-nums tracking-wider">
                {String(minsDisplay).padStart(2, '0')}:
                {String(secsDisplay).padStart(2, '0')}
              </p>
              <p className="text-xs text-white/80">
                {studyingActive
                  ? 'رفيقي يحسب دقائق مذاكرتك الآن...'
                  : 'اضغط بدء عندما تكون جاهزاً للمذاكرة'}
              </p>
            </div>

            {!studyingActive ? (
              <button
                type="button"
                onClick={() => void handleStartStudying()}
                className="min-h-[52px] w-full rounded-2xl rafiqi-btn-primary font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-5 h-5 text-[#FFC400] fill-current" />
                <span>ابدأ المذاكرة الآن</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={finishState === 'loading'}
                onClick={() => void handleFinishSession()}
                className={`min-h-[52px] w-full rounded-2xl rafiqi-btn-gold font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer ${classForState(
                  finishState
                )}`}
              >
                {finishState === 'loading' ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Square className="w-5 h-5 fill-current" />
                )}
                <span>إنهاء الجلسة وحفظ الدقائق</span>
              </button>
            )}
          </div>

          <div className="pt-4 border-t border-[#1A1B4A]/10 space-y-2">
            <h3 className="text-sm font-extrabold text-[#1A1B4A]">
              سجل جلسات اليوم:
            </h3>
            {alarm && alarm.sessions.length > 0 ? (
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {alarm.sessions.slice(0, 5).map((s) => (
                  <div
                    key={s.id}
                    className="px-3.5 py-2.5 rounded-2xl bg-[#DCE8FF]/45 flex items-center justify-between text-xs sm:text-sm font-bold text-[#1A1B4A]"
                  >
                    <span className="truncate">{s.lessonTitle}</span>
                    <span className="text-[#1E2AD3] tabular-nums shrink-0">
                      {s.minutes} دقيقة
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs sm:text-sm text-[#1A1B4A]/65">
                اليوم ذاكرت 0 دقيقة — ابدأ جلسة سريعة لتسجيل أول إنجاز!
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
