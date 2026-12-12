import OwnerModeTabs from './OwnerModeTabs';
import {workshopJourney} from './DesignTokens';
import WorkshopDestination from './WorkshopDestination';
import {View,ActivityIndicator} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {Text,HeroReveal} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import {OwnerHeading,OwnerBookingRail} from './OwnerDesign';
import {OwnerButton,OwnerField,OwnerSurface,OwnerTag} from './OwnerControls';
import {OwnerLine} from './OwnerUI';
import Pressable from './MotionPressable';
import {mechanicSpecializations} from './mechanic-api';
import type {OwnerMechanic} from './OwnerTypes';
export function useOwnerModeLabel(){const m=useMechanicTheme();return (v:string)=>v==='WORKSHOP'?m.t('Workshop visit','زيارة الورشة'):v==='ON_SITE'?m.t('Mobile mechanic','ميكانيكي متنقل'):m.t('Online consultation','استشارة أونلاين');}
function useSpecs(){const m=useMechanicTheme();return (key:string)=>{const v=mechanicSpecializations.find(v=>v[0]===key);return v?m.t(v[1],v[2]):key;};}
export function OwnerMechanicDirectory({mode,city,onCity,items,searching,searched,busy,onSearch,onOpen,onChangeMode,onMode}:{mode:string;city:string;onCity:(v:string)=>void;items:OwnerMechanic[];searching:boolean;searched:boolean;busy:boolean;onSearch:()=>void;onOpen:(v:OwnerMechanic)=>void;onChangeMode:()=>void;onMode?:(v:string)=>void}){const m=useMechanicTheme(),modeLabel=useOwnerModeLabel(),spec=useSpecs();return <View style={{gap:18,paddingBottom:25}}><OwnerBookingRail step={3}/><OwnerHeading kicker={m.t('FIND YOUR SPECIALIST','اختَر أهل الخبرة')} title={m.t('The right expertise.','الخبرة المناسبة لسيارتك.')}/><Text style={{fontSize:14,lineHeight:26,color:m.muted,textAlign:m.align}}>{m.t('Compare specialties, experience and workshop location. Open a profile before choosing.','قارن التخصص والخبرة وموقع الورشة، وافتح الملف قبل الاختيار.')}</Text>{onMode&&<OwnerModeTabs value={mode} onChange={onMode} disabled={busy||searching}/>}<View style={{flexDirection:m.row,alignItems:'center',gap:9}}><OwnerTag icon="construct-outline" label={modeLabel(mode)} active/><Pressable accessibilityRole="button" accessibilityLabel={m.t('Change service type','تغيير نوع الخدمة')} disabled={busy||searching} onPress={onChangeMode} style={{minHeight:44,justifyContent:'center',paddingHorizontal:7}}><Text style={{fontSize:12,color:m.muted}}>{m.t('Change','تغيير')}</Text></Pressable></View><View style={{flexDirection:m.row,alignItems:'flex-end',gap:10}}><View style={{flex:1}}><OwnerField icon="location-outline" label={m.t('City — optional','المدينة — اختياري')} value={city} onChangeText={onCity} maxLength={80} editable={!busy&&!searching} placeholder={m.t('All cities, or enter a city','كل المدن، أو أدخل مدينة')}/></View><Pressable focusVisibleOnly accessibilityRole="button" accessibilityLabel={m.t('Find approved mechanics','البحث عن ميكانيكيين معتمدين')} disabled={busy||searching} onPress={onSearch} style={{width:54,height:54,borderRadius:27,backgroundColor:m.primary,alignItems:'center',justifyContent:'center'}}>{searching?<ActivityIndicator color={m.primaryInk}/>:<Ionicons name="search-outline" size={22} color={m.primaryInk}/>}</Pressable></View><View style={{flexDirection:m.row,alignItems:'center',gap:10,paddingTop:6}}><Text style={{fontSize:11,letterSpacing:m.ar?0:1.4,color:m.muted,textAlign:m.align}}>{m.t('APPROVED PROFESSIONALS','الميكانيكيون المعتمدون')}</Text><View style={{height:1,backgroundColor:m.border,flex:1}}/><Text style={{fontSize:12,color:m.bronze}}>{searching?'—':String(items.length).padStart(2,'0')}</Text></View>
 {searching?<View style={{paddingVertical:30,gap:12,alignItems:'center'}}><ActivityIndicator color={m.bronze}/><Text style={{fontSize:12,color:m.muted}}>{m.t('Finding your specialist…','بنبحث عن أهل الخبرة…')}</Text></View>:searched&&!items.length?<OwnerSurface><View style={{alignItems:'center',paddingVertical:20,gap:15}}><Ionicons name="construct-outline" size={40} color={m.bronze}/><Text style={{fontSize:21,lineHeight:34,color:m.ink,textAlign:'center',fontWeight:'600'}}>{m.t('No matching mechanics yet.','ما في ميكانيكي مطابق حاليًا.')}</Text><Text style={{fontSize:12,lineHeight:25,color:m.muted,textAlign:'center'}}>{m.t('Try another city or service. Only approved mechanics offering your selected service appear here.','جرّب مدينة أو خدمة ثانية. بنعرض المعتمدين اللي بيقدّموا خدمتك المختارة فقط.')}</Text><OwnerButton secondary label={m.t('Change service type','تغيير نوع الخدمة')} onPress={onChangeMode}/></View></OwnerSurface>:items.map((p,i)=><HeroReveal key={p.userId} delay={Math.min(i,4)*45}><OwnerSurface><View style={{flexDirection:m.row,alignItems:'center',justifyContent:'space-between'}}><Text style={{fontSize:11,letterSpacing:1.4,color:m.bronze}}>{m.t('SPECIALIST','أهل الخبرة')+' / '+String(i+1).padStart(2,'0')}</Text><Ionicons name="shield-checkmark-outline" size={17} color={m.bronze}/></View><View style={{flexDirection:m.row,alignItems:'center',gap:11}}><View style={{width:51,height:51,borderRadius:26,borderWidth:1,borderColor:m.border,backgroundColor:m.canvas,alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:23,color:m.bronze}}>{p.user.fullName.slice(0,1)}</Text><View style={{position:'absolute',bottom:-2,right:-3,width:19,height:19,borderRadius:10,backgroundColor:m.bronze,alignItems:'center',justifyContent:'center'}}><Ionicons name="checkmark" size={12} color={m.canvas}/></View></View><View style={{flex:1,gap:3}}><Text style={{fontSize:20,lineHeight:31,fontWeight:'600',color:m.ink,textAlign:m.align}}>{p.workshopName||p.user.fullName}</Text>{!!p.workshopName&&<Text style={{fontSize:12,lineHeight:23,color:m.muted,textAlign:m.align}}>{p.user.fullName}</Text>}</View></View><View style={{flexDirection:m.row,flexWrap:'wrap',gap:6}}>{!!p.city&&<OwnerTag icon="location-outline" label={p.city}/>}{p.yearsOfExperience!=null&&<OwnerTag icon="ribbon-outline" label={p.yearsOfExperience+' '+m.t('years experience','سنوات خبرة')}/>}<OwnerTag icon="shield-checkmark-outline" label={m.t('MOTEXA approved','معتمد من MOTEXA')} active/></View>{!!p.workshopAddress&&mode==='WORKSHOP'&&<Text style={{fontSize:13,lineHeight:25,color:m.muted,textAlign:m.align}}>{p.workshopAddress}</Text>}<Text style={{fontSize:14,lineHeight:27,color:m.ink,textAlign:m.align}}>{p.specializations.length?p.specializations.map(spec).join(' · '):m.t('Specialties not provided','التخصصات غير مضافة')}</Text><OwnerButton secondary label={m.t('View mechanic profile','عرض ملف الميكانيكي')} onPress={()=>onOpen(p)} disabled={busy}/></OwnerSurface></HeroReveal>)}
 </View>;}
