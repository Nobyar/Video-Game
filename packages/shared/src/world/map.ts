import { OVERLOOK, PARK_CENTRE } from './lantern-park';
import { COURT } from '../leisure/basketball';
import { CLUB_DECK } from '../leisure/beach-club';
import { SKATE_PARK } from '../leisure/skate-park';
import { VOLLEY_COURT } from '../leisure/volleyball';
import { SKYDIVE_COURSES } from '../skydive/rules';
import { RAMP_LENGTH, rampsIn } from './stunts';
import { BANK_DOOR } from '../bank/geometry';
import { bankDoorOf, EPHUE_BANK } from '../bank/sites';
import { CASINO_DOOR } from '../casino/geometry';
import { FUEL_SITES } from '../fuel';
import { DIVE_TOWER } from '../dive';
import { FISHMONGER } from './fish-stall';
import { CAVE_NAME, CAVE_SITE } from '../sea-caves';
import { ARCH_CENTRE } from '../sea-arches';
import { DEBRIS_SITE } from '../debris-field';
import { VENT_SITE } from '../vents';
import { REEF } from '../reef';
import { routesIn } from './races';
import { DEEP_WRECK_SITE } from '../water';
import type { BlockLayout, Land } from './block';
import { RENTAL_DESK } from './city';
import { AIRPORT_APRON_Z, AIRPORT_ISLAND, AIRPORT_SPUR_X, ISLA_LARGA } from './isla-larga';
import { ISLA_PITCH } from './isla-sports';
import { WALK_IN } from './isla-restaurants';
import { COURTYARD_CENTRE, COURTYARD_NAME } from './isla-courtyard';
import { STAGE_DECK, STAGE_NAME } from './isla-stage';
import { ISLA_BARS } from './isla-bars';
import { ISLA_SEWER_NAME, SEWER_CUT } from './isla-sewer';
import { ISLA_MARINA_LANDS, ISLA_MARINA_NAME, ISLA_MARINA_SPINE } from './isla-marina';
import { FORT_ISLAND, FORT_NAME } from './fort-island';
import { FORT_CENTRE } from './fort-boomer';
import { CAYO_PILAR, PILAR_CANALS, PILAR_MIDDLE, PILAR_ST_SOUTH } from './cayo-pilar';
import { PRIVATE_ISLAND, PRIVATE_ISLAND_CENTRE } from './private-island';
import { PILAR_PARK_NAME, PILAR_PLAZA } from './pilar-park';
import { PILAR_POLICE_NAME, POLICE_LOBBY, POLICE_STATION } from './pilar-police';
import { PILAR_CANALS_NAME } from './pilar-canals';
import { JET_CENTER } from './private-aviation';
import { buildRoadGraph, type RoadGraph, type RoadLink } from './route';

/** How far apart a ramp's points are kept for the map's route graph (m): enough to follow its curve on screen. */
const LINK_STEP = 15;

/**
 * The map's route graph for a layout: its streets and highways, and the interchange's ramps as links between them,
 * so a waypoint over the bridge or out to the airport routes the way a driver goes.
 */
export function mapRoadGraph(layout: BlockLayout): RoadGraph {
  const links: RoadLink[] = (layout.ramps ?? []).map(({ viaduct: v }) => {
    const points = [v.points[0]!];
    for (const p of v.points) if (Math.hypot(p.x - points[points.length - 1]!.x, p.z - points[points.length - 1]!.z) >= LINK_STEP) points.push(p);
    const last = v.points[v.points.length - 1]!;
    if (points[points.length - 1] !== last) points.push(last);
    return { points: points.map((p) => ({ x: p.x, z: p.z })) };
  });
  return buildRoadGraph([...layout.roads, ...(layout.highways ?? [])], links);
}

/**
 * The places the map marks, read from a layout so they stay where the world puts them (Lantern Point and East Quay
 * have moved before and will again). A place whose anchor the layout lacks (the mainland on its own has no East
 * Quay) is left out. Pure data, no DOM: the client draws it on the minimap and the full map.
 */
