import React, { useState } from 'react';
import { Link2, X, Loader2, CheckCircle2, AlertCircle, Eye } from 'lucide-react';
import { analyzeLessonUrl } from '../services/apiService';
import { createLesson } from '../services/supabaseService';
import { saveCustomSubjectOption } from '../utils/lessonDisplay';
import { LessonSubjectPicker } from './LessonSubjectPicker';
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
  const [subject, setSubject] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const trimmedTitle = title.trim();
  const trimmedSubject = subject.trim();
  const canSubmit = Boolean(url.trim() && trimmedTitle && trimmedSubject);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!url.trim()) {
      setErrorMsg('يرجى لصق رابط الدرس من يوتيوب أو أي منصة أخرى.');
      return;
    }
    if (!trimmedTitle) {
      setErrorMsg('يرجى كتابة عنوان الدرس أولاً (مثال: تعليم كتابة الحروف).');
      return;
    }
    if (!trimmedSubject) {
      setErrorMsg('يرجى اختيار اسم المادة أو إضافة مادة جديدة قبل الحفظ.');
      return;
    }

    setLoading(true);
    try {
      saveCustomSubjectOption(trimmedSubject);

      const analyzed = await analyzeLessonUrl({
        url: url.trim(),
        title: trimmedTitle,
        notes: notes.trim() || undefined,
      });

      const saved = await createLesson(userId, {
        title: trimmedTitle,
        subject: trimmedSubject,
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
      className="fixed inset-0 z-50 bg-[#1A1B4A]/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-lesson-title"
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl p-6 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#DCE8FF]">
          <div className="flex items-center gap-3">
            <div className="rafiqi-icon-box bg-[#1E2AD3] text-white">
              <Link2 className="w-6 h-6 text-[#FFC400]" />
            </div>
            <div>
              <h2
                id="add-lesson-title"
                className="text-xl font-extrabold text-[#1A1B4A]"
              >
                أضف درس جديد
              </h2>
              <p className="text-sm text-[#1A1B4A]/70">
                أدخل عنوان الدرس واسم المادة بدقة كما تحب أن يُحفظ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#DCE8FF] hover:bg-[#1E2AD3] text-[#1A1B4A] hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="mt-4 p-3.5 rounded-2xl bg-[#8B3DFF]/10 border border-[#8B3DFF]/30 text-[#1A1B4A] text-sm font-bold flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#8B3DFF]" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="lesson-title"
              className="block text-sm font-bold text-[#1A1B4A] mb-1.5"
            >
              عنوان الدرس *
            </label>
            <input
              id="lesson-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: تعليم كتابة الحروف"
              className="w-full min-h-[52px] px-4 rounded-2xl border border-[#DCE8FF] bg-[#DCE8FF]/30 text-[#1A1B4A] text-base font-bold focus:outline-none focus:ring-2 focus:ring-[#1E2AD3] focus:bg-white"
            />
          </div>

          <LessonSubjectPicker
            id="lesson-subject"
            label="اسم المادة *"
            value={subject}
            onChange={setSubject}
            disabled={loading}
          />

          <div className="p-3.5 rounded-2xl bg-[#FFC400]/20 border border-[#FFC400] flex items-center gap-2.5 text-sm font-extrabold text-[#1A1B4A]">
            <Eye className="w-4 h-4 shrink-0 text-[#1E2AD3]" />
            <span>
              سيتم الحفظ كـ: {trimmedTitle || '---'} - {trimmedSubject || '---'}
            </span>
          </div>

          <div>
            <label
              htmlFor="lesson-url"
              className="block text-sm font-bold text-[#1A1B4A] mb-1.5"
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
              className="w-full min-h-[52px] px-4 rounded-2xl border border-[#DCE8FF] bg-[#DCE8FF]/30 text-[#1A1B4A] text-base text-left focus:outline-none focus:ring-2 focus:ring-[#1E2AD3] focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="lesson-notes"
              className="block text-sm font-bold text-[#1A1B4A] mb-1.5"
            >
              محتوى إضافي أو ملاحظات من الدرس (اختياري)
            </label>
            <textarea
              id="lesson-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="الصق هنا نص الشرح أو النقاط الرئيسية من الفيديو ليتقيد بها البوت بدقة أكبر..."
              className="w-full p-4 rounded-2xl border border-[#DCE8FF] bg-[#DCE8FF]/30 text-[#1A1B4A] text-base focus:outline-none focus:ring-2 focus:ring-[#1E2AD3] focus:bg-white resize-y"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="submit"
              disabled={loading || !canSubmit}
              className="flex-1 min-h-[54px] rounded-2xl rafiqi-btn-gold font-extrabold text-base flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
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
              className="min-h-[54px] px-6 rounded-2xl bg-[#DCE8FF] hover:bg-[#1E2AD3] text-[#1A1B4A] hover:text-white font-bold text-base cursor-pointer"
            >
              إلغاء
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
