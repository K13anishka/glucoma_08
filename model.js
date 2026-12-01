export const tests = [
  ['SAP', 'Standard automated perimetry', ['24-2', '30-2']],
  ['SWAP', 'Short-wavelength automated perimetry', ['Blue on yellow']],
  ['CST', 'Contrast sensitivity test', ['Two rings']],
  ['GDT', 'Glare disability test', ['Matched conditions']],
  ['PARA', 'Paracentral field', ['10-2']],
  ['HEMI', 'Hemifield assessment', ['Nasal', 'Temporal']],
  ['FDT', 'Frequency doubling simulation', ['Static gratings']],
  ['KINETIC', 'Kinetic perimetry', ['8 meridians']],
].map(([id, name, variants], i) => ({id, name, variants, group: i < 4 ? 'Core' : 'Specialized'}));
export const eyes = eye => eye === 'both' ? ['right', 'left'] : [eye];
export function validate({name, age, eye}) {
  return {
    ...(name.trim().length < 2 && {name: 'Enter at least two characters.'}),
    ...(!Number.isInteger(Number(age)) || Number(age) < 5 || Number(age) > 110 ? {age: 'Enter a whole number from 5 to 110.'} : {}),
    ...(!['right','left','both'].includes(eye) && {eye:'Choose an eye to test.'}),
  };
}
export function lattice(spacing, offset, radius) {
  const points = [];
  const edge = Math.floor((radius - offset) / spacing) * spacing + offset;
  for (let y = -edge; y <= edge; y += spacing)
    for (let x = -edge; x <= edge; x += spacing)
      if (Math.hypot(x,y) <= radius && (x || y)) points.push({x,y});
  return points;
}
const radial = (radius, n) => Array.from({length:n}, (_, angle) => ({
  x: +(radius * Math.cos(angle * 2 * Math.PI / n)).toFixed(3),
  y: +(radius * Math.sin(angle * 2 * Math.PI / n)).toFixed(3), angle,
}));
export function layout(id, variant, eye = 'right') {
  if (id === 'KINETIC') return radial(30,8);
  if (id === 'PARA') return lattice(2,0,10);
  if (id === 'CST') return [...radial(10,8), ...radial(20,8)];
  if (id === 'FDT') return [{x:0,y:0}, ...radial(15,4)];
  const grid = lattice(6,3, variant === '30-2' ? 30 : 24);
  if (id === 'HEMI') {
    const left = (eye === 'right') === (variant === 'Nasal');
    return grid.filter(({x}) => left ? x < 0 : x > 0);
  }
  return grid;
}
export function plan(id, variant, eye, random = Math.random) {
  const grid = layout(id,variant,eye);
  const count = id === 'CST' || id === 'GDT' ? 4 : 5;
  const locations = ['KINETIC','FDT'].includes(id) ? grid :
    Array.from({length:count}, (_, i) => grid[Math.floor((i + random()) * grid.length / count)]);
  const primary = locations.flatMap(({x,y,angle}, i) => {
    const stimulus = id === 'CST' ? [.05,.1,.2,.4][i%4] : id === 'SAP' || id === 'PARA' || id === 'HEMI' ? [15,20,25,30][i%4] : null;
    return (id === 'GDT' ? ['without glare','with glare'] : ['standard']).map(condition => ({
      id, variant, eye, x, y, angle:angle ?? null, stimulus, condition, category:'primary',
    }));
  });
  if (id === 'KINETIC') return [...primary.slice(0,4), {...primary[0], category:'catch', x:null,y:null}, ...primary.slice(4)];
  return [...primary.slice(0,3), {...primary[0], category:'catch',x:null,y:null},
    ...primary.slice(3), {...primary[0], category:'check', stimulus: id === 'CST' ? .4 : primary[0].stimulus === null ? null : 15}];
}
export const windowMs = trial => trial.id === 'KINETIC' ? 5500 : 1200;
export function kineticPosition(trial, elapsed) {
  const fraction = Math.max(0, 1 - elapsed * .006 / 30);
  return {x: trial.x * fraction, y: trial.y * fraction};
}
export function responseAllowed(trial, elapsed, repeat, recorded) {
  return !repeat && !recorded && elapsed >= 150 && elapsed < windowMs(trial);
}
export function stats(trials) {
  const primary = trials.filter(t => t.category === 'primary');
  const seen = primary.filter(t => t.responseTime !== null);
  const catchTrials = trials.filter(t => t.category === 'catch');
  const checks = trials.filter(t => t.category === 'check');
  return {seen:seen.length, total:primary.length,
    mean:seen.length ? Math.round(seen.reduce((sum,t) => sum + t.responseTime,0) / seen.length) : null,
    fp:catchTrials.filter(t => t.responseTime !== null).length, fpTotal:catchTrials.length,
    fn:checks.filter(t => t.responseTime === null).length, fnTotal:checks.length};
}
export function storeRuns(storage, incoming) {
  const entries = new Map(readRuns(storage).map(run => [run.id,run]));
  incoming.forEach(run => entries.set(run.id,run));
  storage.setItem('glaucometric-runs-v1', JSON.stringify([...entries.values()]));
}
export function readRuns(storage) {
  try { return JSON.parse(storage.getItem('glaucometric-runs-v1')) ?? []; }
  catch { return []; }
}
