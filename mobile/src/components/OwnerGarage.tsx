import OwnerMakeBadge from './OwnerMakeBadge';
import {WorkshopGlass} from './design-system/WorkshopGlass';
import {useState} from 'react';
import {View,ScrollView} from 'react-native';
import {Text} from './MotexaVisual';
import {MechanicNote,useMechanicTheme} from './MechanicUI';
import {OwnerButton,OwnerField} from './OwnerControls';
import {OwnerHeading,OwnerIconButton} from './OwnerUI';
import OwnerGarageVehicle from './OwnerGarageVehicle';
import OwnerVehicleRecord from './OwnerVehicleRecord';
import OwnerVehicleEditor from './OwnerVehicleEditor';
import MotexaDialog from './OwnerDialog';
import Pressable from './MotionPressable';
import {vehicleName,type OwnerVehicle,type OwnerVehicleInput,type OwnerRequest} from './OwnerTypes';

type Props={
  initialDetails?:boolean;initialEdit?:boolean;vehicles:OwnerVehicle[];requests:OwnerRequest[];
  selected?:OwnerVehicle;busy:boolean;paused:boolean;onSelect:(v:OwnerVehicle)=>Promise<void>;
  onAdd:(v:OwnerVehicleInput)=>Promise<void>;onUpdate:(v:OwnerVehicle,values:OwnerVehicleInput)=>Promise<void>;
  onRemove:(v:OwnerVehicle)=>Promise<void>;onUse:()=>void;onRequests:(v:OwnerVehicle)=>void;
};

