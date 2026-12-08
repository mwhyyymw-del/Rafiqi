import React, { useEffect, useState } from 'react';
import {
  Map as MapIcon,
  Sword,
  Wand2,
  FlaskConical,
  Coins,
  Zap,
  Crown,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Loader2,
  Check,
  AlertCircle,
  Trophy,
  BookOpen,
} from 'lucide-react';
import {
  AI_BUSY_MESSAGE,
  fetchHeroState,
  generateHeroBossQuiz,
  generateHeroCityQuiz,
  selectHeroCharacter,
  submitHeroBossQuiz,
  submitHeroCityAnswer,
} from '../services/apiService';
import { useActionFeedback } from '../hooks/useActionFeedback';
import type {
  HeroCharacterId,
  HeroCity,
  HeroJourneyState,
  Lesson,
  QuizQuestion,
} from '../types';

interface HeroJourneyPageProps {
  lessons: Lesson[];
  onGoToLessons: () => void;
}

const CHARACTERS: Array<{
  id: HeroCharacterId;
  name: string;
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeBg: string;
}> = [
  {
    id: 'warrior',
    name: 'محارب',
    title: 'فارس المعرفة',
    desc: 'شجاع وسريع البديهة، يحمي مدن الدروس من نسيان الوحوش بثبات.',
    icon: Sword,
    badgeBg: 'bg-[#1E2AD3] text-white',
  },
  {
    id: 'wizard',
    name: 'ساحر',
    title: 'ساحر الفهم',
    desc: 'يحول الدروس الصعبة إلى تعويذات سهلة ويجمع الذهب بذكائه.',
    icon: Wand2,
    badgeBg: 'bg-[#8B3DFF] text-white',
  },
  {
    id: 'scientist',
    name: 'عالم',
    title: 'عالم الاستكشاف',
    desc: 'يحلل كل مادة بدقة ويهزم زعماء المواد بالعلم والمنطق.',
    icon: FlaskConical,
    badgeBg: 'bg-[#FFC400] text-[#1A1B4A]',
  },
];

