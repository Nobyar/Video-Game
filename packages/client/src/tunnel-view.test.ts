import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { CITY, TUNNEL_MOUTH, TUNNEL_BORE_WIDTH, TUNNEL_BORES, TUNNEL_SHORE_END, TUNNEL_SHORE_Z, TUNNEL_TO_AIRPORT, TUNNEL_TO_MAINLAND, tunnelCutAt, TUNNEL_HEADROOM, TUNNEL_LOW, TUNNEL_PARAPET, TUNNEL_RAMPS, TUNNEL_SITES, tunnelRoadAt, tunnelSigns, viaductPose } from '@game/shared';
import { TunnelView, tunnelLights, tunnelParts, tunnelSignFaces } from './tunnel-view';
import { kerbParts } from './block-view';

const meshesOf = (view: TunnelView): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  view.group.traverse((o) => (o as THREE.Mesh).isMesh && out.push(o as THREE.Mesh));
  return out;
};

describe('the Mudshark Tunnel view', () => {
  it('is two draws per tunnel and one more for the Mudshark Tunnel’s signs, from under the deepest road to the cuts’ parapets, within its route', () => {
    const view = new TunnelView(false, 720);
    const meshes = meshesOf(view);
    expect(meshes.length).toBe(2 * TUNNEL_SITES.length + 1);
    expect(view.group.getObjectByName('mudshark-tunnel')!.getObjectByName('tunnel-signs')).toBeDefined();
    expect(view.group.getObjectByName('apron-underpass')!.getObjectByName('tunnel-signs')).toBeUndefined();
    const shell = view.group.getObjectByName('mudshark-tunnel')!.getObjectByName('tunnel-shell') as THREE.Mesh;
    expect(shell.geometry.getAttribute('position').count / 3).toBeLessThan(20000);
    expect((view.group.getObjectByName('apron-underpass')!.getObjectByName('tunnel-shell') as THREE.Mesh).geometry.getAttribute('position').count).toBeGreaterThan(0);
    const all = new THREE.Box3();
    for (const m of meshes) if (m.name === 'tunnel-shell') all.union(new THREE.Box3().setFromBufferAttribute(m.geometry.getAttribute('position') as THREE.BufferAttribute));
    const b = all;
    expect(b.min.y).toBeLessThan(TUNNEL_LOW);
    expect(b.min.y).toBeGreaterThan(TUNNEL_LOW - 2);
    expect(b.max.y).toBeLessThan(TUNNEL_PARAPET + 0.5);
    const xs = TUNNEL_BORES.flatMap((v) => v.points.map((p) => p.x));
    expect(b.min.x).toBeGreaterThan(Math.min(...xs) - 12);
    expect(b.max.x).toBeLessThan(Math.max(...xs) + 12);
    view.dispose();
  });

  it('gives every part a colour, a normal and a uv so they merge, with roads facing up', () => {
    const parts = tunnelParts();
    expect(parts.length).toBeGreaterThan(100);
    for (const p of parts) {
      expect(p.index).toBeNull();
      for (const name of ['position', 'normal', 'uv', 'color']) expect(p.getAttribute(name), name).toBeDefined();
      p.dispose();
    }
  });

  it('hangs its lights face down at the ceiling of the covered bores only', () => {
    const lights = tunnelLights();
    expect(lights.length).toBeGreaterThan(20);
    for (const g of lights) {
      const pos = g.getAttribute('position');
      expect(g.getAttribute('normal').getY(0)).toBeLessThan(-0.9);
      // Under the roof: a covered road is below the sea, so the light is below the ground.
      expect(pos.getY(0)).toBeLessThan(TUNNEL_HEADROOM);
      g.dispose();
    }
  });

  it('puts a sign over each way in, on its headwall and facing the cars coming in', () => {
    const signs = tunnelSigns();
    expect(signs.length).toBe(2);
    for (const [i, r] of TUNNEL_RAMPS.entries()) {
      // Each bore's sign faces back along its lane, at the mouth it goes in by.
      const sign = signs[i]!;
      const road = tunnelRoadAt(sign.x, sign.z, 0)!;
      expect(road).toBeLessThan(-4);
      expect(sign.y - sign.h / 2).toBeGreaterThan(road + TUNNEL_HEADROOM);
      expect(sign.y + sign.h / 2).toBeLessThan(TUNNEL_PARAPET);
      const start = viaductPose(r.viaduct, r.laneFrom);
      expect(Math.hypot(sign.x + sign.nx * 50 - start.x, sign.z + sign.nz * 50 - start.z)).toBeLessThan(Math.hypot(sign.x - start.x, sign.z - start.z));
    }
    for (const f of tunnelSignFaces()) {
      expect(f.getAttribute('position').count).toBe(4);
      f.dispose();
    }
  });

  it('is drawn for its first frames wherever the camera is, then hides past its draw distance and shows inside it', () => {
    const view = new TunnelView(false, 300);
    // Its first frames upload it to the GPU, so it doesn't count as growth the first time someone drives near.
    const tunnel = view.group.getObjectByName('mudshark-tunnel')!;
    for (let i = 0; i < 3; i++) {
      view.update(new THREE.Vector3(-1000, 2, 61));
      expect(tunnel.visible).toBe(true);
    }
    view.update(new THREE.Vector3(-1000, 2, 61));
    expect(tunnel.visible).toBe(false);
    view.update(new THREE.Vector3(100, 2, 61));
    expect(tunnel.visible).toBe(true);
    view.dispose();
  });

  it('hides the apron underpass from the mainland spawn while the Mudshark Tunnel shows (Low draws 180 m)', () => {
    // Regression: one merged mesh drew the underpass's ~5k triangles from the spawn and put Low over its budget.
    const view = new TunnelView(false, 180);
    const site = (name: string) => view.group.getObjectByName(name)!;
    for (let i = 0; i < 4; i++) view.update(new THREE.Vector3(0, 2, 0));
    expect(site('mudshark-tunnel').visible).toBe(true);
    expect(site('apron-underpass').visible).toBe(false);
    view.dispose();
  });

  /** The up-facing triangles of the shell's parts, flattened to the plan with their height: [ax, az, bx, bz, cx, cz, y]. */
  const floors = (): number[][] => {
    const out: number[][] = [];
    for (const g of tunnelParts()) {
      const pos = g.getAttribute('position');
      const normal = g.getAttribute('normal');
      for (let t = 0; t < pos.count; t += 3) {
        if (normal.getY(t) < 0.9) continue;
        out.push([pos.getX(t), pos.getZ(t), pos.getX(t + 1), pos.getZ(t + 1), pos.getX(t + 2), pos.getZ(t + 2), pos.getY(t)]);
      }
      g.dispose();
    }
    return out;
  };
  const paved = (tris: number[][], x: number, z: number, y?: number): boolean =>
    tris.some(([ax, az, bx, bz, cx, cz, h]) => {
      if (y !== undefined && Math.abs(h! - y) > 0.4) return false;
      const d1 = (x - bx!) * (az! - bz!) - (ax! - bx!) * (z - bz!);
      const d2 = (x - cx!) * (bz! - cz!) - (bx! - cx!) * (z - cz!);
      const d3 = (x - ax!) * (cz! - az!) - (cx! - ax!) * (z - az!);
      // (A hair's tolerance: a point on the edge two pieces share, in float32, may fall a hair outside both.)
      const e = 1e-3;
      return !((d1 < -e || d2 < -e || d3 < -e) && (d1 > e || d2 > e || d3 > e));
    });

  // Regression: the street stopped at the promenade's sidewalk and lawn before the mouth, and the bores came up onto
  // the airport's kerb road with their outer halves off its edge.
  it('paves its mouth across the promenade from bore to bore, and the tapers onto the airport\'s kerb road', () => {
    const tris = floors();
    for (const z of [54, 58, 61, 64, 68]) expect(paved(tris, 40, z), `mouth at 40, ${z}`).toBe(true);
    // No kerb stone or gutter across it: avenue 32's east kerb breaks for it.
    for (const g of kerbParts(CITY.roads, [], [TUNNEL_MOUTH])) {
      const b = new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute);
      const across = b.max.x > TUNNEL_MOUTH.west && b.min.x < TUNNEL_MOUTH.east && b.max.z > TUNNEL_MOUTH.north + 0.5 && b.min.z < TUNNEL_MOUTH.south - 0.5;
      expect(across, `kerb at ${b.min.x.toFixed(1)}..${b.max.x.toFixed(1)}, ${b.min.z.toFixed(1)}..${b.max.z.toFixed(1)}`).toBe(false);
      g.dispose();
    }
    for (const side of [1, -1]) {
      expect(paved(tris, TUNNEL_SHORE_END + 2, TUNNEL_SHORE_Z + side * 7), `taper by the cut`).toBe(true);
      expect(paved(tris, TUNNEL_SHORE_END + 28, TUNNEL_SHORE_Z + side * 7), `past the taper`).toBe(false);
    }
  });

  // Regression: round the curves each piece of road was a separate quad, leaving wedge-shaped slits on the outside of
  // each joint that showed what was under the road.
  it('leaves no slit between the pieces of its road round the curves', () => {
    const tris = floors();
    for (const v of [TUNNEL_TO_AIRPORT, TUNNEL_TO_MAINLAND]) {
      for (let k = 1; k + 1 < v.points.length; k++) {
        const [a, b, c] = [v.points[k - 1]!, v.points[k]!, v.points[k + 1]!];
        if (tunnelCutAt(b.x, b.z) >= 0 || b.h > -1) continue;
        const turn = Math.atan2(c.z - b.z, c.x - b.x) - Math.atan2(b.z - a.z, b.x - a.x);
        if (Math.abs(turn) < 1e-3) continue;
        // Across the joint, along the bisector of its two segments (where the slit opened, on the outside of the bend),
        // out to just inside each edge.
        const right = (p: { x: number; z: number }, q: { x: number; z: number }): [number, number] => {
          const len = Math.hypot(q.x - p.x, q.z - p.z);
          return [-(q.z - p.z) / len, (q.x - p.x) / len];
        };
        const [r0, r1] = [right(a, b), right(b, c)];
        const m = Math.hypot(r0[0] + r1[0], r0[1] + r1[1]);
        const cos = ((r0[0] + r1[0]) * r1[0] + (r0[1] + r1[1]) * r1[1]) / m;
        const [rx, rz] = [(r0[0] + r1[0]) / m / cos, (r0[1] + r1[1]) / m / cos];
        const near = tris.filter((t) => Math.abs(t[0]! - b.x) < 12 && Math.abs(t[1]! - b.z) < 12);
        for (const l of [-3.6, -2, 0, 2, 3.6]) {
          const lw = (l * TUNNEL_BORE_WIDTH) / 7.5;
          expect(paved(near, b.x + rx * lw, b.z + rz * lw, b.h + 0.02), `${v.id} joint ${k}, ${l} across`).toBe(true);
        }
      }
    }
  });
});

