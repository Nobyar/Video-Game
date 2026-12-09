import type { Viaduct } from '../viaduct';
/**
 * Layout types shared by the simulation and the views. Metres, +Y up, x east, z south
 * (north is -Z). Ground is flat at y = 0; sidewalk curbs are visual only until terrain arrives.
 */
export type FootprintKind = 'tower' | 'hero' | 'bank' | 'club' | 'casino' | 'garage' | 'storefront' | 'cafe' | 'apartments' | 'house' | 'market' | 'fuel' | 'beachclub' | 'base';

export interface Footprint {
  id: string;
  /** Centre. */
  x: number;
  z: number;
  /** Size along X and Z. */
  w: number;
  d: number;
  /** Roof height. */
  h: number;
  /** What the building is, for the kit's facade style and for gameplay (bank, garage). */
  kind: FootprintKind;
  /** Signage name for landmarks. */
  name?: string;
  /** Pre-fractured into chunks that vehicles (and later weapons) can break. */
  destructible?: boolean;
  /** The face that is the building's front, where it has no road to say so: its door, canopy and signs go there. */
  front?: 'n' | 'e' | 's' | 'w';
  /** Walk-in: drawn and collided by its own module (Lantern Point's mansions, estates/houses.ts), not as a solid kit block. */
  open?: boolean;
  /** Drawn by a mesh of its own (not the kit): the kit's city and its far shell leave it out. Collision and the map still use the footprint. */
  bespoke?: boolean;
  /** Its glass can't be shot or blown out (no breakable panes): the casino's gold curtain wall, until buildings get their own destruction. */
  unbreakableGlass?: boolean;
}

export interface Road {
  /** 'ns' runs along Z, 'ew' along X. */
  axis: 'ns' | 'ew';
  /** Centre line offset (x for ns, z for ew). */
  at: number;
  width: number;
  /** Where it runs along its axis (z for ns, x for ew). */
  from: number;
  to: number;
  /**
   * A dead end that finishes in a turning circle (a cul-de-sac) at this end, not at a crossing. The circle's
   * centre stands CUL_DE_SAC_RADIUS back from the end, on the centre line.
   */
  culDeSac?: 'from' | 'to';
  /** Where its lamp spacing counts from (a road cut back from the shore keeps its lamps where they stood). */
  lampAnchor?: number;
  /** Traffic's lane centre from the centre line (m), when it isn't the town streets' 2.5: a wide road's outer lane. */
  laneOffset?: number;
  /** Traffic's cruising speed on it (m/s), when it isn't the town's. */
  speed?: number;
  /** Free-flowing nodes along it (a highway's ramp diverges and merges): traffic carries on or takes a ramp, no signals. */
  nodes?: readonly number[];
  /**
   * Carries the highway's own traffic, not the city's (lanes.ts `highway`): the airport island's roads, reached only by
   * the interchange's ramps, so city cars never wander out there.
   */
  highway?: boolean;
  /** Passes under the highways on structure (Cayo Pilar's streets under the deck): no crossing with them for traffic. */
  underpass?: boolean;
}

/**
 * A one-lane ramp on a viaduct (the airport interchange): traffic drives its centreline from `laneFrom` to `laneTo`
 * along it (m), and its ends join the nearest lanes heading the same way (a highway's lane past a node, an island road's
 * end at the landing).
 */
export interface Ramp {
  viaduct: Viaduct;
  laneFrom: number;
  laneTo: number;
  /** Top speed on it (m/s); the curves set lower ones (lanes.ts). */
  speed: number;
  /**
   * Its start is straight on from a street's signalled junction (the Mudshark Tunnel off street 61): traffic waits there
   * for the light as for any way on. Otherwise the lane joining it becomes free-flowing (a highway's diverge).
   */
  signalled?: boolean;
}

/** Radius of a cul-de-sac's turning circle, to its kerb. */
export const CUL_DE_SAC_RADIUS = 8;

/** Axis-aligned playable area. An invisible wall stands at each edge. */
export interface Bounds {
  west: number;
  east: number;
  north: number;
  south: number;
}

