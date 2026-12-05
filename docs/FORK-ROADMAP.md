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

1. Neighbourhood streets off the highway's boulevard, past the first grid.
2. Homes.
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
2. Residents' docks with moored boats and jet skis. **Built**: a timber walk off the south shore to a T-head, with a cruiser, a speedboat, a RIB and two jet skis (`RESIDENTS_DOCK`, `RESIDENTS_BERTHS`).
3. Cart paths. **Built**: a ring round the courtyard garden and paths out to the dock, the dance floor, the casino and the beach houses (`CART_PATHS`, the site plan in `private-island.ts`; drawn by `client/src/private-island-view.ts`, one mesh hidden past the draw distance).
4. Golf cart (a new drivable vehicle) and its garage. **Built**: `VehicleModel.GolfCart` (`shared/golf-cart.ts`), a 520 kg electric cart governed to 24 km/h with a bench for two, built in code (`client/src/golf-cart-model.ts`) and drawn by the armour view; two park in a shed by the dock path (`CART_GARAGE`, `GOLF_CART_SPOTS`, the last vehicle ids).
5. Beach houses. **Built**: six single-storey houses on the grass's edge, each with a glass front and a deck toward the sea (`BEACH_HOUSES`); solid from outside, no walk-in yet.
6. Pools. **Built**: four 4 x 6 m swimming pools beside the houses with room for one (`HOUSE_POOLS`), cut into the isle's heightfield (`Land.pits`, on its grid so the walls are sheer), with treads, a stone rim, and water you wade and swim in (`SWIM_POOLS`).
7. Central courtyard garden. **Built**: inside the cart ring, a paved round plaza with a two-tier stone fountain, a clipped hedge with a gap and walkway for every spoke, flower beds, four benches and eight royal palms (`GARDEN`, `gardenStatics`, `GARDEN_PALMS` in the city's palms).
8. Main building with a rooftop patio. **Built**: two white storeys north of the garden with a glass front and an entrance canopy, an open stair up the east side to a teak roof patio behind a parapet, with a pergola, a bar and loungers looking over the garden (`MAIN_BUILDING`, `mainBuildingStatics`); solid from outside, no walk-in yet.
9. Stage and dance floor with a DJ and house music. **Built**: at the west spoke's end, a raised stage under a lighting truss with the DJ's booth, speaker stacks and steps up its back, and a lit dance floor whose tiles flash on the beat. The DJ plays original synthesized house music at 124 BPM on the world clock, like the Beach Club's (`ISLAND_STAGE`, `ISLAND_DANCE_FLOOR`, `ISLAND_DJ`; client `audio/club-music.ts`).
10. Dancing crowd, and the bar with its patrons. **Built**: sixteen dancers on the floor, the DJ at the decks, and a beach bar under a canvas shade with a bartender and five patrons (`ISLAND_PEOPLE`, `ISLAND_BAR`). They are real pedestrians held at their marks like Club Lucero's (server `island-crowd.ts` on the shared `MarkedCrowd`), sent only to players within 120 m.
11. Casino building. **Built**: a limestone hall at the east spoke's end with dark glass high up, a gold cornice and a marquee over wide doors you walk or drive a cart through; inside, carpet, papered walls and chandeliers (`ISLAND_CASINO`, `islandCasinoStatics`).
12. Casino games inside. **Built**: Palma de Sal's blackjack table and roulette table, with the same rules, stakes and wallet, laid out in the middle of the hall (`ISLAND_CASINO_VENUE` moves the shared table layout). The hall is walked into, with no door teleport, and has no slot machines. The server runs a second `Casino` for it (`room.islandCasino`); the client draws only the tables, cards, chips and wheel there (`CasinoRoom` with `shell` false).
13. Big-yacht docks and a yacht. **Built**: a long timber pier off the east shore out past the beach into deep water (`YACHT_PIER`, a piled land marked `overDeep` so the seabed runs on under it), with a 40 m superyacht moored along its north face and the south face free for a visitor's boat. The yacht is moored scenery you can board, not a vehicle: a gangway through an opening in the pier's edge leads onto its main deck, and a stern stair climbs to the upper deck (`SUPERYACHT`, `superyachtStatics`). A drivable superyacht would be a new vehicle model, left for later.
14. A mouth of the Blackwater Caves on one side. **Built**: an east passage climbs about 140 m from the caves' loop under the plateau to a third mouth in the reef wall's east face, 16 m down, about 48 m across the deep from the island's north-west shore (`mouthE` in `shared/sea-caves.ts`). The cave now meshes in two snug boxes on one lattice (`CAVE_REGIONS`) instead of one big one.

### E. Fort Boomer (Boomer Key)

1. Boomer Key, east of the mainland and north of the Isla Larga highway, joined by one road bridge (the Boomer Key Bridge) that carries the mainland's north street out to a turning circle. **Built** (`shared/world/fort-island.ts`).
2. Fort Boomer: a five-sided brick fort with its moat, a bridge over the moat to its gate, and its parade ground.

Boomer Key is the first natural island on the plateau, where sea life lives: `server/src/marine.ts` rolls sea life's homes against the lands without it, so every animal the same seed placed before stays put.

## Lessons from the first attempt (on `fork-before-rebase`)

- Anything merged into the city's big meshes is drawn in every view. New districts need their own meshes with a distance range, or Low's triangle budgets fail from across the bay.
- Adding a land reshuffles where manatee groups live and where seabed outcrops fall; widening the sea reshuffles more. Keep old cells on their old seeds.
- A bridge across a channel strands AI boats sent from its far side.
- The full browser and performance suite runs on this fork (Actions are on). Label a PR `full-ci` before merging anything that touches the world's layout.
