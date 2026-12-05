import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { AIRCRAFT_ID_BASE, CITY_WITH_BASE, PRIVATE_JET, PRIVATE_JET_SHAPE as S, VehicleModel } from '@game/shared';
import { AIRFRAMES } from './aircraft-view';
import { labelTriangles } from './airframe-cut';
import { buildPrivateJet, PRIVATE_JET_COLORS, PRIVATE_JET_LIVERIES, privateJetLivery } from './private-jet-model';
import { aircraftSeatShown, pilotSeat } from './vehicle-seat';

/** Every triangle of the built jet, flattened into its frame, and the mesh each came from. */
function triangles(): { pos: Float32Array; mesh: string[] } {
  const g = buildPrivateJet();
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

describe('the private jet model', () => {
  it('is five meshes, one per material, under 4,000 triangles', () => {
    const g = buildPrivateJet();
    const meshes: THREE.Mesh[] = [];
    g.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.map((m) => m.name)).toEqual(['private-jet-paint', 'private-jet-stripe', 'private-jet-glass', 'private-jet-metal', 'private-jet-tyre']);
    expect((meshes[0]!.material as THREE.MeshStandardNodeMaterial).color.getHex()).toBe(PRIVATE_JET_COLORS.paint);
    const tris = meshes.reduce((n, m) => n + m.geometry.getAttribute('position').count / 3, 0);
    expect(tris).toBeLessThan(4000);
    for (const m of meshes) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  });

  it('is the size of its collision shape: nose to tail, wingtip to wingtip, wheels on the ground, fin on top', () => {
    const box = new THREE.Box3().setFromObject(buildPrivateJet());
    expect(box.min.z).toBeCloseTo(S.noseZ, 1);
    expect(box.max.z).toBeLessThan(S.tailZ + 0.8);
    expect(box.max.x).toBeCloseTo(S.wing.span + 0.04, 1);
    expect(box.min.x).toBeCloseTo(-S.wing.span - 0.04, 1);
    expect(box.min.y).toBeCloseTo(0, 1);
    expect(box.max.y).toBeCloseTo(S.fin.top, 1);
    // The body box the game measures boarding and run-overs from fits inside it.
    expect(PRIVATE_JET.halfLength * 2).toBeLessThanOrEqual(box.max.z - box.min.z + 0.1);
  });

  it('cuts each gear leg (strut and wheels) out whole, and nothing of the body with it', () => {
    const frame = AIRFRAMES[VehicleModel.PrivateJet]!;
    const { pos, mesh } = triangles();
    const boxes = frame.gear.flatMap((g) => g.cuts);
    const labels = labelTriangles(pos, [], boxes);
    boxes.forEach((_, i) => {
      const took = mesh.filter((_m, t) => labels[t] === 1 + i);
      expect(took.length).toBeGreaterThan(20);
      expect(new Set(took)).toEqual(new Set(['private-jet-metal', 'private-jet-tyre']));
    });
    // Every tyre triangle belongs to a leg (none left behind when the gear is up).
    mesh.forEach((m, t) => {
      if (m === 'private-jet-tyre') expect(labels[t]).toBeGreaterThan(0);
    });
  });

  it('seats a drawn pilot in the cockpit and draws everyone aboard', () => {
    const seat = pilotSeat(VehicleModel.PrivateJet)!;
    expect(seat.hip.z).toBeLessThan(S.cabinFrontZ + 1);
    expect(seat.hip.y).toBeGreaterThan(S.axisY - S.radius);
    for (let s = 0; s < 6; s++) expect(aircraftSeatShown(VehicleModel.PrivateJet, s)).toBe(true);
  });

  it('parks the jet centre in black, red and white', () => {
    expect(PRIVATE_JET_LIVERIES.map((l) => l.name)).toEqual(['black', 'red', 'white']);
    const ids = (CITY_WITH_BASE.aircraft ?? []).flatMap((pose, i) => (pose.model === VehicleModel.PrivateJet ? [AIRCRAFT_ID_BASE + i] : []));
    expect(ids.length).toBeGreaterThanOrEqual(3);
    expect(new Set(ids.map((id) => privateJetLivery(id).name))).toEqual(new Set(['black', 'red', 'white']));
    // The paint and stripe are named, so the view can repaint them.
    const names = new Set<string>();
    buildPrivateJet().traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) names.add(m.name); });
    expect(names).toContain('private-jet-paint');
    expect(names).toContain('private-jet-stripe');
  });
});
