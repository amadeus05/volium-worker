import type { MediaStore } from "../../application/ports/media-store.port.ts";

export class MediaRouter {
  constructor(private readonly media: MediaStore) {}

  async handle(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const match = url.pathname.match(/^\/media\/([0-9a-f-]{36})$/i);
    if (request.method !== "GET" || match == null) {
      return new Response("not found", { status: 404 });
    }

    const stored = await this.media.getById(match[1]!);
    if (stored == null) {
      return new Response("not found", { status: 404 });
    }

    return new Response(stored.body, {
      headers: {
        "content-type": stored.file.contentType,
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  }
}
