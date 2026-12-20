import assert from 'node:assert/strict';
import {test} from 'node:test';
import {prepareKnowledge, AutomotiveKnowledge} from '../src/intelligence/knowledge-retrieval.js';
import {knowledgeRecords} from '../src/intelligence/knowledge-base.js';
import {diagnosticProfiles, knowledgeVersion, reviewedReferences, supplementalRecords} from '../src/intelligence/knowledge-engineering.js';
import {detectHazards} from '../src/intelligence/automotive-safety.js';

const prepare=(observations:string[],fuel?:string)=>prepareKnowledge({language:'en',observations,
  ...(fuel?{vehicle:{make:'Fixture',model:'Fixture',year:2020,fuel}}:{})});
const ids=(observations:string[],fuel?:string)=>prepare(observations,fuel).candidates.map(row=>row.cause.id);

test('parked discharge uses temporal grammar but keeps genuine denial and another car out',()=>{
  assert.equal(ids(['البطارية فاضية بعد ما ضلت السيارة مصفوفة طول الليل.'])[0],'battery-discharge');
  assert(!ids(['ما في تفريغ للبطارية بعد ما تضل السيارة راكنة.']).includes('battery-discharge'));
  assert(!ids(['Another car has a dead battery after parking.']).includes('battery-discharge'));
  assert.equal(ids(['The charging warning appeared while driving.'])[0],'charging-circuit');
});

test('uneven tread and rough-road vibration are distinct from definite cupping or speed vibration',()=>{
  const result=prepare(['The tire tread is uneven. It shakes on rough roads.']);
  assert(result.candidates.some(row=>row.cause.id==='suspension-damping'));
  assert(!result.structuredEvidence.some(row=>row.id==='cupping'));
  assert(!ids(['The tire tread is uneven.']).includes('suspension-damping'));
  assert(!ids(['The tire tread is uneven. No vibration on rough roads.']).includes('suspension-damping'));
  assert(!ids(['Vibration at highway speed.']).includes('suspension-damping'));
});

test('part-level body-electrical observations ask a differential question without naming a cause',async()=>{
  const engine=new AutomotiveKnowledge();
  for(const [message,question] of [
    ['The window cuts out when the door moves.','p4-door-shared'],
    ['تتوقف الماسحات في وسط الزجاج عند إطفاء المفتاح.','p4-wiper-sweep'],
    ['The dashboard says the door is open although it is latched.','p4-door-ajar'],
    ['The screen reboots when my phone connects.','p4-display-reset'],
  ]){
    const out=prepare([message]);
    assert(out.questions.some(row=>row.id===question),message);
    assert.deepEqual(out.candidates,[],message);
    const report=await engine.assess({language:'en',observations:[message]});
    assert.equal(report.status,'INSUFFICIENT_EVIDENCE');
    assert(report.followUpQuestions.length);
  }
});

test('wiper and door hypotheses require corroboration and correct scope',()=>{
  const window='The window cuts out when the door moves.';
  const companion='The door speaker cuts out when the door moves.';
  assert(!ids([window,companion]).includes('door-shared-circuit'));
  assert(!ids([window+' '+companion+' They are not on the same door.']).includes('door-shared-circuit'));
  assert(ids([window+' '+companion+' They are on the same door.']).includes('door-shared-circuit'));
  assert(!ids(['Wipers stop halfway every time.']).includes('wiper-return-control'));
  assert(ids(['Wipers stop halfway after I turn them off. Wipers wipe normally at both speeds.']).includes('wiper-return-control'));
});

test('symptom-only ignition and cabin records do not bypass specialized DTC or fuel gates',()=>{
  const damp='The engine misfires under load after rain.';
  assert(!ids([damp]).includes('ignition-load-pattern'));
  assert(!ids([damp],'DIESEL').includes('ignition-load-pattern'));
  assert(ids([damp],'PETROL').includes('ignition-load-pattern'));
  assert(!ids([damp],'PETROL').includes('ignition-circuit'));
  assert(ids(['Coolant temperature is normal but cabin heat is weak.'],'PETROL').includes('cabin-heat-output'));
  assert(!ids(['Coolant temperature is normal but cabin heat is weak.'],'ELECTRIC').includes('cabin-heat-output'));
});

test('new records have registered, scoped and dated evidence, alternatives and professional follow-up',()=>{
  const all=new Set(knowledgeRecords.map(r=>r.id));
  const catalog=new Map(Object.values(reviewedReferences).map(ref=>[ref.citation.id,ref]));
  assert.equal(all.size,knowledgeRecords.length);
  for(const record of supplementalRecords){
    const profile=diagnosticProfiles[record.id];
    assert.equal(profile.version,knowledgeVersion);
    assert(profile.alternatives.every(id=>all.has(id)));
    assert(profile.professionalInspection.ar&&profile.professionalInspection.en);
    for(const source of record.references){
      const reference=catalog.get(source.id);
      assert(reference?.checkedOn&&reference.locator&&reference.supportedClaim&&reference.applicability);
      if(reference.scope==='vehicle-specific-example')assert.equal(source.scope,'terminology-only');
    }
  }
});

test('suspension evidence does not bypass the tire safety rule and an in-scope model cannot invent a record',async()=>{
  assert(detectHazards('The tire sidewall has a bulge and it vibrates on rough roads.').includes('TYRE_STRUCTURAL_DAMAGE'));
  const knowledge=new AutomotiveKnowledge(async()=>({causeIds:['made-up-part'],questionIds:[],urgency:'EMERGENCY'}));
  const result=await knowledge.assess({language:'en',observations:['The tire tread is uneven. It shakes on rough roads.']});
  assert.equal(result.ranking,'LOCAL_RULES');
  assert.equal(result.urgency,'UNKNOWN');
  assert(result.possibleCauses.some(cause=>cause.id==='suspension-damping'));
});
