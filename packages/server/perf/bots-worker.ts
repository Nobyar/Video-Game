/**
 * perf/load.ts's 16 bot clients, on a worker thread of their own: their sockets, snapshot decoding and garbage stay
 * off the thread that runs the server's tick, as they would be in production (players are on other machines).
 * Messages: in { wsUrl, count } to start, 'stop' to finish; out 'started', then { snapshotBytes, snapshotCount, driverAtEnd }.
 */
import { parentPort, workerData } from 'node:worker_threads';
import { startBot } from './bots';

const { wsUrl, count } = workerData as { wsUrl: string; count: number };
let snapshotBytes = 0;
let snapshotCount = 0;
const bots = await Promise.all(Array.from({ length: count }, (_, i) =>
  startBot(wsUrl, i === 0 ? 'driver' : i, i === 1 ? (_m, bytes) => { snapshotBytes += bytes; snapshotCount++; } : undefined)));
parentPort!.postMessage('started');
parentPort!.on('message', (m) => {
  if (m !== 'stop') return;
  // Where the driver bot ended up, printed if it never broke the café (to tell a missed run from a stuck car).
  const driverAtEnd = bots[0]!.describe();
  for (const b of bots) b.stop();
  parentPort!.postMessage({ snapshotBytes, snapshotCount, driverAtEnd });
  parentPort!.close();
});
