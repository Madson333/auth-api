import { NextFunction, Request, RequestHandler, Response } from 'express';
import { ITokenService } from '../../../domain/auth/interfaces/token.service.interface';
import { UnauthorizedError } from '../../../domain/errors/unauthorized.error';
import { EUserRole } from '../../../domain/user/enums/user.role.enum';

export interface IAuthContext {
  userId: string;
  role: EUserRole;
}

declare module 'express-serve-static-core' {
  interface Request {
    /** Set by the authenticate middleware; absent on public routes. */
    auth?: IAuthContext;
  }
}

const BEARER_SCHEME = 'bearer';

/**
 * Reads `Authorization: Bearer <token>`, verifies the token and exposes the
 * caller as `req.auth`. Any problem with the header or the token is a 401.
 */
export function createAuthenticate(tokenService: ITokenService): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const parts = req.headers.authorization?.split(' ') ?? [];
      const [scheme, token] = parts;
      if (
        parts.length !== 2 ||
        scheme.toLowerCase() !== BEARER_SCHEME ||
        !token
      ) {
        throw new UnauthorizedError('Missing or malformed authorization header');
      }

      const payload = await tokenService.verify(token);
      req.auth = { userId: payload.sub, role: payload.role };
      next();
    } catch (error) {
      // Express 4 does not catch rejections of async handlers.
      next(error);
    }
  };
}

/**
 * The authenticated caller of a protected route. Throwing here (instead of
 * using `req.auth!`) turns a route registered without `authenticate` into a
 * 401 instead of silently treating the caller as nobody.
 */
export function getAuth(req: Request): IAuthContext {
  if (!req.auth) {
    throw new UnauthorizedError();
  }
  return req.auth;
}
