/** The `archives` table (spec 5): one row per chess.com monthly archive the coach fetched. */

import type { Database } from "better-sqlite3";
import type { Archive } from "../../core/index.ts";

interface ArchiveRow {
  url: string;
  etag: string | null;
  last_modified: string | null;
  fetched_at: number;
  is_complete: number;
}

/** The stored row for an archive URL, or null if it was never fetched. */
export function getArchive(db: Database, url: string): Archive | null {
  const row = db
    .prepare<[string], ArchiveRow>(
      "SELECT url, etag, last_modified, fetched_at, is_complete FROM archives WHERE url = ?",
    )
    .get(url);
  if (!row) return null;
  return {
    url: row.url,
    etag: row.etag,
    lastModified: row.last_modified,
    fetchedAt: row.fetched_at,
    isComplete: row.is_complete === 1,
  };
}

/** Inserts the row, or replaces every column of the existing row for the same URL. */
export function saveArchive(db: Database, archive: Archive): void {
  db.prepare(
    `INSERT INTO archives (url, etag, last_modified, fetched_at, is_complete)
     VALUES (@url, @etag, @lastModified, @fetchedAt, @isComplete)
     ON CONFLICT (url) DO UPDATE SET
       etag = excluded.etag,
       last_modified = excluded.last_modified,
       fetched_at = excluded.fetched_at,
       is_complete = excluded.is_complete`,
  ).run({ ...archive, isComplete: archive.isComplete ? 1 : 0 });
}
