import {detectHazards,safetyFinding} from './automotive-safety.js';
import {retrieveGuidance} from './automotive-guidance.js';
import type {DiagnosticLanguage} from './contracts.js';
import {AutomotiveKnowledge} from './knowledge-retrieval.js';
import {defaultModel} from './model-selection.js';
import {createOllamaProvider} from './ollama-provider.js';

type Angle = 'DIAGNOSIS'|'INSPECTION'|'NEXT_STEP';
type Perspective = {angle:Angle; headline?:string; text:string};
type Localized = {en:string; ar:string};

const observationPrompts: Record<string,Localized> = {
  STARTING: {
    en:'When it failed to start, did the engine turn over normally, click, or stay silent? Mention any dashboard warning you already saw.',
    ar:'لما السيارة ما اشتغلت، هل المحرك لفّ بشكل طبيعي، سمعت تكّة، أو ما طلع أي صوت؟ اذكر إذا ظهرت لمبة على الطبلون.',
  },
  ENGINE: {
    en:'Was the problem noticeable just after a cold start, at idle, or after the engine warmed up? Mention any warning you already saw.',
    ar:'هل لاحظت المشكلة أول التشغيل والمحرك بارد، وهو واقف، أو بعد ما سخن؟ اذكر أي لمبة تحذير شفتها.',
  },
  ELECTRICAL: {
    en:'Which electrical items were affected, and did they stop working together? Mention any error or warning you already saw.',
    ar:'أي أغراض كهربائية تأثّرت، وهل تعطّلت مع بعض؟ اذكر أي رسالة أو لمبة ظهرت.',
  },
  TRANSMISSION: {
    en:'Was the problem while selecting a gear or during a gear change? Note any message or gear indicator you already saw.',
    ar:'هل ظهرت المشكلة وقت اختيار الغيار أو أثناء تبديله؟ اذكر أي رسالة أو مؤشر غيار لاحظته.',
  },
  HANDLING: {
    en:'Was it a sound, vibration, or a change in steering? From what you already noticed, mention which side it came from and when it happened.',
    ar:'هل لاحظت صوت، رجّة، أو تغيّر بالتوجيه؟ من اللي لاحظته، اذكر من أي جهة ومتى ظهرت.',
  },
};

let rankingInProgress=false;
const knowledge = new AutomotiveKnowledge(async input=>{
  if(rankingInProgress)throw Error('Community ranking already in progress');
  rankingInProgress=true;
  try {
    const provider=createOllamaProvider(process.env.MOTEXA_OLLAMA_MODEL?.trim()||defaultModel,
      process.env.MOTEXA_OLLAMA_URL?.trim()||undefined);
    return await provider.rank({...input,signal:AbortSignal.timeout(1_300)});
  } finally {rankingInProgress=false;}
});

export async function communityPerspectives(body:string,category:string,language:DiagnosticLanguage,useModel=true){
  const ar=language==='ar';
  const hazards=new Set(detectHazards(body));
  let safety=safetyFinding(hazards,language);
  const urgent=()=>safety.level==='STOP_DRIVING'||safety.level==='EMERGENCY';
  const urgentPerspectives=():Perspective[]=>[
    {angle:'INSPECTION',text:ar
      ?'خلّي فحص السبب لمختص، واذكر له اللي لاحظته. تجنّب محاولة إعادة ظهور العرَض.'
      :'Let a qualified technician investigate, and share what you already noticed. Avoid trying to reproduce the symptom.'},
    {angle:'NEXT_STEP',text:ar
      ?'اتّبع إجراء السلامة الموضّح فوق أولًا. متابعة المحادثة ممكن تنتظر.'
      :'Follow the safety guidance above first. The conversation can wait.'},
  ];
  if(urgent())return {safety,perspectives:urgentPerspectives()};

  const result=await knowledge.assess({language,observations:[body]},useModel);
  safety=safetyFinding(hazards,language,result.urgency);
  if(urgent())return {safety,perspectives:urgentPerspectives()};
  const [cause,alternative]=result.possibleCauses.filter(item=>item.uncertainty!=='CONFLICTING');
  const guidance=retrieveGuidance(body,undefined)[0];
  const bumpNoise=/(?:\bbumps?\b|\bpotholes?\b|مطب|حفرة)/iu.test(body);
  const contextualPrompt=observationPrompts[category]??(bumpNoise?observationPrompts.HANDLING:undefined);
  const perspectives:Perspective[]=[
    {
      angle:'DIAGNOSIS',
      headline:cause?.cause,
      text:cause?.rationale??guidance?.[language]??(ar
        ?'الوصف بيساعد نوجّه الفحص، بس لسه في أكثر من احتمال. توقيت المشكلة ومكانها بيساعدوا نضيّق الاحتمالات.'
        :'Your description helps scope the inspection, but several possibilities remain. Where and when it happens will help narrow them down.'),
    },
    {
      angle:'INSPECTION',
      text:result.followUpQuestions[0]??contextualPrompt?.[language]??(ar
        ?'من اللي لاحظته، متى بدأت المشكلة، وهل ظهرت معها لمبة تحذير أو صوت أو ريحة؟'
        :'When did you first notice it, and was it accompanied by a warning, sound, or smell?'),
    },
    {
      angle:'NEXT_STEP',
      headline:alternative?.cause,
      text:alternative?.rationale??(ar
        ?'شارك نوع السيارة وسنتها ووصف الأعراض مع الميكانيكي. هالتفاصيل بتساعده يحدّد الفحص المناسب.'
        :'Share the make, model year, and symptoms with a mechanic so they can decide what to inspect.'),
    },
  ];
  return {safety,perspectives};
}