/** A piece of ground: an island, a beach, or a bridge deck. Where two touch, people and cars cross; elsewhere the edge is the shore. */
export interface Land extends Bounds {
  name: string;
  /** 'isle': a natural island with an irregular coast (`outline`) and a beach all round; its bounds are the outline's box. */
  kind: 'land' | 'sand' | 'bridge' | 'isle';
  /** An isle's shoreline: a closed polygon, counter-clockwise in x/z. Inside it the ground is at street level. */
  outline?: readonly (readonly [number, number])[];
  /** A timber deck on piles (the marina's piers): walkable land, but the water runs under it, so no surf foams along it. */
  piled?: boolean;
  /** Water let into an isle's ground: Fort Boomer's moat (basinGround). */
  basin?: Basin;
  /** Canals cut into an isle's ground: Cayo Pilar's (canalGround). */
  canals?: Canals;
  /** Seen through the water with a shelf of its own, not merged with a land it touches (the Mudshark portal island). */
  ownShelf?: boolean;
}

/**
 * A moat: a ring between two regular polygons round the same centre, its banks sloping down from street level to a flat
 * floor, held at `surface` by its own water (pools.ts). Pure data, so the ground, the colliders and the drawing all
 * read the same shape.
 */
export interface Basin {
  x: number;
  z: number;
  sides: number;
  /** The first side's outward normal, as a heading from north (-z) toward east (+x), rad. */
  turn: number;
  /** The ring's inner and outer edges: their distance from the centre to the middle of a side (apothem), m. */
  inner: number;
  outer: number;
  /** The water's level, the floor's, and how steeply the banks fall from either edge (drop per metre). */
  surface: number;
  floor: number;
  bank: number;
  /** Strips left at street level across the ring (causeways to a gate). */
  dry?: readonly Bounds[];
  /**
   * The ring's inner edge where it isn't the regular polygon at `inner` (a star fort's bastions): a closed polygon in
   * world x/z, which must lie inside the outer edge. `inner` is then the least apothem it reaches.
   */
  scarp?: readonly (readonly [number, number])[];
}

/**
 * Straight canals cut into an isle's ground (Cayo Pilar's, pilar-canals.ts): rectangles of water between vertical
 * seawalls, held at `surface` by their own water (pools.ts), over a flat floor. Rectangles may meet edge to edge (a
 * junction). Their edges lie on the isle's heightfield grid (viaduct-physics.ts isleField), so the field's slope down
 * from the bank to the floor is all inside the canal, under the water, and none of the bank dips.
 */
export interface Canals {
  rects: readonly CanalRect[];
  surface: number;
  floor: number;
  /** The rectangles' union's outer edge, a simple polygon (the ground is cut away inside it, then the islets drawn back). */
  outline: readonly (readonly [number, number])[];
  /** Ground the canals ring all round, inside the outline. */
  islets: readonly Bounds[];
}

/** A canal's rectangle, and the slipways at its ends: the floor rising `length` metres to the bank's level at that side. */
export interface CanalRect extends Bounds {
  ramps?: readonly { side: 'n' | 's' | 'e' | 'w'; length: number }[];
}

/** The canal floor's height at (x, z), or undefined outside every canal (or on its edge). */
export function canalGround(c: Canals, x: number, z: number): number | undefined {
  for (const r of c.rects) {
    if (!(x > r.west && x < r.east && z > r.north && z < r.south)) continue;
    let y = c.floor;
    for (const ramp of r.ramps ?? []) {
      const d = ramp.side === 'w' ? x - r.west : ramp.side === 'e' ? r.east - x : ramp.side === 'n' ? z - r.north : r.south - z;
      if (d < ramp.length) y = Math.max(y, c.floor * (d / ramp.length));
    }
    return y;
  }
  return undefined;
}

/** An isle's own ground at (x, z) where water is cut into it (a moat's banks and floor, a canal's floor), else undefined. */
export function cutGround(l: Land, x: number, z: number): number | undefined {
  return (l.basin && basinGround(l.basin, x, z)) ?? (l.canals && canalGround(l.canals, x, z)) ?? undefined;
}

