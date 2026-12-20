import {useEffect} from 'react';
import {AppState,Platform,Vibration} from 'react-native';
import {VideoView,useVideoPlayer} from 'expo-video';

const tone=require('../../assets/sounds/consultation-ring.wav');

export function ConsultationRingtone({incoming}:{incoming:boolean}){
 const player=useVideoPlayer(tone,instance=>{
  instance.loop=true;
  instance.volume=incoming?.75:.38;
 });
 useEffect(()=>{
  function stop(){
   player.pause();
   if(incoming&&Platform.OS!=='web')Vibration.cancel();
  }
  function sync(state:string|null){
   if(state&&state!=='active'){stop();return;}
   player.play();
   if(incoming&&Platform.OS!=='web')Vibration.vibrate([0,300,280,300,1500],true);
  }
  sync(AppState.currentState);
  const listener=AppState.addEventListener('change',sync);
  return()=>{
   listener.remove();
   if(incoming&&Platform.OS!=='web')Vibration.cancel();
  };
 },[incoming,player]);
 return Platform.OS==='web'?<VideoView player={player} nativeControls={false}
  style={{position:'absolute',width:1,height:1,opacity:0}}/>:null;
}
