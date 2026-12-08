import React, { useState } from 'react';
import {
  Bot,
  Mic,
  Video,
  ClipboardCheck,
  Layers,
  CalendarDays,
  UploadCloud,
  ShieldCheck,
  MessageCircle,
  CheckCircle2,
  UserCheck,
  ArrowLeft,
  Sparkles,
  Radio,
  Headphones,
  Network,
  Trophy,
  Brain,
} from 'lucide-react';
import { logSubscriptionRequest } from '../services/apiService';
import { RAFIQI_LOGO_URL, WHATSAPP_URL } from '../services/supabaseService';

interface LandingPageProps {
  freeTrialDays: number;
  onOpenStudentAuth: (initialMode?: 'login' | 'signup') => void;
  onOpenOwnerAuth: () => void;
}

interface FeatureItem {
  id: string;
  title: string;
  shortDesc: string;
  detailDesc: string;
  icon: React.ComponentType<{ className?: string }>;
  accentBg: string;
}

const FEATURES: FeatureItem[] = [
  {
    id: 'private-bot',
    title: 'بوت خاص لكل طالب',
    shortDesc: 'مساعد شخصي يتذكر دروسك وحدك ولا يختلط مع أي طالب آخر.',
    detailDesc:
      'يمتلك كل طالب مساحة معزولة تماماً وبوتاً خاصاً به يفهم أسلوبه ويتذكر دروسه وملفاته فقط طوال العام الدراسي.',
    icon: Bot,
    accentBg: 'bg-[#1E2BD6] text-white',
  },
  {
    id: 'voice-text',
    title: 'صوت وكتابة',
    shortDesc: 'تحدث مع رفيقي بصوتك أو اكتب سؤالك واستمع لشرحه بالعربية.',
    detailDesc:
      'زر تبديل فوري داخل الدردشة بين الكتابة والصوت: اسأل بالميكروفون ويرد عليك رفيقي صوتياً ونصياً بوضوح تام.',
    icon: Mic,
    accentBg: 'bg-[#7C3AED] text-white',
  },
  {
    id: 'video-summary',
    title: 'تلخيص فيديوهات',
    shortDesc: 'الصق رابط يوتيوب أو أي منصة ليتم استخراج الشرح وتلخيصه فوراً.',
    detailDesc:
      'أضف رابط أي محاضرة فيديو وسيحفظها رفيقي مع تاريخ النشر والمنصة ويلخص لك أهم النقاط والمفاهيم في ثوانٍ.',
    icon: Video,
    accentBg: 'bg-[#FFC107] text-[#0F1B4C]',
  },
  {
    id: 'quizzes',
    title: 'اختبارات',
    shortDesc: '5 أسئلة متدرجة (سهل · متوسط · صعب) من محتوى درسك فقط.',
    detailDesc:
      'اختبر فهمك بعد كل درس عبر 5 أسئلة تفاعلية مصممة من نفس الدرس مع شرح الإجابة الصحيحة وحفظ نتيجتك لمتابعة تقدمك.',
    icon: ClipboardCheck,
    accentBg: 'bg-[#1E2BD6] text-white',
  },
  {
    id: 'flashcards',
    title: 'بطاقات مراجعة',
    shortDesc: 'بطاقات سؤال وجواب تفاعلية لتثبيت المصطلحات بسرعة.',
    detailDesc:
      'اقلب البطاقة لمعرفة الإجابة مع تلميحات ذكية تساعدك على الحفظ والفهم السريع قبل الاختبارات.',
    icon: Layers,
    accentBg: 'bg-[#7C3AED] text-white',
  },
  {
    id: 'weekly-plan',
    title: 'خطة أسبوعية',
    shortDesc: 'جدول مراجعة من السبت إلى الجمعة يذكرك بدروسك القديمة.',
    detailDesc:
      'ينظم رفيقي أسبوعك الدراسي ويذكرك تلقائياً بالدروس القديمة التي مر وقت على مراجعتها حتى لا تنساها.',
    icon: CalendarDays,
    accentBg: 'bg-[#FFC107] text-[#0F1B4C]',
  },
  {
    id: 'file-upload',
    title: 'رفع ملفات',
    shortDesc: 'ارفع صورة سبورة أو ملف PDF وسيتعرف البوت عليه فوراً.',
    detailDesc:
      'صوّر دفترك أو ارفع ملخصاً بصيغة PDF أو صورة، وسيقرأ رفيقي المحتوى بدقة ويجيب عن أسئلتك منه.',
    icon: UploadCloud,
    accentBg: 'bg-[#1E2BD6] text-white',
  },
  {
    id: 'privacy',
    title: 'خصوصية تامة',
    shortDesc: 'دروسك ومحادثاتك خاصة بك وحدك ولا يطلع عليها أحد نهائياً.',
    detailDesc:
      'حماية كاملة لبياناتك التعليمية: لا يمكن لأي طالب آخر أو حتى المالك أو نائبه مشاهدة محادثاتك أو ملفاتك أو دروسك.',
    icon: ShieldCheck,
    accentBg: 'bg-[#7C3AED] text-white',
  },
  {
    id: 'live-study',
    title: 'رفيقي يذاكر معي Live',
    shortDesc: 'يشرح الدرس مقطعاً مقطعاً ويسألك بعد كل جزء مع تبسيط تلقائي إذا أخطأت.',
    detailDesc:
      'جلسة مذاكرة تفاعلية حية: يشرح لك رفيقي الدرس بالتدريج، وإذا أخطأت في سؤال يعيد الشرح بطريقة أبسط ومثال جديد قبل الانتقال.',
    icon: Radio,
    accentBg: 'bg-[#1E2BD6] text-white',
  },
  {
    id: 'podcast',
    title: 'حوّل درسك لبودكاست',
    shortDesc: 'حوار صوتي شيق بين معلم يسأل وطالب يجيب يمكنك سماعه والشاشة مغلقة.',
    detailDesc:
      'بضغطة زر يتحول أي درس لبودكاست تعليمي حواري مع مشغل صوتي وشريط تقدم يعمل حتى مع إغلاق شاشة الهاتف.',
    icon: Headphones,
    accentBg: 'bg-[#7C3AED] text-white',
  },
  {
    id: 'oral-exam',
    title: 'امتحان شفوي بالصوت',
    shortDesc: 'يسألك الرفيق بصوته وتجيبه بالميكروفون ليصحح لك ويعطيك درجة من 10.',
    detailDesc:
      'تدرب على الاختبارات الشفوية عبر 5 أسئلة منطوقة: يخبرك رفيقي بالصحيح والخطأ في إجابتك ويمنحك درجتك النهائية من 10.',
    icon: Mic,
    accentBg: 'bg-[#FFC107] text-[#0F1B4C]',
  },
  {
    id: 'mind-map',
    title: 'خريطة ذهنية تلقائية',
    shortDesc: 'تحوّل أي درس لشجرة مفاهيم تفاعلية بفروع رئيسية وفرعية قابلة للتوسيع.',
    detailDesc:
      'عنوان الدرس في المنتصف وحوله الفروع الرئيسية والصغيرة؛ اضغط على أي فرع ليتوسع ويعرض شرحه فوراً.',
    icon: Network,
    accentBg: 'bg-[#1E2BD6] text-white',
  },
  {
    id: 'challenge',
    title: 'تحدي الأصدقاء',
    shortDesc: 'أنشئ غرفة بكود ونافس أصدقاءك في اختبار موحد لمدة 5 دقائق ولوحة ترتيب.',
    detailDesc:
      'أرسل كود الغرفة لأصحابك لتدخلوا جميعاً في نفس الوقت وتتنافسوا على المراكز الثلاثة الأولى حسب الدقة والسرعة.',
    icon: Trophy,
    accentBg: 'bg-[#FFC107] text-[#0F1B4C]',
  },
  {
    id: 'memory',
    title: 'ذاكرة الرفيق',
    shortDesc: 'يحفظ نقاط ضعفك ودروسك الصعبة وينبهك قبل نسيان أي درس لتراجعه.',
    detailDesc:
      'ذاكرة ذكية تتابع المواد التي تحتاج تقوية وآخر مرة ذاكرت فيها وتنبهك بموعد المراجعة السريعة قبل النسيان.',
    icon: Brain,
    accentBg: 'bg-[#7C3AED] text-white',
  },
];

