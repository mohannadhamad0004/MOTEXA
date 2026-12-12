import type {Prisma} from '../generated/prisma/client.js';

type Tx=Prisma.TransactionClient;
export async function supportsWorkshopRepair(tx:Tx) {
 const [row]=await tx.$queryRaw<{supported:boolean}[]>`SELECT to_regclass('"WorkshopRepair"') IS NOT NULL AS supported`;
 return row?.supported===true;
}
const moves={
 PROPOSE:['MECHANIC','DIAGNOSING','AWAITING_APPROVAL'],
 APPROVE:['CUSTOMER','AWAITING_APPROVAL','APPROVED'],
 REJECT:['CUSTOMER','AWAITING_APPROVAL','REJECTED'],
 START_REPAIR:['MECHANIC','APPROVED','REPAIRING'],
 PROGRESS:['MECHANIC','REPAIRING','REPAIRING'],
 FINISH:['MECHANIC','REPAIRING','AWAITING_COMPLETION'],
 CONFIRM:['CUSTOMER','AWAITING_COMPLETION','COMPLETED'],
} as const;
export function nextWorkshopStage(action:string,role:string,stage:string){
 if(!Object.hasOwn(moves,action))return null;
 const [allowed,from,to]=moves[action as keyof typeof moves];
 return role===allowed&&stage===from?to:null;
}
