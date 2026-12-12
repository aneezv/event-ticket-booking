import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema } from '../../src/schemas/auth.schema';

describe('auth schemas', () => {
  describe('loginSchema', () => {
    it('trims valid email and accepts non-empty password', () => {
      const result = loginSchema.safeParse({
        email: '  alex@example.com  ',
        password: 'password123',
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data).toEqual({
          email: 'alex@example.com',
          password: 'password123',
        });
      }
    });

    it('rejects invalid email and empty password', () => {
      const result = loginSchema.safeParse({
        email: 'not-an-email',
        password: '',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        const flattened = result.error.flatten().fieldErrors;
        expect(flattened.email).toContain('Valid email is required');
        expect(flattened.password).toContain('Password is required');
      }
    });
  });

  describe('registerSchema', () => {
    it('trims name and email and accepts passwords from 8 to 72 characters', () => {
      const result = registerSchema.safeParse({
        name: '  Alex Harry  ',
        email: '  alex@example.com ',
        password: 'a'.repeat(8),
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data).toEqual({
          name: 'Alex Harry',
          email: 'alex@example.com',
          password: 'a'.repeat(8),
        });
      }

      expect(
        registerSchema.safeParse({
          name: 'Alex',
          email: 'alex@example.com',
          password: 'a'.repeat(72),
        }).success,
      ).toBe(true);
    });

    it('rejects blank name, invalid email, short password (<8), and long password (>72)', () => {
      const shortResult = registerSchema.safeParse({
        name: '   ',
        email: 'bad',
        password: 'short',
      });

      expect(shortResult.success).toBe(false);
      if (!shortResult.success) {
        const fields = shortResult.error.flatten().fieldErrors;
        expect(fields.name).toContain('Name is required');
        expect(fields.email).toContain('Valid email is required');
        expect(fields.password).toContain(
          'Password must be at least 8 characters',
        );
      }

      const longResult = registerSchema.safeParse({
        name: 'Alex',
        email: 'alex@example.com',
        password: 'a'.repeat(73),
      });

      expect(longResult.success).toBe(false);
      if (!longResult.success) {
        expect(longResult.error.flatten().fieldErrors.password).toContain(
          'Password must be at most 72 characters',
        );
      }
    });
  });
});
