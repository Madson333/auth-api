const ORIGINAL_ENV = process.env;

afterEach(() => {
  process.env = ORIGINAL_ENV;
});

describe('When we load the environment configuration', () => {
  it('should expose the values when required variables are set', () => {
    process.env = {
      ...ORIGINAL_ENV,
      DATABASE_URI: 'mongodb://localhost/test',
      PORT: '4000',
    };

    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { env } = require('../../infrastructure/config/env');
      expect(env.databaseUri).toBe('mongodb://localhost/test');
      expect(env.port).toBe(4000);
    });
  });

  it('should fall back to port 3000 when PORT is not set', () => {
    process.env = {
      ...ORIGINAL_ENV,
      DATABASE_URI: 'mongodb://localhost/test',
    };
    delete process.env.PORT;

    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { env } = require('../../infrastructure/config/env');
      expect(env.port).toBe(3000);
    });
  });

  describe('When we read BCRYPT_COST', () => {
    const loadEnvWithCost = (cost: string | undefined) => {
      process.env = {
        ...ORIGINAL_ENV,
        DATABASE_URI: 'mongodb://localhost/test',
      };
      if (cost === undefined) {
        delete process.env.BCRYPT_COST;
      } else {
        process.env.BCRYPT_COST = cost;
      }
      let loaded: { bcryptCost: number } | undefined;
      jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        loaded = require('../../infrastructure/config/env').env;
      });
      return loaded;
    };

    it('should fall back to 12 when BCRYPT_COST is not set', () => {
      expect(loadEnvWithCost(undefined)?.bcryptCost).toBe(12);
    });

    it('should fall back to 12 when BCRYPT_COST is empty', () => {
      expect(loadEnvWithCost('')?.bcryptCost).toBe(12);
    });

    it('should accept a valid integer cost', () => {
      expect(loadEnvWithCost('10')?.bcryptCost).toBe(10);
    });

    it('should accept the range limits 4 and 31', () => {
      expect(loadEnvWithCost('4')?.bcryptCost).toBe(4);
      expect(loadEnvWithCost('31')?.bcryptCost).toBe(31);
    });

    it.each(['abc', '12abc', '10.5', '-1', ' '])(
      'should throw when BCRYPT_COST is not an integer (%p)',
      (cost) => {
        expect(() => loadEnvWithCost(cost)).toThrow(/BCRYPT_COST/);
      },
    );

    it.each(['3', '32'])(
      'should throw when BCRYPT_COST is out of range (%p)',
      (cost) => {
        expect(() => loadEnvWithCost(cost)).toThrow(/BCRYPT_COST/);
      },
    );
  });

  describe('When we read JWT_SECRET', () => {
    const loadEnvWithSecret = (secret: string | undefined) => {
      process.env = {
        ...ORIGINAL_ENV,
        DATABASE_URI: 'mongodb://localhost/test',
      };
      if (secret === undefined) {
        delete process.env.JWT_SECRET;
      } else {
        process.env.JWT_SECRET = secret;
      }
      let loaded: { jwtSecret: string } | undefined;
      jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        loaded = require('../../infrastructure/config/env').env;
      });
      return loaded;
    };

    it('should throw when JWT_SECRET is not set', () => {
      expect(() => loadEnvWithSecret(undefined)).toThrow(
        'Missing required environment variable: JWT_SECRET',
      );
    });

    it('should throw when JWT_SECRET is empty', () => {
      expect(() => loadEnvWithSecret('')).toThrow(/JWT_SECRET/);
    });

    it('should throw when JWT_SECRET is shorter than 32 characters', () => {
      expect(() => loadEnvWithSecret('a'.repeat(31))).toThrow(/JWT_SECRET/);
    });

    it('should accept a JWT_SECRET with exactly 32 characters', () => {
      const secret = 'a'.repeat(32);

      expect(loadEnvWithSecret(secret)?.jwtSecret).toBe(secret);
    });

    it('should never include the secret value in the error message', () => {
      const shortSecret = 'leaked-secret-value';

      expect(() => loadEnvWithSecret(shortSecret)).toThrow(
        expect.objectContaining({
          message: expect.not.stringContaining(shortSecret),
        }),
      );
    });
  });

  describe('When we read JWT_EXPIRES_IN_SECONDS', () => {
    const loadEnvWithExpiresIn = (expiresIn: string | undefined) => {
      process.env = {
        ...ORIGINAL_ENV,
        DATABASE_URI: 'mongodb://localhost/test',
        JWT_SECRET: 'a'.repeat(32),
      };
      if (expiresIn === undefined) {
        delete process.env.JWT_EXPIRES_IN_SECONDS;
      } else {
        process.env.JWT_EXPIRES_IN_SECONDS = expiresIn;
      }
      let loaded: { jwtExpiresInSeconds: number } | undefined;
      jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        loaded = require('../../infrastructure/config/env').env;
      });
      return loaded;
    };

    it('should fall back to 900 seconds (15 minutes) when it is not set', () => {
      expect(loadEnvWithExpiresIn(undefined)?.jwtExpiresInSeconds).toBe(900);
    });

    it('should accept the range limits 60 and 3600', () => {
      expect(loadEnvWithExpiresIn('60')?.jwtExpiresInSeconds).toBe(60);
      expect(loadEnvWithExpiresIn('3600')?.jwtExpiresInSeconds).toBe(3600);
    });

    it.each(['59', '3601'])(
      'should throw when JWT_EXPIRES_IN_SECONDS is out of range (%p)',
      (expiresIn) => {
        expect(() => loadEnvWithExpiresIn(expiresIn)).toThrow(
          /JWT_EXPIRES_IN_SECONDS/,
        );
      },
    );

    it.each(['15m', '900.5', 'abc'])(
      'should throw when JWT_EXPIRES_IN_SECONDS is not an integer (%p)',
      (expiresIn) => {
        expect(() => loadEnvWithExpiresIn(expiresIn)).toThrow(
          /JWT_EXPIRES_IN_SECONDS/,
        );
      },
    );
  });

  it('should throw naming the missing required variable', () => {
    process.env = { ...ORIGINAL_ENV };
    delete process.env.DATABASE_URI;

    jest.isolateModules(() => {
      expect(() =>
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        require('../../infrastructure/config/env'),
      ).toThrow('Missing required environment variable: DATABASE_URI');
    });
  });
});
