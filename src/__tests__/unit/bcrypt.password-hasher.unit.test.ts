import { describe, expect, it } from '@jest/globals';
import { BcryptPasswordHasher } from '../../infrastructure/security/bcrypt.password-hasher';

// Lowest cost bcrypt accepts: keeps the suite fast while still running real bcrypt.
const TEST_COST = 4;
const PASSWORD = 'correct horse battery staple';

describe('When we use the BcryptPasswordHasher', () => {
  const hasher = new BcryptPasswordHasher(TEST_COST);

  it('should return a bcrypt hash that is different from the password', async () => {
    const hashed = await hasher.hash(PASSWORD);

    expect(hashed).not.toBe(PASSWORD);
    expect(hashed).toMatch(/^\$2[aby]\$/);
  });

  it('should embed the configured cost in the hash', async () => {
    const hashed = await hasher.hash(PASSWORD);

    expect(hashed).toMatch(/^\$2[aby]\$04\$/);
  });

  it('should produce different hashes for the same password (random salt)', async () => {
    const first = await hasher.hash(PASSWORD);
    const second = await hasher.hash(PASSWORD);

    expect(first).not.toBe(second);
  });

  it('should return true when comparing the right password', async () => {
    const hashed = await hasher.hash(PASSWORD);

    await expect(hasher.compare(PASSWORD, hashed)).resolves.toBe(true);
  });

  it('should return false when comparing a wrong password', async () => {
    const hashed = await hasher.hash(PASSWORD);

    await expect(hasher.compare('wrong password', hashed)).resolves.toBe(false);
  });

  it('should be case-sensitive when comparing', async () => {
    const hashed = await hasher.hash(PASSWORD);

    await expect(hasher.compare(PASSWORD.toUpperCase(), hashed)).resolves.toBe(
      false,
    );
  });
});
