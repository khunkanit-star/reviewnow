const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function refreshDate(value) {
 const text=String(value||'').trim();if(!text)return {key:'',label:'Not available'};
 let match=text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:T.*)?$/),year,month,day;
 if(match){[,year,month,day]=match;}else{match=text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);if(match)[,day,month,year]=match;else{match=text.match(/^(\d{1,2})[ -]([A-Za-z]{3})[ -](\d{2}|\d{4})$/);if(match){day=match[1];month=months.findIndex(m=>m.toLowerCase()===match[2].toLowerCase())+1;year=match[3].length===2?2000+Number(match[3]):match[3];}}}
 if(match){year=Number(year);month=Number(month);day=Number(day);const d=new Date(Date.UTC(year,month-1,day));if(d.getUTCFullYear()===year&&d.getUTCMonth()===month-1&&d.getUTCDate()===day)return {key:`${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`,label:`${String(day).padStart(2,'0')}-${months[month-1]}-${String(year).slice(-2)}`};}
 return {key:`~${text.toLowerCase()}`,label:text};
}
export function summarizeDevices(devices,view='model') {
 const dates=new Map(),groups=new Map(),seen=new Set();
 for(const device of devices) {
  const serial=String(device.serial||'').trim().toLowerCase();if(!serial||seen.has(serial))continue;seen.add(serial);
  const model=String(device.model||'').trim()||'Not available',sku=String(device.fleetSku||device.productNumber||device.referenceProductNumber||'').trim()||'Not available',date=refreshDate(device.contractEnd);
  const location=String(device.building||'').trim()||'Not available';
  dates.set(date.key,date.label);const key=JSON.stringify([view==='location'?location.toLowerCase():'',model.toLowerCase(),sku.toLowerCase()]);
  if(!groups.has(key))groups.set(key,{location,model,sku,counts:{},total:0});const row=groups.get(key);row.counts[date.key]=(row.counts[date.key]||0)+1;row.total++;
 }
 const columns=[...dates].map(([key,label])=>({key,label})).sort((a,b)=>a.key===''?1:b.key===''?-1:a.key.localeCompare(b.key));
 const rows=[...groups.values()].sort((a,b)=>(view==='location'?a.location.localeCompare(b.location):0)||a.model.localeCompare(b.model)||a.sku.localeCompare(b.sku));
 const totals={};for(const row of rows)for(const [key,count] of Object.entries(row.counts))totals[key]=(totals[key]||0)+count;
 return {columns,rows,totals,total:seen.size};
}
