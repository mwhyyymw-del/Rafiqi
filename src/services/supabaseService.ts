import {
  apiCreateLesson,
  apiUpdateLesson,
  apiDeleteLesson,
  apiFetchChats,
  apiSaveChat,
  apiSaveFile,
  apiSaveQuiz,
  apiSaveStudyPlan,
  apiUpdateProfile,
  apiUpdateStudyPlan,
} from './apiService';
import type {
  ChatMessage,
  Lesson,
  QuizQuestion,
  QuizRecord,
  StudentFile,
  StudentMemoryData,
  StudyPlanDay,
  StudyPlanRecord,
} from '../types';

export const DEFAULT_AVATAR_URL =
  '/src/assets/images/student_avatar_default_1796600283256.jpg';
export const RAFIQI_LOGO_URL =
  '/assets/aistudio/IMG-20261207-WA7040_0eccb53d.jpg';
export const WHATSAPP_NUMBER = '967775886197';
export const WHATSAPP_URL = 'https://wa.me/967775886197';

export async function updateStudentProfile(
  _userId: string,
  updates: { fullName?: string; avatarUrl?: string }
): Promise<void> {
  await apiUpdateProfile(updates);
}

export async function createLesson(
  _userId: string,
  input: {
    title: string;
    subject: string;
    videoUrl: string;
    platform: string;
    author?: string;
    summary: string;
    content: string;
    publishedAt?: string;
  }
): Promise<Lesson> {
  const { lesson } = await apiCreateLesson(input);
  return lesson;
}

export async function updateLesson(
  _userId: string,
  lessonId: string,
  input: {
    title: string;
    subject: string;
  }
): Promise<{ lesson: Lesson; memory: StudentMemoryData }> {
  return apiUpdateLesson(lessonId, input);
}

export async function deleteLesson(
  _userId: string,
  lessonId: string
): Promise<{ ok: boolean; memory?: StudentMemoryData }> {
  return apiDeleteLesson(lessonId);
}

export async function saveStudentFile(
  _userId: string,
  input: {
    lessonId?: string | null;
    fileName: string;
    fileType: string;
    summary: string;
    extractedText: string;
    previewDataUrl?: string;
  }
): Promise<StudentFile> {
  const { file } = await apiSaveFile(input);
  return file;
}

export async function fetchChats(
  _userId: string,
  lessonId?: string | null
): Promise<ChatMessage[]> {
  const { chats } = await apiFetchChats(lessonId);
  return chats;
}

export async function saveChatMessage(
  _userId: string,
  input: {
    lessonId?: string | null;
    role: 'user' | 'assistant';
    content: string;
    mode: 'text' | 'voice';
  }
): Promise<ChatMessage> {
  const { chat } = await apiSaveChat(input);
  return chat;
}

export async function saveQuizResult(
  _userId: string,
  input: {
    lessonId?: string | null;
    lessonTitle: string;
    score: number;
    totalQuestions: number;
    questions: QuizQuestion[];
  }
): Promise<QuizRecord> {
  const { quiz } = await apiSaveQuiz(input);
  return quiz;
}

export async function saveStudyPlan(
  _userId: string,
  input: { summaryNote: string; days: StudyPlanDay[] }
): Promise<StudyPlanRecord> {
  const { plan } = await apiSaveStudyPlan(input);
  return plan;
}

export async function updateStudyPlanDays(
  _userId: string,
  planId: string,
  summaryNote: string,
  days: StudyPlanDay[]
): Promise<void> {
  await apiUpdateStudyPlan(planId, summaryNote, days);
}
