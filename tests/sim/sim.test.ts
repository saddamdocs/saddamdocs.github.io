/**
 * The sync simulation (PLAN 8, "The simulation"): seeded runs of three devices on a simulated
 * database, with I1 to I5, I8 and I9 checked after each. A failing seed is printed with its steps;
 * replaying it gives the same run, and every failure found becomes a named regression test below.
 *
 * `SIM_SEEDS` sets how many seeds run (2,000 in CI on every commit, 50,000 at the M3b gate and for
 * every later change under `src/lib/sync/`), `SIM_FIRST` the first seed, and `SIM_STEPS` the steps
 * per run.
 */

import 'fake-indexeddb/auto';
import { beforeAll, describe, expect, it } from 'vitest';
import { deriveKey, newSalt } from '../../src/lib/sync/crypto.ts';
import { runSeed } from './run.ts';

const SEEDS = Number(process.env.SIM_SEEDS ?? '2000');
const FIRST = Number(process.env.SIM_FIRST ?? '1');
const STEPS = Number(process.env.SIM_STEPS ?? '150');

let key: CryptoKey;

beforeAll(async () => {
  key = await deriveKey('simulation passphrase', newSalt());
});

describe('the three-device simulation', () => {
  it(`${String(SEEDS)} seeded runs keep I1 to I5, I8 and I9`, async () => {
    const failures: string[] = [];
    for (let seed = FIRST; seed < FIRST + SEEDS; seed += 1) {
      const result = await runSeed(seed, key, { steps: STEPS });
      if (result.violations.length > 0) {
        failures.push(
          `seed ${String(seed)}:\n  ${result.violations.join('\n  ')}\n  steps: ${result.steps.join('; ')}`,
        );
        if (failures.length >= 3) break;
      }
    }
    expect(failures.join('\n\n')).toBe('');
  });
});
