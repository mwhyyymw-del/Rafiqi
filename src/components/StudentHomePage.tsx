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
  Loader2,
  Map,
  AlarmClock,
  GraduationCap,
  Footprints,
  HeartHandshake,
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
import { useActionFeedback } from '../hooks/useActionFeedback';
import {
  formatDaysUntilForgetLabel,
  formatLessonDropdownLabel,
  getRealLessonTitle,
  stripLeadingDarsWord,
} from '../utils/lessonDisplay';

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
    page: 'hero-journey',
    title: 'رحلة البطل',
    desc: 'اختر شخصيتك وافتح مدناً جديدة مع كل درس، واجمع الذهب والقوة وتحدّ زعيم المادة.',
    icon: Map,
    iconBg: 'bg-[#FFC400] text-[#1A1B4A]',
  },
  {
    page: 'study-alarm',
    title: 'منبه رفيقي (يتصل فيني)',
    desc: 'حدد وقت مذاكرتك اليومي ليرن رفيقي وينبهك بصوته، ويحسب دقائق إنجازك حتى نهاية اليوم.',
    icon: AlarmClock,
    iconBg: 'bg-[#1E2AD3] text-white',
  },
  {
    page: 'teacher-exam',
    title: 'امتحان يحاكي أستاذك',
    desc: 'ارفع اختبارات أستاذك السابقة ليحلل رفيقي أسلوبه ويصنع لك امتحاناً مشابهاً وتوقعات ذكية.',
    icon: GraduationCap,
    iconBg: 'bg-[#8B3DFF] text-white',
  },
  {
    page: 'walking-mode',
    title: 'ذاكر معي وأنا أمشي',
    desc: 'وضع المشي بأزرار كبيرة وصوت واضح يقرأ لك الدرس ويسألك بالصوت أثناء المشي.',
    icon: Footprints,
    iconBg: 'bg-[#1E2AD3] text-white',
  },
  {
    page: 'family',
    title: 'عائلة رفيقي',
    desc: 'شارك رابط ولي الأمر لمتابعة إنجازك وأوقات مذاكرتك وتلقي رسائل التشجيع الصوتية.',
    icon: HeartHandshake,
    iconBg: 'bg-[#FFC400] text-[#1A1B4A]',
  },
  {
    page: 'live-study',
    title: 'رفيقي يذاكر معي Live',
    desc: 'يشرح لك الدرس مقطعاً مقطعاً ويسألك بعد كل جزء، وإذا أخطأت يبسط الشرح بمثال جديد.',
    icon: Radio,
    iconBg: 'bg-[#1E2AD3] text-white',
  },
  {
    page: 'podcast',
    title: 'حوّل درسك لبودكاست',
    desc: 'استمع لأي درس كحوار صوتي بين معلم يسأل وطالب يجيب حتى عند قفل الشاشة.',
    icon: Headphones,
    iconBg: 'bg-[#8B3DFF] text-white',
  },
  {
    page: 'oral-exam',
    title: 'امتحان شفوي بالصوت',
    desc: 'يسألك رفيقي بالصوت وتجيب بالميكروفون ليصحح لك ويمنحك درجة من 10.',
    icon: Mic,
    iconBg: 'bg-[#FFC400] text-[#1A1B4A]',
  },
  {
    page: 'mind-map',
    title: 'خريطة ذهنية تلقائية',
    desc: 'حوّل درسك لخريطة تفاعلية: عنوان الدرس بالمنتصف وحوله فروع تتوسع بالضغط.',
    icon: Network,
    iconBg: 'bg-[#1E2AD3] text-white',
  },
  {
    page: 'challenge',
    title: 'تحدي الأصدقاء',
    desc: 'أنشئ غرفة بكود وتنافس مع أصحابك في اختبار 5 دقائق مع لوحة ترتيب مباشرة.',
    icon: Trophy,
    iconBg: 'bg-[#FFC400] text-[#1A1B4A]',
  },
  {
    page: 'memory',
    title: 'ذاكرة الرفيق',
    desc: 'يتابع المواد التي تضعف فيها وأخطاءك المتكررة وينبهك قبل نسيان أي درس.',
    icon: Brain,
    iconBg: 'bg-[#8B3DFF] text-white',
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

  const { getState, classForState, runAction } = useActionFeedback(1500);

  const handleSaveName = async () => {
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    setSavingProfile(true);
    setProfileError('');
    await runAction(
      'save-name',
      async () => {
        await updateStudentProfile(profile.userId, { fullName: trimmed });
        onProfileUpdated({ ...profile, fullName: trimmed });
        setEditingName(false);
      },
      (err) => {
        setProfileError(
          err instanceof Error ? err.message : 'تعذر حفظ الاسم، حاول مرة أخرى.'
        );
      }
    );
    setSavingProfile(false);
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

  const topAlert = memory?.alerts?.[0];
  const topAlertLesson = topAlert
    ? lessons.find((l) => l.id === topAlert.lessonId)
    : undefined;
  const topAlertCleanTitle = topAlert
    ? stripLeadingDarsWord(
        topAlertLesson
          ? getRealLessonTitle(topAlertLesson, files)
          : topAlert.lessonTitle || ''
      ) || 'الدرس المحفوظ'
    : '';
  const topAlertDaysText = topAlert
    ? formatDaysUntilForgetLabel(topAlert.daysUntilForget)
    : '';

  const saveNameState = getState('save-name');

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      {profileError && (
        <section className="p-4 rounded-2xl bg-[#FFC400]/20 border border-[#FFC400] text-[#1A1B4A] text-sm font-bold flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 text-[#1E2AD3]" />
          <span>{profileError}</span>
        </section>
      )}

      {notifications.length > 0 && (
        <section className="rafiqi-card p-4 sm:p-5 bg-[#FFC400] text-[#1A1B4A] flex items-start gap-3">
          <div className="rafiqi-icon-box w-11 h-11 bg-[#1A1B4A] text-[#FFC400]">
            <Bell className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-extrabold text-base">{notifications[0].title}</p>
            <p className="text-sm sm:text-base font-medium mt-0.5">
              {notifications[0].message}
            </p>
          </div>
        </section>
      )}

      {topAlert && (
        <section className="rafiqi-card p-4 sm:p-5 bg-white border-2 border-[#FFC400] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="rafiqi-icon-box w-12 h-12 bg-[#FFC400] text-[#1A1B4A]">
              <Brain className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-extrabold text-[#8B3DFF]">
                تنبيه ذاكرة الرفيق
              </p>
              <p className="text-base font-extrabold text-[#1A1B4A] mt-0.5">
                انت بتنسى درس {topAlertCleanTitle} {topAlertDaysText}، راجعه الآن
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onQuickReview(topAlertLesson?.id || topAlert.lessonId)}
            className="min-h-[44px] px-5 rounded-2xl rafiqi-btn-navy font-extrabold text-sm flex items-center justify-center gap-2 shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-[#FFC400]" />
            <span>مراجعة سريعة</span>
          </button>
        </section>
      )}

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
              className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl object-cover border-4 border-[#DCE8FF] shadow-sm"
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
              className="absolute -bottom-2 -left-2 min-w-[44px] min-h-[44px] rounded-2xl rafiqi-btn-gold shadow-md flex items-center justify-center cursor-pointer"
            >
              <Camera className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 text-center sm:text-right w-full">
            <p className="text-sm font-bold text-[#8B3DFF] mb-1">
              الصفحة الشخصية للطالب
            </p>

            {editingName ? (
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-1">
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="min-h-[48px] px-4 rounded-2xl border border-[#1E2AD3] text-[#1A1B4A] font-bold text-lg focus:outline-none"
                />
                <button
                  type="button"
                  disabled={savingProfile}
                  onClick={() => void handleSaveName()}
                  aria-label="حفظ الاسم"
                  className={`min-w-[48px] min-h-[48px] rounded-2xl rafiqi-btn-primary flex items-center justify-center cursor-pointer ${classForState(
                    saveNameState
                  )}`}
                >
                  {savingProfile ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Check className="w-5 h-5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNameInput(profile.fullName);
                    setEditingName(false);
                  }}
                  aria-label="إلغاء التعديل"
                  className="min-w-[48px] min-h-[48px] rounded-2xl bg-[#DCE8FF] text-[#1A1B4A] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-center sm:justify-start gap-2">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1A1B4A]">
                  مرحباً، {profile.fullName}
                </h1>
                <button
                  type="button"
                  onClick={() => {
                    setNameInput(profile.fullName);
                    setEditingName(true);
                  }}
                  aria-label="تعديل الاسم"
                  className="min-w-[44px] min-h-[44px] rounded-2xl text-[#1A1B4A]/65 hover:text-[#1E2AD3] hover:bg-[#DCE8FF] flex items-center justify-center cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                </button>
              </div>
            )}

            <p className="text-base text-[#1A1B4A]/80 mt-2 leading-relaxed">
              {bot.greeting}
            </p>

            <div className="mt-4 pt-4 border-t border-[#1A1B4A]/10 flex flex-wrap items-center justify-center sm:justify-start gap-3 text-sm font-medium text-[#1A1B4A]/70 tabular-nums">
              <span>{lessons.length} دروس محفوظة</span>
              <span aria-hidden="true">·</span>
              <span>{files.length} ملفات وصور</span>
              <span aria-hidden="true">·</span>
              <span>بوت خاص بك وحدك</span>
            </div>
          </div>
        </div>
      </section>

      <section aria-label="الإجراءات الرئيسية">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('chat')}
            className="min-h-[120px] p-6 rounded-3xl rafiqi-btn-primary text-right shadow-lg flex items-center justify-between gap-4 cursor-pointer"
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
              <Bot className="w-9 h-9 text-[#FFC400]" />
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenAddLesson}
            className="min-h-[120px] p-6 rounded-3xl rafiqi-btn-gold text-right shadow-lg flex items-center justify-between gap-4 cursor-pointer"
          >
            <div className="space-y-1.5">
              <span className="block text-xl sm:text-2xl font-extrabold">
                أضف درس جديد
              </span>
              <span className="block text-sm sm:text-base text-[#1A1B4A]/85 font-medium">
                الصق رابط يوتيوب أو أي منصة فيديو
              </span>
            </div>
            <div className="w-16 h-16 rounded-2xl bg-[#1A1B4A]/10 flex items-center justify-center shrink-0">
              <Link2 className="w-9 h-9 text-[#1A1B4A]" />
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenUploadFile}
            className="min-h-[120px] p-6 rounded-3xl rafiqi-btn-violet text-right shadow-lg flex items-center justify-between gap-4 cursor-pointer"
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
              <UploadCloud className="w-9 h-9 text-[#FFC400]" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('lessons')}
            className="min-h-[120px] p-6 rounded-3xl bg-white hover:bg-[#DCE8FF]/40 text-[#1A1B4A] text-right shadow-lg border border-[#1A1B4A]/10 flex items-center justify-between gap-4 cursor-pointer"
          >
            <div className="space-y-1.5">
              <span className="block text-xl sm:text-2xl font-extrabold">
                إدارة دروسي
              </span>
              <span className="block text-sm sm:text-base text-[#1A1B4A]/75">
                عرض الدروس وتعديل العنوان والمادة أو حذف الدرس
              </span>
            </div>
            <div className="w-16 h-16 rounded-2xl bg-[#DCE8FF] flex items-center justify-center shrink-0">
              <BookOpen className="w-9 h-9 text-[#1E2AD3]" />
            </div>
          </button>
        </div>
      </section>

      <section aria-label="ميزات رفيقي الذكية" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#1A1B4A]">
            أدوات المذاكرة والتحديات الذكية
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {SMART_FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <article
                key={feat.page}
                className="rafiqi-card p-6 flex flex-col justify-between gap-5 border border-[#1A1B4A]/10 hover:border-[#1E2AD3]/30 transition-colors"
              >
                <div className="flex items-start gap-4">
                  <div className={`rafiqi-icon-box ${feat.iconBg}`}>
                    <Icon className="w-6 h-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-lg font-extrabold text-[#1A1B4A]">
                      {feat.title}
                    </h3>
                    <p className="text-sm text-[#1A1B4A]/75 mt-1 leading-relaxed">
                      {feat.desc}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(feat.page)}
                  className="min-h-[44px] w-full px-4 rounded-2xl rafiqi-btn-primary font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>جرب الآن</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>
              </article>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rafiqi-card p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <div className="rafiqi-icon-box w-10 h-10 bg-[#1E2AD3] text-white">
                <BookOpen className="w-5 h-5 text-[#FFC400]" />
              </div>
              <h2 className="text-xl font-extrabold text-[#1A1B4A]">
                أحدث دروسك
              </h2>
            </div>
            {lessons.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('lessons')}
                className="min-h-[44px] px-3 text-sm font-bold text-[#1E2AD3] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>عرض الكل</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
          </div>

          {lessons.length === 0 ? (
            <div className="py-8 text-center text-[#1A1B4A]/65">
              <p className="text-base font-medium">
                لم تضف أي دروس بعد. اضغط على «أضف درس جديد» للبدء!
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#1A1B4A]/10">
              {lessons.slice(0, 3).map((lesson) => (
                <button
                  key={lesson.id}
                  type="button"
                  onClick={() => onNavigate('chat', lesson.id)}
                  className="w-full py-3.5 text-right flex items-center justify-between gap-3 hover:bg-[#DCE8FF]/45 rounded-2xl px-2 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-base text-[#1A1B4A] truncate">
                      {formatLessonDropdownLabel(lesson, files)}
                    </p>
                    <p className="text-sm text-[#1A1B4A]/65 mt-0.5 tabular-nums">
                      {lesson.platform} ·{' '}
                      {new Date(
                        lesson.publishedAt || lesson.createdAt
                      ).toLocaleDateString('ar-EG')}
                    </p>
                  </div>
                  <ArrowLeft className="w-5 h-5 text-[#1E2AD3] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="rafiqi-card p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <div className="rafiqi-icon-box w-10 h-10 bg-[#8B3DFF] text-white">
                <FileText className="w-5 h-5 text-[#FFC400]" />
              </div>
              <h2 className="text-xl font-extrabold text-[#1A1B4A]">
                ملفاتك وصورك المحللة
              </h2>
            </div>
            <button
              type="button"
              onClick={onOpenUploadFile}
              className="min-h-[44px] px-3 text-sm font-bold text-[#8B3DFF] hover:underline cursor-pointer"
            >
              + رفع ملف
            </button>
          </div>

          {files.length === 0 ? (
            <div className="py-8 text-center text-[#1A1B4A]/65">
              <p className="text-base font-medium">
                ارفع صورة سبورة أو ملف PDF وسيحفظه رفيقي هنا لك.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#1A1B4A]/10">
              {files.slice(0, 3).map((file) => (
                <div
                  key={file.id}
                  className="py-3.5 flex items-start gap-3 px-2"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#DCE8FF] text-[#1E2AD3] flex items-center justify-center shrink-0 mt-0.5">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-base text-[#1A1B4A] truncate">
                      {file.fileName}
                    </p>
                    <p className="text-sm text-[#1A1B4A]/70 line-clamp-2 mt-0.5">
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
