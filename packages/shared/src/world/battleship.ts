import type { StaticBox } from '../casino/geometry';
import { WATER_LEVEL } from '../water';
import { BATTLESHIP_BERTH, NAVAL_PORT } from './naval-port';

/**
 * The battleship moored along Cayo Hierro's south quay (naval-port.ts): a museum-style ship to walk aboard and
 * explore. Up the gangway from the quay to the main deck; three main turrets (two forward, one aft); the
 * superstructure amidships with a wardroom, an upper level and the navigation bridge on top, open decks round it and
 * the funnel behind; and down the forward hatch, the lower deck: a long corridor with rooms off both sides (berths,
 * the mess, the galley, the sickbay, the engine rooms, a magazine).
 *
 * Plan in the ship's own frame: `u` along her length (metres, + toward the bow, which points east), `v` across her
 * (+ to starboard, south; the quay is on her port side, north). She lies along the x axis, so every solid is an
 * axis-aligned box in the world too. Heights are world y (the street is 0, the water WATER_LEVEL).
 *
 * Everything solid is a collider (battleshipStatics): the hull (from the keel, so boats run into it), the decks, the
 * rails, the walls with their doors, the stairs (each tread a block to its height) and the turrets. The client draws
 * the same plan (client battleship-view.ts) with a faired hull over the boxes.
 */

const B = BATTLESHIP_BERTH;

export const BATTLESHIP_NAME = 'Bastion';

export const BATTLESHIP = {
  /** Half her length; the bow is at u = +half. */
  half: B.length / 2,
  /** Half her beam amidships. */
  beam: B.beam / 2,
  /** Keel, the lower deck's floor and the main deck's top. */
  keel: WATER_LEVEL - 9,
  lower: 3.5,
  main: 7,
  /** Deck slab and wall thickness; the deck rails' height. */
  slab: 0.3,
  wall: 0.3,
  hull: 0.4,
  rail: 1.1,
  /** Where her hull is hollow below the main deck (the lower deck), along u. */
  interior: [-75, 65] as const,
  /** The lower deck's corridor: half its width. Doorways are 1.6 wide and 2.2 high. */
  corridor: 1.25,
  door: 1.6,
  doorHead: 2.2,
} as const;

/** World x of a station u, and world z of an offset v. */
export const shipX = (u: number): number => B.x + u;
export const shipZ = (v: number): number => B.z + v;

/**
 * Half the beam at station u at the main deck: a slightly narrower, rounded stern, the full beam amidships and the
 * bow fining to a point over its last 35 m.
 */
export function halfBeam(u: number): number {
  const S = BATTLESHIP;
  if (u <= -80) return 12 + ((Math.max(u, -S.half) + S.half) / 20) * 4;
  if (u <= 65) return S.beam;
  return Math.max(0.6, (S.beam * (S.half - Math.min(u, S.half))) / 35);
}

/** The hull's collision segments: 5 m each, at the mean half-beam over the segment. */
export const SEGMENT = 5;
export function hullSegments(): { u0: number; u1: number; hb: number }[] {
  const out: { u0: number; u1: number; hb: number }[] = [];
  for (let u0 = -BATTLESHIP.half; u0 < BATTLESHIP.half; u0 += SEGMENT) {
    const u1 = u0 + SEGMENT;
    out.push({ u0, u1, hb: (halfBeam(u0) + halfBeam(u1) + 2 * halfBeam((u0 + u1) / 2)) / 4 });
  }
  return out;
}

/** A flight of stairs along u: its lane across (v0..v1), where it starts (u0, rising toward +u), from and to heights. */
export interface ShipStair {
  name: string;
  u0: number;
  v0: number;
  v1: number;
  from: number;
  to: number;
  risers: number;
  run: number;
}
const stair = (name: string, u0: number, v0: number, v1: number, from: number, to: number, risers: number): ShipStair => ({ name, u0, v0, v1, from, to, risers, run: 0.3 });
/** Where a stair's top tread ends (the floor it climbs to carries on from here). */
export const stairEnd = (s: ShipStair): number => s.u0 + (s.risers - 1) * s.run;

