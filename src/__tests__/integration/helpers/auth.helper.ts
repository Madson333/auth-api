import supertest from 'supertest';
import { app } from '../../../../jest/setup-integration-tests';
import { env } from '../../../infrastructure/config/env';
import { JwtTokenService } from '../../../infrastructure/security/jwt.token-service';
import { EUserRole } from '../../../domain/user/enums/user.role.enum';

const tokenService = new JwtTokenService(
  env.jwtSecret,
  env.jwtExpiresInSeconds,
);

/**
 * `Authorization` header value for a user id and role, signed with the same
 * secret the app uses. Lets tests that seed users straight into the database
 * call protected routes without going through /auth/login.
 */
export async function bearerFor(
  userId: string,
  role: EUserRole,
): Promise<string> {
  return `Bearer ${await tokenService.sign({ sub: userId, role })}`;
}

/** Supertest calls that already carry the given Authorization header. */
export function as(authorization: string) {
  const request = supertest(app.app);
  return {
    get: (url: string) => request.get(url).set('Authorization', authorization),
    put: (url: string) => request.put(url).set('Authorization', authorization),
    delete: (url: string) =>
      request.delete(url).set('Authorization', authorization),
  };
}
