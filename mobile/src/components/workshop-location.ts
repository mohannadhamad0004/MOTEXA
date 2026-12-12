import * as Location from 'expo-location';
export async function askPosition(options: Location.LocationOptions = {}) {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== 'granted') throw new Error('LOCATION_DENIED');
  return Location.getCurrentPositionAsync({accuracy: Location.Accuracy.High, ...options});
}

export async function askWorkshopStartingPosition() {
  if (!(await Location.hasServicesEnabledAsync())) throw new Error('LOCATION_UNAVAILABLE');
  return askPosition({mayShowUserSettingsDialog: false});
}

export function watchPosition(callback:(p:Location.LocationObject)=>void){return Location.watchPositionAsync({accuracy:Location.Accuracy.High,distanceInterval:10,timeInterval:5000},callback);}
export {distance} from './workshop-distance';