/** The superstructure amidships: its two levels' floors and ceilings, and the bridge house on its roof. */
export const SUPERSTRUCTURE = {
  u0: -30,
  u1: 30,
  v: 7,
  /** Level 1 (the wardroom, on the main deck) and level 2's floors; the roof deck round the bridge. */
  floor2: 10.8,
  roof: 14.6,
  /** The bridge house on the roof: its plan, the window sill, the window head and its roof. */
  bridge: { u0: -10, u1: 10, v: 5, sill: 1.1, head: 2.8, top: 3.8 },
  /** The funnel on the roof deck, aft of the bridge house. */
  funnel: { u0: -22, u1: -14, v: 3, top: 26 },
} as const;

/** The stairs: the forward hatch down to the lower deck, and up inside the superstructure. */
export const SHIP_STAIRS: readonly ShipStair[] = [
  stair('hatch', 35, -BATTLESHIP.corridor, BATTLESHIP.corridor, BATTLESHIP.lower, BATTLESHIP.main, 14),
  stair('level-2', -27, -SUPERSTRUCTURE.v + BATTLESHIP.wall, -SUPERSTRUCTURE.v + BATTLESHIP.wall + 1.5, BATTLESHIP.main, SUPERSTRUCTURE.floor2, 15),
  stair('bridge', -8, 2, 3.5, SUPERSTRUCTURE.floor2, SUPERSTRUCTURE.roof, 15),
];

/** A main turret: its station, which way its guns point, its barbette's top and the turret's roof. */
export interface Turret {
  name: string;
  u: number;
  /** 1 the guns point forward, -1 aft. */
  facing: 1 | -1;
  barbette: number;
  top: number;
  /** Half its length and half its width. */
  hu: number;
  hv: number;
}
export const TURRETS: readonly Turret[] = [
  { name: 'A', u: 80, facing: 1, barbette: BATTLESHIP.main + 1.5, top: BATTLESHIP.main + 4.5, hu: 5.5, hv: 5 },
  { name: 'B', u: 56, facing: 1, barbette: BATTLESHIP.main + 3.5, top: BATTLESHIP.main + 6.5, hu: 5.5, hv: 5 },
  { name: 'C', u: -55, facing: -1, barbette: BATTLESHIP.main + 1.5, top: BATTLESHIP.main + 4.5, hu: 5.5, hv: 5 },
];
/** The barbette's half-size (the turret's ring under it). */
export const BARBETTE = 4.5;
/** The main guns' barrels: length out of the turret's face, how many per turret, and their spacing. */
export const MAIN_GUN = { length: 16, count: 3, spacing: 2.6, y: 2 } as const;

/** What a room on the lower deck is fitted out as. */
export type ShipRoomKind = 'berths' | 'mess' | 'galley' | 'sickbay' | 'engine' | 'magazine' | 'stores';
export interface ShipRoom {
  kind: ShipRoomKind;
  u0: number;
  u1: number;
  /** -1 the port (north) side of the corridor, 1 starboard. */
  side: -1 | 1;
  /** The doorway's centre along u. */
  door: number;
}
/** The transverse bulkheads between the lower deck's rooms. */
export const BULKHEADS: readonly number[] = [-75, -55, -35, -15, 5, 25, 45, 65];
const PORT_ROOMS: readonly ShipRoomKind[] = ['engine', 'engine', 'stores', 'mess', 'galley', 'berths', 'magazine'];
const STARBOARD_ROOMS: readonly ShipRoomKind[] = ['engine', 'engine', 'berths', 'mess', 'sickbay', 'berths', 'magazine'];
export const SHIP_ROOMS: readonly ShipRoom[] = BULKHEADS.slice(0, -1).flatMap((u0, i): ShipRoom[] => {
  const u1 = BULKHEADS[i + 1]!;
  return [
    { kind: PORT_ROOMS[i]!, u0, u1, side: -1, door: u0 + 5 },
    { kind: STARBOARD_ROOMS[i]!, u0, u1, side: 1, door: u0 + 5 },
  ];
});

