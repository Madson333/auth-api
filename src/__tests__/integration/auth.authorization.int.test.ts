import mongoose from 'mongoose';
import supertest from 'supertest';
import * as jwt from 'jsonwebtoken';
import { app } from '../../../jest/setup-integration-tests';
import { Muser } from '../../infrastructure/db/mongo/models/user.model';
import { env } from '../../infrastructure/config/env';
import { EUserRole } from '../../domain/user/enums/user.role.enum';
import { as } from './helpers/auth.helper';

const PASSWORD = 'correct-horse-battery';

const uniqueEmail = (prefix: string) =>
  `${prefix}-${new mongoose.Types.ObjectId().toHexString()}@email.com`;

interface IAccount {
  id: string;
  email: string;
  authorization: string;
}

/** Registers through the API and logs in, like a real client would. */
async function createAccount(
  prefix: string,
  role = EUserRole.USER,
): Promise<IAccount> {
  const email = uniqueEmail(prefix);
  const registered = await supertest(app.app)
    .post('/auth/register')
    .send({ name: prefix, email, password: PASSWORD });
  expect(registered.statusCode).toBe(201);

  if (role !== EUserRole.USER) {
    // There is no API to become admin: promotion happens in the database.
    await Muser.updateOne({ id: registered.body.id }, { role });
  }

  const loggedIn = await supertest(app.app)
    .post('/auth/login')
    .send({ email, password: PASSWORD });
  expect(loggedIn.statusCode).toBe(200);

  return {
    id: registered.body.id,
    email,
    authorization: `Bearer ${loggedIn.body.accessToken}`,
  };
}

let alice: IAccount;
let bob: IAccount;
let admin: IAccount;

beforeEach(async () => {
  alice = await createAccount('alice');
  bob = await createAccount('bob');
  admin = await createAccount('admin', EUserRole.ADMIN);
});

describe('When we call GET /me', () => {
  it('should return 200 with the caller taken from the token, without the hash', async () => {
    const { body, statusCode } = await as(alice.authorization).get('/me');

    expect(statusCode).toBe(200);
    expect(body).toMatchObject({
      id: alice.id,
      email: alice.email,
      role: EUserRole.USER,
    });
    expect(body).not.toHaveProperty('passwordHash');
  });

  it('should return 401 without the Authorization header', async () => {
    const { statusCode } = await supertest(app.app).get('/me');

    expect(statusCode).toBe(401);
  });

  it.each([
    ['a token that is not a JWT', 'Bearer not-a-jwt'],
    ['another scheme', 'Basic dXNlcjpwYXNz'],
    ['the scheme without a token', 'Bearer'],
  ])('should return 401 with %s', async (_label, authorization) => {
    const { statusCode } = await as(authorization).get('/me');

    expect(statusCode).toBe(401);
  });

  it('should return 401 with an expired token', async () => {
    const issuedAt = Math.floor(Date.now() / 1000) - 120;
    const expired = jwt.sign(
      { sub: alice.id, role: EUserRole.USER, iat: issuedAt, exp: issuedAt + 60 },
      env.jwtSecret,
      { algorithm: 'HS256' },
    );

    const { body, statusCode } = await as(`Bearer ${expired}`).get('/me');

    expect(statusCode).toBe(401);
    expect(body.message).toBe('Invalid or expired token');
  });

  it('should return 401 with a token signed with another secret', async () => {
    const forged = jwt.sign(
      { sub: alice.id, role: EUserRole.ADMIN },
      'attacker-secret-with-at-least-32-characters',
      { algorithm: 'HS256', expiresIn: 900 },
    );

    const { statusCode } = await as(`Bearer ${forged}`).get('/me');

    expect(statusCode).toBe(401);
  });

  it('should return 404 when the user in a still-valid token was deleted', async () => {
    await Muser.deleteOne({ id: alice.id });

    const { statusCode } = await as(alice.authorization).get('/me');

    expect(statusCode).toBe(404);
  });
});

