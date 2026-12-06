import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { AIRPORT_APRON_Z, AIRPORT_ISLAND, AIRPORT_RUNWAY } from '@game/shared';
import { AirportLightsView, airfieldLights, airfieldParts, papiLights, WINDSOCK } from './airport-lights-view';
import { AIRPORT_TAXIWAYS, airportTaxiMarkings } from './block-view';

const R = AIRPORT_RUNWAY;
const [N, S] = [R.z - R.width / 2, R.z + R.width / 2];
const onRunway = (x: number, z: number) => x >= R.west && x <= R.east && z >= N && z <= S;
const onTaxiway = (x: number, z: number) => AIRPORT_TAXIWAYS.xs.some((t) => Math.abs(x - t) <= AIRPORT_TAXIWAYS.width / 2) && z >= AIRPORT_APRON_Z && z <= N;

describe('airfield lights', () => {
  it('lines both runway edges and both ends, and both sides of each taxiway, all off the paving and on the island', () => {
    const lights = airfieldLights();
    const of = (c: string) => lights.filter((l) => l.colour === c);
    // Both sides, the north one less a light where a taxiway's mouth meets the edge.
    expect(of('white').filter((l) => l.z < R.z).length).toBeGreaterThanOrEqual(of('white').filter((l) => l.z > R.z).length - AIRPORT_TAXIWAYS.xs.length);
    expect(of('white').length).toBeGreaterThanOrEqual(2 * Math.floor((R.east - R.west) / 60));
    expect(of('green').filter((l) => l.x < R.west).length).toBeGreaterThan(10);
    expect(of('green').filter((l) => l.x > R.east).length).toBeGreaterThan(10);
    expect(of('blue').length).toBeGreaterThanOrEqual(3 * 2 * AIRPORT_TAXIWAYS.xs.length);
    for (const l of [...lights, ...papiLights()]) {
      expect(onRunway(l.x, l.z) || onTaxiway(l.x, l.z), `${l.colour} light at ${l.x}, ${l.z}`).toBe(false);
      expect(l.x > AIRPORT_ISLAND.west && l.x < AIRPORT_ISLAND.east && l.z > AIRPORT_ISLAND.north && l.z < AIRPORT_ISLAND.south).toBe(true);
    }
  });

  it('puts a PAPI north of each touchdown zone, two white and two red, and the windsock between runway and apron', () => {
    const papi = papiLights();
    expect(papi.length).toBe(8);
    expect(papi.filter((l) => l.colour === 'red').length).toBe(4);
    for (const l of papi) expect(l.z).toBeLessThan(N);
    expect(WINDSOCK.z).toBeLessThan(N - 2);
    expect(WINDSOCK.z).toBeGreaterThan(AIRPORT_APRON_Z + 6);
    expect(AIRPORT_TAXIWAYS.xs.every((x) => Math.abs(WINDSOCK.x - x) > 20)).toBe(true);
  });

  it('paints yellow taxiway centre lines and hold-short bars between the apron road and the runway', () => {
    const paint = airportTaxiMarkings();
    expect(paint.length).toBe(3 * AIRPORT_TAXIWAYS.xs.length);
    for (const [w, e, n, s] of paint) {
      expect(w).toBeLessThan(e);
      expect(n).toBeLessThan(s);
      expect(s).toBeLessThanOrEqual(N);
      expect(n).toBeGreaterThan(AIRPORT_APRON_Z);
    }
  });

  it('is two merged meshes of matching parts, drawn at first, then hidden past its draw distance', () => {
    const { fixtures, lenses } = airfieldParts();
    for (const p of [...fixtures, ...lenses]) {
      expect(p.index).toBeNull();
      for (const name of ['position', 'normal', 'uv', 'color']) expect(p.getAttribute(name), name).toBeDefined();
      p.dispose();
    }
    const view = new AirportLightsView(300);
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.length).toBe(2);
    const far = new THREE.Vector3(R.west - 1000, 2, R.z);
    for (let i = 0; i < 3; i++) {
      view.update(far);
      expect(view.group.visible).toBe(true);
    }
    view.update(far);
    expect(view.group.visible).toBe(false);
    view.update(new THREE.Vector3(R.west - 200, 2, R.z));
    expect(view.group.visible).toBe(true);
    view.dispose();
  });
});
