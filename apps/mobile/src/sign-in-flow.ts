export async function verifyThenSync(
  authenticate: () => Promise<{ email: string }>,
  synchronize: () => Promise<void>,
) {
  const identity = await authenticate();
  return {
    email: identity.email,
    sync: () => Promise.resolve().then(synchronize),
  };
}
