export type PeerCommand = {action:string;[key:string]:unknown};
export type PeerEvent = {event:string;[key:string]:unknown};
export type PeerProps={command:PeerCommand|null;onEvent:(event:PeerEvent)=>void;label:string;visible?:boolean};

// The embedded page has no network credentials or external scripts. Only the host app sends authenticated signaling.
export const peerHtml=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; media-src blob:; connect-src 'none'">
<style>
:root{--canvas:#19120f;--ink:#fae9d7;--bronze:#e0be92}
:root[data-theme="light"]{--canvas:#fbf4ea;--ink:#2a1b12;--bronze:#855324}
html,body{margin:0;background:var(--canvas);color:var(--ink);height:100%}
video{background:var(--canvas);object-fit:contain;width:100%;height:100%}
#local{width:27%;height:35%;position:absolute;inset-block-end:8px;inset-inline-end:8px;border-radius:10px;border:1px solid var(--bronze)}
canvas{display:none;width:100%;height:100%}
</style></head>
<body><video id="remote" playsinline autoplay></video><video id="local" playsinline autoplay muted></video><canvas id="wave"></canvas>
<script>
const remote=document.getElementById('remote'), local=document.getElementById('local'), wave=document.getElementById('wave');
let peer, stream, generation='', caller=false, configuration=[], video=false, record, microphone, audioContext, drawing;
let canvasColor='#19120f', bronzeColor='#e0be92';
let serial=Promise.resolve(), early=[], outbound=[], sent=[], muted=false, camera=true, facing='user';
const send=(event,rest={})=>{
 const payload={motexaConsultation:true,event,...rest};
 if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify(payload));
 else window.parent.postMessage(payload,location.origin==='null'?'*':location.origin);
};
const signal=(type,payload)=>send('signal',{type,payload:{...payload,generation}});
function stopTracks(media){media?.getTracks().forEach(track=>track.stop());}
function closeCall(){peer?.close();peer=null;stopTracks(stream);stream=null;remote.srcObject=null;local.srcObject=null;early=[];outbound=[];}
function clearRecorder(){clearTimeout(record?.timer);cancelAnimationFrame(drawing);audioContext?.close().catch(()=>{});audioContext=null;stopTracks(microphone);microphone=null;}
async function capture(videoOptions){return navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true},video:videoOptions});}
async function makeOffer(restart) {
 if(!peer||!caller)return;
 if(peer.signalingState==='have-local-offer'){
   signal('OFFER',peer.localDescription.toJSON());
   for(const candidate of sent)signal('ICE',candidate);
   return;
 }
 generation=crypto.randomUUID();
 outbound=[];sent=[];
 const offer=await peer.createOffer({iceRestart:restart});
 await peer.setLocalDescription(offer);
 signal('OFFER',peer.localDescription.toJSON()); flush();
}
function flush(){for(const candidate of outbound.splice(0)){sent.push(candidate);signal('ICE',candidate);}}
async function receive({type,payload}){
 if(!peer)return;
 if(type==='RESTART'&&caller){await makeOffer(true);return;}
 if(type==='OFFER'&&!caller){
   if(payload.generation===generation&&peer.localDescription?.type==='answer'){
     signal('ANSWER',peer.localDescription.toJSON());
     for(const candidate of sent)signal('ICE',candidate);
     return;
   }
   generation=payload.generation;
   outbound=[];sent=[];
   await peer.setRemoteDescription({type:'offer',sdp:payload.sdp});
   await peer.setLocalDescription(await peer.createAnswer());
   signal('ANSWER',peer.localDescription.toJSON());flush();
 } else if(type==='ANSWER'&&caller&&payload.generation===generation&&peer.signalingState==='have-local-offer'){
   await peer.setRemoteDescription({type:'answer',sdp:payload.sdp});
 } else if(type==='ICE'){
   if(payload.generation!==generation||!peer.remoteDescription){if(early.length<150)early.push(payload);return;}
   await peer.addIceCandidate(payload).catch(()=>{});
 }
 if(peer.remoteDescription){
   const ready=early.filter(candidate=>candidate.generation===generation);
   early=early.filter(candidate=>candidate.generation!==generation);
   for(const entry of ready)await peer.addIceCandidate(entry).catch(()=>{});
 }
}
async function start(options){
 closeCall();caller=options.caller;video=options.video;configuration=options.iceServers;
 stream=await capture(video?{facingMode:'user'}:false);local.srcObject=stream;
 local.style.display=video?'block':'none';
 peer=new RTCPeerConnection({iceServers:configuration});
 for(const track of stream.getTracks())peer.addTrack(track,stream);
 peer.onicecandidate=event=>{if(event.candidate)outbound.push(event.candidate.toJSON());};
 peer.ontrack=event=>{remote.srcObject=event.streams[0];remote.play().catch(()=>send('autoplay'));};
 peer.onconnectionstatechange=()=>send('state',{state:peer?.connectionState});
 // ICE trickles after the SDP. Candidate events produced after the initial flush are forwarded here.
 const connection=peer;
 const timer=setInterval(()=>{if(peer!==connection){clearInterval(timer);return;}if(generation)flush();},180);
 muted=false;camera=true;facing='user';
 if(caller)await makeOffer(false);
 else setTimeout(()=>{if(peer===connection&&!peer.remoteDescription)signal('RESTART',{});},2500);
 send('started');
}
async function flip(){
 if(!video||!peer||!stream)return;
 const old=stream.getVideoTracks()[0], sender=peer.getSenders().find(sender=>sender.track===old);
 if(!old||!sender)return;
 facing=facing==='user'?'environment':'user';
 const next=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:facing}}});
 const track=next.getVideoTracks()[0];track.enabled=camera;
 try {await sender.replaceTrack(track);}catch(error){stopTracks(next);throw error;}
 stream.removeTrack(old);old.stop();stream.addTrack(track);local.srcObject=stream;
}
function stopRecording(discard=false){
 const state=record;
 if(!state)return;
 state.processor.disconnect();state.input.disconnect();state.processor.onaudioprocess=null;
 clearRecorder();record=null;
 if(discard){send('record-cancelled');return;}
 if(!state.samples.length){send('error',{code:'record'});return;}
 const buffer=new ArrayBuffer(44+state.samples.length*2),view=new DataView(buffer);
 const ascii=(offset,text)=>{for(let i=0;i<text.length;i++)view.setUint8(offset+i,text.charCodeAt(i));};
 ascii(0,'RIFF');view.setUint32(4,buffer.byteLength-8,true);ascii(8,'WAVE');ascii(12,'fmt ');
 view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
 view.setUint32(24,16000,true);view.setUint32(28,32000,true);view.setUint16(32,2,true);view.setUint16(34,16,true);
 ascii(36,'data');view.setUint32(40,state.samples.length*2,true);
 for(let i=0;i<state.samples.length;i++)view.setInt16(44+i*2,state.samples[i],true);
 const reader=new FileReader();
 reader.onerror=()=>send('error',{code:'record'});
 reader.onload=()=>send('recorded',{mime:'audio/wav',base64:String(reader.result).split(',')[1]});
 reader.readAsDataURL(new Blob([buffer],{type:'audio/wav'}));
}
async function startRecording(){
 if(record)return;
 const Audio=window.AudioContext||window.webkitAudioContext;
 if(!Audio)throw Error('AudioContext unavailable');
 remote.style.display=local.style.display='none';wave.style.display='block';
 microphone=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
 audioContext=new Audio();
 await audioContext.resume();
 const input=audioContext.createMediaStreamSource(microphone);
 const processor=audioContext.createScriptProcessor(2048,1,1);
 const meter=audioContext.createAnalyser();
 meter.fftSize=512;
 const ratio=audioContext.sampleRate/16000;
 const state={processor,input,samples:[],offset:0,next:0,timer:0};
 record=state;
 processor.onaudioprocess=event=>{
   if(record!==state)return;
   const pcm=event.inputBuffer.getChannelData(0);
   const end=state.offset+pcm.length;
   while(state.next<end&&state.samples.length<16000*119){
     const sample=Math.max(-1,Math.min(1,pcm[Math.floor(state.next-state.offset)]));
     state.samples.push(Math.round(sample*(sample<0?32768:32767)));
     state.next+=ratio;
   }
   state.offset=end;
   if(state.samples.length>=16000*119)stopRecording();
 };
 input.connect(meter);input.connect(processor);processor.connect(audioContext.destination);
 state.timer=setTimeout(()=>stopRecording(),119000);
 const values=new Uint8Array(meter.fftSize),ctx=wave.getContext('2d');
 if(ctx){
  const draw=()=>{
    meter.getByteTimeDomainData(values);ctx.fillStyle=canvasColor;ctx.fillRect(0,0,wave.width,wave.height);
    ctx.strokeStyle=bronzeColor;ctx.lineWidth=2;ctx.beginPath();
    values.forEach((value,i)=>ctx.lineTo(i*wave.width/values.length,value*wave.height/256));
    ctx.stroke();drawing=requestAnimationFrame(draw);
  };draw();
 }
 send('recording');
}
async function handle(command){
 switch(command.action){
   case 'start':await start(command);break;
   case 'signals':for(const signal of command.signals)await receive(signal);break;
   case 'retry':if(caller)await makeOffer(true);else signal('RESTART',{});break;
   case 'stop':closeCall();break;
   case 'mic':muted=!muted;stream?.getAudioTracks().forEach(track=>track.enabled=!muted);send('mic',{muted});break;
   case 'camera':camera=!camera;stream?.getVideoTracks().forEach(track=>track.enabled=camera);send('camera',{camera});break;
   case 'flip':await flip();break;
   case 'play':await remote.play();break;
   case 'speaker':
    if(navigator.mediaDevices?.selectAudioOutput&&remote.setSinkId){
      const device=await navigator.mediaDevices.selectAudioOutput();await remote.setSinkId(device.deviceId);
    }else send('error',{code:'speaker'});
    break;
   case 'record-start':await startRecording();break;
   case 'record-stop':stopRecording();break;
   case 'record-cancel':stopRecording(true);break;
 }
}
window.motexaPeer=command=>{
 if(command.action==='appearance'){
   const root=document.documentElement;
   root.dataset.theme=command.dark===false?'light':'dark';
   root.dir=command.rtl===true?'rtl':'ltr';
   const colors=getComputedStyle(root);
   canvasColor=colors.getPropertyValue('--canvas').trim();
   bronzeColor=colors.getPropertyValue('--bronze').trim();
   return;
 }
 serial=serial.then(()=>handle(command)).catch(error=>{
   if(command.action==='start')closeCall();
   if(command.action==='record-start'){clearRecorder();record=null;}
   send('error',{code:['NotAllowedError','SecurityError','PermissionDeniedError'].includes(error.name)?'permission':command.action});
 });
};
window.addEventListener('message',event=>{if(event.source===parent&&event.data?.motexaCommand)window.motexaPeer(event.data.motexaCommand);});
window.addEventListener('pagehide',()=>{closeCall();clearRecorder();});
send('ready',{speaker:!!navigator.mediaDevices?.selectAudioOutput&&!!remote.setSinkId});
</script></body></html>`;
