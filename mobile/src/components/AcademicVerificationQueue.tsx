import {useEffect,useRef,useState} from 'react';
import {AppState,View} from 'react-native';
import {HeroReveal,Text} from './MotexaVisual';
import {MechanicChoice,MechanicNote,useMechanicTheme} from './MechanicUI';
import {WorkspaceBadge,WorkspaceButton,WorkspaceCard,WorkspaceHeading} from './MechanicWorkspaceUI';
import MotexaDialog from './MotexaDialog';
import MechanicDocuments from './MechanicDocuments';
import MechanicAcademicVerification from './MechanicAcademicVerification';
import {mechanicApi,type AcademicVerification} from './mechanic-api';
import type {ApplicationSummary} from './mechanic-workflow-api';

const api='/api/mechanics/admin/academic-verification/batches';
type Item={id:string;applicantName:string;state:'QUEUED'|'RUNNING'|'DONE';
  result:null|{decision:string;verification?:AcademicVerification}};
type Choice='accept'|'reject'|'completion'|'manual';
type Batch={id:string;createdAt:string;items:Item[]};

export default function AcademicVerificationQueue({applications,limit,onChanged}:{
  applications:ApplicationSummary[];limit:number;onChanged:()=>Promise<void>;
}){
  const m=useMechanicTheme(),{t}=m;
  const [selection,setSelection]=useState<string[]>([]);
  const [batches,setBatches]=useState<Batch[]>();
  const [openBatch,setOpenBatch]=useState<string>();
  const [confirm,setConfirm]=useState(false);
  const [showCandidates,setShowCandidates]=useState(false);
  const [expandedItem,setExpandedItem]=useState<string>();
  const [decision,setDecision]=useState<{id:string;choice:Choice}>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [pollError,setPollError]=useState(false);
  const [revision,refresh]=useState(0);
  const changes=useRef(onChanged);
  const observed=useRef(new Set<string>());
  const sending=useRef(false);
  useEffect(()=>{changes.current=onChanged;},[onChanged]);
  useEffect(()=>{
    let active=true,pending=false;
    async function poll(){
      if(pending||AppState.currentState==='background')return;
      pending=true;
      try{
        const data=await mechanicApi<{batches:Batch[]}>(api);
        if(!active)return;
        const finished=data.batches.flatMap(batch=>batch.items.filter(item=>item.state==='DONE').map(item=>item.id));
        if(finished.some(id=>!observed.current.has(id))){
          finished.forEach(id=>observed.current.add(id));
          void changes.current().catch(()=>{});
        }
        setBatches(data.batches);setPollError(false);
      }catch{if(active)setPollError(true);}
      finally{pending=false;}
    }
    const initial=setTimeout(()=>void poll(),0);
    const timer=setInterval(()=>void poll(),2500);
    const app=AppState.addEventListener('change',state=>{if(state==='active')void poll();});
    return()=>{active=false;clearTimeout(initial);clearInterval(timer);app.remove();};
  },[revision]);

  const candidates=applications.filter(item=>item.academicBulkEligible);
  const selected=candidates.filter(item=>selection.includes(item.userId));
  const formatter=new Intl.NumberFormat(m.ar?'ar':'en');
  const caption={fontSize:12,lineHeight:20,color:m.muted,textAlign:m.align};
  const choiceLabels={accept:t('Accept','قبول'),reject:t('Reject','رفض'),
    completion:t('Request Completion','طلب الاستكمال'),manual:t('Manual Review','مراجعة يدوية')};
  const recommended={APPROVED:choiceLabels.accept,REJECTED:choiceLabels.reject,
    REUPLOAD_REQUIRED:choiceLabels.completion,MANUAL_REVIEW:choiceLabels.manual};
  async function record(){
    if(!decision||sending.current)return;
    sending.current=true;setBusy(true);setError('');
    try{
      await mechanicApi(api+'/items/'+decision.id+'/decision','POST',{decision:decision.choice,reviewed:true});
      setDecision(undefined);refresh(value=>value+1);
      void changes.current().catch(()=>{});
    }catch(failure){
      setError(failure instanceof Error?failure.message:t('Could not record the decision.','تعذّر حفظ القرار.'));
      setDecision(undefined);
    }finally{sending.current=false;setBusy(false);}
  }
  function status(item:Item){
    if(item.state==='QUEUED')return t('Queued','بانتظار الفحص');
    if(item.state==='RUNNING')return t('Scanning license','جارٍ فحص الرخصة');
    switch(item.result?.decision){
      case 'AWAITING_LICENSE_REVIEW':return t('Ready for administrator review','جاهز لمراجعة المشرف');
      case 'APPROVED':return t('Approved','معتمد');
      case 'REJECTED':return t('Rejected','مرفوض');
      case 'REUPLOAD_REQUIRED':return t('Re-upload requested','طُلب إعادة الرفع');
      case 'SKIPPED':return t('Skipped · request or access changed','تم التخطي لتغيّر الطلب أو الصلاحية');
      case 'UNAVAILABLE':return t('Scanner unavailable · manual review','الفحص غير متاح · مراجعة يدوية');
      default:return t('Manual review','مراجعة يدوية');
    }
  }
  async function start(){
    if(sending.current||!selected.length)return;
    sending.current=true;setBusy(true);setError('');setConfirm(false);
    try{
      const result=await mechanicApi<{id:string}>(api,'POST',{
        targets:selected.map(({userId,submissionVersion})=>({userId,submissionVersion})),
      });
      setOpenBatch(result.id);setSelection([]);setShowCandidates(false);setExpandedItem(undefined);refresh(value=>value+1);
    }catch(failure){
      setError(failure instanceof Error?failure.message:t('Could not start the batch.','تعذّر تشغيل الدفعة.'));
    }finally{sending.current=false;setBusy(false);}
  }
  return <WorkspaceCard>
    <View testID="academic-license-queue" style={{gap:12}}>
      <WorkspaceHeading title={t('AI Batch OCR','الفحص الذكي الجماعي للرخص')}/>
      <Text style={caption}>{t('Run an academic license check for the selected pending applications.','اختَر الطلبات المعلّقة اللي بدك تفحص رخصها أكاديميًا.')}</Text>
      {candidates.length>0&&<>
        <View style={{flexDirection:m.row,flexWrap:'wrap',gap:8}}>
          <WorkspaceButton secondary small disabled={busy} label={selected.length?t('Clear selection','إلغاء التحديد'):
            t('Select all','تحديد الكل')+' · '+formatter.format(Math.min(limit,candidates.length))}
            onPress={()=>setSelection(selected.length?[]:candidates.slice(0,limit).map(item=>item.userId))}/>
          {candidates.length>6&&<WorkspaceButton secondary small label={showCandidates?t('Show fewer','عرض أقل'):
            t('Show all applicants','عرض جميع المتقدّمين')} onPress={()=>setShowCandidates(value=>!value)}/>}
        </View>
        {candidates.slice(0,showCandidates?candidates.length:6).map(candidate=>{
          const checked=selected.some(item=>item.userId===candidate.userId);
          return <MechanicChoice key={candidate.userId} label={candidate.user.fullName} selected={checked}
            disabled={busy||!checked&&selected.length>=limit}
            onPress={()=>setSelection(checked?selected.filter(item=>item.userId!==candidate.userId).map(item=>item.userId)
              :[...selected.map(item=>item.userId),candidate.userId])}/>;
        })}
      </>}
      {!candidates.length&&<Text style={caption}>{t('No eligible applications in this view.','ما في طلبات مؤهلة ضمن العرض الحالي.')}</Text>}
      <WorkspaceButton label={t('Verify with AI','افحص بالذكاء الاصطناعي')+' · '+formatter.format(selected.length)}
        disabled={busy||!selected.length} onPress={()=>setConfirm(true)}/>
      {!!error&&<MechanicNote error>{error}</MechanicNote>}
      {pollError&&<MechanicNote error>{t('Could not refresh batch progress. Retrying…','تعذّر تحديث تقدّم الدفعات. جارٍ إعادة المحاولة…')}</MechanicNote>}
      {!batches&&!pollError&&<Text style={caption}>{t('Loading batches…','جارٍ تحميل الدفعات…')}</Text>}
      {batches?.map(batch=>{
        const completed=batch.items.filter(item=>item.state==='DONE').length;
        const opened=(openBatch??batches[0]?.id)===batch.id;
        const count=(decision:string)=>batch.items.filter(item=>item.result?.decision===decision).length;
        const manual=count('MANUAL_REVIEW')+count('UNAVAILABLE');
        return <View key={batch.id} style={{gap:8,padding:11,borderRadius:16,borderWidth:1,borderColor:m.border,backgroundColor:m.soft}}>
          <WorkspaceButton secondary
            label={new Date(batch.createdAt).toLocaleString(m.ar?'ar':'en')+' · '+formatter.format(completed)+'/'+formatter.format(batch.items.length)}
            onPress={()=>setOpenBatch(opened?'':batch.id)}/>
          <View accessibilityRole="progressbar" accessibilityValue={{min:0,max:batch.items.length,now:completed}}
            style={{height:7,borderRadius:4,backgroundColor:m.border,overflow:'hidden',alignItems:m.ar?'flex-end':'flex-start'}}>
            <View style={{width:`${completed/batch.items.length*100}%` as const,height:7,backgroundColor:m.bronze}}/>
          </View>
          <Text style={caption}>{t('Remaining','المتبقي')} {formatter.format(batch.items.length-completed)}
            {' · '}{t('Awaiting review','بانتظار الاعتماد')} {formatter.format(count('AWAITING_LICENSE_REVIEW'))}
            {' · '}{t('Approved','المقبول')} {formatter.format(count('APPROVED'))}
            {' · '}{t('Rejected','المرفوض')} {formatter.format(count('REJECTED'))}
            {' · '}{t('Review','مراجعة')} {formatter.format(manual)}
            {' · '}{t('Re-upload','إعادة رفع')} {formatter.format(count('REUPLOAD_REQUIRED'))}
            {' · '}{t('Skipped','تم التخطي')} {formatter.format(count('SKIPPED'))}</Text>
          {opened&&<HeroReveal style={{gap:8}}>
            {batch.items.map(item=><View key={item.id} style={{gap:5,borderTopWidth:1,borderColor:m.border,paddingTop:8}}>
              <Text style={{...caption,color:m.ink,fontWeight:'700'}}>{item.applicantName}</Text>
              <WorkspaceBadge label={status(item)}/>
              {item.result?.verification&&<>
                <WorkspaceButton secondary small label={expandedItem===item.id?t('Hide details','إخفاء التفاصيل'):
                  t('Decision details','تفاصيل القرار')}
                  onPress={()=>setExpandedItem(expandedItem===item.id?undefined:item.id)}/>
                {expandedItem===item.id&&<HeroReveal>
                  <MechanicAcademicVerification result={item.result.verification}/>
                  {!!item.result.verification.documentId&&<MechanicDocuments certificateOnly documents={[{
                    id:item.result.verification.documentId,kind:'CERTIFICATE',
                    fileName:t('Open original license','افتح صورة الرخصة الأصلية'),mimeType:'',size:0,
                  }]}/>}
                  {item.result.verification.recommendation&&!item.result.verification.finalized&&<>
                    <Text style={caption}>{t('Recommendation','التوصية')+' · '+
                      (recommended[item.result.verification.recommendation as keyof typeof recommended]??choiceLabels.manual)}</Text>
                    <Text style={caption}>{t('OCR compares readable text. Verify authenticity independently.',
                      'يقارن OCR النص المقروء. تحقق من الأصالة بصورة مستقلة.')}</Text>
                    <View style={{flexDirection:m.row,flexWrap:'wrap',gap:8}}>
                      {(Object.keys(choiceLabels) as Choice[]).map(choice=><WorkspaceButton key={choice} secondary small
                        label={choiceLabels[choice]} disabled={busy||choice==='accept'&&item.result?.verification?.recommendation!=='APPROVED'}
                        onPress={()=>setDecision({id:item.id,choice})}/>)}
                    </View>
                  </>}
                </HeroReveal>}
              </>}
            </View>)}
          </HeroReveal>}
        </View>;
      })}
      <MotexaDialog visible={!!decision} title={decision?choiceLabels[decision.choice]:''}
        message={t('Confirm that you reviewed the original document and available evidence. This records your decision and notifies the mechanic.',
          'أكّد أنك راجعت الوثيقة الأصلية والأدلة المتاحة. سيُحفظ قرارك ويصل إشعار للميكانيكي.')}
        confirmText={t('Record decision','احفظ القرار')} cancelText={t('Cancel','إلغاء')}
        onCancel={()=>setDecision(undefined)} onConfirm={()=>void record()}/>
      <MotexaDialog visible={confirm} title={t('Start academic verification','بدء الفحص الأكاديمي')}
        message={t('The scan prepares recommendations for administrator review.','يجهّز الفحص توصيات يراجعها المشرف.')}
        confirmText={t('Start verification','ابدأ الفحص')} cancelText={t('Cancel','إلغاء')}
        onCancel={()=>setConfirm(false)} onConfirm={()=>void start()}/>
    </View>
  </WorkspaceCard>;
}
