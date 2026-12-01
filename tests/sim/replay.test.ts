/**
 * Replays one seed of the simulation and writes its steps to a file, for debugging a failure
 * (PLAN 8: "a failing seed is printed, and replaying it gives the same run"). Skipped unless
 * `SIM_REPLAY` names a seed. `SIM_WATCH` follows a token (`t42`) or an item by the end of its id
 * (`i:6jlv`) after every step.
 *
 *   SIM_REPLAY=2545 SIM_WATCH=t3 npx vitest run --project sim tests/sim/replay.test.ts
 *
 * The output goes to `sim-replay.txt` in the system's temporary folder.
 */

import 'fake-indexeddb/auto';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it } from 'vitest';
import { deriveKey, newSalt } from '../../src/lib/sync/crypto.ts';
import { runSeed } from './run.ts';

const SEED = process.env.SIM_REPLAY;

it.skipIf(SEED === undefined)('replays one seed', async () => {
  const key = await deriveKey('simulation passphrase', newSalt());
  const result = await runSeed(Number(SEED), key, {
    steps: Number(process.env.SIM_STEPS ?? '150'),
    watch: process.env.SIM_WATCH,
  });
  const out = join(tmpdir(), 'sim-replay.txt');
  writeFileSync(
    out,
    [
      `seed ${String(SEED)}: ${JSON.stringify(result.stats)}`,
      ...result.violations,
      ...result.steps.map((s, i) => `${String(i)} ${s}`),
    ].join('\n'),
  );
});
