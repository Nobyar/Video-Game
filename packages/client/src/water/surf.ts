import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, clamp, exp, float, floor, fract, max, min, mix, positionLocal, positionWorld, select, sin, smoothstep, time, vec3 } from 'three/tsl';
import { BEACH_WATERLINE, beachProfile, type Land } from '@game/shared';
import { surfRuns } from '../beach-shore';
import { SWELLS, swellTerms } from './waves';

type FloatNode = THREE.Node<'float'>;

/**
 * Surf on every beach: waves roll in from the bay, break into a white line a few metres out, run up the sand as a thin
 * sheet of water with a foamy edge and slide back down, leaving the sand dark and wet behind them. Each wave runs up a
 * different distance (sets of bigger and smaller waves), and the timing drifts along the shore so the lines come in at
 * a slant rather than all at once.
 *
 * It is one transparent strip laid along the same shore lines the sand is swept along (beach-shore.ts `surfRuns`):
 * every straight beach edge and every island's coast, so a beach that moves (Isla Larga) or a new island brings its
 * surf with it. Everything moving is in the shader; the CPU only builds the strip once. On tiers whose water has a
 * swell (a tessellated grid) the strip rides the same swell and the breaking crest lifts as a low hump; Low's water is
 * flat, so its strip is flat too, with only the columns the beach slope needs.
 *
 * The functions below the constants are the same timing on the CPU, for tests and anything that needs to know where
 * the water's edge is (a person standing in the wash).
 */

/** Seconds from one wave to the next. */
export const SURF_PERIOD = 8.5;
/** How far out (m seaward of the waterline) a wave's crest is first drawn as it rolls in. */
export const SURF_OUT = 18;
/** Fraction of a period the crest takes to roll in from SURF_OUT to the waterline. */
const APPROACH = 0.5;
/** Fraction of a period the water takes to run up the sand; the rest is the slower backwash. */
const UPRUSH = 0.16;
/** How far up the sand (m, measured along the ground's plan from the waterline) the smallest and the biggest waves run. */
export const RUN_UP: readonly [number, number] = [1.6, 4.2];
/** Where the strip starts up the sand: past the biggest run-up, with room for its foam. */
const SAND_TOP = -(RUN_UP[1] + 0.6);
/** Lift off the sand and off the water, against z-fighting and the water grid's coarser interpolation of the swell. */
const LIFT = 0.04;
/** The swell's lift fades out over this range from the camera (as water.ts SWELL_FADE). */
const SWELL_FADE: [number, number] = [90, 170];

/** Columns across the strip, in metres seaward of the waterline (negative is up the sand). */
export function surfColumns(swell: boolean): number[] {
  // The beach slope is straight from the top of the sand to well under the water, and flat water is flat, so Low needs a
  // column only where they meet. With a swell the water needs one every ~3 m, and one just up the sand keeps the strip
  // over the slope while a trough pulls its waterline column down.
  if (!swell) return [SAND_TOP, 0, SURF_OUT];
  return [SAND_TOP, -1.2, 0, 3, 6, 9, 12, 15, SURF_OUT];
}

/** Ground height under a point `c` metres seaward of the waterline, on the shared beach slope. */
const groundAt = (c: number): number => beachProfile(BEACH_WATERLINE + c);

/** Phase offset (in periods) of the waves at (x, z): a slow drift along the shore, so the lines come in at a slant. */
export function surfPhase(x: number, z: number): number {
  return 0.12 * Math.sin(0.021 * x + 0.013 * z) + 0.07 * Math.sin(-0.009 * x + 0.031 * z + 1.3);
}

/** A wave's size, 0 to 1, from its number and where along the shore it is. */
export function waveSize(n: number, x: number, z: number): number {
  const h = fractOf(Math.sin(n * 12.9898 + 4.1) * 43758.5453);
  return clamp01(0.8 * h + 0.2 * (0.5 + 0.5 * Math.sin(0.045 * x - 0.03 * z + n * 1.7)));
}

/** Where the water's edge is at time t: metres seaward of the waterline (so negative up the sand). */
export function swashEdge(t: number, x: number, z: number): number {
  const u = t / SURF_PERIOD + surfPhase(x, z) - APPROACH;
  const n = Math.floor(u);
  const w = u - n;
  const reach = RUN_UP[0] + (RUN_UP[1] - RUN_UP[0]) * waveSize(n, x, z);
  if (w < UPRUSH) {
    const k = 1 - w / UPRUSH;
    return -reach * (1 - k * k);
  }
  const back = (w - UPRUSH) / (1 - UPRUSH);
  return -reach * (1 - smooth(back));
}

