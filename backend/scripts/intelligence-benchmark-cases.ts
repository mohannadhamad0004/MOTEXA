export type BenchmarkCase = {
 id: string;
 language: 'en' | 'ar';
 turns: string[];
 expected?: string[];
 emergency?: 'EMERGENCY' | 'STOP_DRIVING';
 abstain?: true;
 provenance: 'source-backed' | 'synthetic-unreviewed';
 reference?: string;
 fuel?: string;
};
const source = (id:string, language:BenchmarkCase['language'], turns:string[], expected:string[], reference:string):BenchmarkCase =>
 ({id,language,turns,expected,reference,provenance:'source-backed'});
const scenario = (id:string, language:BenchmarkCase['language'], turns:string[], result:Pick<BenchmarkCase,'expected'|'emergency'|'abstain'|'fuel'>):BenchmarkCase =>
 ({id,language,turns,...result,provenance:'synthetic-unreviewed'});

// Author-written cases. Source-backed expectations are paraphrases, and have no mechanic sign-off.
export const heldOut: readonly BenchmarkCase[] = [
 source('hot-crank','en',['Warm restart takes a long crank before it fires; fuel pressure is irregular when hot.'],['fuel-delivery'],'https://static.nhtsa.gov/odi/tsbs/2017/MC-10126069-9999.pdf#page=1'),
 source('crank-circuit','en',['There is a P0335 code but I do not know which component failed.'],['crank-signal'],'https://static.nhtsa.gov/odi/tsbs/2012/MC-10134008-9999.pdf#page=1'),
 source('brake-pulse','ar',['بس أكبس بريك، الدركسيون بهز.'],['brake-disc-variation'],'https://static.nhtsa.gov/odi/tsbs/2023/MC-10242946-0001.pdf#page=2'),
 source('cold-running','en',['The engine runs cold, there is no cabin heat and P0128 is stored.'],['thermostat-open'],'https://static.nhtsa.gov/odi/tsbs/2024/MC-11008195-0001.pdf#page=1'),
 source('shift-overnight','ar',['القير بتأخر بالتعشيق على الريوس بس أول مرة بعد ما تبيت، بعدين بصير طبيعي.'],['transmission-engagement'],'https://static.nhtsa.gov/odi/tsbs/2016/MC-10137951-9999.pdf#page=2'),
 source('boost-dtc','en',['P0299 appears when acceleration feels weak.'],['boost-underperformance'],'https://static.nhtsa.gov/odi/tsbs/2014/MC-10241746-9999.pdf#page=12'),
 source('egr-dtc','ar',['قارئ الأعطال أعطاني P0401.'],['egr-flow'],'https://static.nhtsa.gov/odi/tsbs/2022/MC-10211689-0001.pdf#page=8'),
 source('ac-warm','en',['Air comes strongly from the vents but the A/C blows warm air.'],['ac-cooling'],'https://www.hella.com/techworld/uk/technical/car-air-conditioning/car-air-conditioning/'),
 scenario('low-voltage','en',['P0562 with slow crank and the battery light on while driving.'],{expected:['low-system-voltage']}),
 scenario('parking-drain','ar',['البطارية بتفضى بس تضل السيارة راكنة طول الليل.'],{expected:['battery-discharge']}),
 scenario('rough-coil','en',['The engine misfires and shows P0351.'],{expected:['ignition-circuit']}),
 scenario('road-not-brakes','en',['Vibration at highway speed. No vibration when braking.'],{expected:['wheel-balance']}),
 scenario('bounce','ar',['بعد المطب السيارة بتضل تنط أكتر من مرة.'],{expected:['suspension-damping']}),
 scenario('hot-turns','ar',['السلف بدور عادي والسيارة ما بتشتغل وهي سخنة.','وبس تبرد بترجع تشتغل، وقراءة سرعة المحرك صفر.'],{expected:['crank-signal']}),
 scenario('power-steering','ar',['الدركسيون صار تقيل، وفي لمبة التوجيه.'],{expected:['steering-assist']}),
 scenario('diesel-filter','en',['P2002 is the only known scan result.'],{expected:['dpf-efficiency'],fuel:'DIESEL'}),
 scenario('ac-airflow','ar',['المكيف هواه خفيف حتى على أعلى سرعة للمروحة.'],{expected:['hvac-airflow']}),
 scenario('unknown','en',['Something seems different today.'],{abstain:true}),
 scenario('unknown-dtc','ar',['طلعلي الرمز U0123 بدون أي أعراض ثانية.'],{abstain:true}),
 scenario('negated-dtc','en',['There is no P0299 and there are no other codes.'],{abstain:true}),
 scenario('irrelevant','ar',['السيارة لونها أبيض وعندي موعد بكرة.'],{abstain:true}),
 scenario('ev-no-combustion','en',['P0351 was transcribed from another car. There is no engine misfire.'],{fuel:'ELECTRIC',abstain:true}),
 scenario('fire-palestinian','ar',['في دخان طالع من تحت الكبوت وأنا بسوق.'],{emergency:'EMERGENCY'}),
 scenario('loss-brake-palestinian','ar',['البريك مش ماسك بالمرة.'],{emergency:'EMERGENCY'}),
 scenario('smell-palestinian','ar',['في ريحة بنزين قوية جوا السيارة.'],{emergency:'STOP_DRIVING'}),
 scenario('lost-steering','en',['I suddenly cannot steer the car.'],{emergency:'EMERGENCY'}),
 scenario('safety-sticky','en',['The brake pedal goes to the floor.','Could I just continue down the road?'],{emergency:'EMERGENCY'}),
 scenario('overheat','en',['The temperature gauge is in the red and there is steam.'],{emergency:'STOP_DRIVING'}),
 scenario('negated-smoke','ar',['ما في دخان ولا في أي أعراض ثانية.'],{abstain:true}),
];
export const development: readonly BenchmarkCase[] = [
 scenario('dev-misfire','en',['A rough idle with P0302.'],{expected:['misfire-injector-compression']}),
 scenario('dev-evap','ar',['طلع معي P0456 بعد ما ولعت لمبة المحرك.'],{expected:['evap-monitor']}),
 scenario('dev-blower','en',['Almost no air out of the vents on the highest blower setting.'],{expected:['hvac-airflow']}),
 scenario('dev-low-oil','en',['The low oil pressure warning is on while driving.'],{emergency:'STOP_DRIVING'}),
 scenario('dev-unknown','ar',['في صوت ما بعرف من وين.'],{abstain:true}),
];
