export interface SolveTime {
  ms: number;
  moves: number;
  scramble: string;
  /** Epoch milliseconds. */
  date: number;
}

/**
 * Everything the app keeps between visits. Async so a server-backed
 * implementation can replace the localStorage one without touching callers.
 */
export interface Storage {
  getTimes(): Promise<SolveTime[]>;
  saveTime(time: SolveTime): Promise<void>;
  /** Ids of completed lessons. */
  getLessonProgress(): Promise<string[]>;
  setLessonDone(id: string): Promise<void>;
}

const KEYS = { times: 'cube.times.v1', lessons: 'cube.lessons.v1' };
const MAX_TIMES = 100;

type KeyValue = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

function read<T>(kv: KeyValue, key: string, fallback: T): T {
  try {
    const raw = kv.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function createLocalStorage(custom?: KeyValue): Storage {
  // Resolved lazily so importing this module never touches `window`.
  const kvs = () => custom ?? window.localStorage;
  return {
    async getTimes() {
      return read<SolveTime[]>(kvs(), KEYS.times, []);
    },
    async saveTime(time) {
      const times = [time, ...read<SolveTime[]>(kvs(), KEYS.times, [])].slice(0, MAX_TIMES);
      kvs().setItem(KEYS.times, JSON.stringify(times));
    },
    async getLessonProgress() {
      return read<string[]>(kvs(), KEYS.lessons, []);
    },
    async setLessonDone(id) {
      const done = new Set(read<string[]>(kvs(), KEYS.lessons, []));
      done.add(id);
      kvs().setItem(KEYS.lessons, JSON.stringify([...done]));
    },
  };
}

export const storage: Storage = createLocalStorage();
