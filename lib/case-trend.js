const normalize=value=>String(value??'').trim().toLowerCase().replace(/[_\-]+/g,' ').replace(/\s+/g,' ');
export function caseMonth(value) {
 const raw=String(value??'').trim();let m=raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/),y,month,day;
 if(m)[,y,month,day]=m;else{m=raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:\s.*)?$/);if(!m)return null;[,day,month,y]=m;}
 y=Number(y);month=Number(month);day=Number(day);const d=new Date(Date.UTC(y,month-1,day));
 return d.getUTCFullYear()===y&&d.getUTCMonth()===month-1&&d.getUTCDate()===day?`${y}-${String(month).padStart(2,'0')}`:null;
}
export function summarizeClosedCases(data) {
 const ids=[],dates=[],flags=[];(data?.columns||[]).forEach((name,i)=>{const key=normalize(name);if(['case id','case number','case no'].includes(key))ids.push(i);if(['case closed date','case closure date'].includes(key))dates.push(i);if(key==='td in pm bf flag cal')flags.push(i)});
 if(ids.length!==1||dates.length!==1||flags.length!==1)return {months:[],missingColumns:true,invalidRows:0,conflictingCases:0,unclassifiedRows:0};
 const cases=new Map();let invalidRows=0,conflictingCases=0,unclassifiedRows=0;
 for(const row of data.rows||[]){const id=String(row[ids[0]]??'').trim().toLowerCase(),month=caseMonth(row[dates[0]]),flag=String(row[flags[0]]??'').trim().toUpperCase();if(!id||!month){invalidRows++;continue;}if(!['BF','PM'].includes(flag)){unclassifiedRows++;continue;}const key=JSON.stringify([id,flag]);if(!cases.has(key))cases.set(key,{month,flag});else if(cases.get(key).month!==month)cases.get(key).month=null;}
 const counts=new Map();for(const item of cases.values())if(item.month==null)conflictingCases++;else{if(!counts.has(item.month))counts.set(item.month,{bf:0,pm:0});counts.get(item.month)[item.flag.toLowerCase()]++;}
 return {months:[...counts].sort(([a],[b])=>a.localeCompare(b)).map(([period,count])=>({period,...count})),missingColumns:false,invalidRows,conflictingCases,unclassifiedRows};
}
function responseResult(value) {
 const text=String(value??'').trim().toLowerCase();
 if(['met','yes','true'].includes(text))return 'met';
 if(['not met','no','false'].includes(text))return 'not met';
 if(!/^(?:\d+(?:\.\d+)?|\.\d+)\s*%?$/.test(text))return null;
 const amount=Number(text.replace(/\s*%$/,''));if(!Number.isFinite(amount)||amount<0||amount>100)return null;
 if(amount===0)return 'not met';
 if((!text.endsWith('%')&&amount===1)||amount===100)return 'met';
 return 'ambiguous';
}
export function summarizeCaseTrend(extracts) {
 const cases=new Map(),resolutionCases=new Map(),rawResolutionCases=new Map();let invalidRows=0,unusableFiles=0,missingResolutionFiles=0;
 for(const extract of extracts){
  const data=extract.data||{},cols=data.columns||[],ids=[],dates=[],flags=[],responses=[],resolutions=[],rawResolutions=[];
  cols.forEach((name,i)=>{const key=normalize(name);if(['case id','case number','case no'].includes(key))ids.push(i);if(['case closed date','case closure date'].includes(key))dates.push(i);if(key==='td in pm bf flag cal')flags.push(i);if(['response time met%','response time met %','response time met'].includes(key))responses.push(i);if(key==='avg resolution time taken wd')resolutions.push(i);if(key==='avg resolution time taken wd')rawResolutions.push(i)});
  if(ids.length===1&&dates.length===1&&flags.length===1){for(const row of data.rows||[]){if(String(row[flags[0]]??'').trim().toUpperCase()!=='BF')continue;const id=String(row[ids[0]]??'').trim().toLowerCase(),month=caseMonth(row[dates[0]]);if(!id||!month)continue;const raw=rawResolutions.length===1?String(row[rawResolutions[0]]??'').trim():'',value=/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw)&&Number.isFinite(Number(raw))?Number(raw):null;if(!rawResolutionCases.has(id))rawResolutionCases.set(id,{month,months:new Set([month]),value,conflict:false});else{const item=rawResolutionCases.get(id);item.months.add(month);if(item.month!==month)item.month=null;if(value!=null){if(item.value!=null&&item.value!==value)item.conflict=true;else if(!item.conflict)item.value=value;}}}}
  if(ids.length===1&&dates.length===1&&flags.length===1&&resolutions.length===1){
   for(const row of data.rows||[]){if(String(row[flags[0]]??'').trim().toUpperCase()!=='BF')continue;const id=String(row[ids[0]]??'').trim().toLowerCase(),month=caseMonth(row[dates[0]]),raw=String(row[resolutions[0]]??'').trim();if(!id||!month||!/^\d+(?:\.\d+)?$|^\.\d+$/.test(raw))continue;const amount=Number(raw);if(!Number.isFinite(amount))continue;const met=[3,5,7].map(limit=>amount<limit);if(!resolutionCases.has(id))resolutionCases.set(id,{month,met,amount});else{const item=resolutionCases.get(id);if(item.month!==month)item.month=null;if(item.amount!==amount)item.amount=null;item.met=item.met.map((value,i)=>value===met[i]?value:null);}}
  }else missingResolutionFiles++;
  if(ids.length!==1||dates.length!==1||flags.length!==1||responses.length!==1){unusableFiles++;continue;}
  for(const row of data.rows||[]){const response=responseResult(row[responses[0]]);if(String(row[flags[0]]??'').trim().toUpperCase()!=='BF'||response==null)continue;const id=String(row[ids[0]]??'').trim().toLowerCase(),month=caseMonth(row[dates[0]]);if(!id||!month){invalidRows++;continue;}if(!cases.has(id))cases.set(id,{month,response});else{const existing=cases.get(id);if(existing.month!==month)existing.month=null;if(existing.response!==response)existing.response='ambiguous';}}
 }
 const counts=new Map();let conflictingCases=0,ambiguousResponses=0;
 for(const item of cases.values())if(item.month==null)conflictingCases++;else{if(!counts.has(item.month))counts.set(item.month,{count:0,met:0,ambiguous:0});const month=counts.get(item.month);month.count++;if(item.response==='met')month.met++;if(item.response==='ambiguous'){month.ambiguous++;ambiguousResponses++;}}
 const resolutionCounts=new Map(),conflictingResolutions={3:0,5:0,7:0};
 for(const item of resolutionCases.values())for(const [i,limit] of [3,5,7].entries()){if(item.month==null||item.met[i]==null){conflictingResolutions[limit]++;continue;}if(!resolutionCounts.has(item.month))resolutionCounts.set(item.month,{});const month=resolutionCounts.get(item.month),data=month[limit]||(month[limit]={count:0,met:0});data.count++;if(item.met[i])data.met++;}
 const resolutionAverages=new Map();let conflictingResolutionTimes=0;for(const item of rawResolutionCases.values()){if(item.month==null){conflictingResolutionTimes++;for(const month of item.months){if(!resolutionAverages.has(month))resolutionAverages.set(month,{sum:0,count:0,missing:0});resolutionAverages.get(month).missing++;}continue;}if(!resolutionAverages.has(item.month))resolutionAverages.set(item.month,{sum:0,count:0,missing:0});const result=resolutionAverages.get(item.month);result.count++;if(item.value==null||item.conflict)result.missing++;else result.sum+=item.value;}
 const periods=[...new Set([...counts.keys(),...resolutionCounts.keys(),...resolutionAverages.keys()])].sort();
 return {uploadedFiles:extracts.length,unusableFiles,invalidRows,conflictingCases,ambiguousResponses,missingResolutionFiles,conflictingResolutions,conflictingResolutionTimes,months:periods.map(period=>{const data=counts.get(period),resolution=resolutionCounts.get(period)||{},resolutionPercentByThreshold=Object.fromEntries([3,5,7].map(limit=>[limit,resolution[limit]?resolution[limit].met/resolution[limit].count*100:null]));return {period,resolutionDaysSum:resolutionAverages.get(period)?.sum??0,resolutionDaysCount:resolutionAverages.get(period)?.count??0,resolutionDaysMissing:resolutionAverages.get(period)?.missing??0,count:data?.count??null,responsePercent:data&&!data.ambiguous?data.met/data.count*100:null,resolutionPercent:resolutionPercentByThreshold[3],resolutionPercentByThreshold};})};
}
