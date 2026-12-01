const key = value => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');

export function referenceKey(value) { return key(value); }

// Older invoice imports may have mapped a SKU into the location field. Only
// treat it as a product number when it exactly matches a reference SKU.
export function invoiceReferenceMatches(devices, entries) {
 const products=new Map(),models=new Map();
 for(const entry of entries) {
  if(entry.productNumber)products.set(key(entry.productNumber),entry);
  if(entry.model)models.set(key(entry.model),entry);
 }
 return devices.map(device=>{
  let entry,matchedBy;
  if(device.productNumber&&(entry=products.get(key(device.productNumber))))matchedBy='product number';
  else if(device.model&&(entry=products.get(key(device.model))))matchedBy='model SKU';
  else if(!device.productNumber&&device.building&&(entry=products.get(key(device.building))))matchedBy='legacy location SKU';
  else if(device.model&&(entry=models.get(key(device.model))))matchedBy='model';
  return entry?{rmpv:entry.rmpv,productNumber:matchedBy==='model'?'':entry.productNumber||'',matchedBy}:null;
 });
}
