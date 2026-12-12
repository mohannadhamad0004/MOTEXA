import {useEffect,useState} from 'react';
import {AppState,View} from 'react-native';
import {MechanicButton,MechanicNote,useMechanicTheme} from './MechanicUI';
import {mechanicApi} from './mechanic-api';
import {mobileService,mobileNoticeLabel,type MobileNotice} from './mobile-service-api';

export default function MobileServiceUpdate({onOpen}:{onOpen:(id:string)=>void}) {
  const {t}=useMechanicTheme();
  const [notice,setNotice]=useState<(MobileNotice & {serviceRequestId:string})|null>(null);

  useEffect(()=>{
    let live=true, loading=false;
    async function refresh() {
      if (!live || loading || (AppState.currentState && AppState.currentState !== 'active')) return;
      loading=true;
      try {
        const result=await mechanicApi<{notice:(MobileNotice & {serviceRequestId:string})|null}>(mobileService+'/updates');
        if(live)setNotice(result.notice);
      } catch {
        // The persisted update remains available when the connection resumes.
      } finally {loading=false;}
    }
    void refresh();
    const timer=setInterval(()=>void refresh(),8000);
    const subscription=AppState.addEventListener('change',state=>{if(state==='active')void refresh();});
    return ()=>{live=false;clearInterval(timer);subscription.remove();};
  },[]);

  if(!notice)return null;
  return <View style={{gap:8,paddingVertical:8}}>
    <MechanicNote>{mobileNoticeLabel(notice.kind,t)}</MechanicNote>
    <MechanicButton secondary label={t('Open mobile service update','افتح تحديث الخدمة المتنقلة')} onPress={()=>onOpen(notice.serviceRequestId)}/>
  </View>;
}
