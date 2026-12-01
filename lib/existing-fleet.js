// Keep named columns in their original order, including duplicate headings.
export function parseExistingFleet(book, sheetName, headerRow) {
 const sheet=book.getWorksheet(sheetName);
 if(!sheet||!Number.isInteger(headerRow)||headerRow<1||headerRow>sheet.rowCount)throw Error('Choose a valid worksheet and header row.');
 const width=sheet.columnCount;
 if(!width)throw Error('The selected worksheet is empty.');
 if(width*sheet.rowCount>1000000)throw Error('This worksheet is too large to import. Please reduce its rows or columns.');
 const asText=value=>{
  if(value==null)return '';
  if(value instanceof Date)return value.toISOString();
  if(typeof value==='object'){
   if('formula' in value||'sharedFormula' in value)return asText(value.result);
   if(Array.isArray(value.richText))return value.richText.map(part=>part.text||'').join('');
   if('text' in value)return asText(value.text);
   if('error' in value)return asText(value.error);
   return JSON.stringify(value);
  }
  return String(value);
 };
 const cellText=cell=>asText(cell.value);
 const row=sheet.getRow(headerRow),selected=Array.from({length:width},(_,i)=>({index:i+1,name:cellText(row.getCell(i+1)).trim()})).filter(column=>column.name),columns=selected.map(column=>column.name),rows=[];
 if(!columns.length)throw Error('The selected header row has no column headings.');
 for(let i=headerRow+1;i<=sheet.rowCount;i++) {
  const source=sheet.getRow(i),values=selected.map(column=>cellText(source.getCell(column.index)));
  if(values.some(value=>value.trim()!==''))rows.push(values);
 }
 if(!rows.length)throw Error('No data rows were found below the selected header row.');
 return {sheet:sheet.name,headerRow,columns,rows};
}