export default function OwnerGarage(p:Props){
  const m=useMechanicTheme(),{selected}=p;
  const [editor,setEditor]=useState<'add'|'edit'|null>(p.initialEdit&&selected?'edit':p.vehicles.length?null:'add');
  const [details,setDetails]=useState(p.initialDetails??false);
  const [filter,setFilter]=useState(''),[search,setSearch]=useState(''),[showSearch,setShowSearch]=useState(false);
  const [remove,setRemove]=useState<OwnerVehicle|null>(null),[error,setError]=useState('');
  const [width,setWidth]=useState(0);
  const query=search.trim().toLocaleLowerCase();
  const filtered=p.vehicles.filter(v=>(!filter||v.make===filter)&&
    (!query||(vehicleName(v)+' '+v.year+' '+v.fuel).toLocaleLowerCase().includes(query)))
    .sort((a,b)=>Number(b.isActive)-Number(a.isActive));
  const columns=width>=280?2:1;
  const cardWidth=width?Math.floor((width-(columns-1)*12)/columns):'48%';
  function report(error:unknown){
    setError(error instanceof Error?error.message:m.t('Could not update your garage. Please try again.','تعذّر تحديث المرآب. حاول مرة أخرى.'));
  }
  function resetFilters(){setSearch('');setFilter('');}
  async function save(values:OwnerVehicleInput){
    if(editor==='edit'&&selected)await p.onUpdate(selected,values);
    else await p.onAdd(values);
    setEditor(null);setDetails(true);
  }
  async function open(v:OwnerVehicle){
    setError('');
    try{if(v.id!==selected?.id)await p.onSelect(v);setDetails(true);}
    catch(e){report(e);}
  }
  async function confirmRemove(){
    if(!remove||p.busy)return;
    try{
      await p.onRemove(remove);
      setDetails(false);resetFilters();
      if(p.vehicles.length===1)setEditor('add');
    }catch(e){report(e);}
    finally{setRemove(null);}
  }
  return <View testID="owner-garage" style={{direction:'ltr',gap:16,paddingBottom:40}}>
    {editor?<OwnerVehicleEditor personalPhotosOnly={p.initialEdit} key={editor} initial={editor==='edit'?selected:undefined}
      busy={p.busy} onSave={save} onCancel={p.vehicles.length?()=>{setEditor(null);setError('');}:undefined}/>
    :details&&selected?<>
      <View style={{flexDirection:m.row,alignItems:'center',gap:10}}>
        <OwnerIconButton icon={m.ar?'arrow-forward':'arrow-back'} label={m.t('Back to my cars','العودة لسياراتي')}
          onPress={()=>setDetails(false)} disabled={p.busy}/>
        <View style={{flex:1}}><OwnerHeading>{m.t('Vehicle record','سجل المركبة')}</OwnerHeading></View>
      </View>
      <OwnerVehicleRecord vehicle={selected} requests={p.requests} busy={p.busy} onEdit={()=>setEditor('edit')}
        onUse={p.onUse} onRequests={()=>p.onRequests(selected)} onRemove={()=>setRemove(selected)}/>
    </>:<>
      <View style={{flexDirection:m.row,alignItems:'center',gap:8,padding:15,borderRadius:24,overflow:'hidden',borderWidth:1,borderColor:m.border}}><WorkshopGlass radius={24}/>
        <View style={{flex:1,minWidth:0,gap:4}}>
          <OwnerHeading large>{m.t('My cars','سياراتي')}</OwnerHeading>
          <Text style={{fontSize:13,lineHeight:21,color:m.muted,textAlign:m.align}}>
            {m.t(p.vehicles.length+(p.vehicles.length===1?' saved vehicle':' saved vehicles'),'المركبات المحفوظة: '+p.vehicles.length)}
          </Text>
        </View>
        <OwnerIconButton icon={showSearch?'close-outline':'search-outline'}
          label={showSearch?m.t('Close search','أغلق البحث'):m.t('Search','بحث')} expanded={showSearch} disabled={p.busy}
          onPress={()=>{setShowSearch(value=>!value);if(showSearch)setSearch('');}}/>
        <OwnerIconButton primary icon="add-outline" label={m.t('Add vehicle','إضافة سيارة')} disabled={p.busy} onPress={()=>setEditor('add')}/>
      </View>
      {showSearch&&<OwnerField compact icon="search-outline" label={m.t('Search your cars','البحث في سياراتك')}
        value={search} onChangeText={setSearch} placeholder={m.t('Make, model or year','الشركة أو الموديل أو السنة')}
        autoCapitalize="none" editable={!p.busy}/>}
      {p.vehicles.length>1&&<ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{flexDirection:m.row,gap:8,paddingVertical:2}}>
        {['',...new Set(p.vehicles.map(v=>v.make))].map(make=>{
          const active=filter===make;
          const label=make||m.t('All cars','كل السيارات');
          return <Pressable focusVisibleOnly key={make||'all'} accessibilityRole="button" accessibilityLabel={label}
            accessibilityState={{selected:active,disabled:p.busy}} disabled={p.busy} onPress={()=>setFilter(make)}
            style={({pressed})=>({minHeight:48,minWidth:48,alignItems:'center',justifyContent:'center',paddingHorizontal:make?4:12,borderRadius:25,overflow:'hidden',
              borderWidth:1,borderColor:active?m.bronze:m.border,
              backgroundColor:active||pressed?m.soft:undefined,opacity:p.busy?.5:1})}>
            {!active&&<WorkshopGlass radius={25}/>}
            {make?<OwnerMakeBadge make={make} size={34} selected={active}/>:(
              <Text style={{fontSize:12,lineHeight:20,fontWeight:active?'700':'400',color:active?m.ink:m.muted}}>{label}</Text>
            )}
          </Pressable>;
        })}
      </ScrollView>}
      <View onLayout={event=>setWidth(event.nativeEvent.layout.width)} style={{flexDirection:m.row,flexWrap:'wrap',gap:12}}>
        {filtered.map(v=><View key={v.id} style={{width:cardWidth}}>
          <OwnerGarageVehicle compact vehicle={v} disabled={p.busy} requestCount={p.requests.filter(r=>r.vehicleId===v.id).length}
            onSelect={()=>{setError('');void p.onSelect(v).catch(report);}} onDetails={()=>void open(v)}/>
        </View>)}
      </View>
      {!filtered.length&&<View style={{gap:10,paddingVertical:12}}>
        <Text style={{fontSize:14,lineHeight:23,color:m.muted,textAlign:m.align}}>{m.t('No cars match this search.','لا توجد سيارات تطابق البحث.')}</Text>
        <OwnerButton compact secondary label={m.t('Show all cars','عرض كل السيارات')} onPress={resetFilters}/>
      </View>}
    </>}
    {!!error&&<MechanicNote error>{error}</MechanicNote>}
    <MotexaDialog visible={!!remove} title={m.t('Remove this vehicle?','إزالة هذه السيارة؟')}
      message={(remove?vehicleName(remove)+'\n':'')+m.t('Your existing service requests keep their original vehicle details.','طلبات الخدمة السابقة بتحتفظ ببيانات السيارة الأصلية.')}
      type="warning" icon="car-sport-outline" confirmText={m.t('Remove vehicle','إزالة السيارة')}
      cancelText={m.t('Keep vehicle','إبقاء السيارة')} loading={p.busy}
      onCancel={()=>{if(!p.busy)setRemove(null);}} onConfirm={()=>void confirmRemove()}/>
  </View>;
}
