import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { useAccount } from './account';
import { ApiError } from './api';
import { history } from './history';
import { mergeScans, queue, type Outbox } from './outbox';
import type { Scan } from './types';

const KEY = 'glimpse:v1';
const API_KEY = 'glimpse_api_key';
const MAX_SCANS = 20;

// The API key lives in the Keychain / Android Keystore. The web preview keeps it in local storage.
const secure = {
  get: (k: string) => (Platform.OS === 'web' ? AsyncStorage.getItem(k) : SecureStore.getItemAsync(k)),
  set: (k: string, v: string) => (Platform.OS === 'web' ? AsyncStorage.setItem(k, v) : SecureStore.setItemAsync(k, v)),
  del: (k: string) => (Platform.OS === 'web' ? AsyncStorage.removeItem(k) : SecureStore.deleteItemAsync(k)),
};

type Img = { base64: string; mediaType: 'image/jpeg' | 'image/png' };
/** local: signed out, history on this phone. offline: signed in but the server can't be reached. */
export type HistorySync = 'local' | 'synced' | 'syncing' | 'pending' | 'offline';

type Store = {
  ready: boolean;
  apiKey: string;
  saveApiKey: (k: string) => Promise<void>;
  /** The newest scans, kept on the phone (and, signed in, saved to the account). */
  scans: Scan[];
  addScan: (s: Scan, fullImage?: Img) => void;
  addFollowUp: (id: string, q: string, a: string) => void;
  removeScan: (id: string) => void;
  /** A scan from the phone, or one opened from the saved history. */
  findScan: (id: string) => Scan | undefined;
  /** Keeps a scan opened from the saved history at hand for the result screen. */
  cacheScan: (s: Scan) => void;
  /** Full-size image bytes for follow-up questions (kept in memory for this session). */
  imageFor: (id: string) => Img | undefined;
  rememberImage: (id: string, img: Img) => void;
  sync: { status: HistorySync; pending: number };
  syncNow: () => Promise<void>;
  /** Signs out and clears the account's scans from this phone. */
  signOut: () => Promise<void>;
};

const Ctx = createContext<Store | null>(null);

