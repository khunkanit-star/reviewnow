const normalize=value=>String(value??'').trim().toLowerCase().replace(/\s+/g,' ');
const heading=value=>normalize(value).replace(/[_\-./#]+/g,' ').replace(/\s+/g,' ').trim();
const serialNames=['planning sn','serial number','serial no','serial','printer serial','printerserial','printerserial number','printer serial number','s n'];
const columnKey=value=>{const name=heading(value);if(['sku','product sku','product no','product number'].includes(name))return 'product number';if(['years in service','years in use'].includes(name))return 'years in use';if(['buildingnamen','building name','building'].includes(name))return 'building';if(['sitenamen','site name','site'].includes(name))return 'site';return name;};
export function detectFleetSerialColumn(data) {
 if(Number.isInteger(data?.serialColumn)&&data.serialColumn>=0&&data.serialColumn<(data.columns||[]).length)return data.serialColumn;
 const matches=(data?.columns||[]).map((name,index)=>({index,name:heading(name)})).filter(item=>serialNames.includes(item.name));
 return matches.length===1?matches[0].index:null;
}
function validateIndex(data,index,label){if(!Number.isInteger(index)||index<0||index>=(data.columns||[]).length)throw Error(`Select the ${label} serial number column.`);}
export function planFleetImport(incoming,existing,incomingSerial,existingSerial,mode='keep') {
 if(!['keep','replace'].includes(mode))throw Error('Choose keep or replace for duplicate serial numbers.');
 validateIndex(incoming,incomingSerial,'new file');
 if(existing)validateIndex(existing,existingSerial,'existing fleet');
 const known=new Map(),selected=new Map();let missing=0,duplicates=0;
 if(existing)(existing.rows||[]).forEach((row,index)=>{const serial=normalize(row[existingSerial]);if(serial){if(!known.has(serial))known.set(serial,[]);known.get(serial).push(index)}});
 for(const row of incoming.rows||[]){const serial=normalize(row[incomingSerial]);if(!serial){missing++;continue;}if(known.has(serial)||selected.has(serial))duplicates++;if(!selected.has(serial)||mode==='replace')selected.set(serial,row);}
 const addedRows=[],replacements=[];for(const [serial,row] of selected)if(known.has(serial)){if(mode==='replace')replacements.push({row,indexes:known.get(serial)});}else addedRows.push(row);
 if(!addedRows.length&&!replacements.length)return {total:incoming.rows.length,added:0,replaced:0,duplicates,missing,data:null};
 if(!existing)return {total:incoming.rows.length,added:addedRows.length,replaced:0,duplicates,missing,data:{...incoming,serialColumn:incomingSerial,rows:addedRows}};
 const data={...existing,sheet:incoming.sheet,headerRow:incoming.headerRow,columns:[...existing.columns],rows:existing.rows.map(row=>[...row]),serialColumn:existingSerial},target=new Map(),source=new Map();
 data.columns.forEach((name,i)=>{const key=i===existingSerial?'\0serial':columnKey(name);if(target.has(key))throw Error('The existing fleet has duplicate or equivalent column headings; rename them before merging.');target.set(key,i)});
 incoming.columns.forEach((name,i)=>{const key=i===incomingSerial?'\0serial':columnKey(name);if(source.has(key))throw Error('The new file has duplicate or equivalent column headings; rename them before merging.');source.set(key,i);if(!target.has(key)){target.set(key,data.columns.length);data.columns.push(name);for(const row of data.rows)row.push('');}});
 const fields=[...source].map(([key,index])=>({source:index,target:target.get(key)}));
 for(const replacement of replacements)for(const index of replacement.indexes){const row=data.rows[index];for(const field of fields)row[field.target]=replacement.row[field.source]??'';}
 for(const sourceRow of addedRows){const row=Array(data.columns.length).fill('');for(const field of fields)row[field.target]=sourceRow[field.source]??'';data.rows.push(row);}
 return {total:incoming.rows.length,added:addedRows.length,replaced:replacements.length,duplicates,missing,data};
}
