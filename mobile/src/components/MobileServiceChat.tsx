import {useEffect,useRef,useState} from 'react';
import {View} from 'react-native';
import {MechanicButton,MechanicField,MechanicNote,useMechanicTheme} from './MechanicUI';
import {ReviewMessage} from './MechanicReviewElements';
import type {ConversationMessage} from './mechanic-workflow-api';
import {mechanicApi} from './mechanic-api';
import {mobileError,mobileRequest} from './mobile-service-api';

type Page = {messages:ConversationMessage[];hasMore:boolean};

export default function MobileServiceChat({id,mechanic,writable,path:customPath}:{id:string;mechanic:boolean;writable:boolean;path?:string}) {
  const {t,ar}=useMechanicTheme();
  const [latest,setLatest]=useState<ConversationMessage[]>([]);
  const [older,setOlder]=useState<ConversationMessage[]>([]);
  const [loaded,setLoaded]=useState(false);
  const [hasMore,setHasMore]=useState(false);
  const [olderHasMore,setOlderHasMore]=useState<boolean|null>(null);
  const [draft,setDraft]=useState('');
  const [sending,setSending]=useState(false);
  const [loadingOlder,setLoadingOlder]=useState(false);
  const [error,setError]=useState('');
  const [offline,setOffline]=useState(false);
  const sendingRef=useRef(false);
  const path=customPath??mobileRequest(id)+'/messages';

  useEffect(()=>{
    let mounted=true, running=false;
    async function refresh() {
      if (running) return;
      running=true;
      try {
        const page=await mechanicApi<Page>(path);
        if (mounted) {
          setLatest(current=>Array.from(new Map([...current,...page.messages].map(message=>[message.id,message])).values()));
          setHasMore(page.hasMore);
          setOffline(false);
          setLoaded(true);
        }
      } catch {if(mounted)setOffline(true);}
      finally {running=false;}
    }
    void refresh();
    const timer=setInterval(()=>void refresh(),4000);
    return ()=>{mounted=false;clearInterval(timer);};
  },[path]);

  const messages=Array.from(new Map([...older,...latest].map(message=>[message.id,message])).values())
    .sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));

  async function loadOlder() {
    if (!messages[0]||loadingOlder) return;
    setLoadingOlder(true);
    setError('');
    try {
      const page=await mechanicApi<Page>(path+'?before='+encodeURIComponent(messages[0].id));
      setOlder(current=>[...page.messages,...current]);
      setOlderHasMore(page.hasMore);
    } catch(e) {setError(mobileError(e,t));}
    finally {setLoadingOlder(false);}
  }

  async function send() {
    if (sendingRef.current||!draft.trim()) return;
    sendingRef.current=true;
    setSending(true);
    setError('');
    try {
      const {message}=await mechanicApi<{message:ConversationMessage}>(path,'POST',{body:draft.trim()});
      setLatest(current=>[...current,message]);
      setDraft('');
    } catch(e) {setError(mobileError(e,t));}
    finally {sendingRef.current=false;setSending(false);}
  }

  return <View style={{gap:10}}>
    {!loaded&&!offline&&<MechanicNote>{t('Loading conversation…','جارٍ تحميل المحادثة…')}</MechanicNote>}
    {loaded&&!messages.length&&<MechanicNote>{t('No messages yet.','لا توجد رسائل بعد.')}</MechanicNote>}
    {offline&&<MechanicNote error>{t('Conversation disconnected. Reconnecting…','انقطع اتصال المحادثة. جارٍ إعادة الاتصال…')}</MechanicNote>}
    {(olderHasMore??hasMore)&&<MechanicButton secondary busy={loadingOlder} label={t('Load older messages','تحميل رسائل أقدم')} onPress={()=>void loadOlder()}/>}
    {messages.map(message=><ReviewMessage key={message.id} sender={message.sender.fullName} body={message.body}
      time={new Date(message.createdAt).toLocaleString(ar?'ar':'en')}
      mine={message.sender.role===(mechanic?'MECHANIC':'CUSTOMER')}/>)}
    {writable&&<>
      <MechanicField label={t('Message','الرسالة')} value={draft} onChangeText={setDraft} maxLength={2000} editable={!sending} multiline/>
      <MechanicButton label={t('Send message','أرسل الرسالة')} busy={sending} disabled={!draft.trim()} onPress={()=>void send()}/>
    </>}
    {!!error&&<MechanicNote error>{error}</MechanicNote>}
  </View>;
}
