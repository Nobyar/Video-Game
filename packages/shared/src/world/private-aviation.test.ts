import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, PhysicsWorld } from '../physics';
import { CITY_WITH_BASE } from '../index';
import { AIRPORT_ISLAND, AIRPORT_RUNWAY } from './isla-larga';
import { AIRLINE_HANGAR_ROW } from './airport-hangars';
import { mapPois } from './map';
import { APRON_PRIVATE_END, APRON_PRIVATE_Z, TUNNEL_CUTS } from './mudshark-tunnel';
import { JET_CENTER, JET_HANGAR, JET_HANGAR_PLOT, JET_LOUNGE, jetCenterStatics, jetHangarBoxes, jetLoungeBoxes, JET_LINK, JET_LOUNGE_PLOT, JET_STAND_HALF, JET_STANDS, jetCenterPavement, jetStandMarkings } from './private-aviation';

const layout = CITY_WITH_BASE;
type Rect = readonly [number, number, number, number];
const inside = ([w, e, n, s]: Rect, o: Rect): boolean => w >= o[0] - 1e-6 && e <= o[1] + 1e-6 && n >= o[2] - 1e-6 && s <= o[3] + 1e-6;
const apart = (a: Rect, b: Rect): boolean => a[1] <= b[0] || a[0] >= b[1] || a[3] <= b[2] || a[2] >= b[3];
const apron: Rect = [JET_CENTER.west, JET_CENTER.east, JET_CENTER.north, JET_CENTER.south];
const runwaySouth = AIRPORT_RUNWAY.z + AIRPORT_RUNWAY.width / 2;

