import {useRef,useState} from 'react';
import {MechanicButton,MechanicField,MechanicNote,useMechanicTheme} from './MechanicUI';
import {WorkspaceSheet} from './MechanicWorkspaceUI';
import {mechanicApi,type MechanicProfile} from './mechanic-api';
import {mobileError} from './mobile-service-api';

export default function MechanicPublicServiceEditor({profile,onUpdated}:{profile:MechanicProfile;onUpdated:(newProfile:MechanicProfile)=>void}){
 const {t}=useMechanicTheme();
 const [open,setOpen]=useState(false),[summary,setSummary]=useState(''),[phone,setPhone]=useState(''),[areas,setAreas]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const saving=useRef(false);
 async function save(){
  if(saving.current)return;
  saving.current=true;setBusy(true);setError('');
  try{
   const data=await mechanicApi<{profile:MechanicProfile}>('/api/mechanics/me/service-profile','PATCH',{
    experienceSummary:summary,phoneNumber:phone,coverageAreas:areas.split(/[,،\n]/).map(area=>area.trim()).filter(Boolean),
   });
   onUpdated(data.profile);setOpen(false);
  }catch(e){setError(mobileError(e,t));}
  finally{setBusy(false);saving.current=false;}
 }
 return <>
   <MechanicButton secondary label={t('Edit public service details','عدّل تفاصيل الخدمة العامة')} onPress={()=>{
    setSummary(profile.experienceSummary??'');setPhone(profile.phoneNumber??'');setAreas(profile.coverageAreas.join(', '));setError('');setOpen(true);
   }}/>
   <WorkspaceSheet visible={open} title={t('Public service details','تفاصيل الخدمة العامة')} onClose={()=>{if(!busy)setOpen(false);}}>
    <MechanicField label={t('Professional summary','الملخص المهني')} value={summary} onChangeText={setSummary} maxLength={2000} multiline editable={!busy}/>
    <MechanicField label={t('Service contact number','رقم التواصل للخدمة')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={24} editable={!busy}/>
    {profile.offersOnSite&&<MechanicField label={t('Coverage cities, separated by commas','مدن التغطية، مفصولة بفواصل')} value={areas} onChangeText={setAreas} editable={!busy} multiline/>}
    <MechanicButton busy={busy} disabled={summary.trim().length<5||phone.trim().length<8||(profile.offersOnSite&&!areas.trim())}
     label={t('Save service details','احفظ تفاصيل الخدمة')} onPress={()=>void save()}/>
    {!!error&&<MechanicNote error>{error}</MechanicNote>}
   </WorkspaceSheet>
 </>;
}
