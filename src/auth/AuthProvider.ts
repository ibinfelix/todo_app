export interface Session {
  userId: string;
  username: string;
}

export type AuthErrorCode =
  | 'username_invalid'
  | 'password_too_short'
  | 'username_taken'
  | 'invalid_credentials'
  | 'network';

export class AuthError extends Error {
  constructor(public code: AuthErrorCode) {
    super(code);
  }
}

export interface AuthProvider {
  ready(): Promise<void>;
  current(): Session | null;
  signUp(username: string, password: string): Promise<Session>;
  logIn(username: string, password: string): Promise<Session>;
  logOut(): Promise<void>;
  changePassword(currentPassword: string, newPassword: string): Promise<void>;
  /** Resolve usernames <-> ids (used by sharing, SHR-1). */
  findUserId(username: string): Promise<string | null>;
  usernames(ids: string[]): Promise<Record<string, string>>;
}

const USERNAME_RE = /^[a-z0-9_.-]{3,24}$/;

export const normalizeUsername = (u: string) => u.trim().toLowerCase();

export function validateUsername(u: string): AuthErrorCode | null {
  return USERNAME_RE.test(normalizeUsername(u)) ? null : 'username_invalid';
}
export function validatePassword(p: string): AuthErrorCode | null {
  return p.length >= 8 ? null : 'password_too_short';
}
export function assertValid(username: string, password: string) {
  const e = validateUsername(username) ?? validatePassword(password);
  if (e) throw new AuthError(e);
}
