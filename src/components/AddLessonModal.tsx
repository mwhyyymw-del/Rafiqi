import React, { useState } from 'react';
import { Link2, X, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { analyzeLessonUrl } from '../services/apiService';
import { createLesson } from '../services/supabaseService';
import type { Lesson } from '../types';

interface AddLessonModalProps {
  userId: string;
  onClose: () => void;
  onLessonAdded: (lesson: Lesson, openChat: boolean) => void;
}

export const AddLessonModal: React.FC<AddLessonModalProps> = ({
  userId,
  onClose,
  onLessonAdded,
}) => {
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!url.trim()) {
      setErrorMsg('يرجى لصق رابط الدرس من يوتيوب أو أي منصة أخرى.');
      return;
    }

    setLoading(true);
    try {
      const analyzed = await analyzeLessonUrl({
        url: url.trim(),
        title: title.trim() || undefined,
        notes: notes.trim() || undefined,
      });

      const saved = await createLesson(userId, {
        title: analyzed.title,
        videoUrl: url.trim(),
        platform: analyzed.platform,
        author: analyzed.author,
        summary: analyzed.summary,
        content: analyzed.content,
        publishedAt: analyzed.publishedAt,
      });

      onLessonAdded(saved, true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر حفظ الدرس، حاول مرة أخرى.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F1B4C]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-lesson-title"
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl p-6 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#1E2BD6]/10 text-[#1E2BD6] flex items-center justify-center">
              <Link2 className="w-6 h-6" />
            </div>
            <div>
              <h2
                id="add-lesson-title"
                className="text-xl font-extrabold text-[#0F1B4C]"
              >
                أضف درس جديد
              </h2>
              <p className="text-sm text-[#0F1B4C]/70">
                الصق رابط يوتيوب أو أي منصة تعليمية
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-[#0F1B4C] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="mt-4 p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm font-medium flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="lesson-url"
              className="block text-sm font-bold text-[#0F1B4C] mb-1.5"
            >
              رابط الفيديو أو الدرس *
            </label>
            <input
              id="lesson-url"
              type="url"
              dir="ltr"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full min-h-[52px] px-4 rounded-2xl border border-slate-200 bg-slate-50 text-[#0F1B4C] text-base text-left focus:outline-none focus:ring-2 focus:ring-[#1E2BD6] focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="lesson-title"
              className="block text-sm font-bold text-[#0F1B4C] mb-1.5"
            >
              عنوان الدرس (اختياري — يتعرف عليه رفيقي تلقائياً)
            </label>
            <input
              id="lesson-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: شرح قوانين نيوتن للحركة"
              className="w-full min-h-[52px] px-4 rounded-2xl border border-slate-200 bg-slate-50 text-[#0F1B4C] text-base focus:outline-none focus:ring-2 focus:ring-[#1E2BD6] focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="lesson-notes"
              className="block text-sm font-bold text-[#0F1B4C] mb-1.5"
            >
              محتوى إضافي أو ملاحظات من الدرس (اختياري)
            </label>
            <textarea
              id="lesson-notes"
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="الصق هنا نص الشرح أو النقاط الرئيسية من الفيديو ليتقيد بها البوت بدقة أكبر..."
              className="w-full p-4 rounded-2xl border border-slate-200 bg-slate-50 text-[#0F1B4C] text-base focus:outline-none focus:ring-2 focus:ring-[#1E2BD6] focus:bg-white resize-y"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="submit"
              disabled={loading}
              className="flex-1 min-h-[54px] rounded-2xl rafiqi-btn-gold font-extrabold text-base flex items-center justify-center gap-2 shadow-sm disabled:opacity-60 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>جاري تحليل وحفظ الدرس...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-5 h-5" />
                  <span>حفظ الدرس والدردشة مع بوتي</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="min-h-[54px] px-6 rounded-2xl bg-slate-100 hover:bg-slate-200 text-[#0F1B4C] font-bold text-base cursor-pointer"
            >
              إلغاء
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
