import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError } from './api';

/**
 * The signed-in account. The session token is kept on the device and sent as
 * `Authorization: Bearer`; the server stores only its hash. Signed out, Glimpse
 * still works fully, with history kept on the phone.
 */
export type Role = 'member' | 'admin' | 'demo';
export type User = { id: number; email: string; name: string; role: Role };
export type Session = { token: string; user: User; expiresAt: string };

const KEY = 'glimpse:session:v1';

export type Account = {
  ready: boolean;
  session: Session | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, name: string) => Promise<void>;
  tryDemo: () => Promise<void>;
  /** Ends the session on the server (when reachable) and on this device. */
  signOut: () => Promise<void>;
  /** The server said the session is over: forget it here. */
  expire: () => void;
};

const signedOut: Account = {
  ready: true,
  session: null,
  signIn: async () => {},
  signUp: async () => {},
  tryDemo: async () => {},
  signOut: async () => {},
  expire: () => {},
};

// Without a provider (tests, or a screen rendered alone) the app behaves as signed out.
const Ctx = createContext<Account>(signedOut);

/** Basic checks before a request, with the same wording as the server. */
export function checkFields(email: string, password: string, signingUp: boolean): string | null {
  const e = email.trim();
  if (!e) return 'Enter your email address.';
  if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(e)) return 'That email address does not look right.';
  if (!password) return 'Enter your password.';
  if (signingUp && password.length < 8) return 'Use at least 8 characters for the password.';
  return null;
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!raw) return;
        const s = JSON.parse(raw) as Session;
        if (s?.token && new Date(s.expiresAt).getTime() > Date.now()) setSession(s);
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  const keep = useCallback(async (s: Session | null) => {
    setSession(s);
    if (s) await AsyncStorage.setItem(KEY, JSON.stringify(s));
    else await AsyncStorage.removeItem(KEY);
  }, []);

  // Refresh the role and name once per launch; a dead token signs out quietly.
  useEffect(() => {
    if (!ready || !session) return;
    api<{ user: User }>('/api/auth', { token: session.token })
      .then(({ user }) => {
        if (JSON.stringify(user) !== JSON.stringify(session.user)) keep({ ...session, user });
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) keep(null);
      });
    // only on launch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      await keep(await api<Session>('/api/auth', { method: 'POST', body: { action: 'signin', email, password } }));
    },
    [keep],
  );
  const signUp = useCallback(
    async (email: string, password: string, name: string) => {
      await keep(
        await api<Session>('/api/auth', { method: 'POST', body: { action: 'signup', email, password, name } }),
      );
    },
    [keep],
  );
  const tryDemo = useCallback(async () => {
    await keep(await api<Session>('/api/auth', { method: 'POST', body: { action: 'demo' } }));
  }, [keep]);
  const signOut = useCallback(async () => {
    const token = session?.token;
    await keep(null);
    if (token) await api('/api/auth', { method: 'POST', token, body: { action: 'signout' } }).catch(() => {});
  }, [keep, session]);
  const expire = useCallback(() => {
    keep(null).catch(() => {});
  }, [keep]);

  const value = useMemo(
    () => ({ ready, session, signIn, signUp, tryDemo, signOut, expire }),
    [ready, session, signIn, signUp, tryDemo, signOut, expire],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAccount = () => useContext(Ctx);
