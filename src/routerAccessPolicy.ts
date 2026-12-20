import type {Capability} from './types';

export type RouterPlan='basic'|'advanced'|'pro';
export type FeatureAccessState='locked'|'unsupported'|'not_verified'|'setup_required'|'authorization_required'|'available';
const rank:Record<RouterPlan,number>={basic:0,advanced:1,pro:2};
const minimumPlan:Record<string,RouterPlan>={
 status:'basic',router_status:'basic',clients:'basic',connected_devices:'basic',
 counters:'advanced',traffic_counters:'advanced',dns:'advanced',dns_insights:'advanced',
 controls:'advanced',device_restrictions:'advanced',pcap:'pro',packet_capture:'pro'
};
const writeFeatures=new Set(['controls','device_restrictions']);
export function assessFeatureAccess(plan:RouterPlan,capability:Capability,ownerAuthorized=false):{state:FeatureAccessState;label:string;minimumPlan:RouterPlan}{
 const minimum=minimumPlan[capability.id]??(capability.level==='basic'?'basic':capability.level==='advanced'?'advanced':'pro');
 if(rank[plan]<rank[minimum])return{state:'locked',label:'Locked — '+minimum.toUpperCase()+' plan',minimumPlan:minimum};
 if(capability.state==='unsupported')return{state:'unsupported',label:'Unsupported by this adapter',minimumPlan:minimum};
 if(capability.state==='unknown')return{state:'not_verified',label:'Not verified on this router',minimumPlan:minimum};
 if(capability.state==='requires_setup')return{state:'setup_required',label:'Router setup required',minimumPlan:minimum};
 if(writeFeatures.has(capability.id)&&!ownerAuthorized)return{state:'authorization_required',label:'Owner authorization required',minimumPlan:minimum};
 return{state:'available',label:'Available',minimumPlan:minimum};
}
