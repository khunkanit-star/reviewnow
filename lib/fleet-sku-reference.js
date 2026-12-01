import { detectFleetSerialColumn } from './fleet-import';
const normalize=value=>String(value??'').trim().toLowerCase().replace(/\s+/g,' ');
const header=value=>normalize(value).replace(/[_\-./#]+/g,' ').replace(/\s+/g,' ').trim();

export function fleetSkuReferenceMatches(devices, fleet, reference) {
 const columns=fleet?.columns||[],rows=fleet?.rows||[];
 const selectedSerial=detectFleetSerialColumn(fleet),serialColumns=selectedSerial==null?[]:[{i:selectedSerial}];
 const skuColumns=columns.map((name,i)=>({i,name:header(name)})).filter(c=>['product number','product no','product','sku','product sku'].includes(c.name));
 const ageColumns=columns.map((name,i)=>({i,name:header(name)})).filter(c=>['years in use','years in service'].includes(c.name));
 const pageColumns=columns.map((name,i)=>({i,name:header(name)})).filter(c=>['pages total ltd','total pages ltd','pages lifetime'].includes(c.name));
 const siteColumns=columns.map((name,i)=>({i,name:header(name)})).filter(c=>['sitenamen','site name','site','location'].includes(c.name));
 const buildingColumns=columns.map((name,i)=>({i,name:header(name)})).filter(c=>['buildingnamen','building name','building'].includes(c.name));
 let reason=!fleet?'No Existing Fleet uploaded':serialColumns.length!==1||skuColumns.length!==1?'Check Existing Fleet serial and SKU headings':null;
 const skuBySerial=new Map(),referenceBySku=new Map(),detailsBySerial=new Map(),engineConflicts=new Set();
 for(const entry of reference||[])if(entry.productNumber){
  const key=normalize(entry.productNumber),previous=referenceBySku.get(key);
  if(previous&&String(previous.engineLife??'').replace(/[,\s]/g,'')!==String(entry.engineLife??'').replace(/[,\s]/g,''))engineConflicts.add(key);
  referenceBySku.set(key,entry);
 }
 if(serialColumns.length===1)for(const row of rows){
  const serial=normalize(row[serialColumns[0].i]);if(!serial)continue;
  if(!detailsBySerial.has(serial))detailsBySerial.set(serial,{yearsInUse:'',pagesTotalLtd:'',site:'',building:'',conflicts:new Set()});
  const details=detailsBySerial.get(serial);
  for(const [field,matches] of [['yearsInUse',ageColumns],['pagesTotalLtd',pageColumns],['site',siteColumns],['building',buildingColumns]]){
   if(matches.length!==1||details.conflicts.has(field))continue;
   const value=String(row[matches[0].i]??'').trim();if(!value)continue;
   if(details[field]&&details[field]!==value){details[field]='';details.conflicts.add(field);}else details[field]=value;
  }
 }
 if(!reason)for(const row of rows){
  const serial=normalize(row[serialColumns[0].i]),sku=String(row[skuColumns[0].i]??'').trim();
  if(!serial||!sku)continue;
  if(!skuBySerial.has(serial))skuBySerial.set(serial,sku);
  else if(normalize(skuBySerial.get(serial))!==normalize(sku))skuBySerial.set(serial,null);
 }
 return devices.map(device=>{
  const serial=normalize(device.serial);
  const details=detailsBySerial.get(serial),metadata={yearsInUse:details?.yearsInUse||'',pagesTotalLtd:details?.pagesTotalLtd||'',fleetSite:details?.site||'',fleetBuilding:details?.building||''};
  if(reason)return {...metadata,sku:'',rmpv:null,matchedBy:reason};
  if(!skuBySerial.has(serial))return {...metadata,sku:'',rmpv:null,matchedBy:'No fleet serial or SKU match'};
  const sku=skuBySerial.get(serial);
  if(sku===null)return {...metadata,sku:'',rmpv:null,matchedBy:'Conflicting fleet SKUs'};
  const entry=referenceBySku.get(normalize(sku));
  const engineLife=engineConflicts.has(normalize(sku))?'':entry?.engineLife??'';
  if(!entry||!Number.isFinite(entry.rmpv)||entry.rmpv<=0)return {...metadata,sku,engineLife,rmpv:null,matchedBy:'SKU not in RMPV reference'};
  return {...metadata,sku,engineLife,rmpv:entry.rmpv,matchedBy:'Fleet serial → SKU'};
 });
}
