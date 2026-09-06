import type { WorkerEnv } from "./env.d.ts";
import { WorkerCompositionRoot } from "./composition/worker-composition-root.ts";

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const app = new WorkerCompositionRoot(env);
    const url = new URL(request.url);

    if (url.pathname === "/telegram/webhook") {
      return app.telegramWebhook.handle(request);
    }

    if (url.pathname.startsWith("/internal")) {
      return app.internalRouter.handle(request);
    }

    if (url.pathname.startsWith("/media/")) {
      return app.mediaRouter.handle(request);
    }

    return new Response("not found", { status: 404 });
  },

  async scheduled(_event: ScheduledEvent, env: WorkerEnv): Promise<void> {
    const app = new WorkerCompositionRoot(env);
    await app.scheduledSignals.handle();
  },
};
