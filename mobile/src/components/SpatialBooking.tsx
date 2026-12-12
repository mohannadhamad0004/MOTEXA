import {useState} from 'react';
import {Image,View,useWindowDimensions,type TextInputProps} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import Svg,{Defs,Ellipse,RadialGradient,Stop} from 'react-native-svg';
import {LinearGradient} from 'expo-linear-gradient';
import {Text,useReducedMotion} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import {useMechanicFonts} from './MechanicType';
import {OwnerButton} from './OwnerControls';
import OwnerVehiclePhoto from './OwnerVehiclePhoto';
import OwnerCarPhotoPicker from './OwnerCarPhotoPicker';
import Pressable from './MotionPressable';
import TextInput from './PremiumTextInput';
import {getModelImage} from './SpatialVehicle';
import WorkshopBookingOptions from './WorkshopBookingOptions';
import {WorkshopGlass} from './design-system/WorkshopGlass';
import {visitTimeLabel} from './workshop-visit-time';
import {vehicleName,type OwnerMechanic,type OwnerVehicle} from './OwnerTypes';
import type {OwnerBookingValues} from './OwnerBooking';
import type {WorkshopProfileRoute} from './WorkshopProfile';

type Props={
  vehicle:OwnerVehicle;
  mechanic:OwnerMechanic;
  journey?:WorkshopProfileRoute;
  values:OwnerBookingValues;
  onChange:(value:OwnerBookingValues)=>void;
  review:boolean;
  busy:boolean;
  onEdit:()=>void;
};

