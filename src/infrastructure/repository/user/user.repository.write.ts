import { mongo } from 'mongoose';
import { IUser } from '../../../domain/user/interfaces/user.interface';
import { IUserRepositoryWrite } from '../../../domain/user/repository/user.repository.write';
import { ConflictError } from '../../../domain/errors/conflict.error';
import { Muser } from '../../db/mongo/models/user.model';
import { HIDE_MONGO_INTERNAL_FIELDS } from '../../db/mongo/mongo.projection';

const DUPLICATE_KEY_ERROR_CODE = 11000;

/**
 * The unique index is the real guarantee of email uniqueness: the service's
 * lookup-before-insert cannot stop two concurrent requests. This detects the
 * index violation so it can be translated into a domain error (409).
 */
function isDuplicateKeyError(error: unknown): boolean {
  return (
    error instanceof mongo.MongoServerError &&
    error.code === DUPLICATE_KEY_ERROR_CODE
  );
}

export class UserRepositoryWrite implements IUserRepositoryWrite {
  /**
   * Create a new user in the database
   * @param userData - The user data to create
   * @param passwordHash - The already hashed password
   * @returns The created user, without the password hash
   * @throws ConflictError when the email is already in use
   */
  async createUser(userData: IUser, passwordHash: string): Promise<IUser> {
    try {
      const createdUser = await Muser.create({
        ...userData,
        passwordHash,
      });
      return {
        id: createdUser.id,
        name: createdUser.name,
        email: createdUser.email,
        role: createdUser.role,
        createdAt: createdUser.createdAt,
      };
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictError('A user with this email already exists');
      }
      throw error;
    }
  }

  /**
   * Update a user by ID
   * @param id - The user's ID
   * @param updateData - The data to update
   * @returns The updated user or null if not found
   * @throws ConflictError when the new email is already in use
   */
  async updateUserById(
    id: string,
    updateData: Partial<IUser>,
  ): Promise<IUser | null> {
    try {
      // `return await` keeps the rejection inside the try block.
      return await Muser.findOneAndUpdate({ id }, updateData, {
        new: true,
        projection: HIDE_MONGO_INTERNAL_FIELDS,
      }).lean<IUser>();
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictError('A user with this email already exists');
      }
      throw error;
    }
  }

  /**
   * Delete a user by ID
   * @param id - The user's ID
   * @returns The deleted user or null if not found
   */
  async deleteUserById(id: string): Promise<IUser | null> {
    return Muser.findOneAndDelete(
      { id },
      { projection: HIDE_MONGO_INTERNAL_FIELDS },
    ).lean<IUser>();
  }
}
