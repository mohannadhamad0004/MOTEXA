import type {Cue} from './knowledge-cues.js';

// Domain concepts align Arabic and English phrases before lexical and typo-tolerant matching.
export const symptomAliases: Partial<Record<Cue, readonly string[]>> = {
 crankNoStart:['cranks but will not fire','spins without starting','السلف بدور وما بتشتغل','بدور بس مش راضي يشتغل','السلف بدور عالفاضي'],
 hotRestart:['hard to start hot','starts cold but not hot','ما بتشتغل وهي سخنة','بصعوبة وهي حامية'],
 roughIdle:['shakes at a standstill','idle surges','بترج وهي واقفة','بتنتع وهي واقفة','دعسة البنزين بتتذبذب'],
 brakeVibration:['steering wheel shakes when I hit the brakes','بكبس بريك الدركسيون بهز','دعسة البريك بترج','الدركسيون برج مع الفرامل'],
 noBrakeVibration:['smooth when braking','بدون رجفة عند الفرملة','ما بترج لما اكبس بريك'],
 roadVibration:['shakes at freeway speed','رجفة عالشارع السريع','الدركسيون بهز عالسرعة'],
 heavySteering:['wheel is hard to turn','الدركسيون تقيل','الدركسون صار قاسي'],
 bounce:['keeps hopping over bumps','بتضل تنط بعد المطب','بعد المطب بتضل تنط'],
 delayedGear:['late going into reverse','gear takes a while to catch','بتاخر بالتعشيق','القير بتاخر عالريوس','الغيارات بتتأخر'],
 afterParking:['first shift after sitting all night','بعد ما تبيت','الصبح بعد ما تكون راكنة','بعد ما تضل راكنة طول الليل'],
 flatBattery:['battery goes dead overnight','flat after sitting','البطارية بتفضى','البطارية بتنام','البطارية بتخلص وهي راكنة'],
 ignitionFault:['misfires under load','jerks under acceleration','بتقطع تحت الحمل','تقطيع مع الدعسة'],
 fuelStarve:['loses power under load','starves under acceleration','بتخنق مع الدعسة','ما في عزم مع الدعسة'],
 boostLoss:['boost dropped','turbo has no boost','التيربو ما بضغط','ضغط التيربو ضعيف'],
 weakAc:['ac blows warm air','air conditioner not cooling','مكيف ما ببرد','المكيف بطلع هوا سخن','التكييف ما بسقع'],
 weakAirflow:['very little air out of the vents','weak airflow at all fan speeds','المكيف هواه خفيف','هوا المكيف ضعيف','المروحه هواها ضعيف'],
 absLamp:['abs warning is on','abs light came on','لمبة اي بي اس ولعت','لمبة ال abs مولعة'],
 coldDiesel:['diesel hard to start when cold','ديزل بصعوبة عالبارد','الديزل ما برضى يشتغل عالبارد'],
 coolantReading:['coolant gauge jumps','temperature reading jumps','عداد الحرارة بنط','قراءة الحرارة بتتغير فجأة'],
 brakeNoise:['scraping noise when braking','grinding only when braking','صوت حك مع البريك','صوت حديد مع الفرامل'],
 gearDisplay:['wrong gear shown','gear indicator wrong','الغيار اللي عالشاشة غلط','الشاشة بتبين غيار غلط'],
};
