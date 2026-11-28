import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { CueTimelineSchema, type CueTimeline } from '@cuecard/shared';

/**
 * Two-tier (in-memory + JSON disk) Video-ID cache enabling <100ms replay
 * for stage demos and repeated YouTube video lookups.
 */
export class TimelineCache {
  private readonly memory = new Map<string, CueTimeline>();

  constructor(private readonly cacheDir: string) {}

  private filePath(videoId: string): string {
    const safeId = videoId.replace(/[^a-zA-Z0-9_-]/g, '_');
    return path.join(this.cacheDir, `${safeId}.json`);
  }

  async get(videoId: string): Promise<CueTimeline | null> {
    const memHit = this.memory.get(videoId);
    if (memHit) {
      return memHit;
    }

    try {
      const raw = await readFile(this.filePath(videoId), 'utf8');
      const parsed = CueTimelineSchema.parse(JSON.parse(raw));
      this.memory.set(videoId, parsed);
      return parsed;
    } catch {
      return null;
    }
  }

  async set(timeline: CueTimeline): Promise<void> {
    this.memory.set(timeline.videoId, timeline);
    try {
      await mkdir(this.cacheDir, { recursive: true });
      await writeFile(this.filePath(timeline.videoId), JSON.stringify(timeline, null, 2), 'utf8');
    } catch {
      // Non-fatal if running on a read-only filesystem; in-memory cache still serves requests.
    }
  }
}
