import { caseMonth } from './case-trend';
const header=value=>{const name=String(value||'').trim().toLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' ');if(['case number','case no'].includes(name))return 'case id';if(name==='sub id')return 'subid';if(name==='case closure date')return 'case closed date';return name;};
function columns(data) {
 const ids=[],subIds=[];(data.columns||[]).forEach((name,i)=>{const n=header(name);if(['case id','case number','case no'].includes(n))ids.push(i);if(['subid','sub id'].includes(n))subIds.push(i)});
 if(ids.length!==1||subIds.length!==1)throw Error('Each Data Extract must contain one Case ID column and one SubID column to check duplicates.');
 return [ids[0],subIds[0]];
}
function key(row,indices) {
 const [id,sub]=indices.map(i=>String(row[i]??'').trim().toLowerCase());return id&&sub?JSON.stringify([id,sub]):null;
}
export function extractClosedMonths(data) {
 const indexes=[];(data.columns||[]).forEach((name,i)=>{if(['case closed date','case closure date'].includes(header(name)))indexes.push(i)});
 if(indexes.length!==1)return null;
 return [...new Set((data.rows||[]).map(row=>caseMonth(row[indexes[0]])).filter(Boolean))].sort();
}
function alignTarget(target,incoming) {
 const targetMap=new Map(),incomingMap=new Map();
 (target.columns||[]).forEach((name,i)=>{const k=header(name);if(!k||targetMap.has(k))throw Error('Cannot merge files with duplicate column headings. Rename the columns and try again.');targetMap.set(k,i)});
 (incoming.columns||[]).forEach((name,i)=>{const k=header(name);if(!k||incomingMap.has(k))throw Error('Cannot merge files with duplicate column headings. Rename the columns and try again.');incomingMap.set(k,i);if(!targetMap.has(k)){targetMap.set(k,target.columns.length);target.columns.push(name);for(const row of target.rows)row.push('');}});
 return row=>{const values=Array(target.columns.length).fill('');for(const [name,index] of incomingMap)values[targetMap.get(name)]=row[index]??'';return values;};
}
export function planBreakFixImport(incoming,files,filename,mode='keep') {
 if(!['keep','replace'].includes(mode))throw Error('Choose keep or replace for duplicate records.');
 const inputColumns=columns(incoming),existing=new Map();
 const targets=files.map(file=>({...file,data:{...file.data,columns:[...file.data.columns],rows:(file.data.rows||[]).map(row=>[...row])},changed:false}));
 targets.forEach((file,fileIndex)=>{const indexes=columns(file.data);file.data.rows.forEach((row,rowIndex)=>{const k=key(row,indexes);if(k){if(!existing.has(k))existing.set(k,[]);existing.get(k).push({fileIndex,rowIndex});}})});
 const selected=new Map();let duplicates=0,missing=0;
 for(const row of incoming.rows||[]){const k=key(row,inputColumns);if(!k){missing++;continue;}if(existing.has(k)||selected.has(k))duplicates++;if(!selected.has(k)||mode==='replace')selected.set(k,row);}
 const newRows=[],replacements=[];
 for(const [k,row] of selected){if(existing.has(k)){if(mode==='replace')replacements.push({row,locations:existing.get(k)});}else newRows.push(row);}
 const converters=new Map();
 const converter=i=>{if(!converters.has(i))converters.set(i,alignTarget(targets[i].data,incoming));return converters.get(i)};
 for(const replacement of replacements)for(const location of replacement.locations){const target=targets[location.fileIndex],aligned=converter(location.fileIndex)(replacement.row),old=target.data.rows[location.rowIndex];const present=new Set(incoming.columns.map(header));target.data.columns.forEach((name,i)=>{if(present.has(header(name)))old[i]=aligned[i]});target.changed=true;}
 let newFile=null;
 if(newRows.length){const targetIndex=targets.findIndex(file=>file.filename.toLowerCase()===filename.toLowerCase());if(targetIndex>=0){const convert=converter(targetIndex),target=targets[targetIndex];for(const row of newRows)target.data.rows.push(convert(row));target.changed=true;}else newFile={...incoming,rows:newRows};}
 return {total:(incoming.rows||[]).length,newRows:newRows.length,duplicates,missing,replaced:replacements.length,updatedFiles:targets.filter(file=>file.changed),newFile,months:extractClosedMonths(incoming)};
}
