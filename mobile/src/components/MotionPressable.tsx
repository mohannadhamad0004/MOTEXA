import { forwardRef, useState } from 'react';
import { Platform, Pressable as NativePressable, StyleSheet, type PressableProps, type View, type ViewStyle } from 'react-native';
import {useOwnerIdentity} from './OwnerIdentity';
import {ownerShowcase} from './DesignTokens';
import { useReducedMotion } from './MotexaVisual';

/** Preserves every caller's layout, interaction handlers and accessibility semantics. */
const MotionPressable = forwardRef<View, PressableProps & { focusVisibleOnly?:boolean }>(function MotionPressable({style,onFocus,onBlur,focusVisibleOnly=false,...props},ref) {
  const [focused,setFocused]=useState(false);
  const reduced=useReducedMotion();
  const owner=useOwnerIdentity();
  return <NativePressable {...props} ref={ref}
    onFocus={e=>{const target=e.currentTarget as unknown as {matches?:(selector:string)=>boolean};setFocused(!focusVisibleOnly||Platform.OS!=="web"||(target.matches?.(":focus-visible")??true));onFocus?.(e);}}
    onBlur={e=>{setFocused(false);onBlur?.(e);}}
    style={state=>{
      const resolved=typeof style==='function'?style(state):style;
      const base=StyleSheet.flatten(resolved);
      const web: ViewStyle & {transitionProperty?:string;transitionDuration?:string} = Platform.OS==='web'?{
        cursor:props.disabled?'auto':'pointer',
        ...(!reduced?{transitionProperty:'opacity, box-shadow, border-color, transform',transitionDuration:ownerShowcase.motion.feedback+'ms',transitionTimingFunction:'cubic-bezier('+ownerShowcase.motion.curve.join(',')+')'}:{}),
      }:{};
      const pressScale=owner&&state.pressed&&!reduced&&!base?.transform?.length;
      const hover=state.hovered&&!props.disabled?{opacity:Math.min(Number(base?.opacity??1),.9)}:undefined;
      // Fabric processes nested style entries separately. Keep one native transform across press and release.
      if(Platform.OS!=='web'){
        return {...base,...hover,transform:base?.transform??[{scale:pressScale?.985:1}]};
      }
      return [resolved,web,pressScale&&{transform:[{scale:.985}]},hover,
        focused&&Platform.OS==='web'&&{outlineStyle:'solid',outlineWidth:2,outlineOffset:3,outlineColor:'#B98752'},
      ];
    }}/>
});
export default MotionPressable;
