import mongoose from 'mongoose';
import { Muser } from '../../infrastructure/db/mongo/models/user.model';
import { IUser } from '../../domain/user/interfaces/user.interface';
import { EUserRole } from '../../domain/user/enums/user.role.enum';
import { as, bearerFor } from './helpers/auth.helper';

const SEED_PASSWORD_HASH = '$2b$04$seeded-hash-for-tests';

let existingUser: IUser;
// The user acting on themselves, and an admin for the cases that touch other
// ids (a regular user would get 403 before the lookup).
let selfAuth: string;
let adminAuth: string;

beforeEach(async () => {
  existingUser = {
    id: new mongoose.Types.ObjectId().toHexString(),
    email: `delete-${Date.now()}@email.com`,
    name: 'Whitebeard',
    role: EUserRole.USER,
    createdAt: new Date(),
  };
  selfAuth = await bearerFor(existingUser.id, EUserRole.USER);
  adminAuth = await bearerFor(
    new mongoose.Types.ObjectId().toHexString(),
    EUserRole.ADMIN,
  );
  // Seeded straight into the database (the service is not involved), so
  // any string satisfies the required hash.
  await Muser.create({ ...existingUser, passwordHash: SEED_PASSWORD_HASH });
});

describe('When we delete an existing user', () => {
  it('should return 200 and remove the user from the database', async () => {
    const { body, statusCode } = await as(selfAuth).delete(
      `/users/${existingUser.id}`,
    );

    expect(statusCode).toBe(200);
    expect(body).toMatchObject({ message: 'User deleted successfully' });

    const userInDb = await Muser.findOne({ id: existingUser.id });
    expect(userInDb).toBeNull();
  });
});

describe('When we delete a user that does not exist', () => {
  it('should return 404 with the contract error shape', async () => {
    const { body, statusCode } = await as(adminAuth).delete(
      `/users/${new mongoose.Types.ObjectId().toHexString()}`,
    );

    expect(statusCode).toBe(404);
    expect(body).toMatchObject({ message: 'User not found', status: 404 });
  });
});
