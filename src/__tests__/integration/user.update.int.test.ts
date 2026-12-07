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
    email: `update-${Date.now()}@email.com`,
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

describe('When we update an existing user', () => {
  it('should return 200 with the updated user and persist the change', async () => {
    const { body, statusCode } = await as(selfAuth)
      .put(`/users/${existingUser.id}`)
      .send({ name: 'Edward Newgate' });

    expect(statusCode).toBe(200);
    expect(body.name).toBe('Edward Newgate');
    expect(body.email).toBe(existingUser.email);
    expect(body._id).toBeUndefined();

    const userInDb = await Muser.findOne({ id: existingUser.id });
    expect(userInDb?.name).toBe('Edward Newgate');
  });
});

describe('When we update a user that does not exist', () => {
  it('should return 404 with the contract error shape', async () => {
    const { body, statusCode } = await as(adminAuth)
      .put(`/users/${new mongoose.Types.ObjectId().toHexString()}`)
      .send({ name: 'Nobody' });

    expect(statusCode).toBe(404);
    expect(body).toMatchObject({ message: 'User not found', status: 404 });
  });
});

describe('When we update only the name', () => {
  it('should keep the email and the password hash untouched', async () => {
    const { body, statusCode } = await as(selfAuth)
      .put(`/users/${existingUser.id}`)
      .send({ name: 'Edward Newgate' });

    expect(statusCode).toBe(200);
    expect(body.email).toBe(existingUser.email);

    const userInDb = await Muser.findOne({ id: existingUser.id })
      .select('+passwordHash')
      .lean();
    expect(userInDb?.email).toBe(existingUser.email);
    expect(userInDb?.passwordHash).toBe(SEED_PASSWORD_HASH);
  });

  it('should never return the password hash', async () => {
    const { body } = await as(selfAuth)
      .put(`/users/${existingUser.id}`)
      .send({ name: 'Edward Newgate' });

    expect(body).not.toHaveProperty('passwordHash');
  });
});

describe('When we update the email with uppercase letters', () => {
  it('should store and return the email in lowercase', async () => {
    const newEmail = `New.${new mongoose.Types.ObjectId().toHexString()}@Email.COM`;

    const { body, statusCode } = await as(selfAuth)
      .put(`/users/${existingUser.id}`)
      .send({ email: newEmail });

    expect(statusCode).toBe(200);
    expect(body.email).toBe(newEmail.toLowerCase());

    const userInDb = await Muser.findOne({ id: existingUser.id }).lean();
    expect(userInDb?.email).toBe(newEmail.toLowerCase());
  });
});

describe('When we update the email to one already in use', () => {
  it('should return 409 with the contract error shape and keep the original email', async () => {
    const otherUser = {
      id: new mongoose.Types.ObjectId().toHexString(),
      email: `other-${new mongoose.Types.ObjectId().toHexString()}@email.com`,
      name: 'Marco',
      createdAt: new Date(),
      passwordHash: SEED_PASSWORD_HASH,
    };
    await Muser.create(otherUser);

    const { body, statusCode } = await as(selfAuth)
      .put(`/users/${existingUser.id}`)
      .send({ email: otherUser.email.toUpperCase() });

    expect(statusCode).toBe(409);
    expect(body).toMatchObject({
      message: 'A user with this email already exists',
      status: 409,
    });

    const userInDb = await Muser.findOne({ id: existingUser.id }).lean();
    expect(userInDb?.email).toBe(existingUser.email);
  });
});

describe('When we try to update fields outside the contract', () => {
  it('should return 400 and not overwrite the password hash', async () => {
    const { statusCode } = await as(selfAuth)
      .put(`/users/${existingUser.id}`)
      .send({ passwordHash: '$2b$04$forged' });

    expect(statusCode).toBe(400);

    const userInDb = await Muser.findOne({ id: existingUser.id })
      .select('+passwordHash')
      .lean();
    expect(userInDb?.passwordHash).toBe(SEED_PASSWORD_HASH);
  });

  it('should return 400 when the body tries to change the password', async () => {
    const { statusCode } = await as(selfAuth)
      .put(`/users/${existingUser.id}`)
      .send({ password: 'a-brand-new-password' });

    expect(statusCode).toBe(400);
  });
});

describe('When a user tries to change their own role', () => {
  it('should return 400 and keep the role as user (role is not part of UpdateUser)', async () => {
    const { statusCode } = await as(selfAuth)
      .put(`/users/${existingUser.id}`)
      .send({ role: EUserRole.ADMIN });

    expect(statusCode).toBe(400);

    const userInDb = await Muser.findOne({ id: existingUser.id }).lean();
    expect(userInDb?.role).toBe(EUserRole.USER);
  });
});
