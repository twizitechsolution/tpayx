const path = require('path');
const mysql = require('mysql2/promise');

try {
  require('dotenv').config({ path: path.join(__dirname, '../.env') });
} catch (e) {}

const DB_HOST = process.env.DB_HOST || '127.0.0.1';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_USER = process.env.DB_USER || 'tpayx_user';
const DB_PASSWORD = process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : '';
const DB_NAME = process.env.DB_NAME || 'tpayx_db';

async function resetDatabaseKeepingAdmin() {
  console.log(`[TpayX Reset] Connecting to MySQL ${DB_NAME} at ${DB_HOST}:${DB_PORT}...`);
  let connection;
  try {
    connection = await mysql.createConnection({
      host: DB_HOST,
      port: DB_PORT,
      user: DB_USER,
      password: DB_PASSWORD,
      database: DB_NAME
    });

    await connection.query('SET FOREIGN_KEY_CHECKS = 0');

    // Clear all transactional and user-submitted tables
    const tablesToClear = [
      'bank_accounts',
      'orders',
      'transactions',
      'withdrawals',
      'disputes',
      'user_tasks',
      'otps',
      'messages'
    ];
    for (const table of tablesToClear) {
      try {
        await connection.query(`TRUNCATE TABLE \`${table}\``);
        console.log(`  ✓ Cleared table: ${table}`);
      } catch (e) {
        console.warn(`  ! Could not truncate ${table}:`, e.message);
      }
    }

    // Delete all users except admin (id = 1 or role = 'admin')
    const [userRes] = await connection.query(
      "DELETE FROM `users` WHERE id != 1 AND (role IS NULL OR LOWER(role) != 'admin')"
    );
    console.log(`  ✓ Removed ${userRes.affectedRows} non-admin users (kept admin only).`);

    // Update all commission slabs & settings to 3.5%
    await connection.query(
      "UPDATE `commission_slabs` SET `commission_percent` = 3.5 WHERE `commission_percent` = 2.5"
    );
    for (const key of ['deposit_commission_percent', 'user_commission_percent', 'commission_percent']) {
      await connection.query(
        "INSERT INTO `settings` (`key`, `value`, `description`) VALUES (?, '3.5', 'Global platform configuration') ON DUPLICATE KEY UPDATE `value` = '3.5'",
        [key]
      );
    }
    console.log(`  ✓ Updated commission rate to 3.5% in commission_slabs and settings.`);

    await connection.query('SET FOREIGN_KEY_CHECKS = 1');
    console.log('\n[SUCCESS] Database cleaned! Only admin remains and rate is set to 3.5%.');
  } catch (err) {
    console.error('[TpayX Reset Error]:', err.message);
    process.exit(1);
  } finally {
    if (connection) await connection.end();
  }
}

resetDatabaseKeepingAdmin();
