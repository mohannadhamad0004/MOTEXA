import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {View,KeyboardAvoidingView,Platform,RefreshControl,type ScrollView} from 'react-native';
import Animated,{useSharedValue,useAnimatedScrollHandler} from 'react-native-reanimated';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {ownerShowcase} from './DesignTokens';
import BrandHeader from './BrandHeader';
import {useMechanicTheme} from './MechanicUI';
import {OwnerMotionContext} from './OwnerMotion';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {WorkshopBlurScope} from './design-system/WorkshopGlass';

/** Owner-only native scroll host. Shared mechanic/admin layouts are not changed. */
export default function OwnerWorkspacePage({children,footer,backdrop,contentOverlay,onRefresh,refreshing=false,scrollKey,headerBack,headerBackDisabled=false,onLogoLongPress,pinnedAction,progress,wide=false,immersive=false}:{immersive?:boolean;wide?:boolean;progress?:ReactNode;pinnedAction?:ReactNode;onLogoLongPress?:()=>void;headerBack?:()=>void;headerBackDisabled?:boolean;children:ReactNode;title?:string;presentation?:'workspace';footer?:ReactNode;backdrop?:ReactNode;contentOverlay?:ReactNode;onRefresh?:()=>void;refreshing?:boolean;scrollKey?:string}){
 const m=useMechanicTheme(),insets=useSafeAreaInsets(),scroll=useSharedValue(0),ref=useRef<ScrollView>(null);
 const [actionHeight,setActionHeight]=useState(0);
 const bottomSpace=pinnedAction?(actionHeight||ownerShowcase.spacing.stickyControl)+24:footer?ownerShowcase.spacing.section:insets.bottom+28;
 const handler=useAnimatedScrollHandler(e=>{scroll.value=Math.max(0,e.contentOffset.y);});
 const motion=useMemo(()=>({scroll,scrollTo:(y:number,animated=true)=>ref.current?.scrollTo({y:Math.max(0,y),animated})}),[scroll]);
 useEffect(()=>{scroll.set(0);ref.current?.scrollTo({y:0,animated:false});},[scrollKey,scroll]);
 const brand=<View testID="owner-journey-header" style={{marginHorizontal:-6}}>
   <BrandHeader onLogoLongPress={onLogoLongPress} onBack={headerBack} backDisabled={headerBackDisabled}/>
 </View>;
 if(immersive)return <OwnerMotionContext.Provider value={motion}><View style={{flex:1,backgroundColor:m.canvas}}>
  <GestureHandlerRootView testID="owner-immersive-shell" style={{flex:1,width:'100%',maxWidth:520,alignSelf:'center'}}>
   {backdrop}
   <View testID="workshop-header-slot" style={{paddingHorizontal:ownerShowcase.spacing.page,paddingTop:insets.top+9}}>
    {brand}
    {progress}
   </View>
   <WorkshopBlurScope>
    <View style={{flex:1,minHeight:0,marginHorizontal:ownerShowcase.spacing.page}}>
     {children}
     <View testID="workshop-footer-slot" pointerEvents="box-none" style={{position:'absolute',zIndex:4,start:0,end:0,bottom:insets.bottom+8}}>{footer}</View>
    </View>
   </WorkshopBlurScope>
  </GestureHandlerRootView>
 </View></OwnerMotionContext.Provider>;
 return <OwnerMotionContext.Provider value={motion}><View style={{flex:1,backgroundColor:m.canvas}}>{backdrop}<KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}>
  <Animated.ScrollView testID="owner-workspace-scroll" ref={ref} onScroll={handler} scrollEventThrottle={16} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} refreshControl={onRefresh&&Platform.OS!=='web'?<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[m.muted]} tintColor={m.muted} progressBackgroundColor={m.surface}/>:undefined} contentContainerStyle={{paddingHorizontal:ownerShowcase.spacing.page,paddingTop:insets.top+9,paddingBottom:bottomSpace,width:'100%',maxWidth:wide?960:520,alignSelf:'center'}}>
   {brand}
   {progress}
   {children}
  </Animated.ScrollView>
 </KeyboardAvoidingView>{contentOverlay}{(footer||pinnedAction)&&<View pointerEvents="box-none" style={{zIndex:contentOverlay?30:undefined,paddingHorizontal:ownerShowcase.spacing.page,paddingTop:5,paddingBottom:Math.max(insets.bottom,18),width:'100%',maxWidth:wide?960:520,alignSelf:'center'}}>{pinnedAction&&<View testID="journey-pinned-action" style={{marginBottom:7}} onLayout={event=>{
  setActionHeight(Math.ceil(event.nativeEvent.layout.height));
 }}>{pinnedAction}</View>}{footer}</View>}</View></OwnerMotionContext.Provider>;
}
