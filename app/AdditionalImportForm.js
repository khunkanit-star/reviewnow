'use client';
import {useEffect,useRef,useState} from 'react';

const fields=[['itemName','Item name / model',true],['itemType','Item type / category'],['quantity','Quantity'],['serial','Serial number'],['building','Location'],['end','Contract end date']];
export default function AdditionalImportForm({customer,onImported}) {
  const [file,setFile]=useState(null),[period,setPeriod]=useState(''),[sheets,setSheets]=useState([]),[sheet,setSheet]=useState(''),[candidates,setCandidates]=useState([]),[choice,setChoice]=useState(0),[mapping,setMapping]=useState({}),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
  const fileRef=useRef(null),candidate=candidates[choice];
  useEffect(()=>{setFile(null);setSheets([]);setSheet('');setCandidates([]);setMapping({});setMessage('');setError('');if(fileRef.current)fileRef.current.value='';},[customer]);
  async function run(action) {
    setBusy(true);setError('');setMessage('');
    try {
      const form=new FormData();form.set('action',action);form.set('customer',customer);form.set('file',file);
      if(action==='preview')form.set('sheet',sheet);
      if(action==='upload-additional'){form.set('period',period);form.set('sheet',candidate.sheet);form.set('headerRow',String(candidate.row));form.set('mapping',JSON.stringify(mapping));}
      const response=await fetch('/api',{method:'POST',body:form}),data=await response.json();if(!response.ok)throw Error(data.error);
      if(action==='sheets'){setSheets(data.sheets);setSheet('');setCandidates([]);if(!data.sheets.length)throw Error('The workbook has no worksheets.');}
      else if(action==='preview'){setCandidates(data.candidates);setChoice(0);const {itemName,itemType,quantity,serial,building,end}=data.candidates[0].suggestions;setMapping({itemName,itemType,quantity,serial,building,end});}
      else {setMessage(data.message);setSheets([]);setSheet('');setCandidates([]);setFile(null);setPeriod('');if(fileRef.current)fileRef.current.value='';await onImported();}
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }
  function chooseCandidate(index){setChoice(index);const {itemName,itemType,quantity,serial,building,end}=candidates[index].suggestions;setMapping({itemName,itemType,quantity,serial,building,end});}
  return <section className="card wide" aria-labelledby="additional-import-heading"><p className="eyebrow">04 / SUPPLEMENTARY ITEMS</p><h2 id="additional-import-heading">Upload software and other items</h2><p>Import an additional workbook for a customer and month. It will not replace the monthly invoice. Uploading the same filename again for that customer and month replaces only that supplementary import.</p>
   <div className="upload-form"><label>Reporting month<input type="month" value={period} onChange={e=>setPeriod(e.target.value)}/></label><label>Supplementary Excel file<input ref={fileRef} type="file" accept=".xlsx" onChange={e=>{setFile(e.target.files?.[0]||null);setSheets([]);setSheet('');setCandidates([]);setMapping({});setMessage('');setError('')}}/></label><button type="button" disabled={busy||!customer||!period||!file} onClick={()=>run('sheets')}>Read sheet names</button></div>
   {sheets.length>0&&<div className="mapping-panel"><h3>Select a worksheet</h3><label>Supplementary sheet<select value={sheet} onChange={e=>{setSheet(e.target.value);setCandidates([]);setMapping({});setError('')}}><option value="">Select a sheet</option>{sheets.map(name=><option key={name} value={name}>{name}</option>)}</select></label><button type="button" disabled={busy||!sheet} onClick={()=>run('preview')}>Read column names</button></div>}
   {candidate&&<div className="mapping-panel"><h3>Match supplementary columns</h3><label>Supplementary header row<select value={choice} onChange={e=>chooseCandidate(Number(e.target.value))}>{candidates.map((row,i)=><option key={i} value={i}>Row {row.row} ({row.columns.length} columns)</option>)}</select></label><div className="mapping-grid">{fields.map(([key,label,required])=><label key={key}>{label}{required?' *':' (optional)'}<select value={mapping[key]||''} onChange={e=>setMapping({...mapping,[key]:Number(e.target.value)||0})}><option value="">{required?'Select a column':'Not available'}</option>{candidate.columns.map(c=><option key={c.index} value={c.index}>{c.name} (column {c.index})</option>)}</select></label>)}</div><p className="hint">Only named item rows are imported. Remove subtotal and total rows. Supplementary items are listed separately and do not change invoice or page totals.</p><button type="button" disabled={busy||!mapping.itemName} onClick={()=>run('upload-additional')}>Import supplementary items</button></div>}
   {error&&<p className="import-error" role="alert">{error}</p>}{message&&<p className="notice" role="status">{message}</p>}
  </section>;
}
