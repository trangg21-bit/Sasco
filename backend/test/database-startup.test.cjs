const { test } = require("node:test");
const { execFileSync } = require("node:child_process");
const { resolve } = require("node:path");

const run = scenario => execFileSync(process.execPath, ["-e", `
  require("reflect-metadata");
  const assert = require("node:assert/strict");
  const { readFileSync, readdirSync } = require("node:fs");
  const { createHash } = require("node:crypto");
  const { DatabaseService } = require("./.test-build/database.service");
  const LocalMigration = "001-administration.sql";
  const RemoteMigration = "999-other-member.sql";
  const localSql = readFileSync("./database/migrations/" + LocalMigration, "utf8");
  const checksum = createHash("sha256").update(localSql.replace(/\\r\\n/g, "\\n")).digest("hex");
  const localHistory = readdirSync("./database/migrations")
    .filter(name => /^\\d{3,}[-_].+\\.sql$/.test(name))
    .map(name => ({
      name,
      checksum: createHash("sha256").update(readFileSync("./database/migrations/" + name, "utf8").replace(/\\r\\n/g, "\\n")).digest("hex"),
    }));
  (async () => {
    const database = new DatabaseService();
    const unusedPool = database.pool;
    const queries = [];
    let history = [];
    let failScript = false;
    let releases = 0;
    const client = {
      async query(sql, values) {
        queries.push({ sql, values });
        if (sql.startsWith("SELECT name, checksum")) return { rows: history };
        if (failScript && sql === localSql) throw new Error("SQL execution failed");
        return { rows: [] };
      },
      release() { releases++; },
    };
    database.pool = { connect: async () => client };
    try { ${scenario} } finally { await unusedPool.end(); }
  })().catch(error => { console.error(error); process.exitCode = 1; });
`], { cwd: resolve(__dirname, ".."), env: process.env, stdio: "pipe" });

test("automatic startup ignores missing remote files without replaying applied local scripts", () => {
  run(`
    history = [...localHistory, { name: RemoteMigration, checksum: "remote" }];
    await database.onModuleInit();
    assert.ok(!queries.some(q => q.sql === "BEGIN"));
    assert.ok(!queries.some(q => /INSERT|DELETE|UPDATE/.test(q.sql)));
    assert.equal(releases, 1);
  `);
});

test("pending local migration runs even when database has a later remote-only migration", () => {
  run(`
    history = [{ name: RemoteMigration, checksum: "remote" }];
    await database.onModuleInit();
    assert.ok(queries.some(q => q.sql === localSql));
    assert.ok(queries.some(q => q.sql.startsWith("INSERT INTO sasco.schema_migrations") && q.values[0] === LocalMigration));
    assert.ok(queries.some(q => q.sql === "COMMIT"));
    assert.ok(!queries.some(q => q.values?.includes(RemoteMigration)));
  `);
});

test("present local files retain checksum validation", () => {
  run(`
    history = [{ name: LocalMigration, checksum: "changed" }];
    await assert.rejects(database.onModuleInit(), /Applied migration modified/);
    assert.ok(!queries.some(q => q.sql === "BEGIN"));
    assert.ok(queries.some(q => q.sql.includes("pg_advisory_unlock")));
    assert.equal(releases, 1);
  `);
});

test("SQL errors still roll back and release the migration lock", () => {
  run(`
    failScript = true;
    await assert.rejects(database.onModuleInit(), /SQL execution failed/);
    assert.ok(queries.some(q => q.sql === "ROLLBACK"));
    assert.ok(!queries.some(q => q.sql === "COMMIT"));
    assert.ok(queries.some(q => q.sql.includes("pg_advisory_unlock")));
    assert.equal(releases, 1);
  `);
});

test("automatic startup does not hide connection failures", () => {
  run(`
    const failure = new Error("Connection refused");
    database.pool.connect = async () => { throw failure; };
    await assert.rejects(database.onModuleInit(), error => error === failure);
  `);
});
