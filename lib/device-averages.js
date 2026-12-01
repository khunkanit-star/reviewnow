import { isSummaryLabel } from './summary-row';

export const serialKey = value => String(value || '').trim().toLowerCase();

// Sum repeated rows within a month first, then give each reported month equal weight.
export function deviceMonthlyAverages(uploads) {
  const devices = new Map();
  for (const upload of uploads) {
    if (upload.data?.hasSerial === false || !Array.isArray(upload.data?.devices)) continue;
    for (const row of upload.data.devices) {
      const serial=serialKey(row.serial);
      if (!serial || isSummaryLabel(row.serial) || isSummaryLabel(row.model)) continue;
      if (!devices.has(serial)) devices.set(serial,new Map());
      const months=devices.get(serial);
      if (!months.has(upload.period)) months.set(upload.period,{mono:null,color:null});
      const month=months.get(upload.period);
      for (const field of ['mono','color']) {
        if (typeof row[field]==='number' && Number.isFinite(row[field])) month[field]=(month[field]??0)+row[field];
      }
    }
  }
  const result = new Map();
  for (const [serial,months] of devices) {
    const rows=[...months.values()], average=field=>{const values=rows.map(row=>row[field]).filter(value=>value!==null);return values.length?values.reduce((sum,value)=>sum+value,0)/values.length:null;};
    result.set(serial,{mono:average('mono'),color:average('color'),months:months.size});
  }
  return result;
}
