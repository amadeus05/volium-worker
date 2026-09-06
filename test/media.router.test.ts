import assert from "node:assert/strict";
import { test } from "node:test";
import type { MediaFile, MediaStore } from "../src/application/ports/media-store.port.ts";
import { MediaRouter } from "../src/presentation/http/media.router.ts";

const id = "22222222-2222-2222-2222-222222222222";
const png = new Uint8Array([137, 80, 78, 71]);

test("GET /media/:id отдаёт PNG", async () => {
  const response = await new MediaRouter(new OneFileStore()).handle(
    new Request(`https://bot.test/media/${id}`),
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "image/png");
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), png);
});

test("GET /media чужой id — 404", async () => {
  const response = await new MediaRouter(new OneFileStore()).handle(
    new Request("https://bot.test/media/33333333-3333-3333-3333-333333333333"),
  );
  assert.equal(response.status, 404);
});

class OneFileStore implements MediaStore {
  async importFromUrl(): Promise<MediaFile> {
    throw new Error("не должен вызываться");
  }

  async getById(requested: string): Promise<{ file: MediaFile; body: Uint8Array } | null> {
    if (requested !== id) {
      return null;
    }
    return {
      file: {
        id,
        ownerType: "signal",
        ownerId: "session-liquidity:BTCUSDT:1:high",
        collection: "pack",
        position: 1,
        r2Key: `media/${id}`,
        contentType: "image/png",
        publicUrl: `https://media.test/media/${id}`,
        createdAt: 1,
        meta: {},
      },
      body: png,
    };
  }
}
