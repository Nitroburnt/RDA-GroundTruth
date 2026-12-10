const LOCAL_SUBDOMAIN = /^[a-z0-9-]+\.localhost$/i;

function configuredBase(fallbackUrl?: string): URL | null {
  const raw = process.env.BETTER_AUTH_URL || fallbackUrl;
  if (!raw) return null;
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

/** Return Better Auth trustedOrigins entries for the configured origin (plus *.localhost when on localhost). */
export function trustedOrigins(): string[] {
  const base = configuredBase();
  if (!base) return [];
  if (base.hostname !== 'localhost') return [base.origin];
  const port = base.port ? `:${base.port}` : '';
  return [base.origin, `${base.protocol}//*.localhost${port}`];
}

/** Check whether an Origin header matches the configured origin or a same-port *.localhost subdomain. */
export function isAllowedOrigin(origin: string | null, requestUrl: string): boolean {
  if (!origin) return false;
  const base = configuredBase(requestUrl);
  if (!base) return false;
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (parsed.origin === base.origin) return true;
  return (
    base.hostname === 'localhost' &&
    parsed.protocol === base.protocol &&
    parsed.port === base.port &&
    LOCAL_SUBDOMAIN.test(parsed.hostname)
  );
}
