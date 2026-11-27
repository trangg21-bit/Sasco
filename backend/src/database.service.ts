import "./config";
import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { Pool, PoolClient } from "pg";

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  readonly pool = new Pool({ connectionTimeoutMillis: 10000, max: 10 });

  async onModuleInit() {
    const { migrate } = require("../scripts/migrate.cjs") as { migrate: (pool: Pool) => Promise<void> };
    await migrate(this.pool);
  }

  async transaction<T>(run: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(73102747)");
      const result = await run(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally { client.release(); }
  }

  async onModuleDestroy() { await this.pool.end(); }
}
