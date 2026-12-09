import { readdir, readFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { loadEnvConfig } from '@next/env';

async function main() {
  loadEnvConfig(process.cwd());
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const name of (await readdir('db/migrations')).filter(file => file.endsWith('.sql')).sort()) {
        await client.query(await readFile('db/migrations/' + name, 'utf8'));
      }
      await client.query('COMMIT');
      console.log('Application schema applied.');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
