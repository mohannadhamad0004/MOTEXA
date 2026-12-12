import {createElement,useCallback,useEffect,useRef} from 'react';
import {View} from 'react-native';
import {mapHtml,mapPayload,type MapProps} from './workshop-map';

export default function WorkshopMap(p:MapProps){
  const ref=useRef<HTMLIFrameElement>(null);
  const push=useCallback(()=>{
    ref.current?.contentWindow?.postMessage({motexaMap:'update',...mapPayload(p)},'*');
  },[p]);
  useEffect(()=>{
    const receive=(event:MessageEvent)=>{
      if(event.source!==ref.current?.contentWindow)return;
      const d=event.data;
      if(d?.motexaMap==='ready')push();
      if(d?.motexaMap==='tiles')p.onReady?.();
      if(d?.motexaMap==='error')p.onError?.();
      if(d?.motexaMap==='select'&&typeof d.id==='string')p.onSelect?.(d.id);
      if(d?.motexaMap==='pick'&&Number.isFinite(d.latitude)&&Number.isFinite(d.longitude))p.onPick?.({latitude:d.latitude,longitude:d.longitude});
    };
    window.addEventListener('message',receive);
    return()=>window.removeEventListener('message',receive);
  },[p,push]);
  useEffect(push,[push]);
  return <View style={{height:p.height??290,borderRadius:p.directory?0:22,overflow:'hidden'}}>
    {createElement('iframe',{ref,title:p.title??'Workshop map',srcDoc:mapHtml,sandbox:'allow-scripts allow-popups',
      style:{border:0,width:'100%',height:'100%'},onLoad:push})}
  </View>;
}
