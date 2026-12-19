#!/usr/bin/env node
/**
 * Operator commands. Run on the server (or anywhere with DATABASE_URL set);
 * there is deliberately no web admin page to find or attack.
 *
 *   node scripts/admin.js pending             list doctors waiting for approval
 *   node scripts/admin.js doctors             list every doctor and their status
 *   node scripts/admin.js approve <email>     let a doctor see their patients
 *   node scripts/admin.js reject  <email>     refuse (or revoke) a doctor
 *   node scripts/admin.js users               count accounts by type
 *
 * Before approving, check the licence number against the national register
 * (India: https://www.nmc.org.in/information-desk/indian-medical-register/).
 *
 * With the local development database (no DATABASE_URL), stop the backend
 * first: that database can only be opened by one program at a time.
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
const db = require('../db.js');

const [command, emailArg] = process.argv.slice(2);

function table(rows) {
  if (rows.length === 0) return console.log('  (none)');
  console.table(rows);
}

async function setStatus(status) {
  if (!emailArg) throw new Error(`Usage: node scripts/admin.js ${command} <email>`);
  const { rows } = await db.query(
    `UPDATE users SET doctor_status = $2 WHERE email = $1 AND role = 'doctor'
     RETURNING name, email, specialty, license_number, doctor_status`,
    [emailArg.trim().toLowerCase(), status],
  );
  if (!rows[0]) throw new Error(`No doctor account with email ${emailArg}.`);
  if (status !== 'approved') {
    // A rejected doctor is signed out everywhere at once.
    await db.query(`DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = $1)`, [emailArg.trim().toLowerCase()]);
  }
  console.log(`${rows[0].name} <${rows[0].email}> is now ${status}.`);
}

async function main() {
  switch (command) {
    case 'pending': {
      const { rows } = await db.query(
        `SELECT name, email, specialty, hospital, license_number AS licence, created_at::date AS signed_up
           FROM users WHERE role = 'doctor' AND doctor_status = 'pending' ORDER BY created_at`,
      );
      table(rows);
      break;
    }
    case 'doctors': {
      const { rows } = await db.query(
        `SELECT name, email, specialty, license_number AS licence, doctor_status AS status
           FROM users WHERE role = 'doctor' ORDER BY doctor_status, name`,
      );
      table(rows);
      break;
    }
    case 'approve':
      await setStatus('approved');
      break;
    case 'reject':
      await setStatus('rejected');
      break;
    case 'users': {
      const { rows } = await db.query(
        `SELECT role, coalesce(doctor_status, '-') AS status, count(*)::int AS accounts
           FROM users GROUP BY role, doctor_status ORDER BY role`,
      );
      table(rows);
      break;
    }
    default:
      console.log('Commands: pending | doctors | approve <email> | reject <email> | users');
      process.exitCode = command ? 1 : 0;
  }
}

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => db.close());