/** How far (x, z) lies out from a basin's centre, measured square to its sides (an apothem for a point on an edge). */
export function basinReach(b: Basin, x: number, z: number): number {
  const dx = x - b.x;
  const dz = z - b.z;
  let s = -Infinity;
  for (let k = 0; k < b.sides; k++) {
    const a = b.turn + (k * 2 * Math.PI) / b.sides;
    s = Math.max(s, dx * Math.sin(a) - dz * Math.cos(a));
  }
  return s;
}

/** The ground's height in a basin at (x, z), or undefined outside its ring (or on a causeway across it). */
export function basinGround(b: Basin, x: number, z: number): number | undefined {
  // Cheap reject first: past the ring's corners (outer / cos(pi / sides)) nothing is in it. Callers ask everywhere.
  const dx = x - b.x;
  const dz = z - b.z;
  const corner = b.outer / Math.cos(Math.PI / b.sides);
  if (dx * dx + dz * dz >= corner * corner) return undefined;
  const s = basinReach(b, x, z);
  if (s <= b.inner || s >= b.outer) return undefined;
  // Out from the inner edge: square to the polygon's sides, or the distance to a scarp's outline.
  const fromInner = b.scarp ? polygonDistance(b.scarp, x, z) : s - b.inner;
  if (fromInner <= 0) return undefined;
  if (b.dry?.some((r) => x >= r.west && x <= r.east && z >= r.north && z <= r.south)) return undefined;
  return Math.max(b.floor, -Math.min(fromInner, b.outer - s) * b.bank);
}

/** A basin's inner edge as a polygon: its scarp, or the regular polygon at `inner`. */
export const basinInner = (b: Basin): readonly (readonly [number, number])[] => b.scarp ?? basinPolygon(b, b.inner);

/**
 * A closed polygon moved out by `d` (in by a negative d) square to each of its sides, its corners mitred: each
 * corner where its two sides' moved lines cross. Either winding.
 */
export function offsetPolygon(poly: readonly (readonly [number, number])[], d: number): [number, number][] {
  const n = poly.length;
  // A side's outward normal: (dz, -dx) on a polygon of positive signed area, flipped on the other winding.
  const sign = signedAreaOf(poly) > 0 ? 1 : -1;
  const normal = (i: number): [number, number] => {
    const p = poly[i]!;
    const q = poly[(i + 1) % n]!;
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return [(sign * (q[1] - p[1])) / len, (-sign * (q[0] - p[0])) / len];
  };
  return poly.map((p, i) => {
    const a = normal((i + n - 1) % n);
    const b = normal(i);
    const k = d / (1 + a[0] * b[0] + a[1] * b[1]);
    return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k];
  });
}

/** The box round a basin's ring. */
export function basinBox(b: Basin): Bounds {
  const xs = basinPolygon(b, b.outer).map((p) => p[0]);
  const zs = basinPolygon(b, b.outer).map((p) => p[1]);
  return { west: Math.min(...xs), east: Math.max(...xs), north: Math.min(...zs), south: Math.max(...zs) };
}

/** A regular polygon's corners, `apothem` from its centre, in the basin's frame (counter-clockwise in x/z). */
export function basinPolygon(b: Pick<Basin, 'x' | 'z' | 'sides' | 'turn'>, apothem: number): [number, number][] {
  const r = apothem / Math.cos(Math.PI / b.sides);
  const out: [number, number][] = [];
  for (let k = 0; k < b.sides; k++) {
    // Corners sit half a side's turn either side of each side's normal.
    const a = b.turn - Math.PI / b.sides + (k * 2 * Math.PI) / b.sides;
    out.push([b.x + r * Math.sin(a), b.z - r * Math.cos(a)]);
  }
  return signedAreaOf(out) < 0 ? out.reverse() : out;
}

const signedAreaOf = (poly: readonly (readonly [number, number])[]): number => {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x0, z0] = poly[i]!;
    const [x1, z1] = poly[(i + 1) % poly.length]!;
    a += x0 * z1 - x1 * z0;
  }
  return a;
};

export interface Pose {
  x: number;
  z: number;
  yaw: number;
}

