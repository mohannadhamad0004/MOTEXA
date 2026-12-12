import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {test} from 'node:test';
import {chromium} from '@playwright/test';
import {peerHtml} from '../src/components/consultation-peer.ts';

test('real browser peers exchange audio/video and record local audio', {timeout:45_000}, async()=>{
 const server=createServer((_req,res)=>{res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Consultation media test</title>');});
 server.listen(0,'127.0.0.1');
 await once(server,'listening');
 let browser;
 try{
  browser=await chromium.launch({
   executablePath:process.env.MOTEXA_CHROME_PATH,headless:true,
   args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required'],
  });
  const page=await browser.newPage();
  page.on('pageerror',error=>console.error(error.message));
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.evaluate(html=>{
   window.events=[];
   const frames=[];
   const dispatch=(index,command)=>frames[index].contentWindow.postMessage({motexaCommand:command},location.origin);
   window.sendCommand=dispatch;
   const started=new Set();
   const pending=[[],[]];
   window.addEventListener('message',event=>{
    const side=frames.findIndex(frame=>frame.contentWindow===event.source), data=event.data;
    if(side<0||event.origin!==location.origin||!data.motexaConsultation)return;
    window.events.push({side,...data});
    if(data.event==='ready'&&side<2)dispatch(side,{action:'start',video:true,caller:side===0,iceServers:[]});
    if(data.event==='started'){
     started.add(side);
     for(const signal of pending[side].splice(0))dispatch(side,{action:'signals',signals:[signal]});
    }
    if(data.event==='signal'){
     const target=1-side;
     if(started.has(target))dispatch(target,{action:'signals',signals:[data]});else pending[target].push(data);
    }
   });
   for(let i=0;i<3;i++){
    const frame=document.createElement('iframe');
    frame.setAttribute('allow','camera; microphone; autoplay');
    frame.setAttribute('sandbox','allow-scripts allow-same-origin');
    frame.srcdoc=html;
    frames.push(frame);document.body.append(frame);
   }
  },peerHtml);
  await page.waitForFunction(()=>[0,1].every(side=>window.events.some(event=>event.side===side&&event.state==='connected')),null,{timeout:12000}).catch(async error=>{
   const trace=await page.evaluate(()=>window.events.map(({side,event,code,state,type})=>({side,event,code,state,type})));
   throw Error('Peer event trace: '+JSON.stringify(trace),{cause:error});
  });
  await page.waitForFunction(()=>[0,1].every(index=>{
    const stream=document.querySelectorAll('iframe')[index].contentDocument.getElementById('remote').srcObject;
    return stream?.getAudioTracks().length===1&&stream?.getVideoTracks().length===1;
  }));
  await page.evaluate(()=>window.sendCommand(0,{action:'mic'}));
  await page.waitForFunction(()=>window.events.some(event=>event.side===0&&event.event==='mic'&&event.muted===true));
  await page.evaluate(()=>window.sendCommand(0,{action:'camera'}));
  await page.waitForFunction(()=>window.events.some(event=>event.side===0&&event.event==='camera'&&event.camera===false));
  await page.evaluate(()=>window.sendCommand(1,{action:'retry'}));
  await page.waitForFunction(()=>window.events.filter(event=>event.side===0&&event.type==='OFFER').length>=2);
  await page.evaluate(()=>window.sendCommand(2,{action:'record-start'}));
  await page.waitForFunction(()=>window.events.some(event=>event.side===2&&event.event==='recording'));
  await page.waitForTimeout(500);
  await page.evaluate(()=>window.sendCommand(2,{action:'record-stop'}));
  const recorded=await page.waitForFunction(()=>window.events.find(event=>event.side===2&&event.event==='recorded'));
  const data=await recorded.jsonValue();
  assert.match(data.mime,/^audio\//);
  assert.ok(Buffer.from(data.base64,'base64').length>128);
 }finally{
  await browser?.close();
  const closed=once(server,'close');server.close();await closed;
 }
});
