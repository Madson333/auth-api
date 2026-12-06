import * as jwt from 'jsonwebtoken';
import { JwtTokenService } from '../../infrastructure/security/jwt.token-service';

const SECRET = 'unit-test-secret-with-at-least-32-chars';
const OTHER_SECRET = 'another-secret-with-at-least-32-characters';
const EXPIRES_IN_SECONDS = 900;
const USER_ID = '69bf15f0-e1f6-43bd-9813-1efa26468ce8';

describe('When we use the JwtTokenService', () => {
  const tokenService = new JwtTokenService(SECRET, EXPIRES_IN_SECONDS);

  it('should sign a token that verifies with the same secret and carries the subject', async () => {
    const token = await tokenService.sign({ sub: USER_ID });

    const payload = jwt.verify(token, SECRET, {
      algorithms: ['HS256'],
    }) as jwt.JwtPayload;
    expect(payload.sub).toBe(USER_ID);
  });

  it('should set the expiration to the configured number of seconds after issue', async () => {
    const token = await tokenService.sign({ sub: USER_ID });

    const payload = jwt.decode(token) as jwt.JwtPayload;
    expect(payload.exp).toBeDefined();
    expect(payload.iat).toBeDefined();
    expect(payload.exp! - payload.iat!).toBe(EXPIRES_IN_SECONDS);
  });

  it('should sign with the HS256 algorithm', async () => {
    const token = await tokenService.sign({ sub: USER_ID });

    const decoded = jwt.decode(token, { complete: true });
    expect(decoded?.header.alg).toBe('HS256');
  });

  it('should produce a token that is rejected when verified with another secret', async () => {
    const token = await tokenService.sign({ sub: USER_ID });

    expect(() =>
      jwt.verify(token, OTHER_SECRET, { algorithms: ['HS256'] }),
    ).toThrow(jwt.JsonWebTokenError);
  });

  it('should only put sub, iat and exp in the payload', async () => {
    const token = await tokenService.sign({ sub: USER_ID });

    const payload = jwt.decode(token) as jwt.JwtPayload;
    expect(Object.keys(payload).sort()).toEqual(['exp', 'iat', 'sub']);
  });

  it('should expose the configured expiration', () => {
    expect(tokenService.expiresInSeconds).toBe(EXPIRES_IN_SECONDS);
  });
});
