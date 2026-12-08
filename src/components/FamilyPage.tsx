import React, { useEffect, useState } from 'react';
import {
  HeartHandshake,
  Copy,
  Check,
  Volume2,
  Loader2,
  AlertCircle,
  ExternalLink,
  MessageSquareHeart,
} from 'lucide-react';
import { fetchFamilyInvite } from '../services/apiService';
import type { FamilyInviteData, ParentEncouragement } from '../types';

export const FamilyPage: React.FC = () => {
  const [invite, setInvite] = useState<FamilyInviteData | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchFamilyInvite()
      .then((res) => {
        if (active) setInvite(res.invite);
      })
      .catch((err) => {
        if (active) {
          setErrorMsg(
            err instanceof Error ? err.message : 'تعذر تحميل رابط ولي الأمر.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const parentLink = invite
    ? `${window.location.origin}/?parent=${encodeURIComponent(invite.code)}`
    : '';

  const handleCopy = async () => {
    if (!parentLink) return;
    try {
      await navigator.clipboard.writeText(parentLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard fallback
    }
  };

  const handlePlayVoice = (item: ParentEncouragement) => {
    if (item.audioBase64 && item.mimeType) {
      const audio = new Audio(`data:${item.mimeType};base64,${item.audioBase64}`);
      void audio.play();
      return;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(
        `رسالة من ${item.parentName}: ${item.message}`
      );
      u.lang = 'ar-SA';
      window.speechSynthesis.speak(u);
    }
  };

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      <section className="rafiqi-card p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="rafiqi-icon-box w-14 h-14 bg-[#FFC400] text-[#1A1B4A]">
            <HeartHandshake className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1A1B4A]">
              عائلة رفيقي
            </h1>
            <p className="text-base text-[#1A1B4A]/75 mt-1">
              شارك رابط ولي الأمر لمتابعة وقت مذاكرتك ودرجاتك، وتلقّ رسائل التشجيع الصوتية من أهلك مباشرة.
            </p>
          </div>
        </div>
      </section>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-[#FFC400]/20 border border-[#FFC400] text-[#1A1B4A] font-bold text-sm flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 text-[#1E2AD3]" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <section className="rafiqi-card p-10 text-center space-y-3">
          <Loader2 className="w-9 h-9 text-[#1E2AD3] animate-spin mx-auto" />
          <p className="font-extrabold text-[#1A1B4A]">
            جاري تجهيز رابط دعوة ولي الأمر...
          </p>
        </section>
      ) : (
        invite && (
          <>
            <section className="rafiqi-card p-6 sm:p-8 space-y-5">
              <div className="flex items-start gap-3">
                <div className="rafiqi-icon-box bg-[#1E2AD3] text-white">
                  <HeartHandshake className="w-6 h-6 text-[#FFC400]" />
                </div>
                <div>
                  <h2 className="text-xl font-extrabold text-[#1A1B4A]">
                    دعوة ولي الأمر
                  </h2>
                  <p className="text-sm text-[#1A1B4A]/70 mt-0.5">
                    انسخ هذا الرابط وأرسله لوالدك أو والدتك لفتح تقرير المتابعة الأسبوعي وإرسال التشجيع لك.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#DCE8FF]/60 border border-[#1E2AD3]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <code
                  dir="ltr"
                  className="text-sm font-bold text-[#1E2AD3] break-all select-all"
                >
                  {parentLink}
                </code>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className={`min-h-[44px] px-5 rounded-2xl rafiqi-btn-primary font-extrabold text-sm flex items-center gap-2 cursor-pointer ${
                      copied ? 'rafiqi-btn-state-success' : ''
                    }`}
                  >
                    {copied ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>تم النسخ ✓</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 text-[#FFC400]" />
                        <span>نسخ رابط ولي الأمر</span>
                      </>
                    )}
                  </button>
                  <a
                    href={parentLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-4 rounded-2xl rafiqi-btn-gold font-extrabold text-sm flex items-center gap-2"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>معاينة البوابة</span>
                  </a>
                </div>
              </div>
            </section>

            <section className="rafiqi-card p-6 sm:p-8 space-y-5">
              <div className="flex items-center gap-3">
                <div className="rafiqi-icon-box bg-[#8B3DFF] text-white">
                  <MessageSquareHeart className="w-6 h-6 text-[#FFC400]" />
                </div>
                <div>
                  <h2 className="text-xl font-extrabold text-[#1A1B4A]">
                    رسائل التشجيع من ولي الأمر ({invite.encouragements.length})
                  </h2>
                  <p className="text-sm text-[#1A1B4A]/70">
                    استمع لتسجيلات والديك وكلمات الدعم لتشجيعك أثناء المذاكرة.
                  </p>
                </div>
              </div>

              {invite.encouragements.length === 0 ? (
                <p className="text-base text-[#1A1B4A]/70 py-4">
                  لم تصلك رسائل تشجيع بعد. شارك رابط ولي الأمر أعلاه ليتمكن من إرسال رسالة صوتية أو نصية لك.
                </p>
              ) : (
                <div className="space-y-3">
                  {invite.encouragements.map((item) => (
                    <div
                      key={item.id}
                      className="p-5 rounded-3xl bg-[#DCE8FF]/45 border border-[#1E2AD3]/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-extrabold text-[#8B3DFF]">
                          من {item.parentName}
                        </p>
                        <p className="text-base font-bold text-[#1A1B4A] mt-1">
                          {item.message}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handlePlayVoice(item)}
                        className="min-h-[44px] px-5 rounded-2xl rafiqi-btn-violet font-extrabold text-sm flex items-center gap-2 shrink-0 cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4 text-[#FFC400]" />
                        <span>استمع للرسالة</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )
      )}
    </div>
  );
};
