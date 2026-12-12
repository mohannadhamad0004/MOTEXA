import {PermissionsAndroid,Platform} from 'react-native';
export async function allowConsultationCapture(video:boolean){
  if(Platform.OS!=='android')return true;
  const audio=PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;
  const camera=PermissionsAndroid.PERMISSIONS.CAMERA;
  const decision=await PermissionsAndroid.requestMultiple(video?[audio,camera]:[audio]);
  return decision[audio]===PermissionsAndroid.RESULTS.GRANTED&&(!video||decision[camera]===PermissionsAndroid.RESULTS.GRANTED);
}
