/**
 * A/B bench for the room tick: one room with traffic, people, police and sea life, 15 walkers on laps (like
 * perf/load.ts's bots) fed inputs directly, no sockets. Prints tick cost and a hash of where everyone and every vehicle
 * went: an optimisation that should change nothing must leave the hash as it was.
 *
 *   node --import tsx perf/tick-bench.ts            # TICKS=2400 by default
 *
 * Run it several times against main, interleaved: a shared cloud box swings 20% between runs.
 */
import { Buttons, CITY_WITH_BASE, initPhysics } from '@game/shared';
import { Room } from '../src/room';
import { TRAFFIC_COUNT } from '../src/traffic';
import { PED_COUNT } from '../src/pedestrians';
import { CRASH_CAR } from './run-in';
import { warmUp } from '../src/warmup';
import { createHash } from 'node:crypto';
await initPhysics();
const opts = { traffic: TRAFFIC_COUNT, peds: PED_COUNT, police: true, marine: true, mode: 'free' as const, carAt: CRASH_CAR, seed: 7 };
warmUp((extra) => new Room(CITY_WITH_BASE, { ...opts, ...extra }), 600);
const room = new Room(CITY_WITH_BASE, opts);
const ids = Array.from({ length: 15 }, () => room.addPlayer().id);
let seq = 0;
const TICKS = Number(process.env.TICKS ?? 2400);
const times: number[] = [];
let cpu0 = process.cpuUsage(); let cpuTicks = 0;
const hash = createHash('sha1');
for (let t = 0; t < TICKS + 300; t++) {
  ids.forEach((id, i) => room.receiveInputs(id, [{ seq: ++seq, moveX: 0.3, moveZ: -1, yaw: (i + 1) * 0.7 + t / 30 * 0.4, buttons: (i + 1) % 3 === 0 ? Buttons.Sprint : 0 }]));
  if (t === 300) cpu0 = process.cpuUsage();
  const a = performance.now();
  room.step();
  if (t >= 300) cpuTicks++;
  if (t >= 300) times.push(performance.now() - a);
  if (t % 50 === 0) { for (const id of ids) { const s = room.state(id)!; hash.update(`${s.x},${s.y},${s.z};`); } for (const v of room.sim.vehicles.values()) hash.update(`${v.id}:${v.x},${v.z},${v.yaw};`); }
}
const cpu = process.cpuUsage(cpu0); const cpuMs = (cpu.user + cpu.system) / 1000 / cpuTicks;
times.sort((a, b) => a - b);
const mean = times.reduce((a, b) => a + b, 0) / times.length;
console.log(JSON.stringify({ cpu: +cpuMs.toFixed(3), mean: +mean.toFixed(3), p50: +times[times.length >> 1]!.toFixed(3), trimmed: +(times.slice(0, Math.floor(times.length * 0.95)).reduce((a, b) => a + b, 0) / Math.floor(times.length * 0.95)).toFixed(3), hash: hash.digest('hex').slice(0, 12) }));
room.dispose();
