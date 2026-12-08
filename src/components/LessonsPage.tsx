import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Headphones,
  Loader2,
  Network,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { Lesson, PageId, StudentFile, StudentMemoryData } from '../types';
import { deleteLesson, updateLesson } from '../services/supabaseService';
import {
  getRealLessonTitle,
  hasValidLessonSubject,
  inferLessonSubject,
  saveCustomSubjectOption,
} from '../utils/lessonDisplay';
import { LessonSubjectPicker } from './LessonSubjectPicker';

interface LessonsPageProps {
  userId: string;
  lessons: Lesson[];
  files?: StudentFile[];
  onLessonUpdated: (lesson: Lesson, memory?: StudentMemoryData) => void;
  onLessonDeleted: (lessonId: string, memory?: StudentMemoryData) => void;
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
  files = [],
  onLessonUpdated,
  onLessonDeleted,
  onNavigate,
  onOpenAddLesson,
}) => {
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Central Edit Modal State
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSubject, setEditSubject] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  // Central Delete Confirmation Modal State
  const [deletingLesson, setDeletingLesson] = useState<Lesson | null>(null);
  const [confirmDeleting, setConfirmDeleting] = useState(false);

  const sortedLessons = [...lessons].sort(
    (a, b) =>
      new Date(b.publishedAt || b.createdAt).getTime() -
      new Date(a.publishedAt || a.createdAt).getTime()
  );

  const openEditModal = (lesson: Lesson) => {
    setEditError('');
    setSuccessMsg('');
    setEditingLesson(lesson);
    setEditTitle(getRealLessonTitle(lesson, files));
    setEditSubject(inferLessonSubject(lesson, files));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLesson) return;

    const cleanTitle = editTitle.trim();
    const cleanSubject = editSubject.trim();
    if (!cleanTitle) {
      setEditError('يرجى كتابة عنوان الدرس.');
      return;
    }
    if (!cleanSubject) {
      setEditError('يرجى اختيار اسم المادة أو إضافة مادة جديدة.');
      return;
    }

    setSavingEdit(true);
    setEditError('');
    try {
      saveCustomSubjectOption(cleanSubject);
      const res = await updateLesson(userId, editingLesson.id, {
        title: cleanTitle,
        subject: cleanSubject,
      });
      onLessonUpdated(res.lesson, res.memory);
      setEditingLesson(null);
      setSuccessMsg(`تم تحديث الدرس "${res.lesson.title} - ${res.lesson.subject}" في جميع أقسام المنصة.`);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'تعذر حفظ التعديل، حاول مرة أخرى.'
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingLesson) return;
    const target = deletingLesson;
    setConfirmDeleting(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await deleteLesson(userId, target.id);
      onLessonDeleted(target.id, res?.memory);
      setDeletingLesson(null);
      setSuccessMsg(`تم حذف درس "${getRealLessonTitle(target, files)}" بنجاح.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر حذف الدرس، حاول مرة أخرى.'
      );
      setDeletingLesson(null);
    } finally {
      setConfirmDeleting(false);
    }
  };

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      <section className="rafiqi-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="rafiqi-icon-box bg-[#1E2AD3] text-white">
            <BookOpen className="w-6 h-6 text-[#FFC400]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1A1B4A]">
              إدارة دروسي
            </h1>
            <p className="text-base text-[#1A1B4A]/75 mt-1">
              المكان المركزي الوحيد لعرض جميع دروسك وتعديل عناوينها وموادها أو حذفها.
            </p>
          </div>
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
        <div className="p-4 rounded-2xl bg-[#8B3DFF]/10 border border-[#8B3DFF]/30 text-[#1A1B4A] text-sm font-bold flex items-center gap-2.5">
          <AlertTriangle className="w-5 h-5 text-[#8B3DFF] shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-2xl bg-[#FFC400]/25 border border-[#FFC400] text-[#1A1B4A] text-sm font-extrabold flex items-center gap-2.5">
          <CheckCircle2 className="w-5 h-5 text-[#1E2AD3] shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {sortedLessons.length === 0 ? (
        <section className="rafiqi-card p-10 text-center">
          <div className="w-16 h-16 rounded-2xl bg-[#DCE8FF] text-[#1E2AD3] flex items-center justify-center mx-auto mb-4">
            <BookOpen className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-extrabold text-[#1A1B4A]">
            قائمة دروسك فارغة حالياً
          </h2>
          <p className="text-base text-[#1A1B4A]/70 mt-2 max-w-md mx-auto">
            أضف رابط فيديو أو ارفع ملفاً لتبدأ المذاكرة مع رفيقي.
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
        <section className="rafiqi-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-[#DCE8FF]/60 border-b border-[#1A1B4A]/10 text-[#1A1B4A] text-sm font-extrabold">
                  <th className="py-4 px-5">عنوان الدرس</th>
                  <th className="py-4 px-5">اسم المادة</th>
                  <th className="py-4 px-5 whitespace-nowrap">تاريخ الإضافة</th>
                  <th className="py-4 px-5 text-center whitespace-nowrap">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A1B4A]/10">
                {sortedLessons.map((lesson) => {
                  const rawTitle = getRealLessonTitle(lesson, files);
                  const subject = inferLessonSubject(lesson, files);
                  const validSubject = hasValidLessonSubject(lesson);
                  const safeExternal = lesson.videoUrl && isSafeHttpUrl(lesson.videoUrl);
                  const formattedDate = new Date(
                    lesson.publishedAt || lesson.createdAt
                  ).toLocaleDateString('ar-EG', {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  });

                  return (
                    <tr
                      key={lesson.id}
                      className="hover:bg-[#DCE8FF]/25 transition-colors align-middle"
                    >
                      <td className="py-4 px-5 min-w-[240px]">
                        <div className="font-extrabold text-base text-[#1A1B4A]">
                          {rawTitle}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-2">
                          <button
                            type="button"
                            onClick={() => onNavigate('chat', lesson.id)}
                            className="text-xs font-bold text-[#1E2AD3] hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Bot className="w-3.5 h-3.5" />
                            <span>اسأل بوتي</span>
                          </button>
                          <span className="text-[#1A1B4A]/25">·</span>
                          <button
                            type="button"
                            onClick={() => onNavigate('quiz', lesson.id)}
                            className="text-xs font-bold text-[#1A1B4A] hover:text-[#1E2AD3] hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" />
                            <span>اختبار</span>
                          </button>
                          <span className="text-[#1A1B4A]/25">·</span>
                          <button
                            type="button"
                            onClick={() => onNavigate('podcast', lesson.id)}
                            className="text-xs font-bold text-[#8B3DFF] hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Headphones className="w-3.5 h-3.5" />
                            <span>بودكاست</span>
                          </button>
                          <span className="text-[#1A1B4A]/25">·</span>
                          <button
                            type="button"
                            onClick={() => onNavigate('mind-map', lesson.id)}
                            className="text-xs font-bold text-[#1E2AD3] hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Network className="w-3.5 h-3.5" />
                            <span>خريطة</span>
                          </button>
                          {safeExternal && (
                            <>
                              <span className="text-[#1A1B4A]/25">·</span>
                              <a
                                href={lesson.videoUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs font-bold text-[#1A1B4A]/70 hover:text-[#1E2AD3] inline-flex items-center gap-1"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>الرابط</span>
                              </a>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="py-4 px-5 min-w-[190px]">
                        {validSubject ? (
                          <span className="font-extrabold text-sm text-[#1E2AD3]">
                            {subject}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openEditModal(lesson)}
                            className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#8B3DFF] hover:underline text-right cursor-pointer"
                          >
                            <AlertTriangle className="w-4 h-4 shrink-0 text-[#FFC400]" />
                            <span>مادة غير صحيحة - اضغط تعديل</span>
                          </button>
                        )}
                      </td>

                      <td className="py-4 px-5 text-sm font-bold text-[#1A1B4A]/75 whitespace-nowrap tabular-nums">
                        {formattedDate}
                      </td>

                      <td className="py-4 px-5 whitespace-nowrap">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(lesson)}
                            className="min-h-[42px] px-4 rounded-xl rafiqi-btn-primary font-bold text-sm inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                            <span>تعديل</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeletingLesson(lesson)}
                            className="min-h-[42px] px-4 rounded-xl bg-[#DCE8FF] hover:bg-[#1A1B4A] text-[#1A1B4A] hover:text-white font-bold text-sm inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                            <span>حذف</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Central Edit Modal (ONLY 2 fields: Title + Subject) */}
      {editingLesson && (
        <div
          className="fixed inset-0 z-50 bg-[#1A1B4A]/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-lesson-modal-title"
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl p-6">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#DCE8FF]">
              <div className="flex items-center gap-3">
                <div className="rafiqi-icon-box bg-[#1E2AD3] text-white">
                  <Pencil className="w-5 h-5 text-[#FFC400]" />
                </div>
                <h2
                  id="edit-lesson-modal-title"
                  className="text-xl font-extrabold text-[#1A1B4A]"
                >
                  تعديل الدرس
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingLesson(null)}
                aria-label="إغلاق"
                className="min-w-[44px] min-h-[44px] rounded-xl bg-[#DCE8FF] text-[#1A1B4A] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editError && (
              <div className="mt-4 p-3 rounded-2xl bg-[#8B3DFF]/10 border border-[#8B3DFF]/30 text-sm font-bold text-[#1A1B4A]">
                {editError}
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="edit-lesson-title"
                  className="block text-sm font-bold text-[#1A1B4A] mb-1.5"
                >
                  تعديل عنوان الدرس
                </label>
                <input
                  id="edit-lesson-title"
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="أدخل عنوان الدرس الصحيح"
                  className="w-full min-h-[52px] px-4 rounded-2xl border border-[#DCE8FF] bg-[#DCE8FF]/30 text-[#1A1B4A] text-base font-bold focus:outline-none focus:ring-2 focus:ring-[#1E2AD3] focus:bg-white"
                />
              </div>

              <LessonSubjectPicker
                id="edit-lesson-subject"
                label="تعديل اسم المادة"
                value={editSubject}
                onChange={setEditSubject}
                disabled={savingEdit}
              />

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="submit"
                  disabled={savingEdit || !editTitle.trim() || !editSubject.trim()}
                  className="flex-1 min-h-[50px] rounded-2xl rafiqi-btn-gold font-extrabold text-base flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {savingEdit ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>جاري الحفظ...</span>
                    </>
                  ) : (
                    <span>حفظ التعديل</span>
                  )}
                </button>
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditingLesson(null)}
                  className="min-h-[50px] px-5 rounded-2xl bg-[#DCE8FF] text-[#1A1B4A] font-bold text-base cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Central Delete Confirmation Modal */}
      {deletingLesson && (
        <div
          className="fixed inset-0 z-50 bg-[#1A1B4A]/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-lesson-modal-title"
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl p-6 space-y-5">
            <div className="flex items-start gap-3">
              <div className="rafiqi-icon-box bg-[#FFC400] text-[#1A1B4A]">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h2
                  id="delete-lesson-modal-title"
                  className="text-xl font-extrabold text-[#1A1B4A]"
                >
                  تأكيد حذف الدرس
                </h2>
                <p className="text-base font-bold text-[#1A1B4A]/85 mt-1">
                  هل أنت متأكد من حذف درس {getRealLessonTitle(deletingLesson, files)}؟
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                disabled={confirmDeleting}
                onClick={() => void handleConfirmDelete()}
                className="flex-1 min-h-[50px] rounded-2xl rafiqi-btn-navy font-extrabold text-base flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {confirmDeleting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>جاري الحذف...</span>
                  </>
                ) : (
                  <span>حذف الدرس</span>
                )}
              </button>
              <button
                type="button"
                disabled={confirmDeleting}
                onClick={() => setDeletingLesson(null)}
                className="min-h-[50px] px-5 rounded-2xl bg-[#DCE8FF] text-[#1A1B4A] font-bold text-base cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
