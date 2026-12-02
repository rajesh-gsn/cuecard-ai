import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

/** Minimal document store the billing code needs; backed by memory, a JSON file or Firestore. */
export interface DocStore {
  get<T>(collection: string, id: string): Promise<T | null>;
  set(collection: string, id: string, data: object): Promise<void>;
}

export class MemoryDocStore implements DocStore {
  protected readonly data = new Map<string, unknown>();

  async get<T>(collection: string, id: string): Promise<T | null> {
    return (this.data.get(`${collection}/${id}`) as T | undefined) ?? null;
  }

  async set(collection: string, id: string, data: object): Promise<void> {
    this.data.set(`${collection}/${id}`, structuredClone(data));
  }
}

/** Local-dev store: whole state in one JSON file, writes serialized through a queue. */
export class FileDocStore extends MemoryDocStore {
  private loaded: Promise<void> | null = null;
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly filePath: string) {
    super();
  }

  private load(): Promise<void> {
    this.loaded ??= readFile(this.filePath, 'utf8')
      .then((raw) => {
        for (const [k, v] of Object.entries(JSON.parse(raw) as Record<string, unknown>)) {
          this.data.set(k, v);
        }
      })
      .catch(() => {});
    return this.loaded;
  }

  override async get<T>(collection: string, id: string): Promise<T | null> {
    await this.load();
    return super.get<T>(collection, id);
  }

  override async set(collection: string, id: string, data: object): Promise<void> {
    await this.load();
    await super.set(collection, id, data);
    this.queue = this.queue.then(async () => {
      try {
        await mkdir(path.dirname(this.filePath), { recursive: true });
        const tmp = `${this.filePath}.tmp`;
        await writeFile(tmp, JSON.stringify(Object.fromEntries(this.data)), 'utf8');
        await rename(tmp, this.filePath);
      } catch (err) {
        console.warn('[cuecard-api] billing file store write failed:', err);
      }
    });
    await this.queue;
  }
}

/** Production store. Uses Application Default Credentials (automatic on Cloud Run). */
export class FirestoreDocStore implements DocStore {
  private dbPromise: Promise<import('@google-cloud/firestore').Firestore> | null = null;

  private db() {
    this.dbPromise ??= import('@google-cloud/firestore').then((m) => new m.Firestore());
    return this.dbPromise;
  }

  async get<T>(collection: string, id: string): Promise<T | null> {
    const snap = await (await this.db()).collection(collection).doc(id).get();
    return snap.exists ? (snap.data() as T) : null;
  }

  async set(collection: string, id: string, data: object): Promise<void> {
    await (await this.db()).collection(collection).doc(id).set(data as Record<string, unknown>);
  }
}