interface PricingPlan {
  id: string;
  name: string;
  price: string;
  durationLabel: string;
  featured?: boolean;
  perks: string[];
}

const PLANS: PricingPlan[] = [
  {
    id: 'monthly',
    name: 'اشتراك شهري',
    price: '3000 ر.ي',
    durationLabel: 'لمدة شهر واحد',
    perks: [
      'بوت شخصي معزول لك وحدك',
      'دردشة صوتية وكتابية غير محدودة',
      'تلخيص الفيديوهات ورفع الملفات',
    ],
  },
  {
    id: '3months',
    name: 'اشتراك 3 أشهر',
    price: '8000 ر.ي',
    durationLabel: 'توفير 1000 ر.ي',
    perks: [
      'جميع مميزات الباقة الشهرية',
      'اختبارات 5 أسئلة وبطاقات مراجعة',
      'أرشفة كاملة لكل دروس الفصل',
    ],
  },
  {
    id: '6months',
    name: 'اشتراك 6 أشهر',
    price: '15000 ر.ي',
    durationLabel: 'مثالي لفصل دراسي كامل',
    featured: true,
    perks: [
      'جميع مميزات المنصة الكاملة',
      'خطة أسبوعية وتذكير بالدروس القديمة',
      'دعم أولوية عبر واتساب',
    ],
  },
  {
    id: 'yearly',
    name: 'اشتراك سنوي',
    price: '25000 ر.ي',
    durationLabel: 'أفضل قيمة للعام الكامل',
    perks: [
      'وصول شامل طوال 12 شهراً',
      'توفير 11000 ر.ي عن الشهري',
      'متابعة دراسية مستمرة وخصوصية تامة',
    ],
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  freeTrialDays,
  onOpenStudentAuth,
  onOpenOwnerAuth,
}) => {
  const [activeFeatureId, setActiveFeatureId] = useState<string>(FEATURES[0].id);
  const [notifiedPlan, setNotifiedPlan] = useState<string | null>(null);

  const activeFeature =
    FEATURES.find((f) => f.id === activeFeatureId) || FEATURES[0];

  const handlePlanSubscribeClick = (plan: PricingPlan) => {
    setNotifiedPlan(plan.name);
    logSubscriptionRequest({
      studentName: 'زائر عبر الموقع',
      contactInfo: 'واتساب مباشر',
      planName: plan.name,
      priceLabel: plan.price,
    }).catch(() => {
      // Non-blocking notification log
    });
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/92 backdrop-blur-md border-b border-[#0F1B4C]/10 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-18 flex items-center justify-between gap-4">
          {/* Zone 1: Logo & Wordmark */}
          <a
            href="#top"
            className="flex items-center gap-3 shrink-0 focus-visible:outline-2 focus-visible:outline-[#1E2BD6] rounded-xl"
          >
            <img
              src={RAFIQI_LOGO_URL}
              alt="شعار رفيقي"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-2xl object-cover border border-[#AED6F1]"
            />
            <span className="text-xl sm:text-2xl font-extrabold text-[#0F1B4C] whitespace-nowrap shrink-0">
              رفيقي - Rafiqi
            </span>
          </a>

          {/* Zone 2: Clean Nav Links */}
          <nav
            aria-label="أقسام المنصة"
            className="hidden lg:flex items-center gap-7 text-base font-bold text-[#0F1B4C]/80"
          >
            <a
              href="#features"
              className="hover:text-[#1E2BD6] transition-colors whitespace-nowrap"
            >
              المميزات
            </a>
            <a
              href="#pricing"
              className="hover:text-[#1E2BD6] transition-colors whitespace-nowrap"
            >
              الاشتراكات
            </a>
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#1E2BD6] transition-colors whitespace-nowrap"
            >
              تواصل معنا
            </a>
          </nav>

          {/* Zone 3: Student Portal Only in Top Bar (Owner login stays in footer only) */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenStudentAuth('login')}
              className="min-h-[44px] px-4 sm:px-6 rounded-xl rafiqi-btn-primary font-extrabold text-sm sm:text-base flex items-center gap-1.5 whitespace-nowrap shadow-sm cursor-pointer"
            >
              <UserCheck className="w-4 h-4 shrink-0" />
              <span>دخول الطالب</span>
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-12 sm:pt-12 sm:pb-16">
          <div className="rafiqi-card p-6 sm:p-10 lg:p-12 border border-white/80">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              <div className="lg:col-span-7 space-y-5 text-center lg:text-right">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-[#FFC107] text-[#0F1B4C] font-extrabold text-sm sm:text-base shadow-sm tabular-nums">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>تجربة مجانية لمدة {freeTrialDays} أيام</span>
                </div>

                <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-[#0F1B4C] leading-tight">
                  رفيقك الدراسي الذكي
                </h1>

                <p className="text-lg sm:text-xl text-[#0F1B4C]/80 leading-relaxed max-w-2xl mx-auto lg:mx-0">
                  منصة تعليمية متكاملة باللغة العربية تمنح كل طالب بوتاً خاصاً به،
                  يفهم دروسه من الفيديوهات والملفات والصور، ويجيبه كتابةً وصوتاً مع
                  اختبارات وبطاقات مراجعة وخطة أسبوعية بخصوصية تامة.
                </p>

                <div className="pt-2 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5">
                  <button
                    type="button"
                    onClick={() => onOpenStudentAuth('signup')}
                    className="w-full sm:w-auto min-h-[56px] px-7 rounded-2xl rafiqi-btn-primary font-extrabold text-lg flex items-center justify-center gap-2 shadow-md cursor-pointer"
                  >
                    <span>ابدأ تجربتك المجانية ({freeTrialDays} أيام)</span>
                    <ArrowLeft className="w-5 h-5" />
                  </button>

                  <a
                    href="#pricing"
                    className="w-full sm:w-auto min-h-[56px] px-7 rounded-2xl bg-[#AED6F1]/45 hover:bg-[#AED6F1]/70 text-[#0F1B4C] font-extrabold text-lg flex items-center justify-center transition-colors"
                  >
                    استعراض الباقات
                  </a>
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col items-center">
                <div className="w-full max-w-sm rounded-3xl overflow-hidden shadow-xl border-4 border-white bg-gradient-to-br from-[#AED6F1] to-[#C4B5FD]">
                  <img
                    src={RAFIQI_LOGO_URL}
                    alt="رفيقي - الروبوت الدراسي الذكي"
                    referrerPolicy="no-referrer"
                    className="w-full h-auto object-cover"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Features Section */}
        <section
          id="features"
          className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12"
        >
          <div className="text-center max-w-2xl mx-auto mb-8">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0F1B4C]">
              كل ما يحتاجه الطالب في مكان واحد
            </h2>
            <p className="text-base sm:text-lg text-[#0F1B4C]/80 mt-2">
              اضغط على أي ميزة لاستعراض تفاصيلها داخل منصة رفيقي
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              const isSelected = feat.id === activeFeature.id;
              return (
                <div
                  key={feat.id}
                  onClick={() => setActiveFeatureId(feat.id)}
                  className={`rafiqi-card p-6 text-right transition-all cursor-pointer flex flex-col justify-between gap-4 border-2 ${
                    isSelected
                      ? 'border-[#1E2BD6] ring-4 ring-[#1E2BD6]/15 -translate-y-0.5'
                      : 'border-white hover:border-[#7C3AED]/40'
                  }`}
                >
                  <div className="space-y-3">
                    <div
                      className={`w-13 h-13 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${feat.accentBg}`}
                    >
                      <Icon className="w-7 h-7" />
                    </div>
                    <div>
                      <h3 className="text-xl font-extrabold text-[#0F1B4C]">
                        {feat.title}
                      </h3>
                      <p className="text-sm sm:text-base text-[#0F1B4C]/75 mt-1.5 leading-relaxed">
                        {feat.shortDesc}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenStudentAuth('signup');
                    }}
                    className="min-h-[44px] w-full px-4 rounded-xl bg-[#1E2BD6]/10 hover:bg-[#1E2BD6] text-[#1E2BD6] hover:text-white font-extrabold text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span>جرب الآن</span>
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Interactive Selected Feature Detail Panel */}
          <div className="mt-6 rafiqi-card p-6 sm:p-8 bg-gradient-to-l from-[#1E2BD6] to-[#7C3AED] text-white">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div className="space-y-2 max-w-3xl">
                <span className="inline-block text-sm font-extrabold text-[#FFC107]">
                  تفاصيل الميزة المختارة
                </span>
                <h3 className="text-2xl sm:text-3xl font-extrabold">
                  {activeFeature.title}
                </h3>
                <p className="text-base sm:text-lg text-white/90 leading-relaxed">
                  {activeFeature.detailDesc}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenStudentAuth('signup')}
                className="min-h-[54px] px-6 rounded-2xl rafiqi-btn-gold font-extrabold text-base shrink-0 flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <span>جرّبها الآن مجاناً</span>
                <ArrowLeft className="w-5 h-5" />
              </button>
            </div>
          </div>
        </section>

        {/* Subscriptions Section */}
        <section
          id="pricing"
          className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14"
        >
          <div className="text-center max-w-2xl mx-auto mb-8 space-y-3">
            <div className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#FFC107] text-[#0F1B4C] font-extrabold text-base shadow-sm tabular-nums">
              <Sparkles className="w-5 h-5 shrink-0" />
              <span>تجربة مجانية لمدة {freeTrialDays} أيام لجميع الطلاب الجدد</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-[#0F1B4C]">
              باقات الاشتراك في رفيقي
            </h2>
            <p className="text-base sm:text-lg text-[#0F1B4C]/80">
              اختر الباقة المناسبة لك وتواصل مباشرة عبر واتساب لتفعيل اشتراكك فوراً
            </p>
          </div>

          {notifiedPlan && (
            <div className="max-w-xl mx-auto mb-6 p-4 rounded-2xl bg-white border-2 border-[#1E2BD6] text-[#0F1B4C] text-center font-bold shadow-sm">
              تم إرسال تنبيه طلب «{notifiedPlan}» لإدارة المنصة، وسيتم نقلك إلى واتساب لإتمام التفعيل.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {PLANS.map((plan) => {
              const waText = encodeURIComponent(
                `مرحباً، أرغب في الاشتراك في منصة رفيقي (${plan.name} - ${plan.price}).`
              );
              const waHref = `${WHATSAPP_URL}?text=${waText}`;

              return (
                <article
                  key={plan.id}
                  className={`rafiqi-card p-6 flex flex-col justify-between gap-6 border-2 ${
                    plan.featured
                      ? 'border-[#FFC107] shadow-xl'
                      : 'border-white'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h3 className="text-xl font-extrabold text-[#0F1B4C]">
                        {plan.name}
                      </h3>
                    </div>
                    <p className="text-sm font-bold text-[#7C3AED]">
                      {plan.durationLabel}
                    </p>

                    <div className="my-5 pb-5 border-b border-slate-100">
                      <span className="text-3xl sm:text-4xl font-extrabold text-[#1E2BD6] tabular-nums">
                        {plan.price}
                      </span>
                    </div>

                    <ul className="space-y-3">
                      {plan.perks.map((perk, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 text-sm sm:text-base text-[#0F1B4C]/85"
                        >
                          <CheckCircle2 className="w-5 h-5 text-[#1E2BD6] shrink-0 mt-0.5" />
                          <span>{perk}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handlePlanSubscribeClick(plan)}
                    className={`w-full min-h-[54px] px-4 rounded-2xl font-extrabold text-base flex items-center justify-center gap-2 shadow-sm transition-transform active:scale-[0.98] ${
                      plan.featured
                        ? 'rafiqi-btn-gold'
                        : 'rafiqi-btn-primary'
                    }`}
                  >
                    <MessageCircle className="w-5 h-5 shrink-0" />
                    <span>اشترك عبر واتساب</span>
                  </a>
                </article>
              );
            })}
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="bg-white/85 backdrop-blur-sm border-t border-[#0F1B4C]/10 py-6 mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm font-bold text-[#0F1B4C]/75">
          <div className="flex items-center gap-2.5">
            <img
              src={RAFIQI_LOGO_URL}
              alt="رفيقي"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-cover"
            />
            <span>رفيقي - Rafiqi · رفيقك الدراسي الذكي</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => onOpenStudentAuth('login')}
              className="hover:text-[#1E2BD6] cursor-pointer"
            >
              دخول الطالب
            </button>
            <button
              type="button"
              onClick={onOpenOwnerAuth}
              className="hover:text-[#1E2BD6] cursor-pointer"
            >
              دخول المالك
            </button>
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#1E2BD6] tabular-nums"
            >
              واتساب: 775886197
            </a>
          </div>
        </div>
      </footer>

      {/* Interactive Floating WhatsApp Button */}
      <a
        href={WHATSAPP_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="تواصل معنا عبر واتساب"
        className="fixed bottom-5 left-5 z-40 min-h-[56px] px-4 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white font-extrabold shadow-xl flex items-center gap-2.5 transition-transform hover:scale-105 active:scale-95"
      >
        <MessageCircle className="w-7 h-7 shrink-0" />
        <span className="hidden sm:inline text-base">تواصل واتساب</span>
      </a>
    </div>
  );
};
