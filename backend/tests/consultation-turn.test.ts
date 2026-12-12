import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {test} from 'node:test';
import {consultationIceServers,turnIsConfigured} from '../src/services/consultation-turn.js';

test('TURN readiness rejects missing credentials and malformed or insecure-for-TLS endpoints', () => {
  assert.equal(turnIsConfigured({MOTEXA_TURN_URLS:'turn:example.invalid:3478'}), false);
  assert.equal(turnIsConfigured({MOTEXA_TURN_URLS:'turn:example.invalid:99999,turn://bad,turns:example.invalid?transport=udp',MOTEXA_TURN_SECRET:'key'}), false);
});

test('configuration emits expiring credentials only for valid TURN servers', () => {
  const env = {MOTEXA_TURN_URLS:'turns:relay.example.invalid:5349?transport=tcp, turn:[::1]:3478',
    MOTEXA_TURN_SECRET:'test-key',MOTEXA_STUN_URLS:'stun:stun.example.invalid:3478'};
  assert.equal(turnIsConfigured(env), true);
  const servers = consultationIceServers('example-user',env,0);
  assert.equal(servers.length,2);
  assert.deepEqual(servers[1].urls,['turns:relay.example.invalid:5349?transport=tcp','turn:[::1]:3478']);
  assert.equal(servers[1].username,'14400:example-user');
  assert.equal(servers[1].credential,createHmac('sha1','test-key').update('14400:example-user').digest('base64'));
});
