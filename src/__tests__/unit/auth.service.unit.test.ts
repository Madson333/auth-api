import { AuthService } from '../../domain/auth/service/auth.service';
import { IUserService } from '../../domain/user/interfaces/user.service.interface';
import { IUser } from '../../domain/user/interfaces/user.interface';
import { ConflictError } from '../../domain/errors/conflict.error';
import { UnauthorizedError } from '../../domain/errors/unauthorized.error';
import { ITokenService } from '../../domain/auth/interfaces/token.service.interface';
import { EUserRole } from '../../domain/user/enums/user.role.enum';

const REGISTER_PARAMS = {
  name: 'Whitebeard',
  email: 'whitebeard@email.com',
  password: 'secret123',
};

const CREATED_USER: IUser = {
  id: '3f0c2f8e-1d2b-4c5a-9e7f-0a1b2c3d4e5f',
  name: 'Whitebeard',
  email: 'whitebeard@email.com',
  role: EUserRole.USER,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

const LOGIN_PARAMS = {
  email: 'whitebeard@email.com',
  password: 'secret123',
};

const SIGNED_TOKEN = 'signed.jwt.token';
const EXPIRES_IN_SECONDS = 900;

let userService: jest.Mocked<IUserService>;
let tokenService: jest.Mocked<ITokenService>;
let authService: AuthService;

beforeEach(() => {
  userService = {
    createUser: jest.fn(),
    getUserById: jest.fn(),
    getUserByEmail: jest.fn(),
    updateUserById: jest.fn(),
    deleteUserById: jest.fn(),
    listUsers: jest.fn(),
    verifyCredentials: jest.fn(),
  };
  tokenService = {
    sign: jest.fn().mockResolvedValue(SIGNED_TOKEN),
    verify: jest.fn(),
    expiresInSeconds: EXPIRES_IN_SECONDS,
  };
  authService = new AuthService({ userService, tokenService });
});

describe('When we register a new account', () => {
  it('should delegate the creation to the user service with only name, email and password', async () => {
    userService.createUser.mockResolvedValue(CREATED_USER);

    await authService.register(REGISTER_PARAMS);

    // Exact match: the register must not add id/createdAt (UserService owns
    // that rule) nor anything else the client did not send.
    expect(userService.createUser).toHaveBeenCalledTimes(1);
    expect(userService.createUser).toHaveBeenCalledWith(REGISTER_PARAMS);
  });

  it('should return the user created by the user service, unchanged', async () => {
    userService.createUser.mockResolvedValue(CREATED_USER);

    const result = await authService.register(REGISTER_PARAMS);

    expect(result).toBe(CREATED_USER);
  });

  it('should propagate a ConflictError when the email is already in use', async () => {
    userService.createUser.mockRejectedValue(
      new ConflictError('A user with this email already exists'),
    );

    await expect(authService.register(REGISTER_PARAMS)).rejects.toThrow(
      ConflictError,
    );
  });

  it('should not call any other user service method', async () => {
    userService.createUser.mockResolvedValue(CREATED_USER);

    await authService.register(REGISTER_PARAMS);

    expect(userService.getUserByEmail).not.toHaveBeenCalled();
    expect(userService.updateUserById).not.toHaveBeenCalled();
  });
});

describe('When we log in', () => {
  it('should check the credentials with the email and password sent', async () => {
    userService.verifyCredentials.mockResolvedValue(CREATED_USER);

    await authService.login(LOGIN_PARAMS);

    expect(userService.verifyCredentials).toHaveBeenCalledWith(
      LOGIN_PARAMS.email,
      LOGIN_PARAMS.password,
    );
  });

  it('should sign a token with only the user id (sub) and role', async () => {
    userService.verifyCredentials.mockResolvedValue(CREATED_USER);

    await authService.login(LOGIN_PARAMS);

    expect(tokenService.sign).toHaveBeenCalledWith({
      sub: CREATED_USER.id,
      role: EUserRole.USER,
    });
  });

  it('should put the admin role in the token of an admin', async () => {
    userService.verifyCredentials.mockResolvedValue({
      ...CREATED_USER,
      role: EUserRole.ADMIN,
    });

    await authService.login(LOGIN_PARAMS);

    expect(tokenService.sign).toHaveBeenCalledWith({
      sub: CREATED_USER.id,
      role: EUserRole.ADMIN,
    });
  });

  it('should return the token as a Bearer token with its lifetime', async () => {
    userService.verifyCredentials.mockResolvedValue(CREATED_USER);

    const result = await authService.login(LOGIN_PARAMS);

    expect(result).toEqual({
      accessToken: SIGNED_TOKEN,
      tokenType: 'Bearer',
      expiresIn: EXPIRES_IN_SECONDS,
    });
  });

  it('should throw UnauthorizedError and not sign a token when the credentials are invalid', async () => {
    userService.verifyCredentials.mockResolvedValue(null);

    await expect(authService.login(LOGIN_PARAMS)).rejects.toThrow(
      UnauthorizedError,
    );
    expect(tokenService.sign).not.toHaveBeenCalled();
  });

  it('should use a generic message that does not say which part was wrong', async () => {
    userService.verifyCredentials.mockResolvedValue(null);

    await expect(authService.login(LOGIN_PARAMS)).rejects.toThrow(
      'Invalid email or password',
    );
  });

  it('should not look the user up through getUserByEmail (it would leak a 404)', async () => {
    userService.verifyCredentials.mockResolvedValue(null);

    await expect(authService.login(LOGIN_PARAMS)).rejects.toThrow();
    expect(userService.getUserByEmail).not.toHaveBeenCalled();
  });
});
