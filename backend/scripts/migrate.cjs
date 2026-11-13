const { loadEnvFile } = require("node:process");
const { resolve } = require("node:path");
const { readFileSync, readdirSync } = require("node:fs");
const { createHash } = require("node:crypto");
const { Pool } = require("pg");

async function migrate(pool) {
  const directory = resolve(__dirname, "../database/migrations");
  const files = readdirSync(directory).filter(name => /^\d{3,}[-_].+\.sql$/.test(name)).sort();
  const invalid = readdirSync(directory).filter(name => name.endsWith(".sql") && !files.includes(name));
  if (invalid.length) throw new Error(`Invalid migration filenames: ${invalid.join(", ")}`);
  const prefixes = files.map(name => name.match(/^\d+/)[0]);
  if (new Set(prefixes).size !== files.length) throw new Error("Duplicate migration sequence numbers");
  if (new Set(prefixes.map(prefix => prefix.length)).size > 1) throw new Error("Migration sequence numbers must use the same width");
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock(73102746)");
    await client.query(`CREATE SCHEMA IF NOT EXISTS sasco;
      CREATE TABLE IF NOT EXISTS sasco.schema_migrations (
        name text PRIMARY KEY, checksum varchar(64) NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
      )`);
    const { rows } = await client.query("SELECT name, checksum FROM sasco.schema_migrations ORDER BY name");
    // A shared database may include migrations from another member's checkout.
    // Only validate migrations present locally; preserve all remote history.
    const localHistory = rows.filter(row => files.includes(row.name));
    const scripts = files.map(name => {
      const sql = readFileSync(resolve(directory, name), "utf8");
      const checksum = createHash("sha256").update(sql.replace(/\r\n/g, "\n")).digest("hex");
      const previous = localHistory.find(row => row.name === name);
      if (previous && previous.checksum !== checksum) throw new Error(`Applied migration modified: ${name}. Add a new file instead.`);
      return { name, sql, checksum, applied: !!previous };
    });
    for (const script of scripts) {
      if (script.applied) continue;
      if (localHistory.length && script.name < localHistory[localHistory.length - 1].name) throw new Error(`Migration out of order: ${script.name}`);
      await client.query("BEGIN");
      try {
        await client.query(script.sql);
        await client.query("INSERT INTO sasco.schema_migrations(name, checksum) VALUES ($1, $2)", [script.name, script.checksum]);
        await client.query("COMMIT");
        console.log(`Applied migration: ${script.name}`);
      } catch (error) {
        await client.query("ROLLBACK");
        throw new Error(`Migration ${script.name} failed: ${error.message}`);
      }
    }
    console.log(`Migrations checked: ${files.length}; applied: ${scripts.filter(s => !s.applied).length}`);
  } finally {
    try { await client.query("SELECT pg_advisory_unlock(73102746)"); }
    finally { client.release(); }
  }
}

module.exports = { migrate };
if (require.main === module) {
  loadEnvFile(resolve(__dirname, "../.env"));
  const pool = new Pool({ connectionTimeoutMillis: 10000 });
  migrate(pool).catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => pool.end());
}
