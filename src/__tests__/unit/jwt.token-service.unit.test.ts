import * as jwt from 'jsonwebtoken';
import { JwtTokenService } from '../../infrastructure/security/jwt.token-service';
import { EUserRole } from '../../domain/user/enums/user.role.enum';
import { UnauthorizedError } from '../../domain/errors/unauthorized.error';

const SECRET = 'unit-test-secret-with-at-least-32-chars';
const OTHER_SECRET = 'another-secret-with-at-least-32-characters';
const EXPIRES_IN_SECONDS = 900;
const USER_ID = '69bf15f0-e1f6-43bd-9813-1efa26468ce8';
const PAYLOAD = { sub: USER_ID, role: EUserRole.USER };

const base64Url = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

describe('When we use the JwtTokenService', () => {
  const tokenService = new JwtTokenService(SECRET, EXPIRES_IN_SECONDS);

  describe('When we sign a token', () => {
    it('should sign a token that verifies with the same secret and carries the subject and role', async () => {
      const token = await tokenService.sign(PAYLOAD);

      const payload = jwt.verify(token, SECRET, {
        algorithms: ['HS256'],
      }) as jwt.JwtPayload;
      expect(payload.sub).toBe(USER_ID);
      expect(payload.role).toBe(EUserRole.USER);
    });

    it('should set the expiration to the configured number of seconds after issue', async () => {
      const token = await tokenService.sign(PAYLOAD);

      const payload = jwt.decode(token) as jwt.JwtPayload;
      expect(payload.exp).toBeDefined();
      expect(payload.iat).toBeDefined();
      expect(payload.exp! - payload.iat!).toBe(EXPIRES_IN_SECONDS);
    });

    it('should sign with the HS256 algorithm', async () => {
      const token = await tokenService.sign(PAYLOAD);

      const decoded = jwt.decode(token, { complete: true });
      expect(decoded?.header.alg).toBe('HS256');
    });

    it('should produce a token that is rejected when verified with another secret', async () => {
      const token = await tokenService.sign(PAYLOAD);

      expect(() =>
        jwt.verify(token, OTHER_SECRET, { algorithms: ['HS256'] }),
      ).toThrow(jwt.JsonWebTokenError);
    });

    it('should only put sub, role, iat and exp in the payload', async () => {
      const token = await tokenService.sign({
        ...PAYLOAD,
        email: 'leak@email.com',
      } as typeof PAYLOAD);

      const payload = jwt.decode(token) as jwt.JwtPayload;
      expect(Object.keys(payload).sort()).toEqual(['exp', 'iat', 'role', 'sub']);
    });

    it('should expose the configured expiration', () => {
      expect(tokenService.expiresInSeconds).toBe(EXPIRES_IN_SECONDS);
    });
  });

  describe('When we verify a token', () => {
    it('should return the subject and role of a token it signed', async () => {
      const token = await tokenService.sign({
        sub: USER_ID,
        role: EUserRole.ADMIN,
      });

      await expect(tokenService.verify(token)).resolves.toEqual({
        sub: USER_ID,
        role: EUserRole.ADMIN,
      });
    });

    it('should reject a token signed with another secret', async () => {
      const token = jwt.sign(PAYLOAD, OTHER_SECRET, { algorithm: 'HS256' });

      await expect(tokenService.verify(token)).rejects.toThrow(
        UnauthorizedError,
      );
    });

    it('should reject an expired token', async () => {
      const issuedAt = Math.floor(Date.now() / 1000) - 120;
      const token = jwt.sign(
        { ...PAYLOAD, iat: issuedAt, exp: issuedAt + 60 },
        SECRET,
        { algorithm: 'HS256' },
      );

      await expect(tokenService.verify(token)).rejects.toThrow(
        UnauthorizedError,
      );
    });

    it('should reject a token whose payload was changed after signing', async () => {
      const token = await tokenService.sign(PAYLOAD);
      const [header, , signature] = token.split('.');
      const forgedPayload = base64Url({ ...PAYLOAD, role: EUserRole.ADMIN });

      await expect(
        tokenService.verify(`${header}.${forgedPayload}.${signature}`),
      ).rejects.toThrow(UnauthorizedError);
    });

    it('should reject an unsigned token (alg: none)', async () => {
      const header = base64Url({ alg: 'none', typ: 'JWT' });
      const payload = base64Url({
        ...PAYLOAD,
        exp: Math.floor(Date.now() / 1000) + 600,
      });

      await expect(
        tokenService.verify(`${header}.${payload}.`),
      ).rejects.toThrow(UnauthorizedError);
    });

    it('should reject a token signed with the same secret but another algorithm', async () => {
      const token = jwt.sign(PAYLOAD, SECRET, { algorithm: 'HS512' });

      await expect(tokenService.verify(token)).rejects.toThrow(
        UnauthorizedError,
      );
    });

    it.each([
      ['no role', { sub: USER_ID }],
      ['an unknown role', { sub: USER_ID, role: 'superadmin' }],
      ['no subject', { role: EUserRole.USER }],
      ['an empty subject', { sub: '', role: EUserRole.USER }],
    ])(
      'should reject a validly signed token with %s',
      async (_label, payload) => {
        const token = jwt.sign(payload, SECRET, { algorithm: 'HS256' });

        await expect(tokenService.verify(token)).rejects.toThrow(
          UnauthorizedError,
        );
      },
    );

    it('should reject a string that is not a JWT', async () => {
      await expect(tokenService.verify('not-a-jwt')).rejects.toThrow(
        UnauthorizedError,
      );
    });

    it('should use a message that does not explain why the token failed', async () => {
      await expect(tokenService.verify('not-a-jwt')).rejects.toThrow(
        'Invalid or expired token',
      );
    });
  });
});
