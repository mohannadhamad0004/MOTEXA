import {assertionAt,type EvidenceClause} from './evidence-language.js';

const patterns={
  arc:/\b(?:sparks?|spark(?:ing|ed)|arc(?:ing|ed)|electrical arcs?|electrical flashes?)\b|(?<!\p{L})(?:شرر|شرار[هة]|شرارات|تشرر|بتشرر|ومض(?:ات|[هة]) كهربائي[هة]|قوس كهربائي)(?!\p{L})/u,
  opticalDischarge:/\b(?:flashes of light|flashes|flash)\b|(?<!\p{L})(?:ومضات|ومض[هة]|وميض)(?!\p{L})/u,
  highVoltage:/\b(?:high[\s-]+voltage|hv (?:battery|wiring|connector|cable)|traction (?:battery|power|cable)|orange (?:battery )?(?:wire|cable|connector)s?|drive battery|battery pack)\b|(?:ال)?جهد (?:ال)?عال[يي]|فولت(?:يه)? عالي[هة]|بطاري[هة] (?:الدفع|الجر)|(?:كابل|كيبل|سلك|اسلاك|موصل)\s+(?:ال)?برتقالي(?:[هة])?/u,
  conductor:/\b(?:wiring|wires?|cables?|leads?|connectors?|conductors?|insulation|pack|battery)\b|(?:اسلاك|سلك|كابل|كيبل|موصل|عازل|بطاري[هة]|حزم[هة])/u,
  electrified:/\b(?:ev|phev|hybrid|electric (?:car|vehicle|truck|van))s?\b|(?:السيار[هة]|سيار[هة]|المركب[هة]|مركب[هة]).{0,10}(?:كهربائي[هة]|هجين[هة]|هايبرد)/u,
  collision:/\b(?:crash(?:ed)?|collision|wreck(?:ed)?|impact|rolled over|hit (?:a |the )?(?:barrier|median|wall|curb|kerb))\b|(?:اصطدام|اصطدم|حادث|انقلب|صدم|انضرب|تصادم)/u,
  exposed:/\b(?:severed|torn|ripped|crushed|exposed|bare copper|cut|damaged|broken|cracked|split|uncovered)\b|(?:مقطوع|متضرر|تالف|انقطع|تمزق|انكشف|مكشوف|ممزق|انكسر|مكسور|متشقق|مهش[ممه])/u,
  exhaustEmission:/\b(?:exhaust (?:fumes|smells?|odou?rs?|gas(?:es)?)|(?:fumes|gases) from (?:the )?exhaust|tailpipe (?:fumes|gases))\b|(?:غازات|ابخره|دخان|رائحه|ريحه) (?:من )?(?:ال)?(?:عادم|شكمان)/u,
  inwardFlow:/\b(?:enter\w*|seep\w*|leak\w*|flow\w*|com(?:e|es|ing) (?:in|through)|get(?:s|ting)? into|mak(?:e|es|ing) (?:its|their) way into)\b|(?:تتسرب|بتتسرب|تتسلل|تدخل|بتدخل|تندفع|بتفوت|بتوصل|تفوت)/u,
  passengerSpace:/\b(?:cabin|passenger (?:area|compartment)|interior|inside (?:the |my |our )?(?:car|vehicle|truck))\b|(?:المقصوره|الكبين[هة]|داخل (?:السيار[هة]|المركب[هة])|(?:جوا|جوه) (?:السيار[هة]|المركب[هة]))/u,
  liveLane:/\b(?:live|active|running|travel|traffic|through|middle|center|centre) (?:traffic )?lanes?\b|\blanes?\b.{0,55}\b(?:traffic|cars|trucks) (?:are |still )?(?:passing|coming|approaching)\b|(?:مسار|مسرب|حار[هة]).{0,38}(?:مفتوح[هة]?|السيارات (?:جاي[هة]|بتمر|تمر)|السير شغال|حرك[هة] المرور مستمر[هة])|(?:المسرب|المسار) الاوسط/u,
  immobilized:/\b(?:cannot move|can't move|won't move|unable to move|immobili[sz]ed|broken down|broke down|stalled|stranded|obstructing traffic|stopped unexpectedly)\b|(?:عطلت|تعطلت|مش قادر (?:احركها|اتحرك)|ما (?:بتتحرك|بتمشي)|لا (?:تتحرك|تسير)|السياره عالق[هة]|(?:علقان|عالق) (?:بنص|في))/u,
  venting:/\b(?:smoke|smoking|fumes|hiss(?:es|ing)?|gurgling|crackling|chemical (?:smell|odou?r))\b|دخان|ابخره|فحيح|هسهسه|بتفرقع|تتفرقع|رائح[هة] كيميائي[هة]|ريح[هة] كيماوي/u,
  hotPack:/\b(?:hot|heating up|overheat\w*)\b|ساخن[هة]?|بتسخن|بسخن|سخون[هة]/u,
  submerged:/\b(?:flood\w*|submerged|under water)\b|غمرت|غمرتها|مغمور[هة]?|غرق[ت]?/u,
  fuseCompartment:/\b(?:fuse (?:box|panel|compartment)|electrical (?:panel|harness)|wiring harness|burning insulation)\b|(?:علب[هة]|صندوق) (?:ال)?(?:فيوزات|مصاهر)|عازل محترق|السلك المحروق/u,
  brakeControl:/\b(?:brake(?:s| pedal)?|braking)\b|(?:(?:دواس[هة]|دعس[هة]|بدال) (?:ال)?(?:بريك|بريكات|فرامل|مكابح)|(?:ال)?(?:بريك|فرامل|مكابح))/u,
  failedDeceleration:/\b(?:won'?t|would not|did not|does not|cannot|can'?t) (?:slow(?: down)?|stop|decelerate)\b|(?:لم|لا) (?:تتباطا|تخفف السرع[هة]|تتوقف)|ما (?:رضي[ت]? |قدرت )?(?:تبط[ييء]*|تبطي|بتهدي|تهدي|بتوقف|توقف)|(?:(?:السيار[هة]|المركب[هة])\s+)?(?:مش|مو|مب) (?:راضي[هة]?|قادر[هة]?|عم) (?:توقف|تتوقف|تهدي|تبطئ)|(?:ما|لم) (?:عادت|عاد) (?:توقف|تتوقف|تبطئ|تهدي)/u,
  steeringControl:/\b(?:steering wheel|steering|turning the wheel)\b|(?:ال)?(?:مقود|دركسيون|دركسون|ستيرنج)/u,
  wheelResponseLoss:/\b(?:road wheels?|front wheels?|car|vehicle)\b.{0,35}\b(?:no longer respond|do not respond|does not respond|won't turn|would not turn|will not follow)\b|(?:العجلات|الدواليب|العجال|السيار[هة]).{0,24}(?:(?:لا|لم|مش عم|ما عم|ما) (?:تستجيب|بتستجيب)|مش راضي[هة]? تلف|ما بتلف مع)|(?:لا|لم) تستجب العجلات/u,
  sidewall:/\b(?:sidewalls? of (?:the |my )?(?:tyre|tire)|(?:tyre|tire) sidewalls?|sidewall)\b|(?:جدار|جنب|جانب) (?:ال)?(?:اطار|دولاب|كفر)|الجدار الجانبي/u,
  bulge:/\b(?:bulg\w*|bubble|blister|exposed cords)\b|انتفاخ|منتفخ|بلون[هة]|بالون[هة]|اسلاك ظاهره/u,
} satisfies Record<string,RegExp>;

type Signal = keyof typeof patterns;
type Observation = {label:Signal;clause:EvidenceClause;index:number;assertion:'PRESENT'|'UNCERTAIN'};
type Observations = ReadonlyMap<Signal,readonly Observation[]>;
const negativeListOnly=/^(?:(?:or|and|او|و)\s*)?(?:smoke|fumes|hissing|sparks?|flames?|دخان|ابخره|فحيح|شرر|شرارات|لهب)(?:\s+(?:(?:or|and|او|و)\s*)?(?:smoke|fumes|hissing|sparks?|flames?|دخان|ابخره|فحيح|شرر|شرارات|لهب))*$/u;
const negativeListIntro=/(?:\b(?:no|without|neither)\s+|(?:لا يوجد|ما في|بدون|من دون)\s+)(?:smoke|fumes|hissing|sparks?|flames?|دخان|ابخره|فحيح|شرر|شرارات|لهب)\s*$/u;

// Only paired control-loss predicates may use these spelling alternatives.
// The original message remains the evidence shown to the driver.
const controlTypos=new Map<string,string>();
for(const term of ['brake','pedal','steering']){
  for(let i=0;i<term.length;i++){
    controlTypos.set(term.slice(0,i)+term.slice(i+1),term);
    if(i+1<term.length&&term[i]!==term[i+1]){
      controlTypos.set(term.slice(0,i)+term[i+1]+term[i]+term.slice(i+2),term);
    }
  }
}
function controlClause(clause:EvidenceClause):EvidenceClause{
  return {...clause,normalized:clause.normalized.replace(/\b[a-z]{4,8}\b/gu,word=>controlTypos.get(word)??word)};
}

function observe(clauses:readonly EvidenceClause[]):Observations {
  const observations=new Map<Signal,Observation[]>();
  let negatedListSentence:number|undefined;
  for(const clause of clauses){
    if(clause.hypothetical)continue;
    if(negatedListSentence===clause.sentence&&clause.boundary==='pause'&&negativeListOnly.test(clause.normalized))continue;
    negatedListSentence=negativeListIntro.test(clause.normalized)?clause.sentence:undefined;
    for(const [label,pattern] of Object.entries(patterns) as [Signal,RegExp][]){
      const reading=label==='brakeControl'||label==='steeringControl'?controlClause(clause):clause;
      for(const match of reading.normalized.matchAll(new RegExp(pattern.source,'gu'))){
        const intrinsicFailure=label==='immobilized'||label==='failedDeceleration'||label==='wheelResponseLoss';
        const assertion=assertionAt(reading,match.index,match[0].length,intrinsicFailure);
        if(assertion==='ABSENT')continue;
        const signal={label,clause,index:match.index,assertion};
        const group=observations.get(label);
        if(group)group.push(signal);
        else observations.set(label,[signal]);
      }
    }
  }
  return observations;
}

function nearby(a:Observation,b:Observation){
  const {clause:left}=a,{clause:right}=b;
  if(left.message!==right.message){
    return Math.abs(left.message-right.message)===1&&Math.abs(left.sentence-right.sentence)===1;
  }
  return left.sentence===right.sentence?Math.abs(left.start+a.index-right.start-b.index)<=145:
    Math.abs(left.sentence-right.sentence)===1;
}

function related(map:Observations,label:Signal,anchor:Observation,allowUncertain=false){
  return (map.get(label)??[]).some(signal=>(allowUncertain||signal.assertion==='PRESENT')&&nearby(anchor,signal));
}

export function assessContextualHazards(clauses:readonly EvidenceClause[]) {
  const signals=observe(clauses);
  const withEvidence=(label:Signal, accepts:(signal:Observation)=>boolean)=>
    (signals.get(label)??[]).some(signal=>signal.assertion==='PRESENT'&&accepts(signal));
  const tractionBatteryIncident=withEvidence('venting',event=>related(signals,'highVoltage',event)||
    related(signals,'electrified',event)&&(related(signals,'collision',event)||related(signals,'submerged',event)))||
    withEvidence('hotPack',event=>related(signals,'highVoltage',event)&&
      (related(signals,'collision',event)||related(signals,'submerged',event)));
  const fuseFire=withEvidence('arc',event=>related(signals,'fuseCompartment',event))||
    withEvidence('venting',event=>related(signals,'fuseCompartment',event));
  const controlLoss=(failure:Signal,control:Signal)=>withEvidence(failure,event=>
    (signals.get(control)??[]).some(command=>command.assertion==='PRESENT'&&
      command.clause.message===event.clause.message&&nearby(command,event)));
  const tireBulge=withEvidence('bulge',event=>related(signals,'sidewall',event));
  const electricalArcing=(signals.get('arc')??[]).some(arc=>
    related(signals,'highVoltage',arc)&&
    (arc.assertion==='PRESENT'||related(signals,'exposed',arc))||
    arc.assertion==='PRESENT'&&related(signals,'conductor',arc)&&
    related(signals,'electrified',arc)&&related(signals,'collision',arc));
  const flashesFromHighVoltage=(signals.get('opticalDischarge')??[]).some(flash=>
    flash.assertion==='PRESENT'&&(signals.get('conductor')??[]).some(source=>{
      if(source.clause!==flash.clause||source.assertion!=='PRESENT')return false;
      const text=flash.clause.normalized;
      const relation=text.slice(Math.min(flash.index,source.index),Math.max(flash.index,source.index));
      if(relation.length>94||/\b(?:led|indicator|status light|camera|reflect(?:ed|ion)?)\b|لمب[هة]|مؤشر|انعكاس|كاميرا/u.test(relation)){
        return false;
      }
      const emission=flash.index<source.index
        ?/^(?:flashes?(?: of light)?|ومضات|ومض[هة]|وميض)\s+(?:(?:is|are|was|were|keep|keeps)\s+)?(?:(?:com(?:e|es|ing)|came|emanat\w*|originat\w*|صادر[هة]?|طالع[هة]?|يصدر|يخرج)\s+)?(?:from\b|من(?=\s)).{0,38}$/u
        :/(?:\b(?:emit(?:s|ted|ting)?|gave off|gives? off|giving off|sent out|sends? out|produces?|producing)\s+(?:(?:brief|repeated|bright)\s+)?|(?:بيطلع|يطلع|يصدر|بتطلع|تخرج)\s*(?:منه[ا]?\s*)?)$/u;
      return emission.test(relation)&&(signals.get('highVoltage')??[]).some(voltage=>
        voltage.clause===source.clause&&voltage.assertion==='PRESENT'&&Math.abs(voltage.index-source.index)<=40);
    }));
  const cabinExhaust=(signals.get('exhaustEmission')??[]).filter(emission=>
    emission.assertion==='PRESENT'&&(signals.get('inwardFlow')??[]).some(flow=>
      flow.clause===emission.clause&&flow.assertion==='PRESENT'&&nearby(emission,flow)&&
      (signals.get('passengerSpace')??[]).some(space=>
        space.clause===flow.clause&&space.assertion==='PRESENT'&&space.index>flow.index&&space.index-flow.index<=55&&
        /^(?:enter\w*\s+(?:(?:the|our|my|this)\s+)?$|(?:تدخل|بتدخل|تفوت|بتفوت|بتوصل)\s*$)|\b(?:into|inside|in)\s*(?:(?:the|our|my|this)\s+)?$|(?:الي|في|داخل|لجوا|لداخل)\s*$/u
          .test(flow.clause.normalized.slice(flow.index,space.index)))))
    .map(emission=>emission.clause);
  const exposedHighVoltage=(signals.get('exposed')??[]).some(damage=>{
    const corroborated=related(signals,'collision',damage)&&related(signals,'arc',damage,true);
    return (damage.assertion==='PRESENT'||corroborated)&&related(signals,'highVoltage',damage,corroborated)&&
      related(signals,'conductor',damage,corroborated);
  });
  const liveTrafficObstruction=(signals.get('immobilized')??[]).some(immobile=>
    immobile.assertion==='PRESENT'&&related(signals,'liveLane',immobile));
  return {electrical:electricalArcing||flashesFromHighVoltage||exposedHighVoltage||fuseFire,
    tractionBatteryIncident,lossOfBraking:controlLoss('failedDeceleration','brakeControl'),
    lossOfSteering:controlLoss('wheelResponseLoss','steeringControl'),tireBulge,liveTrafficObstruction,cabinExhaust};
}
