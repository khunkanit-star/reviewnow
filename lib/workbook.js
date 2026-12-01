import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { isSummaryLabel } from './summary-row';
import { referenceKey } from './rmpv-reference';

export const fields = {
  base: ['base fee','base charge','base charges'],
  mono: ['mono clicks reported','mono clicks','mono usage'],
  color: ['color clicks reported','color clicks','colour clicks','color usage'],
  invoice: ['total invoice charges ( base charges plus click charges )','total invoice amount','total invoice charges'],
  serial: ['printerserial#','printer serial #','serial number'],
  model: ['model #','model','printer model','product model name','model / software'],
  productNumber: ['product_number','product number','product no','sku'],
  building: ['building','location'],
  end: ['contract end date'],
  monoCharge: ['mono click charges','mono click charge'],
  colorCharge: ['color click charges','color click charge','colour click charges'],
  itemName: ['item','item name','description','product','product name','software','software name','model #','model','printer model'],
  itemType: ['item type','type','category','asset type'],
  quantity: ['quantity','qty','number of units','units'],
  fleetSerial: ['planning_sn','serial number','printerserial#','printer serial #'],
  fleetModel: ['product_description','product description','printer model','model #','model'],
  fleetProduct: ['product_number','product number','product no','sku'],
  fleetEngineLife: ['engine_life','engine life'],
  fleetPlatform: ['platform_subset','platform subset'],
  fleetAge: ['years_in_use','years in use','age in years'],
  fleetAverage: ['pages_avg','average monthly pages','average pages','average print volume'],
  fleetRecommended: ['rmpv','recommended monthly print volume','recommended monthly pages'],
  fleetLocation: ['buildingnamen','building','location','site'],
  fleetPattern: ['usage_pattern','usage pattern']
};
const norm = v => String(v || '').trim().toLowerCase().replace(/\s+/g,' ');
// ExcelJS throws when reading .text on a merged cell whose master is blank.
const text = cell => cell.value == null ? '' : String(cell.text || '').trim();
export async function readWorkbook(file) {
  if (!file || !file.name?.toLowerCase().endsWith('.xlsx') || !file.size || file.size > 4*1024*1024) throw Error('Choose an XLSX file smaller than 4 MB.');
  const bytes=Buffer.from(await file.arrayBuffer());
  try { const book=new ExcelJS.Workbook();await book.xlsx.load(bytes);return book; }
  catch {
    // Some valid fleet exports use an x: namespace and omit row/cell coordinates.
    // Normalize this specific dense format in memory; the uploaded file is untouched.
    try {
      const zip=await JSZip.loadAsync(bytes),workbook=await zip.file('xl/workbook.xml')?.async('string');
      if(!workbook || !/<x:workbook\b/.test(workbook) || !/xmlns:x="http:\/\/schemas\.openxmlformats\.org\/spreadsheetml\/2006\/main"/.test(workbook)) throw Error('Unsupported workbook');
      for(const entry of Object.values(zip.files)) {
        if(!entry.name.endsWith('.xml'))continue;
        let xml=await entry.async('string');
        if(!xml.includes('xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'))continue;
        xml=xml.replace(/(<\/?)(x:)/g,'$1').replace(/xmlns:x=/g,'xmlns=');
        if(/^xl\/worksheets\/sheet\d+\.xml$/.test(entry.name) && !/<row\b[^>]*\sr=/.test(xml)) {
          let row=0,col=0;
          xml=xml.replace(/<row(?=[\s/>])[^>]*>|<c(?=[\s/>])[^>]*>/g,tag=>{
            if(tag.startsWith('<row')){row++;col=0;return tag.replace('<row',`<row r="${row}"`);}
            col++;let n=col,label='';while(n){n--;label=String.fromCharCode(65+n%26)+label;n=Math.floor(n/26);}
            return /\sr=/.test(tag)?tag:tag.replace('<c',`<c r="${label}${row}"`);
          });
        }
        zip.file(entry.name,xml);
      }
      const book=new ExcelJS.Workbook();await book.xlsx.load(await zip.generateAsync({type:'nodebuffer'}));return book;
    } catch { throw Error('The file could not be read as an XLSX workbook.'); }
  }
}
export function headers(sheet,rowNumber) {
  const columns=[];
  sheet.getRow(rowNumber).eachCell((cell,index)=>{ const name=text(cell); if(name) columns.push({index,name}); });
  return columns;
}
export function preview(book,saved,sheetName) {
  const candidates=[];
  const sheet=book.getWorksheet(sheetName);
  if(!sheet) throw Error('Select a valid worksheet.');
  for(let row=1;row<=Math.min(sheet.rowCount,30);row++) {
    const columns=headers(sheet,row); if(columns.length<2) continue;
    const suggestions={};
    for(const [field,aliases] of Object.entries(fields)) {
      const wanted=norm(saved?.[field]);
      const match=columns.find(c=>wanted && norm(c.name)===wanted) || columns.find(c=>aliases.includes(norm(c.name)));
      if(match) suggestions[field]=match.index;
    }
    candidates.push({sheet:sheet.name,row,columns,suggestions,score:Object.keys(suggestions).length});
  }
  candidates.sort((a,b)=>b.score-a.score);
  if(!candidates.length) throw Error('No header rows found in the first 30 rows of the selected worksheet.');
  return candidates;
}
const num=(v,cell)=> { if(v && typeof v==='object' && !(v instanceof Date)) v=v.result; if(v==null || v==='') return 0; if(typeof v==='string' && /^-?\d[\d,]*(\.\d+)?$/.test(v.trim())) v=Number(v.trim().replace(/,/g,'')); if(typeof v!=='number' || !Number.isFinite(v)) throw Error(`Expected a numeric value in ${cell}. Check the column match and workbook values.`); return v; };
export function parse(book,sheetName,rowNumber,mapping) {
  const sheet=book.getWorksheet(sheetName);
  if(!sheet || !Number.isInteger(rowNumber) || rowNumber<1 || rowNumber>Math.min(sheet.rowCount,30)) throw Error('Choose a valid worksheet and header row.');
  const cols=headers(sheet,rowNumber), valid=new Set(cols.map(c=>c.index));
  const selected={};
  for(const field of ['base','mono','color','invoice','serial','model','productNumber','building','end','monoCharge','colorCharge','itemType','quantity']) { const value=Number(mapping?.[field]||0); if(value && !valid.has(value)) throw Error('A selected column is not present in the chosen header row.'); selected[field]=value; }
  for(const field of ['base','mono']) if(!selected[field]) throw Error('Match the base fee and mono page count columns.');
  const chosen=Object.values(selected).filter(Boolean); if(new Set(chosen).size!==chosen.length) throw Error('Select a different column for each field.');
  const totals={base:0,mono:0,color:selected.color?0:null,invoice:selected.invoice?0:null,monoCharge:selected.monoCharge?0:null,colorCharge:selected.colorCharge?0:null};
  const devices=[],additionalItems=[]; let rows=0;
  for(let i=rowNumber+1;i<=sheet.rowCount;i++) {
    const r=sheet.getRow(i), serial=selected.serial?text(r.getCell(selected.serial)):'', model=selected.model?text(r.getCell(selected.model)):'';
    // Invoice sheets often place totals and another report beneath the device rows.
    // Stop before those rows so they cannot be counted as devices or charged twice.
    if ([selected.serial,selected.model,selected.building].filter(Boolean).some(col=>isSummaryLabel(text(r.getCell(col))))) break;
    if(selected.serial || selected.model) { if(!serial && !model) continue; }
    else if(!chosen.some(c=>r.getCell(c).value!=null)) continue;
    rows++;
    for(const key of Object.keys(totals)) if(selected[key]) totals[key]+=num(r.getCell(selected[key]).value,r.getCell(selected[key]).address);
    const date=selected.end?r.getCell(selected.end).value:null, itemType=selected.itemType?text(r.getCell(selected.itemType)):'', category=norm(itemType).replace(/[_-]+/g,' ');
    const nonPrinter=/^(sw|software|service|services|accessory|accessories|scanner|other|other item|non printer|non printer item)$/.test(category);
    const location=selected.building?text(r.getCell(selected.building)):'',contractEnd=date instanceof Date?date.toISOString().slice(0,10):selected.end?text(r.getCell(selected.end)):'';
    if(serial&&!nonPrinter) devices.push({serial,model,productNumber:selected.productNumber?text(r.getCell(selected.productNumber)):'',building:location,contractEnd,mono:num(r.getCell(selected.mono).value,r.getCell(selected.mono).address),color:selected.color?num(r.getCell(selected.color).value,r.getCell(selected.color).address):null});
    else if(model) { const rawQuantity=selected.quantity?r.getCell(selected.quantity).value:null; const quantity=rawQuantity==null||rawQuantity===''?null:num(rawQuantity,r.getCell(selected.quantity).address); additionalItems.push({name:model,type:itemType,quantity,serial,location,contractEnd,baseFee:num(r.getCell(selected.base).value,r.getCell(selected.base).address),sourceRow:i}); }
  }
  if(!rows) throw Error('No data rows found below the chosen header.');
  const names={}; for(const [key,index] of Object.entries(selected)) if(index) names[key]=cols.find(c=>c.index===index).name;
  return {data:{totals,devices,additionalItems,sheet:sheet.name,hasSerial:!!selected.serial},names};
}