/** The hatch house over the forward stair on the main deck: walled on three sides, open toward the bow (east). */
export const HATCH_HOUSE = { u0: 34.7, u1: 39.2, v: BATTLESHIP.corridor + 0.3, top: BATTLESHIP.main + 2.3 } as const;

/**
 * The gangway: a stair up the quay alongside her (rising east), a landing at deck height, and a bridge from it over the
 * gap onto her main deck through a gap in the port rail.
 */
export const GANGWAY = {
  /** The bridge across, along u. */
  u0: -12,
  u1: -8,
  /** The quay stair's lane (world z) and the landing's far side. */
  z0: NAVAL_PORT.south - 7,
  z1: NAVAL_PORT.south - 4,
  risers: 28,
  run: 0.3,
} as const;
/** World x where the gangway's quay stair starts (its first tread). */
export const GANGWAY_FOOT = shipX(GANGWAY.u0) - (GANGWAY.risers - 1) * GANGWAY.run;

/**
 * Where something crosses a seawall high over it, the seawall's invisible rail (physics.ts, standing well over head
 * height to keep walkers from stepping off the quay) stops under it at `top`: a box in the world, x and z.
 */
export interface RailGap {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  top: number;
}
/** The gangway's bridge over the south quay's wall: the rail there stops under its deck. */
export const GANGWAY_RAIL_GAP: RailGap = { x0: shipX(GANGWAY.u0), x1: shipX(GANGWAY.u1), z0: GANGWAY.z1, z1: shipZ(-BATTLESHIP.beam), top: BATTLESHIP.main - BATTLESHIP.slab - 0.05 };

type Rect = [u0: number, u1: number, v0: number, v1: number];

/** A box in the ship's frame (u, v) at world heights. */
const sbox = (u0: number, u1: number, y0: number, y1: number, v0: number, v1: number): StaticBox => ({
  x: shipX((u0 + u1) / 2),
  y: (y0 + y1) / 2,
  z: shipZ((v0 + v1) / 2),
  hx: (u1 - u0) / 2,
  hy: (y1 - y0) / 2,
  hz: (v1 - v0) / 2,
});

/** A rectangle with holes cut out of it (each hole that overlaps it), as the pieces left. */
export function cut(rect: Rect, holes: readonly Rect[]): Rect[] {
  let rects: Rect[] = [rect];
  for (const h of holes) {
    rects = rects.flatMap(([a, b, c, d]): Rect[] => {
      if (h[1] <= a || h[0] >= b || h[3] <= c || h[2] >= d) return [[a, b, c, d]];
      const [ha, hb, hc, hd] = [Math.max(a, h[0]), Math.min(b, h[1]), Math.max(c, h[2]), Math.min(d, h[3])];
      return ([[a, ha, c, d], [hb, b, c, d], [ha, hb, c, hc], [ha, hb, hd, d]] as Rect[]).filter(([p, q, r, s]) => q - p > 1e-6 && s - r > 1e-6);
    });
  }
  return rects;
}

/** A stair's hole in the floor it climbs to. */
const stairHole = (s: ShipStair): Rect => [s.u0, stairEnd(s) + s.run, s.v0, s.v1];

