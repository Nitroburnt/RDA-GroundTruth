import { loadEnvConfig } from '@next/env';
import { betterAuth } from 'better-auth';
import { Pool } from 'pg';
import { z } from 'zod';

async function main() {
  loadEnvConfig(process.cwd());
  const [organizationName,email,accountName] = process.argv.slice(2).map(value=>value.trim());
  const password = process.env.IMPACTBRIDGE_RECEIVER_PASSWORD;
  if (!organizationName || !z.email().safeParse(email).success || !accountName || !password || password.length<12 || password.length>128) {
    throw new Error('Provide the organization name, account email, and display name as arguments, and a 12–128 character password in IMPACTBRIDGE_RECEIVER_PASSWORD.');
  }
  const db = new Pool({connectionString:process.env.DATABASE_URL});
  const adminAuth = betterAuth({database:db,emailAndPassword:{enabled:true,autoSignIn:false}});
  const login = email.toLowerCase();
  try {
    const organization = await db.query<{id:string}>(`SELECT id FROM receiver_organizations WHERE lower(trim(name))=lower($1)`,[organizationName]);
    const receiverId = organization.rows[0]?.id;
    if (!receiverId) throw new Error('Create the receiver organization in Operations before provisioning its account.');
    const existing = await db.query('SELECT 1 FROM "user" WHERE lower(email)=$1',[login]);
    if (existing.rowCount) throw new Error('An account with that email already exists.');

    const {user} = await adminAuth.api.signUpEmail({body:{name:accountName,email:login,password}});
    try {
      await db.query(`INSERT INTO profiles(user_id,role,receiver_id) VALUES($1,'RECEIVER',$2)`,[user.id,receiverId]);
    } catch (error) {
      const {internalAdapter} = await adminAuth.$context;
      await internalAdapter.deleteUser(user.id);
      throw error;
    }
    console.log(`Receiver account created for ${organizationName}.`);
  } finally {
    await db.end();
  }
}

main().catch(error=>{console.error(error instanceof Error ? error.message : 'Receiver account creation failed.');process.exitCode=1;});
