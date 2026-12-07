import React from 'react';
import {
  Bot,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  Home,
  LogOut,
  Settings,
} from 'lucide-react';
import type { PageId } from '../types';
import { RAFIQI_LOGO_URL } from '../services/supabaseService';

interface HeaderNavProps {
  currentPage: PageId;
  onNavigate: (page: PageId) => void;
  onSignOut: () => void;
}

const NAV_ITEMS: Array<{
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'الرئيسية', icon: Home },
  { id: 'chat', label: 'بوتي', icon: Bot },
  { id: 'lessons', label: 'دروسي', icon: BookOpen },
  { id: 'quiz', label: 'اختبار', icon: ClipboardCheck },
  { id: 'study-plan', label: 'خطتي', icon: CalendarDays },
  { id: 'settings', label: 'الإعدادات', icon: Settings },
];

export const HeaderNav: React.FC<HeaderNavProps> = ({
  currentPage,
  onNavigate,
  onSignOut,
}) => {
  return (
    <>
      <header className="sticky top-0 z-30 bg-white/92 backdrop-blur-md border-b border-[#0F1B4C]/10 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center gap-3 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1E2BD6] rounded-xl"
          >
            <img
              src={RAFIQI_LOGO_URL}
              alt="شعار رفيقي"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-xl object-cover bg-white border border-[#AED6F1]/70"
            />
            <span className="text-xl font-extrabold text-[#0F1B4C] whitespace-nowrap shrink-0">
              رفيقي - Rafiqi
            </span>
          </button>

          <nav
            aria-label="التنقل الرئيسي"
            className="hidden md:flex items-center gap-5"
          >
            {NAV_ITEMS.map((item) => {
              const active = currentPage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`min-h-[44px] px-1 text-base font-bold whitespace-nowrap shrink-0 transition-colors border-b-2 cursor-pointer ${
                    active
                      ? 'text-[#1E2BD6] border-[#1E2BD6]'
                      : 'text-[#0F1B4C]/75 border-transparent hover:text-[#1E2BD6]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F1B4C]/5 hover:bg-red-50 text-[#0F1B4C] hover:text-red-700 font-bold text-sm flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>تسجيل خروج</span>
            </button>
          </div>
        </div>
      </header>

      <nav
        aria-label="شريط التنقل للجوال"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#0F1B4C]/10 shadow-[0_-4px_20px_rgba(15,27,76,0.08)]"
      >
        <div className="grid grid-cols-6 items-center h-16 px-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = currentPage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer ${
                  active
                    ? 'text-[#1E2BD6] font-extrabold'
                    : 'text-[#0F1B4C]/65 font-medium hover:text-[#0F1B4C]'
                }`}
              >
                <Icon
                  className={`w-5 h-5 ${
                    active ? 'text-[#1E2BD6]' : 'text-[#0F1B4C]/65'
                  }`}
                />
                <span className="text-[11px] whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
