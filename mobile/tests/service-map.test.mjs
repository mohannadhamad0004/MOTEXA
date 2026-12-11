import test from 'node:test';
import assert from 'node:assert/strict';
import {servicePosition, serviceRouteIdentity} from '../src/features/shared/serviceDestination.ts';
import {shouldRefreshLocationRoute} from '../src/core/constants/geo.ts';
const city = {lat:32.22,lng:35.25}, base={lat:32.223,lng:35.254};
test('approximate tow pin displays without a destination',()=>{
 const p=servicePosition(undefined,city);
 assert.deepEqual(p.displayPosition,city); assert.equal(p.routeDestination,null); assert.equal(p.approx,true);
});
test('public shop base supplies the destination and display position',()=>{
 const p=servicePosition(base,city);
 assert.deepEqual(p.routeDestination,base); assert.deepEqual(p.displayPosition,base); assert.equal(p.approx,false);
});
test('missing and invalid public coordinates never promote a fallback',()=>{
 for(const value of [null,{}, {lat:NaN,lng:35}, {lat:32,lng:null}, {lat:91,lng:35}]){
 assert.equal(servicePosition(value,city).routeDestination,null);
 }
});
test('nearby tow company replacement refreshes by identity, GPS jitter does not',()=>{
 const a=serviceRouteIdentity({kind:'tow',id:'a'}), b=serviceRouteIdentity({kind:'tow',id:'b'});
 const anchor={requestId:a,from:city,to:base};
 const nearby={lat:base.lat+0.00001,lng:base.lng};
 assert.equal(shouldRefreshLocationRoute(anchor,a,city,nearby,50),false);
 assert.equal(shouldRefreshLocationRoute(anchor,b,city,nearby,50),true);
});
test('tow and parts public bases remain usable and identities distinguish services',()=>{
 assert.deepEqual(servicePosition(base,null).routeDestination,base);
 assert.notEqual(serviceRouteIdentity({kind:'tow',id:'a'}),serviceRouteIdentity({kind:'shop',id:'a'}));
});
