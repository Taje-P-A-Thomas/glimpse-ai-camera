import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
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

type Store = {
  ready: boolean;
  apiKey: string;
  saveApiKey: (k: string) => Promise<void>;
  scans: Scan[];
  addScan: (s: Scan, fullImage?: { base64: string; mediaType: 'image/jpeg' | 'image/png' }) => void;
  addFollowUp: (id: string, q: string, a: string) => void;
  removeScan: (id: string) => void;
  /** Full-size image bytes for follow-up questions (kept in memory for this session). */
  imageFor: (id: string) => { base64: string; mediaType: 'image/jpeg' | 'image/png' } | undefined;
  rememberImage: (id: string, img: { base64: string; mediaType: 'image/jpeg' | 'image/png' }) => void;
};

const Ctx = createContext<Store | null>(null);

export function GlimpseProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [scans, setScans] = useState<Scan[]>([]);
  const images = useRef(new Map<string, { base64: string; mediaType: 'image/jpeg' | 'image/png' }>());

  useEffect(() => {
    (async () => {
      try {
        const [raw, key] = await Promise.all([AsyncStorage.getItem(KEY), secure.get(API_KEY)]);
        if (raw) setScans(JSON.parse(raw).scans || []);
        if (key) setApiKey(key);
      } catch {
        /* fresh start */
      }
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(KEY, JSON.stringify({ scans })).catch(() => {});
  }, [ready, scans]);

  const saveApiKey = useCallback(async (k: string) => {
    const v = k.trim();
    if (v) await secure.set(API_KEY, v);
    else await secure.del(API_KEY);
    setApiKey(v);
  }, []);

  const addScan = useCallback((s: Scan, full?: { base64: string; mediaType: 'image/jpeg' | 'image/png' }) => {
    if (full) images.current.set(s.id, full);
    setScans((l) => [s, ...l].slice(0, MAX_SCANS));
  }, []);

  const addFollowUp = useCallback((id: string, q: string, a: string) => {
    setScans((l) => l.map((s) => (s.id === id ? { ...s, followUps: [...s.followUps, { q, a }] } : s)));
  }, []);

  const removeScan = useCallback((id: string) => {
    images.current.delete(id);
    setScans((l) => l.filter((s) => s.id !== id));
  }, []);

  const imageFor = useCallback((id: string) => images.current.get(id), []);
  const rememberImage = useCallback((id: string, img: { base64: string; mediaType: 'image/jpeg' | 'image/png' }) => {
    images.current.set(id, img);
  }, []);

  const value = useMemo(
    () => ({ ready, apiKey, saveApiKey, scans, addScan, addFollowUp, removeScan, imageFor, rememberImage }),
    [ready, apiKey, saveApiKey, scans, addScan, addFollowUp, removeScan, imageFor, rememberImage],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useGlimpse() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useGlimpse outside provider');
  return v;
}
