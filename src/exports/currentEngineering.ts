import type {BuildingModelV2} from '../buildingModel.ts';
import {architectureBasis} from '../engineering/structure.ts';
import {servicesBasis} from '../engineering/services.ts';

// Preserve the difference between missing and stale records for report notices.
export function currentEngineering(model:BuildingModelV2,id:string){
 const frame=model.engineering?.structures.find(r=>r.input.designId===id);
 const sizing=model.engineering?.services.find(r=>r.input.designId===id);
 const structure=frame&&frame.basis===architectureBasis(model,id)?frame:undefined;
 const services=sizing&&sizing.basis===servicesBasis(model,id)?sizing:undefined;
 return {structure,services,staleFrame:!!frame&&!structure,staleServices:!!sizing&&!services};
}
