import {stat} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {basename,dirname,isAbsolute,join} from 'node:path';
import {evidenceClauses,assertionAt,fabricatedEvidence} from './evidence-language.js';
import {knowledgeRecords} from './knowledge-base.js';
import {reviewedQuestions} from './knowledge-engineering.js';

export type SemanticMatch = {id:string; similarity:number};
export type SemanticLookup = (observations:readonly string[],signal?:AbortSignal)=>Promise<readonly SemanticMatch[]>;
type Embed = (texts:string[])=>Promise<Float32Array[]>;
type Event = {event:string;ms?:number;rssBytes?:number;documents?:number;topIds?:number;modelBytes?:number};
type Report = (event:Event)=>void;

const dimensions=384;
const batchSize=12;
const maxMatches=6;
const maxQueryMs=700;
const passages=knowledgeRecords.filter(record=>record.references.length).flatMap(record=>
  (['en','ar'] as const).map(language=>({
    id:record.id,
    text:'passage: '+[record.name[language],record.explanation[language],
      ...reviewedQuestions(record).slice(0,2).map(question=>question.prompt[language])].join(' '),
  })));

export function semanticQueries(observations:readonly string[]):string[]{
  return evidenceClauses(observations.slice(-2))
    .filter(clause=>!clause.hypothetical&&clause.attribution!=='OTHER_VEHICLE'&&clause.timing!=='HISTORICAL'&&
      !fabricatedEvidence(clause)&&assertionAt(clause,0,clause.normalized.length)==='PRESENT'&&
      clause.normalized.split(/\s+/u).length>=3)
    .slice(-3).map(clause=>'query: '+clause.text.slice(0,450));
}

type Pipeline = (input:string[], options:{pooling:'mean';normalize:true})=>Promise<{data:Float32Array;dims:number[]}>;
type Runtime = {
  env:{allowRemoteModels:boolean;allowLocalModels:boolean;localModelPath:string;useFSCache:boolean};
  pipeline(task:'feature-extraction',model:string,settings:Record<string,unknown>):Promise<Pipeline>;
};

async function openLocalEncoder(modelDir:string,runtimeDir:string,report:Report):Promise<Embed>{
  const weight=await stat(join(modelDir,'onnx','model_quantized.onnx'));
  const runtime=createRequire(join(runtimeDir,'package.json'))('@huggingface/transformers') as Runtime;
  runtime.env.allowRemoteModels=false;
  runtime.env.allowLocalModels=true;
  runtime.env.useFSCache=false;
  runtime.env.localModelPath=dirname(modelDir);
  const pipeline=await runtime.pipeline('feature-extraction',basename(modelDir),{
    local_files_only:true,device:'cpu',dtype:'q8',session_options:{intraOpNumThreads:2,interOpNumThreads:1},
  });
  report({event:'model_loaded',modelBytes:weight.size,rssBytes:process.memoryUsage.rss()});
  return async texts=>{
    const result=await pipeline(texts,{pooling:'mean',normalize:true});
    if(result.dims[0]!==texts.length||result.dims[1]!==dimensions){
      throw new Error('Unexpected local E5 output shape');
    }
    return texts.map((_,i)=>result.data.slice(i*dimensions,(i+1)*dimensions));
  };
}

function cosine(left:Float32Array,right:Float32Array){
  let result=0;
  for(let i=0;i<dimensions;i++)result+=left[i]*right[i];
  return result;
}

type Index = {embed:Embed; rows: {id:string;vector:Float32Array}[]};

async function buildIndex(load:()=>Promise<Embed>):Promise<Index>{
  const embed=await load();
  const rows:Index['rows']=[];
  for(let offset=0;offset<passages.length;offset+=batchSize){
    const part=passages.slice(offset,offset+batchSize);
    const vectors=await embed(part.map(passage=>passage.text));
    rows.push(...part.map((passage,i)=>({id:passage.id,vector:vectors[i]})));
  }
  return {embed,rows};
}

export function localSemanticLookup(env:NodeJS.ProcessEnv=process.env):SemanticLookup|undefined{
  if(env.MOTEXA_INTELLIGENCE_HYBRID!=='1')return;
  const modelDir=env.MOTEXA_E5_MODEL_DIR?.trim(),runtimeDir=env.MOTEXA_E5_RUNTIME_DIR?.trim();
  const trace=env.MOTEXA_E5_TRACE==='1';
  const report:Report=event=>{
    if(trace||event.event==='initialization_failed'||event.event==='inference_failed'){
      console.info('Intelligence E5 '+JSON.stringify(event));
    }
  };
  if(!modelDir||!runtimeDir||!isAbsolute(modelDir)||!isAbsolute(runtimeDir)){
    report({event:'initialization_failed'});
    return;
  }
  const started=performance.now();
  let index:Index|undefined;
  let busy=false;
  void buildIndex(()=>openLocalEncoder(modelDir,runtimeDir,report)).then(value=>{
    index=value;
    report({event:'ready',ms:performance.now()-started,documents:value.rows.length,rssBytes:process.memoryUsage.rss()});
  }).catch(()=>report({event:'initialization_failed',ms:performance.now()-started}));

  return async (observations,signal)=>{
    if(signal?.aborted||!index||busy)return [];
    const queries=semanticQueries(observations);
    if(!queries.length)return [];
    const active=index;
    busy=true;
    const start=performance.now();
    const work=active.embed(queries).then(vectors=>{
      const best=new Map<string,number>();
      for(const row of active.rows){
        const similarity=Math.max(...vectors.map(query=>cosine(query,row.vector)));
        if(Number.isFinite(similarity)&&similarity>(best.get(row.id)??-1))best.set(row.id,similarity);
      }
      const matches=[...best].map(([id,similarity])=>({id,similarity}))
        .sort((a,b)=>b.similarity-a.similarity||a.id.localeCompare(b.id)).slice(0,maxMatches);
      report({event:'search',ms:performance.now()-start,topIds:matches.length,rssBytes:process.memoryUsage.rss()});
      return matches;
    }).catch(()=>{
      report({event:'inference_failed',ms:performance.now()-start});
      return [];
    }).finally(()=>{busy=false;});
    let timer:ReturnType<typeof setTimeout>|undefined;
    try{
      const result=await Promise.race([work,new Promise<SemanticMatch[]>(resolve=>{
        timer=setTimeout(()=>{
          report({event:'timeout',ms:performance.now()-start});
          resolve([]);
        },maxQueryMs);
      })]);
      return signal?.aborted?[]:result;
    }finally{clearTimeout(timer);}
  };
}

