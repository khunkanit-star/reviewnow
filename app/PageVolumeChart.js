import { isSummaryLabel } from '../lib/summary-row';
const format = value => value == null ? 'Not available' : new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value);

// Device records represent serial-numbered assets. A missing model prevents us
// from distinguishing a standalone scanner from a printer, so leave a gap.
export function printerCount(data) {
  if (data.hasSerial === false || !Array.isArray(data.devices)) return null;
  const devices = data.devices.filter(device => !isSummaryLabel(device.serial) && !isSummaryLabel(device.model));
  if (devices.some(device => !String(device.model || '').trim())) return null;
  const printers = devices.filter(device => {
    const model = String(device.model || '').toLowerCase();
    return !(/scanner|digital sender/.test(model) && !/printer|\bmfp\b/.test(model));
  });
  return new Set(printers.map(device => String(device.serial || '').trim().toLowerCase()).filter(Boolean)).size;
}

export default function PageVolumeChart({ uploads }) {
  const items = uploads.map(upload => ({ period: upload.period, mono: upload.data.totals.mono, color: upload.data.totals.color, printers: printerCount(upload.data) }));
  const width = Math.max(540, items.length * 50 + 116), height = 290, left = 70, right = width - 70, top = 30, bottom = 220;
  const barWidth = Math.min(15, (right - left) / items.length * 0.27);
  const pageMax = Math.max(1, ...items.flatMap(item => [item.mono, item.color]));
  const printerMax = Math.max(1, ...items.map(item => item.printers ?? 0));
  const printerAxisMax = Math.max(2, Math.ceil(printerMax / 2) * 2);
  const x = index => left + (index + 0.5) * (right - left) / items.length;
  const pageY = value => bottom - value / pageMax * (bottom - top);
  const printerY = value => bottom - value / printerAxisMax * (bottom - top);
  const segments = []; let current = [];
  items.forEach((item, index) => {
    if (index && current.length) {
      const [year, month] = item.period.split('-').map(Number);
      const [previousYear, previousMonth] = items[index - 1].period.split('-').map(Number);
      if (year * 12 + month - (previousYear * 12 + previousMonth) !== 1) { segments.push(current); current = []; }
    }
    if (item.printers == null) { if (current.length) segments.push(current); current = []; }
    else current.push([x(index), printerY(item.printers)]);
  });
  if (current.length) segments.push(current);
  return <section className="card chart-card"><div className="card-head"><div><p className="eyebrow">USAGE</p><h2>Page volume trends</h2></div><div className="chart-legend"><span className="legend-mono">■ Mono pages</span><span className="legend-color">■ Color pages</span><span className="legend-printers">━● Printer quantity</span></div></div>
    <div className="volume-chart-scroll"><svg className="volume-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Monthly mono and color page volumes on the left axis, and printer quantity on the right axis">
      <text x={left} y="13" className="chart-axis-title">Pages</text><text x={right} y="13" textAnchor="end" className="chart-axis-title">Printers</text>
      {[0,0.5,1].map(fraction => { const y=bottom-fraction*(bottom-top); return <g key={fraction}><line x1={left} x2={right} y1={y} y2={y} className="chart-gridline"/><text x={left-8} y={y+4} textAnchor="end" className="chart-axis-label">{format(pageMax*fraction)}</text><text x={right+8} y={y+4} className="chart-axis-label">{format(printerAxisMax*fraction)}</text></g>; })}
      {items.map((item,index)=><g key={`${item.period}-${index}`}><title>{`${item.period}: ${format(item.mono)} mono pages, ${format(item.color)} color pages, ${item.printers == null ? 'printer quantity unavailable' : `${format(item.printers)} printers`}`}</title><rect x={x(index)-barWidth-2} y={pageY(item.mono)} width={barWidth} height={bottom-pageY(item.mono)} rx="3" className="volume-mono"/>{item.color!=null&&<rect x={x(index)+2} y={pageY(item.color)} width={barWidth} height={bottom-pageY(item.color)} rx="3" className="volume-color"/>}<text transform={`translate(${x(index)-2} ${bottom+12}) rotate(-45)`} textAnchor="end" className="chart-axis-label">{item.period}</text></g>)}
      {segments.filter(segment=>segment.length>1).map((segment,index)=><polyline key={index} points={segment.map(point=>point.join(',')).join(' ')} className="printer-line" />)}
      {items.map((item,index)=>item.printers==null?null:<g key={`point-${index}`}><title>{`${item.period}: ${format(item.printers)} printers`}</title><circle cx={x(index)} cy={printerY(item.printers)} r="4.5" className="printer-point"/></g>)}
    </svg></div><p className="hint chart-note">Printer quantity counts distinct serial numbers, excluding standalone scanners. Unmapped color data shows a gap. Missing months or months without mapped serial numbers or device models show a printer quantity gap.</p></section>;
}
