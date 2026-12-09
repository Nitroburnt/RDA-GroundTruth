import { loadEnvConfig } from '@next/env';
import { getMigrations } from 'better-auth/db/migration';
async function main(){loadEnvConfig(process.cwd());const {auth}=await import('../src/lib/auth');const migrations=await getMigrations(auth.options);await migrations.runMigrations();console.log('Better Auth schema migrated.');const {pool}=await import('../src/lib/db');await pool.end()}
main().catch(e=>{console.error('Better Auth migration failed:', e);process.exitCode=1});
