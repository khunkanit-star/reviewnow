import { isSummaryLabel } from '../lib/summary-row';

const number = (value, digits=0) => value == null ? 'Not available' : new Intl.NumberFormat('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value);
const monthNumber = value => { if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null; const [year,month]=value.split('-').map(Number); return year*12+month-1; };
const shift = (value,offset) => { const n=monthNumber(value)+offset; return `${String(Math.floor(n/12)).padStart(4,'0')}-${String(n%12+1).padStart(2,'0')}`; };
const containsSummary = upload => upload.data.devices?.some(d=>isSummaryLabel(d.serial)||isSummaryLabel(d.model));
const valid = value => typeof value==='number' && Number.isFinite(value);

function getPeriod(uploads,start,end) {
 const a=monthNumber(start),b=monthNumber(end);
 if(a===null||b===null||a>b)return {invalid:true};
 const expected=b-a+1;
 const records=uploads.filter(u=>u.period>=start&&u.period<=end);
 const complete=records.length===expected;
 const suspect=records.some(containsSummary);
 const last=records.find(u=>u.period===end);
 const devices=last?.data.hasSerial===false||!Array.isArray(last?.data.devices)?null:last.data.devices.filter(d=>!isSummaryLabel(d.serial)&&!isSummaryLabel(d.model));
 const count=devices?new Set(devices.map(d=>String(d.serial||'').trim().toLowerCase()).filter(Boolean)).size:null;
 const models=devices&&devices.every(d=>String(d.model||'').trim())?new Set(devices.map(d=>String(d.model).trim().toLowerCase())).size:null;
 const total=key=>complete&&!suspect&&records.every(u=>valid(u.data.totals?.[key]))?records.reduce((sum,u)=>sum+u.data.totals[key],0):null;
 const mono=total('mono'),color=total('color');
 const volume=complete&&!suspect&&records.some(u=>valid(u.data.totals?.mono)||valid(u.data.totals?.color))?records.reduce((sum,u)=>sum+(valid(u.data.totals?.mono)?u.data.totals.mono:0)+(valid(u.data.totals?.color)?u.data.totals.color:0),0):null;
 return {expected,received:records.length,suspect,count,models,mono,color,volume,invoice:total('invoice')};
}

function delta(previous,current,counts) {
 if(previous==null||current==null)return {delta:'—',note:'Data unavailable'};
 if(counts) { const change=current-previous; return {delta:change===0?'—':`${change>0?'+':''}${number(change)}`,note:change===0?'No change':change>0?'Increased':'Decreased'}; }
 if(previous===0) return {delta:'—',note:current===0?'No change':'No prior baseline'};
 const change=(current-previous)/Math.abs(previous)*100;
 return {delta:`${change>0?'+':''}${number(change,2)}%`,note:change===0?'No change':change>0?'Increased':'Decreased'};
}

export default function ExecutiveSummary({uploads,customerName,from,to}) {
 const latest=uploads.at(-1)?.period;
 if(!latest)return <div className="empty"><h3>No review data yet</h3><p>An administrator can import monthly data to create the executive summary.</p></div>;
 const selectedFrom=from||uploads[0].period,selectedTo=to||latest,start=monthNumber(selectedFrom),end=monthNumber(selectedTo),length=start==null||end==null||start>end?0:end-start+1,half=Math.floor(length/2),lastFrom=half?shift(selectedTo,-(half*2-1)):'',lastTo=half?shift(selectedTo,-half):'',thisFrom=half?shift(selectedTo,-(half-1)):'',thisTo=half?selectedTo:'';
 const previous=getPeriod(uploads,lastFrom,lastTo),current=getPeriod(uploads,thisFrom,thisTo);
 const rows=[{key:'count',label:'Number of devices',counts:true},{key:'models',label:'Models',counts:true},{key:'volume',label:'Total fleet volume'},{key:'mono',label:'Mono pages'},{key:'color',label:'Color pages'},{key:'invoice',label:'Total invoice amount',digits:2}];
 return <div className="executive"><div className="section-heading"><div><p className="eyebrow">CUSTOMER BUSINESS REVIEW</p><h2>Executive Summary</h2><p>{customerName}</p></div></div>
 <section className="card executive-controls"><p>The selected review period is split into two equal periods. If it contains an odd number of months, the oldest month is excluded. End-of-period counts use the final month in each range; totals require every month in the range.</p>
 {(previous.invalid||current.invalid)?<p className="import-error" role="alert">Select at least two months in the review period to compare periods.</p>:<div className="executive-status"><span>Last period: {previous.received} of {previous.expected} months imported</span><span>This period: {current.received} of {current.expected} months imported</span></div>}
 {(previous.suspect||current.suspect)&&<p className="import-error" role="alert">Some imports contain summary rows, so their page and invoice totals may be overstated. Re-import those workbooks before comparing totals.</p>}
 </section>
 {half>0&&<section className="card executive-table-card"><div className="table-wrap"><table className="executive-table"><thead><tr><th>Key components</th><th>Last period<br/><small>{lastFrom} to {lastTo}</small></th><th>This period<br/><small>{thisFrom} to {thisTo}</small></th><th>Delta</th><th>Quick notes</th></tr></thead><tbody>{rows.map((row,index)=>{const a=previous[row.key],b=current[row.key],change=delta(a,b,row.counts);return <tr key={row.key} className={`${index===2?'period-start ':''}${row.key==='invoice'?'invoice-row':''}`}><th scope="row">{row.label}<small>{index<2?'End-of-period count':'Period total'}</small></th><td>{number(a,row.digits||0)}</td><td>{number(b,row.digits||0)}</td><td>{change.delta}</td><td>{change.note}</td></tr>})}</tbody></table></div><p className="hint">Invoice amounts are shown in the source currency. Do not compare amounts in different currencies. Percent changes use the last period as the baseline.</p></section>}</div>;
}
