import type {KnowledgeRecord} from './knowledge-base.js';
import type {StructuredEvidence} from './structured-evidence.js';

const neighbors:Readonly<Record<string,readonly string[]>>={
  throttleStumble:['loadStumble','ignitionFault','fuelStarve'],
  loadStumble:['throttleStumble','powerLoss'],
  powerLoss:['fuelStarve','drivelineSlip','boostNoise','throttleStumble'],
  coldRoughRunning:['roughIdle','extendedCrank','dieselColdSmoke'],
  roughIdle:['coldRoughRunning','ignitionFault'],
  shiftJolt:['takeoffShudder','reverseEngagement','delayedGear','drivelineSlip'],
  delayedGear:['shiftJolt','reverseEngagement'],
  turnClick:['turningAxleClick','stationaryClick','steeringOffCenter'],
  turningAxleClick:['turnClick','stationaryClick'],
  risesWithAc:['trafficHeat','fallsWithMotion','overheating'],
  trafficHeat:['risesWithAc','fallsWithMotion'],
  visibleWetness:['coolantLoss','oilResidue','fluidLeak'],
  lightsDim:['lowVoltageFlicker','chargingWarning','accessoryReset'],
  accessoryReset:['moduleCommunication','lightsDim','lowVoltageFlicker'],
  plugStops:['chargeDerate','evAcChargeFailure','evDcChargeFailure'],
  chargeDerate:['plugStops','evAcChargeFailure','evDcChargeFailure'],
  rangeDown:['coldClimate','thermalWarning','chargeDerate'],
  thermalWarning:['rangeDown','overheating','chargeDerate'],
  brakeLowSpeedNoise:['brakeVibration','singleWheelHeat','steeringPull'],
};

// This index expands the search vocabulary only. A neighbor never becomes an
// observed symptom, an established fault, or a safety finding.
export function conceptIndex(records:readonly KnowledgeRecord[]) {
  const index=new Map<string,Set<KnowledgeRecord>>();
  for(const record of records)for(const cue of Object.keys(record.cues)){
    const group=index.get(cue)??new Set<KnowledgeRecord>();
    group.add(record);
    index.set(cue,group);
  }
  return (evidence:readonly StructuredEvidence[],latestTurn:number)=>{
    const blocked=new Set(evidence.filter(item=>item.assertion==='ABSENT').map(item=>item.id));
    const matching=new Map<KnowledgeRecord,number>();
    const seen=new Set<string>();
    for(const item of [...evidence].reverse()){
      if(item.kind!=='SYMPTOM'||item.assertion==='ABSENT'||item.attribution==='OTHER_VEHICLE'||
        item.timing==='HISTORICAL'||blocked.has(item.id)||seen.has(item.id))continue;
      seen.add(item.id);
      const age=item.observation===latestTurn?1:0.5;
      const certainty=item.assertion==='PRESENT'?1:0.6;
      for(const [id,similarity] of [[item.id,1] as const,...(neighbors[item.id]??[]).map(id=>[id,0.24] as const)]){
        const hits=index.get(id);
        if(!hits?.size||blocked.has(id))continue;
        const weight=age*certainty*similarity/Math.sqrt(hits.size);
        for(const record of hits)matching.set(record,(matching.get(record)??0)+weight);
      }
    }
    return [...matching].filter(([,weight])=>weight>=0.18)
      .sort(([a,x],[b,y])=>y-x||a.id.localeCompare(b.id)).slice(0,10).map(([record])=>record);
  };
}
