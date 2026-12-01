const names=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const months=['january','february','march','april','may','june','july','august','september','october','november','december'];

// Return a period only if the filename identifies one unambiguous month.
export function filenamePeriod(filename) {
 const stem=String(filename||'').replace(/\.xlsx$/i,'').toLowerCase(),found=new Set();
 const add=(year,month)=>{if(year>=2000&&year<=2099&&month>=1&&month<=12)found.add(`${year}-${String(month).padStart(2,'0')}`);};
 const expand=y=>y.length===2?2000+Number(y):Number(y);
 for(const match of stem.matchAll(/(?:^|[^a-z])([a-z]+)[\s._-]*(20\d{2}|\d{2})(?!\d)/g)) {
  const name=match[1],index=months.indexOf(name),short=names.indexOf(name);if(index>=0||short>=0)add(expand(match[2]),(index>=0?index:short)+1);
 }
 for(const match of stem.matchAll(/(?:^|[^\d])(?<!\d[._-])(20\d{2})[\s._-]+(0?[1-9]|1[0-2])(?!\d|[._-]\d)/g))add(Number(match[1]),Number(match[2]));
 for(const match of stem.matchAll(/(?:^|[^\d])(?<!\d[._-])(0?[1-9]|1[0-2])[\s._-]+(20\d{2}|\d{2})(?!\d|[._-]\d)/g))add(expand(match[2]),Number(match[1]));
 return found.size===1?[...found][0]:null;
}
