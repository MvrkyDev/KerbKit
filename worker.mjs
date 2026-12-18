import { parentPort, workerData } from 'node:worker_threads';
import { build } from './mesh.mjs';
parentPort.postMessage(build(JSON.parse(Buffer.from(workerData).toString())));
