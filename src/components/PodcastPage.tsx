import React, { useEffect, useRef, useState } from 'react';
import {
  Headphones,
  Play,
  Pause,
  Loader2,
  BookOpen,
  Sparkles,
  Volume2,
  AlertCircle,
  RotateCcw,
  Check,
} from 'lucide-react';
import {
  AI_BUSY_MESSAGE,
  apiFetchStudentLessons,
  generateLessonPodcast,
} from '../services/apiService';
import { useActionFeedback } from '../hooks/useActionFeedback';
import {
  formatLessonDropdownLabel,
  getRealLessonTitle,
} from '../utils/lessonDisplay';
import type { Lesson, PodcastData, StudentFile } from '../types';

interface PodcastPageProps {
  lessons: Lesson[];
  files: StudentFile[];
  selectedLessonId: string | null;
  autoGenerate?: boolean;
  onAutoGenerateConsumed?: () => void;
  onLessonsLoaded?: (lessons: Lesson[]) => void;
  onSelectLesson: (lessonId: string) => void;
  onGoToLessons?: () => void;
  onOpenAddLesson: () => void;
}

function formatSec(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const byteChars = atob(base64);
  const bytes = new Uint8Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i++) {
    bytes[i] = byteChars.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

export const PodcastPage: React.FC<PodcastPageProps> = ({
  lessons,
  files,
  selectedLessonId,
  autoGenerate = false,
  onAutoGenerateConsumed,
  onLessonsLoaded,
  onSelectLesson,
  onGoToLessons,
  onOpenAddLesson,
}) => {
  const [dbLessons, setDbLessons] = useState<Lesson[]>(lessons);
  const [loadingLessons, setLoadingLessons] = useState(true);
  const [chosenLessonId, setChosenLessonId] = useState<string>(() =>
    autoGenerate && selectedLessonId ? selectedLessonId : ''
  );

  useEffect(() => {
    setDbLessons(lessons);
  }, [lessons]);

  useEffect(() => {
    let active = true;
    setLoadingLessons(true);
    apiFetchStudentLessons()
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res.lessons) ? res.lessons : [];
        setDbLessons(list);
        onLessonsLoaded?.(list);
      })
      .catch(() => {
        // Fallback cleanly to current prop lessons if refresh fails
      })
      .finally(() => {
        if (active) setLoadingLessons(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (autoGenerate && selectedLessonId) {
      setChosenLessonId(selectedLessonId);
    }
  }, [autoGenerate, selectedLessonId]);

  const activeLesson =
    dbLessons.find((l) => l.id === chosenLessonId) || null;
  const relatedFiles = files.filter((f) =>
    activeLesson ? f.lessonId === activeLesson.id || !f.lessonId : false
  );

  const [podcast, setPodcast] = useState<PodcastData | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [activeTurnIdx, setActiveTurnIdx] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fallbackTurnRef = useRef(0);
  const isPlayingFallbackRef = useRef(false);

  const { getState, classForState, runAction } = useActionFeedback(1600);

  useEffect(() => {
    return () => {
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      isPlayingFallbackRef.current = false;
    };
  }, [audioUrl]);

  const formatFriendlyError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err || '');
    const lower = msg.toLowerCase();
    if (
      !msg ||
      msg.trim().startsWith('{') ||
      msg.includes('503') ||
      msg.includes('429') ||
      msg.includes('UNAVAILABLE') ||
      msg.includes('RESOURCE_EXHAUSTED') ||
      lower.includes('overloaded') ||
      msg.includes('مشغول')
    ) {
      return AI_BUSY_MESSAGE;
    }
    return msg;
  };

  const handleGenerate = async (btnKey = 'generate-podcast') => {
    if (!activeLesson || loading) return;
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    isPlayingFallbackRef.current = false;
    setIsPlaying(false);
    setCurrentTime(0);
    setActiveTurnIdx(0);
    setLoading(true);
    setErrorMsg('');

    const normalizedLesson: Lesson = {
      ...activeLesson,
      title: getRealLessonTitle(activeLesson, files),
    };

    await runAction(
      btnKey,
      async () => {
        const data = await generateLessonPodcast({
          lesson: normalizedLesson,
          relatedFiles,
        });
        if (audioUrl) {
          URL.revokeObjectURL(audioUrl);
        }
        if (data.audioBase64) {
          const url = base64ToBlobUrl(
            data.audioBase64,
            data.mimeType || 'audio/wav'
          );
          setAudioUrl(url);
        } else {
          setAudioUrl(null);
        }
        setPodcast(data);
        setDuration(data.estimatedDurationSec || 60);
        return data;
      },
      (err) => {
        setErrorMsg(formatFriendlyError(err));
      }
    );

    setLoading(false);
  };

  useEffect(() => {
    if (autoGenerate && activeLesson && !loading && !loadingLessons) {
      onAutoGenerateConsumed?.();
      void handleGenerate('generate-podcast');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoGenerate, activeLesson?.id, loadingLessons]);

  useEffect(() => {
    if (!podcast || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: podcast.title,
        artist: 'بودكاست رفيقي التعليمي',
        album: activeLesson
          ? getRealLessonTitle(activeLesson, files)
          : 'دروس رفيقي',
      });
      navigator.mediaSession.setActionHandler('play', () => {
        if (audioRef.current) {
          void audioRef.current.play();
        }
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        if (audioRef.current) {
          audioRef.current.pause();
        }
      });
      navigator.mediaSession.setActionHandler('seekbackward', () => {
        if (audioRef.current) {
          audioRef.current.currentTime = Math.max(
            0,
            audioRef.current.currentTime - 10
          );
        }
      });
      navigator.mediaSession.setActionHandler('seekforward', () => {
        if (audioRef.current) {
          audioRef.current.currentTime = Math.min(
            audioRef.current.duration || duration,
            audioRef.current.currentTime + 10
          );
        }
      });
    } catch {
      // Ignore if MediaSession unsupported in browser context
    }
  }, [podcast, activeLesson, files, duration]);

  const speakTurnFallback = (startIdx: number) => {
    if (!podcast || !('speechSynthesis' in window)) return;
    if (startIdx >= podcast.turns.length) {
      isPlayingFallbackRef.current = false;
      setIsPlaying(false);
      setCurrentTime(duration);
      return;
    }

    const turn = podcast.turns[startIdx];
    fallbackTurnRef.current = startIdx;
    setActiveTurnIdx(startIdx);
    const stepSec = duration / Math.max(1, podcast.turns.length);
    setCurrentTime(Math.round(startIdx * stepSec));

    const utter = new SpeechSynthesisUtterance(turn.text);
    utter.lang = 'ar-SA';
    utter.pitch = turn.speaker === 'المعلم' ? 0.95 : 1.15;
    utter.rate = turn.speaker === 'المعلم' ? 0.98 : 1.04;
    const voices = window.speechSynthesis.getVoices();
    const arVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ar'));
    if (arVoice) utter.voice = arVoice;

    utter.onend = () => {
      if (isPlayingFallbackRef.current) {
        speakTurnFallback(startIdx + 1);
      }
    };
    utter.onerror = () => {
      isPlayingFallbackRef.current = false;
      setIsPlaying(false);
    };
    window.speechSynthesis.speak(utter);
  };

  const togglePlayPause = async () => {
    if (!podcast) return;

    if (audioUrl && audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        try {
          await audioRef.current.play();
          setIsPlaying(true);
        } catch {
          setErrorMsg('اضغط زر التشغيل مرة أخرى للسماح بتشغيل الصوت في المتصفح.');
        }
      }
      return;
    }

    if (!('speechSynthesis' in window)) {
      setErrorMsg('المتصفح لا يدعم تشغيل الصوت.');
      return;
    }
    if (isPlaying) {
      isPlayingFallbackRef.current = false;
      window.speechSynthesis.cancel();
      setIsPlaying(false);
    } else {
      window.speechSynthesis.cancel();
      isPlayingFallbackRef.current = true;
      setIsPlaying(true);
      const startAt =
        fallbackTurnRef.current >= podcast.turns.length
          ? 0
          : fallbackTurnRef.current;
      speakTurnFallback(startAt);
    }
  };

  const handleSeek = (nextSec: number) => {
    setCurrentTime(nextSec);
    if (audioUrl && audioRef.current) {
      audioRef.current.currentTime = nextSec;
    } else if (podcast && podcast.turns.length > 0) {
      const idx = Math.min(
        podcast.turns.length - 1,
        Math.floor((nextSec / Math.max(1, duration)) * podcast.turns.length)
      );
      fallbackTurnRef.current = idx;
      setActiveTurnIdx(idx);
      if (isPlaying) {
        window.speechSynthesis.cancel();
        speakTurnFallback(idx);
      }
    }
  };

  const genState = getState('generate-podcast');
  const retryState = getState('retry-podcast');

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      <section className="rafiqi-card p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="rafiqi-icon-box bg-[#8B3DFF] text-white">
            <Headphones className="w-6 h-6 text-[#FFC400]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1A1B4A]">
              حوّل درسك لبودكاست
            </h1>
            <p className="text-base text-[#1A1B4A]/75 mt-1">
              حوار صوتي ممتع بين معلم يسأل وطالب يجيب، يعمل حتى عند قفل الشاشة.
            </p>
          </div>
        </div>

        {dbLessons.length > 0 && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <select
              value={chosenLessonId}
              onChange={(e) => {
                const nextId = e.target.value;
                setChosenLessonId(nextId);
                if (nextId) {
                  onSelectLesson(nextId);
                }
                setPodcast(null);
                setErrorMsg('');
                setIsPlaying(false);
              }}
              aria-label="اختر الدرس للبودكاست"
              className="min-h-[48px] px-4 rounded-xl border border-[#DCE8FF] bg-[#DCE8FF]/40 font-bold text-[#1A1B4A] focus:outline-none focus:border-[#8B3DFF]"
            >
              <option value="">-- اختر درساً من دروسك --</option>
              {dbLessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {formatLessonDropdownLabel(l, files)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void handleGenerate('generate-podcast')}
              disabled={loading || loadingLessons || !activeLesson}
              className={`min-h-[48px] px-5 rounded-xl rafiqi-btn-violet font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${classForState(
                genState
              )}`}
            >
              {genState === 'loading' || loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>جارٍ...</span>
                </>
              ) : genState === 'success' ? (
                <>
                  <Check className="w-5 h-5" />
                  <span>تم ✓</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-5 h-5 text-[#FFC400]" />
                  <span>{podcast ? 'إعادة التوليد' : 'استمع كبودكاست'}</span>
                </>
              )}
            </button>
          </div>
        )}
      </section>

      {errorMsg && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[#8B3DFF]/10 border border-[#8B3DFF]/30 text-[#1A1B4A] font-bold text-sm sm:text-base flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 text-[#8B3DFF]" />
            <span>{errorMsg}</span>
          </div>
          {activeLesson && (
            <button
              type="button"
              onClick={() => void handleGenerate('retry-podcast')}
              disabled={loading}
              className={`min-h-[44px] px-5 rounded-xl rafiqi-btn-navy font-extrabold text-sm flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50 ${classForState(
                retryState
              )}`}
            >
              {retryState === 'loading' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RotateCcw className="w-4 h-4" />
              )}
              <span>{retryState === 'loading' ? 'جارٍ...' : 'حاول مرة ثانية'}</span>
            </button>
          )}
        </div>
      )}

      {loadingLessons && dbLessons.length === 0 ? (
        <section className="rafiqi-card p-12 text-center space-y-3">
          <Loader2 className="w-10 h-10 text-[#8B3DFF] animate-spin mx-auto" />
          <p className="text-lg font-extrabold text-[#1A1B4A]">
            جاري جلب دروسك المحفوظة...
          </p>
        </section>
      ) : dbLessons.length === 0 ? (
        <section className="rafiqi-card p-10 text-center space-y-4">
          <BookOpen className="w-12 h-12 text-[#8B3DFF] mx-auto" />
          <h2 className="text-xl font-extrabold text-[#1A1B4A]">
            ارفع درس أولاً من صفحة إدارة دروسي
          </h2>
          <p className="text-base text-[#1A1B4A]/70 max-w-md mx-auto">
            لا توجد دروس محفوظة في حسابك حالياً. ارفع درساً أولاً لتتمكن من تحويله لبودكاست صوتي.
          </p>
          <button
            type="button"
            onClick={() => (onGoToLessons ? onGoToLessons() : onOpenAddLesson())}
            className="min-h-[48px] px-6 rounded-2xl rafiqi-btn-gold font-extrabold cursor-pointer"
          >
            الذهاب إلى إدارة دروسي
          </button>
        </section>
      ) : loading ? (
        <section className="rafiqi-card p-12 text-center space-y-3">
          <Loader2 className="w-10 h-10 text-[#8B3DFF] animate-spin mx-auto" />
          <p className="text-lg font-extrabold text-[#1A1B4A]">
            يتم الآن إعداد حلقة البودكاست لدرس «{activeLesson ? getRealLessonTitle(activeLesson, files) : ''}»...
          </p>
        </section>
      ) : podcast ? (
        <div className="space-y-6">
          <section className="rafiqi-card p-6 sm:p-8 bg-[#1E2AD3] text-white space-y-6">
            {audioUrl && (
              <audio
                ref={audioRef}
                src={audioUrl}
                onLoadedMetadata={(e) => {
                  const d = e.currentTarget.duration;
                  if (Number.isFinite(d) && d > 0) setDuration(d);
                }}
                onTimeUpdate={(e) => {
                  const t = e.currentTarget.currentTime;
                  setCurrentTime(t);
                  if (podcast.turns.length > 0 && duration > 0) {
                    const idx = Math.min(
                      podcast.turns.length - 1,
                      Math.floor((t / duration) * podcast.turns.length)
                    );
                    setActiveTurnIdx(idx);
                  }
                }}
                onEnded={() => {
                  setIsPlaying(false);
                  setCurrentTime(0);
                  setActiveTurnIdx(0);
                }}
              />
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="inline-block text-xs font-extrabold px-3 py-1 rounded-lg bg-white/15 text-[#FFC400] mb-2">
                  بودكاست الدرس · يدعم التشغيل في الخلفية وقفل الشاشة
                </span>
                <h2 className="text-2xl font-extrabold">{podcast.title}</h2>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleSeek(0)}
                  aria-label="إعادة من البداية"
                  className="min-w-[48px] min-h-[48px] rounded-2xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                >
                  <RotateCcw className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={togglePlayPause}
                  aria-label={isPlaying ? 'إيقاف البودكاست' : 'تشغيل البودكاست'}
                  className="min-w-[60px] min-h-[60px] rounded-2xl rafiqi-btn-gold font-extrabold flex items-center justify-center gap-2 px-5 shadow-lg cursor-pointer"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-6 h-6 fill-current" />
                      <span>إيقاف</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-6 h-6 fill-current" />
                      <span>تشغيل</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <input
                type="range"
                min={0}
                max={Math.max(1, Math.round(duration))}
                value={Math.min(Math.round(duration), Math.round(currentTime))}
                onChange={(e) => handleSeek(Number(e.target.value))}
                aria-label="شريط التقدم الصوتي"
                className="w-full accent-[#FFC400] cursor-pointer"
              />
              <div className="flex items-center justify-between text-xs font-bold text-white/80 tabular-nums">
                <span>{formatSec(currentTime)}</span>
                <span>{formatSec(duration)}</span>
              </div>
            </div>
          </section>

          <section className="rafiqi-card p-6 sm:p-8 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-extrabold text-[#1A1B4A] flex items-center gap-2">
                <Volume2 className="w-5 h-5 text-[#8B3DFF]" />
                <span>نص الحوار (المعلم والطالب)</span>
              </h3>
            </div>

            <div className="space-y-3">
              {podcast.turns.map((turn, idx) => {
                const isTeacher = turn.speaker === 'المعلم';
                const isActive = isPlaying && idx === activeTurnIdx;
                return (
                  <div
                    key={`${idx}-${turn.speaker}`}
                    className={`p-4 rounded-2xl transition-colors ${
                      isActive
                        ? 'bg-[#FFC400]/25 border border-[#FFC400]'
                        : isTeacher
                        ? 'bg-[#DCE8FF]/65'
                        : 'bg-[#DCE8FF]/25 border border-[#DCE8FF]'
                    }`}
                  >
                    <p
                      className={`text-xs font-extrabold mb-1 ${
                        isTeacher ? 'text-[#1E2AD3]' : 'text-[#8B3DFF]'
                      }`}
                    >
                      {turn.speaker}
                    </p>
                    <p className="text-base text-[#1A1B4A] leading-relaxed">
                      {turn.text}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      ) : (
        <section className="rafiqi-card p-8 text-center space-y-3">
          <p className="text-lg font-bold text-[#1A1B4A]">
            {activeLesson
              ? `الدرس المختار: ${formatLessonDropdownLabel(activeLesson, files)} — اضغط «استمع كبودكاست» للبدء.`
              : 'اختر الدرس واضغط «استمع كبودكاست» لتحويله إلى حوار صوتي بين معلم وطالب.'}
          </p>
        </section>
      )}
    </div>
  );
};
