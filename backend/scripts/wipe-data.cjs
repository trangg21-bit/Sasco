const { resolve } = require('node:path');
process.loadEnvFile(resolve(__dirname, '../.env'));
const { Pool } = require('pg');
const pool = new Pool();

const TABLES_TO_TRUNCATE = [
  // Sales
  'sales_order_line_tags',
  'sales_payment_attempts',
  'sales_order_lines',
  'sales_orders',
  // Inventory Audits
  'inventory_audit_adjustments',
  'inventory_audit_evidence',
  'inventory_audit_discrepancies',
  'inventory_audit_scan_reads',
  'inventory_audit_scan_runs',
  'inventory_audit_tags',
  'inventory_audit_lines',
  'inventory_audit_movements',
  'inventory_audit_movement_tags',
  'inventory_audit_events',
  'inventory_audits',
  // RFID & Stock movements
  'inventory_movement_tag_links',
  'inventory_movements',
  'inventory_source_events',
  'inventory_balances',
  'inventory_tag_locations',
  'receipt_tag_reads',
  'receipt_lines',
  'receipts',
  'rfid_gate_alerts',
  'label_print_items',
  'label_print_jobs',
  'rfid_tags',
  // Catalog & Products
  'skus',
  'product_group_units',
  'products',
  'product_groups',
  'product_types',
  'units',
  // Templates & Devices
  'label_templates',
  'gate_cameras',
  'cameras',
  'devices',
  'document_sequences',
];

async function wipe() {
  const client = await pool.connect();
  try {
    console.log('Starting data wipe...');
    await client.query('BEGIN');

    const truncateSql = `TRUNCATE TABLE ${TABLES_TO_TRUNCATE.map(t => `sasco."${t}"`).join(', ')} CASCADE;`;
    await client.query(truncateSql);

    console.log('Truncated 38 tables successfully.');

    await client.query('COMMIT');
    console.log('Transaction committed successfully.');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Wipe failed, transaction rolled back:', err);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

wipe().catch((err) => {
  console.error(err);
  process.exit(1);
});
