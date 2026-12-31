import type { SupabaseClient } from '@supabase/supabase-js';
import {
  AuthError, assertValid, normalizeUsername, validatePassword,
  type AuthProvider, type Session,
} from './AuthProvider';

/** Internal placeholder address: never shown, never emailed ("Confirm email" is off). */
export const PLACEHOLDER_DOMAIN = 'users.todo-matrix.invalid';
export const usernameToEmail = (u: string) => `${normalizeUsername(u)}@${PLACEHOLDER_DOMAIN}`;

const isNetwork = (e: { message?: string; status?: number } | null) =>
  !!e && (e.status === 0 || /fetch|network/i.test(e.message ?? ''));

export class SupabaseAuthProvider implements AuthProvider {
  private session: Session | null = null;

  constructor(private sb: SupabaseClient) {}

  private toSession(user: { id: string; user_metadata?: Record<string, unknown> } | null | undefined): Session | null {
    if (!user) return null;
    return { userId: user.id, username: String(user.user_metadata?.username ?? '') };
  }

  async ready() {
    const { data } = await this.sb.auth.getSession();
    this.session = this.toSession(data.session?.user);
  }
  current() {
    return this.session;
  }

  async signUp(username: string, password: string): Promise<Session> {
    assertValid(username, password);
    const name = normalizeUsername(username);
    const { data, error } = await this.sb.auth.signUp({
      email: usernameToEmail(name),
      password,
      options: { data: { username: name } },
    });
    if (error) {
      if (isNetwork(error)) throw new AuthError('network');
      if (/already|registered|exists/i.test(error.message)) throw new AuthError('username_taken');
      throw new AuthError('username_invalid');
    }
    // With email confirmation off, sign-up returns a session directly.
    if (!data.session) throw new AuthError('network');
    this.session = this.toSession(data.user);
    return this.session!;
  }

  async logIn(username: string, password: string): Promise<Session> {
    const { data, error } = await this.sb.auth.signInWithPassword({ email: usernameToEmail(username), password });
    if (error) throw new AuthError(isNetwork(error) ? 'network' : 'invalid_credentials');
    this.session = this.toSession(data.user);
    return this.session!;
  }

  async logOut() {
    await this.sb.auth.signOut();
    this.session = null;
  }

  async changePassword(currentPassword: string, newPassword: string) {
    if (!this.session) throw new AuthError('invalid_credentials');
    const v = validatePassword(newPassword);
    if (v) throw new AuthError(v);
    const check = await this.sb.auth.signInWithPassword({ email: usernameToEmail(this.session.username), password: currentPassword });
    if (check.error) throw new AuthError(isNetwork(check.error) ? 'network' : 'invalid_credentials');
    const { error } = await this.sb.auth.updateUser({ password: newPassword });
    if (error) throw new AuthError(isNetwork(error) ? 'network' : 'invalid_credentials');
  }

  async findUserId(username: string) {
    const { data } = await this.sb.from('profiles').select('id').eq('username', normalizeUsername(username)).maybeSingle();
    return (data?.id as string | undefined) ?? null;
  }

  async usernames(ids: string[]) {
    if (!ids.length) return {};
    const { data } = await this.sb.from('profiles').select('id, username').in('id', ids);
    return Object.fromEntries((data ?? []).map((r) => [r.id as string, r.username as string]));
  }
}
