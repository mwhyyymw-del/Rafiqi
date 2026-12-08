import React, { useState } from 'react';
import {
  BookOpen,
  Bot,
  ClipboardCheck,
  ExternalLink,
  Headphones,
  Network,
  Plus,
  Trash2,
  Video,
} from 'lucide-react';
import type { Lesson, PageId } from '../types';
import { deleteLesson } from '../services/supabaseService';

interface LessonsPageProps {
  userId: string;
  lessons: Lesson[];
  onLessonsChanged: (lessons: Lesson[]) => void;
  onNavigate: (page: PageId, lessonId?: string) => void;
  onOpenAddLesson: () => void;
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export const LessonsPage: React.FC<LessonsPageProps> = ({
  userId,
  lessons,
  onLessonsChanged,
  onNavigate,
  onOpenAddLesson,
}) => {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const sortedLessons = [...lessons].sort(
    (a, b) =>
      new Date(b.publishedAt || b.createdAt).getTime() -
      new Date(a.publishedAt || a.createdAt).getTime()
  );

  const handleDelete = async (lessonId: string) => {
    setDeletingId(lessonId);
    setErrorMsg('');
    try {
      await deleteLesson(userId, lessonId);
      onLessonsChanged(lessons.filter((l) => l.id !== lessonId));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر حذف الدرس، حاول مرة أخرى.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      <section className="rafiqi-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F1B4C]">
            دروسي السابقة
          </h1>
          <p className="text-base text-[#0F1B4C]/75 mt-1">
            جميع دروسك مرتبة من الأحدث للأقدم مع منصة الفيديو وتاريخ النشر
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAddLesson}
          className="min-h-[52px] px-6 rounded-2xl rafiqi-btn-gold font-extrabold text-base flex items-center justify-center gap-2 shadow-sm shrink-0 cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          <span>أضف درس جديد</span>
        </button>
      </section>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm font-bold">
          {errorMsg}
        </div>
      )}

      {sortedLessons.length === 0 ? (
        <section className="rafiqi-card p-10 text-center">
          <div className="w-16 h-16 rounded-2xl bg-[#AED6F1]/40 text-[#1E2BD6] flex items-center justify-center mx-auto mb-4">
            <BookOpen className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-extrabold text-[#0F1B4C]">
            قائمة دروسك فارغة حالياً
          </h2>
          <p className="text-base text-[#0F1B4C]/70 mt-2 max-w-md mx-auto">
            أضف رابط فيديو من يوتيوب أو أي منصة تعليمية ليحفظه رفيقي هنا ويرتبه لك.
          </p>
          <button
            type="button"
            onClick={onOpenAddLesson}
            className="mt-5 min-h-[52px] px-6 rounded-2xl rafiqi-btn-primary font-bold text-base inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-5 h-5" />
            <span>إضافة أول درس</span>
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sortedLessons.map((lesson) => {
            const safeExternal = lesson.videoUrl && isSafeHttpUrl(lesson.videoUrl);
            const formattedDate = new Date(
              lesson.publishedAt || lesson.createdAt
            ).toLocaleDateString('ar-EG', {
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            });

            return (
              <article
                key={lesson.id}
                className="rafiqi-card p-6 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-[#1E2BD6]/10 text-[#1E2BD6] flex items-center justify-center shrink-0 mt-0.5">
                        <Video className="w-6 h-6" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-lg font-extrabold text-[#0F1B4C] leading-snug">
                          {lesson.title}
                        </h2>
                        <p className="text-sm font-medium text-[#7C3AED] mt-1 tabular-nums">
                          منصة الفيديو: {lesson.platform} · تاريخ النشر: {formattedDate}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={deletingId === lesson.id}
                      onClick={() => handleDelete(lesson.id)}
                      aria-label={`حذف درس ${lesson.title}`}
                      className="min-w-[44px] min-h-[44px] rounded-xl text-[#0F1B4C]/45 hover:text-red-600 hover:bg-red-50 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>

                  {lesson.summary && (
                    <p className="mt-3 text-base text-[#0F1B4C]/80 leading-relaxed line-clamp-3">
                      {lesson.summary}
                    </p>
                  )}
                </div>

                <div className="pt-4 border-t border-slate-100 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onNavigate('chat', lesson.id)}
                      className="flex-1 min-h-[46px] px-3.5 rounded-xl rafiqi-btn-primary font-bold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Bot className="w-4 h-4 shrink-0" />
                      <span>اسأل بوتي</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onNavigate('quiz', lesson.id)}
                      className="flex-1 min-h-[46px] px-3.5 rounded-xl rafiqi-btn-gold font-bold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <ClipboardCheck className="w-4 h-4 shrink-0" />
                      <span>اختبرني</span>
                    </button>

                    {safeExternal && (
                      <a
                        href={lesson.videoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="فتح رابط الفيديو"
                        className="min-w-[46px] min-h-[46px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F1B4C] flex items-center justify-center shrink-0"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onNavigate('podcast', lesson.id)}
                      className="flex-1 min-h-[46px] px-3.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Headphones className="w-4 h-4 shrink-0" />
                      <span>استمع كبودكاست</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onNavigate('mind-map', lesson.id)}
                      className="flex-1 min-h-[46px] px-3.5 rounded-xl bg-[#AED6F1]/45 hover:bg-[#AED6F1]/75 text-[#0F1B4C] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Network className="w-4 h-4 shrink-0 text-[#1E2BD6]" />
                      <span>عرض كخريطة ذهنية</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