export default function SpatialBooking({vehicle,mechanic,journey,values,onChange,review,busy,onEdit}:Props){
  const m=useMechanicTheme();
  const workshop=mechanic.workshopName||mechanic.user.fullName;
  const address=mechanic.workshopAddress||mechanic.city;
  const personal=Boolean(vehicle.photoUpdatedAt||vehicle.photoDataUri);
  const reference=personal?null:getModelImage(vehicle);
  const hasImage=personal||!!reference;
  const trip=journey?.trip;
  const number=new Intl.NumberFormat(m.ar?'ar':'en',{maximumFractionDigits:1});
  const estimate=trip?m.t(
    number.format(trip.minutes)+' min · '+number.format(trip.meters/1000)+' km',
    number.format(trip.minutes)+' دقيقة · '+number.format(trip.meters/1000)+' كم',
  ):null;
  const time=values.preferredVisitAt?visitTimeLabel(values.preferredVisitAt,m.ar):m.t('Next available','أقرب وقت متاح');

  if(!review)return <View testID="owner-visit-plan" style={{gap:16,paddingBottom:4}}>
    <VisitHero vehicle={vehicle} workshop={workshop} personal={personal} reference={reference}/>
    <WorkshopBookingOptions concierge attachmentInBrief scheduledAt={values.preferredVisitAt} photo={values.issuePhotoBase64} busy={busy}
      onSchedule={preferredVisitAt=>onChange({...values,preferredVisitAt})}
      onPhoto={issuePhotoBase64=>onChange({...values,issuePhotoBase64})}
      beforeAttachment={<ServiceBrief values={values} busy={busy} onChange={onChange}/>}/>
  </View>;

  return <View testID="owner-visit-brief" style={{gap:14,paddingBottom:16}}>
    <Text accessibilityRole="header" style={{fontSize:m.ar?28:38,lineHeight:46,fontWeight:m.ar?'600':undefined,
      fontFamily:m.ar?undefined:'MotexaCormorant',color:m.ink,textAlign:m.align}}>
      {m.t('Review your visit','مراجعة زيارتك')}
    </Text>

    <View testID="workshop-journey-pass" style={{gap:12,padding:12,borderRadius:22,
      borderWidth:1,borderColor:m.border,backgroundColor:m.surface}}>
      <View style={{flexDirection:m.row,alignItems:'center',minHeight:hasImage?100:82}}>
        <View style={{position:'absolute',start:0,end:hasImage?18:0,top:8,bottom:0}}>
          <WorkshopGlass radius={20}/>
        </View>
        <View style={{flex:1,minWidth:0,paddingStart:12,paddingEnd:hasImage?0:12,paddingVertical:12,
          flexDirection:m.row,alignItems:'stretch',gap:8}}>
          <View aria-hidden style={{width:10,alignItems:'center',paddingVertical:4}}>
            <View style={{width:7,height:7,borderRadius:4,borderWidth:1.5,borderColor:m.bronze}}/>
            <View style={{flex:1,width:1,minHeight:12,backgroundColor:m.border}}/>
            <View style={{width:7,height:7,borderRadius:4,backgroundColor:m.bronze}}/>
          </View>
          <View style={{flex:1,minWidth:0,gap:7}}>
            <Text style={{fontSize:15,lineHeight:22,fontWeight:'600',color:m.ink,textAlign:m.align}}>
              {workshop}
            </Text>
            {!!address&&<Text style={{color:m.muted,fontSize:11,lineHeight:15,textAlign:m.align}}>{address}</Text>}
            <Text style={{color:m.muted,fontSize:12,lineHeight:17,textAlign:m.align}}>{vehicleName(vehicle)}</Text>
          </View>
        </View>
        {hasImage&&<View style={{width:'36%',maxWidth:188,alignSelf:'center',marginStart:4}}>
          {personal?<View style={{borderRadius:14,overflow:'hidden'}}>
            <OwnerVehiclePhoto key={vehicle.id+'-'+vehicle.photoUpdatedAt} vehicle={vehicle} height={98}/>
          </View>:reference&&<>
            <Image source={reference} accessible accessibilityLabel={m.t('Model reference image','صورة مرجعية للطراز')}
              resizeMode="contain" style={{width:'100%',height:91}}/>
            <Text style={{fontSize:9,lineHeight:13,color:m.muted,textAlign:'center'}}>{m.t('Model reference','صورة الطراز')}</Text>
          </>}
        </View>}
      </View>

      <View style={{flexDirection:m.row,alignItems:'flex-start',gap:12,paddingBottom:12,borderBottomWidth:1,borderColor:m.border}}>
        <View style={{flex:1,minWidth:0}}>
          <Detail label={m.t('Workshop visit','زيارة الورشة')} value={time}/>
        </View>
        {!!estimate&&<View style={{flex:1,minWidth:0,borderStartWidth:1,borderColor:m.border,paddingStart:12}}>
          <Detail label={m.t('Drive estimate','تقدير الطريق')} value={estimate}/>
        </View>}
      </View>
    </View>

    <View style={{gap:12}}>
      <View style={{flexDirection:m.row,alignItems:'flex-start',gap:12}}>
        <View style={{flex:1,minWidth:0,gap:6}}>
          <Detail label={m.t('Reported problem','المشكلة المبلّغ عنها')}
            value={values.title||m.t('Not specified','غير محددة')}/>
          {!!values.description&&<Text style={{fontSize:13,lineHeight:20,color:m.muted,textAlign:m.align}}>{values.description}</Text>}
        </View>
        {!!values.issuePhotoBase64&&<Image source={{uri:'data:image/jpeg;base64,'+values.issuePhotoBase64}}
          resizeMode="cover" accessibilityLabel={m.t('Attached issue photo','صورة المشكلة المرفقة')}
          style={{width:64,height:58,borderRadius:10,backgroundColor:m.soft}}/>}
      </View>
      <View style={{borderTopWidth:1,borderColor:m.border,paddingTop:10}}>
        <Detail label={m.t('Contact number','رقم التواصل')} value={values.phone||m.t('Not provided','غير مضاف')}/>
      </View>
      <Text style={{fontSize:12,lineHeight:18,color:m.muted,textAlign:m.align}}>
        {m.t('The workshop will review your request and confirm the visit time.','ستراجع الورشة طلبك وتؤكّد موعد الزيارة.')}
      </Text>
      <OwnerButton secondary compact disabled={busy} label={m.t('Edit visit details','تعديل تفاصيل الزيارة')} onPress={onEdit}/>
    </View>
  </View>;
}

