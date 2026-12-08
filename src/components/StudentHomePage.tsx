import React, { useRef, useState } from 'react';
import {
  Bot,
  Link2,
  UploadCloud,
  BookOpen,
  Camera,
  Pencil,
  Check,
  X,
  FileText,
  ArrowLeft,
  Bell,
  AlertCircle,
  Radio,
  Headphones,
  Mic,
  Network,
  Trophy,
  Brain,
  Sparkles,
} from 'lucide-react';
import type {
  Lesson,
  MyBot,
  PageId,
  StudentFile,
  StudentMemoryData,
  StudentNotification,
  StudentProfile,
} from '../types';
import { DEFAULT_AVATAR_URL, updateStudentProfile } from '../services/supabaseService';

interface StudentHomePageProps {
  profile: StudentProfile;
  bot: MyBot;
  lessons: Lesson[];
  files: StudentFile[];
  notifications?: StudentNotification[];
  memory?: StudentMemoryData | null;
  onProfileUpdated: (updated: StudentProfile) => void;
  onNavigate: (page: PageId, lessonId?: string) => void;
  onQuickReview: (lessonId: string) => void;
  onOpenAddLesson: () => void;
  onOpenUploadFile: () => void;
}

const SMART_FEATURES: Array<{
  page: PageId;
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
}> = [
  {
    page: 'live-study',
    title: 'رفيقي يذاكر معي Live',
    desc: 'يشرح لك الدرس مقطعاً مقطعاً ويسألك بعد كل جزء، وإذا أخطأت يبسط الشرح بمثال جديد.',
    icon: Radio,
    iconBg: 'bg-[#1E2BD6] text-white',
  },
  {
    page: 'podcast',
    title: 'حوّل درسك لبودكاست',
    desc: 'استمع لأي درس كحوار صوتي بين معلم يسأل وطالب يجيب حتى عند قفل الشاشة.',
    icon: Headphones,
    iconBg: 'bg-[#7C3AED] text-white',
  },
  {
    page: 'oral-exam',
    title: 'امتحان شفوي بالصوت',
    desc: 'يسألك رفيقي بالصوت وتجيب بالميكروفون ليصحح لك ويمنحك درجة من 10.',
    icon: Mic,
    iconBg: 'bg-[#FFC107] text-[#0F1B4C]',
  },
  {
    page: 'mind-map',
    title: 'خريطة ذهنية تلقائية',
    desc: 'حوّل درسك لخريطة تفاعلية: عنوان الدرس بالمنتصف وحوله فروع تتوسع بالضغط.',
    icon: Network,
    iconBg: 'bg-[#1E2BD6] text-white',
  },
  {
    page: 'challenge',
    title: 'تحدي الأصدقاء',
    desc: 'أنشئ غرفة بكود وتنافس مع أصحابك في اختبار 5 دقائق مع لوحة ترتيب مباشرة.',
    icon: Trophy,
    iconBg: 'bg-[#FFC107] text-[#0F1B4C]',
  },
  {
    page: 'memory',
    title: 'ذاكرة الرفيق',
    desc: 'يتابع المواد التي تضعف فيها وأخطاءك المتكررة وينبهك قبل نسيان أي درس.',
    icon: Brain,
    iconBg: 'bg-[#7C3AED] text-white',
  },
];

