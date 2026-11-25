import { describe, expect, it } from 'vitest';
import { emailCooldownRemaining, emailCooldownUntil, normalizeEmail } from '../src/email-code';

describe('email sign-in cooldown', () => {
  it('tracks the 60-second cooldown independently for each destination address', () => {
    const cooldowns = {
      'a@example.com': emailCooldownUntil(1_000),
      'b@example.com': emailCooldownUntil(20_000),
    };

    expect(emailCooldownRemaining('a@example.com', cooldowns, 31_000)).toBe(30);
    expect(emailCooldownRemaining('b@example.com', cooldowns, 31_000)).toBe(49);
    expect(emailCooldownRemaining('c@example.com', cooldowns, 31_000)).toBe(0);
  });

  it('treats address casing and surrounding spaces consistently', () => {
    expect(normalizeEmail(' A@example.com ')).toBe('a@example.com');
    expect(emailCooldownRemaining(' A@example.com ', { 'a@example.com': 61_000 }, 31_000)).toBe(30);
  });

  it('enables sending when the cooldown reaches zero', () => {
    expect(emailCooldownRemaining('a@example.com', { 'a@example.com': 61_000 }, 61_000)).toBe(0);
  });
});
