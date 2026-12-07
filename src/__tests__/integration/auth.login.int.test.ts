import mongoose from 'mongoose';
import supertest from 'supertest';
import * as jwt from 'jsonwebtoken';
import { app } from '../../../jest/setup-integration-tests';
import { UserRepositoryRead } from '../../infrastructure/repository/user/user.repository.read';

const LOGIN_URL = '/auth/login';
const REGISTER_URL = '/auth/register';
const PASSWORD = 'correct-horse-battery';

const uniqueSuffix = () => new mongoose.Types.ObjectId().toHexString();

let email: string;
let userId: string;

const login = (body: object) =>
  supertest(app.app).post(LOGIN_URL).send(body);

beforeEach(async () => {
  email = `login-${uniqueSuffix()}@email.com`;
  const { body, statusCode } = await supertest(app.app)
    .post(REGISTER_URL)
    .send({ name: 'Whitebeard', email, password: PASSWORD });
  expect(statusCode).toBe(201);
  userId = body.id;
});

describe('When we log in with valid credentials', () => {
  it('should return 200 with a Bearer token and its lifetime', async () => {
    const { body, statusCode } = await login({ email, password: PASSWORD });

    expect(statusCode).toBe(200);
    expect(Object.keys(body).sort()).toEqual([
      'accessToken',
      'expiresIn',
      'tokenType',
    ]);
    expect(body.tokenType).toBe('Bearer');
    expect(body.expiresIn).toBe(Number(process.env.JWT_EXPIRES_IN_SECONDS));
  });

  it('should return a token signed with the configured secret whose subject is the user id', async () => {
    const { body } = await login({ email, password: PASSWORD });

    const payload = jwt.verify(body.accessToken, process.env.JWT_SECRET!, {
      algorithms: ['HS256'],
    }) as jwt.JwtPayload;
    expect(payload.sub).toBe(userId);
  });

  it('should put only sub, role, iat and exp in the token (no email)', async () => {
    const { body } = await login({ email, password: PASSWORD });

    const payload = jwt.decode(body.accessToken) as jwt.JwtPayload;
    expect(Object.keys(payload).sort()).toEqual(['exp', 'iat', 'role', 'sub']);
    expect(payload.role).toBe('user');
    expect(JSON.stringify(payload)).not.toContain(email);
  });

  it('should accept the email with different case', async () => {
    const { statusCode } = await login({
      email: email.toUpperCase(),
      password: PASSWORD,
    });

    expect(statusCode).toBe(200);
  });
});

describe('When we log in with invalid credentials', () => {
  it('should return 401 for a wrong password', async () => {
    const { body, statusCode } = await login({
      email,
      password: 'wrong-password',
    });

    expect(statusCode).toBe(401);
    expect(body.message).toBe('Invalid email or password');
    expect(body).not.toHaveProperty('accessToken');
  });

  it('should return 401 for an unknown email', async () => {
    const { statusCode } = await login({
      email: `nobody-${uniqueSuffix()}@email.com`,
      password: PASSWORD,
    });

    expect(statusCode).toBe(401);
  });

  it('should answer exactly the same for an unknown email and a wrong password', async () => {
    const wrongPassword = await login({ email, password: 'wrong-password' });
    const unknownEmail = await login({
      email: `nobody-${uniqueSuffix()}@email.com`,
      password: 'wrong-password',
    });

    expect(unknownEmail.statusCode).toBe(wrongPassword.statusCode);
    expect(unknownEmail.body).toEqual(wrongPassword.body);
  });

  it('should accept a short password in the request and just reject it with 401', async () => {
    const { statusCode } = await login({ email, password: 'x' });

    expect(statusCode).toBe(401);
  });
});

describe('When we log in with an invalid body', () => {
  it('should return 400 when the password is missing', async () => {
    const { statusCode } = await login({ email });

    expect(statusCode).toBe(400);
  });

  it('should return 400 when the email is missing', async () => {
    const { statusCode } = await login({ password: PASSWORD });

    expect(statusCode).toBe(400);
  });

  it('should return 400 when the password is empty', async () => {
    const { statusCode } = await login({ email, password: '' });

    expect(statusCode).toBe(400);
  });

  it('should return 400 when the password is longer than 72 characters', async () => {
    const { statusCode } = await login({ email, password: 'a'.repeat(73) });

    expect(statusCode).toBe(400);
  });

  it('should return 400 when the body has extra fields', async () => {
    const { statusCode } = await login({
      email,
      password: PASSWORD,
      role: 'admin',
    });

    expect(statusCode).toBe(400);
  });
});

describe('When we read credentials from the repository', () => {
  const repository = new UserRepositoryRead();

  it('should return the bcrypt hash only through findCredentialsByEmail', async () => {
    const credentials = await repository.findCredentialsByEmail(email);

    expect(credentials?.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(credentials?.user).toEqual({
      id: userId,
      name: 'Whitebeard',
      email,
      role: 'user',
      createdAt: expect.any(Date),
    });
  });

  it('should keep hiding the hash in findUserByEmail', async () => {
    const user = await repository.findUserByEmail(email);

    expect(user).not.toHaveProperty('passwordHash');
    expect(user).not.toHaveProperty('_id');
  });

  it('should return null for an unknown email', async () => {
    await expect(
      repository.findCredentialsByEmail(`nobody-${uniqueSuffix()}@email.com`),
    ).resolves.toBeNull();
  });
});
