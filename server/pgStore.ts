import pg from 'pg';

const { Pool } = pg;

export interface PgEntityStore {
  initSchema: () => Promise<void>;
  getAllTables: () => Promise<Record<string, unknown[]>>;
  upsertRecord: (table: string, id: string, data: Record<string, unknown>) => Promise<void>;
  bulkUpsertRecords: (
    table: string,
    items: Array<{ id: string; data: Record<string, unknown> }>
  ) => Promise<void>;
  deleteRecord: (table: string, id: string) => Promise<void>;
  close: () => Promise<void>;
}

export function createPgEntityStore(databaseUrl: string): PgEntityStore {
  const pool = new Pool({
    connectionString: databaseUrl,
    max: 10
  });

  return {
    async initSchema() {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS hermes_entities (
          table_name TEXT NOT NULL,
          id TEXT NOT NULL,
          data JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (table_name, id)
        );
        CREATE INDEX IF NOT EXISTS idx_hermes_entities_table_updated
          ON hermes_entities (table_name, updated_at DESC);
      `);
    },

    async getAllTables() {
      const res = await pool.query<{ table_name: string; data: unknown }>(
        `SELECT table_name, data FROM hermes_entities ORDER BY updated_at ASC`
      );
      const grouped: Record<string, unknown[]> = {};
      for (const row of res.rows) {
        if (!grouped[row.table_name]) grouped[row.table_name] = [];
        grouped[row.table_name].push(row.data);
      }
      return grouped;
    },

    async upsertRecord(table, id, data) {
      await pool.query(
        `
        INSERT INTO hermes_entities (table_name, id, data, updated_at)
        VALUES ($1, $2, $3::jsonb, NOW())
        ON CONFLICT (table_name, id)
        DO UPDATE SET data = EXCLUDED.data, updated_at = NOW();
        `,
        [table, id, JSON.stringify(data)]
      );
    },

    async bulkUpsertRecords(table, items) {
      if (items.length === 0) return;
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        for (const item of items) {
          await client.query(
            `
            INSERT INTO hermes_entities (table_name, id, data, updated_at)
            VALUES ($1, $2, $3::jsonb, NOW())
            ON CONFLICT (table_name, id)
            DO UPDATE SET data = EXCLUDED.data, updated_at = NOW();
            `,
            [table, item.id, JSON.stringify(item.data)]
          );
        }
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },

    async deleteRecord(table, id) {
      await pool.query(`DELETE FROM hermes_entities WHERE table_name = $1 AND id = $2`, [table, id]);
    },

    async close() {
      await pool.end();
    }
  };
}
