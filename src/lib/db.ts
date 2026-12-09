import { Pool } from 'pg';
const globalPool = globalThis as typeof globalThis & { impactbridgePool?: Pool };
export const pool = globalPool.impactbridgePool ?? new Pool({ connectionString: process.env.DATABASE_URL });
if (process.env.NODE_ENV !== 'production') globalPool.impactbridgePool = pool;
