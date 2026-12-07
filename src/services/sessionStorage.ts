import type {
  MyBot,
  StudentDirectoryEntry,
  StudentProfile,
} from '../types';

export type SessionRole = 'student' | 'owner' | 'deputy';

export interface StoredStudentUser {
  id: string;
  username: string;
  email: string;
  student: StudentDirectoryEntry;
  profile: StudentProfile;
  bot: MyBot;
}

export interface StoredAdminUser {
  username: string;
  role: 'owner' | 'deputy';
}

export interface SavedAuthSession {
  user: StoredStudentUser | StoredAdminUser;
  role: SessionRole;
  token: string;
}

const KEY_USER = 'user';
const KEY_ROLE = 'role';
const KEY_TOKEN = 'token';
const KEY_BUNDLE = 'rafiqi_auth_session';

function isValidRole(value: unknown): value is SessionRole {
  return value === 'student' || value === 'owner' || value === 'deputy';
}

export function saveAuthSession(session: SavedAuthSession): void {
  try {
    window.localStorage.setItem(KEY_USER, JSON.stringify(session.user));
    window.localStorage.setItem(KEY_ROLE, session.role);
    window.localStorage.setItem(KEY_TOKEN, session.token);
    window.localStorage.setItem(KEY_BUNDLE, JSON.stringify(session));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function updateStoredUser(
  user: StoredStudentUser | StoredAdminUser
): void {
  try {
    const current = readAuthSession();
    if (!current) return;
    saveAuthSession({
      ...current,
      user,
    });
  } catch {
    // Ignore storage errors
  }
}

export function readAuthSession(): SavedAuthSession | null {
  try {
    const rawToken = window.localStorage.getItem(KEY_TOKEN);
    const rawRole = window.localStorage.getItem(KEY_ROLE);
    const rawUser = window.localStorage.getItem(KEY_USER);

    if (rawToken && isValidRole(rawRole) && rawUser) {
      const parsedUser = JSON.parse(rawUser) as
        | StoredStudentUser
        | StoredAdminUser;
      if (parsedUser && typeof parsedUser === 'object') {
        return {
          user: parsedUser,
          role: rawRole,
          token: rawToken,
        };
      }
    }

    const rawBundle = window.localStorage.getItem(KEY_BUNDLE);
    if (rawBundle) {
      const parsed = JSON.parse(rawBundle) as Partial<SavedAuthSession>;
      if (
        parsed &&
        typeof parsed.token === 'string' &&
        parsed.token.length > 0 &&
        isValidRole(parsed.role) &&
        parsed.user &&
        typeof parsed.user === 'object'
      ) {
        return {
          user: parsed.user,
          role: parsed.role,
          token: parsed.token,
        };
      }
    }
  } catch {
    // Ignore corrupted storage without clearing automatically
  }
  return null;
}

export function clearAuthSession(): void {
  try {
    window.localStorage.removeItem(KEY_USER);
    window.localStorage.removeItem(KEY_ROLE);
    window.localStorage.removeItem(KEY_TOKEN);
    window.localStorage.removeItem(KEY_BUNDLE);
  } catch {
    // Ignore storage errors
  }
}
