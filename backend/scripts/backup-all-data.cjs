const { writeFileSync, mkdirSync } = require('node:fs');
const { resolve } = require('node:path');
process.loadEnvFile(resolve(__dirname, '../.env'));
const { Pool } = require('pg');
const pool = new Pool();

async function backup() {
  const backupDir = resolve(__dirname, '../database/backups');
  mkdirSync(backupDir, { recursive: true });
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFile = resolve(backupDir, `backup_${timestamp}.json`);

  const tablesRes = await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'sasco' ORDER BY table_name");
  const backupData = {};

  for (const { table_name } of tablesRes.rows) {
    const data = await pool.query(`SELECT * FROM sasco."${table_name}"`);
    backupData[table_name] = data.rows;
    console.log(`Backed up ${table_name}: ${data.rows.length} rows`);
  }

  writeFileSync(backupFile, JSON.stringify(backupData, null, 2), 'utf8');
  console.log(`Backup completed successfully! Saved to: ${backupFile}`);
  await pool.end();
}

backup().catch((err) => {
  console.error("Backup failed:", err);
  process.exit(1);
});
