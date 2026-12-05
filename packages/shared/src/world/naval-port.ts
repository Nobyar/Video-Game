import type { StaticBox } from '../casino/geometry';
import type { Land } from './block';

/**
 * Cayo Hierro: a naval port on its own island out in the bay north of Isla Larga and east of Cayo Sereno. No bridge: it's reached by boat or by air. A paved island with a seawall all round (kind 'land',
 * like the airport island, standing out in the deep on its own shelf): the battleship's berth along the south quay,
 * the patrol boats' berth along the east quay, two gantry cranes over the battleship, warehouses along the north
 * side, the station's headquarters, stacks of containers and a helipad.
 *
 * Everything solid is a collider (navalPortStatics), so the server, prediction and bullets agree on it; the client
 * draws the same boxes (client naval-port-view.ts). Later pieces (the battleship, the patrol boats) are placed from
 * the constants here, so they follow the island if it moves.
 */

export const NAVAL_PORT_NAME = 'Cayo Hierro';

/**
 * The island's west edge. Everything on it is placed from here, so the port moves as one piece. Clear of Cayo Sereno
 * and its yacht pier (x up to 562) to the west and of Isla Larga (north shore z -163) to the south.
 */
const X0 = 640;

/** The island: 300 m east to west, 160 m north to south. */
export const NAVAL_PORT: Land = { name: NAVAL_PORT_NAME, kind: 'land', west: X0, east: X0 + 300, north: -500, south: -340 };

/** Every land the naval port adds (after the crossing's, so nothing earlier moves its index). */
export const NAVAL_PORT_LANDS: readonly Land[] = [NAVAL_PORT];

/** Whether the layout has the naval port. */
export const hasNavalPort = (lands: readonly { name: string }[]): boolean => lands.some((l) => l.name === NAVAL_PORT_NAME);

/**
 * The battleship's berth: alongside the south quay, bow east. `x` and `z` are the hull's centre on the water, `length`
 * and `beam` its size; the quay face is `gap` metres off its port side.
 */
export const BATTLESHIP_BERTH = { x: X0 + 145, z: NAVAL_PORT.south + 6 + 16, length: 200, beam: 32, gap: 6 } as const;

/**
 * The berth is dredged: off the south quay the shelf (water.ts) is let down to `floor` over the whole basin, so the
 * battleship's keel clears the seabed right up to the quay. Past the basin's edge the floor climbs back at `slope`
 * (rise over run) to meet the shelf.
 */
export const DREDGED_BERTH = {
  west: BATTLESHIP_BERTH.x - BATTLESHIP_BERTH.length / 2 - 20,
  east: BATTLESHIP_BERTH.x + BATTLESHIP_BERTH.length / 2 + 20,
  north: NAVAL_PORT.south + 1.5,
  south: BATTLESHIP_BERTH.z + BATTLESHIP_BERTH.beam / 2 + 30,
  floor: -15,
  slope: 0.8,
} as const;

/** The dredged berth's floor at (x, z): its depth inside the basin, climbing away outside it (Infinity well clear). */
export function dredgedFloorY(x: number, z: number): number {
  const D = DREDGED_BERTH;
  const dx = Math.max(D.west - x, 0, x - D.east);
  const dz = Math.max(D.north - z, 0, z - D.south);
  if (dx > 40 || dz > 40) return Infinity;
  return D.floor + Math.hypot(dx, dz) * D.slope;
}

/** The patrol boats' berth: along the east quay, from `north` to `south`, their sides `off` metres out from the wall. */
export const GUNBOAT_BERTH = { x: NAVAL_PORT.east, north: NAVAL_PORT.north + 30, south: NAVAL_PORT.south - 20, off: 0.6 } as const;

/**
 * The patrol gunboats (boat.ts GUNBOAT, 1.55 m half-beam) at the east quay, port side to the wall (bow north), close
 * enough to step aboard from the quay. VehicleModel.Gunboat is 13 (boat.ts imports the water, which imports this).
 */
export const GUNBOAT_BERTHS: readonly { x: number; z: number; yaw: number; model: number }[] = [-455, -425, -395].map((z) => ({ x: GUNBOAT_BERTH.x + 0.5 + GUNBOAT_BERTH.off + 1.55, z, yaw: 0, model: 13 }));

/** The map marker: the middle of the island. */
export const NAVAL_PORT_CENTRE = { x: (NAVAL_PORT.west + NAVAL_PORT.east) / 2, z: (NAVAL_PORT.north + NAVAL_PORT.south) / 2 } as const;

