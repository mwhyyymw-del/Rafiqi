import React, { useState, useRef } from 'react';
import {
  UploadCloud,
  FileText,
  Image as ImageIcon,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { analyzeUploadedFile } from '../services/apiService';
import { createLesson, saveStudentFile } from '../services/supabaseService';
import type { Lesson, StudentFile } from '../types';

interface UploadFileModalProps {
  userId: string;
  lessons: Lesson[];
  onClose: () => void;
  onFileSaved: (file: StudentFile, createdLesson?: Lesson) => void;
}

const MAX_NON_IMAGE_BYTES = 3 * 1024 * 1024; // Keeps base64 JSON safely under Vercel 4.5MB limit
const MAX_RAW_IMAGE_BYTES = 15 * 1024 * 1024;

function compressImageToDataUrl(
  file: File,
  maxDimension: number,
  quality: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('تعذر معالجة الصورة على هذا المتصفح.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('تعذر قراءة الصورة المختارة.'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('تعذر فتح ملف الصورة.'));
    reader.readAsDataURL(file);
  });
}

function isPlainTextFile(file: File): boolean {
  const lowerName = file.name.toLowerCase();
  return (
    file.type.startsWith('text/') ||
    lowerName.endsWith('.txt') ||
    lowerName.endsWith('.md') ||
    lowerName.endsWith('.csv')
  );
}