function VisitHero({vehicle,workshop,personal,reference}:{
  vehicle:OwnerVehicle;workshop:string;personal:boolean;reference:ReturnType<typeof getModelImage>|null;
}){
  const m=useMechanicTheme();
  const {height,width}=useWindowDimensions();
  const hasImage=personal||!!reference;
  const imageHeight=Math.min(164,Math.max(104,(height-164)*.21),Math.min(width,520)*.37);
  return <View>
    <View style={{gap:2}}>
      <Text accessibilityRole="header" style={{fontSize:13,lineHeight:19,fontWeight:'600',color:m.muted,textAlign:m.align}}>
        {m.t('Visit details','تفاصيل الزيارة')}
      </Text>
      <Text style={{fontSize:m.ar?23:32,lineHeight:36,fontFamily:m.ar?undefined:'MotexaCormorant',color:m.ink,textAlign:m.align}}>
        {vehicle.make+' '+vehicle.model}
      </Text>
    </View>
    {hasImage&&<View style={{height:imageHeight,marginTop:4,justifyContent:'center'}}>
      <LinearGradient pointerEvents="none"
        colors={m.dark?['#211A1600','#59443788','#221711AA']:['#F5F0E800','#E6D9C9','#BE9D8033']}
        start={{x:m.ar?1:0,y:0.4}} end={{x:m.ar?0:1,y:0.6}}
        style={{position:'absolute',start:12,end:0,top:9,bottom:4,borderTopEndRadius:32,borderBottomEndRadius:12}}/>
      {personal?<View style={{width:'76%',alignSelf:m.ar?'flex-start':'flex-end',borderTopEndRadius:30,borderBottomStartRadius:12,overflow:'hidden'}}>
        <OwnerVehiclePhoto key={vehicle.id+'-'+vehicle.photoUpdatedAt} vehicle={vehicle} height={imageHeight}/>
      </View>:reference&&<View style={{width:'94%',height:imageHeight,alignSelf:m.ar?'flex-start':'flex-end'}}>
        <Svg aria-hidden pointerEvents="none" width="95%" height={28} viewBox="0 0 280 28" preserveAspectRatio="none"
          style={{position:'absolute',bottom:6,left:'2.5%'}}>
          <Defs><RadialGradient id="visit-car-shadow">
            <Stop offset="0" stopColor="#241810" stopOpacity={m.dark?.58:.28}/>
            <Stop offset="1" stopColor="#241810" stopOpacity={0}/>
          </RadialGradient></Defs>
          <Ellipse cx={140} cy={14} rx={137} ry={13} fill="url(#visit-car-shadow)"/>
        </Svg>
        <Image source={reference} accessibilityLabel={m.t('Model reference image','صورة مرجعية للطراز')}
          resizeMode="contain" style={{width:'100%',height:'100%'}}/>
      </View>}
    </View>}
    <View style={{flexDirection:m.row,justifyContent:'space-between',alignItems:'flex-end',gap:8,marginTop:hasImage?-8:8}}>
      <View style={{flexShrink:1,maxWidth:'74%',minHeight:36,paddingHorizontal:10,paddingVertical:7,
        flexDirection:m.row,alignItems:'center',gap:6}}>
        <WorkshopGlass radius={15}/>
        <Ionicons aria-hidden name="location-outline" size={15} color={m.bronze}/>
        <Text style={{flexShrink:1,fontSize:12,lineHeight:17,color:m.ink,fontWeight:'600',textAlign:m.align}}>{workshop}</Text>
      </View>
      {reference&&<Text style={{flexShrink:1,fontSize:9,lineHeight:13,paddingBottom:2,color:m.muted,textAlign:m.align}}>
        {m.t('Model reference','صورة الطراز')}
      </Text>}
    </View>
  </View>;
}

function ServiceBrief({values,busy,onChange}:Pick<Props,'values'|'busy'|'onChange'>){
  const m=useMechanicTheme();
  const line=m.dark?'#EFE2D21C':'#4E3A2818';
  const accent=m.dark?'#D9BA9B':'#38251A';
  const number=new Intl.NumberFormat(m.ar?'ar':'en',{useGrouping:false});
  return <View style={{gap:8}}>
    <View style={{gap:3}}>
      <View style={{flexDirection:m.row,alignItems:'center',gap:6}}>
        <View aria-hidden style={{width:15,height:1,backgroundColor:accent}}/>
        <Text style={{fontSize:9,lineHeight:13,fontWeight:'700',letterSpacing:m.ar?0:1.3,color:accent}}>
          {m.t('SERVICE BRIEF','ملخّص الخدمة')}
        </Text>
      </View>
      <Text accessibilityRole="header" style={{fontSize:m.ar?20:25,lineHeight:29,fontWeight:m.ar?'600':undefined,
        fontFamily:m.ar?undefined:'MotexaCormorant',color:m.ink,textAlign:m.align}}>
        {m.t('Tell us about your car.','أخبرنا عن سيارتك.')}
      </Text>
    </View>
    <View style={{paddingHorizontal:12,borderRadius:20}}>
      <WorkshopGlass radius={20}/>
      <View style={{borderBottomWidth:1,borderColor:line}}>
        <BriefField layout="title" label={m.t('Request title','عنوان الطلب')} value={values.title} editable={!busy} maxLength={120}
          placeholder={m.t('Add a short title','أضف عنوانًا مختصرًا')}
          onChangeText={title=>onChange({...values,title})}/>
      </View>
      <BriefField layout="body" label={m.t('What did you notice?','ماذا لاحظت؟')} value={values.description} editable={!busy} multiline
        maxLength={2000} placeholder={m.t('What happens, and when?','ماذا يحدث، ومتى؟')}
        onChangeText={description=>onChange({...values,description})}/>
      <View style={{paddingBottom:5,flexDirection:m.row,alignItems:'flex-start',gap:8}}>
        <View style={{flex:1,minWidth:0}}>
          <OwnerCarPhotoPicker inline purpose="issue" base64={values.issuePhotoBase64} removed={false} busy={busy}
            onChange={issuePhotoBase64=>onChange({...values,issuePhotoBase64})}/>
        </View>
        <Text style={{paddingTop:15,fontSize:10,lineHeight:14,color:m.muted,fontVariant:['tabular-nums']}}>
          {number.format(values.description.length)+' / '+number.format(2000)}
        </Text>
      </View>
    </View>
    <BriefField layout="phone" label={m.t('Contact number','رقم التواصل')} value={values.phone} keyboardType="phone-pad"
      editable={!busy} maxLength={30} onChangeText={phone=>onChange({...values,phone})}/>
  </View>;
}

