import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { AIRLINER, AIRLINER_SHAPE as S, VehicleModel } from '@game/shared';
import { AIRFRAMES } from './aircraft-view';
import { labelTriangles } from './airframe-cut';
import { AIRLINER_COLORS, buildAirliner } from './airliner-model';
import { aircraftSeatShown, pilotSeat } from './vehicle-seat';

/** Every triangle of the built airliner, flattened into its frame, and the mesh each came from. */
function triangles(): { pos: Float32Array; mesh: string[] } {
  const g = buildAirliner();
  g.updateMatrixWorld(true);
  const out: number[] = [];
  const mesh: string[] = [];
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const p = m.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) out.push(p.getX(i), p.getY(i), p.getZ(i));
    for (let t = 0; t < p.count / 3; t++) mesh.push(m.name);
    m.geometry.dispose();
    (m.material as THREE.Material).dispose();
  });
  return { pos: new Float32Array(out), mesh };
}

describe('the airliner model', () => {
  it('is five meshes, one per material, under 6,000 triangles', () => {
    const g = buildAirliner();
    const meshes: THREE.Mesh[] = [];
    g.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.map((m) => m.name)).toEqual(['airliner-paint', 'airliner-wing', 'airliner-glass', 'airliner-metal', 'airliner-tyre']);
    expect((meshes[0]!.material as THREE.MeshStandardNodeMaterial).color.getHex()).toBe(AIRLINER_COLORS.paint);
    const tris = meshes.reduce((n, m) => n + m.geometry.getAttribute('position').count / 3, 0);
    expect(tris).toBeLessThan(6000);
    for (const m of meshes) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  });

  it('is the size of its collision shape: nose to tail, wingtip to wingtip, wheels on the ground, fin on top', () => {
    const box = new THREE.Box3().setFromObject(buildAirliner());
    expect(box.min.z).toBeCloseTo(S.noseZ, 1);
    expect(box.max.z).toBeLessThan(S.tailZ + 0.8);
    expect(box.max.x).toBeCloseTo(S.wing.span + 0.06, 1);
    expect(box.min.x).toBeCloseTo(-S.wing.span - 0.06, 1);
    expect(box.min.y).toBeCloseTo(0, 1);
    expect(box.max.y).toBeCloseTo(S.fin.top, 1);
    // The body box the game measures boarding and run-overs from fits inside it.
    expect(AIRLINER.halfLength * 2).toBeLessThanOrEqual(box.max.z - box.min.z + 0.1);
  });

  it('cuts each gear leg (strut and wheels) out whole, and nothing of the body with it', () => {
    const frame = AIRFRAMES[VehicleModel.Airliner]!;
    const { pos, mesh } = triangles();
    const boxes = frame.gear.flatMap((g) => g.cuts);
    const labels = labelTriangles(pos, [], boxes);
    boxes.forEach((_, i) => {
      const took = mesh.filter((_m, t) => labels[t] === 1 + i);
      expect(took.length).toBeGreaterThan(20);
      expect(new Set(took)).toEqual(new Set(['airliner-metal', 'airliner-tyre']));
    });
    // Every tyre triangle belongs to a leg (none left behind when the gear is up).
    mesh.forEach((m, t) => {
      if (m === 'airliner-tyre') expect(labels[t]).toBeGreaterThan(0);
    });
  });

  it('seats a drawn captain on the flight deck, draws both pilots and hides the cabin', () => {
    const seat = pilotSeat(VehicleModel.Airliner)!;
    expect(seat.hip.z).toBeLessThan(S.cabinFrontZ);
    expect(seat.hip.y).toBeGreaterThan(S.axisY - S.radius);
    expect([0, 1, 2, 8].map((s) => aircraftSeatShown(VehicleModel.Airliner, s))).toEqual([true, true, false, false]);
  });

  it('is plain yellow, with no airline name or marks', () => {
    const c = new THREE.Color(AIRLINER_COLORS.paint);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl, THREE.SRGBColorSpace);
    expect(hsl.h * 360).toBeGreaterThan(40);
    expect(hsl.h * 360).toBeLessThan(60);
    expect(hsl.s).toBeGreaterThan(0.7);
  });
});
