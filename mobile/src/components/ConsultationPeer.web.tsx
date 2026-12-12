import {useCallback,useEffect,useRef} from 'react';
import {useMechanicTheme} from './MechanicUI';
import {peerHtml,type PeerProps} from './consultation-peer';

export default function ConsultationPeer({command,onEvent,label,visible=true}:PeerProps){
  const frame=useRef<HTMLIFrameElement>(null);
  const {dark,ar}=useMechanicTheme();
  const appearance=useCallback(()=>{
    frame.current?.contentWindow?.postMessage({motexaCommand:{action:'appearance',dark,rtl:ar}},window.location.origin);
  },[dark,ar]);
  useEffect(appearance,[appearance]);
  useEffect(()=>{
    const receive=(event:MessageEvent)=>{
      if(event.source===frame.current?.contentWindow&&event.origin===window.location.origin&&event.data?.motexaConsultation)
        onEvent(event.data);
    };
    window.addEventListener('message',receive);
    return ()=>window.removeEventListener('message',receive);
  },[onEvent]);
  useEffect(()=>{
    if(command)frame.current?.contentWindow?.postMessage({motexaCommand:command},window.location.origin);
  },[command]);
  return <iframe ref={frame} title={label} srcDoc={peerHtml} onLoad={appearance} allow="camera; microphone; autoplay; speaker-selection"
    sandbox="allow-scripts allow-same-origin" style={{height:visible?'clamp(210px, 38vw, 420px)':1,width:'100%',border:0,borderRadius:18}}/>;
}
