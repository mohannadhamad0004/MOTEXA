import {useLanguage} from '../i18n/LanguageContext';
import MotexaDialog from './MotexaDialog';

type Props = {
  visible:boolean;
  loading?:boolean;
  onConfirm:()=>void;
  onCancel:()=>void;
};

export default function SignOutDialog({visible,loading,onConfirm,onCancel}:Props){
  const {isArabic}=useLanguage();
  return <MotexaDialog
    visible={visible}
    loading={loading}
    icon="log-out-outline"
    type="warning"
    title={isArabic?'تسجيل الخروج؟':'Sign out?'}
    message={isArabic?'يمكنك تسجيل الدخول مجددًا في أي وقت. تبقى بيانات حسابك محفوظة.':
      'You can sign in again at any time. Your saved account information will be here when you return.'}
    confirmText={isArabic?'تسجيل الخروج':'Sign out'}
    cancelText={isArabic?'البقاء هنا':'Stay here'}
    onConfirm={onConfirm}
    onCancel={onCancel}
  />;
}
