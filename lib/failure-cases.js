import {caseMonth} from './case-trend';
const norm=value=>String(value??'').trim().toLowerCase().replace(/[_\-./#]+/g,' ').replace(/\s+/g,' ');
const clean=value=>String(value??'').trim();
const afterSecondLastSlash=value=>{const text=clean(value),last=text.lastIndexOf('/'),second=last<0?-1:text.lastIndexOf('/',last-1);return second<0?null:text.slice(second+1);};
export function failureDescription(date,title,notes){const raw=clean(date);let match=raw.match(/^(\d{4})-(\d{2})-(\d{2})/),day,month,year;if(match)[,year,month,day]=match;else{match=raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);if(match)[,day,month,year]=match;}const formatted=match?`${String(day).padStart(2,'0')}/${String(month).padStart(2,'0')}/${String(year).slice(-2)}`:raw;return `${formatted}: ${afterSecondLastSlash(title)??'Case title unavailable'} --> ${afterSecondLastSlash(notes)??'No Resulte'}`;}
export function extractFailureCases(extracts){
 const cases=new Map();let unusableFiles=0,invalidRows=0;
 for(const {data={}} of extracts){
  const columns=data.columns||[],find=names=>{for(const name of names){const found=columns.map((column,i)=>norm(column)===name?i:-1).filter(i=>i>=0);if(found.length===1)return found[0]}return null};
  const id=find(['case id','case number','case no']),serial=find(['serial number','planning sn','serial no','serial']),date=find(['case closed date','case closure date']),flag=find(['td in pm bf flag cal']),model=find(['product description','printer model','model']),site=find(['osa site','site name','site','work order city']),title=find(['case title']),notes=find(['wo resolution notes']);
  if([id,serial,date,flag].some(index=>index==null)){unusableFiles++;continue;}
  for(const row of data.rows||[]){if(clean(row[flag]).toUpperCase()!=='BF')continue;const caseId=clean(row[id]),serialNumber=clean(row[serial]),closedDate=clean(row[date]),period=caseMonth(closedDate);if(!caseId||!serialNumber||!period){invalidRows++;continue;}const key=caseId.toLowerCase(),serialKey=serialNumber.toLowerCase(),text=failureDescription(closedDate,title==null?'':row[title],notes==null?'':row[notes]);
   if(!cases.has(key))cases.set(key,{caseId,serial:serialNumber,serialKey,period,closedDate,model:model==null?'':clean(row[model]),site:site==null?'':clean(row[site]),descriptions:new Set(),conflict:false});
   const item=cases.get(key);if(item.serialKey!==serialKey||item.period!==period)item.conflict=true;if(text)item.descriptions.add(text);
  }
 }
 let conflictingCases=0;const records=[];for(const item of cases.values()){if(item.conflict){conflictingCases++;continue;}records.push({caseId:item.caseId,serial:item.serial,period:item.period,closedDate:item.closedDate,model:item.model,site:item.site,descriptions:[...item.descriptions]});}
 return {records,unusableFiles,invalidRows,conflictingCases};
}
export function rankFailureCases(records,from,to){
 if(!from||!to||from>to)return [];
 const groups=new Map();for(const item of records||[]){if(item.period<from||item.period>to)continue;const key=clean(item.serial).toLowerCase();if(!groups.has(key))groups.set(key,{serial:item.serial,cases:[]});groups.get(key).cases.push(item);}
 return [...groups.values()].sort((a,b)=>b.cases.length-a.cases.length||a.serial.localeCompare(b.serial)).slice(0,5).map(row=>({...row,cases:row.cases.sort((a,b)=>b.period.localeCompare(a.period)||b.closedDate.localeCompare(a.closedDate)||a.caseId.localeCompare(b.caseId))}));
}
