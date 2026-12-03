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