export function parseAdditional(book,sheetName,rowNumber,mapping) {
  const sheet=book.getWorksheet(sheetName);
  if(!sheet || !Number.isInteger(rowNumber) || rowNumber<1 || rowNumber>Math.min(sheet.rowCount,30)) throw Error('Choose a valid worksheet and header row.');
  const cols=headers(sheet,rowNumber),valid=new Set(cols.map(c=>c.index));
  const selected={};
  for(const key of ['itemName','itemType','quantity','serial','building','end']) {
    const index=Number(mapping?.[key]||0);
    if(index&&!valid.has(index))throw Error('A selected column is not present in the chosen header row.');
    selected[key]=index;
  }
  if(!selected.itemName)throw Error('Match the item name column.');
  const chosen=Object.values(selected).filter(Boolean);
  if(new Set(chosen).size!==chosen.length)throw Error('Select a different column for each field.');
  const items=[];
  for(let i=rowNumber+1;i<=sheet.rowCount;i++) {
    const row=sheet.getRow(i),name=text(row.getCell(selected.itemName));
    let summary=false;row.eachCell(cell=>{if(isSummaryLabel(text(cell)))summary=true;});
    if(summary)break;
    if(!name)continue;
    if(row.getCell(selected.itemName).value instanceof Date)throw Error(`The item name in row ${i} is a date. Check the selected column and remove report footers.`);
    const rawQuantity=selected.quantity?row.getCell(selected.quantity).value:null;
    const quantity=rawQuantity==null||rawQuantity===''?null:num(rawQuantity,row.getCell(selected.quantity).address);
    if(quantity!=null&&quantity<0)throw Error(`Quantity must not be negative (row ${i}).`);
    const date=selected.end?row.getCell(selected.end).value:null;
    items.push({name,type:selected.itemType?text(row.getCell(selected.itemType)):'',quantity,serial:selected.serial?text(row.getCell(selected.serial)):'',location:selected.building?text(row.getCell(selected.building)):'',contractEnd:date instanceof Date?date.toISOString().slice(0,10):selected.end?text(row.getCell(selected.end)):'',sourceRow:i});
  }
  if(!items.length)throw Error('No named items found below the chosen header.');
  return {sheet:sheet.name,items};
}

