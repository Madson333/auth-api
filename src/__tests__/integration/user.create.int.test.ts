import mongoose from 'mongoose';
import supertest from 'supertest';
import { app } from '../../../jest/setup-integration-tests';
import { Muser } from '../../infrastructure/db/mongo/models/user.model';

interface ICreateUserBody {
  id: string;
  name: string;
  email: string;
  password: string;
  createdAt: Date;
}

const VALID_PASSWORD = 'correct-horse-battery';

const newId = () => new mongoose.Types.ObjectId().toHexString();

let paramsCreate: ICreateUserBody;

beforeEach(async () => {
  paramsCreate = {
    id: newId(),
    email: `create-${newId()}@email.com`,
    name: 'Whitebeard',
    password: VALID_PASSWORD,
    createdAt: new Date(),
  };
});

describe('When we try to create a valid user', () => {
  it('should return 201 with the public fields only', async () => {
    const { body, statusCode } = await supertest(app.app)
      .post(`/users`)
      .send(paramsCreate);

    expect(statusCode).toBe(201);
    expect(body).toEqual({
      id: paramsCreate.id,
      name: paramsCreate.name,
      email: paramsCreate.email,
      createdAt: paramsCreate.createdAt.toISOString(),
    });
  });

  it('should never return the password or its hash', async () => {
    const { body } = await supertest(app.app)
      .post(`/users`)
      .send(paramsCreate);

    expect(body).not.toHaveProperty('password');
    expect(body).not.toHaveProperty('passwordHash');
    expect(body).not.toHaveProperty('_id');
    expect(JSON.stringify(body)).not.toContain(VALID_PASSWORD);
  });

  it('should store a bcrypt hash, never the plain password', async () => {
    await supertest(app.app).post(`/users`).send(paramsCreate);

    const userInDb = await Muser.findOne({ id: paramsCreate.id })
      .select('+passwordHash')
      .lean();

    expect(userInDb?.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(userInDb?.passwordHash).not.toBe(VALID_PASSWORD);
  });

  it('should not load the hash in a regular query (select: false)', async () => {
    await supertest(app.app).post(`/users`).send(paramsCreate);

    const userInDb = await Muser.findOne({ id: paramsCreate.id }).lean();

    expect(userInDb).not.toHaveProperty('passwordHash');
  });
});

describe('When we create a user without providing createdAt', () => {
  it('should return 201 with a server-generated createdAt', async () => {
    const { id, name, email, password } = paramsCreate;
    const { body, statusCode } = await supertest(app.app)
      .post(`/users`)
      .send({ id, name, email, password });

    expect(statusCode).toBe(201);
    expect(new Date(body.createdAt).getTime()).not.toBeNaN();
  });
});

describe('When we create a user with an uppercase email', () => {
  it('should store and return the email in lowercase', async () => {
    const mixedCaseEmail = `Ana.${newId()}@Email.COM`;

    const { body, statusCode } = await supertest(app.app)
      .post(`/users`)
      .send({ ...paramsCreate, email: mixedCaseEmail });

    expect(statusCode).toBe(201);
    expect(body.email).toBe(mixedCaseEmail.toLowerCase());

    const userInDb = await Muser.findOne({ id: paramsCreate.id }).lean();
    expect(userInDb?.email).toBe(mixedCaseEmail.toLowerCase());
  });
});

describe('When we try to create a user with an invalid email', () => {
  it('should return 400 rejected by the contract validation', async () => {
    const { statusCode } = await supertest(app.app)
      .post(`/users`)
      .send({ ...paramsCreate, email: 'not-an-email' });

    expect(statusCode).toBe(400);
  });
});

describe('When we try to create a user with an invalid password', () => {
  it('should return 400 when the password is missing', async () => {
    const { password: _password, ...withoutPassword } = paramsCreate;

    const { statusCode } = await supertest(app.app)
      .post(`/users`)
      .send(withoutPassword);

    expect(statusCode).toBe(400);
  });

  it('should return 400 when the password is shorter than 8 characters', async () => {
    const { statusCode } = await supertest(app.app)
      .post(`/users`)
      .send({ ...paramsCreate, password: '1234567' });

    expect(statusCode).toBe(400);
  });

  it('should return 400 when the password is longer than 72 characters', async () => {
    const { statusCode } = await supertest(app.app)
      .post(`/users`)
      .send({ ...paramsCreate, password: 'a'.repeat(73) });

    expect(statusCode).toBe(400);
  });

  it('should accept a password with exactly 72 characters', async () => {
    const { statusCode } = await supertest(app.app)
      .post(`/users`)
      .send({ ...paramsCreate, password: 'a'.repeat(72) });

    expect(statusCode).toBe(201);
  });

  it('should not persist anything when the password is rejected', async () => {
    await supertest(app.app)
      .post(`/users`)
      .send({ ...paramsCreate, password: 'short' });

    const userInDb = await Muser.findOne({ id: paramsCreate.id });
    expect(userInDb).toBeNull();
  });
});

describe('When we try to create a user with fields outside the contract', () => {
  it('should return 400 when the body carries a passwordHash', async () => {
    const { statusCode } = await supertest(app.app)
      .post(`/users`)
      .send({ ...paramsCreate, passwordHash: '$2b$04$forged' });

    expect(statusCode).toBe(400);
  });

  it('should return 400 when the body carries a role', async () => {
    const { statusCode } = await supertest(app.app)
      .post(`/users`)
      .send({ ...paramsCreate, role: 'admin' });

    expect(statusCode).toBe(400);
  });
});

describe('When we try to create a user with an email already in use', () => {
  it('should return 409 with the contract error shape', async () => {
    await supertest(app.app).post(`/users`).send(paramsCreate);

    const { body, statusCode } = await supertest(app.app)
      .post(`/users`)
      .send({ ...paramsCreate, id: newId() });

    expect(statusCode).toBe(409);
    expect(body).toMatchObject({
      message: 'A user with this email already exists',
      status: 409,
    });
  });

  it('should return 409 when the same email differs only by case', async () => {
    await supertest(app.app).post(`/users`).send(paramsCreate);

    const { statusCode } = await supertest(app.app)
      .post(`/users`)
      .send({
        ...paramsCreate,
        id: newId(),
        email: paramsCreate.email.toUpperCase(),
      });

    expect(statusCode).toBe(409);
  });
});
