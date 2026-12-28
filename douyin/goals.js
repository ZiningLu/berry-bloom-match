// Compatibility for JS engines released before Object.fromEntries.
export function makeGoalMap(entries){
  const map={};
  for(const [k,v] of entries)map[k]=v;
  return map;
}
