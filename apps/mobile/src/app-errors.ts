export type AppError = { operation: string; message: string };

export function updateAppErrors(
  errors: AppError[],
  operation: string,
  message: string | null,
): AppError[] {
  const remaining = errors.filter((error) => error.operation !== operation);
  return message ? [...remaining, { operation, message }] : remaining;
}

export function latestAppError(errors: AppError[]) {
  return errors.at(-1)?.message ?? null;
}

export const message = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Please try again.';
