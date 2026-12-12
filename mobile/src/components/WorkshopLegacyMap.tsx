import {useCallback,useEffect,useRef} from 'react';
import {View} from 'react-native';
import {WebView} from 'react-native-webview';
import {mapHtml,mapPayload,type MapProps} from './workshop-map';

export default function WorkshopMap(p:MapProps){
  const ref=useRef<WebView>(null);
  const push=useCallback(()=>{
    ref.current?.injectJavaScript('window.applyMotexaMap?.('+JSON.stringify(mapPayload(p))+');true;');
  },[p]);
  useEffect(push,[push]);
  return <View style={{height:p.height??290,borderRadius:p.directory?0:22,overflow:'hidden'}}>
    <WebView ref={ref} source={{html:mapHtml,baseUrl:'https://motexa.app/'}} originWhitelist={['*']}
      userAgent="MOTEXA/1.0 (Workshop navigation)" accessibilityLabel={p.title} onError={p.onError} onLoadEnd={push}
      onMessage={event=>{
        try{
          const d=JSON.parse(event.nativeEvent.data);
          if(d.motexaMap==='ready')push();
          if(d.motexaMap==='tiles')p.onReady?.();
          if(d.motexaMap==='error')p.onError?.();
          if(d.motexaMap==='select'&&typeof d.id==='string')p.onSelect?.(d.id);
          if(d.motexaMap==='pick'&&Number.isFinite(d.latitude)&&Number.isFinite(d.longitude))p.onPick?.({latitude:d.latitude,longitude:d.longitude});
        }catch{}
      }} style={{flex:1,backgroundColor:'#2B231D'}}/>
  </View>;
}