/** A wall along u at v0..v1 from y0 to y1, with doorways cut out of it ([centre, width, head] each). */
function wallU(u0: number, u1: number, v0: number, v1: number, y0: number, y1: number, doors: readonly [number, number, number][]): StaticBox[] {
  const out: StaticBox[] = [];
  let from = u0;
  for (const [c, w, head] of [...doors].sort((a, b) => a[0] - b[0])) {
    if (c - w / 2 > from) out.push(sbox(from, c - w / 2, y0, y1, v0, v1));
    if (y0 + head < y1) out.push(sbox(c - w / 2, c + w / 2, y0 + head, y1, v0, v1));
    from = c + w / 2;
  }
  if (u1 > from) out.push(sbox(from, u1, y0, y1, v0, v1));
  return out;
}

/** A wall across v at u0..u1 from y0 to y1, with doorways ([centre v, width, head]). */
function wallV(u0: number, u1: number, v0: number, v1: number, y0: number, y1: number, doors: readonly [number, number, number][]): StaticBox[] {
  return wallU(v0, v1, u0, u1, y0, y1, doors).map((b) => {
    // wallU built it with u and v swapped: swap them back.
    const [cu, cv] = [b.x - B.x, b.z - B.z];
    return { x: B.x + cv, y: b.y, z: B.z + cu, hx: b.hz, hy: b.hy, hz: b.hx };
  });
}

/** Each tread of a stair: a block from the floor it starts on up to its own height. */
export function stairBoxes(s: ShipStair): StaticBox[] {
  const rise = (s.to - s.from) / s.risers;
  const out: StaticBox[] = [];
  for (let i = 1; i < s.risers; i++) out.push(sbox(s.u0 + (i - 1) * s.run, s.u0 + i * s.run, s.from, s.from + i * rise, s.v0, s.v1));
  return out;
}

/** The hull, the main deck and its rails. */
function hullBoxes(): StaticBox[] {
  const S = BATTLESHIP;
  const out: StaticBox[] = [];
  const [i0, i1] = S.interior;
  const holes: Rect[] = [stairHole(SHIP_STAIRS[0]!)];
  const segs = hullSegments();
  segs.forEach(({ u0, u1, hb }, k) => {
    if (u0 >= i0 && u1 <= i1) {
      // Hollow: the bottom to the lower deck's floor, the shell's sides up to the main deck.
      out.push(sbox(u0, u1, S.keel, S.lower, -hb, hb));
      out.push(sbox(u0, u1, S.lower, S.main - S.slab, -hb, -hb + S.hull), sbox(u0, u1, S.lower, S.main - S.slab, hb - S.hull, hb));
    } else out.push(sbox(u0, u1, S.keel, S.main - S.slab, -hb, hb));
    for (const [a, b, c, d] of cut([u0, u1, -hb, hb], holes)) out.push(sbox(a, b, S.main - S.slab, S.main, c, d));
    // The rails along each side (the gangway comes aboard through a gap in the port rail)...
    const top = S.main + S.rail;
    for (const [a, b] of cut([u0, u1, 0, 1], [[GANGWAY.u0, GANGWAY.u1, 0, 1]])) out.push(sbox(a, b, S.main, top, -hb, -hb + 0.1));
    out.push(sbox(u0, u1, S.main, top, hb - 0.1, hb));
    // ...across where the next segment is narrower (so there's no gap at the step), and across the stern.
    const next = segs[k + 1];
    if (next && next.hb < hb) for (const s of [-1, 1]) out.push(sbox(u1 - 0.1, u1, S.main, top, s < 0 ? -hb : next.hb, s < 0 ? -next.hb : hb));
    if (k === 0) out.push(sbox(u0, u0 + 0.1, S.main, top, -hb, hb));
  });
  return out;
}

/** The lower deck: the corridor's walls with a doorway to each room, and the bulkheads between rooms. */
function lowerDeckBoxes(): StaticBox[] {
  const S = BATTLESHIP;
  const [i0, i1] = S.interior;
  const c = S.corridor;
  const t = 0.2;
  const ceiling = S.main - S.slab;
  const out: StaticBox[] = [];
  for (const side of [-1, 1] as const) {
    const doors = SHIP_ROOMS.filter((r) => r.side === side).map((r): [number, number, number] => [r.door, S.door, S.doorHead]);
    out.push(...wallU(i0, i1, side < 0 ? -c - t : c, side < 0 ? -c : c + t, S.lower, ceiling, doors));
    for (const u of BULKHEADS.slice(1, -1)) out.push(sbox(u - t / 2, u + t / 2, S.lower, ceiling, side < 0 ? -S.beam + S.hull : c + t, side < 0 ? -c - t : S.beam - S.hull));
  }
  return out;
}

