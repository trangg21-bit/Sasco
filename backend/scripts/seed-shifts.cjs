const { Client } = require('../node_modules/pg');
const { randomUUID, randomBytes, scrypt } = require('node:crypto');
process.loadEnvFile(__dirname + '/../.env');

function hashPassword(password) {
  return new Promise((resolve, reject) => {
    const salt = randomBytes(16).toString('hex');
    scrypt(password, salt, 64, (err, key) => {
      if (err) return reject(err);
      resolve(`${salt}:${key.toString('hex')}`);
    });
  });
}

async function run() {
  const c = new Client({
    host: process.env.PGHOST,
    port: process.env.PGPORT,
    database: process.env.PGDATABASE,
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD
  });

  await c.connect();
  console.log('Connected to PostgreSQL database');

  try {
    await c.query('BEGIN');

    // 1. Get warehouses
    const warehouses = (await c.query('SELECT id, code, name FROM sasco.warehouses ORDER BY code')).rows;
    console.log('Warehouses:', warehouses.map(w => `${w.code}: ${w.name}`));
    const whMap = Object.fromEntries(warehouses.map(w => [w.code, w.id]));

    // 2. Get group
    const groups = (await c.query('SELECT id FROM sasco.groups LIMIT 1')).rows;
    const adminGroupId = groups[0]?.id;

    // 3. Delete old test shifts
    await c.query("UPDATE sasco.users SET shift_id = NULL WHERE shift_id IN (SELECT id FROM sasco.shifts WHERE code = '1' OR name = 'test')");
    await c.query("DELETE FROM sasco.shifts WHERE code = '1' OR name = 'test'");

    // 4. Upsert standard shifts
    const shiftDefs = [
      {
        code: 'CA-1',
        name: 'Ca Sáng',
        startTime: '06:00',
        endTime: '14:00',
        description: 'Ca sáng phục vụ các chuyến bay sớm, nhận bàn giao đầu ngày và mở quầy bán lẻ.'
      },
      {
        code: 'CA-2',
        name: 'Ca Chiều',
        startTime: '14:00',
        endTime: '22:00',
        description: 'Ca chiều phục vụ cao điểm ga quốc tế và quốc nội, tiếp nhận hàng hóa luân chuyển.'
      },
      {
        code: 'CA-3',
        name: 'Ca Đêm (Qua đêm)',
        startTime: '22:00',
        endTime: '06:00',
        description: 'Ca trực xuyên đêm phục vụ chuyến bay quốc tế muộn, đối soát và chốt tồn ngày (+1 ngày).'
      },
      {
        code: 'CA-HC',
        name: 'Ca Hành chính',
        startTime: '08:00',
        endTime: '17:00',
        description: 'Khối văn phòng kho tổng, tiếp nhận nhập xuất hàng từ nhà cung cấp.'
      }
    ];

    const shiftMap = {};
    for (const s of shiftDefs) {
      let existing = (await c.query('SELECT id FROM sasco.shifts WHERE code = $1', [s.code])).rows[0];
      if (existing) {
        await c.query('UPDATE sasco.shifts SET name=$2, start_time=$3, end_time=$4, description=$5 WHERE id=$1',
          [existing.id, s.name, s.startTime, s.endTime, s.description]);
        shiftMap[s.code] = existing.id;
      } else {
        const id = randomUUID();
        await c.query('INSERT INTO sasco.shifts(id, code, name, start_time, end_time, description) VALUES ($1,$2,$3,$4,$5,$6)',
          [id, s.code, s.name, s.startTime, s.endTime, s.description]);
        shiftMap[s.code] = id;
      }
    }
    console.log('Shifts seeded successfully:', Object.keys(shiftMap));

    // 5. Update admin user to CA-HC and assign to all warehouses
    const adminUser = (await c.query("SELECT id FROM sasco.users WHERE email = 'admin@gmail.com'")).rows[0];
    if (adminUser) {
      await c.query('UPDATE sasco.users SET shift_id = $1 WHERE id = $2', [shiftMap['CA-HC'], adminUser.id]);
      for (const w of warehouses) {
        await c.query('INSERT INTO sasco.user_warehouses(user_id, warehouse_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [adminUser.id, w.id]);
      }
    }

    // 6. Create realistic staff users
    const defaultPasswordHash = await hashPassword('Sasco@123456');
    const staffUsers = [
      {
        name: 'Nguyễn Văn An',
        email: 'nguyenvana@sasco.com.vn',
        shiftCode: 'CA-1',
        warehouseCodes: ['CHMTT2', 'K001']
      },
      {
        name: 'Trần Thị Bích',
        email: 'tranthib@sasco.com.vn',
        shiftCode: 'CA-2',
        warehouseCodes: ['CHMTT2']
      },
      {
        name: 'Lê Quang Cường',
        email: 'lequangc@sasco.com.vn',
        shiftCode: 'CA-3',
        warehouseCodes: ['CHMTT2']
      }
    ];

    for (const u of staffUsers) {
      let existing = (await c.query('SELECT id FROM sasco.users WHERE email = $1', [u.email])).rows[0];
      let userId = existing ? existing.id : randomUUID();
      const shiftId = shiftMap[u.shiftCode];

      if (existing) {
        await c.query('UPDATE sasco.users SET name=$2, shift_id=$3, active=true WHERE id=$1', [userId, u.name, shiftId]);
      } else {
        await c.query('INSERT INTO sasco.users(id, name, email, password_hash, active, shift_id) VALUES ($1, $2, $3, $4, true, $5)',
          [userId, u.name, u.email, defaultPasswordHash, shiftId]);
      }

      if (adminGroupId) {
        await c.query('INSERT INTO sasco.user_groups(user_id, group_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, adminGroupId]);
      }

      for (const wCode of u.warehouseCodes) {
        const whId = whMap[wCode];
        if (whId) {
          await c.query('INSERT INTO sasco.user_warehouses(user_id, warehouse_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, whId]);
        }
      }
    }
    console.log('Sample staff users created.');

    // 7. Seed warehouse areas for CHMTT2 and K001
    const t2Id = whMap['CHMTT2'];
    const k001Id = whMap['K001'];
    const creatorId = adminUser ? adminUser.id : (await c.query('SELECT id FROM sasco.users LIMIT 1')).rows[0].id;

    if (t2Id) {
      const t2Areas = [
        { code: 'KV-MYPHAM', name: 'Quầy Mỹ Phẩm & Nước Hoa' },
        { code: 'KV-RUOU', name: 'Quầy Rượu Ngoại & Cigar' },
        { code: 'KV-BANHKEO', name: 'Quầy Bánh Kẹo & Đặc Sản' },
        { code: 'KV-DONGHO', name: 'Quầy Đồng Hồ & Phụ Kiện' }
      ];
      for (const ar of t2Areas) {
        const existing = (await c.query('SELECT id FROM sasco.warehouse_areas WHERE warehouse_id = $1 AND code = $2', [t2Id, ar.code])).rows[0];
        if (!existing) {
          await c.query('INSERT INTO sasco.warehouse_areas(id, warehouse_id, code, name, active, created_by, updated_by) VALUES ($1,$2,$3,$4,true,$5,$5)',
            [randomUUID(), t2Id, ar.code, ar.name, creatorId]);
        }
      }
    }

    if (k001Id) {
      const k001Areas = [
        { code: 'KV-A1', name: 'Kệ Hàng Khô A1' },
        { code: 'KV-B1', name: 'Kho Mát B1 (Bảo quản thực phẩm)' }
      ];
      for (const ar of k001Areas) {
        const existing = (await c.query('SELECT id FROM sasco.warehouse_areas WHERE warehouse_id = $1 AND code = $2', [k001Id, ar.code])).rows[0];
        if (!existing) {
          await c.query('INSERT INTO sasco.warehouse_areas(id, warehouse_id, code, name, active, created_by, updated_by) VALUES ($1,$2,$3,$4,true,$5,$5)',
            [randomUUID(), k001Id, ar.code, ar.name, creatorId]);
        }
      }
    }
    console.log('Warehouse areas seeded.');

    await c.query('COMMIT');
    console.log('All sample data successfully committed!');
  } catch (err) {
    await c.query('ROLLBACK');
    console.error('Error seeding data, rolled back:', err);
  } finally {
    await c.end();
  }
}

run();

