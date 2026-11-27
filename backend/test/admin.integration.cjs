const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID, randomBytes } = require("node:crypto");
const { resolve } = require("node:path");
require("reflect-metadata");
process.loadEnvFile(resolve(__dirname, "../.env"));
const { Client } = require("pg");
const { AdminService } = require("../.test-build/admin/admin.service");
const { AuthService, hashPassword } = require("../.test-build/admin/auth.service");
const { Permission, WarehouseType, PostgresError } = require("../.test-build/admin/keys");
const { permissionKeys, userSchema, shiftSchema, warehouseSchema } = require("../.test-build/admin/contracts");

test("administration persists relationships, validates access and revokes sessions (rollback)", async () => {
  const client = new Client({ connectionTimeoutMillis: 10000 });
  await client.connect();
  await client.query("BEGIN");
  // All writes, including sessions and login attempts, roll back at the end.
  const db = {
    pool: client,
    async transaction(run) {
      await client.query("SAVEPOINT administration_test");
      try { const value = await run(client); await client.query("RELEASE SAVEPOINT administration_test"); return value; }
      catch (error) { await client.query("ROLLBACK TO SAVEPOINT administration_test"); throw error; }
    },
  };
  try {
    const suffix = randomBytes(5).toString("hex");
    const actorId = randomUUID();
    const groupId = randomUUID();
    const password = randomBytes(24).toString("hex");
    await client.query("INSERT INTO sasco.groups(id,name,permissions,system) VALUES ($1,$2,$3,true)", [groupId, `TEST_${suffix}`, permissionKeys]);
    await client.query("INSERT INTO sasco.users(id,name,email,password_hash) VALUES ($1,$2,$3,$4)", [actorId, "Integration test", `${suffix}@test.invalid`, await hashPassword(password)]);
    await client.query("INSERT INTO sasco.user_groups(user_id,group_id) VALUES ($1,$2)", [actorId, groupId]);
    const service = new AdminService(db);
    const auth = new AuthService(db);
    const session = await auth.login(`${suffix}@test.invalid`, password);
    assert.ok(session.user.permissions.includes(Permission.UsersWrite));
    const actor = session.user;
    await assert.rejects(auth.login(`${suffix}@test.invalid`, `${password}!`), error => error.getStatus() === 401);

    const shift = await service.saveShift(actor, { code: `TEST_${suffix}`, name: "Ca kiểm thử", startTime: "22:00", endTime: "06:00", description: "" });
    const warehouse = await service.saveWarehouse(actor, warehouseSchema.parse({ code: `TEST_${suffix}`, name: "Kho kiểm thử", type: WarehouseType.Warehouse, address: "", active: true, userIds: [] }));
    const viewerGroup = await service.saveGroup(actor, { name: `VIEW_${suffix}`, description: "", permissions: [Permission.UsersRead], userIds: [] });
    const viewer = await service.saveUser(actor, userSchema.parse({ name: "Người dùng kiểm thử", email: `viewer_${suffix}@test.invalid`, password, active: true, shiftId: shift.id, groupIds: [viewerGroup.id], warehouseIds: [warehouse.id] }));
    const viewerSession = await auth.login(`viewer_${suffix}@test.invalid`, password);
    assert.deepEqual(viewerSession.user.permissions, [Permission.UsersRead]);
    await assert.rejects(service.saveShift(viewerSession.user, { code: `DENY_${suffix}`, name: "Denied", startTime: "08:00", endTime: "17:00", description: "" }), error => error.getStatus() === 403);
    let data = await service.data(actor);
    let savedUser = data.users.find(user => user.id === viewer.id);
    assert.equal(savedUser.shiftId, shift.id);
    assert.deepEqual(savedUser.groupIds, [viewerGroup.id]);
    assert.deepEqual(savedUser.warehouseIds, [warehouse.id]);
    assert.equal(data.warehouses.find(item => item.id === warehouse.id).userIds.includes(viewer.id), true);
    await assert.rejects(service.deleteShift(actor, shift.id), error => [PostgresError.ForeignKey, PostgresError.Restrict].includes(error.code));
    await assert.rejects(service.setActive(actor, actor.id, false), error => error.getStatus() === 409);
    await assert.rejects(service.saveUser(actor, { ...savedUser, email: savedUser.email, password }), error => error.code === PostgresError.Unique);

    await service.saveGroup(actor, { name: `VIEW_${suffix}`, description: "Đã sửa", permissions: [Permission.ShiftsRead], userIds: [viewer.id] }, viewerGroup.id);
    const changed = await auth.session(viewerSession.token);
    assert.deepEqual(changed.permissions, [Permission.ShiftsRead]);
    await service.setActive(actor, viewer.id, false);
    assert.equal(await auth.session(viewerSession.token), null);
    await service.setActive(actor, viewer.id, true);
    const restored = await auth.login(`viewer_${suffix}@test.invalid`, password);
    await auth.logout(restored.token);
    assert.equal(await auth.session(restored.token), null);
    data = await service.data(actor);
    savedUser = data.users.find(user => user.id === viewer.id);
    await service.saveUser(actor, { ...savedUser, shiftId: null, groupIds: [], warehouseIds: [] }, viewer.id);
    await service.deleteShift(actor, shift.id);
    const area = await service.saveArea(actor, { warehouseId: warehouse.id, code: `KV_${suffix}`, name: "Khu vực kiểm thử" });
    let areaData = await service.data(actor);
    assert.ok(areaData.areas.some(a => a.id === area.id && a.code === `KV_${suffix}`));
    await service.saveArea(actor, { code: `KV_${suffix}`, name: "Khu vực đổi tên" }, area.id);
    await service.setAreaActive(actor, area.id, false);
    areaData = await service.data(actor);
    assert.equal(areaData.areas.find(a => a.id === area.id).active, false);
    await service.deleteArea(actor, area.id);
    areaData = await service.data(actor);
    assert.equal(areaData.areas.some(a => a.id === area.id), false);

    const cameraId = randomUUID();
    await client.query(
      `INSERT INTO sasco.cameras (id, warehouse_id, code, name, location_type, location_name)
       VALUES ($1, $2, $3, 'Camera kiểm thử', 'gate', 'Cổng chính')`,
      [cameraId, warehouse.id, `CAM_${suffix}`],
    );
    await client.query(
      `INSERT INTO sasco.gate_cameras (warehouse_id, gate_name, camera_id, is_default)
       VALUES ($1, 'Cổng chính', $2, true)`,
      [warehouse.id, cameraId],
    );
    await service.resetSoftware(actor);
    const remainingCamera = await client.query("SELECT id FROM sasco.cameras WHERE id = $1", [cameraId]);
    const remainingGateCamera = await client.query("SELECT 1 FROM sasco.gate_cameras WHERE camera_id = $1", [cameraId]);
    assert.equal(remainingCamera.rowCount, 1);
    assert.equal(remainingGateCamera.rowCount, 1);

    assert.equal(shiftSchema.safeParse({ code: "CA", name: "Ca", startTime: "08:00", endTime: "08:00", description: "" }).success, false);
    assert.equal(userSchema.safeParse({ ...savedUser, password: "short" }).success, false);
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }
});
