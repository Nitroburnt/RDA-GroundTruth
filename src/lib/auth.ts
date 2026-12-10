import { betterAuth } from 'better-auth';
import { pool } from './db';
import { trustedOrigins } from './origin';
export const auth = betterAuth({
  database: pool,
  trustedOrigins: trustedOrigins(),
  emailAndPassword: { enabled: true, disableSignUp: true, requireEmailVerification: false },
});
