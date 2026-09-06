import type { ImportMedia, MediaFile, MediaStore } from "../../application/ports/media-store.port.ts";
import type { WorkerEnv } from "../../env.d.ts";

type MediaRow = {
  id: string;
  owner_type: string;
  owner_id: string;
  collection: string;
  position: number;
  r2_key: string;
  content_type: string;
  created_at: number;
  meta: string;
};

export class R2MediaStore implements MediaStore {
  constructor(private readonly env: WorkerEnv) {}

  async importFromUrl(input: ImportMedia): Promise<MediaFile> {
    const existing = await this.find(input.ownerType, input.ownerId, input.collection, input.position);
    if (existing != null) {
      return existing;
    }

    const downloaded = await fetch(input.url);
    if (!downloaded.ok) {
      throw new Error(`Media fetch ${downloaded.status}: ${input.url}`);
    }

    const bytes = new Uint8Array(await downloaded.arrayBuffer());
    if (bytes.byteLength === 0) {
      throw new Error(`Media fetch: пустой файл ${input.url}`);
    }

    const id = crypto.randomUUID();
    const contentType = downloaded.headers.get("content-type")?.split(";")[0]?.trim() || "image/png";
    const r2Key = `media/${id}`;
    const createdAt = Date.now();
    const meta = input.meta ?? {};

    await this.env.MEDIA.put(r2Key, bytes, { httpMetadata: { contentType } });
    await this.env.DB.prepare(
      `INSERT INTO media (id, owner_type, owner_id, collection, position, r2_key, content_type, created_at, meta)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(owner_type, owner_id, collection, position) DO NOTHING`,
    )
      .bind(
        id,
        input.ownerType,
        input.ownerId,
        input.collection,
        input.position,
        r2Key,
        contentType,
        createdAt,
        JSON.stringify(meta),
      )
      .run();

    const stored = await this.find(input.ownerType, input.ownerId, input.collection, input.position);
    if (stored == null) {
      throw new Error("Media: не записался ряд");
    }
    return stored;
  }

  async getById(id: string): Promise<{ file: MediaFile; body: Uint8Array } | null> {
    const row = await this.env.DB.prepare(
      `SELECT id, owner_type, owner_id, collection, position, r2_key, content_type, created_at, meta
       FROM media WHERE id = ?`,
    )
      .bind(id)
      .first<MediaRow>();
    if (row == null) {
      return null;
    }

    const object = await this.env.MEDIA.get(row.r2_key);
    if (object == null) {
      return null;
    }

    return { file: this.toFile(row), body: new Uint8Array(await object.arrayBuffer()) };
  }

  private async find(
    ownerType: string,
    ownerId: string,
    collection: string,
    position: number,
  ): Promise<MediaFile | null> {
    const row = await this.env.DB.prepare(
      `SELECT id, owner_type, owner_id, collection, position, r2_key, content_type, created_at, meta
       FROM media WHERE owner_type = ? AND owner_id = ? AND collection = ? AND position = ?`,
    )
      .bind(ownerType, ownerId, collection, position)
      .first<MediaRow>();
    return row == null ? null : this.toFile(row);
  }

  private toFile(row: MediaRow): MediaFile {
    const base = this.env.MEDIA_PUBLIC_BASE_URL?.replace(/\/$/, "") ?? "";
    if (base === "") {
      throw new Error("MEDIA_PUBLIC_BASE_URL пустой");
    }
    return {
      id: row.id,
      ownerType: row.owner_type,
      ownerId: row.owner_id,
      collection: row.collection,
      position: row.position,
      r2Key: row.r2_key,
      contentType: row.content_type,
      publicUrl: `${base}/media/${row.id}`,
      createdAt: row.created_at,
      meta: parseMeta(row.meta),
    };
  }
}

function parseMeta(raw: string): Record<string, unknown> {
  try {
    const value = JSON.parse(raw) as unknown;
    return value != null && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}
