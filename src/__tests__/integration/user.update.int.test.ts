import mongoose from 'mongoose';
import supertest from 'supertest';
import { app } from '../../../jest/setup-integration-tests';
import { Muser } from '../../infrastructure/db/mongo/models/user.model';
import { IUser } from '../../domain/user/interfaces/user.interface';

const SEED_PASSWORD_HASH = '$2b$04$seeded-hash-for-tests';

let existingUser: IUser;

beforeEach(async () => {
  existingUser = {
    id: new mongoose.Types.ObjectId().toHexString(),
    email: `update-${Date.now()}@email.com`,
    name: 'Whitebeard',
    createdAt: new Date(),
  };
  // Seeded straight into the database (the service is not involved), so
  // any string satisfies the required hash.
  await Muser.create({ ...existingUser, passwordHash: SEED_PASSWORD_HASH });
});

describe('When we update an existing user', () => {
  it('should return 200 with the updated user and persist the change', async () => {
    const { body, statusCode } = await supertest(app.app)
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
    const { body, statusCode } = await supertest(app.app)
      .put(`/users/${new mongoose.Types.ObjectId().toHexString()}`)
      .send({ name: 'Nobody' });

    expect(statusCode).toBe(404);
    expect(body).toMatchObject({ message: 'User not found', status: 404 });
  });
});

describe('When we update only the name', () => {
  it('should keep the email and the password hash untouched', async () => {
    const { body, statusCode } = await supertest(app.app)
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
    const { body } = await supertest(app.app)
      .put(`/users/${existingUser.id}`)
      .send({ name: 'Edward Newgate' });

    expect(body).not.toHaveProperty('passwordHash');
  });
});

describe('When we update the email with uppercase letters', () => {
  it('should store and return the email in lowercase', async () => {
    const newEmail = `New.${new mongoose.Types.ObjectId().toHexString()}@Email.COM`;

    const { body, statusCode } = await supertest(app.app)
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

    const { body, statusCode } = await supertest(app.app)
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
    const { statusCode } = await supertest(app.app)
      .put(`/users/${existingUser.id}`)
      .send({ passwordHash: '$2b$04$forged' });

    expect(statusCode).toBe(400);

    const userInDb = await Muser.findOne({ id: existingUser.id })
      .select('+passwordHash')
      .lean();
    expect(userInDb?.passwordHash).toBe(SEED_PASSWORD_HASH);
  });

  it('should return 400 when the body tries to change the password', async () => {
    const { statusCode } = await supertest(app.app)
      .put(`/users/${existingUser.id}`)
      .send({ password: 'a-brand-new-password' });

    expect(statusCode).toBe(400);
  });
});
