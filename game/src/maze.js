// Maze generation, seeded randomness and BFS pathfinding for Tidechart Labyrinth.
// Pure logic, no DOM: the same functions drive gameplay, click-to-walk, wisp patrols,
// hint routing and the deterministic screenshot setups.

/** Deterministic PRNG (mulberry32) so a seed always grows the same labyrinth. */
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable per-cell hash in [0,1) for decoration placement (trees, moss, flowers). */
export function cellHash(x, y, salt = 0) {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt + 7, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const key = (x, y) => `${x},${y}`;

/**
 * Grow a labyrinth on an odd-sized grid with an iterative recursive backtracker,
 * then braid a few loops so routes can be re-planned when the tide floods a corridor.
 * Returns walls as a Set of "x,y" plus the list of open floor cells.
 */
export function generateMaze(cols, rows, rng, braid = 0.09) {
  const walls = new Set();
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) walls.add(key(x, y));
  const visited = new Set([key(1, 1)]);
  walls.delete(key(1, 1));
  const stack = [[1, 1]];
  const dirs = [[2, 0], [-2, 0], [0, 2], [0, -2]];
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = dirs
      .map(([dx, dy]) => [cx + dx, cy + dy, cx + dx / 2, cy + dy / 2])
      .filter(([nx, ny]) => nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && !visited.has(key(nx, ny)));
    if (!options.length) { stack.pop(); continue; }
    const [nx, ny, wx, wy] = options[Math.floor(rng() * options.length)];
    walls.delete(key(wx, wy));
    walls.delete(key(nx, ny));
    visited.add(key(nx, ny));
    stack.push([nx, ny]);
  }
  // Braiding: knock through some interior walls that join two corridors.
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (!walls.has(key(x, y))) continue;
      const horiz = !walls.has(key(x - 1, y)) && !walls.has(key(x + 1, y));
      const vert = !walls.has(key(x, y - 1)) && !walls.has(key(x, y + 1));
      if ((horiz || vert) && rng() < braid) walls.delete(key(x, y));
    }
  }
  const floors = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (!walls.has(key(x, y))) floors.push([x, y]);
  return { cols, rows, walls, floors };
}

export const isWall = (maze, x, y) =>
  x < 0 || y < 0 || x >= maze.cols || y >= maze.rows || maze.walls.has(key(x, y));

/** BFS distances from a cell over open floor. Returns a Map "x,y" -> steps. */
export function bfsDistances(maze, sx, sy) {
  const dist = new Map([[key(sx, sy), 0]]);
  const queue = [[sx, sy]];
  for (let head = 0; head < queue.length; head++) {
    const [cx, cy] = queue[head];
    const d = dist.get(key(cx, cy));
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (isWall(maze, nx, ny) || dist.has(key(nx, ny))) continue;
      dist.set(key(nx, ny), d + 1);
      queue.push([nx, ny]);
    }
  }
  return dist;
}

/** Shortest path (list of cells, start excluded, goal included) or null if unreachable. */
export function findPath(maze, sx, sy, gx, gy) {
  if (isWall(maze, gx, gy)) return null;
  const prev = new Map([[key(sx, sy), null]]);
  const queue = [[sx, sy]];
  for (let head = 0; head < queue.length; head++) {
    const [cx, cy] = queue[head];
    if (cx === gx && cy === gy) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (isWall(maze, nx, ny) || prev.has(key(nx, ny))) continue;
      prev.set(key(nx, ny), [cx, cy]);
      queue.push([nx, ny]);
    }
  }
  if (!prev.has(key(gx, gy))) return null;
  const path = [];
  let cur = [gx, gy];
  while (cur && !(cur[0] === sx && cur[1] === sy)) {
    path.push(cur);
    cur = prev.get(key(cur[0], cur[1]));
  }
  return path.reverse();
}

/** The reachable floor cell farthest (by BFS) from the start: where the exit gate stands. */
export function farthestCell(maze, sx, sy) {
  const dist = bfsDistances(maze, sx, sy);
  let best = [sx, sy], bestD = -1;
  for (const [x, y] of maze.floors) {
    const d = dist.get(key(x, y)) ?? -1;
    if (d > bestD) { bestD = d; best = [x, y]; }
  }
  return { cell: best, distance: bestD, dist };
}

/**
 * Scatter Tide Shards on rewarding spots: dead ends first, then far cells,
 * always spread apart so charting the whole map is worthwhile.
 */
export function placeShards(maze, count, rng, start, exit, dist) {
  const degree = ([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .filter(([dx, dy]) => !isWall(maze, x + dx, y + dy)).length;
  const candidates = maze.floors
    .filter(([x, y]) => !(x === start[0] && y === start[1]) && !(x === exit[0] && y === exit[1]))
    .map((cell) => ({
      cell,
      score: (degree(cell) === 1 ? 100 : 0) + (dist.get(key(cell[0], cell[1])) ?? 0) + rng() * 14,
    }))
    .sort((a, b) => b.score - a.score);
  const picked = [];
  for (const { cell } of candidates) {
    if (picked.length >= count) break;
    if (picked.some(([px, py]) => Math.abs(px - cell[0]) + Math.abs(py - cell[1]) < 5)) continue;
    picked.push(cell);
  }
  // Relax the spacing rule rather than ever shipping a depth with too few shards.
  for (const { cell } of candidates) {
    if (picked.length >= count) break;
    if (!picked.some(([px, py]) => px === cell[0] && py === cell[1])) picked.push(cell);
  }
  return picked.map(([x, y], i) => ({ x, y, id: i, taken: false }));
}

/** Low-lying floor cells the tide can flood, chosen away from the start so spawns stay dry. */
export function placeLowCells(maze, rng, start, fraction = 0.16) {
  const low = new Set();
  for (const [x, y] of maze.floors) {
    if (Math.abs(x - start[0]) + Math.abs(y - start[1]) < 4) continue;
    if (rng() < fraction) low.add(key(x, y));
  }
  return low;
}
