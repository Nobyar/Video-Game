# Fork roadmap

What this fork's owner has asked for, set against what the original game (`BigOleHealz/Video-Game`) already has. On 2026-12-05 the fork's `main` was reset to the original's `main`, because the original had built its own scuba tank, submarine, caves, Isla Larga and airport island, and the fork's earlier versions of those conflicted with them. The fork's earlier work is kept on the branch `fork-before-rebase`.

Everything below is built on the original's code, as small PRs, so the original's developer can take any of it.

## Already in the original (nothing to build)

| Asked for | In the original |
| --- | --- |
| Scuba tank that runs out | Five minutes of air, refilled at the surface (`shared/tank.ts`) |
| A sub the player can drive, dive and surface, with a view from inside | Three-seat sub for hire at the East Quay jetty head (`shared/sub.ts`) |
| Underwater caves to explore | Blackwater Caves: tunnels, air pockets, loot (`shared/sea-caves.ts`) |
| A wider map with a big island for a city | Isla Larga, 4.5 km east, a natural island with beaches (`world/isla-larga.ts`) |
| A big highway onto and off the island | Dual carriageway from the mainland, a cable-stayed high bridge over the cruise channel (`world/isla-highway.ts`) |
| An airport island on the same highway | Airport island south-east of the mainland, with a runway, an apron road, a drawbridge and a trumpet interchange (`world/airport-interchange.ts`) |

## Changes to what the original has

1. **Sub seats six** (the original seats three). In review as its own PR.

## Still to build

Each numbered line is one PR. The original's plan names the Isla Larga city, the airport's facilities and the Mudshark Tunnel as later features, so check `docs/PLAN.md` on the original before starting any of these: it may have been specced or built there since.

### A. Isla Larga city

1. Neighbourhood streets off the highway's boulevard, past the first grid. **Built**: a west avenue near the shore (x 4640), the grid's streets carried west to it, and a north street (z -120) closing the avenues' far ends (`ISLA_ROADS` in `shared/world/isla-larga.ts`). The south is left for the sports fields and the east shore for the boardwalk.
2. Homes. **Built**: 34 detached stucco houses of one or two storeys, hip or flat roofs, on lots cut along the neighbourhood streets clear of the beach and of downtown, the sports fields, the east shore and the highway's landing (`shared/world/isla-homes.ts`, `isla-districts.ts`, `client/src/isla-homes-view.ts`).
3. Businesses.
4. Sports complex and fields.
5. Beach furniture: chairs, umbrellas, lifeguard stands.
6. Beachgoers and lifeguards.
7. Boardwalk deck and promenade.
8. Boardwalk casinos (one walk-in on the existing casino floor, the rest facades).
9. Resorts.
10. Restaurants (one walk-in).
11. Under the highway interchange: tents and the people who live there.
12. Tunnel mouth there, and the sewer below.
13. Marina docks.
14. Yachts.

### B. Airport

