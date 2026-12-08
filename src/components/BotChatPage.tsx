import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Mic,
  Square,
  Volume2,
  Loader2,
  BookOpen,
  FileText,
  ClipboardCheck,
  Layers,
  CalendarDays,
  Keyboard,
  AudioLines,
  AlertCircle,
  Check,
} from 'lucide-react';
import {
  generateFlashcards,
  sendBotChat,
} from '../services/apiService';
import {
  fetchChats,
  RAFIQI_LOGO_URL,
  saveChatMessage,
} from '../services/supabaseService';
import { useActionFeedback } from '../hooks/useActionFeedback';
import {
  formatLessonDropdownLabel,
  getRealLessonTitle,
} from '../utils/lessonDisplay';
import type {
  ChatMessage,
  Flashcard,
  Lesson,
  MyBot,
  PageId,
  StudentFile,
} from '../types';
import { FlashcardsModal } from './FlashcardsModal';

interface BotChatPageProps {
  userId: string;
  bot: MyBot;
  lessons: Lesson[];
  files: StudentFile[];
  selectedLessonId: string | null;
  onSelectLesson: (lessonId: string | null) => void;
  onNavigate: (page: PageId, lessonId?: string) => void;
  onOpenAddLesson: () => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

export const BotChatPage: React.FC<BotChatPageProps> = ({
  userId,
  bot,
  lessons,
  files,
  selectedLessonId,
  onSelectLesson,
  onNavigate,
  onOpenAddLesson,
}) => {
  const [mode, setMode] = useState<'text' | 'voice'>('text');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [isRecording, setIsRecording] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const [flashcards, setFlashcards] = useState<Flashcard[] | null>(null);
  const [loadingCards, setLoadingCards] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { getState, classForState, runAction } = useActionFeedback(1500);

  const activeLesson =
    lessons.find((l) => l.id === selectedLessonId) || lessons[0] || null;
  const activeLessonTitle = activeLesson
    ? getRealLessonTitle(activeLesson, files)
    : '';

  const relatedFiles = files.filter((f) =>
    activeLesson ? f.lessonId === activeLesson.id || !f.lessonId : true
  );

  useEffect(() => {
    if (!selectedLessonId && lessons.length > 0) {
      onSelectLesson(lessons[0].id);
    }
  }, [lessons, selectedLessonId, onSelectLesson]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoadingHistory(true);
      try {
        const list = await fetchChats(userId, activeLesson?.id || null);
        if (active) setMessages(list);
      } finally {
        if (active) setLoadingHistory(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [userId, activeLesson?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore cleanup errors
        }
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const playBotVoice = (msgId: string, text: string) => {
    if (!('speechSynthesis' in window)) {
      setErrorMsg('المتصفح لا يدعم القراءة الصوتية للردود.');
      return;
    }

    window.speechSynthesis.cancel();

    if (playingMsgId === msgId) {
      setPlayingMsgId(null);
      return;
    }

    const cleanSpeechText = text.replace(/[*#_`~]/g, ' ').trim();
    if (!cleanSpeechText) return;

    const utter = new SpeechSynthesisUtterance(cleanSpeechText);
    utter.lang = 'ar-SA';
    const voices = window.speechSynthesis.getVoices();
    const arabicVoice = voices.find((v) =>
      v.lang.toLowerCase().startsWith('ar')
    );
    if (arabicVoice) {
      utter.voice = arabicVoice;
    }
    utter.onend = () => setPlayingMsgId(null);
    utter.onerror = () => setPlayingMsgId(null);

    setPlayingMsgId(msgId);
    window.speechSynthesis.speak(utter);
  };

  const handleSendMessage = async (
    textToSend: string,
    actionType: 'chat' | 'summarize' = 'chat',
    viaMode: 'text' | 'voice' = mode,
    btnKey = actionType === 'summarize' ? 'summarize-lesson' : 'send-chat'
  ) => {
    const clean = textToSend.trim();
    if (!clean || sending) return;

    setErrorMsg('');
    setInputText('');
    setSending(true);

    const normalizedLesson = activeLesson
      ? { ...activeLesson, title: activeLessonTitle }
      : null;

    await runAction(
      btnKey,
      async () => {
        const userMsg = await saveChatMessage(userId, {
          lessonId: activeLesson?.id || null,
          role: 'user',
          content: clean,
          mode: viaMode,
        });
        setMessages((prev) => [...prev, userMsg]);

        const { reply } = await sendBotChat({
          message: clean,
          lesson: normalizedLesson,
          relatedFiles,
          history: messages.map((m) => ({ role: m.role, content: m.content })),
          botName: bot.botName,
          mode: viaMode,
          actionType,
        });

        const botMsg = await saveChatMessage(userId, {
          lessonId: activeLesson?.id || null,
          role: 'assistant',
          content: reply,
          mode: viaMode,
        });
        setMessages((prev) => [...prev, botMsg]);

        if (viaMode === 'voice') {
          playBotVoice(botMsg.id, reply);
        }
        return botMsg;
      },
      (err) => {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'تعذر التواصل مع البوت، حاول مرة أخرى.'
        );
      }
    );

    setSending(false);
  };

  const startVoiceCapture = () => {
    setErrorMsg('');

    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setPlayingMsgId(null);
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMsg(
        'التعرف على الصوت غير مدعوم في هذا المتصفح. استخدم متصفح Chrome أو وضع الكتابة.'
      );
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'ar-SA';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      setVoiceTranscript('');

      rec.onresult = (event) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i++) {
          const chunk = event.results[i]?.[0]?.transcript || '';
          if (chunk.trim()) {
            combined += (combined ? ' ' : '') + chunk.trim();
          }
        }
        setVoiceTranscript(combined);
      };

      rec.onerror = (ev) => {
        setIsRecording(false);
        recognitionRef.current = null;
        if (ev?.error === 'not-allowed' || ev?.error === 'service-not-allowed') {
          setErrorMsg('يرجى السماح بالوصول للميكروفون من إعدادات المتصفح.');
        } else if (ev?.error === 'no-speech') {
          setErrorMsg('لم يتم التقاط صوت واضح، اضغط وتحدث مرة أخرى.');
        } else if (ev?.error && ev.error !== 'aborted') {
          setErrorMsg('تعذر التقاط الصوت. تأكد من تفعيل إذن الميكروفون.');
        }
      };

      rec.onend = () => {
        setIsRecording(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = rec;
      rec.start();
      setIsRecording(true);
    } catch {
      setIsRecording(false);
      recognitionRef.current = null;
      setErrorMsg('تعذر تشغيل الميكروفون. تأكد من السماح بالوصول للميكروفون.');
    }
  };

  const stopVoiceCapture = () => {
    setIsRecording(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
  };

  const handleSendVoiceTranscript = async () => {
    const clean = voiceTranscript.trim();
    if (!clean || sending) return;
    if (isRecording) {
      stopVoiceCapture();
    }
    setVoiceTranscript('');
    await handleSendMessage(clean, 'chat', 'voice', 'send-voice');
  };

  const handleOpenFlashcards = async () => {
    if (!activeLesson && relatedFiles.length === 0) {
      setErrorMsg('أضف درساً أو ملفاً أولاً لإنشاء بطاقات مراجعة منه.');
      return;
    }
    setLoadingCards(true);
    setErrorMsg('');
    const normalizedLesson = activeLesson
      ? { ...activeLesson, title: activeLessonTitle }
      : null;

    await runAction(
      'open-flashcards',
      async () => {
        const { cards } = await generateFlashcards({
          lesson: normalizedLesson,
          relatedFiles,
        });
        setFlashcards(cards);
        return cards;
      },
      (err) => {
        setErrorMsg(
          err instanceof Error ? err.message : 'تعذر إنشاء بطاقات المراجعة.'
        );
      }
    );
    setLoadingCards(false);
  };

  const sendState = getState('send-chat');
  const voiceSendState = getState('send-voice');
  const summarizeState = getState('summarize-lesson');
  const cardsState = getState('open-flashcards');

  return (
    <div className="flex flex-col gap-4 pb-24 md:pb-8">
      <section className="rafiqi-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <img
            src={RAFIQI_LOGO_URL}
            alt="رفيقي"
            referrerPolicy="no-referrer"
            className="w-12 h-12 rounded-2xl object-contain bg-white border border-[#DCE8FF] shrink-0"
          />
          <div className="min-w-0 flex-1">
            <label
              htmlFor="chat-lesson-select"
              className="block text-xs font-bold text-[#8B3DFF] mb-1"
            >
              الدردشة مقيدة بمحتوى هذا الدرس فقط:
            </label>
            {lessons.length > 0 ? (
              <select
                id="chat-lesson-select"
                value={activeLesson?.id || ''}
                onChange={(e) => onSelectLesson(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#DCE8FF] bg-[#DCE8FF]/35 text-[#1A1B4A] font-bold text-base focus:outline-none focus:ring-2 focus:ring-[#1E2AD3]"
              >
                {lessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {formatLessonDropdownLabel(l, files)}
                  </option>
                ))}
              </select>
            ) : (
              <button
                type="button"
                onClick={onOpenAddLesson}
                className="min-h-[44px] px-4 rounded-xl rafiqi-btn-gold font-bold text-sm cursor-pointer"
              >
                + أضف درسك الأول للبدء
              </button>
            )}
          </div>
        </div>

        <div
          role="tablist"
          aria-label="وضع المحادثة"
          className="grid grid-cols-2 gap-1.5 p-1.5 bg-[#DCE8FF] rounded-2xl shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'text'}
            onClick={() => setMode('text')}
            className={`min-h-[46px] px-5 rounded-xl font-extrabold text-base flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'text'
                ? 'rafiqi-btn-primary'
                : 'text-[#1A1B4A]/80 hover:text-[#1A1B4A]'
            }`}
          >
            <Keyboard className="w-5 h-5" />
            <span>كتابة</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'voice'}
            onClick={() => setMode('voice')}
            className={`min-h-[46px] px-5 rounded-xl font-extrabold text-base flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'voice'
                ? 'rafiqi-btn-violet'
                : 'text-[#1A1B4A]/80 hover:text-[#1A1B4A]'
            }`}
          >
            <AudioLines className="w-5 h-5" />
            <span>صوت</span>
          </button>
        </div>
      </section>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-[#8B3DFF]/10 border border-[#8B3DFF]/30 text-[#1A1B4A] text-sm font-bold flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 text-[#8B3DFF]" />
          <span>{errorMsg}</span>
        </div>
      )}

      <section className="rafiqi-card p-4 sm:p-6 min-h-[360px] max-h-[55vh] overflow-y-auto flex flex-col gap-4">
        {loadingHistory ? (
          <div className="flex-1 flex items-center justify-center py-12 text-[#1A1B4A]/65 gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-[#1E2AD3]" />
            <span>جاري تحميل محادثاتك...</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4">
            <div className="w-16 h-16 rounded-2xl bg-[#DCE8FF] flex items-center justify-center mb-3">
              <BookOpen className="w-8 h-8 text-[#1E2AD3]" />
            </div>
            <h2 className="text-xl font-extrabold text-[#1A1B4A]">
              {activeLesson
                ? `أنا جاهز لشرح «${activeLessonTitle}»`
                : 'مرحباً بك في بوتي الشخصي!'}
            </h2>
            <p className="text-base text-[#1A1B4A]/75 mt-1.5 max-w-md">
              {activeLesson
                ? 'اسألني أي سؤال عن هذا الدرس وسأجيبك من محتواه فقط، أو استخدم أزرار المراجعة بالأسفل.'
                : 'أضف درساً أو ارفع صورة أو ملفاً من صفحتك الشخصية وسأساعدك في فهمه بالكامل.'}
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex ${isUser ? 'justify-start' : 'justify-end'}`}
              >
                <div
                  className={`max-w-[88%] sm:max-w-[75%] rounded-3xl px-5 py-4 shadow-sm ${
                    isUser
                      ? 'bg-[#1E2AD3] text-white rounded-tr-md'
                      : 'bg-[#DCE8FF]/45 border border-[#DCE8FF] text-[#1A1B4A] rounded-tl-md'
                  }`}
                >
                  <p className="text-base leading-relaxed whitespace-pre-wrap">
                    {msg.content}
                  </p>
                  <div
                    className={`mt-2 flex items-center justify-between gap-3 text-xs ${
                      isUser ? 'text-white/75' : 'text-[#1A1B4A]/55'
                    }`}
                  >
                    <span className="tabular-nums">
                      {new Date(msg.createdAt).toLocaleTimeString('ar-EG', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    {!isUser && (
                      <button
                        type="button"
                        onClick={() => playBotVoice(msg.id, msg.content)}
                        className="min-h-[36px] px-2.5 rounded-xl bg-white hover:bg-[#1E2AD3] text-[#1E2AD3] hover:text-white font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" />
                        <span>
                          {playingMsgId === msg.id ? 'إيقاف' : 'استمع'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}

        {sending && (
          <div className="flex justify-end">
            <div className="rounded-3xl rounded-tl-md bg-[#DCE8FF]/55 border border-[#DCE8FF] px-5 py-3.5 text-[#1A1B4A] flex items-center gap-2.5">
              <Loader2 className="w-5 h-5 animate-spin text-[#8B3DFF]" />
              <span className="font-bold text-sm">رفيقي يقرأ الدرس ويجيب...</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </section>

      <section className="rafiqi-card p-3 sm:p-4">
        {mode === 'text' ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendMessage(inputText, 'chat', 'text', 'send-chat');
            }}
            className="flex items-center gap-2.5"
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                activeLesson
                  ? `اسأل رفيقي عن درس "${activeLessonTitle}"...`
                  : 'اكتب سؤالك هنا...'
              }
              className="flex-1 min-h-[54px] px-4 rounded-2xl bg-[#DCE8FF]/30 border border-[#DCE8FF] text-[#1A1B4A] text-base focus:outline-none focus:ring-2 focus:ring-[#1E2AD3] focus:bg-white"
            />
            <button
              type="submit"
              disabled={sending || !inputText.trim()}
              aria-label="إرسال"
              className={`min-w-[56px] min-h-[54px] px-5 rounded-2xl rafiqi-btn-primary font-bold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer ${classForState(
                sendState
              )}`}
            >
              {sendState === 'loading' ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : sendState === 'success' ? (
                <Check className="w-5 h-5" />
              ) : (
                <Send className="w-5 h-5" />
              )}
              <span className="hidden sm:inline">
                {sendState === 'loading' ? 'جارٍ...' : 'إرسال'}
              </span>
            </button>
          </form>
        ) : (
          <div className="flex flex-col items-center justify-center py-3 gap-3.5">
            {(isRecording || voiceTranscript.trim()) && (
              <div className="w-full rounded-2xl bg-[#DCE8FF]/40 border border-[#8B3DFF]/30 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#8B3DFF]">
                    {isRecording
                      ? 'جاري الاستماع... نص ما تقوله:'
                      : 'نص ما قلته (راجعه قبل الإرسال):'}
                  </span>
                  {!isRecording && voiceTranscript.trim() && (
                    <button
                      type="button"
                      onClick={() => setVoiceTranscript('')}
                      className="text-xs font-bold text-[#1A1B4A]/60 hover:text-[#8B3DFF] cursor-pointer"
                    >
                      مسح
                    </button>
                  )}
                </div>
                <textarea
                  rows={2}
                  value={voiceTranscript}
                  onChange={(e) => setVoiceTranscript(e.target.value)}
                  placeholder="تحدث بالعربية وسيظهر كلامك هنا..."
                  className="w-full p-2.5 rounded-xl bg-white border border-[#DCE8FF] text-[#1A1B4A] text-base leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#8B3DFF] resize-none"
                />
                {!isRecording && voiceTranscript.trim() && (
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => void handleSendVoiceTranscript()}
                    className={`w-full min-h-[48px] px-5 rounded-xl rafiqi-btn-primary font-extrabold text-base flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer ${classForState(
                      voiceSendState
                    )}`}
                  >
                    {voiceSendState === 'loading' ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>جارٍ...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-5 h-5" />
                        <span>إرسال السؤال لرفيقي</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={sending}
              onClick={isRecording ? stopVoiceCapture : startVoiceCapture}
              className={`w-full sm:w-auto min-w-[240px] min-h-[64px] px-8 rounded-2xl font-extrabold text-lg flex items-center justify-center gap-3 shadow-md cursor-pointer ${
                isRecording
                  ? 'rafiqi-btn-navy'
                  : 'rafiqi-btn-violet'
              }`}
            >
              {isRecording ? (
                <>
                  <Square className="w-6 h-6 text-[#FFC400]" />
                  <span>اضغط لإيقاف التسجيل</span>
                </>
              ) : (
                <>
                  <Mic className="w-6 h-6 text-[#FFC400]" />
                  <span>
                    {voiceTranscript.trim()
                      ? 'تسجيل صوت جديد'
                      : 'اضغط وتحدث سؤالك الآن'}
                  </span>
                </>
              )}
            </button>
            <p className="text-sm text-[#1A1B4A]/70 text-center">
              سيرد عليك رفيقي صوتياً ونصياً من محتوى الدرس فقط
            </p>
          </div>
        )}
      </section>

      <section aria-label="أدوات التعلم السريعة">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            disabled={sending || !activeLesson}
            onClick={() =>
              void handleSendMessage(
                'لخص لي هذا الدرس بشكل مرتب وواضح.',
                'summarize',
                'text',
                'summarize-lesson'
              )
            }
            className={`min-h-[56px] px-4 py-3 rounded-2xl bg-white hover:bg-[#DCE8FF]/60 text-[#1A1B4A] font-extrabold text-sm sm:text-base shadow-sm border border-[#1A1B4A]/10 flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer ${classForState(
              summarizeState
            )}`}
          >
            {summarizeState === 'loading' ? (
              <Loader2 className="w-5 h-5 animate-spin shrink-0 text-[#1E2AD3]" />
            ) : summarizeState === 'success' ? (
              <Check className="w-5 h-5 shrink-0" />
            ) : (
              <FileText className="w-5 h-5 text-[#1E2AD3] shrink-0" />
            )}
            <span className="whitespace-nowrap">
              {summarizeState === 'loading' ? 'جارٍ...' : 'لخص الدرس'}
            </span>
          </button>

          <button
            type="button"
            disabled={!activeLesson}
            onClick={() => onNavigate('quiz', activeLesson?.id)}
            className="min-h-[56px] px-4 py-3 rounded-2xl rafiqi-btn-gold font-extrabold text-sm sm:text-base shadow-sm flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <ClipboardCheck className="w-5 h-5 shrink-0" />
            <span className="whitespace-nowrap">اختبرني بـ 5 أسئلة</span>
          </button>

          <button
            type="button"
            disabled={loadingCards || !activeLesson}
            onClick={() => void handleOpenFlashcards()}
            className={`min-h-[56px] px-4 py-3 rounded-2xl rafiqi-btn-violet font-extrabold text-sm sm:text-base shadow-sm flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer ${classForState(
              cardsState
            )}`}
          >
            {cardsState === 'loading' || loadingCards ? (
              <Loader2 className="w-5 h-5 animate-spin shrink-0" />
            ) : cardsState === 'success' ? (
              <Check className="w-5 h-5 shrink-0" />
            ) : (
              <Layers className="w-5 h-5 text-[#FFC400] shrink-0" />
            )}
            <span className="whitespace-nowrap">
              {cardsState === 'loading' ? 'جارٍ...' : 'بطاقات مراجعة'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('study-plan')}
            className="min-h-[56px] px-4 py-3 rounded-2xl rafiqi-btn-primary font-extrabold text-sm sm:text-base shadow-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <CalendarDays className="w-5 h-5 text-[#FFC400] shrink-0" />
            <span className="whitespace-nowrap">خطة أسبوعية</span>
          </button>
        </div>
      </section>

      {flashcards && (
        <FlashcardsModal
          lessonTitle={activeLessonTitle || 'الدرس الحالي'}
          cards={flashcards}
          onClose={() => setFlashcards(null)}
        />
      )}
    </div>
  );
};