export const UploadFileModal: React.FC<UploadFileModalProps> = ({
  userId,
  lessons,
  onClose,
  onFileSaved,
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [compressedImageDataUrl, setCompressedImageDataUrl] =
    useState<string>('');
  const [linkedLessonId, setLinkedLessonId] = useState<string>('new');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFilePick = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg('');

    const isImg = file.type.startsWith('image/');
    if (isImg && file.size > MAX_RAW_IMAGE_BYTES) {
      setErrorMsg('حجم الصورة كبير جداً. الحد الأقصى 15 ميجابايت.');
      return;
    }
    if (!isImg && file.size > MAX_NON_IMAGE_BYTES) {
      setErrorMsg(
        'حجم الملف يتجاوز الحد المسموح للرفع السريع (3 ميجابايت لملفات PDF والنصوص). يرجى ضغط الملف أو اختيار جزء منه.'
      );
      return;
    }

    setSelectedFile(file);
    if (isImg) {
      try {
        const analysisUrl = await compressImageToDataUrl(file, 1600, 0.82);
        const thumbUrl = await compressImageToDataUrl(file, 480, 0.72);
        setCompressedImageDataUrl(analysisUrl);
        setPreviewUrl(thumbUrl);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'تعذر تجهيز الصورة للرفع.'
        );
        setSelectedFile(null);
        setPreviewUrl('');
        setCompressedImageDataUrl('');
      }
    } else {
      setPreviewUrl('');
      setCompressedImageDataUrl('');
    }
  };

  const readAsBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const idx = res.indexOf(',');
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = () => reject(new Error('تعذر قراءة الملف.'));
      reader.readAsDataURL(file);
    });

  const handleUploadAndAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMsg('يرجى اختيار صورة أو ملف أولاً.');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    try {
      const linkedLesson =
        linkedLessonId !== 'new'
          ? lessons.find((l) => l.id === linkedLessonId)
          : undefined;

      let base64Data: string | undefined;
      let textContent: string | undefined;
      let uploadMime = selectedFile.type || 'application/octet-stream';

      if (selectedFile.type.startsWith('image/') && compressedImageDataUrl) {
        const commaIdx = compressedImageDataUrl.indexOf(',');
        base64Data =
          commaIdx >= 0
            ? compressedImageDataUrl.slice(commaIdx + 1)
            : compressedImageDataUrl;
        uploadMime = 'image/jpeg';
      } else if (isPlainTextFile(selectedFile)) {
        textContent = await selectedFile.text();
        uploadMime = selectedFile.type || 'text/plain';
      } else {
        base64Data = await readAsBase64(selectedFile);
      }

      const analyzed = await analyzeUploadedFile({
        fileName: selectedFile.name,
        mimeType: uploadMime,
        base64Data,
        textContent,
        lessonTitle: linkedLesson?.title,
      });

      let targetLessonId = linkedLesson?.id || null;
      let newLesson: Lesson | undefined;

      if (linkedLessonId === 'new') {
        newLesson = await createLesson(userId, {
          title: analyzed.suggestedTitle || selectedFile.name,
          videoUrl: '',
          platform: selectedFile.type.startsWith('image/')
            ? 'صورة مرفوعة'
            : 'ملف مرفوع',
          summary: analyzed.summary,
          content: analyzed.extractedText || analyzed.summary,
        });
        targetLessonId = newLesson.id;
      }

      const savedFile = await saveStudentFile(userId, {
        lessonId: targetLessonId,
        fileName: selectedFile.name,
        fileType: uploadMime,
        summary: analyzed.summary,
        extractedText: analyzed.extractedText,
        previewDataUrl: previewUrl || undefined,
      });

      onFileSaved(savedFile, newLesson);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'تعذر تحليل الملف، تأكد من وضوح الصورة أو نوع الملف.'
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
      aria-labelledby="upload-file-title"
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl p-6 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#7C3AED]/10 text-[#7C3AED] flex items-center justify-center">
              <UploadCloud className="w-6 h-6" />
            </div>
            <div>
              <h2
                id="upload-file-title"
                className="text-xl font-extrabold text-[#0F1B4C]"
              >
                ارفع ملف أو صورة
              </h2>
              <p className="text-sm text-[#0F1B4C]/70">
                سيتعرف رفيقي على المحتوى ويشرحه لك فوراً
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

        <form onSubmit={handleUploadAndAnalyze} className="mt-5 space-y-4">
          <input
            ref={inputRef}
            type="file"
            accept="image/*,.pdf,.txt,.md,.csv"
            onChange={(e) => {
              void handleFilePick(e.target.files?.[0]);
            }}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="w-full min-h-[140px] p-5 rounded-2xl border-2 border-dashed border-[#7C3AED]/40 bg-[#C4B5FD]/15 hover:bg-[#C4B5FD]/25 transition-colors flex flex-col items-center justify-center text-center gap-2 cursor-pointer"
          >
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="معاينة الصورة المرفوعة"
                referrerPolicy="no-referrer"
                className="max-h-40 rounded-xl object-contain"
              />
            ) : selectedFile ? (
              <div className="flex items-center gap-3 text-[#0F1B4C]">
                <FileText className="w-8 h-8 text-[#7C3AED]" />
                <span className="font-bold text-base">{selectedFile.name}</span>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2 text-[#7C3AED]">
                  <ImageIcon className="w-7 h-7" />
                  <FileText className="w-7 h-7" />
                </div>
                <span className="font-extrabold text-base text-[#0F1B4C]">
                  اضغط لاختيار صورة أو ملف PDF أو نص
                </span>
                <span className="text-sm text-[#0F1B4C]/65">
                  صورة سبورة، ورقة عمل، كتاب، أو ملخص (يتم ضغط الصور تلقائياً)
                </span>
              </>
            )}
          </button>

          <div>
            <label
              htmlFor="file-lesson-link"
              className="block text-sm font-bold text-[#0F1B4C] mb-1.5"
            >
              ربط الملف بدرس
            </label>
            <select
              id="file-lesson-link"
              value={linkedLessonId}
              onChange={(e) => setLinkedLessonId(e.target.value)}
              className="w-full min-h-[52px] px-4 rounded-2xl border border-slate-200 bg-slate-50 text-[#0F1B4C] text-base font-medium focus:outline-none focus:ring-2 focus:ring-[#7C3AED] focus:bg-white"
            >
              <option value="new">إنشاء درس جديد من هذا الملف تلقائياً</option>
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  إلحاق بدرس: {l.title}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="submit"
              disabled={loading || !selectedFile}
              className="flex-1 min-h-[54px] rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>رفيقي يقرأ الملف الآن...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-5 h-5" />
                  <span>تحليل الملف وحفظه</span>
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
