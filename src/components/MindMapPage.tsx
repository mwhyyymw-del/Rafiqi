import React, { useEffect, useState } from 'react';
import {
  Network,
  Loader2,
  BookOpen,
  Sparkles,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import {
  AI_BUSY_MESSAGE,
  apiFetchStudentLessons,
  generateLessonMindMap,
} from '../services/apiService';
import type { Lesson, MindMapData, StudentFile } from '../types';

interface MindMapPageProps {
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

const BRANCH_COLORS = [
  { bg: 'bg-[#1E2BD6]', light: 'bg-[#E6F2FA]', text: 'text-[#1E2BD6]', stroke: '#1E2BD6' },
  { bg: 'bg-[#7C3AED]', light: 'bg-[#7C3AED]/10', text: 'text-[#7C3AED]', stroke: '#7C3AED' },
  { bg: 'bg-emerald-600', light: 'bg-emerald-50', text: 'text-emerald-700', stroke: '#059669' },
  { bg: 'bg-[#F59E0B]', light: 'bg-amber-50', text: 'text-amber-800', stroke: '#D97706' },
  { bg: 'bg-rose-600', light: 'bg-rose-50', text: 'text-rose-700', stroke: '#E11D48' },
  { bg: 'bg-cyan-600', light: 'bg-cyan-50', text: 'text-cyan-700', stroke: '#0891B2' },
];

export const MindMapPage: React.FC<MindMapPageProps> = ({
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
        // Fallback cleanly to current prop lessons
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

  const [mindMap, setMindMap] = useState<MindMapData | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({});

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

  const handleGenerate = async () => {
    if (!activeLesson || loading) return;
    setLoading(true);
    setErrorMsg('');
    setExpandedNodes({});
    try {
      const data = await generateLessonMindMap({
        lesson: activeLesson,
        relatedFiles,
      });
      setMindMap(data);
    } catch (err) {
      setErrorMsg(formatFriendlyError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (autoGenerate && activeLesson && !loading && !loadingLessons) {
      onAutoGenerateConsumed?.();
      void handleGenerate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoGenerate, activeLesson?.id, loadingLessons]);

  const toggleNode = (id: string) => {
    setExpandedNodes((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleAll = (expand: boolean) => {
    if (!mindMap) return;
    const next: Record<string, boolean> = {};
    for (const b of mindMap.branches) {
      next[b.id] = expand;
      for (const c of b.children) {
        next[c.id] = expand;
      }
    }
    setExpandedNodes(next);
  };

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      <section className="rafiqi-card p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#1E2BD6] text-white flex items-center justify-center shrink-0 shadow-sm">
            <Network className="w-7 h-7 text-[#FFC107]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F1B4C]">
              خريطة ذهنية تلقائية
            </h1>
            <p className="text-base text-[#0F1B4C]/75 mt-1">
              عنوان الدرس في المنتصف وحوله فروع رئيسية وفرعية؛ اضغط على أي فرع لتوسيعه وقراءة شرحه.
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
                setMindMap(null);
                setErrorMsg('');
              }}
              aria-label="اختر الدرس للخريطة الذهنية"
              className="min-h-[48px] px-4 rounded-xl border border-[#0F1B4C]/15 bg-[#E6F2FA]/60 font-bold text-[#0F1B4C] focus:outline-none focus:border-[#1E2BD6]"
            >
              <option value="">-- اختر درساً من دروسك --</option>
              {dbLessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={loading || loadingLessons || !activeLesson}
              className="min-h-[48px] px-5 rounded-xl rafiqi-btn-primary font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Sparkles className="w-5 h-5 text-[#FFC107]" />
              )}
              <span>{mindMap ? 'تحديث الخريطة' : 'عرض كخريطة ذهنية'}</span>
            </button>
          </div>
        )}
      </section>

      {errorMsg && (
        <div className="p-4 sm:p-5 rounded-2xl bg-red-50 border border-red-200 text-red-900 font-bold text-sm sm:text-base flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
          {activeLesson && (
            <button
              type="button"
              onClick={handleGenerate}
              disabled={loading}
              className="min-h-[44px] px-5 rounded-xl bg-[#0F1B4C] hover:bg-[#1E2BD6] text-white font-extrabold text-sm flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-4 h-4" />
              <span>حاول مرة ثانية</span>
            </button>
          )}
        </div>
      )}

      {loadingLessons && dbLessons.length === 0 ? (
        <section className="rafiqi-card p-12 text-center space-y-3">
          <Loader2 className="w-10 h-10 text-[#1E2BD6] animate-spin mx-auto" />
          <p className="text-lg font-extrabold text-[#0F1B4C]">
            جاري جلب دروسك المحفوظة...
          </p>
        </section>
      ) : dbLessons.length === 0 ? (
        <section className="rafiqi-card p-10 text-center space-y-4">
          <BookOpen className="w-12 h-12 text-[#1E2BD6] mx-auto" />
          <h2 className="text-xl font-extrabold text-[#0F1B4C]">
            ارفع درس أولاً من صفحة دروسي
          </h2>
          <p className="text-base text-[#0F1B4C]/70 max-w-md mx-auto">
            لا توجد دروس محفوظة في حسابك حالياً. ارفع درساً أولاً لتتمكن من تحويله لخريطة ذهنية.
          </p>
          <button
            type="button"
            onClick={() => (onGoToLessons ? onGoToLessons() : onOpenAddLesson())}
            className="min-h-[48px] px-6 rounded-2xl rafiqi-btn-gold font-extrabold cursor-pointer"
          >
            الذهاب إلى صفحة رفع الدروس
          </button>
        </section>
      ) : loading ? (
        <section className="rafiqi-card p-12 text-center space-y-3">
          <Loader2 className="w-10 h-10 text-[#1E2BD6] animate-spin mx-auto" />
          <p className="text-lg font-extrabold text-[#0F1B4C]">
            يقوم رفيقي برسم الخريطة الذهنية وتفريع الأفكار...
          </p>
        </section>
      ) : mindMap ? (
        <section className="rafiqi-card p-6 sm:p-8 space-y-8">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => toggleAll(true)}
              className="min-h-[40px] px-4 rounded-xl bg-[#E6F2FA] text-[#1E2BD6] font-bold text-sm cursor-pointer"
            >
              توسيع جميع الفروع
            </button>
            <button
              type="button"
              onClick={() => toggleAll(false)}
              className="min-h-[40px] px-4 rounded-xl bg-slate-100 text-[#0F1B4C] font-bold text-sm cursor-pointer"
            >
              طي الكل
            </button>
          </div>

          {/* Central Node */}
          <div className="flex flex-col items-center">
            <div className="max-w-lg w-full p-6 rounded-3xl bg-gradient-to-br from-[#0F1B4C] to-[#1E2BD6] text-white text-center shadow-lg border-4 border-[#FFC107]">
              <span className="text-xs font-extrabold text-[#FFC107] block mb-1">
                عنوان الدرس المركزي
              </span>
              <h2 className="text-2xl font-extrabold">{mindMap.centerTitle}</h2>
              <p className="text-sm text-white/90 mt-2 leading-relaxed">
                {mindMap.centerSummary}
              </p>
            </div>
            <div className="w-1 h-8 bg-[#1E2BD6]/35" aria-hidden="true" />
          </div>

          {/* Branches Radiating Out */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {mindMap.branches.map((branch, bIdx) => {
              const palette = BRANCH_COLORS[bIdx % BRANCH_COLORS.length];
              const isBranchOpen = Boolean(expandedNodes[branch.id]);

              return (
                <div
                  key={branch.id}
                  className="rounded-3xl border border-slate-200 bg-white shadow-sm p-4 space-y-3 flex flex-col"
                >
                  <button
                    type="button"
                    aria-expanded={isBranchOpen}
                    onClick={() => toggleNode(branch.id)}
                    className={`w-full min-h-[56px] p-4 rounded-2xl ${palette.bg} text-white font-extrabold text-right flex items-center justify-between gap-2 shadow-sm cursor-pointer`}
                  >
                    <span className="text-base">{branch.title}</span>
                    {isBranchOpen ? (
                      <ChevronUp className="w-5 h-5 shrink-0" />
                    ) : (
                      <ChevronDown className="w-5 h-5 shrink-0" />
                    )}
                  </button>

                  {isBranchOpen && (
                    <div className={`p-3.5 rounded-2xl ${palette.light} text-sm text-[#0F1B4C] leading-relaxed`}>
                      {branch.explanation}
                    </div>
                  )}

                  {/* Sub-branches */}
                  <div className="space-y-2 pr-3 border-r-2 border-slate-200">
                    {branch.children.map((sub) => {
                      const isSubOpen = Boolean(expandedNodes[sub.id]);
                      return (
                        <div key={sub.id} className="space-y-1.5">
                          <button
                            type="button"
                            aria-expanded={isSubOpen}
                            onClick={() => toggleNode(sub.id)}
                            className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white text-right font-bold text-sm flex items-center justify-between gap-2 cursor-pointer ${palette.text}`}
                          >
                            <span>{sub.title}</span>
                            {isSubOpen ? (
                              <ChevronUp className="w-4 h-4 shrink-0" />
                            ) : (
                              <ChevronDown className="w-4 h-4 shrink-0" />
                            )}
                          </button>
                          {isSubOpen && (
                            <p className="text-xs sm:text-sm text-[#0F1B4C]/85 bg-white p-3 rounded-xl border border-slate-200 leading-relaxed">
                              {sub.explanation}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        <section className="rafiqi-card p-8 text-center">
          <p className="text-lg font-bold text-[#0F1B4C]">
            اختر الدرس واضغط «عرض كخريطة ذهنية» لتوليد الفروع والشرح التفاعلي.
          </p>
        </section>
      )}
    </div>
  );
};
