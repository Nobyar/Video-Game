import { PRIVATE_ISLAND_OUTLINE as o, polygonDistance } from './src/index';
const pts = process.argv.slice(2).map((s) => s.split(',').map(Number));
for (const [x, z] of pts) console.log(x, z, (-polygonDistance(o, x!, z!)).toFixed(1));