export const StudentHomePage: React.FC<StudentHomePageProps> = ({
  profile,
  bot,
  lessons,
  files,
  notifications = [],
  memory = null,
  onProfileUpdated,
  onNavigate,
  onQuickReview,
  onOpenAddLesson,
  onOpenUploadFile,
}) => {
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(profile.fullName);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const handleSaveName = async () => {
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    setSavingProfile(true);
    setProfileError('');
    try {
      await updateStudentProfile(profile.userId, { fullName: trimmed });
      onProfileUpdated({ ...profile, fullName: trimmed });
      setEditingName(false);
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'تعذر حفظ الاسم، حاول مرة أخرى.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarChange = (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    setProfileError('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        try {
          const canvas = document.createElement('canvas');
          const size = 240;
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          const minDim = Math.min(img.width, img.height);
          const sx = (img.width - minDim) / 2;
          const sy = (img.height - minDim) / 2;
          ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
          await updateStudentProfile(profile.userId, { avatarUrl: dataUrl });
          onProfileUpdated({ ...profile, avatarUrl: dataUrl });
        } catch (err) {
          setProfileError(
            err instanceof Error
              ? err.message
              : 'تعذر تحديث الصورة الشخصية، حاول مرة أخرى.'
          );
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      {profileError && (
        <section className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm font-bold flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 text-red-600" />
          <span>{profileError}</span>
        </section>
      )}
      {notifications.length > 0 && (
        <section className="rafiqi-card p-4 sm:p-5 bg-[#FFC107] text-[#0F1B4C] flex items-start gap-3">
          <Bell className="w-6 h-6 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="font-extrabold text-base">{notifications[0].title}</p>
            <p className="text-sm sm:text-base font-medium mt-0.5">
              {notifications[0].message}
            </p>
          </div>
        </section>
      )}

      {/* Companion Memory Forgetting Alert Banner */}
      {memory && memory.alerts.length > 0 && (
        <section className="rafiqi-card p-4 sm:p-5 bg-gradient-to-l from-[#FFF8E1] to-white border-2 border-[#FFC107] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FFC107] text-[#0F1B4C] flex items-center justify-center shrink-0">
              <Brain className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-extrabold text-[#7C3AED]">
                تنبيه ذاكرة الرفيق
              </p>
              <p className="text-base font-extrabold text-[#0F1B4C] mt-0.5">
                {memory.alerts[0].message}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onQuickReview(memory.alerts[0].lessonId)}
            className="min-h-[44px] px-5 rounded-xl bg-[#0F1B4C] hover:bg-[#1E2BD6] text-white font-extrabold text-sm flex items-center justify-center gap-2 shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-[#FFC107]" />
            <span>مراجعة سريعة</span>
          </button>
        </section>
      )}

      {/* Student Profile Hero Card */}
      <section className="rafiqi-card p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
          <div className="relative shrink-0">
            <img
              src={profile.avatarUrl || DEFAULT_AVATAR_URL}
              alt={`صورة الطالب ${profile.fullName}`}
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = DEFAULT_AVATAR_URL;
              }}
              className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl object-cover border-4 border-[#AED6F1]/70 shadow-sm"
            />
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleAvatarChange(e.target.files?.[0])}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              aria-label="تغيير الصورة الشخصية"
              className="absolute -bottom-2 -left-2 min-w-[44px] min-h-[44px] rounded-2xl bg-[#FFC107] text-[#0F1B4C] shadow-md flex items-center justify-center hover:bg-[#F5B500] cursor-pointer"
            >
              <Camera className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 text-center sm:text-right w-full">
            <p className="text-sm font-bold text-[#7C3AED] mb-1">
              الصفحة الشخصية للطالب
            </p>

            {editingName ? (
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-1">
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="min-h-[48px] px-4 rounded-xl border border-[#1E2BD6] text-[#0F1B4C] font-bold text-lg focus:outline-none"
                />
                <button
                  type="button"
                  disabled={savingProfile}
                  onClick={handleSaveName}
                  aria-label="حفظ الاسم"
                  className="min-w-[48px] min-h-[48px] rounded-xl bg-[#1E2BD6] text-white flex items-center justify-center cursor-pointer"
                >
                  <Check className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNameInput(profile.fullName);
                    setEditingName(false);
                  }}
                  aria-label="إلغاء التعديل"
                  className="min-w-[48px] min-h-[48px] rounded-xl bg-slate-100 text-[#0F1B4C] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-center sm:justify-start gap-2">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F1B4C]">
                  مرحباً، {profile.fullName}
                </h1>
                <button
                  type="button"
                  onClick={() => {
                    setNameInput(profile.fullName);
                    setEditingName(true);
                  }}
                  aria-label="تعديل الاسم"
                  className="min-w-[44px] min-h-[44px] rounded-xl text-[#0F1B4C]/60 hover:text-[#1E2BD6] hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                </button>
              </div>
            )}

            <p className="text-base text-[#0F1B4C]/80 mt-2 leading-relaxed">
              {bot.greeting}
            </p>

            <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-center sm:justify-start gap-3 text-sm font-medium text-[#0F1B4C]/70 tabular-nums">
              <span>{lessons.length} دروس محفوظة</span>
              <span aria-hidden="true">·</span>
              <span>{files.length} ملفات وصور</span>
              <span aria-hidden="true">·</span>
              <span>بوت خاص بك وحدك</span>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Big Primary Action Buttons */}
      <section aria-label="الإجراءات الرئيسية">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* 1. بوتي (دردشة) */}
          <button
            type="button"
            onClick={() => onNavigate('chat')}
            className="min-h-[120px] p-6 rounded-3xl bg-[#1E2BD6] hover:bg-[#1723B5] text-white text-right shadow-lg transition-transform active:scale-[0.99] flex items-center justify-between gap-4 cursor-pointer"
          >
            <div className="space-y-1.5">
              <span className="block text-xl sm:text-2xl font-extrabold">
                بوتي (دردشة)
              </span>
              <span className="block text-sm sm:text-base text-white/85">
                اسأل رفيقي كتابةً أو صوتاً من دروسك فقط
              </span>
            </div>
            <div className="w-16 h-16 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <Bot className="w-9 h-9 text-[#FFC107]" />
            </div>
          </button>

          {/* 2. أضف درس جديد */}
          <button
            type="button"
            onClick={onOpenAddLesson}
            className="min-h-[120px] p-6 rounded-3xl bg-[#FFC107] hover:bg-[#F5B500] text-[#0F1B4C] text-right shadow-lg transition-transform active:scale-[0.99] flex items-center justify-between gap-4 cursor-pointer"
          >
            <div className="space-y-1.5">
              <span className="block text-xl sm:text-2xl font-extrabold">
                أضف درس جديد
              </span>
              <span className="block text-sm sm:text-base text-[#0F1B4C]/85 font-medium">
                الصق رابط يوتيوب أو أي منصة فيديو
              </span>
            </div>
            <div className="w-16 h-16 rounded-2xl bg-[#0F1B4C]/10 flex items-center justify-center shrink-0">
              <Link2 className="w-9 h-9 text-[#0F1B4C]" />
            </div>
          </button>

          {/* 3. ارفع ملف أو صورة والبوت يتعرف عليها */}
          <button
            type="button"
            onClick={onOpenUploadFile}
            className="min-h-[120px] p-6 rounded-3xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-right shadow-lg transition-transform active:scale-[0.99] flex items-center justify-between gap-4 cursor-pointer"
          >
            <div className="space-y-1.5">
              <span className="block text-xl sm:text-2xl font-extrabold">
                ارفع ملف أو صورة
              </span>
              <span className="block text-sm sm:text-base text-white/85">
                البوت يقرأ الصورة أو الملف ويتعرف عليها فوراً
              </span>
            </div>
            <div className="w-16 h-16 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <UploadCloud className="w-9 h-9 text-[#FFC107]" />
            </div>
          </button>

          {/* 4. دروسي السابقة */}
          <button
            type="button"
            onClick={() => onNavigate('lessons')}
            className="min-h-[120px] p-6 rounded-3xl bg-white hover:bg-slate-50 text-[#0F1B4C] text-right shadow-lg border border-white transition-transform active:scale-[0.99] flex items-center justify-between gap-4 cursor-pointer"
          >
            <div className="space-y-1.5">
              <span className="block text-xl sm:text-2xl font-extrabold">
                دروسي السابقة
              </span>
              <span className="block text-sm sm:text-base text-[#0F1B4C]/75">
                استعرض جميع دروسك مرتبة من الأحدث للأقدم
              </span>
            </div>
            <div className="w-16 h-16 rounded-2xl bg-[#1E2BD6]/10 flex items-center justify-center shrink-0">
              <BookOpen className="w-9 h-9 text-[#1E2BD6]" />
            </div>
          </button>
        </div>
      </section>

      {/* 6 New Smart Features Grid */}
      <section aria-label="ميزات رفيقي الذكية" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F1B4C]">
            أدوات المذاكرة والتحديات الذكية
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {SMART_FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <article
                key={feat.page}
                className="rafiqi-card p-5 flex flex-col justify-between gap-4 border border-white hover:border-[#1E2BD6]/25 transition-colors"
              >
                <div className="space-y-3">
                  <div
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-sm ${feat.iconBg}`}
                  >
                    <Icon className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-lg font-extrabold text-[#0F1B4C]">
                      {feat.title}
                    </h3>
                    <p className="text-sm text-[#0F1B4C]/75 mt-1 leading-relaxed">
                      {feat.desc}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(feat.page)}
                  className="min-h-[44px] w-full px-4 rounded-xl rafiqi-btn-primary font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>جرب الآن</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>
              </article>
            );
          })}
        </div>
      </section>

      {/* Recent Lessons & Uploaded Files Quick List */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rafiqi-card p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="text-xl font-extrabold text-[#0F1B4C]">
              أحدث دروسك
            </h2>
            {lessons.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('lessons')}
                className="min-h-[44px] px-3 text-sm font-bold text-[#1E2BD6] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>عرض الكل</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
          </div>

          {lessons.length === 0 ? (
            <div className="py-8 text-center text-[#0F1B4C]/65">
              <p className="text-base font-medium">
                لم تضف أي دروس بعد. اضغط على «أضف درس جديد» للبدء!
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {lessons.slice(0, 3).map((lesson) => (
                <button
                  key={lesson.id}
                  type="button"
                  onClick={() => onNavigate('chat', lesson.id)}
                  className="w-full py-3.5 text-right flex items-center justify-between gap-3 hover:bg-slate-50/80 rounded-xl px-2 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-base text-[#0F1B4C] truncate">
                      {lesson.title}
                    </p>
                    <p className="text-sm text-[#0F1B4C]/65 mt-0.5 tabular-nums">
                      {lesson.platform} ·{' '}
                      {new Date(
                        lesson.publishedAt || lesson.createdAt
                      ).toLocaleDateString('ar-EG')}
                    </p>
                  </div>
                  <ArrowLeft className="w-5 h-5 text-[#1E2BD6] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="rafiqi-card p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="text-xl font-extrabold text-[#0F1B4C]">
              ملفاتك وصورك المحللة
            </h2>
            <button
              type="button"
              onClick={onOpenUploadFile}
              className="min-h-[44px] px-3 text-sm font-bold text-[#7C3AED] hover:underline cursor-pointer"
            >
              + رفع ملف
            </button>
          </div>

          {files.length === 0 ? (
            <div className="py-8 text-center text-[#0F1B4C]/65">
              <p className="text-base font-medium">
                ارفع صورة سبورة أو ملف PDF وسيحفظه رفيقي هنا لك.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {files.slice(0, 3).map((file) => (
                <div
                  key={file.id}
                  className="py-3.5 flex items-start gap-3 px-2"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#7C3AED]/10 text-[#7C3AED] flex items-center justify-center shrink-0 mt-0.5">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-base text-[#0F1B4C] truncate">
                      {file.fileName}
                    </p>
                    <p className="text-sm text-[#0F1B4C]/70 line-clamp-2 mt-0.5">
                      {file.summary || 'تم تحليل الملف بنجاح'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