export function OwnerMechanicProfile({mechanic,mode,busy,onRequest}:{
  mechanic:OwnerMechanic;mode:string;busy:boolean;onRequest:()=>void;
}){
  const m=useMechanicTheme();
  const colors=m.dark?workshopJourney.dark:workshopJourney.light;
  const spec=useSpecs();
  const modeLabel=useOwnerModeLabel();
  const modes=[mechanic.offersWorkshop&&'WORKSHOP',mechanic.offersOnSite&&'ON_SITE',mechanic.offersOnline&&'ONLINE']
    .filter((value):value is string=>typeof value==='string');
  const workshop=mode==='WORKSHOP';
  const title=workshop&&mechanic.workshopName?mechanic.workshopName:mechanic.user.fullName;
  return <View testID="owner-mechanic-profile" style={{gap:14,paddingBottom:26}}>
    <OwnerBookingRail step={3}/>
    <View style={{borderRadius:23,overflow:'hidden',backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border}}>
      <View style={{padding:17,gap:11}}>
        <View style={{flexDirection:m.row,alignItems:'center',gap:10}}>
          <View style={{width:44,height:44,borderRadius:13,backgroundColor:colors.highlight,alignItems:'center',justifyContent:'center'}}>
            <Ionicons name={workshop?'storefront-outline':'construct-outline'} size={23} color={m.bronze}/>
          </View>
          <Text style={{flex:1,color:m.bronze,fontSize:12,fontWeight:'600',textAlign:m.align}}>{modeLabel(mode)}</Text>
          <Ionicons accessibilityLabel={m.t('Approved professional','ميكانيكي معتمد')} name="shield-checkmark-outline" size={20} color={m.bronze}/>
        </View>
        <Text accessibilityRole="header" style={{fontSize:26,lineHeight:35,fontWeight:'700',color:m.ink,textAlign:m.align}}>{title}</Text>
        {title!==mechanic.user.fullName&&<Text style={{fontSize:13,lineHeight:20,color:m.muted,textAlign:m.align}}>{mechanic.user.fullName}</Text>}
      </View>
      {(!!mechanic.city||mechanic.yearsOfExperience!=null)&&<View style={{paddingHorizontal:17,paddingVertical:12,borderTopWidth:1,
        borderColor:colors.border,flexDirection:m.row,flexWrap:'wrap',gap:14}}>
        {!!mechanic.city&&<Text style={{fontSize:12,color:m.muted}}>{mechanic.city}</Text>}
        {mechanic.yearsOfExperience!=null&&<Text style={{fontSize:12,color:m.muted}}>
          {mechanic.yearsOfExperience+' '+m.t('years experience','سنوات خبرة')}
        </Text>}
      </View>}
    </View>
    <OwnerSurface padding={15}>
      <Text accessibilityRole="header" style={{fontSize:17,fontWeight:'700',color:m.ink,textAlign:m.align}}>{m.t('Areas of expertise','مجالات الخبرة')}</Text>
      {mechanic.specializations.length>0?<View style={{flexDirection:m.row,flexWrap:'wrap',gap:7}}>
        {mechanic.specializations.map(key=><OwnerTag key={key} label={spec(key)}/>)}
      </View>:<Text style={{fontSize:13,color:m.muted,textAlign:m.align}}>{m.t('Specialties not listed','التخصصات غير مضافة')}</Text>}
      {!!mechanic.experienceSummary&&<OwnerLine label={m.t('Professional background','الخبرة المهنية')} value={mechanic.experienceSummary}/>}
      {workshop&&!!mechanic.workshopAddress&&<OwnerLine label={m.t('Workshop address','عنوان الورشة')} value={mechanic.workshopAddress} icon="location-outline"/>}
      {mode==='ON_SITE'&&!!mechanic.coverageAreas?.length&&<OwnerLine label={m.t('Coverage areas','مناطق التغطية')} value={mechanic.coverageAreas.join(' · ')} icon="navigate-outline"/>}
      {modes.length>1&&<View style={{gap:7}}>
        <Text style={{fontSize:12,color:m.muted,textAlign:m.align}}>{m.t('Services offered','الخدمات المتاحة')}</Text>
        <View style={{flexDirection:m.row,flexWrap:'wrap',gap:7}}>{modes.map(value=><OwnerTag key={value} label={modeLabel(value)} active={value===mode}/>)}</View>
      </View>}
    </OwnerSurface>
    <OwnerButton label={m.t('Request this mechanic','طلب هذا الميكانيكي')} onPress={onRequest} disabled={busy}/>
    {workshop&&<WorkshopDestination latitude={mechanic.workshopLatitude} longitude={mechanic.workshopLongitude}/>}
  </View>;
}
