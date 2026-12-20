
export type InferenceTask='legacy'|'rank'|'advisory'|'assessment'|'observation';
export type InferenceSample={task:InferenceTask;model:string;elapsedMs:number;requestBytes:number;responseBytes:number;
 status:'completed'|'rejected'|'cancelled';failure?:string;promptTokens?:number;generatedTokens?:number;
 loadMs?:number;generationMs?:number;serviceMs?:number};

type Capacity={busy:boolean;offlineUntil:number;missing:Map<string,number>};
const endpoints=new Map<string,Capacity>();
const cooldownMs=3_000;
const maxBodyBytes=64*1024;
function capacity():Capacity{return {busy:false,offlineUntil:0,missing:new Map()};}

function failure(name:string,message:string){
 const error=new Error(message);
 error.name=name;
 return error;
}

async function limitedText(response:Response, signal:AbortSignal){
 const reader=response.body?.getReader();
 if(!reader)throw failure('InferenceInvalidOutput','Empty Ollama response');
 const decoder=new TextDecoder();
 let bytes=0,text='';
 try{
  for(;;){
   signal.throwIfAborted();
   const {done,value}=await reader.read();
   if(done)break;
   bytes+=value.byteLength;
   if(bytes>maxBodyBytes)throw failure('InferenceInvalidOutput','Ollama response too large');
   text+=decoder.decode(value,{stream:true});
  }
  return {text:text+decoder.decode(),bytes};
 }finally{
  void reader.cancel().catch(()=>undefined);
  reader.releaseLock();
 }
}

type Envelope={done_reason?:unknown;message?:{content?:unknown};prompt_eval_count?:unknown;eval_count?:unknown;
 total_duration?:unknown;eval_duration?:unknown;load_duration?:unknown};
function number(value:unknown, divisor=1){return typeof value==='number'&&Number.isFinite(value)&&value>=0?value/divisor:undefined;}

export function ollamaTransport(endpoint:URL, model:string, options:{isolated?:boolean;onSample?:(sample:InferenceSample)=>void}={}){
 const key=endpoint.origin;
 const current=options.isolated?capacity():endpoints.get(key)??capacity();
 if(!options.isolated)endpoints.set(key,current);
 return async function request(task:InferenceTask,payload:unknown,timeoutMs:number,caller?:AbortSignal):Promise<unknown>{
  const started=performance.now();
  const sample:InferenceSample={task,model,elapsedMs:0,requestBytes:0,responseBytes:0,status:'rejected'};
  let admitted=false;
  const signal=caller?AbortSignal.any([caller,AbortSignal.timeout(timeoutMs)]):AbortSignal.timeout(timeoutMs);
  try {
   caller?.throwIfAborted();
   if(Date.now()<current.offlineUntil||Date.now()<(current.missing.get(model)??0)){
    throw failure('InferenceUnavailable','Local model in availability cooldown');
   }
   if(current.busy)throw failure('InferenceBusy','Local model is serving another request');
   current.busy=admitted=true;
   const body=JSON.stringify(payload);
   sample.requestBytes=Buffer.byteLength(body);
   let response:Response;
   try{
    response=await fetch(endpoint,{method:'POST',redirect:'error',signal,
     headers:{'Content-Type':'application/json'},body});
   }catch(error){
    if(!signal.aborted&&error instanceof TypeError)current.offlineUntil=Date.now()+cooldownMs;
    throw error;
   }
   if(!response.ok){
    if(response.status===404)current.missing.set(model,Date.now()+cooldownMs);
    void response.body?.cancel().catch(()=>undefined);
    if(response.status===429||response.status===503)throw failure('InferenceBusy','Local model is overloaded');
    throw failure('InferenceUnavailable','Local model request failed');
   }
   const {text,bytes}=await limitedText(response,signal);
   sample.responseBytes=bytes;
   signal.throwIfAborted();
   const reply=JSON.parse(text) as Envelope|null;
   if(!reply||typeof reply.message?.content!=='string'||!reply.message.content.trim()||
      reply.message.content.length>9000||reply.done_reason==='length'){
    throw failure('InferenceInvalidOutput','Incomplete Ollama output');
   }
   sample.promptTokens=number(reply.prompt_eval_count);
   sample.generatedTokens=number(reply.eval_count);
   sample.loadMs=number(reply.load_duration,1e6);
   sample.generationMs=number(reply.eval_duration,1e6);
   sample.serviceMs=number(reply.total_duration,1e6);
   const value=JSON.parse(reply.message.content) as unknown;
   sample.status='completed';
   return value;
  }catch(error){
   sample.status=caller?.aborted?'cancelled':'rejected';
   sample.failure=error instanceof Error?error.name:'UnknownError';
   throw error;
  }finally{
   if(admitted)current.busy=false;
   sample.elapsedMs=performance.now()-started;
   options.onSample?.(sample);
  }
 };
}

