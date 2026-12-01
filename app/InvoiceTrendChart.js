
const amount = value => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value);
const series = [
  {key:'base', label:'Base fee', color:'#418d83'},
  {key:'monoCharge', label:'Mono charge', color:'#737b83'},
  {key:'colorCharge', label:'Color charge', color:'#e5b800'},
];
const present = value => typeof value === 'number' && Number.isFinite(value);
const adjacent = (a, b) => { const [ay,am]=a.split('-').map(Number),[by,bm]=b.split('-').map(Number); return by*12+bm-(ay*12+am)===1; };

export default function InvoiceTrendChart({ uploads }) {
  const items=uploads.map(upload=>({period:upload.period,...upload.data.totals}));
  const width=Math.max(540,items.length*50+140), height=290, left=70, right=width-70, top=30, bottom=220;
  const values=items.flatMap(item=>['base','monoCharge','colorCharge'].map(key=>item[key]).filter(present));
  const min=Math.min(0,...values), max=Math.max(0,...values), span=max-min||1;
  const y=value=>bottom-(value-min)/span*(bottom-top), zero=y(0);
  const totals=items.map(item=>item.invoice).filter(present);
  const totalMin=Math.min(0,...totals), totalMax=Math.max(0,...totals), totalSpan=totalMax-totalMin||1;
  const totalY=value=>bottom-(value-totalMin)/totalSpan*(bottom-top);
  const x=index=>left+(index+0.5)*(right-left)/items.length;
  const barWidth=Math.min(11,(right-left)/items.length*0.22);
  const segments=[];let current=[];
  items.forEach((item,index)=>{
    if(index&&current.length&&!adjacent(items[index-1].period,item.period)){segments.push(current);current=[];}
    if(!present(item.invoice)){if(current.length)segments.push(current);current=[];}
    else current.push([x(index),totalY(item.invoice)]);
  });
  if(current.length)segments.push(current);
  return <section className="card chart-card" aria-labelledby="invoice-trend-heading">
    <div className="card-head"><div><p className="eyebrow">CHARGES</p><h2 id="invoice-trend-heading">Invoice trends</h2></div><div className="chart-legend"><span className="invoice-legend-base">■ Base fee</span><span className="legend-mono">■ Mono charge</span><span className="legend-color">■ Color charge</span><span className="invoice-legend-total">━● Total charge</span></div></div>
    <div className="volume-chart-scroll"><svg className="volume-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Monthly base fee, mono charge and color charge on the left axis; total invoice charge on the right axis, in the source currency">
      <text x={left} y="13" className="chart-axis-title">Charges</text><text x={right} y="13" textAnchor="end" className="chart-axis-title">Total charge</text>
      {[0,0.5,1].map(fraction=>{const value=min+fraction*span,position=y(value);return <g key={fraction}><line x1={left} x2={right} y1={position} y2={position} className="chart-gridline"/><text x={left-8} y={position+4} textAnchor="end" className="chart-axis-label">{amount(value)}</text>{totals.length>0&&<text x={right+8} y={position+4} className="chart-axis-label">{amount(totalMin+fraction*totalSpan)}</text>}</g>})}
      {items.map((item,index)=><g key={item.period}><title>{`${item.period}: ${series.map(s=>`${s.label}: ${present(item[s.key])?amount(item[s.key]):'not available'}`).join(', ')}, Total charge: ${present(item.invoice)?amount(item.invoice):'not available'}`}</title>{series.map((s,j)=>present(item[s.key])?<rect key={s.key} x={x(index)+(j-1)*(barWidth+2)-barWidth/2} y={Math.min(zero,y(item[s.key]))} width={barWidth} height={Math.abs(y(item[s.key])-zero)} rx="2" fill={s.color}/>:null)}<text transform={`translate(${x(index)-2} ${bottom+12}) rotate(-45)`} textAnchor="end" className="chart-axis-label">{item.period}</text></g>)}
      {segments.filter(segment=>segment.length>1).map((segment,index)=><polyline key={index} points={segment.map(point=>point.join(',')).join(' ')} className="invoice-total-line"/>)}
      {items.map((item,index)=>present(item.invoice)?<g key={`point-${item.period}`}><title>{`${item.period}: total charge ${amount(item.invoice)}`}</title><circle cx={x(index)} cy={totalY(item.invoice)} r="4" className="invoice-total-point"/></g>:null)}
    </svg></div><p className="hint chart-note">Bars use the left axis and total charge uses the right axis. Amounts use the source workbook currency. Missing charge fields and months appear as gaps.</p>
  </section>;
}
