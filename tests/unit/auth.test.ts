import { describe, it, expect, beforeEach } from 'vitest';
import { LocalAuthProvider } from '../../src/auth/LocalAuthProvider';
import { validateUsername, validatePassword } from '../../src/auth/AuthProvider';

let n = 0;
const fresh = () => new LocalAuthProvider({ dbName: `auth-test-${n++}`, iterations: 1000 });

describe('[AUTH-1] username + password sign-up, no email', () => {
  it('validates username format and password length', () => {
    expect(validateUsername('ab')).toBe('username_invalid');
    expect(validateUsername('Ana_01')).toBeNull();
    expect(validateUsername('bad name')).toBe('username_invalid');
    expect(validatePassword('short')).toBe('password_too_short');
    expect(validatePassword('longenough')).toBeNull();
  });
  it('signs up and returns a session with lowercase username', async () => {
    const auth = fresh();
    const s = await auth.signUp('Ana_01', 'longenough');
    expect(s.username).toBe('ana_01');
    expect(auth.current()?.userId).toBe(s.userId);
  });
});

describe('[AUTH-2] usernames are unique, case-insensitive', () => {
  it('rejects a taken username in another case', async () => {
    const auth = fresh();
    await auth.signUp('ana', 'longenough');
    await expect(auth.signUp('ANA', 'otherpassword')).rejects.toThrow('username_taken');
  });
});

describe('[AUTH-3] log in and log out', () => {
  let auth: LocalAuthProvider;
  beforeEach(async () => { auth = fresh(); await auth.signUp('bob', 'longenough'); await auth.logOut(); });
  it('logs in with correct credentials, generic error otherwise', async () => {
    expect(auth.current()).toBeNull();
    await expect(auth.logIn('bob', 'wrongpassword')).rejects.toThrow('invalid_credentials');
    await expect(auth.logIn('nobody', 'longenough')).rejects.toThrow('invalid_credentials');
    const s = await auth.logIn('BOB', 'longenough');
    expect(s.username).toBe('bob');
    await auth.logOut();
    expect(auth.current()).toBeNull();
  });
  it('restores the session until logout', async () => {
    await auth.logIn('bob', 'longenough');
    const again = new LocalAuthProvider({ dbName: auth.dbName, iterations: 1000 });
    await again.ready();
    expect(again.current()?.username).toBe('bob');
  });
});

describe('[AUTH-4] passwords never stored in plain text', () => {
  it('stores only a salted PBKDF2 hash', async () => {
    const auth = fresh();
    await auth.signUp('carol', 'supersecret1');
    const raw = JSON.stringify(await auth.dumpForTest());
    expect(raw).not.toContain('supersecret1');
    expect(raw).toMatch(/"salt":"[0-9a-f]{32}"/);
  });
  it('production default uses >= 210000 iterations', () => {
    expect(new LocalAuthProvider().iterations).toBeGreaterThanOrEqual(210000);
  });
});

describe('[AUTH-5] change password', () => {
  it('requires current password; old fails afterwards', async () => {
    const auth = fresh();
    await auth.signUp('dan', 'oldpassword');
    await expect(auth.changePassword('nope-nope', 'newpassword')).rejects.toThrow('invalid_credentials');
    await auth.changePassword('oldpassword', 'newpassword');
    await auth.logOut();
    await expect(auth.logIn('dan', 'oldpassword')).rejects.toThrow('invalid_credentials');
    await expect(auth.logIn('dan', 'newpassword')).resolves.toBeTruthy();
  });
});
