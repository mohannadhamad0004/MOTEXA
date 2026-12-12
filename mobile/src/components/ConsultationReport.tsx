import {useState} from 'react';
import {View} from 'react-native';
import {Text} from './MotexaVisual';
import {MechanicButton,MechanicField,MechanicNote,useMechanicTheme} from './MechanicUI';
import {ServiceJourneyHeading,ServiceJourneyPanel} from './ServiceJourneyPanel';
import {OwnerSurface} from './OwnerControls';
import {OwnerLine} from './OwnerUI';
import {categoryLabels,drivingLabels,label,outcomeLabels,severityLabels,type Handoff,type Report,type Room} from './consultation-api';
import {vehicleName} from './OwnerTypes';

export function ConsultationChoices({options,value,onChange,disabled}:{options:Record<string,[string,string]>;value:string;onChange:(value:string)=>void;disabled?:boolean}){
 const {t}=useMechanicTheme();
 return <View style={{gap:7}}>
  {Object.entries(options).map(([key,[en,ar]])=><MechanicButton key={key} secondary={key!==value}
    label={t(en,ar)} disabled={disabled} onPress={()=>onChange(key)}/>)}
 </View>;
}

export function ReportEditor({submit,busy}:{submit:(report:Record<string,string>)=>void;busy:boolean}){
 const {t,align,ink}=useMechanicTheme();
 const [open,setOpen]=useState(false);
 const [form,setForm]=useState({diagnosis:'',causes:'',actions:'',limitations:'',severity:'',driving:'',outcome:''});
 const update=(key:keyof typeof form,value:string)=>setForm(current=>({...current,[key]:value}));
 return <OwnerSurface>
  <MechanicButton secondary label={open?t('Hide report editor','أخفِ محرر التقرير'):t('Write consultation report','اكتب تقرير الاستشارة')} onPress={()=>setOpen(v=>!v)}/>
  {open&&<>
    <Text accessibilityRole="header" style={{color:ink,textAlign:align,fontSize:19,fontWeight:'600'}}>{t('Remote assessment','التقييم عن بُعد')}</Text>
    <MechanicField label={t('Preliminary diagnosis','التشخيص الأولي')} value={form.diagnosis} onChangeText={v=>update('diagnosis',v)} multiline maxLength={4000}/>
    <MechanicField label={t('Possible causes','الأسباب المحتملة')} value={form.causes} onChangeText={v=>update('causes',v)} multiline maxLength={4000}/>
    <MechanicField label={t('Recommended actions','الإجراءات الموصى بها')} value={form.actions} onChangeText={v=>update('actions',v)} multiline maxLength={4000}/>
    <MechanicField label={t('Assessment limitations','حدود التقييم عن بُعد')} value={form.limitations} onChangeText={v=>update('limitations',v)} multiline maxLength={2000}/>
    <Text style={{color:ink,textAlign:align}}>{t('Severity','الخطورة')}</Text>
    <ConsultationChoices options={severityLabels} value={form.severity} onChange={v=>update('severity',v)}/>
    <Text style={{color:ink,textAlign:align}}>{t('Continued driving','مواصلة القيادة')}</Text>
    <ConsultationChoices options={drivingLabels} value={form.driving} onChange={v=>update('driving',v)}/>
    <Text style={{color:ink,textAlign:align}}>{t('Recommended next service','الخدمة التالية الموصى بها')}</Text>
    <ConsultationChoices options={outcomeLabels} value={form.outcome} onChange={v=>update('outcome',v)}/>
    <MechanicButton busy={busy} label={t('Save report and complete consultation','احفظ التقرير وأكمل الاستشارة')}
      disabled={form.diagnosis.trim().length<10||[form.causes,form.actions,form.limitations].some(value=>value.trim().length<5)
        ||!form.severity||!form.driving||!form.outcome} onPress={()=>submit(form)}/>
  </>}
 </OwnerSurface>;
}

