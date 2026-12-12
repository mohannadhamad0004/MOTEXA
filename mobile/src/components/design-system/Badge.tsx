import {useMechanicTheme} from '../MechanicUI';
import {Chip} from './Chip';
export function WorkshopBadge(){
  const m=useMechanicTheme();
  return <Chip icon="shield-checkmark-outline" label={m.t('Verified','معتمدة')} active/>;
}
