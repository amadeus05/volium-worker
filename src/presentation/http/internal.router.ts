import type { WorkerEnv } from "../../env.d.ts";

export class InternalRouter {
  constructor(private readonly env: WorkerEnv) {}

  async handle(request: Request): Promise<Response> {
    const token = request.headers.get("Authorization");
    if (token !== `Bearer ${this.env.RENDERER_SECRET}`) {
      return new Response("forbidden", { status: 403 });
    }

    return new Response("ok");
  }
}
