// The three depths of the Tidechart Labyrinth: each is larger, holds more Tide
// Shards, more patrolling wisps and a faster, higher tide than the last.

export const DEPTHS = [
  {
    name: 'Depth I — Shallow Garden',
    cols: 23, rows: 17, shards: 3, wisps: 1,
    tidePeriod: 30, tideHeight: 0.55, wispSpeed: 1.55,
    par: 75,
    sky: ['#2b2a55', '#7a4468', '#e08a5a'],
    wallTop: '#5d6b8a', wallFace: '#39415e', moss: '#4f9d72',
    floorA: '#cdbb96', floorB: '#bfa87f', accent: '#ffd98a',
  },
  {
    name: 'Depth II — Drowned Court',
    cols: 29, rows: 21, shards: 4, wisps: 2,
    tidePeriod: 26, tideHeight: 0.72, wispSpeed: 1.85,
    par: 110,
    sky: ['#1d2b52', '#4a4a7d', '#c96f63'],
    wallTop: '#54657f', wallFace: '#2f3a52', moss: '#3f9d8a',
    floorA: '#c3b294', floorB: '#ae9a74', accent: '#8ef0d2',
  },
  {
    name: 'Depth III — The Sunken Chart',
    cols: 35, rows: 25, shards: 5, wisps: 3,
    tidePeriod: 22, tideHeight: 0.88, wispSpeed: 2.15,
    par: 150,
    sky: ['#141d42', '#37356e', '#a8556b'],
    wallTop: '#4a5a78', wallFace: '#27324a', moss: '#35b08f',
    floorA: '#b7a888', floorB: '#a08d68', accent: '#ffe9a3',
  },
];

export const HINTS_PER_DEPTH = 3;
export const WISP_PENALTY_SECONDS = 5;

/** Letter grade for a finished chart, from total time against the summed pars. */
export function gradeFor(totalSeconds, totalPar) {
  const ratio = totalSeconds / totalPar;
  if (ratio <= 0.75) return { grade: 'S', title: 'Master Cartographer' };
  if (ratio <= 1.0) return { grade: 'A', title: 'Tidechart Adept' };
  if (ratio <= 1.4) return { grade: 'B', title: 'Steady Surveyor' };
  if (ratio <= 1.9) return { grade: 'C', title: 'Damp Apprentice' };
  return { grade: 'D', title: 'Thoroughly Soaked' };
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
