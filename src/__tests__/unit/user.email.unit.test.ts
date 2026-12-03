import { formatEmail } from '../../domain/user/user.email';

describe('When we format an email', () => {
  it('should lowercase the email', () => {
    expect(formatEmail('Ana@X.COM')).toBe('ana@x.com');
  });

  it('should trim surrounding whitespace', () => {
    expect(formatEmail('  ana@x.com \t')).toBe('ana@x.com');
  });

  it('should trim and lowercase at the same time', () => {
    expect(formatEmail('  Ana@X.COM ')).toBe('ana@x.com');
  });

  it('should keep an already normalized email unchanged', () => {
    expect(formatEmail('ana@x.com')).toBe('ana@x.com');
  });

  it('should be idempotent', () => {
    const once = formatEmail('  Ana@X.COM ');

    expect(formatEmail(once)).toBe(once);
  });
});
