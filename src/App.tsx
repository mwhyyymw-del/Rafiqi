import { useCallback, useEffect, useState } from 'react';
import { Loader2, Ban, MessageCircle } from 'lucide-react';
import {
  RAFIQI_LOGO_URL,
  WHATSAPP_URL,
} from './services/supabaseService';
import {
  fetchSiteSettings,
  fetchStudentBootstrap,
  setStudentAuthToken,
  type StudentAuthResponse,
} from './services/apiService';
import {
  clearAuthSession,
  readAuthSession,
  saveAuthSession,
  updateStoredUser,
  type StoredStudentUser,
} from './services/sessionStorage';
import type {
  AppView,
  Lesson,
  MyBot,
  PageId,
  QuizRecord,
  StudentDirectoryEntry,
  StudentFile,
  StudentMemoryData,
  StudentNotification,
  StudentProfile,
  StudyPlanRecord,
} from './types';
import { LandingPage } from './components/LandingPage';
import { AuthPage } from './components/AuthPage';
import { OwnerAuthPage } from './components/OwnerAuthPage';
import { OwnerDashboardPage } from './components/OwnerDashboardPage';
import { HeaderNav } from './components/HeaderNav';
import { StudentHomePage } from './components/StudentHomePage';
import { BotChatPage } from './components/BotChatPage';
import { LessonsPage } from './components/LessonsPage';
import { QuizPage } from './components/QuizPage';
import { StudyPlanPage } from './components/StudyPlanPage';
import { StudentSettingsPage } from './components/StudentSettingsPage';
import { LiveStudyPage } from './components/LiveStudyPage';
import { PodcastPage } from './components/PodcastPage';
import { OralExamPage } from './components/OralExamPage';
import { MindMapPage } from './components/MindMapPage';
import { ChallengePage } from './components/ChallengePage';
import { MemoryPage } from './components/MemoryPage';
import { AddLessonModal } from './components/AddLessonModal';
import { UploadFileModal } from './components/UploadFileModal';