describe('When we list users (admin only)', () => {
  it('should return 401 without a token', async () => {
    const { statusCode } = await supertest(app.app).get('/users');

    expect(statusCode).toBe(401);
  });

  it('should return 403 for a regular user', async () => {
    const { body, statusCode } = await as(alice.authorization).get('/users');

    expect(statusCode).toBe(403);
    expect(body).toMatchObject({ message: 'Forbidden', status: 403 });
  });

  it('should return 200 for an admin', async () => {
    const { statusCode } = await as(admin.authorization).get('/users');

    expect(statusCode).toBe(200);
  });
});

describe('When we access a user by id (the user themselves or an admin)', () => {
  it('should let a user read themselves', async () => {
    const { statusCode } = await as(alice.authorization).get(
      `/users/${alice.id}`,
    );

    expect(statusCode).toBe(200);
  });

  it('should return 403 when a user reads someone else', async () => {
    const { statusCode } = await as(alice.authorization).get(
      `/users/${bob.id}`,
    );

    expect(statusCode).toBe(403);
  });

  it('should return 403 (not 404) for an id that does not exist, so ids cannot be probed', async () => {
    const { statusCode } = await as(alice.authorization).get(
      `/users/${new mongoose.Types.ObjectId().toHexString()}`,
    );

    expect(statusCode).toBe(403);
  });

  it('should let an admin read someone else', async () => {
    const { body, statusCode } = await as(admin.authorization).get(
      `/users/${bob.id}`,
    );

    expect(statusCode).toBe(200);
    expect(body.id).toBe(bob.id);
  });

  it('should return 403 when a user updates someone else, and leave them untouched', async () => {
    const { statusCode } = await as(alice.authorization)
      .put(`/users/${bob.id}`)
      .send({ name: 'Hacked' });

    expect(statusCode).toBe(403);
    const bobInDb = await Muser.findOne({ id: bob.id }).lean();
    expect(bobInDb?.name).toBe('bob');
  });

  it('should return 403 when a user deletes someone else, and keep them', async () => {
    const { statusCode } = await as(alice.authorization).delete(
      `/users/${bob.id}`,
    );

    expect(statusCode).toBe(403);
    expect(await Muser.exists({ id: bob.id })).not.toBeNull();
  });

  it('should let an admin delete someone else', async () => {
    const { statusCode } = await as(admin.authorization).delete(
      `/users/${bob.id}`,
    );

    expect(statusCode).toBe(200);
  });
});

describe('When a role changes after the token was issued', () => {
  it('should keep the old role until the user logs in again (role lives in the token)', async () => {
    await Muser.updateOne({ id: alice.id }, { role: EUserRole.ADMIN });

    const withOldToken = await as(alice.authorization).get('/users');
    expect(withOldToken.statusCode).toBe(403);

    const relogin = await supertest(app.app)
      .post('/auth/login')
      .send({ email: alice.email, password: PASSWORD });
    const withNewToken = await as(`Bearer ${relogin.body.accessToken}`).get(
      '/users',
    );
    expect(withNewToken.statusCode).toBe(200);
  });
});

describe('When someone tries to become admin through the API', () => {
  it('should return 400 when the register body carries a role', async () => {
    const { statusCode } = await supertest(app.app)
      .post('/auth/register')
      .send({
        name: 'mallory',
        email: uniqueEmail('mallory'),
        password: PASSWORD,
        role: EUserRole.ADMIN,
      });

    expect(statusCode).toBe(400);
  });

  it('should return 400 when a user sends a role in their own update', async () => {
    const { statusCode } = await as(alice.authorization)
      .put(`/users/${alice.id}`)
      .send({ role: EUserRole.ADMIN });

    expect(statusCode).toBe(400);
    const aliceInDb = await Muser.findOne({ id: alice.id }).lean();
    expect(aliceInDb?.role).toBe(EUserRole.USER);
  });
});
