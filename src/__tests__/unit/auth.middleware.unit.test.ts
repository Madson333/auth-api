import { NextFunction, Request, Response } from 'express';
import {
  createAuthenticate,
  getAuth,
} from '../../interfaces/http/middlewares/authenticate.middleware';
import {
  requireRole,
  requireSelfOrRole,
} from '../../interfaces/http/middlewares/authorize.middleware';
import { ITokenService } from '../../domain/auth/interfaces/token.service.interface';
import { EUserRole } from '../../domain/user/enums/user.role.enum';
import { UnauthorizedError } from '../../domain/errors/unauthorized.error';
import { ForbiddenError } from '../../domain/errors/forbidden.error';

const USER_ID = 'user-1';
const OTHER_ID = 'user-2';

const buildRequest = (overrides: Partial<Request> = {}) =>
  ({ headers: {}, params: {}, ...overrides }) as Request;
const res = {} as Response;

let next: jest.MockedFunction<NextFunction>;
let tokenService: jest.Mocked<ITokenService>;

beforeEach(() => {
  next = jest.fn();
  tokenService = {
    sign: jest.fn(),
    verify: jest.fn(),
    expiresInSeconds: 900,
  };
});

const nextError = () => next.mock.calls[0]?.[0];

describe('When we authenticate a request', () => {
  const run = async (authorization?: string) => {
    const req = buildRequest({ headers: { authorization } });
    // RequestHandler is typed as returning void, but this one is async.
    await Promise.resolve(createAuthenticate(tokenService)(req, res, next));
    return req;
  };

  it.each([
    ['no Authorization header', undefined],
    ['an empty header', ''],
    ['another scheme', 'Basic dXNlcjpwYXNz'],
    ['the scheme without a token', 'Bearer'],
    ['the scheme with an empty token', 'Bearer '],
    ['extra parts', 'Bearer a b'],
  ])(
    'should pass a 401 to next and not verify anything when there is %s',
    async (_label, header) => {
      await run(header);

      expect(nextError()).toBeInstanceOf(UnauthorizedError);
      expect(tokenService.verify).not.toHaveBeenCalled();
    },
  );

  it('should pass the 401 from the token service to next when the token is invalid', async () => {
    tokenService.verify.mockRejectedValue(
      new UnauthorizedError('Invalid or expired token'),
    );

    const req = await run('Bearer forged.token.value');

    expect(nextError()).toBeInstanceOf(UnauthorizedError);
    expect(req.auth).toBeUndefined();
  });

  it('should expose the caller as req.auth and call next without error when the token is valid', async () => {
    tokenService.verify.mockResolvedValue({
      sub: USER_ID,
      role: EUserRole.USER,
    });

    const req = await run('Bearer valid.token.value');

    expect(tokenService.verify).toHaveBeenCalledWith('valid.token.value');
    expect(req.auth).toEqual({ userId: USER_ID, role: EUserRole.USER });
    expect(next).toHaveBeenCalledWith();
  });

  it('should accept the scheme in any case', async () => {
    tokenService.verify.mockResolvedValue({
      sub: USER_ID,
      role: EUserRole.USER,
    });

    await run('bearer valid.token.value');

    expect(next).toHaveBeenCalledWith();
  });
});

describe('When we read the authenticated caller', () => {
  it('should throw 401 when the route did not run authenticate', () => {
    expect(() => getAuth(buildRequest())).toThrow(UnauthorizedError);
  });
});

describe('When we require a role', () => {
  const adminOnly = requireRole(EUserRole.ADMIN);

  it('should pass a 401 to next when there is no authenticated caller', () => {
    adminOnly(buildRequest(), res, next);

    expect(nextError()).toBeInstanceOf(UnauthorizedError);
  });

  it('should pass a 403 to next when the caller has another role', () => {
    adminOnly(
      buildRequest({ auth: { userId: USER_ID, role: EUserRole.USER } }),
      res,
      next,
    );

    expect(nextError()).toBeInstanceOf(ForbiddenError);
  });

  it('should let the caller through when they have the role', () => {
    adminOnly(
      buildRequest({ auth: { userId: USER_ID, role: EUserRole.ADMIN } }),
      res,
      next,
    );

    expect(next).toHaveBeenCalledWith();
  });
});

describe('When we require the caller to be the user or have a role', () => {
  const selfOrAdmin = requireSelfOrRole(EUserRole.ADMIN);

  it('should pass a 401 to next when there is no authenticated caller', () => {
    selfOrAdmin(buildRequest({ params: { id: USER_ID } }), res, next);

    expect(nextError()).toBeInstanceOf(UnauthorizedError);
  });

  it('should let a user act on themselves', () => {
    selfOrAdmin(
      buildRequest({
        params: { id: USER_ID },
        auth: { userId: USER_ID, role: EUserRole.USER },
      }),
      res,
      next,
    );

    expect(next).toHaveBeenCalledWith();
  });

  it('should pass a 403 to next when a user acts on someone else', () => {
    selfOrAdmin(
      buildRequest({
        params: { id: OTHER_ID },
        auth: { userId: USER_ID, role: EUserRole.USER },
      }),
      res,
      next,
    );

    expect(nextError()).toBeInstanceOf(ForbiddenError);
  });

  it('should let an admin act on someone else', () => {
    selfOrAdmin(
      buildRequest({
        params: { id: OTHER_ID },
        auth: { userId: USER_ID, role: EUserRole.ADMIN },
      }),
      res,
      next,
    );

    expect(next).toHaveBeenCalledWith();
  });
});
