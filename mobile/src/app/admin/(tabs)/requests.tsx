import {useEffect,useRef,useState} from 'react';
import {ScrollView,View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import BrandHeader from '../../../components/BrandHeader';
import {CanvasFill} from '../../../components/BrandSurfaces';
import {Text} from '../../../components/MotexaVisual';
import {MechanicButton,MechanicNote,useMechanicTheme} from '../../../components/MechanicUI';
import {ServiceJourneyHeading,ServiceJourneyPanel} from '../../../components/ServiceJourneyPanel';
import {mechanicApi} from '../../../components/mechanic-api';

type RequestSummary={id:string;mode:string;status:string;createdAt:string;updatedAt:string};
type Feed={requests:RequestSummary[];nextCursor:string|null};
const modes:Record<string,[string,string]>={ALL:['All services','كل الخدمات'],WORKSHOP:['Workshop','الورشة'],
 ON_SITE:['Mobile mechanic','ميكانيكي متنقل'],ONLINE:['Online consultation','استشارة أونلاين']};
const statuses:Record<string,[string,string]>={NEW:['Waiting','بانتظار الرد'],ACCEPTED:['Accepted','مقبول'],
 IN_PROGRESS:['In progress','قيد التنفيذ'],COMPLETED:['Completed','مكتمل'],DECLINED:['Declined','مرفوض'],
 CANCELLED:['Cancelled','ملغى'],EXPIRED:['Expired','منتهي الصلاحية']};
const route=(mode:string,cursor?:string)=>'/api/admin-management/service-requests?mode='+mode+(cursor?'&cursor='+encodeURIComponent(cursor):'');

export default function RequestsScreen(){
 const {t,ar,row,align,ink,muted,canvas,border}=useMechanicTheme();
 const insets=useSafeAreaInsets();
 const [mode,setMode]=useState('ALL'),[revision,setRevision]=useState(0);
 const [feed,setFeed]=useState<(Feed&{mode:string;revision:number})|null>(null),[failed,setFailed]=useState(false),[busy,setBusy]=useState(false);
 const loadingMore=useRef(false);
 const current=feed?.mode===mode&&feed.revision===revision?feed:null;
 useEffect(()=>{
  let live=true;
  void mechanicApi<Feed>(route(mode)).then(value=>{if(live){setFailed(false);setFeed({...value,mode,revision});}})
    .catch(()=>{if(live)setFailed(true);});
  return()=>{live=false;};
 },[mode,revision]);

 async function next(){
  if(!current?.nextCursor||loadingMore.current)return;
  loadingMore.current=true;setBusy(true);setFailed(false);
  try{
   const page=await mechanicApi<Feed>(route(mode,current.nextCursor));
   setFeed(value=>value?.mode===mode&&value.revision===revision
    ?{...value,requests:[...value.requests,...page.requests],nextCursor:page.nextCursor}:value);
  }catch{setFailed(true);}
  finally{setBusy(false);loadingMore.current=false;}
 }
 return <View style={{flex:1,backgroundColor:canvas}}>
  <CanvasFill/>
  <ScrollView contentContainerStyle={{width:'100%',maxWidth:720,alignSelf:'center',padding:16,paddingTop:insets.top+8,
    paddingBottom:insets.bottom+116,gap:14}}>
   <BrandHeader/>
   <ServiceJourneyPanel>
    <ServiceJourneyHeading icon="receipt-outline" title={t('Service requests','طلبات الخدمات')}/>
    <View style={{flexDirection:row,flexWrap:'wrap',gap:8}}>
     {Object.entries(modes).map(([key,label])=><MechanicButton key={key} label={t(...label)} secondary={mode!==key}
      onPress={()=>{setFailed(false);setMode(key);}}/>)}
    </View>
    {failed&&<MechanicNote error>{t('Could not load service requests.','تعذّر تحميل طلبات الخدمات.')}</MechanicNote>}
    {!current&&!failed&&<MechanicNote>{t('Loading service requests…','جارٍ تحميل طلبات الخدمات…')}</MechanicNote>}
    {current&&!current.requests.length&&<MechanicNote>{t('No requests for this service.','لا توجد طلبات لهذه الخدمة.')}</MechanicNote>}
    {current?.requests.map(request=><View key={request.id} style={{gap:5,paddingVertical:10,borderBottomWidth:1,borderColor:border}}>
     <Text style={{fontWeight:'700',color:ink,textAlign:align}}>{modes[request.mode]?t(...modes[request.mode]):request.mode}</Text>
     <Text style={{color:ink,textAlign:align}}>{statuses[request.status]?t(...statuses[request.status]):request.status}</Text>
     <Text style={{fontSize:12,color:muted,textAlign:align}}>{new Date(request.createdAt).toLocaleString(ar?'ar':'en')}</Text>
    </View>)}
    {!!current?.nextCursor&&<MechanicButton secondary busy={busy} label={t('Load more','تحميل المزيد')} onPress={()=>void next()}/>}
    <MechanicButton secondary label={t('Refresh requests','حدّث الطلبات')} onPress={()=>{setFailed(false);setRevision(value=>value+1);}}/>
   </ServiceJourneyPanel>
  </ScrollView>
 </View>;
}
