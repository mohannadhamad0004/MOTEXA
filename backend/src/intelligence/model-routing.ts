
export type InferenceMode='rules'|'full'|'selective';

type Reason='DISABLED'|'NO_EVIDENCE'|'BUSY'|'FULL_COMPARISON'|'COMPETING_HYPOTHESES'|
 'DISCRIMINATIVE_TIE'|'AMBIGUOUS_LINKED_ANSWER'|'CLEAR_DIFFERENTIAL'|'DISTINCT_ADVISORY_TOPICS'|'REVIEWED_ANSWER_SUFFICIENT';
export type RoutingDecision={path:'RULES'|'MODEL_ASSISTED'|'ABSTAIN_OR_INSPECT';reason:Reason};

export function inferenceMode(value:string|undefined):InferenceMode{
 return value==='rules'||value==='selective'||value==='full'?value:'rules';
}

export function diagnosticRouting(input:{mode:InferenceMode;modelAvailable:boolean;workerFree:boolean;
  candidates:number;competing:boolean;questionTie:boolean;linkedAmbiguity:boolean}):RoutingDecision{
 if(!input.candidates)return {path:'ABSTAIN_OR_INSPECT',reason:'NO_EVIDENCE'};
 if(input.mode==='rules'||!input.modelAvailable)return {path:'RULES',reason:'DISABLED'};
 if(!input.workerFree)return {path:'RULES',reason:'BUSY'};
 if(input.mode==='full')return {path:'MODEL_ASSISTED',reason:'FULL_COMPARISON'};
 if(input.competing)return {path:'MODEL_ASSISTED',reason:'COMPETING_HYPOTHESES'};
 if(input.questionTie)return {path:'MODEL_ASSISTED',reason:'DISCRIMINATIVE_TIE'};
 if(input.linkedAmbiguity)return {path:'MODEL_ASSISTED',reason:'AMBIGUOUS_LINKED_ANSWER'};
 return {path:'RULES',reason:'CLEAR_DIFFERENTIAL'};
}

export function advisoryRouting(mode:InferenceMode,modelAllowed:boolean,topics:number):RoutingDecision{
 if(!topics)return {path:'ABSTAIN_OR_INSPECT',reason:'NO_EVIDENCE'};
 if(mode==='rules')return {path:'RULES',reason:'DISABLED'};
 if(!modelAllowed)return {path:'RULES',reason:'BUSY'};
 if(mode==='full')return {path:'MODEL_ASSISTED',reason:'FULL_COMPARISON'};
 return topics>1?{path:'MODEL_ASSISTED',reason:'DISTINCT_ADVISORY_TOPICS'}:
  {path:'RULES',reason:'REVIEWED_ANSWER_SUFFICIENT'};
}

