import type { WorkerEnv } from "../env.d.ts";
import { D1UserRepository } from "../infrastructure/persistence/d1-user.repository.ts";
import { D1SubscriptionRepository } from "../infrastructure/persistence/d1-subscription.repository.ts";
import { D1NoticeLedger } from "../infrastructure/persistence/d1-notice.ledger.ts";
import { TelegramHttpGateway } from "../infrastructure/telegram/telegram-http.gateway.ts";
import { RenderChartClient } from "../infrastructure/charting/render-chart.client.ts";
import { BinanceMarketData } from "../infrastructure/market-data/binance-market-data.ts";
import { RegisterOrGetUserUseCase } from "../application/use-cases/register-or-get-user.use-case.ts";
import { SubscribeToInstrumentUseCase } from "../application/use-cases/subscribe-to-instrument.use-case.ts";
import { RequestChartPackUseCase } from "../application/use-cases/request-chart-pack.use-case.ts";
import { DispatchScheduledSignalsUseCase } from "../application/use-cases/dispatch-scheduled-signals.use-case.ts";
import { TelegramWebhookHandler } from "../presentation/http/telegram.webhook.ts";
import { InternalRouter } from "../presentation/http/internal.router.ts";
import { ScheduledSignalsHandler } from "../presentation/cron/scheduled-signals.handler.ts";
import { LuxonSessionClock } from "../infrastructure/time/luxon-session.clock.ts";

export class WorkerCompositionRoot {
  readonly telegramWebhook: TelegramWebhookHandler;
  readonly internalRouter: InternalRouter;
  readonly scheduledSignals: ScheduledSignalsHandler;
  readonly subscribeToInstrument: SubscribeToInstrumentUseCase;

  constructor(env: WorkerEnv) {
    const users = new D1UserRepository(env);
    const subscriptions = new D1SubscriptionRepository(env);

    const registerOrGetUser = new RegisterOrGetUserUseCase(users);
    this.subscribeToInstrument = new SubscribeToInstrumentUseCase(subscriptions);

    const marketData = new BinanceMarketData();
    const charts = new RenderChartClient(env);
    const chartPack = new RequestChartPackUseCase(marketData, charts);

    const telegram = new TelegramHttpGateway(env);
    const clock = new LuxonSessionClock();
    const dispatch = new DispatchScheduledSignalsUseCase(
      subscriptions,
      users,
      marketData,
      charts,
      telegram,
      new D1NoticeLedger(env),
      clock,
    );

    this.telegramWebhook = new TelegramWebhookHandler(
      env,
      registerOrGetUser,
      this.subscribeToInstrument,
      telegram,
    );
    this.internalRouter = new InternalRouter(env, chartPack);
    this.scheduledSignals = new ScheduledSignalsHandler(dispatch);
  }
}
