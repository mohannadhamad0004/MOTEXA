import {useCallback,useEffect,useRef} from 'react';
import {useMechanicTheme} from './MechanicUI';
import {View} from 'react-native';
import {WebView} from 'react-native-webview';
import {peerHtml,type PeerProps} from './consultation-peer';

const source={html:peerHtml,baseUrl:'https://motexa.app/'};
export default function ConsultationPeer({command,onEvent,label,visible=true}:PeerProps){
  const ref=useRef<WebView>(null);
  const {dark,ar}=useMechanicTheme();
  const appearance=useCallback(()=>{
    const settings=JSON.stringify({action:'appearance',dark,rtl:ar});
    ref.current?.injectJavaScript('window.motexaPeer?.('+settings+');true;');
  },[dark,ar]);
  useEffect(appearance,[appearance]);
  useEffect(()=>{
    if(command)ref.current?.injectJavaScript('window.motexaPeer?.('+JSON.stringify(command)+');true;');
  },[command]);
  return <View style={{height:visible?210:1,overflow:'hidden',borderRadius:18}}>
    <WebView ref={ref} source={source} onLoadEnd={appearance} originWhitelist={['https://motexa.app','about:blank']}
      onShouldStartLoadWithRequest={request=>['about:blank','https://motexa.app/'].includes(request.url)}
      accessibilityLabel={label} allowsInlineMediaPlayback javaScriptEnabled mediaPlaybackRequiresUserAction={false}
      mediaCapturePermissionGrantType="prompt" setSupportMultipleWindows={false}
      onError={()=>onEvent({event:'error',code:'engine'})}
      onMessage={message=>{
        try{
          const data=JSON.parse(message.nativeEvent.data);
          if(data.motexaConsultation===true&&typeof data.event==='string')onEvent(data);
        }catch{}
      }}/>
  </View>;
}