function BriefField({label,layout,...props}:TextInputProps&{label:string;layout:'title'|'body'|'phone'}){
  const m=useMechanicTheme();
  const fontsReady=useMechanicFonts();
  const [focused,setFocused]=useState(false);
  const body=layout==='body';
  const phone=layout==='phone';
  return <View style={{flexDirection:body?'column':m.row,alignItems:body?'stretch':'center',gap:body?3:7,
    minHeight:44,paddingTop:body?8:0,paddingHorizontal:phone?7:0,borderRadius:phone?9:undefined,
    backgroundColor:focused?(m.dark?'#F4D6AF12':'#C8A57A1A'):'transparent'}}>
    {phone&&<Ionicons aria-hidden name="call-outline" size={15} color={focused?m.ink:m.muted}/>}
    <Text style={{flexShrink:1,fontSize:11,lineHeight:15,fontWeight:focused?'700':'500',color:focused?m.ink:m.muted,textAlign:m.align}}>{label}</Text>
    <TextInput {...props} accessibilityLabel={label} placeholderTextColor={m.muted}
      onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)}
      style={{flex:body?undefined:1,minWidth:0,minHeight:body?62:44,maxHeight:body?144:undefined,
        paddingTop:body?3:8,paddingBottom:6,color:m.ink,fontSize:14,lineHeight:21,
        textAlign:body?m.align:m.ar?'left':'right',textAlignVertical:body?'top':'center',
        fontFamily:fontsReady?(m.ar?'MechanicArabic':'MechanicLatin'):undefined}}/>
    {!body&&<Ionicons aria-hidden name="pencil-outline" size={13} color={focused?m.ink:m.muted}/>}
  </View>;
}

export function VisitReviewDock({scheduledAt,busy,error,onReview}:{scheduledAt?:string;busy:boolean;error:string;onReview:()=>void}){
  const m=useMechanicTheme();
  const reduced=useReducedMotion();
  const label=m.t('Review request','مراجعة الطلب');
  return <View style={{gap:5}}>
    {!!error&&<Text accessibilityRole="alert" accessibilityLiveRegion="polite"
      style={{paddingHorizontal:10,fontSize:12,lineHeight:17,color:m.dark?'#F7BCAB':'#87351F',textAlign:m.align}}>{error}</Text>}
    <View style={{paddingHorizontal:10,paddingTop:4,flexDirection:m.row,alignItems:'center',gap:6}}>
      <Ionicons aria-hidden name="calendar-outline" size={14} color={m.bronze}/>
      <Text numberOfLines={1} style={{flex:1,minWidth:0,fontSize:11,lineHeight:16,fontWeight:'600',color:m.ink,textAlign:m.align}}>
        {scheduledAt?visitTimeLabel(scheduledAt,m.ar):m.t('Next available','أقرب وقت متاح')}
      </Text>
    </View>
    <Pressable focusVisibleOnly accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{disabled:busy}} disabled={busy} onPress={onReview}
      style={({pressed})=>({minHeight:52,paddingHorizontal:16,paddingVertical:9,borderRadius:21,borderWidth:1,
        borderColor:'#E6CDA748',backgroundColor:'#2A1B13',flexDirection:m.row,alignItems:'center',gap:12,
        opacity:busy?.55:1,transform:pressed&&!reduced?[{scale:.985}]:undefined})}>
      <Text style={{flex:1,minWidth:0,fontSize:15,lineHeight:22,fontWeight:'600',color:'#FCF4E7',textAlign:m.align}}>{label}</Text>
      <View style={{borderStartWidth:1,borderColor:'#E6CDA748',paddingStart:12}}>
        <Ionicons aria-hidden name={m.ar?'arrow-back':'arrow-forward'} size={19} color="#E6CDA7"/>
      </View>
    </Pressable>
  </View>;
}

function Detail({label,value}:{label:string;value:string}){
  const m=useMechanicTheme();
  return <View style={{gap:3}}>
    <Text style={{color:m.muted,fontSize:11,lineHeight:15,textAlign:m.align}}>{label}</Text>
    <Text style={{color:m.ink,fontSize:14,lineHeight:21,textAlign:m.align}}>{value}</Text>
  </View>;
}