/** Where the incoming crest is at time t (metres seaward of the waterline), or null while the water is running up and back. */
export function crestAt(t: number, x: number, z: number): number | null {
  const tau = fractOf(t / SURF_PERIOD + surfPhase(x, z));
  return tau < APPROACH ? SURF_OUT * (1 - tau / APPROACH) : null;
}

const fractOf = (v: number): number => v - Math.floor(v);
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (v: number): number => v * v * (3 - 2 * v);

/** Most metres of shore in one piece of the strip, so each piece can be culled on its own (by view and by range). */
export const SURF_PIECE = 60;

/**
 * The strip's geometry, in pieces of up to SURF_PIECE metres of shore: one row of vertices per shore station,
 * `surfColumns` across. Empty with no beaches.
 */
export function surfGeometries(lands: readonly Land[], swell: boolean): THREE.BufferGeometry[] {
  const cols = surfColumns(swell);
  const out: THREE.BufferGeometry[] = [];
  for (const run of surfRuns(lands)) {
    // Cut the run where it has gone SURF_PIECE metres; neighbouring pieces share their end station.
    let first = 0;
    let along = 0;
    for (let i = 1; i < run.stations.length; i++) {
      const [a, b] = [run.stations[i - 1]!, run.stations[i]!];
      along += Math.hypot(b.x - a.x, b.z - a.z);
      if (along >= SURF_PIECE || i === run.stations.length - 1) {
        out.push(piece(run.stations.slice(first, i + 1), run.toEnd.slice(first, i + 1), cols));
        first = i;
        along = 0;
      }
    }
  }
  return out;
}

