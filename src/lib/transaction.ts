import type { PoolClient } from 'pg';
import { pool } from './db';

export async function transaction<T>(work: (client: PoolClient) => Promise<T>, actor?: string, consistentRead = false): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query(consistentRead ? 'BEGIN ISOLATION LEVEL REPEATABLE READ' : 'BEGIN');
    if (actor) await client.query("SELECT set_config('impactbridge.actor', $1, true)", [actor]);
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
