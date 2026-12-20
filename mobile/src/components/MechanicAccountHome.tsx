import {View} from 'react-native';
import {Image} from 'expo-image';
import {Ionicons} from '@expo/vector-icons';
import {router} from 'expo-router';
import {LinearGradient} from 'expo-linear-gradient';
import {Text,HeroReveal,useReducedMotion} from './MotexaVisual';
import Pressable from './MotionPressable';
import MechanicActionTile from './MechanicActionTile';
import {MechanicNote,useMechanicTheme} from './MechanicUI';
import {mechanicSpecializations,type MechanicProfile} from './mechanic-api';
import type {useServiceRequests} from './MechanicServiceRequests';
import {useMechanicFonts} from './MechanicType';
import {ownerShowcase} from './DesignTokens';

type Notice={id:string;title:string;body:string;readAt:string|null};
export default function MechanicAccountHome({profile,notices,onProfile,onUpdates,onRequests,onRefresh,busy,feed}:{profile:MechanicProfile;notices:Notice[];onProfile:()=>void;onUpdates:()=>void;onRequests:()=>void;onRefresh:()=>void;busy:boolean;feed:ReturnType<typeof useServiceRequests>}){
 const m=useMechanicTheme(),t=m.t,reduced=useReducedMotion(),fonts=useMechanicFonts();
 const counts=feed.data?.counts;
 const number=new Intl.NumberFormat(m.ar?'ar':'en');
 const {cream,gold,espresso}=ownerShowcase.color;
 const heading={fontSize:18,lineHeight:31,fontWeight:'600' as const,color:m.ink,textAlign:m.align};
 const body={fontSize:12,lineHeight:24,color:m.muted,textAlign:m.align};
 const caption=profile.offersWorkshop&&profile.workshopName?profile.workshopName:profile.user.fullName;
 const mode=profile.offersWorkshop?t('Workshop','ورشة'):profile.offersOnSite?t('Mobile mechanic','ميكانيكي متنقل'):t('Online consultation','استشارات أونلاين');
 return <View style={{direction:'ltr',gap:22}}>
  <HeroReveal style={{padding:17,borderRadius:27,backgroundColor:espresso,gap:14,overflow:'hidden'}}>
   <LinearGradient pointerEvents="none" colors={[espresso,'#3B2A20']}
     style={{position:'absolute',top:0,right:0,bottom:0,left:0}}/>
   <View style={{flexDirection:m.row,alignItems:'center',gap:10}}>
    <View style={{width:40,height:40,borderRadius:14,backgroundColor:'#FFFFFF12',alignItems:'center',justifyContent:'center'}}>
     <Ionicons name="car-sport-outline" size={21} color={gold}/>
    </View><Text accessibilityRole="header" style={{...heading,color:cream,flex:1}}>{t('Your service requests','طلبات خدمتك')}</Text>
   </View>
   {!!feed.error?<><MechanicNote error>{feed.error}</MechanicNote><Pressable accessibilityRole="button" accessibilityLabel={t('Retry requests','إعادة تحميل الطلبات')} onPress={()=>void feed.load()} style={{minHeight:44,justifyContent:'center'}}><Text style={{...body,color:cream}}>{t('Retry requests','إعادة تحميل الطلبات')}</Text></Pressable></>:<>
    {counts?<View style={{flexDirection:m.row,gap:6}}>
     {[
       {label:t('New','جديدة'),value:counts.NEW??0},
       {label:t('Active','جارية'),value:(counts.ACCEPTED??0)+(counts.IN_PROGRESS??0)},
       {label:t('Completed','مكتملة'),value:counts.COMPLETED??0},
     ].map((item,index)=><View key={item.label} style={{flex:1,minWidth:0,padding:8,borderRadius:12,
       backgroundColor:index===0?'#FFFFFF16':'#FFFFFF0B'}}>
       <Text style={{fontFamily:fonts&&!m.ar?'MechanicEditorial':undefined,fontVariant:['tabular-nums'],
         fontSize:29,lineHeight:36,color:cream,textAlign:m.align}}>{number.format(item.value)}</Text>
       <Text style={{...body,color:gold}}>{item.label}</Text>
     </View>)}
    </View>:<Text accessibilityLiveRegion="polite" style={{...body,color:cream}}>{t('Loading requests…','جارٍ تحميل الطلبات…')}</Text>}
   </>}
   <Pressable focusVisibleOnly accessibilityRole="button" accessibilityLabel={t('Open service requests','فتح طلبات الخدمة')} onPress={onRequests} style={{minHeight:49,borderRadius:16,paddingHorizontal:15,backgroundColor:gold,flexDirection:m.row,alignItems:'center',gap:12}}><Text style={{fontSize:12,lineHeight:23,color:espresso,flex:1,fontWeight:'600',textAlign:m.align}}>{t('Manage requests','إدارة الطلبات')}</Text><Ionicons name={m.ar?'arrow-back':'arrow-forward'} size={18} color={espresso}/></Pressable>
  </HeroReveal>
  <HeroReveal delay={65} style={{gap:13}}><View style={{flexDirection:m.row,alignItems:'center',gap:6}}><Ionicons name="shield-checkmark-outline" size={15} color={m.muted}/><Text style={{...body,fontSize:11}}>{profile.academicLicenseApproval?t('Academic license approved','رخصة معتمدة أكاديميًا'):t('Verified professional','ميكانيكي معتمد')}</Text></View><View style={{height:165,borderTopLeftRadius:32,borderBottomRightRadius:32,borderTopRightRadius:12,borderBottomLeftRadius:12,overflow:'hidden',backgroundColor:m.soft}}><Image source={profile.offersOnline?require('../../assets/images/mechanic-workshop-maxim-hopman.jpg'):require('../../assets/images/mechanic-tim-mossholder.jpg')} contentFit="cover" transition={reduced?0:220} style={{width:'100%',height:'100%'}}/><LinearGradient pointerEvents="none" colors={['#21170D00','#21170DCC']} style={{position:'absolute',inset:0}}/><View style={{position:'absolute',left:18,right:18,bottom:16,gap:4}}><Text style={{fontSize:10,lineHeight:20,color:'#E8CBA8',textAlign:m.align}}>{[mode,profile.city].filter(Boolean).join(' · ')}</Text><Text style={{fontSize:18,lineHeight:30,color:'#FFF8EE',fontWeight:'600',textAlign:m.align}}>{caption}</Text></View></View></HeroReveal>
  <View style={{flexDirection:m.row,gap:12}}>{[{label:t('View my professional profile','عرض ملفي المهني'),text:t('My profile','ملفي المهني'),icon:'person-outline' as const,action:onProfile},{label:t('Administrator conversation','محادثة الأدمن'),text:t('Conversation','المحادثة'),icon:'chatbubbles-outline' as const,action:()=>router.push('/mechanic/review?tab=conversation')}].map(item=><MechanicActionTile key={item.icon} label={item.label} onPress={item.action}><View style={{minHeight:63,borderBottomWidth:1,borderColor:m.border,flexDirection:m.row,alignItems:'center',gap:9,paddingHorizontal:3}}><Ionicons name={item.icon} size={20} color={m.muted}/><Text style={{fontSize:12,lineHeight:24,color:m.ink,flex:1,textAlign:m.align}}>{item.text}</Text><Ionicons name={m.ar?'arrow-back':'arrow-forward'} size={16} color={m.muted}/></View></MechanicActionTile>)}</View>
  <View style={{gap:11}}><Text style={heading}>{t('Your expertise','مجال خبرتك')}</Text><View style={{flexDirection:m.row,gap:7,flexWrap:'wrap'}}>{profile.specializations.map(key=>{const s=mechanicSpecializations.find(s=>s[0]===key);return <View key={key} style={{paddingHorizontal:11,paddingVertical:7,borderRadius:11,backgroundColor:m.soft}}><Text style={{...body,color:m.ink,fontSize:11}}>{s?t(s[1],s[2]):key}</Text></View>})}</View></View>
  <View style={{gap:6}}><View style={{flexDirection:m.row,alignItems:'center',gap:8}}><Text style={{...heading,flex:1}}>{t('Latest updates','آخر المستجدات')}</Text><Pressable focusVisibleOnly accessibilityRole="button" accessibilityLabel={t('All updates','كل الإشعارات')} onPress={onUpdates} style={{minHeight:44,justifyContent:'center',paddingHorizontal:6}}><Text style={body}>{t('View all','عرض الكل')}</Text></Pressable></View>{notices.slice(0,2).map(n=><Pressable focusVisibleOnly accessibilityRole="button" accessibilityLabel={n.title} key={n.id} onPress={onUpdates} style={{flexDirection:m.row,gap:11,paddingVertical:14,borderBottomWidth:1,borderColor:m.border}}><Ionicons name={n.readAt?'notifications-outline':'notifications'} size={19} color={m.muted}/><View style={{flex:1,gap:4}}><Text style={{...body,color:m.ink,fontWeight:'600'}}>{n.title}</Text><Text style={{...body,fontSize:11}} numberOfLines={2}>{n.body}</Text></View></Pressable>)}{!notices.length&&<Text style={body}>{t('No new updates.','لا توجد مستجدات حاليًا.')}</Text>}</View>
  <Pressable accessibilityRole="button" accessibilityLabel={t('Refresh account','تحديث الحساب')} disabled={busy||feed.loading} onPress={onRefresh} style={{minHeight:44,flexDirection:m.row,alignItems:'center',justifyContent:'center',gap:7}}><Ionicons name="refresh-outline" size={15} color={m.muted}/><Text style={body}>{t('Refresh account','تحديث الحساب')}</Text></Pressable>
 </View>;
}
