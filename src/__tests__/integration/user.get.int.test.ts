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
    email: `get-${Date.now()}@email.com`,
    name: 'Whitebeard',
    createdAt: new Date(),
  };
  // Test files share one database; the list assertions need a known state,
  // otherwise users created by other files push this one past the page limit.
  await Muser.deleteMany({});
  // Seeded straight into the database (the service is not involved), so
  // any string satisfies the required hash.
  await Muser.create({ ...existingUser, passwordHash: SEED_PASSWORD_HASH });
});

describe('When we get a user by ID', () => {
  it('should return 200 with the user and no Mongo internal fields', async () => {
    const { body, statusCode } = await supertest(app.app).get(
      `/users/${existingUser.id}`,
    );

    expect(statusCode).toBe(200);
    expect(body).toMatchObject({
      id: existingUser.id,
      name: existingUser.name,
      email: existingUser.email,
    });
    expect(body._id).toBeUndefined();
    expect(body.__v).toBeUndefined();
  });

  it('should never return the password hash', async () => {
    const { body } = await supertest(app.app).get(`/users/${existingUser.id}`);

    expect(body).not.toHaveProperty('passwordHash');
    expect(JSON.stringify(body)).not.toContain(SEED_PASSWORD_HASH);
  });
});

describe('When we get a user that does not exist', () => {
  it('should return 404 with the contract error shape', async () => {
    const { body, statusCode } = await supertest(app.app).get(
      `/users/${new mongoose.Types.ObjectId().toHexString()}`,
    );

    expect(statusCode).toBe(404);
    expect(body).toMatchObject({ message: 'User not found', status: 404 });
  });
});

describe('When we list users', () => {
  it('should return 200 with an array containing the existing user', async () => {
    const { body, statusCode } = await supertest(app.app).get('/users');

    expect(statusCode).toBe(200);
    expect(Array.isArray(body)).toBe(true);
    expect(body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: existingUser.id }),
      ]),
    );
  });

  it('should never return the password hash of any listed user', async () => {
    const { body } = await supertest(app.app).get('/users');

    expect(body.length).toBeGreaterThan(0);
    body.forEach((user: Record<string, unknown>) => {
      expect(user).not.toHaveProperty('passwordHash');
    });
  });

  it('should respect the limit query parameter', async () => {
    const { body, statusCode } = await supertest(app.app).get('/users?limit=1');

    expect(statusCode).toBe(200);
    expect(body).toHaveLength(1);
  });

  it('should return 400 when the limit is above the contract maximum', async () => {
    const { statusCode } = await supertest(app.app).get('/users?limit=101');

    expect(statusCode).toBe(400);
  });
});
