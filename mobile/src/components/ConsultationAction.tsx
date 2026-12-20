import {Ionicons} from '@expo/vector-icons';
import Pressable from './MotionPressable';
import {useMechanicTheme} from './MechanicUI';
import {Text} from './MotexaVisual';

export function ConsultationAction({icon,label,caption,onPress,disabled,filled,variant="default"}:{
  icon:keyof typeof Ionicons.glyphMap;
  label:string;
  caption?:string;
  onPress:()=>void;
  disabled?:boolean;
  filled?:boolean;
  variant?:"default"|"header"|"quiet";
}){
  const m=useMechanicTheme();
  const header=variant==='header';
  const quiet=variant==='quiet';
  const color=filled?(m.dark?'#28180E':'#FFFAEF'):header?'#FAE8D2':m.bronze;
  return <Pressable focusVisibleOnly accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
    onPress={onPress} style={{minWidth:44,minHeight:44,paddingHorizontal:caption?10:0,borderRadius:22,
      flexDirection:m.row,alignItems:'center',justifyContent:'center',gap:5,opacity:disabled?.46:1,
      backgroundColor:filled?(m.dark?'#E1B381':'#754621'):header?'#FFFFFF12':quiet?'transparent':m.soft,
      borderWidth:filled||quiet?0:1,borderColor:header?'#E7BE902D':m.border}}>
    <Ionicons name={icon} size={19} color={color}/>
    {!!caption&&<Text style={{color,fontSize:11,fontWeight:'600',lineHeight:17}}>{caption}</Text>}
  </Pressable>;
}
