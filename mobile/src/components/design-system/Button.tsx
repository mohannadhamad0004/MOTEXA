import type {ComponentProps} from 'react';
import {ActivityIndicator,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';
import {useMechanicTheme,type MechanicButton} from '../MechanicUI';
import {ownerShowcase} from '../DesignTokens';
import Pressable from '../MotionPressable';
import {Text,useReducedMotion} from '../MotexaVisual';

type Props=ComponentProps<typeof MechanicButton>&{
  testID?:string;
  compact?:boolean;
  sheetAction?:boolean;
  arrow?:boolean;
  tone?:'default'|'copper';
};

export function Button({label,onPress,secondary=false,disabled=false,busy=false,testID,compact=false,sheetAction=false,arrow=false,tone='default'}:Props){
  const m=useMechanicTheme();
  const reduced=useReducedMotion();
  const copper=tone==='copper'&&!secondary;
  const ink=secondary?m.ink:copper?ownerShowcase.color.espresso:m.primaryInk;
  return <Pressable testID={testID} focusVisibleOnly accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{disabled:disabled||busy,busy}} disabled={disabled||busy} onPress={onPress}
    style={({pressed})=>({
      width:compact?undefined:'100%',minHeight:sheetAction?52:compact?44:arrow?58:54,height:sheetAction?52:undefined,borderRadius:sheetAction?26:arrow?ownerShowcase.radius.control:28,
      paddingHorizontal:arrow?14:19,paddingVertical:sheetAction?0:arrow?8:12,borderWidth:1,
      borderColor:secondary?m.border:copper||m.dark?m.bronze:m.primary,
      backgroundColor:secondary?m.surface:(compact||sheetAction)&&copper?ownerShowcase.color.copper:m.primary,overflow:'hidden',
      transform:(compact||sheetAction)&&pressed&&!reduced?[{scale:.97}]:undefined,
      opacity:disabled?.45:busy?.7:pressed&&!sheetAction?.85:1,
      alignItems:'center',justifyContent:'center',flexDirection:m.row,gap:10,
    })}>
    {!secondary&&!((compact||sheetAction)&&copper)&&<LinearGradient pointerEvents="none"
      colors={copper?[ownerShowcase.color.copper,ownerShowcase.color.gold]:m.dark?['#F0C595','#C68C58','#DDA16D']:['#795034','#432D1E']}
      start={{x:.2,y:0}} end={{x:.8,y:1}} style={{position:'absolute',inset:0}}/>}
    {busy?<ActivityIndicator color={ink}/>:<>
      {sheetAction&&arrow&&<View aria-hidden style={{width:34}}/>}
      <Text style={{flex:arrow?1:undefined,minWidth:0,fontSize:sheetAction?15:14,lineHeight:23,fontWeight:sheetAction?'600':'700',color:ink,
        textAlign:arrow&&!sheetAction?m.align:'center'}}>{label}</Text>
      {arrow&&<View aria-hidden testID={testID?testID+'-arrow':undefined} style={{width:34,height:34,borderRadius:17,alignItems:'center',justifyContent:'center',
        backgroundColor:sheetAction?'transparent':copper||m.dark?ownerShowcase.color.espresso:'#FFF6E82B'}}>
        <Ionicons name={m.ar?'arrow-back':'arrow-forward'} size={18} color={sheetAction?ink:'#FFF2DE'}/>
      </View>}
    </>}
  </Pressable>;
}