/** Furniture on the lower deck, by room: low solids to walk round (the client draws them in detail). */
export function roomFittings(r: ShipRoom): { u0: number; u1: number; v0: number; v1: number; h: number }[] {
  const S = BATTLESHIP;
  // The room's span across, from the corridor wall out to the hull (v grows outward on either side).
  const inner = S.corridor + 0.2;
  const outer = S.beam - S.hull;
  const across = (a: number, b: number): [number, number] => (r.side < 0 ? [-b, -a] : [a, b]);
  const out: { u0: number; u1: number; v0: number; v1: number; h: number }[] = [];
  const along = (from: number, to: number, step: number, f: (u: number) => void) => {
    for (let u = from; u + step <= to + 1e-9; u += step) f(u);
  };
  switch (r.kind) {
    case 'berths':
      // Two-high bunks against the hull, end on, with an aisle down the room.
      along(r.u0 + 1, r.u1 - 1, 2.4, (u) => {
        const [v0, v1] = across(outer - 2, outer);
        out.push({ u0: u, u1: u + 0.9, v0, v1, h: 1.9 });
      });
      break;
    case 'mess':
      along(r.u0 + 3, r.u1 - 3, 4, (u) => {
        const [v0, v1] = across(inner + 4, inner + 10);
        out.push({ u0: u, u1: u + 1, v0, v1, h: 0.75 });
      });
      break;
    case 'galley': {
      const [v0, v1] = across(outer - 1, outer);
      out.push({ u0: r.u0 + 1, u1: r.u1 - 1, v0, v1, h: 0.9 });
      const [w0, w1] = across(inner + 5, inner + 6.5);
      out.push({ u0: r.u0 + 6, u1: r.u1 - 4, v0: w0, v1: w1, h: 0.9 });
      break;
    }
    case 'sickbay':
      along(r.u0 + 4, r.u1 - 2, 3, (u) => {
        const [v0, v1] = across(outer - 2.1, outer - 0.2);
        out.push({ u0: u, u1: u + 0.9, v0, v1, h: 0.6 });
      });
      break;
    case 'engine': {
      // A turbine and its gearing on the room's middle line, with room to walk round it.
      const [v0, v1] = across(inner + 3, outer - 3);
      out.push({ u0: r.u0 + 3, u1: r.u1 - 3, v0, v1, h: 2.4 });
      break;
    }
    case 'magazine':
      along(r.u0 + 2, r.u1 - 2, 3, (u) => {
        const [v0, v1] = across(inner + 2, outer - 1);
        out.push({ u0: u, u1: u + 1.2, v0, v1, h: 1.6 });
      });
      break;
    case 'stores':
      along(r.u0 + 8, r.u1 - 2, 4, (u) => {
        const [v0, v1] = across(inner + 2, outer - 1);
        out.push({ u0: u, u1: u + 1.5, v0, v1, h: 1.8 });
      });
      break;
  }
  // Keep the doorway's way in clear.
  return out.filter((f) => f.u1 < r.door - S.door / 2 - 0.6 || f.u0 > r.door + S.door / 2 + 0.6 || Math.min(Math.abs(f.v0), Math.abs(f.v1)) > inner + 2.5);
}

