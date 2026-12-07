import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Layers,
  RotateCw,
  X,
} from 'lucide-react';
import type { Flashcard } from '../types';

interface FlashcardsModalProps {
  lessonTitle: string;
  cards: Flashcard[];
  onClose: () => void;
}

export const FlashcardsModal: React.FC<FlashcardsModalProps> = ({
  lessonTitle,
  cards,
  onClose,
}) => {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);

  const current = cards[index];

  const goNext = () => {
    setFlipped(false);
    setShowHint(false);
    setIndex((prev) => (prev + 1) % cards.length);
  };

  const goPrev = () => {
    setFlipped(false);
    setShowHint(false);
    setIndex((prev) => (prev - 1 + cards.length) % cards.length);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F1B4C]/50 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="flashcards-title"
    >
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl p-6">
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#7C3AED]/10 text-[#7C3AED] flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="flashcards-title"
                className="text-lg font-extrabold text-[#0F1B4C]"
              >
                بطاقات المراجعة
              </h2>
              <p className="text-sm text-[#0F1B4C]/70 truncate">{lessonTitle}</p>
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

        {current ? (
          <div className="mt-5">
            <div className="flex items-center justify-between text-sm font-bold text-[#0F1B4C]/70 mb-3 tabular-nums">
              <span>
                بطاقة {index + 1} من {cards.length}
              </span>
              <span>اضغط على البطاقة لقلبها</span>
            </div>

            <button
              type="button"
              onClick={() => setFlipped((f) => !f)}
              className="w-full min-h-[240px] perspective-1000 cursor-pointer text-center block"
            >
              <div
                className={`relative w-full min-h-[240px] transition-transform duration-500 preserve-3d ${
                  flipped ? 'rotate-y-180' : ''
                }`}
              >
                {/* Front */}
                <div className="absolute inset-0 backface-hidden rounded-3xl bg-gradient-to-br from-[#1E2BD6] to-[#7C3AED] text-white p-6 flex flex-col items-center justify-center shadow-lg">
                  <span className="text-sm font-bold text-[#FFC107] mb-3">
                    السؤال / المفهوم
                  </span>
                  <p className="text-xl sm:text-2xl font-extrabold leading-relaxed">
                    {current.front}
                  </p>
                  <span className="mt-6 inline-flex items-center gap-1.5 text-sm text-white/80">
                    <RotateCw className="w-4 h-4" />
                    <span>اضغط لعرض الإجابة</span>
                  </span>
                </div>

                {/* Back */}
                <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-3xl bg-[#AED6F1]/35 border-2 border-[#1E2BD6] text-[#0F1B4C] p-6 flex flex-col items-center justify-center shadow-lg">
                  <span className="text-sm font-bold text-[#1E2BD6] mb-3">
                    الإجابة من الدرس
                  </span>
                  <p className="text-lg sm:text-xl font-bold leading-relaxed">
                    {current.back}
                  </p>
                </div>
              </div>
            </button>

            <div className="mt-4 flex items-center justify-center">
              <button
                type="button"
                onClick={() => setShowHint((h) => !h)}
                className="min-h-[44px] px-4 rounded-xl text-sm font-bold text-[#7C3AED] hover:bg-[#7C3AED]/10 flex items-center gap-1.5 cursor-pointer"
              >
                <HelpCircle className="w-4 h-4" />
                <span>{showHint ? current.hint : 'عرض تلميح سريع'}</span>
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={goPrev}
                className="min-h-[52px] rounded-2xl bg-slate-100 hover:bg-slate-200 text-[#0F1B4C] font-bold text-base flex items-center justify-center gap-2 cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
                <span>السابق</span>
              </button>
              <button
                type="button"
                onClick={goNext}
                className="min-h-[52px] rounded-2xl rafiqi-btn-gold font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>التالي</span>
                <ChevronLeft className="w-5 h-5" />
              </button>
            </div>
          </div>
        ) : (
          <p className="py-10 text-center text-[#0F1B4C]/70">
            لا توجد بطاقات متاحة لهذا الدرس حالياً.
          </p>
        )}
      </div>
    </div>
  );
};
