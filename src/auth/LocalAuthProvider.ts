import { openDB, type IDBPDatabase } from 'idb';
import {
  AuthError, assertValid, normalizeUsername, validatePassword,
  type AuthProvider, type Session,
} from './AuthProvider';

/** Device-local auth for development and tests (AUTH-4: PBKDF2-SHA256, random salt). */
interface UserRecord {
  username: string;
  userId: string;
  salt: string;
  hash: string;
  iterations: number;
}

const hex = (buf: ArrayBuffer | Uint8Array) =>
  [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (s: string) => new Uint8Array(s.match(/../g)!.map((h) => parseInt(h, 16)));

async function pbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    key,
    256,
  );
  return hex(bits);
}

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export class LocalAuthProvider implements AuthProvider {
  readonly dbName: string;
  readonly iterations: number;
  private dbp: Promise<IDBPDatabase>;
  private session: Session | null;

  constructor(opts: { dbName?: string; iterations?: number } = {}) {
    this.dbName = opts.dbName ?? 'todo-matrix-auth';
    this.iterations = opts.iterations ?? 210_000;
    this.dbp = openDB(this.dbName, 1, {
      upgrade(db) {
        db.createObjectStore('users', { keyPath: 'username' });
      },
    });
    const raw = globalThis.localStorage?.getItem(this.sessionKey);
    this.session = raw ? (JSON.parse(raw) as Session) : null;
  }

  private get sessionKey() {
    return `${this.dbName}:session`;
  }
  private setSession(s: Session | null) {
    this.session = s;
    if (s) localStorage.setItem(this.sessionKey, JSON.stringify(s));
    else localStorage.removeItem(this.sessionKey);
  }

  async ready() {
    await this.dbp;
  }
  current() {
    return this.session;
  }

  async signUp(username: string, password: string): Promise<Session> {
    assertValid(username, password);
    const name = normalizeUsername(username);
    const db = await this.dbp;
    if (await db.get('users', name)) throw new AuthError('username_taken');
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const rec: UserRecord = {
      username: name,
      userId: crypto.randomUUID(),
      salt: hex(salt),
      hash: await pbkdf2(password, salt, this.iterations),
      iterations: this.iterations,
    };
    await db.add('users', rec);
    const s = { userId: rec.userId, username: name };
    this.setSession(s);
    return s;
  }

  private async verify(name: string, password: string): Promise<UserRecord> {
    const rec = (await (await this.dbp).get('users', name)) as UserRecord | undefined;
    if (!rec) throw new AuthError('invalid_credentials');
    const h = await pbkdf2(password, unhex(rec.salt), rec.iterations);
    if (!timingSafeEqual(h, rec.hash)) throw new AuthError('invalid_credentials');
    return rec;
  }

  async logIn(username: string, password: string): Promise<Session> {
    const rec = await this.verify(normalizeUsername(username), password);
    const s = { userId: rec.userId, username: rec.username };
    this.setSession(s);
    return s;
  }

  async logOut() {
    this.setSession(null);
  }

  async changePassword(currentPassword: string, newPassword: string) {
    if (!this.session) throw new AuthError('invalid_credentials');
    const rec = await this.verify(this.session.username, currentPassword);
    const e = validatePassword(newPassword);
    if (e) throw new AuthError(e);
    const salt = crypto.getRandomValues(new Uint8Array(16));
    await (await this.dbp).put('users', {
      ...rec,
      salt: hex(salt),
      hash: await pbkdf2(newPassword, salt, this.iterations),
      iterations: this.iterations,
    });
  }

  async findUserId(username: string) {
    const rec = (await (await this.dbp).get('users', normalizeUsername(username))) as UserRecord | undefined;
    return rec?.userId ?? null;
  }

  async usernames(ids: string[]) {
    const all = (await (await this.dbp).getAll('users')) as UserRecord[];
    const out: Record<string, string> = {};
    for (const r of all) if (ids.includes(r.userId)) out[r.userId] = r.username;
    return out;
  }

  /** Test helper: raw stored records. */
  async dumpForTest() {
    return (await this.dbp).getAll('users');
  }
}
