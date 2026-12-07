import * as jwt from 'jsonwebtoken';
import {
  ITokenPayload,
  ITokenService,
} from '../../domain/auth/interfaces/token.service.interface';
import { EUserRole } from '../../domain/user/enums/user.role.enum';
import { UnauthorizedError } from '../../domain/errors/unauthorized.error';

// Pinned on both sides: verifying with a fixed list is what blocks tokens
// forged with `alg: none` or with a different algorithm.
const ALGORITHM = 'HS256';

const INVALID_TOKEN_MESSAGE = 'Invalid or expired token';

const USER_ROLES: readonly string[] = Object.values(EUserRole);

function isTokenPayload(value: unknown): value is ITokenPayload {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { sub, role } = value as Record<string, unknown>;
  return (
    typeof sub === 'string' &&
    sub.length > 0 &&
    typeof role === 'string' &&
    USER_ROLES.includes(role)
  );
}

export class JwtTokenService implements ITokenService {
  constructor(
    private readonly secret: string,
    public readonly expiresInSeconds: number,
  ) {}

  async sign(payload: ITokenPayload): Promise<string> {
    return jwt.sign({ sub: payload.sub, role: payload.role }, this.secret, {
      algorithm: ALGORITHM,
      expiresIn: this.expiresInSeconds,
    });
  }

  async verify(token: string): Promise<ITokenPayload> {
    let decoded: string | jwt.JwtPayload;
    try {
      decoded = jwt.verify(token, this.secret, { algorithms: [ALGORITHM] });
    } catch (error) {
      // Only the library's own token errors mean "bad token" (401). Anything
      // else is a bug and must reach the error handler intact (500).
      if (error instanceof jwt.JsonWebTokenError) {
        throw new UnauthorizedError(INVALID_TOKEN_MESSAGE);
      }
      throw error;
    }

    if (!isTokenPayload(decoded)) {
      throw new UnauthorizedError(INVALID_TOKEN_MESSAGE);
    }
    return { sub: decoded.sub, role: decoded.role };
  }
}