/** A boat's mooring: where it lies and which hull (VehicleModel; missing means the Paloma cruiser). */
export interface Mooring extends Pose {
  model?: number;
  /** An F-35B lined up for a runway take-off: it starts with the nozzle aft (wing-borne), not set for hover. */
  runway?: boolean;
}

export interface BlockLayout {
  /** The box round every land, for anything that needs the world's extent. */
  bounds: Bounds;
  /** The ground itself. Everything else (roads, buildings, people) stands on one of these. */
  lands: Land[];
  roads: Road[];
  sidewalk: number;
  buildings: Footprint[];
  spawn: Pose;
  /** Parked land vehicles; `model` (VehicleModel) for a Humvee or a tank, else a car. */
  vehicles: (Pose & { model?: number })[];
  /** Boats moored in the bay (water.ts). */
  boats?: Mooring[];
  /** Aircraft parked at the military base (aircraft.ts; `model` is the VehicleModel, from 7). */
  aircraft?: Mooring[];
  /** Street lamps on the curbs; yaw points the arm over the road. Visual only until props get collision. */
  lamps: Pose[];
  /** Roads on structure (viaduct.ts): the Isla Larga highway, its ramps and the airport spur. */
  viaducts?: Viaduct[];
  /**
   * Roads carried on viaducts (the Isla Larga highway), as straight roads for traffic lanes and the map only: they meet
   * the streets at crossings like any road, but have no sidewalks, kerbs, lamps or street furniture of their own.
   */
  highways?: Road[];
  /** The interchange's ramps, for traffic (their viaducts are in `viaducts` too). */
  ramps?: Ramp[];
}

const LAMP_SPACING = 20;

/** Lamps along both curbs of every road, kept clear of intersections and buildings. */
export function curbLamps(roads: Road[], buildings: Footprint[]): Pose[] {
  const lamps: Pose[] = [];
  for (const road of roads) {
    // Only roads that reach this one (another island's road can sit on the same line far off).
    const crossings = roads
      .filter((r) => r.axis !== road.axis && road.at >= r.from - road.width / 2 && road.at <= r.to + road.width / 2)
      .map((r) => [r.at - r.width / 2 - 2, r.at + r.width / 2 + 2] as const);
    for (const side of [-1, 1]) {
      const offset = road.at + side * (road.width / 2 + 0.6);
      // Not inside a cul-de-sac's turning circle.
      let first = road.from + (road.culDeSac === 'from' ? 2 * CUL_DE_SAC_RADIUS + 1 : 10);
      if (road.lampAnchor !== undefined) first = road.lampAnchor + Math.ceil((first - road.lampAnchor) / LAMP_SPACING - 1e-9) * LAMP_SPACING;
      const last = road.to - (road.culDeSac === 'to' ? 2 * CUL_DE_SAC_RADIUS + 1 : 6);
      for (let t = first; t <= last; t += LAMP_SPACING) {
        if (crossings.some(([a, b]) => t > a && t < b)) continue;
        const x = road.axis === 'ns' ? offset : t;
        const z = road.axis === 'ns' ? t : offset;
        if (buildings.some((b) => Math.abs(x - b.x) < b.w / 2 + 0.5 && Math.abs(z - b.z) < b.d / 2 + 0.5)) continue;
        // Yaw turns the arm (local -Z) towards the road centre.
        if (road.axis === 'ns') lamps.push({ x, z, yaw: side > 0 ? Math.PI / 2 : -Math.PI / 2 });
        else lamps.push({ x, z, yaw: side > 0 ? 0 : Math.PI });
      }
    }
  }
  return lamps;
}

/** True when (x, z) is on some land, at least `margin` in from its shore. Land that touches other land has no shore there. */
export function onLand(layout: Pick<BlockLayout, 'lands'>, x: number, z: number, margin = 0): boolean {
  return layout.lands.some((l) => {
    if (x < l.west || x > l.east || z < l.north || z > l.south) return false;
    if (margin <= 0) return true;
    // Near an edge, it counts only if the ground carries on past it (a neighbouring land).
    const ok = (px: number, pz: number) => layout.lands.some((m) => px >= m.west && px <= m.east && pz >= m.north && pz <= m.south);
    return ok(x - margin, z) && ok(x + margin, z) && ok(x, z - margin) && ok(x, z + margin);
  });
}

