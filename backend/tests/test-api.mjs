const api = new URL(process.env.API_URL ?? 'http://invalid.local');
if (process.env.NODE_ENV !== 'test' || process.env.MOTEXA_TEST_RUN !== '1' ||
    api.protocol !== 'http:' || api.hostname !== '127.0.0.1' || !api.port || api.pathname !== '/api' ||
    api.port === '5000' || api.port === process.env.MOTEXA_DEV_PORT) {
  throw new Error('HTTP tests require the isolated API URL from npm test.');
}

export const TEST_API_URL = api.href;
