import dotenv from 'dotenv';
import { initDatabase, pool } from './db.js';

dotenv.config();

async function runMigrations() {
  try {
    console.log('Running PostgreSQL schema migrations...');
    await initDatabase();
    console.log('PostgreSQL schema migrations completed successfully.');
  } catch (err) {
    console.error('Migration failed:', err);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

runMigrations();
