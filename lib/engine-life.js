const number=value=>{
 if(value==null||String(value).trim()==='')return null;
 const raw=String(value).trim();
 if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(raw))return null;
 const n=Number(raw.replace(/,/g,''));return Number.isFinite(n)?n:null;
};
export function engineLifeUtilization(pages,engineLife) {
 const printed=number(pages),capacity=number(engineLife);
 return printed!=null&&capacity!=null&&capacity>0?printed/capacity:null;
}
