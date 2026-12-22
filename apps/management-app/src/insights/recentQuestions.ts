import { File, Paths } from 'expo-file-system';
import { useEffect, useSyncExternalStore } from 'react';

/**
 * Recent questions on the Ask screen, kept on this phone after the app closes.
 * Only the question text is saved (never the answers or figures), per account,
 * newest first, and deleted on sign-out.
 */
type Owner = { userId: string; organizationId: string };
const ownerKey = (o: Owner) => `${o.userId}@${o.organizationId}`;
const FILE = 'recent-questions.json';
export const MAX_RECENT = 10;

function file() {
  return new File(Paths.document, FILE);
}

function readAll(): Record<string, string[]> {
  try {
    const f = file();
    if (!f.exists) return {};
    const v = JSON.parse(f.textSync()) as unknown;
    if (!v || typeof v !== 'object') return {};
    const out: Record<string, string[]> = {};
    for (const [k, list] of Object.entries(v as Record<string, unknown>)) {
      if (Array.isArray(list)) out[k] = list.filter((q): q is string => typeof q === 'string').slice(0, MAX_RECENT);
    }
    return out;
  } catch {
    return {};
  }
}

async function writeAll(all: Record<string, string[]>) {
  try {
    const f = file();
    if (!Object.keys(all).length) {
      if (f.exists) f.delete();
      return;
    }
    if (!f.exists) f.create();
    await f.write(JSON.stringify(all));
  } catch {
    // Not saved: the list still shows until the app closes.
  }
}

/** The same question asked again moves to the top instead of appearing twice. */
export function addToRecent(list: readonly string[], question: string): string[] {
  const q = question.trim().replace(/\s+/g, ' ');
  if (!q) return [...list];
  const key = q.toLowerCase();
  return [q, ...list.filter((x) => x.toLowerCase() !== key)].slice(0, MAX_RECENT);
}

// One shared copy in memory, for the signed-in account.
let current: { owner: string; list: string[] } = { owner: '', list: [] };
const listeners = new Set<() => void>();
const set = (owner: string, list: string[]) => {
  current = { owner, list };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const recentQuestions = {
  add(owner: Owner, question: string) {
    const key = ownerKey(owner);
    const base = current.owner === key ? current.list : readAll()[key] ?? [];
    const list = addToRecent(base, question);
    set(key, list);
    const all = readAll();
    all[key] = list;
    void writeAll(all);
  },
  clear(owner: Owner) {
    const key = ownerKey(owner);
    set(key, []);
    const all = readAll();
    delete all[key];
    void writeAll(all);
  },
  /** Sign-out: forget every account's questions on this phone. */
  async clearAll() {
    set('', []);
    await writeAll({});
  },
};

/** Recent questions for this account, newest first. */
export function useRecentQuestions(owner: Owner | null): string[] {
  const snap = useSyncExternalStore(subscribe, () => current);
  const key = owner ? ownerKey(owner) : '';
  useEffect(() => {
    if (key && current.owner !== key) set(key, readAll()[key] ?? []);
  }, [key]);
  return key && snap.owner === key ? snap.list : [];
}
