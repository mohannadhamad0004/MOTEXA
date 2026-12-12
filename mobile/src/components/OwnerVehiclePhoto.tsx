import {useEffect,useState} from 'react';
import {ActivityIndicator,Image,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {Text} from './MotexaVisual';
import {useMechanicTheme} from './MechanicUI';
import {mechanicApi} from './mechanic-api';
import type {OwnerVehicle} from './OwnerTypes';
type PhotoProps = {vehicle:OwnerVehicle;height?:number;showroom?:boolean};

export default function OwnerVehiclePhoto(props:PhotoProps) {
  const {id,photoUpdatedAt}=props.vehicle;
  return <VehiclePhoto key={id+'/'+(photoUpdatedAt??'')} {...props}/>;
}

function VehiclePhoto({vehicle,height=245,showroom=false}:PhotoProps) {
  const m=useMechanicTheme();
  const {id,photoDataUri,photoUpdatedAt}=vehicle;
  const [remotePhoto,setRemotePhoto]=useState<string|null>();
  const [invalidUri,setInvalidUri]=useState<string>();
  useEffect(()=>{
    if(photoDataUri||!photoUpdatedAt)return;
    let active=true;
    void mechanicApi<{photo:{dataUri:string}}>('/api/customer/vehicles/'+id+'/photo')
      .then(({photo})=>{if(active)setRemotePhoto(photo.dataUri);})
      .catch(()=>{if(active)setRemotePhoto(null);});
    return()=>{active=false;};
  },[id,photoUpdatedAt,photoDataUri]);
  const uri=photoDataUri||remotePhoto||undefined;
  const failed=uri?uri===invalidUri:remotePhoto===null;
  return <View testID="owner-uploaded-car-photo" style={{height,width:showroom?'100%':undefined,backgroundColor:showroom?'transparent':m.dark?'#1B1511':'#EEE5D8',overflow:'hidden',alignItems:'center',justifyContent:'center',gap:8}}>{uri&&!failed?<Image accessibilityLabel={m.t('Your uploaded car photo','صورة سيارتك المرفوعة')} source={{uri}} resizeMode="contain" onError={()=>setInvalidUri(uri)} style={{width:'100%',height:'100%'}}/>:failed?<><Ionicons name="image-outline" size={32} color={m.bronze}/><Text style={{fontSize:12,color:m.muted}}>{m.t('Photo unavailable. Reopen to retry.','تعذّر تحميل الصورة. أعد فتحها للمحاولة.')}</Text></>:<ActivityIndicator color={m.bronze}/>}{!showroom&&<Text style={{position:'absolute',bottom:10,left:13,right:13,fontSize:10,color:m.dark?'#FFF1DB':'#432D1E',backgroundColor:m.dark?'#1B1511D9':'#FFF9EFDD',paddingHorizontal:9,paddingVertical:4,borderRadius:10,alignSelf:'flex-start',textAlign:m.align}}>{m.t('Your car · Your photo','سيارتك · صورتك')}</Text>}</View>;}
