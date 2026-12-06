/**
 * Central, fail-fast access to environment variables. Import this instead of
 * reading process.env directly — missing required variables abort the boot
 * with a clear message instead of failing later at runtime.
 */
function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function intEnv(
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const value = process.env[name];
  if (!value) {
    return fallback;
  }

  const intValue = parseInt(value, 10);

  if (intValue.toString() !== value) {
    throw new Error(`Environment variable ${name} must be an integer`);
  }
  if (intValue < min || intValue > max) {
    throw new Error(
      `Environment variable ${name} must be between ${min} and ${max}`,
    );
  }
  return intValue;
}

function secretEnv(name: string, minLength: number): string {
  const value = requireEnv(name);
  if (value.length < minLength) {
    throw new Error(
      `Environment variable ${name} must be at least ${minLength} characters long`,
    );
  }
  return value;
}

export const env = {
  port: intEnv('PORT', 3000, 1, 65535),
  databaseUri: requireEnv('DATABASE_URI'),
  bcryptCost: intEnv('BCRYPT_COST', 12, 4, 31),
  jwtSecret: secretEnv('JWT_SECRET', 32),
  jwtExpiresInSeconds: intEnv('JWT_EXPIRES_IN_SECONDS', 900, 60, 3600),
};