export const PoiKind = {
  Bank: 'bank',
  Casino: 'casino',
  Estate: 'estate',
  Marina: 'marina',
  Rental: 'rental',
  Jetty: 'jetty',
  Dive: 'dive',
  Reef: 'reef',
  Court: 'court',
  Skate: 'skate',
  Club: 'club',
  Race: 'race',
  Fuel: 'fuel',
  Base: 'base',
  Park: 'park',
  Stunt: 'stunt',
  Airport: 'airport',
  Town: 'town',
  Police: 'police',
} as const;
export type PoiKind = (typeof PoiKind)[keyof typeof PoiKind];

export interface MapPoi {
  id: string;
  kind: PoiKind;
  name: string;
  /** What there is to do, shown with the name on the full map. */
  note?: string;
  x: number;
  z: number;
  /** On or over the water (a boat's berth, the reef): reached by boat or swimming, so the map says so. */
  sea?: boolean;
}

const spine = (lands: readonly Land[]): Land | undefined => lands.find((l) => l.name === 'East Quay spine');

export function mapPois(layout: BlockLayout): MapPoi[] {
  const { lands, buildings } = layout;
  const out: MapPoi[] = [];
  const building = (id: string, kind: PoiKind, name: string, at?: { x: number; z: number }): void => {
    const b = buildings.find((q) => q.id === id);
    if (b) out.push({ id, kind, name: b.name ?? name, x: at?.x ?? b.x, z: at?.z ?? b.z });
  };
  const land = (name: string): Land | undefined => lands.find((l) => l.name === name);
  const centre = (l: Land): { x: number; z: number } => ({ x: (l.west + l.east) / 2, z: (l.north + l.south) / 2 });

  building('bank', PoiKind.Bank, 'Bank', BANK_DOOR);
  building(EPHUE_BANK.buildingId, PoiKind.Bank, EPHUE_BANK.name, bankDoorOf(EPHUE_BANK));
  building('casino', PoiKind.Casino, 'Casino', CASINO_DOOR);
  building('estate-palazzo-mare', PoiKind.Estate, 'Palazzo Mare');
  building('estate-casa-luma', PoiKind.Estate, 'Casa Luma');
  // Lantern Park and its Sunset Overlook, where the layout has the overlook's terrace.
  const overlook = land(OVERLOOK.name);
  if (overlook) {
    out.push({ id: 'lantern-park', kind: PoiKind.Park, name: 'Lantern Park', x: PARK_CENTRE.x, z: PARK_CENTRE.z });
    out.push({ id: 'sunset-overlook', kind: PoiKind.Park, name: 'Sunset Overlook', x: (overlook.west + overlook.east) / 2, z: (overlook.north + overlook.south) / 2 });
  }
  // Stunt ramps, wherever the layout has them (the base's airfield).
  for (const r of rampsIn(layout.lands)) out.push({ id: `stunt-${r.id}`, kind: PoiKind.Stunt, name: r.name, note: 'stunt jump', x: r.x + r.dx * RAMP_LENGTH, z: r.z + r.dz * RAMP_LENGTH });
  // Only in the military rooms' layout: the base, marked at its gate.
  const island = land('Military island');
  if (island) out.push({ id: 'military-base', kind: PoiKind.Base, name: 'Naval Air Station', note: 'restricted', x: island.east - 4, z: (island.north + island.south) / 2 });

  const hasHarbor = !!land('Harbor Key');
  if (hasHarbor) {
    out.push({ id: 'basketball', kind: PoiKind.Court, name: 'Basketball court', x: COURT.x, z: COURT.z });
    out.push({ id: 'volleyball', kind: PoiKind.Court, name: 'Beach volleyball', x: VOLLEY_COURT.x, z: VOLLEY_COURT.z });
    out.push({ id: 'beach-club', kind: PoiKind.Club, name: 'Beach Club', x: CLUB_DECK.x, z: CLUB_DECK.z });
    out.push({ id: 'skate-park', kind: PoiKind.Skate, name: 'Skate Park', x: (SKATE_PARK.west + SKATE_PARK.east) / 2, z: (SKATE_PARK.north + SKATE_PARK.south) / 2 });
  }
  for (const f of FUEL_SITES) {
    const here = f.kind === 'road' ? hasHarbor : !!land('East Quay jetty head');
    if (here) out.push({ id: f.kind === 'road' ? 'fuel-pelican' : 'fuel-dock', kind: PoiKind.Fuel, name: f.name, x: f.x, z: f.z, ...(f.kind === 'marine' ? { sea: true } : {}) });
  }
  // Where each checkpoint race starts, for the routes this layout has (the sky race only with the base).
  for (const r of routesIn(lands)) {
    const at = r.waypoints[0]!;
    out.push({ id: `race-${r.id}`, kind: PoiKind.Race, name: `${r.name} start`, note: r.class === 'car' ? 'checkpoint race, any car' : r.class === 'boat' ? 'checkpoint race, any boat' : 'checkpoint race, any aircraft', x: at.x, z: at.z, ...(r.class === 'boat' ? { sea: true } : {}) });
  }

  // Skydiving ring courses (skydive/rules.ts): marked where the jump starts. The first two need the mainland, the third
  // the long avenue out over Lantern Bridge.
  const mainland = land('Brickell mainland');
  for (const c of SKYDIVE_COURSES) {
    if (c.id === 3 ? !land('Lantern Bridge') : !mainland) continue;
    out.push({ id: `skydive-${c.id}`, kind: PoiKind.Dive, name: c.name, note: c.note, x: c.start.x, z: c.start.z });
  }

  const quay = spine(lands);
  if (quay) {
    out.push({ id: 'marina', kind: PoiKind.Marina, name: 'East Quay Marina', ...centre(quay) });
    out.push({ id: 'high-dive', kind: PoiKind.Dive, name: 'High dive', note: 'jump from the tower', x: DIVE_TOWER.x, z: DIVE_TOWER.z });
    out.push({ id: 'reef', kind: PoiKind.Reef, name: 'Reef treasure', note: 'dive for caches', x: REEF.x, z: REEF.z, sea: true });
  }
  const jetty = land('East Quay jetty');
  if (jetty) {
    // The jetty runs east from the island's shore: the spearfishing starts off its end.
    out.push({ id: 'jetty', kind: PoiKind.Jetty, name: 'East Quay Jetty', note: 'spearfishing', ...centre(jetty) });
    // The fishmonger's stall at the jetty head's west end (fish-market.ts): where speared fish are sold.
    if (land('East Quay jetty head')) out.push({ id: 'fish-market', kind: PoiKind.Jetty, name: 'Fish market', note: 'sell your catch', x: FISHMONGER.x, z: FISHMONGER.z + 1.2 });
    out.push({ id: 'rental-dock', kind: PoiKind.Rental, name: 'Dive & boat rentals', note: 'jet skis, scuba gear', x: RENTAL_DESK.x, z: RENTAL_DESK.z });
  }
  // The freighter wreck on the deep floor offshore (shipwreck.ts): a scuba dive, with a cache hidden inside.
  // The Arches (sea-arches.ts): a rock spur off the west wall with a swim-through tunnel, a chimney and a stone arch.
  if (lands.length) out.push({ id: 'arches', kind: PoiKind.Reef, name: 'The Arches', note: 'swim-through tunnel, 12-41 m down', x: ARCH_CENTRE.x, z: ARCH_CENTRE.z, sea: true });
  // The debris field (debris-field.ts): a sunken plane on the plateau's edge and containers spilled down the wall.
  if (lands.length) out.push({ id: 'debris-field', kind: PoiKind.Reef, name: 'Plane & containers', note: 'sunken plane at 9 m, containers down to 41 m', x: DEBRIS_SITE.x, z: DEBRIS_SITE.z, sea: true });
  // The bubble vents (vents.ts): gas seeps and mineral chimneys on the deep floor northeast of the shipwreck.
  if (lands.length) out.push({ id: 'bubble-vents', kind: PoiKind.Reef, name: 'Bubble vents', note: '45 m down: gas seeps, bubble streams', x: VENT_SITE.x, z: VENT_SITE.z, sea: true });
  // Blackwater Caves (sea-caves.ts): tunnels into the north wall, air pockets, a stash at the back.
  if (lands.length) out.push({ id: 'caves', kind: PoiKind.Reef, name: CAVE_NAME, note: 'cave mouth 19 m down: bring air, stash at the back', x: CAVE_SITE.x, z: CAVE_SITE.z, sea: true });
  if (lands.length) out.push({ id: 'shipwreck', kind: PoiKind.Reef, name: 'Shipwreck', note: '43 m down: scuba, treasure inside', x: DEEP_WRECK_SITE.x, z: DEEP_WRECK_SITE.z, sea: true });
  // The crossing: the airport over its drawbridge, and Isla Larga over the bridge.
  if (lands.some((l) => l.name === AIRPORT_ISLAND.name)) out.push({ id: 'airport', kind: PoiKind.Airport, name: 'Airport', note: 'Exit 1 off the highway, over the drawbridge', x: AIRPORT_SPUR_X, z: AIRPORT_APRON_Z - 14 });
  // The airport's private side (private-aviation.ts): the jet centre south of the runway, where the private jets park.
  if (lands.some((l) => l.name === AIRPORT_ISLAND.name)) out.push({ id: 'jet-center', kind: PoiKind.Airport, name: JET_CENTER.name, note: 'private jets, south of the runway', x: (JET_CENTER.west + JET_CENTER.east) / 2, z: (JET_CENTER.north + JET_CENTER.south) / 2 });
  if (lands.some((l) => l.name === ISLA_LARGA.name)) out.push({ id: 'isla-larga', kind: PoiKind.Town, name: 'Isla Larga', note: 'over the bridge from the bayfront', x: (ISLA_LARGA.west + ISLA_LARGA.east) / 2, z: (ISLA_LARGA.north + ISLA_LARGA.south) / 2 });
  // Isla Larga's sports park, south of the grid (isla-sports.ts).
  if (lands.some((l) => l.name === ISLA_LARGA.name)) out.push({ id: 'isla-sports', kind: PoiKind.Park, name: 'Isla Sports Park', note: 'football, basketball, tennis', x: (ISLA_PITCH.west + ISLA_PITCH.east) / 2, z: (ISLA_PITCH.north + ISLA_PITCH.south) / 2 });
  // Its beachfront restaurants below the park; Casa Marea is the one to walk into (isla-restaurants.ts).
  if (lands.some((l) => l.name === ISLA_LARGA.name)) out.push({ id: 'casa-marea', kind: PoiKind.Club, name: 'Casa Marea', note: 'beachfront restaurant, open to walk in', x: (WALK_IN.west + WALK_IN.east) / 2, z: WALK_IN.south });
  // Downtown's courtyard, behind the shops south of the boulevard (isla-courtyard.ts).
  if (lands.some((l) => l.name === ISLA_LARGA.name)) out.push({ id: 'plaza-del-sol', kind: PoiKind.Park, name: COURTYARD_NAME, note: 'courtyard and fountain, through the alleys between the shops', x: COURTYARD_CENTRE.x, z: COURTYARD_CENTRE.z });
  // The open-air stage in the north-east corner, past the boardwalk's north end (isla-stage.ts).
  if (lands.some((l) => l.name === ISLA_LARGA.name)) out.push({ id: 'shoreline-stage', kind: PoiKind.Club, name: STAGE_NAME, note: 'open-air music stage by the sea', x: (STAGE_DECK.west + STAGE_DECK.east) / 2, z: STAGE_DECK.south });
  // The beach bars below the boardwalk and the stage's bar (isla-bars.ts): one marker for the first beach bar.
  if (lands.some((l) => l.name === ISLA_LARGA.name)) out.push({ id: 'isla-bars', kind: PoiKind.Club, name: ISLA_BARS[0]!.name, note: 'beach bar below the boardwalk; two more along the shore', x: ISLA_BARS[0]!.x, z: ISLA_BARS[0]!.z });
  // Puerto Isla, the marina off Isla Larga's west shore (isla-marina.ts).
  if (lands.includes(ISLA_MARINA_LANDS[0]!)) out.push({ id: 'puerto-isla', kind: PoiKind.Marina, name: ISLA_MARINA_NAME, note: 'marina off the west shore, north of the highway', x: (ISLA_MARINA_SPINE.west + ISLA_MARINA_SPINE.east) / 2, z: (ISLA_MARINA_SPINE.north + ISLA_MARINA_SPINE.south) / 2 });
  // The storm drain's mouth south of Isla Larga's boulevard, and the sewer under the shore avenue (isla-sewer.ts).
  if (lands.some((l) => l.name === ISLA_LARGA.name)) out.push({ id: 'isla-storm-drain', kind: PoiKind.Park, name: ISLA_SEWER_NAME, note: 'tunnel mouth by the highway landing; the sewer runs under the shore avenue', x: (SEWER_CUT.west + SEWER_CUT.east) / 2, z: (SEWER_CUT.north + SEWER_CUT.south) / 2 });
  // Cayo Pilar (cayo-pilar.ts): the island under the highway half way across, reached down its ramps.
  if (lands.some((l) => l.name === CAYO_PILAR.name)) out.push({ id: 'cayo-pilar', kind: PoiKind.Town, name: CAYO_PILAR.name, note: 'under the highway, half way to Isla Larga', x: PILAR_MIDDLE - 33, z: PILAR_ST_SOUTH - 25 });
  // Parque Pilar (pilar-park.ts): the bayfront park on Cayo Pilar's north shore, marked at its fountain.
  if (lands.some((l) => l.name === CAYO_PILAR.name)) out.push({ id: 'parque-pilar', kind: PoiKind.Park, name: PILAR_PARK_NAME, note: 'bayfront park with an obelisk, on the north shore', x: PILAR_PLAZA.x, z: PILAR_PLAZA.z });
  // Cayo Pilar's police station (pilar-police.ts), marked at its lobby: the cruisers in its yard can be taken.
  if (lands.some((l) => l.name === CAYO_PILAR.name)) out.push({ id: 'pilar-police', kind: PoiKind.Police, name: PILAR_POLICE_NAME, note: 'police station; cruisers parked in the yard', x: POLICE_LOBBY.x, z: POLICE_STATION.north });
  // ...and its canal quarter (pilar-canals.ts), marked on the middle islet's villa.
  if (lands.some((l) => l.canals)) out.push({ id: 'los-canales', kind: PoiKind.Town, name: PILAR_CANALS_NAME, note: 'canal-side villas and footbridges', x: (PILAR_CANALS.islets[0]!.west + PILAR_CANALS.islets[0]!.east) / 2, z: (PILAR_CANALS.islets[0]!.north + PILAR_CANALS.islets[0]!.south) / 2 });
  // Boomer Key (fort-island.ts): Fort Boomer, over the bridge at the end of the mainland's north street.
  if (lands.some((l) => l.name === FORT_ISLAND.name)) out.push({ id: 'fort-boomer', kind: PoiKind.Park, name: FORT_NAME, note: 'historic fort on Boomer Key, over the bridge', x: FORT_CENTRE.x, z: FORT_CENTRE.z });
  // Cayo Sereno (private-island.ts): the private resort island off the reef wall, no bridge.
  if (lands.some((l) => l.name === PRIVATE_ISLAND.name)) out.push({ id: 'private-island', kind: PoiKind.Town, name: PRIVATE_ISLAND.name, note: 'private island: boat only', x: PRIVATE_ISLAND_CENTRE.x, z: PRIVATE_ISLAND_CENTRE.z });
  return out;
}