/** A plain building on the island: its footprint and its roof's height. */
export interface PortBlock {
  name: string;
  west: number;
  east: number;
  north: number;
  south: number;
  height: number;
}

/** The warehouses along the north side and the headquarters by the west quay. */
export const PORT_BLOCKS: readonly PortBlock[] = [
  { name: 'warehouse-1', west: X0 + 15, east: X0 + 95, north: -492, south: -456, height: 12 },
  { name: 'warehouse-2', west: X0 + 110, east: X0 + 190, north: -492, south: -456, height: 12 },
  { name: 'headquarters', west: X0 + 12, east: X0 + 46, north: -430, south: -404, height: 14 },
];

/**
 * The gantry cranes on the south quay, on rails along it, their booms reaching out over the battleship. `x` is each
 * crane's centre line; the legs stand `span` apart across the quay, the portal's beam is at `height`.
 */
export const PORT_CRANES = {
  xs: [X0 + 90, X0 + 200] as readonly number[],
  /** The landside and waterside legs' z. */
  land: NAVAL_PORT.south - 22,
  water: NAVAL_PORT.south - 3,
  /** The legs' spacing along the rail (x), their section, and the portal beam's underside and depth. */
  gauge: 14,
  leg: 1.4,
  height: 34,
  beam: 3,
  /** How far the boom reaches out past the quay. */
  outreach: 40,
} as const;

/** A shipping container's size (a 40 ft box). */
export const SHIPPING_CONTAINER = { length: 12.2, width: 2.44, height: 2.6 } as const;

/**
 * The container yard: rows of stacks east of the warehouses, each stack 1 to 3 high. Laid out in a fixed pattern (no
 * randomness: every machine builds the same yard), lengthwise east-west, with aisles a truck fits down.
 */
export const CONTAINER_YARD = { west: X0 + 210, east: X0 + 290, north: -490, south: -400 } as const;

export interface ContainerStack {
  x: number;
  z: number;
  /** How many containers high. */
  tiers: number;
}

export const CONTAINER_STACKS: readonly ContainerStack[] = (() => {
  const out: ContainerStack[] = [];
  const Y = CONTAINER_YARD;
  // Blocks of 4 stacks side by side, a 6 m aisle between blocks; two blocks of rows end to end with a 6 m aisle.
  const blockWidth = 4 * SHIPPING_CONTAINER.width;
  let row = 0;
  for (let z = Y.north + 3; z + blockWidth <= Y.south - 3; z += blockWidth + 6, row++) {
    for (let col = 0; col < 5; col++) {
      const x = Y.west + 4 + SHIPPING_CONTAINER.length / 2 + col * (SHIPPING_CONTAINER.length + 3.5);
      if (x + SHIPPING_CONTAINER.length / 2 > Y.east - 2) break;
      for (let k = 0; k < 4; k++) out.push({ x, z: z + SHIPPING_CONTAINER.width * (k + 0.5), tiers: 1 + ((row * 7 + col * 3 + k * 5) % 3) });
    }
  }
  return out;
})();

/** The helipad, a painted circle on the quay's south-east corner. */
export const PORT_HELIPAD = { x: X0 + 272, z: NAVAL_PORT.south - 22, r: 11 } as const;

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): StaticBox => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hy: (y1 - y0) / 2, hz: (z1 - z0) / 2 });

/** One crane's solids: four legs, then the two portal beams along the rail. */
export function craneBoxes(x: number): StaticBox[] {
  const C = PORT_CRANES;
  const h = C.leg / 2;
  const out: StaticBox[] = [];
  for (const dx of [-C.gauge / 2, C.gauge / 2]) for (const z of [C.land, C.water]) out.push(box(x + dx - h, x + dx + h, 0, C.height, z - h, z + h));
  for (const z of [C.land, C.water]) out.push(box(x - C.gauge / 2 - h, x + C.gauge / 2 + h, C.height, C.height + C.beam, z - h, z + h));
  return out;
}

/** Every solid on the island: the buildings, the cranes, then the container stacks. */
export function navalPortStatics(): StaticBox[] {
  return [
    ...PORT_BLOCKS.map((b) => box(b.west, b.east, 0, b.height, b.north, b.south)),
    ...PORT_CRANES.xs.flatMap(craneBoxes),
    ...CONTAINER_STACKS.map((s) => box(s.x - SHIPPING_CONTAINER.length / 2, s.x + SHIPPING_CONTAINER.length / 2, 0, s.tiers * SHIPPING_CONTAINER.height, s.z - SHIPPING_CONTAINER.width / 2, s.z + SHIPPING_CONTAINER.width / 2)),
  ];
}
