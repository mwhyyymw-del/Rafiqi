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
  Check,
} from 'lucide-react';
import {
  AI_BUSY_MESSAGE,
  apiFetchStudentLessons,
  generateLessonMindMap,
} from '../services/apiService';
import { useActionFeedback } from '../hooks/useActionFeedback';
import {
  formatLessonDropdownLabel,
  getRealLessonTitle,
} from '../utils/lessonDisplay';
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
  { bg: 'bg-[#1E2AD3] text-white', light: 'bg-[#DCE8FF]/70', text: 'text-[#1E2AD3]' },
  { bg: 'bg-[#8B3DFF] text-white', light: 'bg-[#8B3DFF]/10', text: 'text-[#8B3DFF]' },
  { bg: 'bg-[#FFC400] text-[#1A1B4A]', light: 'bg-[#FFC400]/20', text: 'text-[#1A1B4A]' },
  { bg: 'bg-[#1A1B4A] text-white', light: 'bg-[#DCE8FF]/80', text: 'text-[#1A1B4A]' },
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

  const { getState, classForState, runAction } = useActionFeedback(1600);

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

  const handleGenerate = async (btnKey = 'generate-mindmap') => {
    if (!activeLesson || loading) return;
    setLoading(true);
    setErrorMsg('');
    setExpandedNodes({});

    const normalizedLesson: Lesson = {
      ...activeLesson,
      title: getRealLessonTitle(activeLesson, files),
    };

    await runAction(
      btnKey,
      async () => {
        const data = await generateLessonMindMap({
          lesson: normalizedLesson,
          relatedFiles,
        });
        setMindMap(data);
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
      void handleGenerate('generate-mindmap');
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

  const genState = getState('generate-mindmap');
  const retryState = getState('retry-mindmap');

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      <section className="rafiqi-card p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="rafiqi-icon-box w-14 h-14 bg-[#1E2AD3] text-white">
            <Network className="w-7 h-7 text-[#FFC400]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1A1B4A]">
              خريطة ذهنية تلقائية
            </h1>
            <p className="text-base text-[#1A1B4A]/75 mt-1">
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
              className="min-h-[48px] px-4 rounded-2xl border border-[#1A1B4A]/15 bg-[#DCE8FF]/60 font-bold text-[#1A1B4A] focus:outline-none focus:border-[#1E2AD3]"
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
              onClick={() => void handleGenerate('generate-mindmap')}
              disabled={loading || loadingLessons || !activeLesson}
              className={`min-h-[48px] px-5 rounded-2xl rafiqi-btn-primary font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${classForState(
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
                  <span>{mindMap ? 'تحديث الخريطة' : 'عرض كخريطة ذهنية'}</span>
                </>
              )}
            </button>
          </div>
        )}
      </section>

      {errorMsg && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[#FFC400]/20 border border-[#FFC400] text-[#1A1B4A] font-bold text-sm sm:text-base flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 text-[#1E2AD3]" />
            <span>{errorMsg}</span>
          </div>
          {activeLesson && (
            <button
              type="button"
              onClick={() => void handleGenerate('retry-mindmap')}
              disabled={loading}
              className={`min-h-[44px] px-5 rounded-2xl rafiqi-btn-navy font-extrabold text-sm flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50 ${classForState(
                retryState
              )}`}
            >
              {retryState === 'loading' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RotateCcw className="w-4 h-4 text-[#FFC400]" />
              )}
              <span>{retryState === 'loading' ? 'جارٍ...' : 'حاول مرة ثانية'}</span>
            </button>
          )}
        </div>
      )}

      {loadingLessons && dbLessons.length === 0 ? (
        <section className="rafiqi-card p-12 text-center space-y-3">
          <Loader2 className="w-10 h-10 text-[#1E2AD3] animate-spin mx-auto" />
          <p className="text-lg font-extrabold text-[#1A1B4A]">
            جاري جلب دروسك المحفوظة...
          </p>
        </section>
      ) : dbLessons.length === 0 ? (
        <section className="rafiqi-card p-10 text-center space-y-4">
          <div className="rafiqi-icon-box w-14 h-14 bg-[#DCE8FF] text-[#1E2AD3] mx-auto">
            <BookOpen className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-extrabold text-[#1A1B4A]">
            ارفع درس أولاً من صفحة إدارة دروسي
          </h2>
          <p className="text-base text-[#1A1B4A]/70 max-w-md mx-auto">
            لا توجد دروس محفوظة في حسابك حالياً. ارفع درساً أولاً لتتمكن من تحويله لخريطة ذهنية.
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
          <Loader2 className="w-10 h-10 text-[#1E2AD3] animate-spin mx-auto" />
          <p className="text-lg font-extrabold text-[#1A1B4A]">
            يقوم رفيقي برسم الخريطة الذهنية لدرس «{activeLesson ? getRealLessonTitle(activeLesson, files) : ''}»...
          </p>
        </section>
      ) : mindMap ? (
        <section className="rafiqi-card p-6 sm:p-8 space-y-8">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => toggleAll(true)}
              className="min-h-[44px] px-4 rounded-2xl bg-[#DCE8FF] hover:bg-[#DCE8FF]/80 text-[#1E2AD3] font-bold text-sm cursor-pointer"
            >
              توسيع جميع الفروع
            </button>
            <button
              type="button"
              onClick={() => toggleAll(false)}
              className="min-h-[44px] px-4 rounded-2xl bg-[#DCE8FF]/55 hover:bg-[#DCE8FF] text-[#1A1B4A] font-bold text-sm cursor-pointer"
            >
              طي الكل
            </button>
          </div>

          <div className="flex flex-col items-center">
            <div className="max-w-lg w-full p-6 rounded-3xl bg-[#1E2AD3] text-white text-center shadow-lg border-4 border-[#FFC400]">
              <span className="text-xs font-extrabold text-[#FFC400] block mb-1">
                عنوان الدرس المركزي
              </span>
              <h2 className="text-2xl font-extrabold">{mindMap.centerTitle}</h2>
              <p className="text-sm text-white/90 mt-2 leading-relaxed">
                {mindMap.centerSummary}
              </p>
            </div>
            <div className="w-1 h-8 bg-[#1E2AD3]/35" aria-hidden="true" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {mindMap.branches.map((branch, bIdx) => {
              const palette = BRANCH_COLORS[bIdx % BRANCH_COLORS.length];
              const isBranchOpen = Boolean(expandedNodes[branch.id]);

              return (
                <div
                  key={branch.id}
                  className="rounded-3xl border border-[#1A1B4A]/10 bg-white shadow-sm p-4 space-y-3 flex flex-col"
                >
                  <button
                    type="button"
                    aria-expanded={isBranchOpen}
                    onClick={() => toggleNode(branch.id)}
                    className={`w-full min-h-[56px] p-4 rounded-2xl ${palette.bg} font-extrabold text-right flex items-center justify-between gap-2 shadow-sm cursor-pointer`}
                  >
                    <span className="text-base">{branch.title}</span>
                    {isBranchOpen ? (
                      <ChevronUp className="w-5 h-5 shrink-0" />
                    ) : (
                      <ChevronDown className="w-5 h-5 shrink-0" />
                    )}
                  </button>

                  {isBranchOpen && (
                    <div className={`p-3.5 rounded-2xl ${palette.light} text-sm text-[#1A1B4A] leading-relaxed font-medium`}>
                      {branch.explanation}
                    </div>
                  )}

                  <div className="space-y-2 pr-3 border-r-2 border-[#1A1B4A]/15">
                    {branch.children.map((sub) => {
                      const isSubOpen = Boolean(expandedNodes[sub.id]);
                      return (
                        <div key={sub.id} className="space-y-1.5">
                          <button
                            type="button"
                            aria-expanded={isSubOpen}
                            onClick={() => toggleNode(sub.id)}
                            className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl border border-[#1A1B4A]/10 bg-[#DCE8FF]/45 hover:bg-white text-right font-bold text-sm flex items-center justify-between gap-2 cursor-pointer ${palette.text}`}
                          >
                            <span>{sub.title}</span>
                            {isSubOpen ? (
                              <ChevronUp className="w-4 h-4 shrink-0" />
                            ) : (
                              <ChevronDown className="w-4 h-4 shrink-0" />
                            )}
                          </button>
                          {isSubOpen && (
                            <p className="text-xs sm:text-sm text-[#1A1B4A]/85 bg-white p-3 rounded-2xl border border-[#1A1B4A]/10 leading-relaxed">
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
          <p className="text-lg font-bold text-[#1A1B4A]">
            {activeLesson
              ? `الدرس المختار: ${formatLessonDropdownLabel(activeLesson, files)} — اضغط «عرض كخريطة ذهنية» للبدء.`
              : 'اختر الدرس واضغط «عرض كخريطة ذهنية» لتوليد الفروع والشرح التفاعلي.'}
          </p>
        </section>
      )}
    </div>
  );
};
