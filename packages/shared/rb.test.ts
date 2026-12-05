import { it } from 'vitest';
import { writeFileSync } from 'fs';
import { CITY, initPhysics, PhysicsWorld } from './src/index';
it('n', async () => {
  await initPhysics();
  const p = new PhysicsWorld(CITY);
  const out: string[] = [];
  for (const [x, z] of [[480, 55], [492, 56], [389, -19], [600, -100], [0, 0], [100, 30]]) {
    for (let i = 0; i < 50; i++) p.roadAt(x!, z!);
    const t = performance.now(); for (let i = 0; i < 2000; i++) p.roadAt(x! + (i % 7) * 0.1, z!);
    out.push(`${x},${z} ${((performance.now() - t) / 2000 * 1000).toFixed(2)}us`);
  }
  writeFileSync('/tmp/rb.txt', out.join('\n'));
});