function piece(stations: readonly { x: number; z: number; nx: number; nz: number }[], toEnd: readonly number[], cols: readonly number[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const cross: number[] = [];
  const ground: number[] = [];
  const fade: number[] = [];
  const index: number[] = [];
  stations.forEach((st, i) => {
    // The surf thins out over the last few metres before a beach stops against a seawall.
    const f = clamp01(toEnd[i]! / 10);
    for (const c of cols) {
      const o = BEACH_WATERLINE + c;
      const g = groundAt(c);
      pos.push(st.x + st.nx * o, g, st.z + st.nz * o);
      cross.push(c);
      ground.push(g);
      fade.push(f);
    }
  });
  for (let i = 0; i + 1 < stations.length; i++) {
    for (let j = 0; j + 1 < cols.length; j++) {
      const a = i * cols.length + j;
      const b = a + cols.length;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('cross', new THREE.Float32BufferAttribute(cross, 1));
  g.setAttribute('ground', new THREE.Float32BufferAttribute(ground, 1));
  g.setAttribute('fade', new THREE.Float32BufferAttribute(fade, 1));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(index);
  return g;
}

/** The strip's resting height (the vertex shader's, without the swell): on the sand, or on the water where that's higher. */
export function restingHeight(ground: number, level: number): number {
  return Math.max(ground, level) + LIFT;
}

export interface SurfOptions {
  lands: readonly Land[];
  /** The bay's water level. */
  level: number;
  /** Whether the water's surface is lifted by the swell (tiers with a tessellated grid). */
  swell: boolean;
  /** Whether the strip takes shadows (as the water does on the same tiers). */
  shadows: boolean;
}

/**
 * The surf on every beach: transparent pieces sharing one material, each a draw where it is in view. main.ts gives the
 * group a detail range, so on Low the surf is only drawn near the beach.
 */
export class Surf {
  readonly group = new THREE.Group();
  private readonly material: THREE.MeshStandardNodeMaterial | null = null;

  constructor(options: SurfOptions) {
    this.group.name = 'surf';
    const geometries = surfGeometries(options.lands, options.swell);
    if (!geometries.length) return;
    for (const geometry of geometries) {
      // The resting heights go in the buffer, so the bounds (and Low, with no vertex work) are right.
      const p = geometry.getAttribute('position');
      const gr = geometry.getAttribute('ground');
      for (let i = 0; i < p.count; i++) p.setY(i, restingHeight(gr.getX(i), options.level));
      // Room in the bounds for the swell and the crest's hump.
      geometry.computeBoundingSphere();
      geometry.boundingSphere!.radius += 0.5;
    }

    const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, metalness: 0 });
    m.name = 'surf';
    m.polygonOffset = true;
    m.polygonOffsetFactor = -1;
    m.polygonOffsetUnits = -4;

    const c = attribute<'float'>('cross', 'float');
    const fadeEnd = attribute<'float'>('fade', 'float');
    const ground = attribute<'float'>('ground', 'float');
    const wp = positionWorld;

    // The same timing as swashEdge and crestAt, per pixel.
    const phase = sin(wp.x.mul(0.021).add(wp.z.mul(0.013))).mul(0.12).add(sin(wp.x.mul(-0.009).add(wp.z.mul(0.031)).add(1.3)).mul(0.07));
    const u = time.div(SURF_PERIOD).add(phase);
    const swashU = u.sub(APPROACH);
    const n = floor(swashU);
    const w = fract(swashU);
    const sizeOf = (i: FloatNode): FloatNode => clamp(fract(sin(i.mul(12.9898).add(4.1)).mul(43758.5453)).mul(0.8).add(sin(wp.x.mul(0.045).sub(wp.z.mul(0.03)).add(i.mul(1.7))).mul(0.5).add(0.5).mul(0.2)), 0, 1);
    const size = sizeOf(n);
    const reach = size.mul(RUN_UP[1] - RUN_UP[0]).add(RUN_UP[0]);
    const lastReach = sizeOf(n.sub(1)).mul(RUN_UP[1] - RUN_UP[0]).add(RUN_UP[0]);
    const k = float(1).sub(w.div(UPRUSH));
    const back = clamp(w.sub(UPRUSH).div(1 - UPRUSH), 0, 1);
    const rushing = w.lessThan(UPRUSH);
    const edge = select(rushing, reach.mul(float(1).sub(k.mul(k))), reach.mul(float(1).sub(smoothstep(0, 1, back)))).negate();

    // Lace: a cheap moving pattern that breaks the foam into bubbles and streaks instead of a flat white band.
    // The pattern is warped by a slower one so its rows don't line up into stripes.
    const warpX = sin(wp.z.mul(0.53).add(time.mul(0.21))).mul(1.3);
    const warpZ = sin(wp.x.mul(0.47).sub(time.mul(0.17))).mul(1.3);
    const lace = (scale: number, drift: number): FloatNode =>
      sin(wp.x.add(warpX).mul(1.7 * scale).add(wp.z.mul(0.9 * scale)).add(time.mul(drift)))
        .mul(sin(wp.x.mul(-0.7 * scale).add(wp.z.add(warpZ).mul(1.9 * scale)).sub(time.mul(drift * 0.7))))
        .mul(0.5)
        .add(0.5);
    const bubbles = smoothstep(0.25, 0.75, lace(1, 0.35).mul(0.6).add(lace(2.9, 0.8).mul(0.4)));

    // The swash: a thin sheet of water over the sand, seaward of its edge, with a foam front.
    const above = c.sub(edge);
    const sheet = smoothstep(-0.05, 0.3, above).mul(smoothstep(0.8, -0.3, c));
    const sheetAlpha = sheet.mul(clamp(above.div(2.5), 0, 1).mul(0.3).add(0.2));
    const frontFoam = exp(above.sub(0.3).div(0.45).pow(2).negate())
      .mul(select(rushing, float(1), float(1).sub(back).pow(1.5)))
      .mul(bubbles.mul(0.55).add(0.45));
    // Foam left in streaks on the sheet as it drains back.
    const drainFoam = sheet.mul(bubbles).mul(select(rushing, float(0.35), float(1).sub(back).mul(0.35))).mul(smoothstep(-0.6, -2.5, c));
    // Dark wet sand where the water has reached and drained from, drying as the backwash goes on. While a wave runs up,
    // what the last one left is still there (it ends its backwash at 40 %), so nothing pops between waves.
    const wetTo = (r: FloatNode): FloatNode => smoothstep(r.negate().sub(0.2), r.negate().add(0.4), c);
    const left = wetTo(lastReach).mul(0.4);
    const wet = select(rushing, left, max(wetTo(reach).mul(float(1).sub(back.mul(0.6))), left.mul(float(1).sub(back))))
      .mul(float(1).sub(sheet))
      .mul(smoothstep(0.6, -0.4, c));

    // The incoming crest over the water: a breaking line whitening as it nears the beach, foam trailing behind it,
    // and a lighter, sunlit face ahead of it.
    const tau = fract(u);
    const crest = float(SURF_OUT).mul(float(1).sub(tau.div(APPROACH)));
    const coming = tau.lessThan(APPROACH);
    const d = c.sub(crest);
    const breaking = smoothstep(11, 3, crest).mul(size.mul(0.4).add(0.6));
    const lip = exp(d.div(0.7).pow(2).negate());
    const trail = smoothstep(0, 0.5, d).mul(exp(d.negate().div(breaking.mul(3).add(1))));
    const overWater = smoothstep(-0.5, 0.5, c);
    const crestFoam = select(coming, lip.mul(breaking.mul(0.8).add(0.2)).add(trail.mul(breaking)), float(0))
      .mul(bubbles.mul(0.5).add(0.5))
      .mul(overWater)
      // Out at the far edge of the strip the crest is only a swell: let it fade in rather than appear.
      .mul(smoothstep(SURF_OUT, SURF_OUT - 5, crest));
    const face = select(coming, exp(min(d, 0).div(1.8).pow(2).negate()).mul(smoothstep(0, -0.05, d)), float(0))
      .mul(float(1).sub(breaking.mul(0.5)))
      .mul(overWater)
      .mul(smoothstep(SURF_OUT - 2, SURF_OUT - 9, crest));
    const faceAlpha = face.mul(0.22);

    // Composite, back to front: wet sand, the water (sheet or wave face), then foam.
    const foam = clamp(frontFoam.add(drainFoam).add(crestFoam), 0, 1);
    const water = clamp(sheetAlpha.add(faceAlpha), 0, 1);
    const wetAlpha = wet.mul(0.32);
    const under = water.add(wetAlpha.mul(float(1).sub(water)));
    const waterColor = vec3(0.05, 0.12, 0.11).mul(sheetAlpha).add(vec3(0.12, 0.27, 0.25).mul(faceAlpha)).div(max(sheetAlpha.add(faceAlpha), 1e-4));
    const underColor = waterColor.mul(water).add(vec3(0.16, 0.12, 0.08).mul(wetAlpha.mul(float(1).sub(water)))).div(max(under, 1e-4));
    const alpha = foam.add(under.mul(float(1).sub(foam)));
    m.colorNode = mix(underColor, vec3(0.75, 0.76, 0.74), foam.div(max(alpha, 1e-4)));
    m.opacityNode = clamp(alpha, 0, 1).mul(fadeEnd);
    m.roughnessNode = mix(float(0.06), float(0.8), foam);

    if (options.swell) {
      // Ride the swell the water draws (water.ts swellAt, faded the same way), and lift the crest as a low hump.
      let h: FloatNode = float(0);
      for (const s of SWELLS) {
        const t = swellTerms(s);
        h = h.add(sin(positionLocal.x.mul(t.k * t.dx).add(positionLocal.z.mul(t.k * t.dz)).sub(time.mul(t.omega)).add(s.phase)).mul(s.amplitude));
      }
      const far = positionLocal.xz.sub(cameraPosition.xz).length();
      const water = h.mul(smoothstep(SWELL_FADE[1], SWELL_FADE[0], far)).add(options.level);
      // Per vertex, the crest from the vertex's own place (the pixel version uses the interpolated world position).
      const vPhase = sin(positionLocal.x.mul(0.021).add(positionLocal.z.mul(0.013))).mul(0.12).add(sin(positionLocal.x.mul(-0.009).add(positionLocal.z.mul(0.031)).add(1.3)).mul(0.07));
      const vTau = fract(time.div(SURF_PERIOD).add(vPhase));
      const vCrest = float(SURF_OUT).mul(float(1).sub(vTau.div(APPROACH)));
      const hump = select(vTau.lessThan(APPROACH), exp(c.sub(vCrest).div(1.8).pow(2).negate()), float(0))
        .mul(smoothstep(SURF_OUT, SURF_OUT - 6, vCrest))
        .mul(smoothstep(0.5, 3, vCrest))
        .mul(smoothstep(0, 1.5, c))
        .mul(0.16);
      m.positionNode = vec3(positionLocal.x, max(ground, water).add(LIFT).add(hump), positionLocal.z);
    }

    for (const geometry of geometries) {
      const mesh = new THREE.Mesh(geometry, m);
      mesh.name = 'surf';
      mesh.receiveShadow = options.shadows;
      mesh.castShadow = false;
      // After the water (whose transparent surface goes first among transparent things), before smoke and spray.
      mesh.renderOrder = 0;
      this.group.add(mesh);
    }
    this.material = m;
  }

  dispose(): void {
    for (const c of this.group.children) (c as THREE.Mesh).geometry.dispose();
    this.material?.dispose();
  }
}
