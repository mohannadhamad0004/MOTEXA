import {useState,type Ref} from 'react';
import {View,type TextInputProps,type TextInput as NativeTextInput} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {Text} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import {useMechanicFonts} from './MechanicType';
import TextInput from './PremiumTextInput';

type FieldProps=TextInputProps&{
  label:string; compact?:boolean; icon?:keyof typeof Ionicons.glyphMap;
  error?:string; hint?:string; inputRef?:Ref<NativeTextInput>;
};

export function OwnerField({label,icon,error,hint,inputRef,compact=false,...props}:FieldProps){
  const m=useMechanicTheme(),ready=useMechanicFonts(),[focused,setFocused]=useState(false);
  const errorColor=m.dark?'#E7A18D':'#A63F2B';
  const vertical=compact?9:12;
  const fieldHeight=compact?48:52;
  return <View style={{gap:5}}>
    <Text style={{fontSize:12,lineHeight:19,fontWeight:'600',color:focused?m.bronze:m.muted,textAlign:m.align}}>{label}</Text>
    <View style={{minHeight:fieldHeight,direction:'ltr',flexDirection:m.row,alignItems:props.multiline?'flex-start':'center',
      gap:9,paddingHorizontal:12,borderRadius:13,borderWidth:1,borderColor:error?errorColor:focused?m.bronze:m.border,
      backgroundColor:compact?m.canvas:m.surface,opacity:props.editable===false?.76:1}}>
      {!!icon&&<Ionicons name={icon} size={17} color={focused?m.bronze:m.muted} style={{marginTop:props.multiline?vertical+2:0}}/>}
      <TextInput {...props} ref={inputRef} accessibilityLabel={label}
        accessibilityHint={error||hint||props.accessibilityHint} placeholderTextColor={m.inactive}
        onFocus={event=>{setFocused(true);props.onFocus?.(event);}}
        onBlur={event=>{setFocused(false);props.onBlur?.(event);}}
        style={[{flex:1,minWidth:0,minHeight:props.multiline?(compact?68:96):fieldHeight-2,
          paddingVertical:vertical,fontSize:compact?14:16,lineHeight:23,color:m.ink,textAlign:m.align,
          textAlignVertical:props.multiline?'top':'center',fontFamily:ready?(m.ar?'MechanicArabic':'MechanicLatin'):undefined},props.style]}/>
    </View>
    {!!error&&<Text accessibilityLiveRegion="polite" style={{fontSize:12,lineHeight:19,color:errorColor,textAlign:m.align}}>{error}</Text>}
    {!!hint&&!error&&<Text style={{fontSize:12,lineHeight:19,color:m.muted,textAlign:m.align}}>{hint}</Text>}
  </View>;
}

export {Button as OwnerButton} from './design-system/Button';
export {GlassPanel as OwnerSurface} from './design-system/GlassPanel';
export {Chip as OwnerTag} from './design-system/Chip';