export function GlimpseProvider({ children }: { children: ReactNode }) {
  const account = useAccount();
  const session = account.session;
  const [ready, setReady] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [scans, setScans] = useState<Scan[]>([]);
  const [outbox, setOutbox] = useState<Outbox>([]);
  const [owner, setOwner] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const [viewed, setViewed] = useState<Record<string, Scan>>({});
  const images = useRef(new Map<string, Img>());
  const state = useRef({ scans, outbox, owner, busy: false });
  useEffect(() => {
    state.current = { ...state.current, scans, outbox, owner };
  }, [scans, outbox, owner]);

  useEffect(() => {
    (async () => {
      try {
        const [raw, key] = await Promise.all([AsyncStorage.getItem(KEY), secure.get(API_KEY)]);
        if (raw) {
          const saved = JSON.parse(raw) as { scans?: Scan[]; outbox?: Outbox; owner?: number | null };
          setScans(saved.scans || []);
          setOutbox(saved.outbox || []);
          setOwner(saved.owner ?? null);
        }
        if (key) setApiKey(key);
      } catch {
        /* fresh start */
      }
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(KEY, JSON.stringify({ scans, outbox, owner })).catch(() => {});
  }, [ready, scans, outbox, owner]);

  // ---- saved history: upload the outbox, and on first sign-in bring the account's scans down ----
  const syncNow = useCallback(async () => {
    const s = account.session;
    if (!s || state.current.busy) return;
    state.current.busy = true;
    setBusy(true);
    try {
      let box = state.current.outbox;
      if (state.current.owner !== s.user.id) {
        // First sign-in on this phone: a member's phone history joins the account; a new demo starts clean.
        const mine = state.current.owner === null && s.user.role !== 'demo';
        box = mine ? state.current.scans.reduce<Outbox>((b, scan) => queue(b, { kind: 'save', scan }), box) : [];
        if (!mine) setScans([]);
        setOutbox(box);
        setOwner(s.user.id);
        state.current.owner = s.user.id;
      }
      for (const item of box) {
        try {
          if (item.kind === 'save') await history.save(s.token, item.scan);
          else await history.remove(s.token, item.id);
        } catch (err) {
          // A scan the server can't take (for example a broken result) is dropped; anything else waits.
          if (!(err instanceof ApiError) || err.unreachable || err.status === 401 || err.status === 429) throw err;
        }
        setOutbox((cur) => cur.filter((x) => x !== item));
      }
      const page = await history.list(s.token);
      setScans((cur) => mergeScans(page.scans, cur, state.current.outbox, MAX_SCANS));
      setOffline(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) account.expire();
      else setOffline(true);
    } finally {
      state.current.busy = false;
      setBusy(false);
    }
  }, [account]);

  useEffect(() => {
    if (!ready || !session) return;
    const t = setTimeout(syncNow, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, session?.token]);
  useEffect(() => {
    if (!ready || !session || !outbox.length) return;
    const t = setTimeout(syncNow, 600);
    const retry = setInterval(syncNow, 30000);
    return () => {
      clearTimeout(t);
      clearInterval(retry);
    };
  }, [ready, session, outbox.length, syncNow]);

  const saveApiKey = useCallback(async (k: string) => {
    const v = k.trim();
    if (v) await secure.set(API_KEY, v);
    else await secure.del(API_KEY);
    setApiKey(v);
  }, []);

  const signedIn = Boolean(session);

  const addScan = useCallback(
    (s: Scan, full?: Img) => {
      if (full) images.current.set(s.id, full);
      setScans((l) => [s, ...l].slice(0, MAX_SCANS));
      if (signedIn) setOutbox((b) => queue(b, { kind: 'save', scan: s }));
    },
    [signedIn],
  );

  const addFollowUp = useCallback(
    (id: string, q: string, a: string) => {
      const add = (s: Scan) => ({ ...s, followUps: [...s.followUps, { q, a }] });
      const current = state.current.scans.find((s) => s.id === id) ?? viewed[id];
      setScans((l) => l.map((s) => (s.id === id ? add(s) : s)));
      setViewed((v) => (v[id] ? { ...v, [id]: add(v[id]) } : v));
      if (signedIn && current) setOutbox((b) => queue(b, { kind: 'save', scan: add(current) }));
    },
    [signedIn, viewed],
  );

  const removeScan = useCallback(
    (id: string) => {
      images.current.delete(id);
      setScans((l) => l.filter((s) => s.id !== id));
      setViewed((v) => {
        const { [id]: _gone, ...rest } = v;
        return rest;
      });
      if (signedIn) setOutbox((b) => queue(b, { kind: 'delete', id }));
    },
    [signedIn],
  );

  const findScan = useCallback((id: string) => scans.find((s) => s.id === id) ?? viewed[id], [scans, viewed]);
  const cacheScan = useCallback((s: Scan) => setViewed((v) => ({ ...v, [s.id]: s })), []);
  const imageFor = useCallback((id: string) => images.current.get(id), []);
  const rememberImage = useCallback((id: string, img: Img) => {
    images.current.set(id, img);
  }, []);

  const signOut = useCallback(async () => {
    await account.signOut();
    setScans([]);
    setOutbox([]);
    setOwner(null);
    setViewed({});
    setOffline(false);
  }, [account]);

  const status: HistorySync = !session
    ? 'local'
    : busy
      ? 'syncing'
      : offline
        ? 'offline'
        : outbox.length
          ? 'pending'
          : 'synced';
  const sync = useMemo(() => ({ status, pending: outbox.length }), [status, outbox.length]);

  const value = useMemo(
    () => ({
      ready: ready && account.ready,
      apiKey,
      saveApiKey,
      scans,
      addScan,
      addFollowUp,
      removeScan,
      findScan,
      cacheScan,
      imageFor,
      rememberImage,
      sync,
      syncNow,
      signOut,
    }),
    [
      ready,
      account.ready,
      apiKey,
      saveApiKey,
      scans,
      addScan,
      addFollowUp,
      removeScan,
      findScan,
      cacheScan,
      imageFor,
      rememberImage,
      sync,
      syncNow,
      signOut,
    ],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useGlimpse() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useGlimpse outside provider');
  return v;
}
