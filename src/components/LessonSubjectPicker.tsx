import React, { useMemo, useState } from 'react';
import {
  PRESET_SUBJECTS,
  getSavedCustomSubjects,
} from '../utils/lessonDisplay';

interface LessonSubjectPickerProps {
  id: string;
  label: string;
  value: string;
  onChange: (nextSubject: string) => void;
  disabled?: boolean;
}

const CUSTOM_SENTINEL = '__custom__';

export const LessonSubjectPicker: React.FC<LessonSubjectPickerProps> = ({
  id,
  label,
  value,
  onChange,
  disabled = false,
}) => {
  const savedCustomSubjects = useMemo(() => getSavedCustomSubjects(), []);

  const knownOptions = useMemo(() => {
    const merged = new Set<string>([
      ...PRESET_SUBJECTS,
      ...savedCustomSubjects,
    ]);
    return Array.from(merged);
  }, [savedCustomSubjects]);

  const [isCustomMode, setIsCustomMode] = useState<boolean>(() => {
    const trimmed = value.trim();
    return Boolean(trimmed) && !knownOptions.includes(trimmed);
  });

  const selectValue = isCustomMode
    ? CUSTOM_SENTINEL
    : knownOptions.includes(value.trim())
    ? value.trim()
    : '';

  return (
    <div className="space-y-2">
      <label
        htmlFor={id}
        className="block text-sm font-bold text-[#1A1B4A]"
      >
        {label}
      </label>

      <select
        id={id}
        disabled={disabled}
        value={selectValue}
        onChange={(e) => {
          const picked = e.target.value;
          if (picked === CUSTOM_SENTINEL) {
            setIsCustomMode(true);
            if (knownOptions.includes(value.trim())) {
              onChange('');
            }
          } else {
            setIsCustomMode(false);
            onChange(picked);
          }
        }}
        className="w-full min-h-[52px] px-4 rounded-2xl border border-[#DCE8FF] bg-[#DCE8FF]/30 text-[#1A1B4A] text-base font-bold focus:outline-none focus:ring-2 focus:ring-[#1E2AD3] focus:bg-white disabled:opacity-60"
      >
        <option value="">اختر اسم المادة...</option>
        {knownOptions.map((subj) => (
          <option key={subj} value={subj}>
            {subj}
          </option>
        ))}
        <option value={CUSTOM_SENTINEL}>+ أضف مادة جديدة</option>
      </select>

      {isCustomMode && (
        <input
          type="text"
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="اكتب اسم المادة الجديدة (مثال: تجويد)"
          className="w-full min-h-[50px] px-4 rounded-2xl border border-[#8B3DFF]/40 bg-white text-[#1A1B4A] text-base font-bold focus:outline-none focus:ring-2 focus:ring-[#8B3DFF]"
        />
      )}
    </div>
  );
};