describe('the jet centre', () => {
  it('sits on the airport island south of the runway, across it from the airline hangars', () => {
    expect(JET_CENTER.west).toBeGreaterThan(AIRPORT_RUNWAY.west);
    expect(JET_CENTER.east).toBeLessThan(AIRPORT_RUNWAY.east);
    expect(JET_CENTER.north).toBeGreaterThan(runwaySouth);
    expect(JET_CENTER.south).toBeLessThan(AIRPORT_ISLAND.south - 5);
    expect(JET_CENTER.north).toBeGreaterThan(AIRLINE_HANGAR_ROW.south);
  });

  it("leaves the south strip to the apron road's underpass and the Mudshark Tunnel (their cuts and roads from z 406)", () => {
    for (const c of TUNNEL_CUTS) expect(c.north > JET_CENTER.south || c.south < JET_CENTER.north || c.east < JET_CENTER.west || c.west > JET_CENTER.east).toBe(true);
  });

  it('is joined to the runway by its link, edge to edge, so taxiing never leaves the paving', () => {
    const [main, link] = jetCenterPavement();
    expect(main).toEqual(apron);
    expect(link![2]).toBeCloseTo(runwaySouth, 6);
    expect(link![3]).toBeCloseTo(JET_CENTER.north, 6);
    expect(link![0]).toBeGreaterThan(JET_CENTER.west);
    expect(link![1]).toBeLessThan(JET_CENTER.east);
    for (const r of jetCenterPavement()) expect(inside(r, [AIRPORT_ISLAND.west, AIRPORT_ISLAND.east, AIRPORT_ISLAND.north, AIRPORT_ISLAND.south])).toBe(true);
  });

  it('has stands on the apron, apart from each other, the link mouth and the buildings, nose to the runway', () => {
    const boxes = JET_STANDS.map((s): Rect => [s.x - JET_STAND_HALF.x, s.x + JET_STAND_HALF.x, s.z - JET_STAND_HALF.z, s.z + JET_STAND_HALF.z]);
    const linkMouth: Rect = [JET_LINK.x - JET_LINK.width / 2, JET_LINK.x + JET_LINK.width / 2, JET_CENTER.north, JET_CENTER.south];
    for (const [i, b] of boxes.entries()) {
      expect(inside(b, apron)).toBe(true);
      expect(apart(b, linkMouth)).toBe(true);
      expect(apart(b, [JET_LOUNGE_PLOT.west, JET_LOUNGE_PLOT.east, JET_LOUNGE_PLOT.north, JET_LOUNGE_PLOT.south])).toBe(true);
      expect(apart(b, [JET_HANGAR_PLOT.west, JET_HANGAR_PLOT.east, JET_HANGAR_PLOT.north, JET_HANGAR_PLOT.south])).toBe(true);
      for (const o of boxes.slice(i + 1)) expect(apart(b, o)).toBe(true);
      expect(JET_STANDS[i]!.yaw).toBe(0);
    }
    expect(inside([JET_HANGAR_PLOT.west, JET_HANGAR_PLOT.east, JET_HANGAR_PLOT.north, JET_HANGAR_PLOT.south], apron)).toBe(true);
  });

  it("puts the lounge at the underpass's mouth: off the apron, across the jet centre's road from the tunnel, clear of every road and cut", () => {
    const plot: Rect = [JET_LOUNGE_PLOT.west, JET_LOUNGE_PLOT.east, JET_LOUNGE_PLOT.north, JET_LOUNGE_PLOT.south];
    expect(apart(plot, apron)).toBe(true);
    expect(inside(plot, [AIRPORT_ISLAND.west, AIRPORT_ISLAND.east, AIRPORT_ISLAND.north, AIRPORT_ISLAND.south])).toBe(true);
    // Straight ahead of a car coming up out of the underpass: its road's line crosses the plot, past the road's bend.
    expect(JET_LOUNGE_PLOT.north).toBeLessThan(APRON_PRIVATE_Z);
    expect(JET_LOUNGE_PLOT.south).toBeGreaterThan(APRON_PRIVATE_Z);
    expect(JET_LOUNGE_PLOT.west).toBeGreaterThan(APRON_PRIVATE_END);
    for (const r of layout.roads) {
      const box: Rect = r.axis === 'ew' ? [r.from, r.to, r.at - r.width / 2 - 1, r.at + r.width / 2 + 1] : [r.at - r.width / 2 - 1, r.at + r.width / 2 + 1, r.from, r.to];
      expect(apart(box, plot), `road at ${r.at}`).toBe(true);
    }
    for (const c of TUNNEL_CUTS) expect(apart([c.west, c.east, c.north, c.south], plot)).toBe(true);
    for (const l of layout.lamps) expect(l.x > plot[0] - 1 && l.x < plot[1] + 1 && l.z > plot[2] - 1 && l.z < plot[3] + 1, `lamp ${l.x},${l.z}`).toBe(false);
  });

  it('paints only on its own paving', () => {
    const paving = jetCenterPavement();
    for (const m of jetStandMarkings()) expect(paving.some((p) => inside(m, p)), `${m}`).toBe(true);
  });

  it('keeps clear of every road, lamp and parked vehicle', () => {
    for (const r of layout.roads) {
      const box: Rect = r.axis === 'ew' ? [r.from, r.to, r.at - r.width / 2, r.at + r.width / 2] : [r.at - r.width / 2, r.at + r.width / 2, r.from, r.to];
      for (const p of jetCenterPavement()) expect(apart(box, p), `road at ${r.at}`).toBe(true);
    }
    const near = (x: number, z: number, pad: number) => x > JET_CENTER.west - pad && x < JET_CENTER.east + pad && z > JET_CENTER.north - pad && z < JET_CENTER.south + pad;
    for (const l of layout.lamps) expect(near(l.x, l.z, 1), `lamp ${l.x},${l.z}`).toBe(false);
    for (const v of layout.vehicles) expect(near(v.x, v.z, 4), `vehicle ${v.x},${v.z}`).toBe(false);
  });

  it('is on the map, on the apron', () => {
    const poi = mapPois(layout).find((p) => p.id === 'jet-center');
    expect(poi?.name).toBe(JET_CENTER.name);
    expect(inside([poi!.x, poi!.x, poi!.z, poi!.z], apron)).toBe(true);
  });
});