1. Air traffic control tower. **Built** (`shared/world/airport-tower.ts`, `client/src/airport-tower-view.ts`).
2. Four airline hangars with their names and logos: Shiett Airlines, Deport Air, Divided Airlines, Unamerican Airlines. The logos are original marks, not copies of any real carrier's. **Built** (`shared/world/airport-hangars.ts`, `client/src/airport-hangars-view.ts`).
3. Terminal building with gates out to the apron. **Built** (`shared/world/airport-terminal.ts`, `client/src/airport-terminal-view.ts`).
4. Car park with parked cars and buses.
5. Planting round the terminal and roads.
6. Mudshark Tunnel: an underwater road tunnel from the airport back to the city's roads, with a green highway sign reading "Mudshark Tunnel" over each portal. The viaduct system (`shared/viaduct.ts`) already carries a road at any height, so the tunnel's road can be a viaduct that dips under the seabed; what it adds is a portal cut in the ground at each end, a dry volume the sea and swimming leave alone, and the tube itself. Split it: route and road, portals and dry volume, tube and signs. **Built in the world:** `shared/world/mudshark-tunnel.ts` has the route (street 61 / avenue 32 east onto a portal island, down a 7 % cut, along the seabed under the airport's west edge, and up a cut on its south shore to a kerb road), the colliders and the dry volume; `client/src/tunnel-view.ts` draws it. Signs over the portals and traffic are still to do.
7. Traffic through the tunnel.
8. Private jet centre (Bayside Jet Center) on the runway's south side: apron, five stands and a taxiway link onto the runway (`shared/world/private-aviation.ts`). Kept north of z 420, clear of the Mudshark Tunnel's south-shore cut.
9. The jet centre's lounge and private hangar.
10. Small private jets parked on the stands that players can fly: no hover and no weapons, slower than the F-35B, a pilot and passengers.

### C. Private island (boat only)

1. Land, beaches and shoreline, with no bridge; map marker. **Built**: Cayo Sereno, an isle off the east reef wall, x 330..476, z -534..-406, about 250 m east of East Quay (`shared/world/private-island.ts`). A cave mouth on its west side (C14) means a new branch of the caves running east under the plateau to the wall facing it.
2. Residents' docks with moored boats and jet skis.
3. Cart paths.
4. Golf cart (a new drivable vehicle) and its garage.
5. Beach houses.
6. Pools.
7. Central courtyard garden.
8. Main building with a rooftop patio.
9. Stage and dance floor with a DJ and house music.
10. Dancing crowd, and the bar with its patrons.
11. Casino building.
12. Casino games inside.
13. Big-yacht docks and a yacht.
14. A mouth of the Blackwater Caves on one side.

### E. Fort Boomer (Boomer Key)

1. Boomer Key, east of the mainland and north of the Isla Larga highway, joined by one road bridge (the Boomer Key Bridge) that carries the mainland's north street out to a turning circle. **Built** (`shared/world/fort-island.ts`).
2. Fort Boomer: a five-sided brick fort with its moat, a bridge over the moat to its gate, and its parade ground.

Boomer Key is the first natural island on the plateau, where sea life lives: `server/src/marine.ts` rolls sea life's homes against the lands without it, so every animal the same seed placed before stays put.

### F. Cayo Pilar (the mid-bridge island)

The owner's ask of 2026-12-05: an island between the mainland and Isla Larga that the highway passes over and stands on, with beaches, businesses, houses and streets, highway ramps down to it, and a homeless camp under the highway (abandoned cars, burning oil drums, tents, trash, dogs, people in worn clothes: gritty, never a caricature of the people living there).

1. The island, its beaches and streets, the highway lifted 10 m over it on piers (columns with colliders where they stand on its ground), and the airport's drawbridge leaving from its south shore. **Built** (`shared/world/cayo-pilar.ts`; the deck's profile in `isla-highway.ts`). The owner asked for it large: about 700 by up to 570 m (some 25 ha), filling the water between its neighbours, with a 9-avenue, 8-street grid and 560 m of open ground under the deck between the end streets. Only the end streets and the middle avenue pass under the deck (`underpass` roads, so highway traffic doesn't stop at them); the other avenues stop at the frontage streets, leaving the strips beside the deck for the ramps. Zombie rooms draw their spawns from every corner but the island's, so the city's waves don't thin out.
2. On and off ramps: a diamond at the middle avenue. **Built** (`shared/world/pilar-ramps.ts`): each carriageway has an exit and an entrance, one-lane ramps on their own girders beside the deck (35 m alongside it where its barriers open, `RAMP_OPENINGS` in `isla-highway.ts`, then 200 m down at under 7 %), meeting two short ramp streets that cross the middle avenue at x 646. Their columns have colliders where they stand on ground; the client draws them into the highway's cell meshes (no extra draws).
3. The camp under the highway, between the piers. **Scenery built** (`shared/world/pilar-camp.ts`, drawn by `client/src/pilar-camp-view.ts`): about 75 tents and tarp lean-tos in camps of three to five round oil drums (most of them burning, their flames in the shared flame sheets), mattresses, dumped sofas, loaded shopping carts, pallets, trash bags, stains, litter in the gutters of the streets that pass under, and abandoned cars (the tier's own traffic models, glass gone, faded, down on flat tyres) in the open middle between the column rows. The solid things have colliders. Drawn as one mesh per 120 m stretch, hidden past the draw distance. **People and dogs built** (`shared/world/pilar-camp-people.ts`, server `pilar-camp-people.ts` on the shared `marked-crowd.ts` with Club Lucero): about forty residents who sit on crates and the sofas or stand warming at the lit drums, and nine dogs tied by the tents. They use their own look range (`CAMP_LOOK`, 96 to 111): the client dresses the street cast in faded, dirt-marked clothes (`client/src/worn.ts`), the same people as anywhere else. They scatter from gunfire like any crowd and are posted again once nobody is watching; a dead dog comes back 90 s later out of sight. Only players within 150 m are sent them.
4. Houses and businesses. **Built** (`shared/world/pilar-buildings.ts`): about 225 kit buildings on lots cut along the streets' frontages (seeded): office towers (26 to 44 m) and apartment blocks downtown round the middle avenue, shops, cafés and garages along the frontage and cross streets, and detached houses on the shore streets and the south-east lobe, kept low there under the airliners' approach. They are plain kit buildings (one box collider each, streamed by cell like the city's), appended after the city's so no pane or building index moves. The strip between the frontage streets stays open for the highway, its ramps and the camps; Ephue Bank's lot on avenue 500 is reserved (`PILAR_RESERVED`).

Cayo Pilar stands in the deep off the plateau: `server/src/marine.ts` leaves it out of sea life's seeding lands, like Boomer Key.

## Lessons from the first attempt (on `fork-before-rebase`)

- Anything merged into the city's big meshes is drawn in every view. New districts need their own meshes with a distance range, or Low's triangle budgets fail from across the bay.
- Adding a land reshuffles where manatee groups live and where seabed outcrops fall; widening the sea reshuffles more. Keep old cells on their old seeds.
- A bridge across a channel strands AI boats sent from its far side.
- The full browser and performance suite runs on this fork (Actions are on). Label a PR `full-ci` before merging anything that touches the world's layout.
