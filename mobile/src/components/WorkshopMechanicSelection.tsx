import {View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {Text} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import Pressable from './MotionPressable';
import type {OwnerMechanic} from './OwnerTypes';

export function WorkshopDirectoryIntro({vehicle, disabled, onChangeMode}: {
  vehicle?:string; disabled:boolean; onChangeMode:()=>void;
}) {
  const m=useMechanicTheme();
  return <View testID="workshop-directory-intro" style={{gap:12}}>
    <View style={{gap:4}}>
      <Text accessibilityRole="header" style={{fontSize:28,lineHeight:38,color:m.ink,fontWeight:'700',textAlign:m.align}}>{m.t('Choose a workshop','اختَر ورشتك')}</Text>
      <Text style={{fontSize:13,lineHeight:21,color:m.muted,textAlign:m.align}}>
        {m.t('Compare specialties and locations before you book.','قارن التخصصات والمواقع قبل اختيار الورشة.')}
      </Text>
    </View>
    <View style={{flexDirection:m.row,alignItems:'center',gap:9,minHeight:54,paddingHorizontal:11,paddingVertical:5,
      borderRadius:14,backgroundColor:m.soft}}>
      <Ionicons name="car-sport-outline" size={21} color={m.bronze}/>
      <Text style={{flex:1,minWidth:0,fontSize:13,lineHeight:20,color:m.ink,fontWeight:'600',textAlign:m.align}}>
        {vehicle||m.t('Choose your saved car','اختر سيارتك المحفوظة')}
      </Text>
      <Pressable accessibilityRole="button" focusVisibleOnly accessibilityLabel={m.t('Change service type','تغيير نوع الخدمة')}
        onPress={onChangeMode} disabled={disabled}
        style={{minHeight:44,paddingHorizontal:4,justifyContent:'center'}}>
        <Text style={{fontSize:11,color:m.bronze,fontWeight:'700'}}>{m.t('Change service','تغيير الخدمة')}</Text>
      </Pressable>
    </View>
  </View>;
}

export function WorkshopMechanicCard({item, label, busy, onOpen}: {
  item:OwnerMechanic; label:(key:string)=>string; busy:boolean; onOpen:()=>void;
}) {
  const m=useMechanicTheme();
  const place=[item.city,item.workshopAddress].filter(Boolean);
  const address=place.length===2&&place[1]?.includes(place[0]||'')?place[1]:place.join(' · ');
  return <View testID={'journey-specialist-'+item.userId}
    style={{borderWidth:1,borderColor:m.border,borderRadius:20,overflow:'hidden',backgroundColor:m.surface}}>
    <View style={{height:3,backgroundColor:m.bronze,opacity:.65}}/>
    <View style={{padding:14,gap:10}}>
      <View style={{flexDirection:m.row,alignItems:'center',gap:10}}>
        <View style={{width:42,height:42,borderRadius:12,alignItems:'center',justifyContent:'center',backgroundColor:m.soft}}>
          <Ionicons name="storefront-outline" size={21} color={m.bronze}/>
        </View>
        <View style={{flex:1,minWidth:0,gap:2}}>
          <Text accessibilityRole="header" style={{fontSize:18,lineHeight:24,fontWeight:'700',color:m.ink,textAlign:m.align}}>
            {item.workshopName||item.user.fullName}
          </Text>
          {!!item.workshopName&&<Text style={{fontSize:12,lineHeight:19,color:m.muted,textAlign:m.align}}>{item.user.fullName}</Text>}
        </View>
      </View>
      <View style={{flexDirection:m.row,alignItems:'center',flexWrap:'wrap',gap:6}}>
        <Ionicons name="shield-checkmark-outline" size={16} color={m.bronze}/>
        <Text style={{fontSize:12,color:m.bronze,fontWeight:'700'}}>{m.t('Approved','معتمد')}</Text>
        {item.yearsOfExperience!=null&&<Text style={{fontSize:12,color:m.muted}}>
          {'· '+item.yearsOfExperience+' '+m.t('years of experience','سنوات خبرة')}
        </Text>}
      </View>
      {!!address&&<View style={{flexDirection:m.row,alignItems:'flex-start',gap:7}}>
        <Ionicons name="location-outline" size={16} color={m.bronze} style={{marginTop:2}}/>
        <Text style={{flex:1,fontSize:13,lineHeight:20,color:m.ink,textAlign:m.align}}>{address}</Text>
      </View>}
      {item.specializations.length>0&&<Text style={{fontSize:12,lineHeight:20,color:m.muted,textAlign:m.align}}>
        {item.specializations.map(label).join(' · ')}
      </Text>}
    </View>
    <Pressable focusVisibleOnly accessibilityRole="button" accessibilityLabel={m.t('View mechanic profile','عرض ملف الميكانيكي')}
      onPress={onOpen} disabled={busy} style={({pressed})=>({minHeight:48,borderTopWidth:1,borderColor:m.border,
        paddingHorizontal:14,flexDirection:m.row,gap:10,alignItems:'center',backgroundColor:pressed?m.soft:m.surface})}>
      <Text style={{flex:1,fontSize:13,fontWeight:'700',textAlign:m.align,color:m.ink}}>{m.t('View mechanic profile','عرض ملف الميكانيكي')}</Text>
      <Ionicons name={m.ar?'arrow-back':'arrow-forward'} size={19} color={m.bronze}/>
    </Pressable>
  </View>;
}
