export function createAccountRestore(
  restore: () => Promise<void>,
  onSuccess: () => void,
  onError: (error: unknown) => void,
) {
  let pending: Promise<void> | null = null;
  let stopped = false;
  return {
    run() {
      if (stopped) return Promise.resolve();
      if (pending) return pending;
      pending = Promise.resolve()
        .then(restore)
        .then(
          () => {
            if (!stopped) onSuccess();
          },
          (error: unknown) => {
            if (!stopped) onError(error);
          },
        )
        .finally(() => {
          pending = null;
        });
      return pending;
    },
    stop() {
      stopped = true;
    },
  };
}
