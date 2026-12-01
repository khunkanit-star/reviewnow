export function caseChartPeriods(months,from,to) {
 const byPeriod=new Map((months||[]).map(item=>[item.period,item]));
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(from||'')||!/^\d{4}-(0[1-9]|1[0-2])$/.test(to||'')||from>to)return [];
 const [startYear,startMonth]=from.split('-').map(Number),[endYear,endMonth]=to.split('-').map(Number);
 const start=startYear*12+startMonth-1,end=endYear*12+endMonth-1,items=[];
 for(let n=start;n<=end;n++){const period=`${Math.floor(n/12)}-${String(n%12+1).padStart(2,'0')}`;items.push(byPeriod.get(period)||{period,count:null,responsePercent:null});}
 return items;
}