describe('the jet centre buildings', () => {
  beforeAll(() => initPhysics());

  it('stand on their plots, clear of the stands and the link', () => {
    for (const b of jetCenterStatics()) {
      const r: Rect = [b.x - b.hx, b.x + b.hx, b.z - b.hz, b.z + b.hz];
      const plots: Rect[] = [[JET_LOUNGE_PLOT.west, JET_LOUNGE_PLOT.east, JET_LOUNGE_PLOT.north, JET_LOUNGE_PLOT.south], [JET_HANGAR_PLOT.west, JET_HANGAR_PLOT.east, JET_HANGAR_PLOT.north, JET_HANGAR_PLOT.south]];
      expect(plots.some((p) => inside(r, p)), `box at ${b.x},${b.z}`).toBe(true);
      for (const s of JET_STANDS) expect(apart(r, [s.x - JET_STAND_HALF.x, s.x + JET_STAND_HALF.x, s.z - JET_STAND_HALF.z, s.z + JET_STAND_HALF.z])).toBe(true);
    }
    expect(jetLoungeBoxes().length).toBe(10);
    expect(jetHangarBoxes().length).toBe(7);
  });

  it('let a walker in at the lounge doors and through to the desk, and stop one at the glass', () => {
    const physics = new PhysicsWorld(layout);
    const mid = (JET_LOUNGE.west + JET_LOUNGE.east) / 2;
    const walk = (id: number, x: number, z: number, dz: number): number => {
      physics.addCharacter(id, x, 1, z);
      let at = { x, y: 1, z };
      for (let i = 0; i < 100; i++) at = physics.moveCharacter(id, 0, dz / 100);
      physics.removeCharacter(id);
      return at.z;
    };
    // From the stands through the airside door, up to the desk.
    expect(walk(1, mid, JET_LOUNGE.north - 3, 8)).toBeGreaterThan(JET_LOUNGE.north + 4);
    // Into the glass beside the door: stopped outside.
    expect(walk(2, mid + 8, JET_LOUNGE.north - 3, 8)).toBeLessThan(JET_LOUNGE.north);
    // In from the jet centre's road through the landside door (west), and stopped by the solid west wall beside it.
    const midZ = (JET_LOUNGE.north + JET_LOUNGE.south) / 2;
    const walkX = (id: number, x: number, z: number, dx: number): number => {
      physics.addCharacter(id, x, 1, z);
      let at = { x, y: 1, z };
      for (let i = 0; i < 100; i++) at = physics.moveCharacter(id, dx / 100, 0);
      physics.removeCharacter(id);
      return at.x;
    };
    expect(walkX(3, JET_LOUNGE.west - 3, midZ, 6)).toBeGreaterThan(JET_LOUNGE.west + 2);
    expect(walkX(4, JET_LOUNGE.west - 3, JET_LOUNGE.north + 2, 6)).toBeLessThan(JET_LOUNGE.west);
  });

  it('let a walker into the hangar through its door, and hold one on the roofs', () => {
    const physics = new PhysicsWorld(layout);
    const mid = (JET_HANGAR.west + JET_HANGAR.east) / 2;
    physics.addCharacter(1, mid, 1, JET_HANGAR.north - 3);
    let at = { x: mid, y: 1, z: JET_HANGAR.north - 3 };
    for (let i = 0; i < 100; i++) at = physics.moveCharacter(1, 0, 0.12);
    expect(at.z).toBeGreaterThan(JET_HANGAR.north + 6);
    physics.removeCharacter(1);
    physics.addCharacter(2, mid, 20, (JET_HANGAR.north + JET_HANGAR.south) / 2);
    expect(20 - physics.groundBelow(2, 30)!).toBeCloseTo(JET_HANGAR.eave + JET_HANGAR.roof, 0);
    physics.addCharacter(3, (JET_LOUNGE.west + JET_LOUNGE.east) / 2 + 8, 20, (JET_LOUNGE.north + JET_LOUNGE.south) / 2);
    expect(20 - physics.groundBelow(3, 30)!).toBeCloseTo(JET_LOUNGE.height + JET_LOUNGE.roof, 0);
  });

  it('leave the hangar door wide and tall enough for a private jet', () => {
    expect(JET_HANGAR.door).toBeGreaterThan(2 * JET_STAND_HALF.x + 4);
    expect(JET_HANGAR.doorHead).toBeGreaterThan(6);
    expect(JET_HANGAR.south - JET_HANGAR.north).toBeGreaterThan(18);
  });
});
