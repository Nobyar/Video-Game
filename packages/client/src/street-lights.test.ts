import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { StreetLights } from './street-lights';

const posts = (l: StreetLights) => l.group.children.find((o) => (o as THREE.InstancedMesh).isInstancedMesh) as THREE.InstancedMesh;
const lamps = [0, 100, 400, 900].map((x) => ({ x, z: 0, yaw: 0 }));

describe('street lamps by range', () => {
  it('draws every post with no range', () => {
    const view = new StreetLights(lamps, 0, false);
    view.cull(0, 0);
    expect(posts(view).count).toBe(4);
  });

  it('draws only the posts within range of the camera (Low), and picks again as the camera moves', () => {
    const view = new StreetLights(lamps, 0, false, [], 300);
    view.cull(0, 0);
    expect(posts(view).count).toBe(2);
    expect(view.uprightNear(400, 0, 2)).toBe(false);
    view.cull(500, 0);
    expect(posts(view).count).toBe(1);
    expect(view.uprightNear(400, 0, 2)).toBe(true);
  });

  it('draws a knocked post where it lies, and standing again once it is put back', () => {
    const view = new StreetLights(lamps, 0, false, [], 300);
    view.cull(0, 0);
    view.place(1, { x: 100, y: 0.2, z: 0, qx: 0, qy: 0, qz: Math.SQRT1_2, qw: Math.SQRT1_2 });
    view.cull(0, 0);
    expect(view.uprightNear(100, 0, 2)).toBe(false);
    view.place(1, null);
    view.cull(0, 0);
    expect(view.uprightNear(100, 0, 2)).toBe(true);
  });
});
