import type { NoticeLedger } from "../../application/ports/notice-ledger.port.ts";
import type { WorkerEnv } from "../../env.d.ts";

export class D1NoticeLedger implements NoticeLedger {
  constructor(private readonly env: WorkerEnv) {}

  async exists(id: string): Promise<boolean> {
    const row = await this.env.DB.prepare(`SELECT id FROM notices WHERE id = ?`).bind(id).first();
    return row != null;
  }

  async claim(id: string): Promise<boolean> {
    const result = await this.env.DB.prepare(
      `INSERT INTO notices (id, sent_at) VALUES (?, ?) ON CONFLICT(id) DO NOTHING`,
    )
      .bind(id, Date.now())
      .run();
    return (result.meta.changes ?? 0) > 0;
  }
}
