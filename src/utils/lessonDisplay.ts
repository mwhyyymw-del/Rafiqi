import type { Lesson, StudentFile } from '../types';

export const PRESET_SUBJECTS = [
  'لغة عربية',
  'رياضيات',
  'علوم',
  'كيمياء',
  'فيزياء',
  'أحياء',
  'انجليزي',
  'قرآن',
  'اجتماعيات',
  'غيرها',
] as const;

const CUSTOM_SUBJECTS_STORAGE_KEY = 'rafiqi_custom_subjects_v1';

export function getSavedCustomSubjects(): string[] {
  try {
    const raw = localStorage.getItem(CUSTOM_SUBJECTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((s) => (typeof s === 'string' ? s.trim() : ''))
      .filter((s) => Boolean(s) && !PRESET_SUBJECTS.includes(s as (typeof PRESET_SUBJECTS)[number]));
  } catch {
    return [];
  }
}

export function saveCustomSubjectOption(subject: string): void {
  const clean = subject.trim();
  if (!clean || PRESET_SUBJECTS.includes(clean as (typeof PRESET_SUBJECTS)[number])) {
    return;
  }
  try {
    const existing = getSavedCustomSubjects();
    if (!existing.includes(clean)) {
      localStorage.setItem(
        CUSTOM_SUBJECTS_STORAGE_KEY,
        JSON.stringify([clean, ...existing].slice(0, 20))
      );
    }
  } catch {
    // Ignore storage quota errors
  }
}

const PLACEHOLDER_LESSON_TITLES = new Set([
  '',
  'درس',
  'الدرس',
  'درس جديد',
  'درس من',
  'درس من يوتيوب',
  'درس من الاختبارات',
  'درس الاختبارات',
  'محتوى دراسي',
  'اختبار قصير',
]);

export function isPlaceholderTitle(title?: string | null): boolean {
  const normalized = (title || '').trim();
  if (!normalized) return true;
  if (PLACEHOLDER_LESSON_TITLES.has(normalized)) return true;
  if (/^درس\s+من(\s|$)/.test(normalized) && normalized.length < 24) return true;
  return false;
}

export function stripLeadingDarsWord(title: string): string {
  const cleaned = title.trim().replace(/^درس\s+/u, '').trim();
  return cleaned || title.trim();
}

function firstMeaningfulLine(text?: string | null): string {
  if (!text) return '';
  const lines = text
    .split('\n')
    .map((l) =>
      l
        .replace(/^[-•*\d.)]+\s*/, '')
        .replace(/^عنوان الدرس:\s*/u, '')
        .replace(/^ملاحظات الطالب:\s*/u, '')
        .replace(/^ملخص الدرس:\s*/u, '')
        .trim()
    )
    .filter((l) => l.length >= 4 && !isPlaceholderTitle(l));
  if (lines.length === 0) return '';
  const first = lines[0];
  if (first.length <= 48) return first;
  const cut = first.slice(0, 48);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 16 ? cut.slice(0, lastSpace) : cut).trim();
}

export function inferLessonSubject(
  lesson?: Pick<Lesson, 'subject'> | null,
  _files: StudentFile[] = []
): string {
  return (lesson?.subject || '').trim();
}

export function hasValidLessonSubject(lesson?: Pick<Lesson, 'subject'> | null): boolean {
  return Boolean((lesson?.subject || '').trim());
}

export function getRealLessonTitle(
  lesson?: Partial<Lesson> | null,
  files: StudentFile[] = []
): string {
  if (!lesson) return 'محتوى دراسي محفوظ';
  const raw = (lesson.title || '').trim();
  if (!isPlaceholderTitle(raw)) {
    return raw;
  }

  const linkedFile = files.find((f) => f.lessonId === lesson.id);
  const fromContent =
    firstMeaningfulLine(lesson.summary) ||
    firstMeaningfulLine(lesson.content) ||
    firstMeaningfulLine(linkedFile?.summary) ||
    firstMeaningfulLine(linkedFile?.extractedText);
  if (fromContent) {
    return fromContent;
  }

  if (linkedFile?.fileName) {
    const cleanFile = linkedFile.fileName.replace(/\.[^/.]+$/, '').trim();
    if (!isPlaceholderTitle(cleanFile)) {
      return cleanFile;
    }
  }

  if (lesson.platform && !isPlaceholderTitle(lesson.platform)) {
    return `محتوى من ${lesson.platform}`;
  }
  return 'محتوى دراسي محفوظ';
}

export function formatLessonDropdownLabel(
  lesson: Lesson,
  files: StudentFile[] = []
): string {
  const title = getRealLessonTitle(lesson, files);
  const subject = inferLessonSubject(lesson, files);
  return subject ? `${title} - ${subject}` : title;
}

export function formatDaysUntilForgetLabel(daysUntilForget: number): string {
  if (daysUntilForget <= 0) return 'اليوم';
  if (daysUntilForget === 1) return 'بعد يوم واحد';
  if (daysUntilForget === 2) return 'بعد يومين';
  return `بعد ${daysUntilForget} أيام`;
}
