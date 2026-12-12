import {useState} from 'react';
import {Image,View} from 'react-native';
import {Button,JourneyState} from './design-system';
import {useMechanicTheme} from './MechanicUI';
import {mechanicApi} from './mechanic-api';

export default function RequestIssuePhoto({id,path}:{id:string;path?:string}){
  const m=useMechanicTheme();
  const [uri,setUri]=useState('');
  const [busy,setBusy]=useState(false);
  const [failed,setFailed]=useState(false);
  async function load(){
    setBusy(true);setFailed(false);
    try{
      const data=await mechanicApi<{photo:{dataUri:string}}>(path??('/api/service-requests/'+encodeURIComponent(id)+'/photo'));
      setUri(data.photo.dataUri);
    }catch{setFailed(true);}finally{setBusy(false);}
  }
  return <View style={{gap:8}}>
    {uri?<Image source={{uri}} accessibilityLabel={m.t('Photo of the reported issue','صورة المشكلة المبلّغ عنها')}
      resizeMode="contain" style={{height:160,width:'100%',borderRadius:14,backgroundColor:m.canvas}}/>:
      <Button secondary busy={busy} label={m.t('View issue photo','عرض صورة المشكلة')} onPress={()=>void load()}/>}
    {failed&&<JourneyState kind="error" title={m.t('Could not load the photo','تعذّر تحميل الصورة')}/>}
  </View>;
}
