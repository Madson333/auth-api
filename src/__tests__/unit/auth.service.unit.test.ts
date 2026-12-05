import { AuthService } from '../../domain/auth/service/auth.service';
import { IUserService } from '../../domain/user/interfaces/user.service.interface';
import { IUser } from '../../domain/user/interfaces/user.interface';
import { ConflictError } from '../../domain/errors/conflict.error';

const REGISTER_PARAMS = {
  name: 'Whitebeard',
  email: 'whitebeard@email.com',
  password: 'secret123',
};

const CREATED_USER: IUser = {
  id: '3f0c2f8e-1d2b-4c5a-9e7f-0a1b2c3d4e5f',
  name: 'Whitebeard',
  email: 'whitebeard@email.com',
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

let userService: jest.Mocked<IUserService>;
let authService: AuthService;

beforeEach(() => {
  userService = {
    createUser: jest.fn(),
    getUserById: jest.fn(),
    getUserByEmail: jest.fn(),
    updateUserById: jest.fn(),
    deleteUserById: jest.fn(),
    listUsers: jest.fn(),
  };
  authService = new AuthService({ userService });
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
