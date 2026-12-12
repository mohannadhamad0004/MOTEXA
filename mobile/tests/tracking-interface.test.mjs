import assert from 'node:assert/strict';
import {test} from 'node:test';
import {observeTracking} from '../src/components/realtime/observeTracking.ts';

test('tracking presentation consumes an injected service and detaches both listeners',()=>{
  let update,connection;
  const fake={getSnapshot:()=>({stage:'accepted'}),getConnectionStatus:()=>'connected',
    subscribe:listener=>{update=listener;return ()=>{update=undefined;};},
    subscribeConnection:listener=>{connection=listener;return ()=>{connection=undefined;};},
    start(){},pause(){},reset(){}};
  const states=[];
  const cleanup=observeTracking(fake,{position:event=>states.push(event.stage),connection:status=>states.push(status)});
  update({stage:'on-the-way'});connection('gps-lost');connection('reconnecting');update({stage:'arrived'});cleanup();
  assert.deepEqual(states,['accepted','connected','on-the-way','gps-lost','reconnecting','arrived']);
  assert.equal(update,undefined);
  assert.equal(connection,undefined);
});
