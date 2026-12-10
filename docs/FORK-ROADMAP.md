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
3. Businesses. **Built**: 22 shops and offices downtown inside the first grid, built to the sidewalk with glass shopfronts, striped awnings, name boards and up to three floors over them (`shared/world/isla-businesses.ts`, `client/src/isla-businesses-view.ts`).
4. Sports complex and fields. **Built**: Isla Sports Park south of the grid, with an 82 by 46 m park football pitch (short of the east avenue, which carries on south to the airport drawbridge), its goals and a covered stand, four floodlight masts, two basketball courts, a fenced tennis court and a clubhouse, plus a map marker (`shared/world/isla-sports.ts`, `client/src/isla-sports-view.ts`). The courts are for show; Harbor Key's court keeps the playable game.
5. Beach furniture: chairs, umbrellas, lifeguard stands. **Built**: 24 umbrella sets on the east and south beaches, knockable like Harbor Key's, and three lifeguard stands (`shared/world/isla-beach.ts`, `client/src/isla-beach-view.ts`).
6. Beachgoers and lifeguards. **Built**: beachgoers chatting in twos or standing with a drink by every third umbrella set, and a lifeguard on each stand's deck. They're posted pedestrians who can be shot, run over or scared, and anyone killed is replaced a minute later (`shared/world/isla-beach-people.ts`, `server/src/isla-beach-people.ts`).
7. Boardwalk deck and promenade. **Built**: a 141 m timber deck along the top of the east beach with a rail and gaps down to the sand, and a paved promenade with benches and lamp posts (`shared/world/isla-boardwalk.ts`, `client/src/isla-boardwalk-view.ts`).
8. Boardwalk casinos (one walk-in on the existing casino floor, the rest facades). **Built** (`shared/world/isla-casinos.ts`, `client/isla-casinos-view.ts`): Golden Tide Casino, Lucky Pelican and Coral Crown Casino, art deco fronts facing the promenade with marquees, bulbs, neon name signs and blade signs, solid to walk and drive into. All three are facades for now: the casino floor and its games are tied to the mainland building, so a walk-in here waits until they can run in more than one place.
9. Resorts. **Built** (`shared/world/isla-resorts.ts`, `client/isla-resorts-view.ts`): Hotel Marisol and Isla Bay Resort south of the casinos, the boulevard's end left open to the boardwalk. Each is a tower with a balcony on every room facing the sea, a glazed lobby and its name on the roof, over a walled pool deck with loungers and umbrellas and a gate onto the promenade. The tower and walls are solid; the pool is a painted surface, not swimmable, and the rooms aren't walk-ins.
10. Restaurants (one walk-in). **Built** (`shared/world/isla-restaurants.ts`, `client/isla-restaurants-view.ts`): La Concha, Casa Marea, Pelican Grill and Blue Hook Fish House along the south shore between the sports park and the beach, each with a striped canopy over a railed terrace of tables facing the sea. Casa Marea is the walk-in, with a map marker: through its door is a tiled dining room with tables and chairs, pendant lamps, a bar with stools along one wall and the kitchen pass at the back; its walls, furniture and counters are solid. The other three are solid buildings. Blue Hook stands across the east avenue from the rest, which carries on south to the airport drawbridge.
11. Under the highway interchange: tents and the people who live there. **Moved**: the owner asked for the encampment on Cayo Pilar, the island under the middle of the Isla Larga bridge, and it is built there instead.
12. Tunnel mouth there, and the sewer below. **Built** (`shared/world/isla-sewer.ts`, `client/isla-sewer-view.ts`): the Isla storm drain. Its mouth is an open cut in the grass south of the boulevard where the highway lands, with a stair down, parapets, bollards across the top and a concrete headwall over the portal. The sewer runs east under the ground and turns south under the shore avenue to a dead end with a grated outfall: 3.6 m wide and 2.8 m high, a wet channel down the floor and caged lamps on the ceiling. Walls, roof, stair and floor are solid. The island's ground is sunk under it and capped again at street level, so the street over it is unchanged, and it is a dry volume under the sea's level like the Mudshark Tunnel's (no swimming, wading or underwater view inside). Map marker.
13. Marina docks. **Built** (`shared/world/isla-marina.ts`): Puerto Isla, timber docks on piles off the west shore north of the highway's landing: a gangway up onto the beach, a spine pier along the shore and five finger piers running west with berths between them, in water 2 to 10 m deep short of the plateau's drop-off. Drawn by the existing dock view (boards, pilings, cleats, fenders, ladders at the finger tips you can climb from the water) in meshes of its own; left out of sea-life seeding so no animal moves. Map marker.
14. Yachts. **Built** (`shared/world/isla-yachts.ts`, `client/isla-yachts-view.ts`): Sea Lark, Blue Haven and Marisol II moored in Puerto Isla's berths, bows out, and the larger Isla Bella alongside the spine pier. Code-built motor yachts: a white hull flaring from a narrow keel with a boot stripe, teak decks, rails, cabins with dark glass, flybridges with biminis on some. Moored scenery, not vehicles: hulls and cabins are solid and their decks can be stood on.
15. Courtyard (asked for on 2026-12-05). **Built** (`shared/world/isla-courtyard.ts`, `client/isla-courtyard-view.ts`): Plaza del Sol, the open middle of the downtown block south of the boulevard, reached down the alleys between the shops. Terracotta paving round a two-tier fountain, hedged planters in the corners, benches facing the fountain, café tables under umbrellas along the long sides and strings of lights overhead. The fountain, planters and benches are solid. It has a map marker.
16. Music stage (asked for on 2026-12-05). **Built** (`shared/world/isla-stage.ts`, `client/isla-stage-view.ts`): the Shoreline Stage in the north-east corner behind the east avenue's homes, facing south down the boardwalk over a lawn. A raised deck with a back wall and a sunset screen, a roof on four truss towers with coloured lights and the name on a banner, speaker stacks at the front corners, stairs up each end and a mixing desk under a canopy on the lawn. Deck, stairs, walls, towers, speakers and desk are solid; map marker. No music or performers yet.
17. Bars (asked for on 2026-12-05). **Built** (`shared/world/isla-bars.ts`, `client/isla-bars-view.ts`): The Sandbar and Driftwood Bar on the sand below the boardwalk, in the long gaps between the umbrella sets, and Low Tide at the edge of the Shoreline Stage's lawn. Each is a timber hut with a thatched hip roof, a slatted counter with stools, shelves of bottles, a string of bulbs and its name over the front. You can walk up to the counter or round its open end and behind it; the counter, back wall, posts and stools are solid. Map marker on The Sandbar.