/** A straight piece of shoreline: where land meets water. `axis` 'x' runs along X at z = `at`. */
export interface ShoreEdge {
  axis: 'x' | 'z';
  at: number;
  from: number;
  to: number;
  /** Which way the water is: +1 or -1 along the other axis. */
  out: 1 | -1;
}

/** Every land's edges, minus the stretches another land continues across (a causeway's ends, a beach's join). */
/**
 * Where a road leaves the land onto a structure and the seawall stops for it: the Isla Larga highway's mouth on the
 * mainland's east shore (its whole deck, sidewalks and all, z -24.05..6.05; isla-highway.test.ts checks it matches).
 */
export const SEAWALL_OPENINGS: readonly { axis: 'x' | 'z'; at: number; from: number; to: number }[] = [{ axis: 'z', at: 43, from: -24.05, to: 6.05 }];

export function shoreEdges(lands: readonly Land[]): ShoreEdge[] {
  const edges: ShoreEdge[] = [];
  const subtract = (spans: [number, number][], a: number, b: number): [number, number][] =>
    spans.flatMap(([s, e]): [number, number][] => (b <= s || a >= e ? [[s, e]] : [...(a > s ? [[s, a] as [number, number]] : []), ...(b < e ? [[b, e] as [number, number]] : [])]));
  for (const l of lands) {
    // An isle's coast is its outline, all beach: no straight seawalled edges.
    if (l.outline) continue;
    const sides: { axis: 'x' | 'z'; at: number; from: number; to: number; out: 1 | -1 }[] = [
      { axis: 'x', at: l.north, from: l.west, to: l.east, out: -1 },
      { axis: 'x', at: l.south, from: l.west, to: l.east, out: 1 },
      { axis: 'z', at: l.west, from: l.north, to: l.south, out: -1 },
      { axis: 'z', at: l.east, from: l.north, to: l.south, out: 1 },
    ];
    for (const side of sides) {
      let spans: [number, number][] = [[side.from, side.to]];
      for (const o of lands) {
        if (o === l || o.outline) continue;
        // The neighbour covers this edge where it spans the strip just outside it.
        const probe = side.at + side.out * 0.01;
        if (side.axis === 'x' && probe > o.north && probe < o.south) spans = subtract(spans, o.west, o.east);
        if (side.axis === 'z' && probe > o.west && probe < o.east) spans = subtract(spans, o.north, o.south);
      }
      for (const o of SEAWALL_OPENINGS) if (o.axis === side.axis && Math.abs(o.at - side.at) < 1e-6) spans = subtract(spans, o.from, o.to);
      for (const [from, to] of spans) if (to - from > 0.01) edges.push({ ...side, from, to });
    }
  }
  return edges;
}

/** True when a shore edge runs along this land's boundary. */
export function edgeOf(e: ShoreEdge, l: Land): boolean {
  const onSide = e.axis === 'x' ? e.at === l.north || e.at === l.south : e.at === l.west || e.at === l.east;
  const [lo, hi] = e.axis === 'x' ? [l.west, l.east] : [l.north, l.south];
  return onSide && e.from >= lo - 1e-6 && e.to <= hi + 1e-6;
}

/** The box round a set of lands. */
export function landBounds(lands: readonly Land[]): Bounds {
  return {
    west: Math.min(...lands.map((l) => l.west)),
    east: Math.max(...lands.map((l) => l.east)),
    north: Math.min(...lands.map((l) => l.north)),
    south: Math.max(...lands.map((l) => l.south)),
  };
}

/** Signed distance from (x, z) to a closed polygon's boundary: negative inside, positive outside. */
export function polygonDistance(poly: readonly (readonly [number, number])[], x: number, z: number): number {
  let best = Infinity;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const pi = poly[i]!;
    const pj = poly[j]!;
    const xi = pi[0];
    const zi = pi[1];
    const xj = pj[0];
    const zj = pj[1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    const ex = xi - xj;
    const ez = zi - zj;
    const len2 = ex * ex + ez * ez;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - xj) * ex + (z - zj) * ez) / len2)) : 0;
    const dx = x - (xj + ex * t);
    const dz = z - (zj + ez * t);
    // Math.hypot is never below the larger leg, so an edge whose leg already reaches `best` can't be nearer: skipping
    // its hypot (the slow part, on a coast of hundreds of edges) leaves the answer exactly as it was.
    if (Math.abs(dx) >= best || Math.abs(dz) >= best) continue;
    const d = Math.hypot(dx, dz);
    if (d < best) best = d;
  }
  return inside ? -best : best;
}

