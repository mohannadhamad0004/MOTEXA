import {useCallback,useEffect,useRef} from 'react';
import {AudioModule,requestRecordingPermissionsAsync,useAudioStream} from 'expo-audio';
import {File,Paths} from 'expo-file-system';
import {AppState} from 'react-native';
import ConsultationPeer from './ConsultationPeer';
import {consultationKey} from './consultation-api';
import {ConsultationVoiceWav} from './consultation-voice-wav';
import type {PeerEvent,PeerProps} from './consultation-peer';

type Capture={audio:ConsultationVoiceWav;announced:boolean};

function NativeCapture({command,onEvent}:PeerProps){
  const active=useRef<Capture|null>(null);
  const mounted=useRef(true);
  const emit=useRef(onEvent);
  const finishRef=useRef<(reason:'send'|'cancel'|'microphone')=>void>(()=>{});
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const emitWhileMounted=(event:PeerEvent)=>{if(mounted.current)emit.current(event);};
  const {stream}=useAudioStream({sampleRate:16000,channels:1,encoding:'float32',onBuffer:buffer=>{
    const capture=active.current;
    if(!capture)return;
    try{
      const full=capture.audio.append(buffer.data,buffer.sampleRate,buffer.channels);
      if(!capture.announced&&capture.audio.seconds>0){
        capture.announced=true;
        clearTimeout(timer.current);
        emitWhileMounted({event:'recording'});
      }
      if(full)finishRef.current('send');
    }catch{finishRef.current('microphone');}
  }});

  const finish=useCallback(async(reason:'send'|'cancel'|'microphone')=>{
    const capture=active.current;
    if(!capture)return;
    active.current=null;
    clearTimeout(timer.current);
    try{stream.stop();}catch{
      if(mounted.current)emit.current({event:'error',code:'microphone'});
      return;
    }
    if(reason==='cancel'){
      if(mounted.current)emit.current({event:'record-cancelled'});
      return;
    }
    if(reason==='microphone'||capture.audio.seconds<.15){
      if(mounted.current)emit.current({event:'error',code:reason==='microphone'?'microphone':'too-short'});
      return;
    }
    const file=new File(Paths.cache,'motexa-voice-'+consultationKey()+'.wav');
    try{
      file.create();
      file.write(capture.audio.encode());
      const base64=await file.base64();
      if(mounted.current)emit.current({event:'recorded',mime:'audio/wav',base64});
    }catch{
      if(mounted.current)emit.current({event:'error',code:'record'});
    }finally{if(file.exists)file.delete();}
  },[stream]);

  useEffect(()=>{emit.current=onEvent;},[onEvent]);
  useEffect(()=>{finishRef.current=reason=>void finish(reason);},[finish]);
  useEffect(()=>{
    mounted.current=true;
    emit.current({event:'ready'});
    const application=AppState.addEventListener('change',state=>{
      if(state==='background'&&(active.current?.announced||stream.isStreaming))void finish('cancel');
    });
    return()=>{
      mounted.current=false;
      active.current=null;
      clearTimeout(timer.current);
      application.remove();
    };
  },[finish,stream]);

  useEffect(()=>{
    const action=command?.action;
    if(action==='record-stop'){void finish('send');return;}
    if(action==='record-cancel'){void finish('cancel');return;}
    if(action!=='record-start'||active.current)return;
    const capture={audio:new ConsultationVoiceWav(),announced:false};
    active.current=capture;
    async function start(){
      try{
        const permission=await requestRecordingPermissionsAsync();
        if(!mounted.current||active.current!==capture)return;
        if(!permission.granted){
          active.current=null;
          emit.current({event:'error',code:'permission',canAskAgain:permission.canAskAgain});
          return;
        }
        timer.current=setTimeout(()=>void finish('microphone'),6000);
        await stream.start();
        if(active.current!==capture&&mounted.current)stream.stop();
      }catch{
        if(mounted.current&&active.current===capture)void finish('microphone');
      }
    }
    void start();
  },[command,finish,stream]);
  return null;
}

export default function ConsultationVoiceCapture(props:PeerProps){
  return typeof Reflect.get(AudioModule, 'AudioStream')==='function'?<NativeCapture {...props}/>:<ConsultationPeer {...props}/>;
}
