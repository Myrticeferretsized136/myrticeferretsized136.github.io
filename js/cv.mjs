// CV counts only artifact substats, in percentage points.
export const slots = ['Flower','Plume','Sands','Goblet','Circlet'];
export function artifactCV(artifact) {
  if (!Array.isArray(artifact?.substats)) return null;
  let cv = 0;
  for (const [label, raw] of artifact.substats) {
    const key = String(label).toUpperCase().replace(/[^A-Z]/g,'');
    const weight = key === 'CRITRATE' ? 2 : key === 'CRITDMG' || key === 'CRITDAMAGE' ? 1 : 0;
    if (!weight) continue;
    const value = Number(String(raw).trim().replace(/%$/, ''));
    if (!Number.isFinite(value) || value < 0 || raw == null || String(raw).trim() === '') return null;
    cv += weight * value;
  }
  return Math.round(cv * 10) / 10;
}
export function artifactRating(cv) {
  return cv == null ? '—' : cv >= 50 ? 'Godlike' : cv >= 40 ? 'Elite' : cv >= 30 ? 'Excellent' : cv >= 20 ? 'Good' : cv >= 10 ? 'Average' : 'Poor';
}
export function buildCV(build) {
  const values = slots.map(slot => artifactCV(build?.artifacts?.[slot]));
  return values.some(value => value === null) ? null : Math.round(values.reduce((a,b)=>a+b,0)*10)/10;
}
export function rankBuilds(builds) {
  return builds.map(build => ({build, cv: buildCV(build)})).filter(row => row.cv !== null).sort((a,b)=>b.cv-a.cv).map((row,i,rows)=>({...row, rank: i && row.cv === rows[i-1].cv ? rows.findIndex(r=>r.cv===row.cv)+1 : i+1}));
}