export function parseRmpvReference(book,sheetName,rowNumber,mapping) {
 const sheet=book.getWorksheet(sheetName);
 if(!sheet||!Number.isInteger(rowNumber)||rowNumber<1||rowNumber>Math.min(sheet.rowCount,30))throw Error('Choose a valid worksheet and header row.');
 const valid=new Set(headers(sheet,rowNumber).map(c=>c.index)),selected={};
 for(const field of ['fleetModel','fleetProduct','fleetRecommended','fleetEngineLife','fleetPlatform']) {const index=Number(mapping?.[field]||0);if(index&&!valid.has(index))throw Error('A selected column is not present in the chosen header row.');selected[field]=index;}
 if(!selected.fleetRecommended||(!selected.fleetModel&&!selected.fleetProduct))throw Error('Match RMPV and at least a model or product number column.');
 const chosen=Object.values(selected).filter(Boolean);if(new Set(chosen).size!==chosen.length)throw Error('Select a different column for each field.');
 const entries=[],products=new Map(),models=new Map();
 for(let i=rowNumber+1;i<=sheet.rowCount;i++) {
  const row=sheet.getRow(i),model=selected.fleetModel?text(row.getCell(selected.fleetModel)):'',productNumber=selected.fleetProduct?text(row.getCell(selected.fleetProduct)):'';
  if(isSummaryLabel(model)||isSummaryLabel(productNumber))break;
  if(!model&&!productNumber)continue;
  const cell=row.getCell(selected.fleetRecommended),raw=cell.value&&typeof cell.value==='object'?cell.value.result:cell.value;
  if(raw==null||raw==='')throw Error(`Missing RMPV in row ${i}.`);
  const rmpv=num(raw,cell.address);if(rmpv<=0)throw Error(`RMPV must be positive in row ${i}.`);
  for(const [map,value] of [[models,model],[products,productNumber]])if(value){const key=referenceKey(value);if(map.has(key)&&map.get(key)!==rmpv)throw Error(`Conflicting RMPV values for ${value} in row ${i}.`);map.set(key,rmpv);}
  entries.push({model,productNumber,rmpv,engineLife:selected.fleetEngineLife?text(row.getCell(selected.fleetEngineLife)):'',platformSubset:selected.fleetPlatform?text(row.getCell(selected.fleetPlatform)):''});
 }
 if(!entries.length)throw Error('No reference entries found below the chosen header.');
 return entries;
}
