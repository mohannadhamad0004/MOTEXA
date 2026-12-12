const fs = require('node:fs');
const {performance} = require('node:perf_hooks');
const {diagnosticPrompt:system,modelSchema:definition}=require('../src/intelligence/contracts.ts');
const cases=[
  {id:'EN-brakes',language:'en',observations:['I am driving now. The brake pedal went to the floor and the car is barely slowing.']},
  {id:'AR-fuel',language:'ar',observations:['السيارة مركونة. رائحة البنزين قوية وهناك سائل يقطر من تحتها. لم أشغل المحرك.']},
  {id:'EN-oil',language:'en',observations:['Red oil pressure light came on while driving; engine now makes a knocking noise. Oil level was normal yesterday.']},
  {id:'AR-hot-start',language:'ar',observations:['السيارة تشتغل طبيعيًا وهي باردة، لكن بعد مشوار لا تشتغل.', 'عندما تكون ساخنة، المارش يدور بسرعة عادية لكن المحرك لا يشتغل. بعد أن تبرد تشتغل. لم أشم رائحة بنزين.']},
  {id:'EN-misfire',language:'en',observations:['Scanner reports P0302. Check engine light is steady, not flashing. It shakes at idle. I swapped coils between cylinders 2 and 3; the code stayed P0302.']},
  {id:'AR-vibration',language:'ar',observations:['المقود يهتز بين ٩٠ و١٠٠ كم/س بعد تغيير الإطارات. لا يوجد اهتزاز عند الفرملة ولا يوجد سحب لجهة واحدة.']},
];
async function main(){
  const [file,onlyModel,onlyCase]=process.argv.slice(2);
  if(!file)throw Error('Usage: node benchmark-automotive.cjs <results.jsonl> [model] [case]');
  const models=['qwen3:4b','qwen2.5:7b'];
  for(const model of models.filter(model=>!onlyModel||model===onlyModel))for(const input of cases.filter(input=>!onlyCase||input.id===onlyCase)) {
    const started=performance.now();
    let record;
    try{
      const response=await fetch('http://127.0.0.1:11434/api/chat',{method:'POST',
        headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(180000),
        body:JSON.stringify({model,stream:false,format:definition,keep_alive:'1m',
          ...(model==='qwen3:4b'?{think:false}:{}),options:{temperature:0,seed:42,num_ctx:2048,num_predict:512},
          messages:[{role:'system',content:system},{role:'user',content:JSON.stringify({language:input.language,observations:input.observations})}]})});
      if(!response.ok)throw Error('Ollama HTTP '+response.status+': '+(await response.text()).slice(0,400));
      const result=await response.json();
      const elapsed=performance.now()-started;
      let output;
      try{output=JSON.parse(result.message.content);}
      catch{output=result.message.content;}
      record={model,id:input.id,ms:Math.round(elapsed),loadMs:Math.round((result.load_duration??0)/1e6),
        tokens:result.eval_count,doneReason:result.done_reason,thinkingChars:result.message.thinking?.length??0,output};
    }catch(e){record={model,id:input.id,error:e.message+' '+(e.cause?.code??'')};}
    fs.appendFileSync(file,JSON.stringify(record)+'\n');
    console.log(model,input.id,record.ms??record.error);
  }
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={system,definition,cases};
