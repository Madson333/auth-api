import { UserService } from '../../domain/user/service/user.service';
import { IUserRepositoryRead } from '../../domain/user/repository/user.repository.read';
import { IUserRepositoryWrite } from '../../domain/user/repository/user.repository.write';
import { IUser } from '../../domain/user/interfaces/user.interface';
import { ConflictError } from '../../domain/errors/conflict.error';
import { NotFoundError } from '../../domain/errors/not-found.error';
import { IPasswordHasher } from '../../domain/common/password-hasher.interface';
import { IParamsCreateUser } from '../../domain/user/interfaces/user.service.interface';
import { EUserRole } from '../../domain/user/enums/user.role.enum';

const A_USER: IUser = {
  id: 'user-1',
  name: 'Whitebeard',
  email: 'whitebeard@email.com',
  role: EUserRole.USER,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

const PLAIN_PASSWORD = 'secret123';

// Deterministic fake: lets the tests assert exactly what reached the repository.
const FAKE_HASH_PREFIX = 'hashed:';

// The client only sends these three fields; id and createdAt are server-generated.
const NEW_USER: IParamsCreateUser = {
  name: A_USER.name,
  email: A_USER.email,
  password: PLAIN_PASSWORD,
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

let userRepositoryRead: jest.Mocked<IUserRepositoryRead>;
let userRepositoryWrite: jest.Mocked<IUserRepositoryWrite>;
let passwordHasher: jest.Mocked<IPasswordHasher>;
let userService: UserService;

beforeEach(() => {
  userRepositoryRead = {
    findUserById: jest.fn(),
    findUserByEmail: jest.fn(),
    listUsers: jest.fn(),
    findCredentialsByEmail: jest.fn(),
  };
  userRepositoryWrite = {
    createUser: jest.fn(),
    updateUserById: jest.fn(),
    deleteUserById: jest.fn(),
  };
  passwordHasher = {
    hash: jest.fn(async (plain: string) => `${FAKE_HASH_PREFIX}${plain}`),
    compare: jest.fn(
      async (plain: string, hash: string) =>
        hash === `${FAKE_HASH_PREFIX}${plain}`,
    ),
  };
  userService = new UserService({
    userRepositoryRead,
    userRepositoryWrite,
    passwordHasher,
  });
});

describe('When we create a user', () => {
  it('should create the user when the email is not in use', async () => {
    userRepositoryRead.findUserByEmail.mockResolvedValue(null);
    userRepositoryWrite.createUser.mockResolvedValue(A_USER);

    const createdUser = await userService.createUser(NEW_USER);

    expect(createdUser).toEqual(A_USER);
    expect(userRepositoryWrite.createUser).toHaveBeenCalledWith(
      expect.objectContaining({ name: A_USER.name, email: A_USER.email }),
      `${FAKE_HASH_PREFIX}${PLAIN_PASSWORD}`,
    );
  });

  it('should generate the id on the server as a UUID', async () => {
    userRepositoryRead.findUserByEmail.mockResolvedValue(null);
    userRepositoryWrite.createUser.mockResolvedValue(A_USER);

    await userService.createUser(NEW_USER);

    const [userArg] = userRepositoryWrite.createUser.mock.calls[0];
    expect(userArg.id).toMatch(UUID_REGEX);
  });

  it('should generate a different id for each user', async () => {
    userRepositoryRead.findUserByEmail.mockResolvedValue(null);
    userRepositoryWrite.createUser.mockResolvedValue(A_USER);

    await userService.createUser(NEW_USER);
    await userService.createUser({ ...NEW_USER, email: 'other@email.com' });

    const [[firstUser], [secondUser]] =
      userRepositoryWrite.createUser.mock.calls;
    expect(firstUser.id).not.toBe(secondUser.id);
  });

  it('should set createdAt on the server to the current time', async () => {
    userRepositoryRead.findUserByEmail.mockResolvedValue(null);
    userRepositoryWrite.createUser.mockResolvedValue(A_USER);
    const before = Date.now();

    await userService.createUser(NEW_USER);

    const [userArg] = userRepositoryWrite.createUser.mock.calls[0];
    expect(userArg.createdAt).toBeInstanceOf(Date);
    expect(userArg.createdAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(userArg.createdAt.getTime()).toBeLessThanOrEqual(Date.now());
  });

  it('should always create the account with the user role', async () => {
    userRepositoryRead.findUserByEmail.mockResolvedValue(null);
    userRepositoryWrite.createUser.mockResolvedValue(A_USER);

    await userService.createUser(NEW_USER);

    const [userArg] = userRepositoryWrite.createUser.mock.calls[0];
    expect(userArg.role).toBe(EUserRole.USER);
  });

  it('should ignore a role smuggled into the params (it is never read from the request)', async () => {
    userRepositoryRead.findUserByEmail.mockResolvedValue(null);
    userRepositoryWrite.createUser.mockResolvedValue(A_USER);

    await userService.createUser({
      ...NEW_USER,
      role: EUserRole.ADMIN,
    } as IParamsCreateUser);

    const [userArg] = userRepositoryWrite.createUser.mock.calls[0];
    expect(userArg.role).toBe(EUserRole.USER);
  });

  it('should hash the password and never send the plain password to the repository', async () => {
    userRepositoryRead.findUserByEmail.mockResolvedValue(null);
    userRepositoryWrite.createUser.mockResolvedValue(A_USER);

    await userService.createUser(NEW_USER);

    expect(passwordHasher.hash).toHaveBeenCalledWith(PLAIN_PASSWORD);
    const [userArg, hashArg] = userRepositoryWrite.createUser.mock.calls[0];
    expect(hashArg).not.toBe(PLAIN_PASSWORD);
    expect(userArg).not.toHaveProperty('password');
    expect(JSON.stringify(userArg)).not.toContain(PLAIN_PASSWORD);
  });

  it('should normalize the email before checking duplicates and before saving', async () => {
    userRepositoryRead.findUserByEmail.mockResolvedValue(null);
    userRepositoryWrite.createUser.mockResolvedValue(A_USER);

    await userService.createUser({ ...NEW_USER, email: '  Ana@X.COM ' });

    expect(userRepositoryRead.findUserByEmail).toHaveBeenCalledWith(
      'ana@x.com',
    );
    const [userArg] = userRepositoryWrite.createUser.mock.calls[0];
    expect(userArg.email).toBe('ana@x.com');
  });

  it('should throw ConflictError when the email is already in use', async () => {
    userRepositoryRead.findUserByEmail.mockResolvedValue(A_USER);

    await expect(userService.createUser(NEW_USER)).rejects.toThrow(
      ConflictError,
    );
    expect(userRepositoryWrite.createUser).not.toHaveBeenCalled();
  });

  it('should not spend a hash on a duplicate email', async () => {
    userRepositoryRead.findUserByEmail.mockResolvedValue(A_USER);

    await expect(userService.createUser(NEW_USER)).rejects.toThrow(
      ConflictError,
    );
    expect(passwordHasher.hash).not.toHaveBeenCalled();
  });

  it('should propagate a ConflictError raised by the repository (concurrent duplicate)', async () => {
    userRepositoryRead.findUserByEmail.mockResolvedValue(null);
    userRepositoryWrite.createUser.mockRejectedValue(
      new ConflictError('A user with this email already exists'),
    );

    await expect(userService.createUser(NEW_USER)).rejects.toThrow(
      ConflictError,
    );
  });
});

describe('When we get a user by ID', () => {
  it('should return the user when it exists', async () => {
    userRepositoryRead.findUserById.mockResolvedValue(A_USER);

    const user = await userService.getUserById(A_USER.id);

    expect(user).toEqual(A_USER);
    expect(userRepositoryRead.findUserById).toHaveBeenCalledWith(A_USER.id);
  });

  it('should throw NotFoundError when the user does not exist', async () => {
    userRepositoryRead.findUserById.mockResolvedValue(null);

    await expect(userService.getUserById('missing-id')).rejects.toThrow(
      NotFoundError,
    );
  });
});

describe('When we get a user by email', () => {
  it('should return the user when it exists', async () => {
    userRepositoryRead.findUserByEmail.mockResolvedValue(A_USER);

    const user = await userService.getUserByEmail(A_USER.email);

    expect(user).toEqual(A_USER);
    expect(userRepositoryRead.findUserByEmail).toHaveBeenCalledWith(
      A_USER.email,
    );
  });

  it('should normalize the email before searching', async () => {
    userRepositoryRead.findUserByEmail.mockResolvedValue(A_USER);

    await userService.getUserByEmail('  WhiteBeard@Email.COM ');

    expect(userRepositoryRead.findUserByEmail).toHaveBeenCalledWith(
      'whitebeard@email.com',
    );
  });

  it('should throw NotFoundError when the user does not exist', async () => {
    userRepositoryRead.findUserByEmail.mockResolvedValue(null);

    await expect(
      userService.getUserByEmail('missing@email.com'),
    ).rejects.toThrow(NotFoundError);
  });
});

describe('When we update a user', () => {
  it('should update and return the user when it exists', async () => {
    const updatedUser = { ...A_USER, name: 'Edward Newgate' };
    userRepositoryWrite.updateUserById.mockResolvedValue(updatedUser);

    const result = await userService.updateUserById({
      id: A_USER.id,
      userData: { name: 'Edward Newgate' },
    });

    expect(result).toEqual(updatedUser);
    expect(userRepositoryWrite.updateUserById).toHaveBeenCalledWith(A_USER.id, {
      name: 'Edward Newgate',
    });
  });

  it('should normalize the email when it is being updated', async () => {
    userRepositoryWrite.updateUserById.mockResolvedValue(A_USER);

    await userService.updateUserById({
      id: A_USER.id,
      userData: { email: '  New@Email.COM ' },
    });

    const [, userDataArg] = userRepositoryWrite.updateUserById.mock.calls[0];
    expect(userDataArg.email).toBe('new@email.com');
  });

  it('should update only the name without requiring or sending an email', async () => {
    userRepositoryWrite.updateUserById.mockResolvedValue(A_USER);

    await expect(
      userService.updateUserById({
        id: A_USER.id,
        userData: { name: 'Edward Newgate' },
      }),
    ).resolves.toEqual(A_USER);

    const [, userDataArg] = userRepositoryWrite.updateUserById.mock.calls[0];
    expect(userDataArg.name).toBe('Edward Newgate');
    expect(userDataArg.email).toBeUndefined();
  });

  it('should return what the repository returned, unchanged', async () => {
    const storedUser = { ...A_USER, name: 'Edward Newgate' };
    userRepositoryWrite.updateUserById.mockResolvedValue(storedUser);

    const result = await userService.updateUserById({
      id: A_USER.id,
      userData: { name: 'Edward Newgate' },
    });

    expect(result).toBe(storedUser);
  });

  it('should throw NotFoundError when the user does not exist', async () => {
    userRepositoryWrite.updateUserById.mockResolvedValue(null);

    await expect(
      userService.updateUserById({ id: 'missing-id', userData: {} }),
    ).rejects.toThrow(NotFoundError);
  });
});

describe('When we delete a user', () => {
  it('should delete and return the user when it exists', async () => {
    userRepositoryWrite.deleteUserById.mockResolvedValue(A_USER);

    const result = await userService.deleteUserById(A_USER.id);

    expect(result).toEqual(A_USER);
    expect(userRepositoryWrite.deleteUserById).toHaveBeenCalledWith(A_USER.id);
  });

  it('should throw NotFoundError when the user does not exist', async () => {
    userRepositoryWrite.deleteUserById.mockResolvedValue(null);

    await expect(userService.deleteUserById('missing-id')).rejects.toThrow(
      NotFoundError,
    );
  });
});

describe('When we list users', () => {
  it('should apply default pagination when none is provided', async () => {
    userRepositoryRead.listUsers.mockResolvedValue([A_USER]);

    const users = await userService.listUsers({ name: A_USER.name });

    expect(users).toEqual([A_USER]);
    expect(userRepositoryRead.listUsers).toHaveBeenCalledWith(
      { name: A_USER.name },
      { limit: 20, offset: 0 },
    );
  });

  it('should forward the pagination provided by the caller', async () => {
    userRepositoryRead.listUsers.mockResolvedValue([]);

    await userService.listUsers({}, { limit: 5, offset: 10 });

    expect(userRepositoryRead.listUsers).toHaveBeenCalledWith(
      {},
      { limit: 5, offset: 10 },
    );
  });
});

describe('When we verify credentials', () => {
  const STORED_HASH = `${FAKE_HASH_PREFIX}${PLAIN_PASSWORD}`;

  it('should normalize the email before looking the user up', async () => {
    userRepositoryRead.findCredentialsByEmail.mockResolvedValue(null);

    await userService.verifyCredentials('  WhiteBeard@Email.COM ', 'x');

    expect(userRepositoryRead.findCredentialsByEmail).toHaveBeenCalledWith(
      'whitebeard@email.com',
    );
  });

  it('should return the user when the password matches', async () => {
    userRepositoryRead.findCredentialsByEmail.mockResolvedValue({
      user: A_USER,
      passwordHash: STORED_HASH,
    });

    const result = await userService.verifyCredentials(
      A_USER.email,
      PLAIN_PASSWORD,
    );

    expect(result).toEqual(A_USER);
    expect(passwordHasher.compare).toHaveBeenCalledWith(
      PLAIN_PASSWORD,
      STORED_HASH,
    );
  });

  it('should never return the password hash', async () => {
    userRepositoryRead.findCredentialsByEmail.mockResolvedValue({
      user: A_USER,
      passwordHash: STORED_HASH,
    });

    const result = await userService.verifyCredentials(
      A_USER.email,
      PLAIN_PASSWORD,
    );

    expect(result).not.toHaveProperty('passwordHash');
    expect(JSON.stringify(result)).not.toContain(STORED_HASH);
  });

  it('should return null when the password is wrong', async () => {
    userRepositoryRead.findCredentialsByEmail.mockResolvedValue({
      user: A_USER,
      passwordHash: STORED_HASH,
    });

    const result = await userService.verifyCredentials(
      A_USER.email,
      'wrong-password',
    );

    expect(result).toBeNull();
  });

  it('should return null when the email is unknown', async () => {
    userRepositoryRead.findCredentialsByEmail.mockResolvedValue(null);

    const result = await userService.verifyCredentials(
      'nobody@email.com',
      PLAIN_PASSWORD,
    );

    expect(result).toBeNull();
  });

  it('should still run a password comparison when the email is unknown (same timing)', async () => {
    userRepositoryRead.findCredentialsByEmail.mockResolvedValue(null);

    await userService.verifyCredentials('nobody@email.com', PLAIN_PASSWORD);

    expect(passwordHasher.compare).toHaveBeenCalledTimes(1);
    const [plainArg, hashArg] = passwordHasher.compare.mock.calls[0];
    expect(plainArg).toBe(PLAIN_PASSWORD);
    expect(hashArg).toEqual(expect.stringMatching(/^hashed:/));
  });

  it('should compute the dummy hash only once, even for concurrent calls', async () => {
    userRepositoryRead.findCredentialsByEmail.mockResolvedValue(null);

    await Promise.all([
      userService.verifyCredentials('a@email.com', 'x'),
      userService.verifyCredentials('b@email.com', 'y'),
      userService.verifyCredentials('c@email.com', 'z'),
    ]);

    expect(passwordHasher.hash).toHaveBeenCalledTimes(1);
  });
});
