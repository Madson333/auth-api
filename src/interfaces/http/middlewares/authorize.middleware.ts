import { NextFunction, Request, RequestHandler, Response } from 'express';
import { ForbiddenError } from '../../../domain/errors/forbidden.error';
import { EUserRole } from '../../../domain/user/enums/user.role.enum';
import { getAuth } from './authenticate.middleware';

/**
 * Only callers with one of the given roles pass. Must run after
 * `authenticate`: no caller → 401, wrong role → 403.
 */
export function requireRole(...roles: EUserRole[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      const { role } = getAuth(req);
      if (!roles.includes(role)) {
        throw new ForbiddenError();
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * The caller may act on the user in `req.params.id` when it is themselves or
 * when they have one of the given roles. Checked before any lookup, so a 403
 * does not reveal whether the other user exists.
 */
export function requireSelfOrRole(...roles: EUserRole[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      const { userId, role } = getAuth(req);
      if (req.params.id !== userId && !roles.includes(role)) {
        throw new ForbiddenError();
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
