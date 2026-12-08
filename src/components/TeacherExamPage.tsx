import React, { useEffect, useRef, useState } from 'react';
import {
  GraduationCap,
  UploadCloud,
  Sparkles,
  Loader2,
  Check,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Eye,
  EyeOff,
  FileText,
  Trash2,
} from 'lucide-react';
import {
  AI_BUSY_MESSAGE,
  analyzeTeacherExam,
  fetchTeacherExamHistory,
} from '../services/apiService';
import { useActionFeedback } from '../hooks/useActionFeedback';
import type { TeacherExamRecord } from '../types';

interface UploadedExamDraft {
  id: string;
  fileName: string;
  mimeType: string;
  base64Data?: string;
  textContent?: string;
}

export const TeacherExamPage: React.FC = () => {
  const [subject, setSubject] = useState('');
  const [notes, setNotes] = useState('');
  const [draftFiles, setDraftFiles] = useState<UploadedExamDraft[]>([]);
  const [activeExam, setActiveExam] = useState<TeacherExamRecord | null>(null);
  const [history, setHistory] = useState<TeacherExamRecord[]>([]);

  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [revealedHints, setRevealedHints] = useState<Record<number, boolean>>({});
  const [revealedAnswers, setRevealedAnswers] = useState<Record<number, boolean>>({});
  const [errorMsg, setErrorMsg] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const { getState, classForState, runAction } = useActionFeedback(1500);

  useEffect(() => {
    fetchTeacherExamHistory()
      .then((res) => {
        if (Array.isArray(res.exams) && res.exams.length > 0) {
          setHistory(res.exams);
        }
      })
      .catch(() => {
        // Ignore history load error
      });
  }, []);

  const handleFilesSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg('');

    Array.from(fileList)
      .slice(0, 4)
      .forEach((file) => {
        const mime = file.type || 'application/octet-stream';
        if (mime.startsWith('text/') || file.name.endsWith('.txt')) {
          const reader = new FileReader();
          reader.onload = () => {
            setDraftFiles((prev) => [
              ...prev.slice(0, 3),
              {
                id: `${file.name}-${Date.now()}`,
                fileName: file.name,
                mimeType: 'text/plain',
                textContent: String(reader.result || ''),
              },
            ]);
          };
          reader.readAsText(file);
        } else {
          const reader = new FileReader();
          reader.onload = () => {
            const dataUrl = String(reader.result || '');
            const base64Data = dataUrl.includes(',')
              ? dataUrl.split(',')[1]
              : dataUrl;
            setDraftFiles((prev) => [
              ...prev.slice(0, 3),
              {
                id: `${file.name}-${Date.now()}`,
                fileName: file.name,
                mimeType: mime,
                base64Data,
              },
            ]);
          };
          reader.readAsDataURL(file);
        }
      });
  };

  const handleAnalyze = async () => {
    if (draftFiles.length === 0 && !notes.trim()) {
      setErrorMsg('ارفع صورة أو ملفاً لاختبار أستاذك، أو اكتب أسئلة سابقة أولاً.');
      return;
    }
    setErrorMsg('');
    setAnswers({});
    setSubmitted(false);
    setRevealedHints({});
    setRevealedAnswers({});

    await runAction(
      'analyze-teacher-exam',
      async () => {
        const res = await analyzeTeacherExam({
          subject: subject.trim(),
          notes: notes.trim(),
          examFiles: draftFiles.map((f) => ({
            fileName: f.fileName,
            mimeType: f.mimeType,
            base64Data: f.base64Data,
            textContent: f.textContent,
          })),
        });
        setActiveExam(res.exam);
        setHistory((prev) => [res.exam, ...prev.filter((e) => e.id !== res.exam.id)]);
        return res;
      },
      (err) => {
        setErrorMsg(err instanceof Error ? err.message : AI_BUSY_MESSAGE);
      }
    );
  };

  const analyzeState = getState('analyze-teacher-exam');

  const scoreCount = activeExam
    ? activeExam.questions.reduce(
        (acc, q, idx) => (answers[idx] === q.correctIndex ? acc + 1 : acc),
        0
      )
    : 0;

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      <section className="rafiqi-card p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="rafiqi-icon-box w-14 h-14 bg-[#8B3DFF] text-white">
            <GraduationCap className="w-7 h-7 text-[#FFC400]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1A1B4A]">
              امتحان يحاكي أستاذك
            </h1>
            <p className="text-base text-[#1A1B4A]/75 mt-1">
              ارفع اختبارات أستاذك السابقة ليحلل رفيقي أسلوبه، ويصنع لك اختباراً بنفس الأسلوب مع 3 أسئلة «توقع رفيقي».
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

      {/* Upload Section */}
      <section className="rafiqi-card p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-3">
          <div className="rafiqi-icon-box bg-[#FFC400] text-[#1A1B4A]">
            <UploadCloud className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-[#1A1B4A]">
              ارفع اختبار أستاذك
            </h2>
            <p className="text-xs sm:text-sm text-[#1A1B4A]/70">
              يدعم صور الاختبارات (JPG/PNG) وملفات PDF أو النصوص المكتوبة.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-sm font-extrabold text-[#1A1B4A]">
              اسم المادة (اختياري)
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="مثال: الفيزياء — الفصل الثالث"
              className="w-full min-h-[48px] px-4 rounded-2xl border border-[#1A1B4A]/15 bg-[#DCE8FF]/45 text-[#1A1B4A] font-bold focus:outline-none focus:border-[#1E2AD3]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-extrabold text-[#1A1B4A]">
              اختيار ملفات أو صور اختبار الأستاذ
            </label>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,.pdf,.txt"
              onChange={(e) => handleFilesSelected(e.target.files)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[48px] px-5 rounded-2xl rafiqi-btn-gold font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            >
              <UploadCloud className="w-5 h-5" />
              <span>ارفع اختبار أستاذك (صور / PDF)</span>
            </button>
          </div>
        </div>

        {draftFiles.length > 0 && (
          <div className="flex flex-wrap gap-2.5">
            {draftFiles.map((df) => (
              <div
                key={df.id}
                className="px-3.5 py-2 rounded-2xl bg-[#DCE8FF] text-[#1A1B4A] font-bold text-sm flex items-center gap-2"
              >
                <FileText className="w-4 h-4 text-[#1E2AD3]" />
                <span>{df.fileName}</span>
                <button
                  type="button"
                  onClick={() =>
                    setDraftFiles((prev) => prev.filter((x) => x.id !== df.id))
                  }
                  aria-label="إزالة الملف"
                  className="p-1 text-[#1A1B4A]/70 hover:text-[#1E2AD3] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-1.5">
          <label className="block text-sm font-extrabold text-[#1A1B4A]">
            أو اكتب أمثلة من أسئلة أستاذك أو ملاحظاتك على أسلوبه:
          </label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="مثال: أستاذي يركز على مسائل التحويلات والأسئلة التي تطلب استنتاج العلاقة بين متغيرين..."
            className="w-full p-4 rounded-2xl border border-[#1A1B4A]/15 bg-[#DCE8FF]/35 text-[#1A1B4A] focus:outline-none focus:border-[#1E2AD3]"
          />
        </div>

        <button
          type="button"
          disabled={analyzeState === 'loading'}
          onClick={() => void handleAnalyze()}
          className={`min-h-[52px] px-7 rounded-2xl rafiqi-btn-primary font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${classForState(
            analyzeState
          )}`}
        >
          {analyzeState === 'loading' ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>جارٍ تحليل أسلوب أستاذك...</span>
            </>
          ) : analyzeState === 'success' ? (
            <>
              <Check className="w-5 h-5" />
              <span>تم ✓</span>
            </>
          ) : (
            <>
              <Sparkles className="w-5 h-5 text-[#FFC400]" />
              <span>تحليل أسلوب الأستاذ وبناء الامتحان</span>
            </>
          )}
        </button>
      </section>

      {/* Active Teacher Exam & Predictions */}
      {activeExam && (
        <div className="space-y-6">
          <section className="rafiqi-card p-6 sm:p-8 bg-white border-2 border-[#1E2AD3]/25 space-y-4">
            <div className="flex items-start gap-3">
              <div className="rafiqi-icon-box bg-[#1E2AD3] text-white">
                <GraduationCap className="w-6 h-6 text-[#FFC400]" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-[#1A1B4A]">
                  تحليل أسلوب أستاذك — {activeExam.subject}
                </h2>
                <p className="text-base text-[#1A1B4A]/85 mt-1 leading-relaxed">
                  {activeExam.styleSummary}
                </p>
              </div>
            </div>
          </section>

          {/* Interactive Mimic Quiz */}
          <section className="rafiqi-card p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-extrabold text-[#1A1B4A]">
                امتحان المحاكاة التفاعلي ({activeExam.questions.length} أسئلة)
              </h2>
              {submitted && (
                <span className="px-4 py-2 rounded-2xl bg-[#FFC400] text-[#1A1B4A] font-extrabold text-base tabular-nums">
                  درجتك: {scoreCount} / {activeExam.questions.length}
                </span>
              )}
            </div>

            <div className="space-y-4">
              {activeExam.questions.map((q, qIdx) => {
                const chosen = answers[qIdx];
                return (
                  <div
                    key={qIdx}
                    className="p-5 rounded-3xl bg-[#DCE8FF]/35 border border-[#1A1B4A]/10 space-y-3"
                  >
                    <p className="text-base sm:text-lg font-extrabold text-[#1A1B4A]">
                      {qIdx + 1}. {q.question}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {q.options.map((opt, oIdx) => {
                        const isSelected = chosen === oIdx;
                        const isCorrect = q.correctIndex === oIdx;
                        let styleClass =
                          'bg-white text-[#1A1B4A] border-[#1A1B4A]/15 hover:bg-[#DCE8FF]';
                        if (submitted) {
                          if (isCorrect) {
                            styleClass =
                              'bg-[#FFC400] text-[#1A1B4A] border-[#1A1B4A]';
                          } else if (isSelected && !isCorrect) {
                            styleClass = 'bg-[#8B3DFF] text-white border-[#8B3DFF]';
                          }
                        } else if (isSelected) {
                          styleClass = 'bg-[#1E2AD3] text-white border-[#1E2AD3]';
                        }

                        return (
                          <button
                            key={oIdx}
                            type="button"
                            disabled={submitted}
                            onClick={() =>
                              setAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))
                            }
                            className={`min-h-[48px] p-3.5 rounded-2xl border text-right font-bold cursor-pointer flex items-center justify-between gap-2 ${styleClass}`}
                          >
                            <span>{opt}</span>
                            {submitted && isCorrect && (
                              <CheckCircle2 className="w-5 h-5 shrink-0" />
                            )}
                            {submitted && isSelected && !isCorrect && (
                              <XCircle className="w-5 h-5 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {submitted && (
                      <p className="text-sm font-bold text-[#1E2AD3] bg-white p-3.5 rounded-2xl border border-[#1E2AD3]/15">
                        التوضيح: {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {!submitted ? (
              <button
                type="button"
                onClick={() => setSubmitted(true)}
                className="min-h-[50px] px-7 rounded-2xl rafiqi-btn-primary font-extrabold cursor-pointer"
              >
                اعتماد الإجابات والتصحيح
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSubmitted(false);
                  setAnswers({});
                }}
                className="min-h-[48px] px-6 rounded-2xl rafiqi-btn-gold font-extrabold cursor-pointer"
              >
                إعادة محاولة هذا الاختبار
              </button>
            )}
          </section>

          {/* Rafiqi's 3 Predicted Exam Questions */}
          <section className="rafiqi-card p-6 sm:p-8 bg-[#1A1B4A] text-white space-y-5">
            <div className="flex items-start gap-3">
              <div className="rafiqi-icon-box bg-[#FFC400] text-[#1A1B4A]">
                <Sparkles className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#FFC400]">
                  توقع رفيقي — 3 أسئلة متوقعة في الاختبار القادم
                </h2>
                <p className="text-sm text-white/80 mt-0.5">
                  أسئلة مرجّحة بناءً على نمط أستاذك مع التلميح والإجابة النموذجية.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              {activeExam.predictedQuestions.map((pq, idx) => (
                <div
                  key={idx}
                  className="p-5 rounded-3xl bg-white text-[#1A1B4A] space-y-3"
                >
                  <p className="text-base sm:text-lg font-extrabold">
                    توقع {idx + 1}: {pq.question}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedHints((p) => ({ ...p, [idx]: !p[idx] }))
                      }
                      className="min-h-[40px] px-4 rounded-xl bg-[#DCE8FF] text-[#1E2AD3] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      {revealedHints[idx] ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                      <span>{revealedHints[idx] ? 'إخفاء التلميح' : 'عرض التلميح'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedAnswers((p) => ({ ...p, [idx]: !p[idx] }))
                      }
                      className="min-h-[40px] px-4 rounded-xl rafiqi-btn-violet font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      {revealedAnswers[idx] ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                      <span>
                        {revealedAnswers[idx]
                          ? 'إخفاء الإجابة النموذجية'
                          : 'عرض الإجابة النموذجية'}
                      </span>
                    </button>
                  </div>

                  {revealedHints[idx] && (
                    <p className="p-3 rounded-2xl bg-[#FFC400]/25 border border-[#FFC400] text-sm font-bold text-[#1A1B4A]">
                      تلميح: {pq.hint}
                    </p>
                  )}
                  {revealedAnswers[idx] && (
                    <p className="p-3.5 rounded-2xl bg-[#DCE8FF] text-sm font-bold text-[#1E2AD3]">
                      الإجابة النموذجية: {pq.modelAnswer}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Previous Analyzed Teacher Exams */}
      {history.length > 0 && (
        <section className="rafiqi-card p-6 space-y-3">
          <h2 className="text-lg font-extrabold text-[#1A1B4A]">
            اختبارات سابقة قمت بتحليلها
          </h2>
          <div className="flex flex-wrap gap-2.5">
            {history.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveExam(item);
                  setAnswers({});
                  setSubmitted(false);
                }}
                className={`min-h-[44px] px-4 rounded-2xl font-bold text-sm cursor-pointer ${
                  activeExam?.id === item.id
                    ? 'rafiqi-btn-primary'
                    : 'bg-[#DCE8FF] text-[#1A1B4A]'
                }`}
              >
                {item.subject}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
