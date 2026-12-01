import { serialKey } from './device-averages';

// Device Details uses the latest invoice's devices and selected-period averages.
export function reviewUtilization(devices, averages) {
 const seen=new Set(),rows=[];
 for(const device of devices) {
  const key=serialKey(device.serial);if(!key||seen.has(key))continue;seen.add(key);
  const usage=averages.get(key),model=device.model||'';
  const nonPrinting=/scanner|digital sender/i.test(model)&&!/printer|\bmfp\b/i.test(model);
  const rmpv=device.referenceRmpv??null;
  const match=device.referenceMatch||'No fleet match';
  const mono=usage?.mono,color=usage?.color;
  const validMono=Number.isFinite(mono)&&mono>=0,validColor=Number.isFinite(color)&&color>=0;
  const pages=validMono||validColor?(validMono?mono:0)+(validColor?color:0):null;
  const ratio=!nonPrinting&&pages!=null&&Number.isFinite(rmpv)&&rmpv>0?pages/rmpv:null;
  const category=nonPrinting?'Non-printing':ratio==null?'Unknown':ratio<0.3?'Low utilization':ratio<=1?'Optimization':'High utilization';
  rows.push({device:{...device,productNumber:device.fleetSku||device.referenceProductNumber,averagePages:pages,recommendedPages:rmpv,referenceMatch:match},ratio,category});
 }
 return rows.sort((a,b)=>a.ratio==null?(b.ratio==null?a.device.serial.localeCompare(b.device.serial):1):b.ratio==null?-1:b.ratio-a.ratio||a.device.serial.localeCompare(b.device.serial));
}
