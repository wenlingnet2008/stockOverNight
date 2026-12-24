// Convert only using the distribution effective as of the signal date.
// Announcements in the snapshot use ten pre-distribution shares as the unit.
export function splitRatio(ex){
  const content=ex?.FHcontent??'';
  const changes=[...content.matchAll(/[送转](?:增)?([0-9.]+)股/g)];
  return 1+changes.reduce((s,m)=>s+Number(m[1]),0)/10;
}
export function comparableVolumes(last,current){
  let factor=splitRatio(current.ex);
  return [...last].reverse().map(b=>{
    const result={...b,volume:b.volume*factor};
    factor*=splitRatio(b.ex);
    return result;
  }).reverse();
}
