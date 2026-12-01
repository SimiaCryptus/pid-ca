/**
 * sweep-worker.mjs — worker_threads executor for parallel `sweep` jobs.
 */

import { parentPort, workerData } from 'node:worker_threads';
import { runSingle } from './runner.mjs';

async function main() {
  const { jobs, steps, sampleEvery, includeTimeseries } = workerData;
  const summaries = [];
  const timeseries = [];
  const configErrors = [];

  for (const job of jobs) {
    const res = await runSingle({
      configPatch: job.config,
      steps,
      sampleEvery,
      runIndex: job.runIndex,
      sweptParams: job.sweptParams,
    });
    summaries.push(res.summary);
    if (includeTimeseries) {
      for (const row of res.rows) timeseries.push(row);
    }
    if (res.configErrors.length) {
      configErrors.push({ runIndex: job.runIndex, errors: res.configErrors });
    }
  }

  parentPort.postMessage({ summaries, timeseries, configErrors });
}

main().catch((err) => {
  parentPort.postMessage({ error: err && err.stack ? err.stack : String(err) });
});