export function ReportView({report}:{report:Report}){
 const {t,ar}=useMechanicTheme();
 const values=[
  [t('Vehicle','المركبة'),vehicleName(report.vehicle)],[t('Mechanic','الميكانيكي'),report.mechanic],
  [t('Report date','تاريخ التقرير'),new Date(report.date).toLocaleString(ar?'ar':'en')],
  [t('Problem category','نوع المشكلة'),label(categoryLabels,report.category,t)],[t('Original problem','المشكلة الأصلية'),report.description],
  [t('Preliminary diagnosis','التشخيص الأولي'),report.diagnosis],[t('Possible causes','الأسباب المحتملة'),report.causes],
  [t('Severity','الخطورة'),label(severityLabels,report.severity,t)],[t('Recommended actions','الإجراءات الموصى بها'),report.actions],
  [t('Continued driving','مواصلة القيادة'),label(drivingLabels,report.driving,t)],[t('Remote assessment limitations','حدود التقييم عن بُعد'),report.limitations],
  [t('Recommended next service','الخدمة التالية الموصى بها'),label(outcomeLabels,report.outcome,t)],
 ];

 return <ServiceJourneyPanel>
  <ServiceJourneyHeading icon="clipboard-outline" title={t('Consultation report','تقرير الاستشارة')}
    subtitle={label(outcomeLabels,report.outcome,t)}/>
  {values.map(([name,value])=><OwnerLine key={name} label={name} value={value}/>)}
 </ServiceJourneyPanel>;
}

export function ConsultationReview({room,submit,busy,onHandoff}:{room:Room;submit:(body:unknown)=>void;busy:boolean;onHandoff?:(handoff:Handoff)=>void}){
 const {t}=useMechanicTheme();
 const [rating,setRating]=useState(0),[feedback,setFeedback]=useState(''),[confirm,setConfirm]=useState(false);
 const outcome=room.report?.outcome;
 const transferable=!!(onHandoff&&room.vehicleId&&['WORKSHOP','ON_SITE'].includes(outcome??''));
 return <OwnerSurface>
  {room.rating!==null?<OwnerLine label={t('Customer review','مراجعة العميل')} value={room.rating+'/5 · '+room.feedback}/>
    :onHandoff&&<>
      <ConsultationChoices options={{1:['1 / 5','١ / ٥'],2:['2 / 5','٢ / ٥'],3:['3 / 5','٣ / ٥'],4:['4 / 5','٤ / ٥'],5:['5 / 5','٥ / ٥']}}
        value={String(rating)} onChange={value=>setRating(Number(value))}/>
      <MechanicField label={t('Written feedback','مراجعتك المكتوبة')} value={feedback} onChangeText={setFeedback} maxLength={1000} multiline/>
      <MechanicButton busy={busy} disabled={!rating||feedback.trim().length<2} label={t('Submit review','أرسل المراجعة')} onPress={()=>submit({rating,feedback})}/>
    </>}
  {transferable&&(confirm?<View style={{gap:9}}>
    <MechanicNote>{t('Share the vehicle, original problem, problem attachments and report with the mechanic you book. You can review the new request before sending it.','شارك المركبة والمشكلة الأصلية ومرفقاتها والتقرير مع الميكانيكي الذي تحجز معه. يمكنك مراجعة الطلب الجديد قبل إرساله.')}</MechanicNote>
    <MechanicButton label={t('Continue and share context','تابع وشارك التفاصيل')} onPress={()=>onHandoff?.({
      id:room.id,vehicleId:room.vehicleId!,specialization:room.specialization,category:room.category,
      title:label(categoryLabels,room.category,t),description:room.description,outcome:outcome as Handoff['outcome'],attachmentCount:room.attachments.length,
    })}/>
    <MechanicButton secondary label={t('Keep consultation open','ابقَ في الاستشارة')} onPress={()=>setConfirm(false)}/>
  </View>:<MechanicButton label={label(outcomeLabels,outcome!,t)} onPress={()=>setConfirm(true)}/>)}
 </OwnerSurface>;
}
