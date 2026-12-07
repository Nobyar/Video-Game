import type { Land } from './block';
import type { Area } from './isla-districts';
import { ISLA_X } from './isla-larga';

/**
 * Isla Larga's marina, Puerto Isla: timber docks on piles off the island's west shore, north of the highway's landing,
 * in the lee of the island where the shelf is still shallow (the plateau drops away some 40 m out). A gangway runs out
 * from the beach to a spine pier along the shore, and finger piers run west off the spine with berths between them.
 *
 * The decks are piled land (not city.ts DOCK_LANDS, which the East Quay marina's boats and berths are built round, but drawn and laddered with them): dock-view.ts draws their boards, pilings, cleats and ladders, the
 * water runs under them, and swimmers climb out on their ladders. They take no part in seeding the sea life (server
 * marine.ts), so adding them moves no animal.
 */
export const ISLA_MARINA_NAME = 'Puerto Isla';

/** The spine pier: its west and east edges (x) and its ends (z). */
export const ISLA_MARINA_SPINE = { west: ISLA_X - 4, east: ISLA_X, north: -112, south: -58 } as const;
/** The gangway from the beach to the spine: its middle (z), width, and how far up the beach it starts (x). */
export const ISLA_MARINA_GANGWAY = { z: -80, width: 3, east: ISLA_X + 30 } as const;
/** Finger piers west off the spine: their length, width, and their middles (z), north to south. */
export const ISLA_MARINA_FINGER = { length: 16, width: 2.2 } as const;
export const ISLA_MARINA_FINGER_Z: readonly number[] = [-108, -98.8, -89.6, -70.4, -61.2];

export const ISLA_MARINA_LANDS: readonly Land[] = [
  { name: 'Puerto Isla gangway', kind: 'land', piled: true, west: ISLA_MARINA_SPINE.east, east: ISLA_MARINA_GANGWAY.east, north: ISLA_MARINA_GANGWAY.z - ISLA_MARINA_GANGWAY.width / 2, south: ISLA_MARINA_GANGWAY.z + ISLA_MARINA_GANGWAY.width / 2 },
  { name: 'Puerto Isla spine', kind: 'land', piled: true, west: ISLA_MARINA_SPINE.west, east: ISLA_MARINA_SPINE.east, north: ISLA_MARINA_SPINE.north, south: ISLA_MARINA_SPINE.south },
  ...ISLA_MARINA_FINGER_Z.map((z, i): Land => ({
    name: `Puerto Isla finger ${String.fromCharCode(65 + i)}`,
    kind: 'land',
    piled: true,
    west: ISLA_MARINA_SPINE.west - ISLA_MARINA_FINGER.length,
    east: ISLA_MARINA_SPINE.west,
    north: z - ISLA_MARINA_FINGER.width / 2,
    south: z + ISLA_MARINA_FINGER.width / 2,
  })),
];

/** The berths: the water between neighbouring fingers, west of the spine (where a boat lies, A14's yachts). */
export const ISLA_MARINA_BERTHS: readonly Area[] = ISLA_MARINA_FINGER_Z.slice(1).flatMap((z, i) => {
  const north = ISLA_MARINA_FINGER_Z[i]! + ISLA_MARINA_FINGER.width / 2;
  const south = z - ISLA_MARINA_FINGER.width / 2;
  // The wide gap opposite the gangway is the fairway in, not a berth.
  if (south - north > 12) return [];
  return [{ west: ISLA_MARINA_SPINE.west - ISLA_MARINA_FINGER.length, east: ISLA_MARINA_SPINE.west, north, south }];
});

export const ISLA_MARINA_BOUNDS: Area = { west: ISLA_MARINA_SPINE.west - ISLA_MARINA_FINGER.length, east: ISLA_MARINA_GANGWAY.east, north: ISLA_MARINA_SPINE.north, south: ISLA_MARINA_SPINE.south };
