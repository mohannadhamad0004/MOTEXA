import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createLoginLimiter} from '../src/services/login-limit.service.js';

test('limits repeated attempts from one client without blocking the account on another client', () => {
  const take = createLoginLimiter();
  for (let i = 0; i < 10; i++) assert.equal(take('client-one', 'account', 0), 0);
  assert.equal(take('client-one', 'account', 1000), 899);
  assert.equal(take('client-two', 'account', 1000), 0);
  assert.equal(take('client-one', 'account', 900_000), 0);
});

test('limits a client spreading attempts across different accounts', () => {
  const take = createLoginLimiter();
  for (let i = 0; i < 90; i++) assert.equal(take('client', String(i), 0), 0);
  assert.equal(take('client', 'another-account', 0), 900);
});
