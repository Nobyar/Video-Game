import type { Road } from './block';
import { AIRPORT_ISLAND, AIRPORT_SPUR_X } from './isla-larga';
import { APRON_PRIVATE_END, APRON_PRIVATE_Z, TUNNEL_SHORE_END, TUNNEL_SHORE_Z, TUNNEL_TAPER } from './mudshark-tunnel';

/**
 * The terminal forecourt: a road east from the spur north of the apron road, and down to the apron road's east end, so
 * traffic that comes over the drawbridge can loop round and go back (spur, apron road, forecourt, spur). It carries on
 * south past the runway's east end to the kerb road on the island's south shore, where the Mudshark Tunnel comes up. One T with
 * signals where it leaves the spur; the far corners are bends. The island's roads carry the highway's traffic, not the
 * city's (`highway`).
 */
// Its east side joins the apron road's end at a bend: the apron road runs on to this road's far kerb.
const FORECOURT = { north: AIRPORT_ISLAND.north + 22, east: AIRPORT_ISLAND.east - 15 } as const;
export const AIRPORT_FORECOURT_ROADS: readonly Road[] = [
  { axis: 'ew', at: FORECOURT.north, width: 10, from: AIRPORT_SPUR_X - 5, to: FORECOURT.east + 5, highway: true },
  // On south past the runway's east end to the south shore's kerb road, which it meets at a bend.
  { axis: 'ns', at: FORECOURT.east, width: 10, from: FORECOURT.north - 5, to: TUNNEL_SHORE_Z + 5, highway: true },
  // The south shore's kerb road: on from the Mudshark Tunnel's cut (mudshark-tunnel.ts) east to the perimeter road.
  { axis: 'ew', at: TUNNEL_SHORE_Z, width: 10, from: TUNNEL_SHORE_END, to: FORECOURT.east + 5, highway: true },
];

/**
 * The jet centre's road (private-aviation.ts): on from where the apron road's underpass comes up on the private side,
 * past the end of its merge tapers, then south at a bend to a T on the kerb road. The jet centre's lounge stands at its
 * corner, facing the tunnel's mouth across it.
 */
export const JET_ROAD_X = APRON_PRIVATE_END + TUNNEL_TAPER + 5;
export const JET_CENTER_ROADS: readonly Road[] = [
  { axis: 'ew', at: APRON_PRIVATE_Z, width: 10, from: APRON_PRIVATE_END, to: JET_ROAD_X + 5, highway: true },
  { axis: 'ns', at: JET_ROAD_X, width: 10, from: APRON_PRIVATE_Z - 5, to: TUNNEL_SHORE_Z + 5, highway: true },
];
