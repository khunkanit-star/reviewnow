// Consolidate separate invoice files into one report month.
export function combineMonthlyUploads(uploads) {
 const months=new Map();
 for(const upload of uploads) {
  if(!months.has(upload.period))months.set(upload.period,[]);
  months.get(upload.period).push(upload);
 }
 return [...months].sort(([a],[b])=>a.localeCompare(b)).map(([period,files])=>{
  const keys=['base','mono','color','invoice','monoCharge','colorCharge'],totals={};
  for(const key of keys) {
   const values=files.map(file=>file.data.totals?.[key]);
   const numeric=value=>typeof value==='number'&&Number.isFinite(value);
   const available=(key==='mono'||key==='color')?values.some(numeric):values.every(numeric);
   totals[key]=available?values.reduce((sum,value)=>sum+(numeric(value)?value:0),0):null;
  }
  const devices=new Map(),additionalItems=[];
  for(const file of files) {
   for(const device of file.data.devices||[]) {
    const key=String(device.serial||'').trim().toLowerCase();if(!key)continue;
    if(!devices.has(key)){devices.set(key,{...device});continue;}
    const previous=devices.get(key),merged={...previous};
    for(const field of ['model','productNumber','building','contractEnd','referenceRmpv','referenceProductNumber','referenceMatch','fleetSku','fleetSite','fleetBuilding','yearsInUse','pagesTotalLtd','engineLife'])if(device[field]!=null&&device[field]!=='')merged[field]=device[field];
    for(const field of ['mono','color']){const a=previous[field],b=device[field];merged[field]=Number.isFinite(a)||Number.isFinite(b)?(Number.isFinite(a)?a:0)+(Number.isFinite(b)?b:0):null;}
    devices.set(key,merged);
   }
   for(const item of file.data.additionalItems||[])additionalItems.push({...item,sourceFilename:file.filename});
  }
  return {id:files.map(file=>file.id).join('|'),period,filename:files.map(file=>file.filename).join(', '),files:files.map(file=>({id:file.id,filename:file.filename,uploadedDate:file.uploaded_date||null})),data:{totals,devices:[...devices.values()],hasSerial:files.every(file=>file.data.hasSerial!==false),additionalItems,hasLegacyItems:files.some(file=>!Array.isArray(file.data.additionalItems))}};
 });
}