/**
 * Whether (x, z) is on one of the far natural islands (a land with an outline: Isla Larga, 4.5 km out). Traffic and
 * people are counted and spawned for the city; out there they appear only round a player who goes (docs/PLAN.md).
 */
export function onFarIsland(layout: Pick<BlockLayout, 'lands'>, x: number, z: number): boolean {
  return layout.lands.some((l) => l.outline && insideLand(l, x, z));
}

/** Whether (x, z) is on a land: inside its outline for an isle, its rectangle otherwise. */
export function insideLand(l: Land, x: number, z: number): boolean {
  if (x < l.west || x > l.east || z < l.north || z > l.south) return false;
  if (!l.outline) return true;
  // Most points are well inside or well outside the coast: the land's cell grid answers those without the coast.
  const g = outlineGrid(l);
  const cx = Math.floor((x - l.west) / OUTLINE_CELL);
  const cz = Math.floor((z - l.north) / OUTLINE_CELL);
  const state = g.cells[cx * g.rows + cz];
  if (state === CELL_IN) return true;
  if (state === CELL_OUT) return false;
  return polygonDistance(l.outline, x, z) <= 0;
}

/** The outline grid's cell size (m), and what a cell is: wholly outside the coast, wholly inside, or crossed by it. */
const OUTLINE_CELL = 8;
const CELL_OUT = 0;
const CELL_IN = 1;
const CELL_COAST = 2;

/**
 * Each outlined land's cells over its box, marked outside, inside or coast. A cell no edge of the outline comes into
 * (by the edge's bounding box, so a cell only near one counts as coast too) is all on one side of it, which its middle
 * says; points in coast cells ask the outline itself. So insideLand answers exactly as polygonDistance would, a
 * thousand times faster on Cayo Pilar's 500-point coast (the camp's people and dogs ask it every tick). A pure function
 * of the land (a constant of the layout), worked out once per process, like the isle heightfields.
 */
const OUTLINE_GRIDS = new WeakMap<Land, { rows: number; cells: Uint8Array }>();

function outlineGrid(l: Land): { rows: number; cells: Uint8Array } {
  let g = OUTLINE_GRIDS.get(l);
  if (g) return g;
  const poly = l.outline!;
  const cols = Math.floor((l.east - l.west) / OUTLINE_CELL) + 1;
  const rows = Math.floor((l.south - l.north) / OUTLINE_CELL) + 1;
  const cells = new Uint8Array(cols * rows);
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]!;
    const [xj, zj] = poly[j]!;
    const [c0, c1] = [Math.floor((Math.min(xi, xj) - l.west) / OUTLINE_CELL) - 1, Math.floor((Math.max(xi, xj) - l.west) / OUTLINE_CELL) + 1];
    const [r0, r1] = [Math.floor((Math.min(zi, zj) - l.north) / OUTLINE_CELL) - 1, Math.floor((Math.max(zi, zj) - l.north) / OUTLINE_CELL) + 1];
    for (let c = Math.max(0, c0); c <= Math.min(cols - 1, c1); c++) for (let r = Math.max(0, r0); r <= Math.min(rows - 1, r1); r++) cells[c * rows + r] = CELL_COAST;
  }
  for (let c = 0; c < cols; c++)
    for (let r = 0; r < rows; r++) {
      if (cells[c * rows + r] === CELL_COAST) continue;
      cells[c * rows + r] = polygonDistance(poly, l.west + (c + 0.5) * OUTLINE_CELL, l.north + (r + 0.5) * OUTLINE_CELL) <= 0 ? CELL_IN : CELL_OUT;
    }
  g = { rows, cells };
  OUTLINE_GRIDS.set(l, g);
  return g;
}
