import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { CueTimelineSchema, type CueTimeline } from '@cuecard/shared';
import type { DocStore } from '../billing/docStore.js';

/** Bump to invalidate every stored result after a prompt or schema change. */
const CACHE_VERSION = 'v1';
/** Stored results older than this are re-processed (place status and ratings go stale). */
const MAX_AGE_MS = 30 * 86_400_000;

/**
 * Two-tier (in-memory + JSON disk) Video-ID cache enabling <100ms replay
 * for stage demos and repeated YouTube video lookups.
 */
export class TimelineCache {
  private readonly memory = new Map<string, CueTimeline>();

  /**
   * @param shared Durable store shared by every Cloud Run instance. When given it replaces the
   *   local JSON files, which are wiped on restart.
   */
  constructor(
    private readonly cacheDir: string,
    private readonly shared?: DocStore,
  ) {}

  private docId(key: string): string {
    return `${CACHE_VERSION}__${key.replace(/[^a-zA-Z0-9_@-]/g, '_')}`;
  }

  private fresh(t: CueTimeline): boolean {
    const age = Date.now() - Date.parse(t.generatedAt);
    return !Number.isFinite(age) || age < MAX_AGE_MS;
  }

  private filePath(videoId: string): string {
    const safeId = videoId.replace(/[^a-zA-Z0-9_-]/g, '_');
    return path.join(this.cacheDir, `${safeId}.json`);
  }

  /** Windowed results are keyed per window bucket so different time ranges never collide. */
  static windowKey(videoId: string, windowStartSec: number): string {
    return `${videoId}@${windowStartSec}`;
  }

  async get(key: string): Promise<CueTimeline | null> {
    const memHit = this.memory.get(key);
    if (memHit) {
      return memHit;
    }

    try {
      const parsed = this.shared
        ? await this.shared
            .get<unknown>('timelines', this.docId(key))
            .then((d) => (d ? CueTimelineSchema.parse(d) : null))
        : CueTimelineSchema.parse(JSON.parse(await readFile(this.filePath(key), 'utf8')));
      if (!parsed || !this.fresh(parsed)) return null;
      this.memory.set(key, parsed);
      return parsed;
    } catch {
      return null;
    }
  }

  /**
   * Stores under `key` (defaults to the video id). Windowed results are also stored as the
   * video's "latest" entry so /api/ask and /api/dispatch (keyed by videoId) see the same cards.
   */
  async set(timeline: CueTimeline, key?: string): Promise<void> {
    const keys = new Set([key ?? timeline.videoId, timeline.videoId]);
    for (const k of keys) {
      this.memory.set(k, timeline);
      try {
        if (this.shared) {
          await this.shared.set('timelines', this.docId(k), timeline);
          continue;
        }
        await mkdir(this.cacheDir, { recursive: true });
        await writeFile(this.filePath(k), JSON.stringify(timeline, null, 2), 'utf8');
      } catch {
        // Non-fatal if running on a read-only filesystem; in-memory cache still serves requests.
      }
    }
  }
}
