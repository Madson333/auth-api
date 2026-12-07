import { IPagination } from '../../../domain/common/pagination.interface';
import { IUser } from '../../../domain/user/interfaces/user.interface';
import { IUserRepositoryRead } from '../../../domain/user/repository/user.repository.read';
import { Muser } from '../../db/mongo/models/user.model';
import { IMUser } from '../../db/mongo/schema/user.schema';
import { HIDE_MONGO_INTERNAL_FIELDS } from '../../db/mongo/mongo.projection';

export class UserRepositoryRead implements IUserRepositoryRead {
  /**
   * Find a user by ID
   * @param id - The user's ID
   * @returns The user or null if not found
   */
  async findUserById(id: string): Promise<IUser | null> {
    return Muser.findOne({ id }, HIDE_MONGO_INTERNAL_FIELDS).lean<IUser>();
  }

  /**
   * Find a user by email
   * @param email - The user's email
   * @returns The user or null if not found
   */
  async findUserByEmail(email: string): Promise<IUser | null> {
    return Muser.findOne({ email }, HIDE_MONGO_INTERNAL_FIELDS).lean<IUser>();
  }

  /**
   * Find a user together with the password hash, for credential checks only.
   * This is the only read that brings the hash back (the schema hides it with
   * `select: false`). The projection is spelled out in `select` because mixing
   * `+passwordHash` with HIDE_MONGO_INTERNAL_FIELDS silently drops the hash.
   * @param email - The user's normalized email
   * @returns The public user and the hash, or null if not found
   */
  async findCredentialsByEmail(
    email: string,
  ): Promise<{ user: IUser; passwordHash: string } | null> {
    const found = await Muser.findOne({ email })
      .select('+passwordHash -_id -__v')
      .lean<IMUser>();
    if (!found) {
      return null;
    }

    const { id, name, role, createdAt, passwordHash } = found;
    return {
      user: { id, name, email: found.email, role, createdAt },
      passwordHash,
    };
  }

  /**
   * List users with pagination
   * @param filter - Optional filters for the query
   * @param pagination - Limit/offset applied to the query
   * @returns An array of users
   */
  async listUsers(
    filter: Partial<IUser>,
    pagination: IPagination,
  ): Promise<IUser[]> {
    return Muser.find(filter, HIDE_MONGO_INTERNAL_FIELDS)
      .skip(pagination.offset)
      .limit(pagination.limit)
      .lean<IUser[]>();
  }
}
