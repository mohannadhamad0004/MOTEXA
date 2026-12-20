const {spawnSync} = require('node:child_process');

const result = spawnSync(process.execPath, [require.resolve('expo/bin/cli'), 'export', '--platform', 'web', ...process.argv.slice(2)], {
  cwd: require('node:path').resolve(__dirname, '..'),
  env: {...process.env, EXPO_NO_DOTENV: '1', EXPO_PUBLIC_API_URL: ''},
  stdio: 'inherit',
});

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
