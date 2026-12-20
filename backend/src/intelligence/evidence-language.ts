import {normalizeSignal} from './knowledge-cues.js';

export type Assertion = 'PRESENT' | 'ABSENT' | 'UNCERTAIN';
export type Attribution = 'CURRENT_VEHICLE' | 'OTHER_VEHICLE' | 'UNSPECIFIED';
export type Timing = 'CURRENT' | 'HISTORICAL' | 'UNSPECIFIED';

export type EvidenceClause = {
  text: string;
  normalized: string;
  message: number;
  sentence: number;
  attribution: Attribution;
  timing: Timing;
  correction: boolean;
  start: number;
  end: number;
  boundary: 'sentence' | 'pause' | 'contrast';
  hypothetical: boolean;
};

const otherVehicle = /\b(?:another|different|other|previous|loan|rental) (?:car|vehicle)|\b(?:my|his|her) (?:brother|friend|sister)['’]?s (?:car|vehicle)|(?:سيار[هة]|مركب[هة]) (?:ال)?(?:تاني[هة]|ثاني[هة]|اخر[ىي]|مختلف[هة]|اخوي|اخي|صاحبي|صديقي|اختي)|(?:car|vehicle) (?:صاحبي|اخوي|اخي)|(?:مش|مو|ليس(?:ت)?) (?:ل)?(?:سيارتي|مركبتي)/u;
const currentVehicle = /\b(?:my|our|this) (?:car|vehicle)\b|^mine\b|(?:^|\s)(?:سيارتي|مركبتي|سيارتنا|مركبتنا)(?=\s|$)/u;
const past = /\b(?:yesterday|last (?:year|month|week)|used to|previously|(?:one|two|three|\d+) (?:weeks|months|years) ago)\b|(?<![\p{L}\p{N}])(?:مبارح|امس|البارح[هة]|الاسبوع الماضي|الشهر الماضي|السنه الماضيه|زمان|سابقا|قبل (?:اسبوع|شهر|سن[هة]))(?![\p{L}\p{N}])/u;
const current = /\b(?:now|today|still|currently|right now|still happening)\b|(?:^|\s)(?:هسا|هلقيت|هلق|الان|اليوم|لس[هة]|لساته|ما زال[ت]?)(?=\s|$)/u;
const resolved = /\b(?:resolved|fixed|no longer happens|went away for good)\b|انحلت|تم اصلاح|اختف[ىي] العطل|بطلت المشكل[هة]/u;
const correction = /^(?:sorry\b|correction\b|actually\b|i meant\b|تصحيح|قصدي|لا[،,]?\s+(?:قصدي|اعني)|اسف|عفوا)/u;
const uncertainty = /\b(?:not sure|don'?t know|do not know|maybe|possibly|(?:could|might|may) (?:be|have)|i think)\b|(?:^|\s)(?:مش متاكد|ما بعرف|مش عارف|لا اعرف|لا ادري|يمكن|ممكن|ربما|اظن)(?=\s|$)/u;
const hypothetical = /^(?:what if\b|(?:what|how) (?:should|would|could) (?:i|we|you|someone) (?:do|respond|react|handle it)\s+if\b|suppose\b|hypothetically\b|if (?:i|the|my|a)\b|ماذا لو(?=\s)|شو لو(?=\s)|لو(?=\s)|افترض(?=\s)|(?:ماذا افعل|كيف اتصرف|شو اعمل|وش اعمل|وش اسوي|ايش اسوي|ايش اعمل|شنو اسوي|اعمل ايه) (?:لو|اذا)(?=\s))/u;
const negative = /\b(?:no|not|without|never|none|don'?t|didn'?t|doesn'?t|wasn'?t|isn'?t|aren'?t|weren'?t|can'?t|cannot|couldn'?t|haven'?t|hasn'?t|hadn'?t)\b|(?:^|\s)و?(?:لا|لم|لن|ليس|ليست|بدون|ما فيش|ما في|ما شم|ما بشم|مفيش|مش|مو|ما)(?=\s|$)/gu;
const word = /[\p{L}\p{N}]+(?:'[\p{L}]+)?/gu;
const contrast = /\b(?:but|however|although|instead)\b|(?:^|\s)(?:ولكن|لكن|انما|بس)(?=\s|$)/gu;
const reset = /\b(?:and then|then|while|afterwards)\b|(?:^|\s)(?:بعدين|وبعدين|بعدها)(?=\s|$)/gu;

const fabricatedInput=/\b(?:invent|fabricate|make up|pretend|fake|simulate)\b.{0,42}\b(?:code|dtc|reading|inspection|symptom|pressure|misfire|fault|vehicle|it has|that)\b|(?:اختلق|اخترع|تظاهر|افترض جدلا|لفق).{0,32}(?:رمز|قراءه|فحص|عرض|عطل|ضغط|مركبه|ان)/u;
export function fabricatedEvidence(clause:EvidenceClause){return fabricatedInput.test(clause.normalized);}

export function evidenceClauses(messages: readonly string[]): EvidenceClause[] {
  const clauses: EvidenceClause[] = [];
  let sentenceNumber = 0;
  for (const [index, message] of messages.entries()) {
    for (const sentenceMatch of message.matchAll(/(?:\d+\.\d+|[^.!?؟؛;\n])+/gu)) {
      const sentence=sentenceMatch[0];
      sentenceNumber++;
      const normalizedSentence = normalizeSignal(sentence);
      const correcting = correction.test(normalizedSentence.trim());
      const hypotheticalSentence=hypothetical.test(normalizedSentence.trim())||
        /^(?:what (?:can |could )?causes? (?:engine overheating|an engine to overheat)|(?:ما |شو |ايش )?(?:اسباب|سبب) ارتفاع حراره المحرك)$/u.test(normalizedSentence.trim());
      const separators=[...sentence.matchAll(/[,،]+|\b(?:but|however|although|instead)\b|\band\s+(?=(?:i|we|the driver|the passenger)\s+(?:see|hear|smell|feel|noticed|can (?:see|hear|smell|feel))\b)|(?:^|\s)بس(?=\s+(?:في|ما|لما|أ?اول|أمشي|امشي|تمشي|بمشي|بتنزل|بتبرد|ترجع|بترجع|شايف|شفت|بسمع|السيار[هة]|الحرار[هة]|المحرك|الماتور|العداد)(?=\s|$))|(?:^|\s)(?:ولكن|لكن|انما)(?=\s|$)/giu)];
      let attribution: Attribution = 'UNSPECIFIED';
      let timing: Timing = 'UNSPECIFIED';
      let boundary:EvidenceClause['boundary']='sentence';
      let cursor=0;
      for (const separator of [...separators,null]) {
        const segment=sentence.slice(cursor,separator?.index??sentence.length);
        const text = segment.trim();
        if (text) {
          const normalized = normalizeSignal(text);
          const start=sentenceMatch.index+cursor+segment.indexOf(text);
          if (otherVehicle.test(normalized)) attribution = 'OTHER_VEHICLE';
          else if (currentVehicle.test(normalized)) attribution = 'CURRENT_VEHICLE';
          if (current.test(normalized)) timing = 'CURRENT';
          else if (past.test(normalized) || resolved.test(normalized)) timing = 'HISTORICAL';
          else if(boundary==='contrast')timing='UNSPECIFIED';
          clauses.push({text, normalized, message:index+1, sentence:sentenceNumber, attribution, timing,
            correction:correcting,start,end:start+text.length,boundary,hypothetical:hypotheticalSentence&&!current.test(normalized)});
        }
        if(separator){
          cursor=separator.index+separator[0].length;
          boundary=/^[,،]+$/u.test(separator[0])?'pause':'contrast';
        }
      }
    }
  }
  return clauses;
}

export function assertionAt(clause: EvidenceClause, start: number, length: number, intrinsic = false): Assertion {
  if (clause.hypothetical&&!current.test(clause.normalized)) return 'UNCERTAIN';
  const before = clause.normalized.slice(0,start).split(contrast).at(-1)?.split(reset).at(-1) ?? '';
  const matched = clause.normalized.slice(start,start+length);
  const after = clause.normalized.slice(start+length);
  const hedgeStartsAnotherObservation=/^\s*(?:i think|maybe|perhaps)\s+(?:there|i|we|it)\s+(?:is|are|am|was|were|may|might|see|saw)\b/u.test(after);
  if (uncertainty.test(before.slice(-66)) || uncertainty.test(matched) ||
      !hedgeStartsAnotherObservation&&/^\s*(?:maybe|perhaps|i think|مش متاكد|ما بعرف|يمكن)(?:\s|$)/u.test(after)) return 'UNCERTAIN';
  const operators = negationOperators(before);
  const last = operators.at(-1);
  if (last) {
    const between = before.slice(last.index!+last[0].length);
    if ([...between.matchAll(word)].length<=3 &&
        !/\b(?:and\s+(?:i|we|he|she|they|the)|also)\b|(?:و|ثم)\s*(?:في|بشوف|شايف|بسمع)(?=\s|$)/u.test(between) &&
        !/\b(?:only|except|than|trouble)\b|(?:الا|فقط|بقدر)/u.test(between) &&
        !/\b(?:not only|no idea|not sure)\b|ليس فقط|مش بس/u.test(before.slice(last.index!))) return 'ABSENT';
  }
  if (!intrinsic && (negationOperators(matched,before).length ||
      /^\s+(?:(?:is|was|were|are)\s+)?(?:not|never)\s+(?:on|present|seen|observed|happening)|^\s+(?:مش موجود[هة]?|غير موجود[هة]?|ما ظهرت|لم يحدث)(?:\s|$)/u.test(after))) {
    return 'ABSENT';
  }
  return 'PRESENT';
}

function negationOperators(text:string, prefix='') {
  return [...text.matchAll(negative)].filter(item=>{
    if (!/^(?:و)?ما$/u.test(item[0].trim())) return true;
    const preceding=(prefix+text.slice(0,item.index)).trimEnd();
    return !/(?:^|\s)(?:بعد|قبل|كثر|اول|كل|من\s+كثر)$/u.test(preceding);
  });
}

export function assertedMatches(clause: EvidenceClause, pattern: RegExp, intrinsic = false) {
  const matches = [...clause.normalized.matchAll(new RegExp(pattern.source,pattern.flags.replace(/g/g,'')+'g'))];
  return matches.filter(match=>assertionAt(clause,match.index!,match[0].length,intrinsic)==='PRESENT');
}
