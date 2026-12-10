import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { AIRLINER_TYPES, AIRPORT_HANGARS, aircraftSpec, CITY_WITH_BASE, hangarAt, isAirliner, type AirlinerType } from '@game/shared';
import { AIRFRAMES } from './aircraft-view';
import { labelTriangles } from './airframe-cut';
import { AIRLINE_PAINT, buildAirliner } from './airliner-model';
import { aircraftSeatShown, AIRCRAFT_ROOF, pilotSeat } from './vehicle-seat';

function meshesOf(t: AirlinerType): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  buildAirliner(t).traverse((o) => (o as THREE.Mesh).isMesh && out.push(o as THREE.Mesh));
  return out;
}

function free(meshes: THREE.Mesh[]): void {
  for (const m of meshes) {
    m.geometry.dispose();
    (m.material as THREE.Material).dispose();
  }
}

/** Every triangle of a built airliner in its frame, and the mesh each came from. */
function triangles(t: AirlinerType): { pos: Float32Array; mesh: string[] } {
  const meshes = meshesOf(t);
  const out: number[] = [];
  const mesh: string[] = [];
  for (const m of meshes) {
    const p = m.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) out.push(p.getX(i), p.getY(i), p.getZ(i));
    for (let k = 0; k < p.count / 3; k++) mesh.push(m.name);
  }
  free(meshes);
  return { pos: new Float32Array(out), mesh };
}

describe('the airliner models', () => {
  for (const t of AIRLINER_TYPES) {
    const s = t.shape;
    describe(t.name, () => {
      it('is one mesh per material, under 6,000 triangles, in its airline\'s paint', () => {
        const meshes = meshesOf(t);
        // No DOM in the unit tests, so no decal sheet.
        expect(meshes.map((m) => m.name)).toEqual(['airliner-paint', 'airliner-wing', 'airliner-glass', 'airliner-metal', 'airliner-tyre']);
        expect((meshes[0]!.material as THREE.MeshStandardNodeMaterial).color.getHex()).toBe(AIRLINE_PAINT[t.hangar]);
        expect(meshes.reduce((n, m) => n + m.geometry.getAttribute('position').count / 3, 0)).toBeLessThan(6000);
        free(meshes);
      });

      it('is the size of its shape: nose to tail, wingtip to wingtip, wheels on the ground, fin on top', () => {
        const meshes = meshesOf(t);
        const box = new THREE.Box3();
        for (const m of meshes) box.expandByObject(m);
        free(meshes);
        expect(box.min.z).toBeCloseTo(s.noseZ, 1);
        expect(box.max.z).toBeLessThan(s.tailZ + 1.5);
        const span = s.wing.span + (s.wing.winglets ? 0.06 : 0);
        expect(box.max.x).toBeCloseTo(span, 1);
        expect(box.min.x).toBeCloseTo(-span, 1);
        expect(box.min.y).toBeCloseTo(0, 1);
        expect(box.max.y).toBeGreaterThan(s.fin.top - 0.05);
        expect(box.max.y).toBeLessThan(s.fin.top + 0.3);
        // The body box the game measures boarding and run-overs from fits inside it.
        expect(aircraftSpec({ model: t.model }).halfLength * 2).toBeLessThanOrEqual(box.max.z - box.min.z + 0.1);
      });

      it('cuts each gear leg (strut and wheels) out whole, and nothing of the body with it', () => {
        const frame = AIRFRAMES[t.model]!;
        const { pos, mesh } = triangles(t);
        const boxes = frame.gear.flatMap((g) => g.cuts);
        const labels = labelTriangles(pos, frame.rotors.map((r) => r.cut), boxes);
        const first = 1 + frame.rotors.length;
        boxes.forEach((_, i) => {
          const took = mesh.filter((_m, k) => labels[k] === first + i);
          expect(took.length).toBeGreaterThan(20);
          expect(new Set(took)).toEqual(new Set(['airliner-metal', 'airliner-tyre']));
        });
        // Every wheel's triangle belongs to a leg (none left behind when the gear is up), and each propeller's blades to its rotor.
        mesh.forEach((m, k) => {
          if (m === 'airliner-tyre') expect(labels[k]).toBeGreaterThan(0);
        });
        frame.rotors.forEach((_, r) => {
          const took = mesh.filter((_m, k) => labels[k] === 1 + r);
          expect(took.length).toBeGreaterThan(30);
          expect(new Set(took)).toEqual(new Set(['airliner-metal', 'airliner-tyre']));
        });
      });

      it('seats its captain on the flight deck, under the ceiling, and draws everyone aboard', () => {
        const seat = pilotSeat(t.model)!;
        expect(seat.hip.z).toBeLessThan(s.cabinFrontZ);
        expect(seat.hip.y).toBeGreaterThan(s.axisY - s.radius);
        expect(AIRCRAFT_ROOF[t.model]).toBeGreaterThan(seat.hip.y + 1);
        expect(AIRCRAFT_ROOF[t.model]).toBeLessThan(s.axisY + s.radius);
        expect([0, 1, 2, 8].map((k) => aircraftSeatShown(t.model, k))).toEqual([true, true, true, true]);
      });
    });
  }

  it('has a propeller to spin only on the turboprop', () => {
    expect(AIRLINER_TYPES.map((t) => AIRFRAMES[t.model]!.rotors.length)).toEqual(AIRLINER_TYPES.map((t) => t.shape.engines.filter((e) => e.prop).length));
    expect(AIRLINER_TYPES.filter((t) => AIRFRAMES[t.model]!.rotors.length > 0).map((t) => t.name)).toEqual(['Turboprop']);
  });

  it('paints each airline\'s plane its own colour: Shiett yellow, the rest not', () => {
    expect(AIRLINE_PAINT.length).toBe(AIRPORT_HANGARS.length);
    expect(new Set(AIRLINE_PAINT).size).toBe(AIRLINE_PAINT.length);
    const hsl = { h: 0, s: 0, l: 0 };
    AIRLINE_PAINT.forEach((c, i) => {
      new THREE.Color(c).getHSL(hsl, THREE.SRGBColorSpace);
      expect(hsl.h * 360 > 40 && hsl.h * 360 < 60).toBe(i === 0);
    });
  });

  it('parks each airline\'s own type in its own hangar', () => {
    const parked = (CITY_WITH_BASE.aircraft ?? []).filter((a) => isAirliner(a));
    expect(parked.map((a) => hangarAt(a.x))).toEqual(AIRPORT_HANGARS.map((_, i) => i));
    expect(parked.map((a) => a.model)).toEqual(AIRLINER_TYPES.map((t) => t.model));
  });
});
