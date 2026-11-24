export function createLatestRefresh() {
  let latestRequest = 0;

  return async function refresh<T>(load: () => Promise<T>, apply: (value: T) => void) {
    const request = ++latestRequest;
    try {
      const value = await load();
      if (request === latestRequest) apply(value);
    } catch (error) {
      if (request === latestRequest) throw error;
    }
  };
}