export default function App() {
  const [initialSession] = useState(() => {
    const saved = readAuthSession();
    if (saved?.role === 'student' && saved.token) {
      setStudentAuthToken(saved.token);
    }
    return saved;
  });

  const initialStudentUser =
    initialSession?.role === 'student'
      ? (initialSession.user as Partial<StoredStudentUser>)
      : null;

  const initialOwnerToken =
    initialSession &&
    (initialSession.role === 'owner' || initialSession.role === 'deputy')
      ? initialSession.token
      : null;

  const [view, setView] = useState<AppView>(() => {
    if (initialSession?.role === 'student' && initialSession.token) {
      return 'student-app';
    }
    if (initialOwnerToken) {
      return 'owner-dashboard';
    }
    return 'landing';
  });
  const [studentAuthInitialMode, setStudentAuthInitialMode] = useState<
    'login' | 'signup'
  >('login');
  const [freeTrialDays, setFreeTrialDays] = useState<number>(7);

  // Student Session & Isolated State (persisted in localStorage until explicit logout)
  const [studentToken, setStudentToken] = useState<string | null>(() =>
    initialSession?.role === 'student' ? initialSession.token : null
  );
  const [currentPage, setCurrentPage] = useState<PageId>('home');
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);

  const [profile, setProfile] = useState<StudentProfile | null>(
    () => initialStudentUser?.profile || null
  );
  const [bot, setBot] = useState<MyBot | null>(
    () => initialStudentUser?.bot || null
  );
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [files, setFiles] = useState<StudentFile[]>([]);
  const [quizzes, setQuizzes] = useState<QuizRecord[]>([]);
  const [plans, setPlans] = useState<StudyPlanRecord[]>([]);
  const [studentMeta, setStudentMeta] = useState<StudentDirectoryEntry | null>(
    () => initialStudentUser?.student || null
  );
  const [studentNotifications, setStudentNotifications] = useState<
    StudentNotification[]
  >([]);
  const [studentMemory, setStudentMemory] = useState<StudentMemoryData | null>(
    null
  );
  const [quickReviewLessonId, setQuickReviewLessonId] = useState<string | null>(
    null
  );
  const [podcastAutoGen, setPodcastAutoGen] = useState(false);
  const [mindMapAutoGen, setMindMapAutoGen] = useState(false);
  const [suspendedError, setSuspendedError] = useState('');
  const [loadingUserData, setLoadingUserData] = useState<boolean>(
    () =>
      initialSession?.role === 'student' &&
      !(initialStudentUser?.profile && initialStudentUser?.bot)
  );

  const [showAddLesson, setShowAddLesson] = useState(false);
  const [showUploadFile, setShowUploadFile] = useState(false);

  // Owner / Deputy Session State (persisted in localStorage until explicit logout)
  const [ownerToken, setOwnerToken] = useState<string | null>(
    () => initialOwnerToken
  );

  const refreshSiteSettings = useCallback(() => {
    fetchSiteSettings().then((s) => setFreeTrialDays(s.freeTrialDays));
  }, []);

  useEffect(() => {
    refreshSiteSettings();
  }, [refreshSiteSettings]);

  const loadStudentBootstrapData = useCallback(async () => {
    try {
      const boot = await fetchStudentBootstrap();
      setProfile(boot.profile);
      setBot(boot.bot);
      setLessons(boot.lessons);
      setFiles(boot.files);
      setQuizzes(boot.quizzes);
      setPlans(boot.plans);
      setStudentMemory(boot.memory || null);
      setStudentMeta(boot.studentMeta);
      setStudentNotifications(boot.notifications);
      if (boot.lessons.length > 0) {
        setSelectedLessonId((prev) => prev || boot.lessons[0].id);
      }
      if (boot.studentMeta) {
        updateStoredUser({
          id: boot.studentMeta.id,
          username: boot.studentMeta.username,
          email: boot.studentMeta.email,
          student: boot.studentMeta,
          profile: boot.profile,
          bot: boot.bot,
        });
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'تعذر تحميل بيانات الطالب.';
      if (msg.includes('إيقاف')) {
        setSuspendedError(msg);
      }
    } finally {
      setLoadingUserData(false);
    }
  }, []);

  useEffect(() => {
    if (initialSession?.role === 'student' && initialSession.token) {
      setStudentAuthToken(initialSession.token);
      loadStudentBootstrapData();
    }
  }, [initialSession, loadStudentBootstrapData]);

  const clearStudentState = useCallback(() => {
    setStudentAuthToken(null);
    setStudentToken(null);
    setProfile(null);
    setBot(null);
    setLessons([]);
    setFiles([]);
    setQuizzes([]);
    setPlans([]);
    setStudentMeta(null);
    setStudentNotifications([]);
    setStudentMemory(null);
    setQuickReviewLessonId(null);
    setPodcastAutoGen(false);
    setMindMapAutoGen(false);
    setSuspendedError('');
    setSelectedLessonId(null);
    setCurrentPage('home');
  }, []);

  const handleStudentAuthenticated = useCallback(
    async (auth: StudentAuthResponse) => {
      saveAuthSession({
        user: {
          id: auth.student.id,
          username: auth.student.username,
          email: auth.student.email,
          student: auth.student,
          profile: auth.profile,
          bot: auth.bot,
        },
        role: 'student',
        token: auth.token,
      });
      setStudentAuthToken(auth.token);
      setStudentToken(auth.token);
      setStudentMeta(auth.student);
      setProfile(auth.profile);
      setBot(auth.bot);
      setSuspendedError('');
      setView('student-app');
      setLoadingUserData(false);
      await loadStudentBootstrapData();
    },
    [loadStudentBootstrapData]
  );

  const handleNavigate = (page: PageId, lessonId?: string) => {
    if (lessonId) {
      setSelectedLessonId(lessonId);
      if (page === 'podcast') {
        setPodcastAutoGen(true);
      } else if (page === 'mind-map') {
        setMindMapAutoGen(true);
      }
    }
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickReviewFromHome = (lessonId: string) => {
    setQuickReviewLessonId(lessonId);
    setCurrentPage('memory');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStudentSignOut = () => {
    clearAuthSession();
    clearStudentState();
    setView('landing');
    refreshSiteSettings();
  };

  const handleOwnerSignOut = () => {
    clearAuthSession();
    setOwnerToken(null);
    setView('landing');
    refreshSiteSettings();
  };

  const handleStudentProfileUpdated = useCallback(
    (updatedProfile: StudentProfile) => {
      setProfile(updatedProfile);
      const current = readAuthSession();
      if (current?.role === 'student') {
        const prevUser = current.user as StoredStudentUser;
        updateStoredUser({
          ...prevUser,
          profile: updatedProfile,
        });
      }
    },
    []
  );

  // 1. Landing Page (Default entry when no saved session)
  if (view === 'landing') {
    return (
      <LandingPage
        freeTrialDays={freeTrialDays}
        onOpenStudentAuth={(mode = 'login') => {
          if (studentToken) {
            setView('student-app');
          } else {
            setStudentAuthInitialMode(mode);
            setView('student-auth');
          }
        }}
        onOpenOwnerAuth={() => {
          if (ownerToken) {
            setView('owner-dashboard');
          } else {
            setView('owner-auth');
          }
        }}
      />
    );
  }

  // 2. Student Auth Page
  if (view === 'student-auth' && !studentToken) {
    return (
      <AuthPage
        initialMode={studentAuthInitialMode}
        onBackToLanding={() => {
          refreshSiteSettings();
          setView('landing');
        }}
        onAuthenticated={handleStudentAuthenticated}
      />
    );
  }

  // 3. Owner & Deputy Auth Page
  if (view === 'owner-auth' && !ownerToken) {
    return (
      <OwnerAuthPage
        onBackToLanding={() => {
          refreshSiteSettings();
          setView('landing');
        }}
        onAuthenticated={(auth) => {
          saveAuthSession({
            user: {
              username: auth.username,
              role: auth.role,
            },
            role: auth.role,
            token: auth.token,
          });
          setOwnerToken(auth.token);
          setView('owner-dashboard');
        }}
      />
    );
  }

  // 4. Owner & Deputy Dashboard
  if (view === 'owner-dashboard' && ownerToken) {
    return (
      <OwnerDashboardPage
        token={ownerToken}
        onTokenUpdated={(newTok, newUsername) => {
          setOwnerToken(newTok);
          saveAuthSession({
            user: {
              username: newUsername,
              role: 'owner',
            },
            role: 'owner',
            token: newTok,
          });
        }}
        onTrialDaysUpdated={setFreeTrialDays}
        onBackToLanding={() => {
          refreshSiteSettings();
          setView('landing');
        }}
        onSignOut={handleOwnerSignOut}
      />
    );
  }

  // 5. Suspended Student Gate
  if (suspendedError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="max-w-md w-full rafiqi-card p-8 text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
            <Ban className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-extrabold text-[#0F1B4C]">
            الحساب موقوف مؤقتاً
          </h1>
          <p className="text-base text-[#0F1B4C]/80 leading-relaxed">
            {suspendedError}
          </p>
          <div className="flex flex-col gap-3 pt-2">
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[52px] rounded-2xl bg-[#25D366] text-white font-extrabold flex items-center justify-center gap-2"
            >
              <MessageCircle className="w-5 h-5" />
              <span>تواصل عبر واتساب</span>
            </a>
            <button
              type="button"
              onClick={handleStudentSignOut}
              className="min-h-[48px] rounded-2xl bg-slate-100 text-[#0F1B4C] font-bold cursor-pointer"
            >
              تسجيل خروج
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 6. Authenticated Student App
  if (!studentToken || loadingUserData || !profile || !bot) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 gap-4">
        <img
          src={RAFIQI_LOGO_URL}
          alt="شعار رفيقي"
          referrerPolicy="no-referrer"
          className="w-20 h-20 rounded-3xl object-cover bg-white shadow-md"
        />
        <div className="flex items-center gap-2 text-[#0F1B4C] font-bold text-lg">
          <Loader2 className="w-5 h-5 animate-spin text-[#1E2BD6]" />
          <span>جاري تحميل دروسك وبياناتك الخاصة...</span>
        </div>
      </div>
    );
  }

  const studentUserId = profile.userId;

  return (
    <div className="min-h-screen flex flex-col">
      <HeaderNav
        currentPage={currentPage}
        onNavigate={(page) => handleNavigate(page)}
        onSignOut={handleStudentSignOut}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-6">
        {currentPage !== 'home' && (
          <div className="mb-4">
            <button
              type="button"
              onClick={() => handleNavigate('home')}
              className="min-h-[44px] px-5 rounded-xl bg-white hover:bg-[#E6F2FA] text-[#0F1B4C] border border-[#0F1B4C]/15 font-extrabold text-sm sm:text-base inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <span>← رجوع</span>
            </button>
          </div>
        )}

        {currentPage === 'home' && (
          <StudentHomePage
            profile={profile}
            bot={bot}
            lessons={lessons}
            files={files}
            notifications={studentNotifications}
            memory={studentMemory}
            onProfileUpdated={handleStudentProfileUpdated}
            onNavigate={handleNavigate}
            onQuickReview={handleQuickReviewFromHome}
            onOpenAddLesson={() => setShowAddLesson(true)}
            onOpenUploadFile={() => setShowUploadFile(true)}
          />
        )}

        {currentPage === 'chat' && (
          <BotChatPage
            userId={studentUserId}
            bot={bot}
            lessons={lessons}
            files={files}
            selectedLessonId={selectedLessonId}
            onSelectLesson={setSelectedLessonId}
            onNavigate={handleNavigate}
            onOpenAddLesson={() => setShowAddLesson(true)}
          />
        )}

        {currentPage === 'lessons' && (
          <LessonsPage
            userId={studentUserId}
            lessons={lessons}
            onLessonsChanged={setLessons}
            onNavigate={handleNavigate}
            onOpenAddLesson={() => setShowAddLesson(true)}
          />
        )}

        {currentPage === 'quiz' && (
          <QuizPage
            userId={studentUserId}
            lessons={lessons}
            files={files}
            quizzes={quizzes}
            selectedLessonId={selectedLessonId}
            onSelectLesson={setSelectedLessonId}
            onQuizSaved={(record) => setQuizzes((prev) => [record, ...prev])}
            onOpenAddLesson={() => setShowAddLesson(true)}
          />
        )}

        {currentPage === 'study-plan' && (
          <StudyPlanPage
            userId={studentUserId}
            lessons={lessons}
            quizzes={quizzes}
            plans={plans}
            onPlansChanged={setPlans}
            onOpenAddLesson={() => setShowAddLesson(true)}
          />
        )}

        {currentPage === 'live-study' && (
          <LiveStudyPage
            lessons={lessons}
            files={files}
            selectedLessonId={selectedLessonId}
            onSelectLesson={setSelectedLessonId}
            onOpenAddLesson={() => setShowAddLesson(true)}
            onMemoryUpdated={setStudentMemory}
          />
        )}

        {currentPage === 'podcast' && (
          <PodcastPage
            lessons={lessons}
            files={files}
            selectedLessonId={selectedLessonId}
            autoGenerate={podcastAutoGen}
            onAutoGenerateConsumed={() => setPodcastAutoGen(false)}
            onLessonsLoaded={setLessons}
            onSelectLesson={setSelectedLessonId}
            onGoToLessons={() => handleNavigate('lessons')}
            onOpenAddLesson={() => setShowAddLesson(true)}
          />
        )}

        {currentPage === 'oral-exam' && (
          <OralExamPage
            lessons={lessons}
            files={files}
            selectedLessonId={selectedLessonId}
            onSelectLesson={setSelectedLessonId}
            onOpenAddLesson={() => setShowAddLesson(true)}
            onMemoryUpdated={setStudentMemory}
          />
        )}

        {currentPage === 'mind-map' && (
          <MindMapPage
            lessons={lessons}
            files={files}
            selectedLessonId={selectedLessonId}
            autoGenerate={mindMapAutoGen}
            onAutoGenerateConsumed={() => setMindMapAutoGen(false)}
            onLessonsLoaded={setLessons}
            onSelectLesson={setSelectedLessonId}
            onGoToLessons={() => handleNavigate('lessons')}
            onOpenAddLesson={() => setShowAddLesson(true)}
          />
        )}

        {currentPage === 'challenge' && (
          <ChallengePage
            userId={studentUserId}
            studentName={profile.fullName}
            lessons={lessons}
          />
        )}

        {currentPage === 'memory' && (
          <MemoryPage
            lessons={lessons}
            memory={studentMemory}
            quickReviewLessonId={quickReviewLessonId}
            onQuickReviewConsumed={() => setQuickReviewLessonId(null)}
            onMemoryUpdated={setStudentMemory}
          />
        )}

        {currentPage === 'settings' && (
          <StudentSettingsPage
            profile={profile}
            studentMeta={studentMeta}
            notifications={studentNotifications}
          />
        )}
      </main>

      {showAddLesson && (
        <AddLessonModal
          userId={studentUserId}
          onClose={() => setShowAddLesson(false)}
          onLessonAdded={(lesson, openChat) => {
            setLessons((prev) => [lesson, ...prev]);
            setSelectedLessonId(lesson.id);
            setShowAddLesson(false);
            if (openChat) {
              handleNavigate('chat', lesson.id);
            }
          }}
        />
      )}

      {showUploadFile && (
        <UploadFileModal
          userId={studentUserId}
          lessons={lessons}
          onClose={() => setShowUploadFile(false)}
          onFileSaved={(file, createdLesson) => {
            setFiles((prev) => [file, ...prev]);
            if (createdLesson) {
              setLessons((prev) => [createdLesson, ...prev]);
              setSelectedLessonId(createdLesson.id);
              handleNavigate('chat', createdLesson.id);
            } else if (file.lessonId) {
              handleNavigate('chat', file.lessonId);
            }
            setShowUploadFile(false);
          }}
        />
      )}
    </div>
  );
}
