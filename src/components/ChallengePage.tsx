import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Trophy,
  Users,
  Copy,
  Check,
  Play,
  Loader2,
  Clock,
  CheckCircle2,
  AlertCircle,
  Plus,
  LogIn,
} from 'lucide-react';
import {
  createChallengeRoom,
  fetchChallengeRoom,
  joinChallengeRoom,
  startChallengeRoom,
  submitChallengeAnswers,
} from '../services/apiService';
import { useActionFeedback } from '../hooks/useActionFeedback';
import {
  formatLessonDropdownLabel,
  getRealLessonTitle,
} from '../utils/lessonDisplay';
import type { ChallengeRoom, Lesson, StudentFile } from '../types';

interface ChallengePageProps {
  userId: string;
  studentName: string;
  lessons: Lesson[];
  files?: StudentFile[];
}

function formatTimer(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const ChallengePage: React.FC<ChallengePageProps> = ({
  userId,
  studentName,
  lessons,
  files = [],
}) => {
  const [tab, setTab] = useState<'create' | 'join'>('create');
  const [selectedLessonId, setSelectedLessonId] = useState<string>(
    lessons[0]?.id || 'custom'
  );
  const [customTopic, setCustomTopic] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [room, setRoom] = useState<ChallengeRoom | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [remainingSec, setRemainingSec] = useState(300);

  const autoSubmittedRef = useRef(false);
  const { getState, classForState, runAction } = useActionFeedback(1500);

  useEffect(() => {
    if (!room?.code) return;
    const code = room.code;
    let active = true;

    let ws: WebSocket | null = null;
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(
        `${proto}//${window.location.host}/ws/challenges?code=${encodeURIComponent(code)}`
      );
      ws.onmessage = (ev) => {
        if (!active) return;
        try {
          const msg = JSON.parse(ev.data) as {
            type?: string;
            room?: ChallengeRoom;
          };
          if (msg.type === 'room_update' && msg.room) {
            setRoom(msg.room);
          }
        } catch {
          // Ignore malformed WS frames
        }
      };
    } catch {
      // Polling fallback below guarantees sync
    }

    const pollInterval = window.setInterval(async () => {
      if (!active) return;
      try {
        const res = await fetchChallengeRoom(code);
        if (active && res.room) {
          setRoom(res.room);
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 2000);

    return () => {
      active = false;
      window.clearInterval(pollInterval);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.close();
      }
    };
  }, [room?.code]);

  useEffect(() => {
    if (!room || room.status !== 'active' || !room.endsAt) {
      return;
    }

    const updateTimer = () => {
      const left = Math.max(
        0,
        Math.ceil((new Date(room.endsAt!).getTime() - Date.now()) / 1000)
      );
      setRemainingSec(left);
      if (left === 0 && !autoSubmittedRef.current) {
        const me = room.participants.find((p) => p.userId === userId);
        if (me && !me.finishedAt) {
          autoSubmittedRef.current = true;
          void handleSubmit();
        }
      }
    };

    updateTimer();
    const id = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.status, room?.endsAt, userId]);

  const handleCreateRoom = async () => {
    if (busy) return;
    setBusy(true);
    setErrorMsg('');
    autoSubmittedRef.current = false;
    setAnswers({});

    await runAction(
      'create-room',
      async () => {
        const chosenLesson =
          selectedLessonId !== 'custom'
            ? lessons.find((l) => l.id === selectedLessonId) || null
            : null;
        if (!chosenLesson && !customTopic.trim()) {
          throw new Error('اختر درساً أو اكتب موضوع التحدي أولاً.');
        }

        const normalizedLesson = chosenLesson
          ? { ...chosenLesson, title: getRealLessonTitle(chosenLesson, files) }
          : null;

        const res = await createChallengeRoom({
          lesson: normalizedLesson,
          topic: customTopic.trim(),
          displayName: studentName,
        });
        setRoom(res.room);
        return res;
      },
      (err) => {
        setErrorMsg(
          err instanceof Error ? err.message : 'تعذر إنشاء غرفة التحدي حالياً.'
        );
      }
    );

    setBusy(false);
  };

  const handleJoinRoom = async () => {
    if (busy) return;
    const clean = joinCodeInput.trim().toUpperCase();
    if (!clean) {
      setErrorMsg('أدخل كود الغرفة أولاً.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    autoSubmittedRef.current = false;
    setAnswers({});

    await runAction(
      'join-room',
      async () => {
        const res = await joinChallengeRoom({
          code: clean,
          displayName: studentName,
        });
        setRoom(res.room);
        return res;
      },
      (err) => {
        setErrorMsg(
          err instanceof Error ? err.message : 'تعذر الانضمام للغرفة.'
        );
      }
    );

    setBusy(false);
  };

  const handleStartChallenge = async () => {
    if (!room || busy) return;
    setBusy(true);
    setErrorMsg('');
    await runAction(
      'start-room',
      async () => {
        const res = await startChallengeRoom(room.code);
        setRoom(res.room);
        return res;
      },
      (err) => {
        setErrorMsg(err instanceof Error ? err.message : 'تعذر بدء التحدي.');
      }
    );
    setBusy(false);
  };

  const handleSubmit = async () => {
    if (!room || submitting) return;
    setSubmitting(true);
    setErrorMsg('');
    await runAction(
      'submit-challenge',
      async () => {
        const res = await submitChallengeAnswers(room.code, answers);
        setRoom(res.room);
        return res;
      },
      (err) => {
        setErrorMsg(
          err instanceof Error ? err.message : 'تعذر إرسال إجابات التحدي.'
        );
      }
    );
    setSubmitting(false);
  };

  const handleCopyCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const me = room?.participants.find((p) => p.userId === userId) || null;

  const rankedParticipants = useMemo(() => {
    if (!room) return [];
    return [...room.participants].sort((a, b) => {
      const aDone = Boolean(a.finishedAt);
      const bDone = Boolean(b.finishedAt);
      if (aDone !== bDone) return aDone ? -1 : 1;
      const scoreDiff = (b.score ?? -1) - (a.score ?? -1);
      if (scoreDiff !== 0) return scoreDiff;
      return (
        (a.elapsedMs ?? Number.MAX_SAFE_INTEGER) -
        (b.elapsedMs ?? Number.MAX_SAFE_INTEGER)
      );
    });
  }, [room]);

  const createState = getState('create-room');
  const joinState = getState('join-room');
  const startState = getState('start-room');
  const submitState = getState('submit-challenge');

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      <section className="rafiqi-card p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="rafiqi-icon-box w-14 h-14 bg-[#FFC400] text-[#1A1B4A]">
            <Trophy className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1A1B4A]">
              تحدي الأصدقاء
            </h1>
            <p className="text-base text-[#1A1B4A]/75 mt-1">
              أنشئ غرفة بكود أو انضم لغرفة أصحابك لبدء اختبار 5 دقائق مع لوحة ترتيب بالسرعة والدقة.
            </p>
          </div>
        </div>

        {room && (
          <button
            type="button"
            onClick={() => {
              setRoom(null);
              setAnswers({});
              setErrorMsg('');
            }}
            className="min-h-[44px] px-4 rounded-2xl bg-[#DCE8FF] hover:bg-[#DCE8FF]/80 text-[#1A1B4A] font-bold text-sm cursor-pointer shrink-0"
          >
            مغادرة الغرفة
          </button>
        )}
      </section>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-[#FFC400]/20 border border-[#FFC400] text-[#1A1B4A] font-bold text-sm flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 text-[#1E2AD3]" />
          <span>{errorMsg}</span>
        </div>
      )}

      {!room ? (
        <section className="rafiqi-card p-6 sm:p-8 space-y-6">
          <div className="grid grid-cols-2 gap-3 max-w-md">
            <button
              type="button"
              onClick={() => {
                setTab('create');
                setErrorMsg('');
              }}
              className={`min-h-[48px] rounded-2xl font-extrabold flex items-center justify-center gap-2 cursor-pointer ${
                tab === 'create'
                  ? 'rafiqi-btn-primary'
                  : 'bg-[#DCE8FF]/60 text-[#1A1B4A]'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>إنشاء غرفة</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('join');
                setErrorMsg('');
              }}
              className={`min-h-[48px] rounded-2xl font-extrabold flex items-center justify-center gap-2 cursor-pointer ${
                tab === 'join'
                  ? 'rafiqi-btn-primary'
                  : 'bg-[#DCE8FF]/60 text-[#1A1B4A]'
              }`}
            >
              <LogIn className="w-4 h-4" />
              <span>انضمام بكود</span>
            </button>
          </div>

          {tab === 'create' ? (
            <div className="space-y-4 max-w-xl">
              {lessons.length > 0 && (
                <div className="space-y-2">
                  <label className="block text-sm font-extrabold text-[#1A1B4A]">
                    اختر درس التحدي أو موضوعاً عاماً:
                  </label>
                  <select
                    value={selectedLessonId}
                    onChange={(e) => setSelectedLessonId(e.target.value)}
                    className="w-full min-h-[48px] px-4 rounded-2xl border border-[#1A1B4A]/15 bg-[#DCE8FF]/60 font-bold text-[#1A1B4A] focus:outline-none focus:border-[#1E2AD3]"
                  >
                    {lessons.map((l) => (
                      <option key={l.id} value={l.id}>
                        {formatLessonDropdownLabel(l, files)}
                      </option>
                    ))}
                    <option value="custom">موضوع مخصص...</option>
                  </select>
                </div>
              )}

              {(selectedLessonId === 'custom' || lessons.length === 0) && (
                <div className="space-y-2">
                  <label className="block text-sm font-extrabold text-[#1A1B4A]">
                    اكتب عنوان موضوع التحدي:
                  </label>
                  <input
                    type="text"
                    value={customTopic}
                    onChange={(e) => setCustomTopic(e.target.value)}
                    placeholder="مثال: الكيمياء العضوية أو قواعد اللغة العربية"
                    className="w-full min-h-[48px] px-4 rounded-2xl border border-[#1A1B4A]/15 bg-white text-[#1A1B4A] focus:outline-none focus:border-[#1E2AD3]"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleCreateRoom()}
                disabled={busy}
                className={`min-h-[50px] px-7 rounded-2xl rafiqi-btn-primary font-extrabold flex items-center gap-2 cursor-pointer disabled:opacity-50 ${classForState(
                  createState
                )}`}
              >
                {createState === 'loading' || busy ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>جارٍ...</span>
                  </>
                ) : createState === 'success' ? (
                  <>
                    <Check className="w-5 h-5" />
                    <span>تم ✓</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-5 h-5 text-[#FFC400]" />
                    <span>إنشاء غرفة وإصدار الكود</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="space-y-4 max-w-md">
              <label className="block text-sm font-extrabold text-[#1A1B4A]">
                أدخل كود الغرفة من صديقك:
              </label>
              <input
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                placeholder="مثال: AB47KQ"
                className="w-full min-h-[52px] px-4 rounded-2xl border border-[#1A1B4A]/15 bg-white text-center text-2xl font-extrabold tracking-widest text-[#1E2AD3] uppercase focus:outline-none focus:border-[#1E2AD3]"
              />
              <button
                type="button"
                onClick={() => void handleJoinRoom()}
                disabled={busy || !joinCodeInput.trim()}
                className={`min-h-[50px] px-7 rounded-2xl rafiqi-btn-gold font-extrabold flex items-center gap-2 cursor-pointer disabled:opacity-50 ${classForState(
                  joinState
                )}`}
              >
                {joinState === 'loading' || busy ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>جارٍ...</span>
                  </>
                ) : joinState === 'success' ? (
                  <>
                    <Check className="w-5 h-5" />
                    <span>تم ✓</span>
                  </>
                ) : (
                  <span>دخول الغرفة الآن</span>
                )}
              </button>
            </div>
          )}
        </section>
      ) : room.status === 'waiting' ? (
        <section className="rafiqi-card p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-3xl bg-[#DCE8FF] border border-[#1E2AD3]/15">
            <div>
              <p className="text-sm font-bold text-[#1A1B4A]/70">موضوع التحدي</p>
              <h2 className="text-xl font-extrabold text-[#1A1B4A]">
                {room.lessonTitle}
              </h2>
            </div>

            <div className="flex items-center gap-3">
              <div className="px-5 py-2.5 rounded-2xl bg-white border border-[#1E2AD3]/20 text-center">
                <span className="block text-xs font-bold text-[#1A1B4A]/65">
                  كود الغرفة
                </span>
                <span className="text-2xl font-extrabold tracking-widest text-[#1E2AD3] tabular-nums">
                  {room.code}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopyCode}
                className={`min-h-[48px] px-4 rounded-2xl rafiqi-btn-primary font-bold flex items-center gap-2 cursor-pointer ${
                  copiedCode ? 'rafiqi-btn-state-success' : ''
                }`}
              >
                {copiedCode ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>تم النسخ</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>نسخ الكود</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="font-extrabold text-[#1A1B4A] flex items-center gap-2">
              <Users className="w-5 h-5 text-[#8B3DFF]" />
              <span>المتسابقون في الغرفة ({room.participants.length})</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {room.participants.map((p) => (
                <div
                  key={p.userId}
                  className="p-4 rounded-2xl bg-[#DCE8FF]/45 border border-[#1A1B4A]/10 flex items-center justify-between"
                >
                  <span className="font-extrabold text-[#1A1B4A]">
                    {p.displayName}
                  </span>
                  {p.userId === room.hostUserId && (
                    <span className="text-xs font-extrabold px-2.5 py-1 rounded-xl bg-[#FFC400] text-[#1A1B4A]">
                      المنشئ
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {room.hostUserId === userId ? (
            <button
              type="button"
              onClick={() => void handleStartChallenge()}
              disabled={busy}
              className={`min-h-[52px] px-8 rounded-2xl rafiqi-btn-primary font-extrabold text-lg flex items-center gap-2 cursor-pointer ${classForState(
                startState
              )}`}
            >
              {startState === 'loading' || busy ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>جارٍ...</span>
                </>
              ) : (
                <>
                  <Play className="w-5 h-5 text-[#FFC400] fill-current" />
                  <span>ابدأ الاختبار للجميع الآن (5 دقائق)</span>
                </>
              )}
            </button>
          ) : (
            <p className="text-base font-bold text-[#8B3DFF]">
              بانتظار منشئ الغرفة ({room.hostName}) ليضغط زر البدء...
            </p>
          )}
        </section>
      ) : room.status === 'active' && !me?.finishedAt ? (
        <div className="space-y-6">
          <section className="rafiqi-card p-5 flex items-center justify-between gap-4 bg-[#1A1B4A] text-white">
            <div>
              <p className="text-xs font-bold text-[#FFC400]">تحدي مباشر</p>
              <h2 className="text-lg sm:text-xl font-extrabold">{room.lessonTitle}</h2>
            </div>
            <div className="px-4 py-2 rounded-2xl bg-white/15 flex items-center gap-2 font-extrabold text-xl tabular-nums text-[#FFC400]">
              <Clock className="w-5 h-5" />
              <span>{formatTimer(remainingSec)}</span>
            </div>
          </section>

          <div className="space-y-4">
            {room.questions.map((q, qIdx) => (
              <section key={qIdx} className="rafiqi-card p-6 space-y-4">
                <h3 className="text-lg font-extrabold text-[#1A1B4A]">
                  {qIdx + 1}. {q.question}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {q.options.map((opt, optIdx) => {
                    const selected = answers[String(qIdx)] === optIdx;
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [String(qIdx)]: optIdx,
                          }))
                        }
                        className={`min-h-[48px] p-3.5 rounded-2xl border text-right font-bold transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#1E2AD3] text-white border-[#1E2AD3]'
                            : 'bg-[#DCE8FF]/40 text-[#1A1B4A] border-[#1A1B4A]/10 hover:bg-[#DCE8FF]'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={submitting}
            className={`min-h-[54px] px-8 rounded-2xl rafiqi-btn-gold font-extrabold text-lg flex items-center gap-2 cursor-pointer ${classForState(
              submitState
            )}`}
          >
            {submitState === 'loading' || submitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>جارٍ...</span>
              </>
            ) : submitState === 'success' ? (
              <>
                <Check className="w-5 h-5" />
                <span>تم ✓</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-5 h-5" />
                <span>تسليم إجاباتي وحساب الترتيب</span>
              </>
            )}
          </button>
        </div>
      ) : (
        <section className="rafiqi-card p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-extrabold text-[#1A1B4A]">
                لوحة الترتيب — {room.lessonTitle}
              </h2>
              <p className="text-sm font-bold text-[#1A1B4A]/70 mt-1">
                الترتيب محسوب حسب الدقة والسرعة
              </p>
            </div>
            {room.status === 'active' && (
              <span className="px-4 py-2 rounded-2xl bg-[#DCE8FF] text-[#1E2AD3] font-bold text-sm tabular-nums">
                الوقت المتبقي للغرفة: {formatTimer(remainingSec)}
              </span>
            )}
          </div>

          <div className="space-y-3">
            {rankedParticipants.map((p, idx) => {
              const rankLabel =
                idx === 0
                  ? 'الأول'
                  : idx === 1
                  ? 'الثاني'
                  : idx === 2
                  ? 'الثالث'
                  : `المركز ${idx + 1}`;
              const isMe = p.userId === userId;

              return (
                <div
                  key={p.userId}
                  className={`p-4 sm:p-5 rounded-3xl border flex flex-wrap items-center justify-between gap-4 ${
                    idx === 0
                      ? 'bg-[#FFC400]/25 border-[#FFC400]'
                      : isMe
                      ? 'bg-[#DCE8FF] border-[#1E2AD3]/30'
                      : 'bg-[#DCE8FF]/40 border-[#1A1B4A]/10'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`px-3 py-1.5 rounded-xl font-extrabold text-sm ${
                        idx === 0
                          ? 'bg-[#FFC400] text-[#1A1B4A]'
                          : idx === 1
                          ? 'bg-[#1E2AD3] text-white'
                          : idx === 2
                          ? 'bg-[#8B3DFF] text-white'
                          : 'bg-white text-[#1A1B4A]'
                      }`}
                    >
                      {rankLabel}
                    </span>
                    <div>
                      <p className="font-extrabold text-lg text-[#1A1B4A]">
                        {p.displayName} {isMe ? '(أنت)' : ''}
                      </p>
                      <p className="text-xs font-bold text-[#1A1B4A]/65">
                        {p.finishedAt
                          ? `السرعة: ${Math.max(1, Math.round((p.elapsedMs || 0) / 1000))} ثانية`
                          : 'ما زال يجيب على الأسئلة...'}
                      </p>
                    </div>
                  </div>

                  {p.finishedAt ? (
                    <div className="text-left tabular-nums">
                      <p className="text-xl font-extrabold text-[#1E2AD3]">
                        {p.score} / {p.totalQuestions}
                      </p>
                      <p className="text-xs font-bold text-[#8B3DFF]">
                        دقة {p.accuracyPercent}%
                      </p>
                    </div>
                  ) : (
                    <span className="text-xs font-bold text-[#8B3DFF]">جاري الاختبار...</span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