### B. Airport

1. Air traffic control tower. **Built** (`shared/world/airport-tower.ts`, `client/src/airport-tower-view.ts`).
2. Four airline hangars with their names and logos: Shiett Airlines, Deport Air, Divided Airlines, Unamerican Airlines. The logos are original marks, not copies of any real carrier's. **Built** (`shared/world/airport-hangars.ts`, `client/src/airport-hangars-view.ts`).
3. Terminal building with gates out to the apron. **Built** (`shared/world/airport-terminal.ts`, `client/src/airport-terminal-view.ts`).
4. Car park with parked cars and buses. **Built** (`shared/world/airport-car-park.ts`). The two shuttle buses are drivable (`shared/bus.ts`, VehicleModel.Bus): eleven passenger seats, a heavy diesel's pull, drawn with the modelled land vehicles (`client/src/bus-model.ts`, `armor-view.ts`).
5. Baggage trucks on the gate stand, drivable, loaded with suitcases that fall off when driven roughly (hard swerves, crashes, tipping) and lie where they land; parked back at the stand they are loaded again. **Built** (`shared/baggage-truck.ts`, `server/src/baggage.ts`, `client/src/baggage-truck-model.ts`, `client/src/baggage-drops-view.ts`).
5. Planting round the terminal and roads. **Built** with the car park: a hedged garden bed and the terminal's planters; the kerb palms come with the roads.
6. Mudshark Tunnel: an underwater road tunnel from the airport back to the city's roads, with a green highway sign reading "Mudshark Tunnel" over each portal. The viaduct system (`shared/viaduct.ts`) already carries a road at any height, so the tunnel's road can be a viaduct that dips under the seabed; what it adds is a portal cut in the ground at each end, a dry volume the sea and swimming leave alone, and the tube itself. Split it: route and road, portals and dry volume, tube and signs. **Built in the world:** `shared/world/mudshark-tunnel.ts` has the route (street 61 / avenue 32 east onto a portal island, down a 7 % cut, along the seabed under the airport's west edge, and up a cut on its south shore to a kerb road), the colliders and the dry volume; `client/src/tunnel-view.ts` draws it. Signs over the portals and traffic are still to do.
7. Traffic through the tunnel. **Built:** each bore is a one-lane `Ramp` (`TUNNEL_RAMPS`) joined to street 61 (waiting for avenue 32's lights) and the airport's kerb road. Its cars are the highway's own, made under the roof for a player near a portal and driven out towards them (`tunnelTraffic` in `server/src/traffic.ts`); the city's cars stay in the city.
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
2. Fort Boomer: a five-sided brick star fort with its moat, a causeway over the moat to its gate, and its parade ground. **Built** (`shared/world/fort-boomer.ts`, `client/src/fort-view.ts`): five curtains with an arrowhead bastion on every corner and a sentry box on each point, solid walls with one gate, a swimmable moat that follows the star (a `Basin` with a `scarp` on the isle land drives its ground, collider and pool), casemates, guns and a flagstaff.
3. Two floors and a way up: every curtain but the gate's holds two tiers of casemate rooms, open to the parade ground through arcades, with gun ports in the outer wall and the gun deck on their roof. A stair inside each climbs from the ground floor to a landing on the second floor and on up to the guns, through wells with rails round them. **Built** (`CASEMATE` and `casemateParts` in `shared/world/fort-boomer.ts`).
4. Furnish and improve the fort: guns in the casemates, barracks, a powder magazine and lanterns. **Built** (`shared/world/fort-furniture.ts`, solid: a gun run out to the port in each ground-floor room, two-tier bunks upstairs on the barracks curtains, powder casks and crates on the others, round shot by every gun, lanterns on the arcade's piers and by the gate; drawn as one mesh within the furniture range).
5. Working cannons on the gun deck: a player walks up behind one of the 20 guns (two on each curtain, one on each bastion face), presses the use key to man it, aims it with the view within its arc and fires a cannonball that flies the shells' arc and bursts where it lands, every few seconds; the use key again, or walking off, leaves it. **Built** (`shared/world/fort-guns.ts`, `server/src/fort-guns.ts`, `RocketKind.Cannonball`, `FortGunsMessage`; the barrels are one instanced mesh in `client/src/fort-view.ts`).

Boomer Key is the first natural island on the plateau, where sea life lives: `server/src/marine.ts` rolls sea life's homes against the lands without it, so every animal the same seed placed before stays put.

### F. Cayo Pilar (the mid-bridge island)

The owner's ask of 2026-12-05: an island between the mainland and Isla Larga that the highway passes over and stands on, with beaches, businesses, houses and streets, highway ramps down to it, and a homeless camp under the highway (abandoned cars, burning oil drums, tents, trash, dogs, people in worn clothes: gritty, never a caricature of the people living there).

1. The island, its beaches and streets, the highway lifted 10 m over it on piers (columns with colliders where they stand on its ground), and the airport's drawbridge leaving from its south shore. **Built** (`shared/world/cayo-pilar.ts`; the deck's profile in `isla-highway.ts`). The owner asked for it large: about 700 by up to 570 m (some 25 ha), filling the water between its neighbours, with a 9-avenue, 8-street grid and 560 m of open ground under the deck between the end streets. Only the end streets and the middle avenue pass under the deck (`underpass` roads, so highway traffic doesn't stop at them); the other avenues stop at the frontage streets, leaving the strips beside the deck for the ramps. Zombie rooms draw their spawns from every corner but the island's, so the city's waves don't thin out.
2. On and off ramps: a diamond at the middle avenue. **Built** (`shared/world/pilar-ramps.ts`): each carriageway has an exit and an entrance, one-lane ramps on their own girders beside the deck (35 m alongside it where its barriers open, `RAMP_OPENINGS` in `isla-highway.ts`, then 200 m down at under 7 %), meeting two short ramp streets that cross the middle avenue at x 646. Their columns have colliders where they stand on ground; the client draws them into the highway's cell meshes (no extra draws).
3. The camp under the highway, between the piers. **Scenery built** (`shared/world/pilar-camp.ts`, drawn by `client/src/pilar-camp-view.ts`): about 75 tents and tarp lean-tos in camps of three to five round oil drums (most of them burning, their flames in the shared flame sheets), mattresses, dumped sofas, loaded shopping carts, pallets, trash bags, stains, litter in the gutters of the streets that pass under, and abandoned cars (the tier's own traffic models, glass gone, faded, down on flat tyres) in the open middle between the column rows. The solid things have colliders. Drawn as one mesh per 120 m stretch, hidden past the draw distance. **People and dogs built** (`shared/world/pilar-camp-people.ts`, server `pilar-camp-people.ts` on the shared `marked-crowd.ts` with Club Lucero): about forty residents who sit on crates and the sofas or stand warming at the lit drums, and nine dogs tied by the tents. They use their own look range (`CAMP_LOOK`, 96 to 111): the client dresses the street cast in faded, dirt-marked clothes (`client/src/worn.ts`), the same people as anywhere else. They scatter from gunfire like any crowd and are posted again once nobody is watching; a dead dog comes back 90 s later out of sight. Only players within 150 m are sent them.
4. Houses and businesses. **Built** (`shared/world/pilar-buildings.ts`): about 225 kit buildings on lots cut along the streets' frontages (seeded): office towers (26 to 44 m) and apartment blocks downtown round the middle avenue, shops, cafés and garages along the frontage and cross streets, and detached houses on the shore streets and the south-east lobe, kept low there under the airliners' approach. They are plain kit buildings (one box collider each, streamed by cell like the city's), appended after the city's so no pane or building index moves. The strip between the frontage streets stays open for the highway, its ramps and the camps; Ephue Bank's lot on avenue 500 is reserved (`PILAR_RESERVED`).
5. The owner's ask of 2026-12-09: fill the island out with parks (trees, greenery, landscaping, monuments), apartment buildings, a luxury home neighbourhood, canals with walking bridges, a police station and more buildings, one PR per area.
   - Parque Pilar, the bayfront park on the north shore where avenues 500, 580 and the middle avenue end. **Built** (`shared/world/pilar-park.ts`, drawn by `client/src/pilar-park-view.ts`): stone walks in from the three avenues to a round plaza with a two-tier fountain; a 21 m coral-stone obelisk with bronze plaques on the point; a curved colonnade round a bronze armillary sphere; a bronze fishermen's anchor; about forty shade trees (sea grape, mahogany, poinciana: bark trunks under `FoliageView` crowns, its `canopy` option) and twenty palms (the street palms' props, appended last); benches, lamp posts and flower beds. The fountain, monuments, trunks and benches have colliders. Its box is in `PILAR_RESERVED`, so no house stands in it.

Cayo Pilar stands in the deep off the plateau: `server/src/marine.ts` leaves it out of sea life's seeding lands, like Boomer Key.

## Lessons from the first attempt (on `fork-before-rebase`)

- Anything merged into the city's big meshes is drawn in every view. New districts need their own meshes with a distance range, or Low's triangle budgets fail from across the bay.
- Adding a land reshuffles where manatee groups live and where seabed outcrops fall; widening the sea reshuffles more. Keep old cells on their old seeds.
- A bridge across a channel strands AI boats sent from its far side.
- The full browser and performance suite runs on this fork (Actions are on). Label a PR `full-ci` before merging anything that touches the world's layout.
