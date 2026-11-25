export const EMAIL_CODE_COOLDOWN_MS = 60_000;

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function emailCooldownUntil(now: number) {
  return now + EMAIL_CODE_COOLDOWN_MS;
}

export function emailCooldownRemaining(
  email: string,
  cooldowns: Record<string, number>,
  now: number,
) {
  const until = cooldowns[normalizeEmail(email)] ?? 0;
  return Math.max(0, Math.ceil((until - now) / 1000));
}
