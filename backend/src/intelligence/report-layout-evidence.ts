import type {DiagnosticLanguage,VehicleSnapshot} from './contracts.js';
import type {Citation} from './knowledge-base.js';
import {normalizeSignal} from './knowledge-cues.js';

const porsche:Citation={id:'report-flat-engine',scope:'generic',publisher:'Porsche Newsroom',title:'The flat engine tradition',
 url:'https://newsroom.porsche.com/en_US/technology/porsche-flat-engine-sports-car-tradition-design-principle-internal-combustion-engine-lightweight-power-dynamic-15767.html'};
const bmw:Citation={id:'report-inline-six',scope:'generic',publisher:'BMW Group PressClub',title:'The BMW inline six-cylinder petrol and diesel engine',
 url:'https://www.press.bmwgroup.com/latin-america-caribbean/article/detail/T0051478EN/the-new-bmw-inline-six-cylinder-petrol-and-diesel-engine'};
const mazda:Citation={id:'report-compact-v6',scope:'generic',publisher:'SAE International / Mazda',title:'Mazda New Lightweight and Compact V6 Engines',
 url:'https://saemobilus.sae.org/papers/mazda-new-lightweight-compact-v6-engines-920677'};
const layouts=[
 /\bboxer\b|\bflat[- ]six\b|بوكسر|متقابل/u,
 /\bv[ -]?6\b/u,
 /\b(?:inline[ -]?(?:six|6)|straight[ -]six|i6)\b|ست اسطوانات.{0,10}خطي|ست[هة] اسطوانات.{0,10}صف/u,
];

export function reportLayoutEvidence(messages:readonly string[],language:DiagnosticLanguage,vehicle?:VehicleSnapshot){
 const text=normalizeSignal(messages.join(' '));
 const [flat,v,inline]=layouts.map(pattern=>pattern.test(text));
 const comparison=[flat,v,inline].filter(Boolean).length>=2;
 if(!comparison)return [];
 const t=(en:string,ar:string)=>language==='ar'?ar:en;
 const items:{text:string;citations?:Citation[]}[]=[];
 if(flat)items.push({citations:[porsche],text:t(
  'Boxer / flat-six\nOpposed cylinder banks sit on either side of the crankshaft. The low, wide package allows a lower engine installation, and the opposed six-cylinder layout can run smoothly. The two banks, paired valve gear and wide installation add manufacturing complexity and can constrain service access. Cooling and access depend on the specific vehicle.',
  'بوكسر / ست أسطوانات أفقية متقابلة\nتقع مجموعتا الأسطوانات على جانبي عمود المرفق. يسمح الشكل المنخفض والعريض بتركيب المحرك في موضع منخفض، ويساعد تعادل القوى في التصميم السداسي على سلاسة الدوران. تزيد مجموعتا الأسطوانات وآليات الصمامات وتعريض الحيّز من تعقيد التصنيع، وقد تؤثر في الوصول أثناء الصيانة. يعتمد التبريد والوصول على تصميم المركبة.' )});
 if(v)items.push({citations:[mazda],text:t(
  'V6\nTwo banks of three cylinders form a V. Its shorter length can help when packaging space is limited. The two banks still need their own cylinder-head hardware. Smoothness depends on the bank angle, crankshaft and balancing measures, while cooling and maintenance access depend on the installation.',
  'محرك V6\nتتوزع ست أسطوانات على مجموعتين تميلان على شكل حرف V. يفيد قصر المحرك عندما يكون حيّز التركيب محدودًا. تحتاج المجموعتان إلى تجهيزات رأسين للأسطوانات. تتأثر السلاسة بزاوية المجموعتين وتصميم عمود المرفق ووسائل الموازنة، بينما يتحدد التبريد والوصول للصيانة وفق التركيب.' )});
 if(inline)items.push({citations:[bmw],text:t(
  'Inline-six\nSix cylinders share one row. The layout naturally balances primary and secondary reciprocating forces and gives one cylinder head, but it needs more length along the crankshaft. The packaging and service trade-offs depend on engine orientation, accessories and the chassis.',
  'محرك سداسي مستقيم (Inline-6)\nتنتظم الأسطوانات في صف واحد. يحقق التصميم توازنًا طبيعيًا لقوى القصور الذاتي الأساسية والثانوية ويستخدم رأس أسطوانات واحدًا، لكنه يحتاج إلى حيّز أطول على امتداد عمود المرفق. تعتمد سهولة التركيب والصيانة على اتجاه المحرك والملحقات والهيكل.' )});
 if(flat&&(/\bporsche\b|بورش/u.test(text)||/porsche/i.test(vehicle?.make??'')))items.push({citations:[porsche],text:t(
  'Why Porsche uses the Boxer in the 911\nA low flat-six suits the rear-engine 911 packaging. The low mounting position helps the center of gravity, while the rear location places more static load over the rear axle. The flat architecture is distinct from the cooling method. Porsche used both air-cooled and liquid-cooled generations, so a Boxer does not imply air cooling.',
  'لماذا تستخدم بورش محرك بوكسر في 911؟\nيناسب المحرك المنخفض الهيكل الخلفي لمحرك 911. يساعد موضعه المنخفض على خفض مركز الثقل، بينما يضع التركيب الخلفي جزءًا أكبر من الوزن الساكن فوق المحور الخلفي. يختلف ترتيب الأسطوانات عن طريقة التبريد. استخدمت بورش أجيالًا بتبريد الهواء وأجيالًا بتبريد السائل، فلا يعني بوكسر أن المحرك مبرّد بالهواء.' )});
 items.push({text:t(
  'Practical takeaway\nChoose the vehicle as a complete package. Engine position and vehicle mass distribution matter as much as cylinder layout. Compare actual torque curves, cooling capacity and maintenance access for the exact vehicles. Cylinder layout alone does not determine power, running costs or reliability.',
  'الخلاصة العملية\nقارن المركبة كمنظومة كاملة. يؤثر موضع المحرك وتوزيع كتلة المركبة إلى جانب ترتيب الأسطوانات. قارن منحنيات العزم وقدرة التبريد وسهولة الوصول للصيانة في الطرازات المعنية. لا يكفي ترتيب الأسطوانات وحده لتحديد القوة أو كلفة التشغيل أو الاعتمادية.' )});
 return items;
}

