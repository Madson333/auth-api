import { IUserRepositoryRead } from '../repository/user.repository.read';
import { IUserRepositoryWrite } from '../repository/user.repository.write';
import { IUser } from '../interfaces/user.interface';
import {
  IParamsCreateUser,
  IParamsUpdateUser,
  IParamsUserService,
  IUserService,
} from '../interfaces/user.service.interface';
import { ConflictError } from '../../errors/conflict.error';
import { NotFoundError } from '../../errors/not-found.error';
import { IPagination } from '../../common/pagination.interface';
import { User } from '../user.entity';
import { formatEmail } from '../user.email';
import { IPasswordHasher } from '../../common/password-hasher.interface';
import { randomUUID } from 'node:crypto';
import { EUserRole } from '../enums/user.role.enum';

const DEFAULT_LIST_LIMIT = 20;
const DEFAULT_LIST_OFFSET = 0;

// Plain text hashed once to get a dummy hash; its value is irrelevant.
const DUMMY_PASSWORD = 'timing-equalizer-not-a-real-password';

export class UserService implements IUserService {
  private userRepositoryRead: IUserRepositoryRead;
  private userRepositoryWrite: IUserRepositoryWrite;
  private passwordHasher: IPasswordHasher;
  private dummyHashPromise?: Promise<string>;

  constructor({
    userRepositoryRead,
    userRepositoryWrite,
    passwordHasher,
  }: IParamsUserService) {
    this.userRepositoryRead = userRepositoryRead;
    this.userRepositoryWrite = userRepositoryWrite;
    this.passwordHasher = passwordHasher;
  }

  /**
   * Create a new user
   * @param params - The user data to create
   * @returns The created user
   * @throws ConflictError when a user with the same email already exists
   */
  async createUser(params: IParamsCreateUser): Promise<IUser> {
    const formattedEmail = formatEmail(params.email);

    const existingUser =
      await this.userRepositoryRead.findUserByEmail(formattedEmail);
    if (existingUser) {
      throw new ConflictError('A user with this email already exists');
    }

    const hashedPassword = await this.passwordHasher.hash(params.password);

    const id = randomUUID();
    const createdAt = new Date();

    // Self sign-up always creates a regular user; the role is never taken
    // from the request (admins are promoted outside the public API).
    const user = new User(
      id,
      params.name,
      formattedEmail,
      EUserRole.USER,
      createdAt,
    );

    return this.userRepositoryWrite.createUser(user, hashedPassword);
  }

  /**
   * Get a user by ID
   * @param id - The user's ID
   * @returns The user
   * @throws NotFoundError when the user does not exist
   */
  async getUserById(id: string): Promise<IUser> {
    const user = await this.userRepositoryRead.findUserById(id);
    if (!user) {
      throw new NotFoundError('User not found');
    }
    return user;
  }

  /**
   * Get a user by email
   * @param email - The user's email
   * @returns The user
   * @throws NotFoundError when the user does not exist
   */
  async getUserByEmail(email: string): Promise<IUser> {
    const formattedEmail = formatEmail(email);
    const user = await this.userRepositoryRead.findUserByEmail(formattedEmail);
    if (!user) {
      throw new NotFoundError('User not found');
    }

    return user;
  }

  /**
   * Update a user's information by ID
   * @param params - The user's ID and the data to update
   * @returns The updated user
   * @throws NotFoundError when the user does not exist
   */
  async updateUserById(params: IParamsUpdateUser): Promise<IUser> {
    const updatedUser = await this.userRepositoryWrite.updateUserById(
      params.id,
      {
        ...params.userData,
        email: params.userData.email
          ? formatEmail(params.userData.email)
          : undefined,
      },
    );
    if (!updatedUser) {
      throw new NotFoundError('User not found');
    }

    return updatedUser;
  }

  /**
   * Delete a user by ID
   * @param id - The user's ID
   * @returns The deleted user
   * @throws NotFoundError when the user does not exist
   */
  async deleteUserById(id: string): Promise<IUser> {
    const deletedUser = await this.userRepositoryWrite.deleteUserById(id);
    if (!deletedUser) {
      throw new NotFoundError('User not found');
    }
    return deletedUser;
  }

  /**
   * List users with optional filters and pagination
   * @param filter - Filters for the query
   * @param pagination - Optional limit/offset (defaults: 20/0)
   * @returns An array of users
   */
  async listUsers(
    filter: Partial<IUser> = {},
    pagination: Partial<IPagination> = {},
  ): Promise<IUser[]> {
    const { limit = DEFAULT_LIST_LIMIT, offset = DEFAULT_LIST_OFFSET } =
      pagination;
    return this.userRepositoryRead.listUsers(filter, { limit, offset });
  }

  /**
   * Check an email/password pair. Unknown email and wrong password both return
   * null and take the same time (bcrypt runs in both paths), so callers cannot
   * tell which one happened.
   * @param email - The email sent by the client (normalized here)
   * @param password - The plain-text password sent by the client
   * @returns The user when the credentials match, otherwise null
   */
  async verifyCredentials(
    email: string,
    password: string,
  ): Promise<IUser | null> {
    const credentials = await this.userRepositoryRead.findCredentialsByEmail(
      formatEmail(email),
    );

    if (!credentials) {
      await this.passwordHasher.compare(password, await this.getDummyHash());
      return null;
    }

    const passwordMatches = await this.passwordHasher.compare(
      password,
      credentials.passwordHash,
    );
    return passwordMatches ? credentials.user : null;
  }

  /**
   * Hash generated with the configured hasher, so it has the same cost as the
   * real ones. The promise (not the string) is cached so concurrent calls share
   * a single hash computation.
   */
  private getDummyHash(): Promise<string> {
    if (!this.dummyHashPromise) {
      this.dummyHashPromise = this.passwordHasher.hash(DUMMY_PASSWORD);
    }
    return this.dummyHashPromise;
  }
}
