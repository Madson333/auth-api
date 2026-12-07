import mongoose from 'mongoose';
import supertest from 'supertest';
import { app } from '../../../jest/setup-integration-tests';
import { Muser } from '../../infrastructure/db/mongo/models/user.model';
import { EUserRole } from '../../domain/user/enums/user.role.enum';
import { as, bearerFor } from './helpers/auth.helper';

interface IRegisterBody {
  name: string;
  email: string;
  password: string;
}

const REGISTER_URL = '/auth/register';
const VALID_PASSWORD = 'correct-horse-battery';
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const uniqueSuffix = () => new mongoose.Types.ObjectId().toHexString();

let registerBody: IRegisterBody;

beforeEach(() => {
  registerBody = {
    name: 'Whitebeard',
    email: `register-${uniqueSuffix()}@email.com`,
    password: VALID_PASSWORD,
  };
});

const register = (body: object) =>
  supertest(app.app).post(REGISTER_URL).send(body);

describe('When we register a valid account', () => {
  it('should return 201 with the public fields only', async () => {
    const { body, statusCode } = await register(registerBody);

    expect(statusCode).toBe(201);
    expect(Object.keys(body).sort()).toEqual([
      'createdAt',
      'email',
      'id',
      'name',
      'role',
    ]);
    expect(body).toMatchObject({
      name: registerBody.name,
      email: registerBody.email,
      role: 'user',
    });
  });

  it('should generate the id on the server as a UUID', async () => {
    const { body } = await register(registerBody);

    expect(body.id).toMatch(UUID_REGEX);
  });

  it('should generate createdAt on the server', async () => {
    const before = Date.now();

    const { body } = await register(registerBody);

    const createdAt = new Date(body.createdAt).getTime();
    expect(createdAt).toBeGreaterThanOrEqual(before - 1000);
    expect(createdAt).toBeLessThanOrEqual(Date.now());
  });

  it('should never return the password or its hash', async () => {
    const { body } = await register(registerBody);

    expect(body).not.toHaveProperty('password');
    expect(body).not.toHaveProperty('passwordHash');
    expect(body).not.toHaveProperty('_id');
    expect(JSON.stringify(body)).not.toContain(VALID_PASSWORD);
  });

  it('should store a bcrypt hash, never the plain password', async () => {
    const { body } = await register(registerBody);

    const userInDb = await Muser.findOne({ id: body.id })
      .select('+passwordHash')
      .lean();

    expect(userInDb?.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(userInDb?.passwordHash).not.toBe(VALID_PASSWORD);
  });

  it('should be retrievable through GET /users/:id without the hash', async () => {
    const { body: created } = await register(registerBody);

    const { body, statusCode } = await as(
      await bearerFor(created.id, EUserRole.USER),
    ).get(`/users/${created.id}`);

    expect(statusCode).toBe(200);
    expect(body).toEqual(created);
    expect(body).not.toHaveProperty('passwordHash');
  });
});

describe('When we register with an uppercase email', () => {
  it('should store and return the email in lowercase', async () => {
    const mixedCaseEmail = `Ana.${uniqueSuffix()}@Email.COM`;

    const { body, statusCode } = await register({
      ...registerBody,
      email: mixedCaseEmail,
    });

    expect(statusCode).toBe(201);
    expect(body.email).toBe(mixedCaseEmail.toLowerCase());

    const userInDb = await Muser.findOne({ id: body.id }).lean();
    expect(userInDb?.email).toBe(mixedCaseEmail.toLowerCase());
  });
});

describe('When we register with an invalid email', () => {
  it('should return 400 rejected by the contract validation', async () => {
    const { statusCode } = await register({
      ...registerBody,
      email: 'not-an-email',
    });

    expect(statusCode).toBe(400);
  });
});

describe('When we register with a missing field', () => {
  it.each(['name', 'email', 'password'])(
    'should return 400 when %s is missing',
    async (field) => {
      const body: Record<string, string> = { ...registerBody };
      delete body[field];

      const { statusCode } = await register(body);

      expect(statusCode).toBe(400);
    },
  );
});

describe('When we register with an invalid password', () => {
  it('should return 400 when the password is shorter than 8 characters', async () => {
    const { statusCode } = await register({
      ...registerBody,
      password: '1234567',
    });

    expect(statusCode).toBe(400);
  });

  it('should return 400 when the password is longer than 72 characters', async () => {
    const { statusCode } = await register({
      ...registerBody,
      password: 'a'.repeat(73),
    });

    expect(statusCode).toBe(400);
  });

  it('should accept a password with exactly 72 characters', async () => {
    const { statusCode } = await register({
      ...registerBody,
      password: 'a'.repeat(72),
    });

    expect(statusCode).toBe(201);
  });

  it('should not persist anything when the password is rejected', async () => {
    await register({ ...registerBody, password: 'short' });

    const userInDb = await Muser.findOne({ email: registerBody.email });
    expect(userInDb).toBeNull();
  });
});

describe('When we register with fields outside the contract', () => {
  it.each([
    ['id', 'client-chosen-id'],
    ['createdAt', '2000-01-01T00:00:00.000Z'],
    ['passwordHash', '$2b$04$forged'],
    ['role', 'admin'],
  ])('should return 400 when the body carries %s', async (field, value) => {
    const { statusCode } = await register({ ...registerBody, [field]: value });

    expect(statusCode).toBe(400);
  });
});

describe('When we register with an email already in use', () => {
  it('should return 409 with the contract error shape', async () => {
    await register(registerBody);

    const { body, statusCode } = await register(registerBody);

    expect(statusCode).toBe(409);
    expect(body).toMatchObject({
      message: 'A user with this email already exists',
      status: 409,
    });
  });

  it('should return 409 when the same email differs only by case', async () => {
    await register(registerBody);

    const { statusCode } = await register({
      ...registerBody,
      email: registerBody.email.toUpperCase(),
    });

    expect(statusCode).toBe(409);
  });
});

describe('When we try the old POST /users endpoint', () => {
  it('should return 405 because creating users now goes through /auth/register', async () => {
    const { statusCode } = await supertest(app.app)
      .post('/users')
      .send({ ...registerBody, id: uniqueSuffix() });

    expect(statusCode).toBe(405);
  });
});