export const HeroJourneyPage: React.FC<HeroJourneyPageProps> = ({
  lessons,
  onGoToLessons,
}) => {
  const [hero, setHero] = useState<HeroJourneyState | null>(null);
  const [loadingState, setLoadingState] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  const [activeBattle, setActiveBattle] = useState<{
    mode: 'city' | 'boss';
    lessonId?: string;
    subject?: string;
    title: string;
    questions: QuizQuestion[];
  } | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [battleResult, setBattleResult] = useState<{
    correct: number;
    total: number;
    gold: number;
    power: number;
    wonBoss?: boolean;
    crownTitle?: string;
  } | null>(null);

  const { getState, classForState, runAction } = useActionFeedback(1500);

  const loadHero = async () => {
    setLoadingState(true);
    try {
      const res = await fetchHeroState();
      setHero(res.hero);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر تحميل رحلة البطل حالياً.'
      );
    } finally {
      setLoadingState(false);
    }
  };

  useEffect(() => {
    void loadHero();
  }, [lessons.length]);

  const handleChooseCharacter = async (charId: HeroCharacterId) => {
    setErrorMsg('');
    setNoticeMsg('');
    await runAction(
      `char:${charId}`,
      async () => {
        const res = await selectHeroCharacter(charId);
        setHero(res.hero);
        const label = CHARACTERS.find((c) => c.id === charId)?.name || 'البطل';
        setNoticeMsg(`تم اختيار شخصية «${label}»! انطلق الآن لفتح المدن والدفاع عنها.`);
      },
      (err) => {
        setErrorMsg(err instanceof Error ? err.message : 'تعذر اختيار الشخصية.');
      }
    );
  };

  const handleOpenCityBattle = async (city: HeroCity) => {
    setErrorMsg('');
    setNoticeMsg('');
    setBattleResult(null);
    setAnswers({});
    await runAction(
      `city:${city.lessonId}`,
      async () => {
        const res = await generateHeroCityQuiz(city.lessonId);
        setActiveBattle({
          mode: 'city',
          lessonId: city.lessonId,
          title: city.underAttack
            ? `الدفاع عن مدينة: ${res.lessonTitle}`
            : `تدريب في مدينة: ${res.lessonTitle}`,
          questions: res.questions,
        });
      },
      (err) => {
        setErrorMsg(err instanceof Error ? err.message : AI_BUSY_MESSAGE);
      }
    );
  };

  const handleOpenBossBattle = async (subject: string) => {
    setErrorMsg('');
    setNoticeMsg('');
    setBattleResult(null);
    setAnswers({});
    await runAction(
      `boss:${subject}`,
      async () => {
        const res = await generateHeroBossQuiz(subject);
        setActiveBattle({
          mode: 'boss',
          subject: res.subject,
          title: `مواجهة زعيم مادة: ${res.subject}`,
          questions: res.questions,
        });
      },
      (err) => {
        setErrorMsg(err instanceof Error ? err.message : AI_BUSY_MESSAGE);
      }
    );
  };

  const handleSubmitBattle = async () => {
    if (!activeBattle) return;
    setErrorMsg('');
    const total = activeBattle.questions.length;
    let correct = 0;
    activeBattle.questions.forEach((q, idx) => {
      if (answers[idx] === q.correctIndex) correct += 1;
    });

    await runAction(
      'submit-battle',
      async () => {
        if (activeBattle.mode === 'city' && activeBattle.lessonId) {
          const res = await submitHeroCityAnswer({
            lessonId: activeBattle.lessonId,
            correctCount: correct,
            totalQuestions: total,
          });
          setHero(res.hero);
          setBattleResult({
            correct,
            total,
            gold: res.earnedGold,
            power: res.earnedPower,
          });
        } else if (activeBattle.mode === 'boss' && activeBattle.subject) {
          const res = await submitHeroBossQuiz({
            subject: activeBattle.subject,
            correctCount: correct,
            totalQuestions: total,
          });
          setHero(res.hero);
          setBattleResult({
            correct,
            total,
            gold: res.earnedGold,
            power: res.earnedPower,
            wonBoss: res.won,
            crownTitle: res.crownTitle,
          });
        }
      },
      (err) => {
        setErrorMsg(err instanceof Error ? err.message : 'تعذر تسجيل النتيجة.');
      }
    );
  };

  const activeCharacter = CHARACTERS.find((c) => c.id === hero?.character) || null;
  const submitState = getState('submit-battle');

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      {/* Header + Stats */}
      <section className="rafiqi-card p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-start gap-4">
          <div className="rafiqi-icon-box w-14 h-14 bg-[#FFC400] text-[#1A1B4A]">
            <MapIcon className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1A1B4A]">
              رحلة البطل
            </h1>
            <p className="text-base text-[#1A1B4A]/75 mt-1">
              كل درس يفتح مدينة جديدة على خريطتك؛ دافع عن المدن واجمع الذهب والقوة واهزم زعيم المادة.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 shrink-0">
          <div className="px-4 py-3 rounded-2xl bg-[#FFC400]/25 border border-[#FFC400] text-center">
            <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-[#1A1B4A]/80">
              <Coins className="w-4 h-4 text-[#1A1B4A]" />
              <span>الذهب</span>
            </div>
            <p className="text-xl font-extrabold text-[#1A1B4A] tabular-nums mt-0.5">
              {hero?.gold ?? 0}
            </p>
          </div>
          <div className="px-4 py-3 rounded-2xl bg-[#DCE8FF] border border-[#1E2AD3]/20 text-center">
            <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-[#1E2AD3]">
              <Zap className="w-4 h-4" />
              <span>القوة</span>
            </div>
            <p className="text-xl font-extrabold text-[#1E2AD3] tabular-nums mt-0.5">
              {hero?.power ?? 0}
            </p>
          </div>
          <div className="px-4 py-3 rounded-2xl bg-[#8B3DFF]/15 border border-[#8B3DFF]/25 text-center">
            <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-[#8B3DFF]">
              <Crown className="w-4 h-4" />
              <span>التيجان</span>
            </div>
            <p className="text-xl font-extrabold text-[#8B3DFF] tabular-nums mt-0.5">
              {hero?.crowns.length ?? 0}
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

      {noticeMsg && (
        <div className="p-4 rounded-2xl bg-[#DCE8FF] border border-[#1E2AD3]/30 text-[#1E2AD3] font-bold text-sm flex items-center gap-2.5">
          <Sparkles className="w-5 h-5 shrink-0 text-[#FFC400]" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {/* Character Selector */}
      <section className="rafiqi-card p-6 sm:p-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold text-[#1A1B4A]">
              {activeCharacter
                ? `شخصيتك الحالية: ${activeCharacter.name} (${activeCharacter.title})`
                : 'اختر شخصيتك للبدء في رحلة البطل'}
            </h2>
            <p className="text-sm text-[#1A1B4A]/70 mt-0.5">
              كل إجابة صحيحة تمنحك +10 ذهب و+5 قوة، ويمكنك تبديل شخصيتك متى شئت.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {CHARACTERS.map((char) => {
            const Icon = char.icon;
            const selected = hero?.character === char.id;
            const cState = getState(`char:${char.id}`);

            return (
              <button
                key={char.id}
                type="button"
                onClick={() => void handleChooseCharacter(char.id)}
                className={`p-5 rounded-3xl border-2 text-right flex flex-col justify-between gap-4 cursor-pointer transition-all ${
                  selected
                    ? 'bg-[#DCE8FF]/65 border-[#1E2AD3] shadow-md'
                    : 'bg-white border-[#1A1B4A]/10 hover:border-[#1E2AD3]/40'
                } ${classForState(cState)}`}
              >
                <div className="flex items-start gap-3">
                  <div className={`rafiqi-icon-box ${char.badgeBg}`}>
                    <Icon className="w-6 h-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-lg font-extrabold text-[#1A1B4A]">
                      {char.name} — {char.title}
                    </h3>
                    <p className="text-sm text-[#1A1B4A]/75 mt-1 leading-relaxed">
                      {char.desc}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs font-extrabold pt-2 border-t border-[#1A1B4A]/10">
                  <span className={selected ? 'text-[#1E2AD3]' : 'text-[#8B3DFF]'}>
                    {selected ? 'مختارة الآن ✓' : 'اضغط للاختيار'}
                  </span>
                  {cState === 'loading' && <Loader2 className="w-4 h-4 animate-spin text-[#1E2AD3]" />}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Earned Golden Crowns */}
      {hero && hero.crowns.length > 0 && (
        <section className="rafiqi-card p-6 bg-[#FFC400]/20 border-2 border-[#FFC400] space-y-3">
          <div className="flex items-center gap-3">
            <div className="rafiqi-icon-box bg-[#FFC400] text-[#1A1B4A]">
              <Crown className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-[#1A1B4A]">
                تيجانك الذهبية وألقاب البطولة
              </h2>
              <p className="text-sm text-[#1A1B4A]/75">
                أوسمة التميز التي حققتها بهزيمة زعماء المواد.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {hero.crowns.map((crown) => (
              <div
                key={crown.subject}
                className="p-4 rounded-2xl bg-white border border-[#FFC400] flex items-center gap-3 shadow-sm"
              >
                <Crown className="w-7 h-7 text-[#FFC400] fill-current shrink-0" />
                <div>
                  <p className="font-extrabold text-[#1A1B4A]">{crown.title}</p>
                  <p className="text-xs font-bold text-[#8B3DFF]">
                    تاج ذهبي — {crown.subject}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Active Battle Modal / Panel */}
      {activeBattle && (
        <section className="rafiqi-card p-6 sm:p-8 border-2 border-[#1E2AD3] space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="rafiqi-icon-box bg-[#1E2AD3] text-white">
                {activeBattle.mode === 'boss' ? (
                  <Trophy className="w-6 h-6 text-[#FFC400]" />
                ) : (
                  <Sword className="w-6 h-6 text-[#FFC400]" />
                )}
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-[#1A1B4A]">
                  {activeBattle.title}
                </h2>
                <p className="text-sm text-[#1A1B4A]/70">
                  كل إجابة صحيحة تضيف +10 ذهب و+5 قوة
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveBattle(null);
                setBattleResult(null);
              }}
              className="min-h-[44px] px-4 rounded-2xl bg-[#DCE8FF] text-[#1A1B4A] font-bold text-sm cursor-pointer"
            >
              إغلاق المواجهة
            </button>
          </div>

          {battleResult ? (
            <div className="p-6 rounded-3xl bg-[#DCE8FF]/60 border border-[#1E2AD3]/25 space-y-4 text-center">
              <h3 className="text-2xl font-extrabold text-[#1A1B4A]">
                {activeBattle.mode === 'boss'
                  ? battleResult.wonBoss
                    ? `مبروك! حصلت على لقب «${battleResult.crownTitle}» وتاج ذهبي!`
                    : 'اقتربت من هزيمة الزعيم! راجع المادة وحاول مرة أخرى.'
                  : 'تم الدفاع عن المدينة بنجاح!'}
              </h3>
              <p className="text-lg font-extrabold text-[#1E2AD3] tabular-nums">
                الإجابات الصحيحة: {battleResult.correct} من {battleResult.total}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-4 text-base font-extrabold tabular-nums">
                <span className="px-4 py-2 rounded-2xl bg-[#FFC400] text-[#1A1B4A]">
                  +{battleResult.gold} ذهب
                </span>
                <span className="px-4 py-2 rounded-2xl bg-[#8B3DFF] text-white">
                  +{battleResult.power} قوة
                </span>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {activeBattle.questions.map((q, qIdx) => (
                <div
                  key={qIdx}
                  className="p-5 rounded-3xl bg-[#DCE8FF]/35 border border-[#1A1B4A]/10 space-y-3"
                >
                  <p className="text-base sm:text-lg font-extrabold text-[#1A1B4A]">
                    {qIdx + 1}. {q.question}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, oIdx) => {
                      const chosen = answers[qIdx] === oIdx;
                      return (
                        <button
                          key={oIdx}
                          type="button"
                          onClick={() =>
                            setAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))
                          }
                          className={`min-h-[48px] p-3.5 rounded-2xl border text-right font-bold cursor-pointer ${
                            chosen
                              ? 'bg-[#1E2AD3] text-white border-[#1E2AD3]'
                              : 'bg-white text-[#1A1B4A] border-[#1A1B4A]/15 hover:bg-[#DCE8FF]'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={() => void handleSubmitBattle()}
                disabled={submitState === 'loading'}
                className={`min-h-[52px] px-8 rounded-2xl rafiqi-btn-gold font-extrabold text-base flex items-center gap-2 cursor-pointer ${classForState(
                  submitState
                )}`}
              >
                {submitState === 'loading' ? (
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
                    <Sword className="w-5 h-5" />
                    <span>تأكيد الهجوم وحساب الغنائم</span>
                  </>
                )}
              </button>
            </div>
          )}
        </section>
      )}

      {/* Interactive City Map */}
      {loadingState && !hero ? (
        <section className="rafiqi-card p-10 text-center space-y-3">
          <Loader2 className="w-9 h-9 text-[#1E2AD3] animate-spin mx-auto" />
          <p className="font-extrabold text-[#1A1B4A]">جاري بناء خريطة مدنك...</p>
        </section>
      ) : !hero || hero.cities.length === 0 ? (
        <section className="rafiqi-card p-10 text-center space-y-4">
          <div className="rafiqi-icon-box w-14 h-14 bg-[#DCE8FF] text-[#1E2AD3] mx-auto">
            <BookOpen className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-extrabold text-[#1A1B4A]">
            ارفع درس أولاً من صفحة إدارة دروسي لتفتح أول مدينة
          </h2>
          <p className="text-base text-[#1A1B4A]/70 max-w-md mx-auto">
            كل درس ترفعه يتحول إلى مدينة على خريطة البطل لتدافع عنها وتجمع الذهب والقوة.
          </p>
          <button
            type="button"
            onClick={onGoToLessons}
            className="min-h-[48px] px-6 rounded-2xl rafiqi-btn-primary font-extrabold cursor-pointer"
          >
            الذهاب إلى إدارة دروسي
          </button>
        </section>
      ) : (
        <>
          <section className="rafiqi-card p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-3">
              <div className="rafiqi-icon-box bg-[#1E2AD3] text-white">
                <MapIcon className="w-6 h-6 text-[#FFC400]" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-[#1A1B4A]">
                  خريطة المدن المفتوحة ({hero.cities.length})
                </h2>
                <p className="text-sm text-[#1A1B4A]/70">
                  المدن التي لم تُراجع منذ مدة تتعرض لهجوم الوحوش — اضغط للدفاع عنها واكسب الذهب!
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {hero.cities.map((city, idx) => {
                const cState = getState(`city:${city.lessonId}`);
                return (
                  <article
                    key={city.lessonId}
                    className={`p-5 rounded-3xl border-2 flex flex-col justify-between gap-4 ${
                      city.underAttack
                        ? 'bg-[#FFC400]/20 border-[#FFC400]'
                        : 'bg-[#DCE8FF]/45 border-[#1E2AD3]/20'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`rafiqi-icon-box ${
                          city.underAttack
                            ? 'bg-[#1A1B4A] text-[#FFC400]'
                            : 'bg-[#1E2AD3] text-white'
                        }`}
                      >
                        {city.underAttack ? (
                          <ShieldAlert className="w-6 h-6" />
                        ) : (
                          <ShieldCheck className="w-6 h-6 text-[#FFC400]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-extrabold text-[#8B3DFF]">
                          {city.subject
                            ? `المدينة ${idx + 1} · ${city.subject}`
                            : `المدينة ${idx + 1}`}
                        </p>
                        <h3 className="text-lg font-extrabold text-[#1A1B4A] truncate mt-0.5">
                          {city.title}
                        </h3>
                        <p className="text-xs font-bold text-[#1A1B4A]/75 mt-1 tabular-nums">
                          {city.underAttack
                            ? 'وحوش النسيان تهاجم هذه المدينة! دافع عنها الآن.'
                            : `محمية بنجاح · ${city.correctCount} إجابات صحيحة`}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={cState === 'loading'}
                      onClick={() => void handleOpenCityBattle(city)}
                      className={`min-h-[44px] w-full px-4 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer ${
                        city.underAttack ? 'rafiqi-btn-navy' : 'rafiqi-btn-primary'
                      } ${classForState(cState)}`}
                    >
                      {cState === 'loading' ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>جارٍ...</span>
                        </>
                      ) : (
                        <>
                          <Sword className="w-4 h-4 text-[#FFC400]" />
                          <span>
                            {city.underAttack
                              ? 'دافع عن المدينة (+ذهب وقوة)'
                              : 'تدريب سريع (+ذهب وقوة)'}
                          </span>
                        </>
                      )}
                    </button>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Subject Boss Challenges */}
          <section className="rafiqi-card p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-3">
              <div className="rafiqi-icon-box bg-[#8B3DFF] text-white">
                <Trophy className="w-6 h-6 text-[#FFC400]" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-[#1A1B4A]">
                  تحدي زعيم المادة
                </h2>
                <p className="text-sm text-[#1A1B4A]/70">
                  عند إكمال الدفاع عن جميع مدن أي مادة، يفتح امتحان «زعيم المادة» لتربح تاجاً ذهبياً ولقب البطولة.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {hero.subjects.map((sub) => {
                const bState = getState(`boss:${sub.subject}`);
                return (
                  <article
                    key={sub.subject}
                    className="p-5 rounded-3xl bg-[#DCE8FF]/40 border border-[#1A1B4A]/10 flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start gap-3">
                      <div className="rafiqi-icon-box bg-[#8B3DFF] text-white">
                        <Crown className="w-6 h-6 text-[#FFC400]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-lg font-extrabold text-[#1A1B4A]">
                          زعيم {sub.subject}
                        </h3>
                        <p className="text-xs font-bold text-[#1A1B4A]/75 mt-1 tabular-nums">
                          المدن المكتملة: {sub.defendedCount} من {sub.lessonCount}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!sub.bossUnlocked || bState === 'loading'}
                      onClick={() => void handleOpenBossBattle(sub.subject)}
                      className={`min-h-[44px] w-full px-4 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                        sub.crownEarned ? 'rafiqi-btn-gold' : 'rafiqi-btn-violet'
                      } ${classForState(bState)}`}
                    >
                      {bState === 'loading' ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>جارٍ...</span>
                        </>
                      ) : sub.crownEarned ? (
                        <>
                          <Crown className="w-4 h-4" />
                          <span>بطل {sub.subject} ✓ (تحدَّ مجدداً)</span>
                        </>
                      ) : sub.bossUnlocked ? (
                        <>
                          <Sword className="w-4 h-4 text-[#FFC400]" />
                          <span>تحدّ زعيم المادة الآن</span>
                        </>
                      ) : (
                        <span>دافع عن جميع مدن المادة أولاً</span>
                      )}
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
};