/** The superstructure: two levels with doors, stairs between, the bridge house and the funnel on the roof deck. */
function superstructureBoxes(): StaticBox[] {
  const S = BATTLESHIP;
  const T = SUPERSTRUCTURE;
  const W = S.wall;
  const out: StaticBox[] = [];
  const [l2, l3] = [SHIP_STAIRS[1]!, SHIP_STAIRS[2]!];
  // Level 1 (on the main deck): a doorway each side; its ceiling is level 2's floor (with level 2's stair hole).
  const levels: [number, number][] = [[S.main, T.floor2 - S.slab], [T.floor2, T.roof - S.slab]];
  levels.forEach(([y0, y1], i) => {
    const doors: [number, number, number][] = i === 0 ? [[0, S.door, S.doorHead]] : [];
    out.push(...wallU(T.u0, T.u1, -T.v, -T.v + W, y0, y1, doors), ...wallU(T.u0, T.u1, T.v - W, T.v, y0, y1, doors));
    out.push(sbox(T.u0, T.u0 + W, y0, y1, -T.v + W, T.v - W), sbox(T.u1 - W, T.u1, y0, y1, -T.v + W, T.v - W));
    const hole = stairHole(i === 0 ? l2 : l3);
    for (const [a, b, c, d] of cut([T.u0, T.u1, -T.v, T.v], [hole])) out.push(sbox(a, b, y1, y1 + S.slab, c, d));
  });
  // The roof deck's rails.
  const top = T.roof + S.rail;
  out.push(sbox(T.u0, T.u1, T.roof, top, -T.v, -T.v + 0.1), sbox(T.u0, T.u1, T.roof, top, T.v - 0.1, T.v));
  out.push(sbox(T.u0, T.u0 + 0.1, T.roof, top, -T.v, T.v), sbox(T.u1 - 0.1, T.u1, T.roof, top, -T.v, T.v));
  // The bridge house: a sill all round under the windows (a door out forward onto the roof deck), posts at the
  // corners, the band over the windows and its roof.
  const H = T.bridge;
  const y0 = T.roof;
  out.push(...wallU(H.u0, H.u1, -H.v, -H.v + W, y0, y0 + H.sill, []), ...wallU(H.u0, H.u1, H.v - W, H.v, y0, y0 + H.sill, []));
  out.push(sbox(H.u0, H.u0 + W, y0, y0 + H.sill, -H.v + W, H.v - W));
  out.push(...wallV(H.u1 - W, H.u1, -H.v + W, H.v - W, y0, y0 + H.sill, [[0, S.door, H.sill]]));
  for (const [u, v] of [[H.u0, -H.v], [H.u0, H.v - W], [H.u1 - W, -H.v], [H.u1 - W, H.v - W]] as const) out.push(sbox(u, u + W, y0 + H.sill, y0 + H.head, v, v + W));
  out.push(sbox(H.u0, H.u1, y0 + H.head, y0 + H.top - S.slab, -H.v, -H.v + W), sbox(H.u0, H.u1, y0 + H.head, y0 + H.top - S.slab, H.v - W, H.v));
  out.push(sbox(H.u0, H.u0 + W, y0 + H.head, y0 + H.top - S.slab, -H.v + W, H.v - W), sbox(H.u1 - W, H.u1, y0 + H.head, y0 + H.top - S.slab, -H.v + W, H.v - W));
  out.push(sbox(H.u0, H.u1, y0 + H.top - S.slab, y0 + H.top, -H.v, H.v));
  // The funnel.
  const F = T.funnel;
  out.push(sbox(F.u0, F.u1, T.roof, F.top, -F.v, F.v));
  return out;
}

/** The hatch house over the forward stair, open toward the bow. */
function hatchBoxes(): StaticBox[] {
  const S = BATTLESHIP;
  const H = HATCH_HOUSE;
  return [
    sbox(H.u0, H.u0 + 0.3, S.main, H.top, -H.v, H.v),
    sbox(H.u0, H.u1, S.main, H.top, -H.v, -H.v + 0.3),
    sbox(H.u0, H.u1, S.main, H.top, H.v - 0.3, H.v),
    sbox(H.u0, H.u1, H.top, H.top + 0.2, -H.v, H.v),
  ];
}

