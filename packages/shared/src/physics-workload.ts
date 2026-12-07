import RAPIER from '@dimforge/rapier3d-deterministic-compat';

/**
 * A fixed Rapier workload for the server perf check's runner calibration (server/perf/runner-speed.ts): a player-sized
 * capsule swept by a character controller set up like `Physics.controller` across a small street of boxes (a ground
 * slab, kerbs, posts and walls). Half the room tick is that controller, so how long this takes on a runner says how
 * fast the runner is at the tick's own kind of work. It uses nothing from the game's world, so a slower tick from game
 * code changes doesn't slow it. Call `initPhysics()` first; `run(sweeps)` does that many sweeps; `dispose()` frees it.
 */
export function controllerWorkload(): { run(sweeps: number): number; dispose(): void } {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number): void => {
    world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z));
  };
  box(0, -0.5, 0, 60, 0.5, 60);
  // Kerbs either side of a 10 m street, posts along them, and building fronts behind the sidewalks.
  for (const side of [-1, 1]) {
    box(side * 5.1, 0.075, 0, 0.1, 0.075, 60);
    box(side * 7.5, 0.075, 0, 2.3, 0.075, 60);
    box(side * 12, 4, 0, 2, 4, 60);
    for (let z = -55; z <= 55; z += 6) box(side * 6, 1.5, z, 0.08, 1.5, 0.08);
  }
  for (let z = -50; z <= 50; z += 10) box(0, 0.4, z, 1, 0.4, 2.2);
  const probe = world.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.3).setTranslation(0, -100, 0));
  const controller = world.createCharacterController(0.01);
  controller.setSlideEnabled(true);
  controller.enableAutostep(0.3, 0.2, false);
  controller.enableSnapToGround(0.3);
  controller.setMaxSlopeClimbAngle((45 * Math.PI) / 180);
  world.step();
  return {
    run(sweeps: number): number {
      // Walkers spread over the street and both sidewalks, moving a sprint's step diagonally, into kerbs, posts and boxes.
      let sum = 0;
      for (let i = 0; i < sweeps; i++) {
        const x = ((i * 37) % 160) / 10 - 8;
        const z = ((i * 53) % 1000) / 10 - 50;
        probe.setTranslation({ x, y: 0.86, z });
        controller.computeColliderMovement(probe, { x: i % 2 ? 0.15 : -0.15, y: 0, z: 0.12 });
        sum += controller.computedMovement().x;
      }
      probe.setTranslation({ x: 0, y: -100, z: 0 });
      return sum;
    },
    dispose(): void {
      controller.free();
      world.free();
    },
  };
}