/** The main turrets: each a barbette and the turret on it. */
function turretBoxes(): StaticBox[] {
  return TURRETS.flatMap((t) => [sbox(t.u - BARBETTE, t.u + BARBETTE, BATTLESHIP.main, t.barbette, -BARBETTE, BARBETTE), sbox(t.u - t.hu, t.u + t.hu, t.barbette, t.top, -t.hv, t.hv)]);
}

/** The gangway: the quay stair, its landing, and the bridge over to the main deck with its side rails. */
function gangwayBoxes(): StaticBox[] {
  const S = BATTLESHIP;
  const G = GANGWAY;
  const out: StaticBox[] = [];
  const rise = S.main / G.risers;
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): StaticBox => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hy: (y1 - y0) / 2, hz: (z1 - z0) / 2 });
  for (let i = 1; i < G.risers; i++) out.push(box(GANGWAY_FOOT + (i - 1) * G.run, GANGWAY_FOOT + i * G.run, 0, i * rise, G.z0, G.z1));
  const [x0, x1] = [shipX(G.u0), shipX(G.u1)];
  // The landing, solid down to the quay, then the bridge from it over the water to her deck edge.
  out.push(box(x0, x1, 0, S.main, G.z0, G.z1));
  const deck = shipZ(-halfBeam((G.u0 + G.u1) / 2));
  out.push(box(x0, x1, S.main - S.slab, S.main, G.z1, deck + 0.1));
  out.push(box(x0, x0 + 0.1, S.main, S.main + S.rail, G.z1, deck), box(x1 - 0.1, x1, S.main, S.main + S.rail, G.z1, deck));
  // The landing's guards on its north and east sides (the stair comes up its west side, the bridge leaves south).
  out.push(box(x0 - 0.1, x1, S.main, S.main + S.rail, G.z0 - 0.1, G.z0), box(x1, x1 + 0.1, S.main, S.main + S.rail, G.z0 - 0.1, G.z1));
  return out;
}

/** The battleship's solids by part (the client draws each part in its own paint). */
export interface BattleshipParts {
  /** The hull's stepped segments: the bottom, the lower deck's shell, the main deck and its rails. */
  hull: StaticBox[];
  /** The lower deck's corridor walls and bulkheads. */
  lowerDeck: StaticBox[];
  /** Every stair's treads. */
  stairs: StaticBox[];
  /** The lower deck's furniture. */
  fittings: StaticBox[];
  hatch: StaticBox[];
  superstructure: StaticBox[];
  turrets: StaticBox[];
  gangway: StaticBox[];
}

export function battleshipParts(): BattleshipParts {
    return {
    hull: hullBoxes(),
    lowerDeck: lowerDeckBoxes(),
    stairs: SHIP_STAIRS.flatMap(stairBoxes),
    fittings: SHIP_ROOMS.flatMap((r) => roomFittings(r).map((f) => sbox(f.u0, f.u1, BATTLESHIP.lower, BATTLESHIP.lower + f.h, f.v0, f.v1))),
    hatch: hatchBoxes(),
    superstructure: superstructureBoxes(),
    turrets: turretBoxes(),
    gangway: gangwayBoxes(),
  };
}

/** Every solid on the battleship and her gangway. */
export function battleshipStatics(): StaticBox[] {
  const p = battleshipParts();
  return [...p.hull, ...p.lowerDeck, ...p.stairs, ...p.fittings, ...p.hatch, ...p.superstructure, ...p.turrets, ...p.gangway];
}

/** Her footprint on the water (world), for draw ranges and the tests. */
export const BATTLESHIP_BOUNDS = { west: shipX(-BATTLESHIP.half), east: shipX(BATTLESHIP.half), north: shipZ(-BATTLESHIP.beam), south: shipZ(BATTLESHIP.beam) } as const;
