import { defineConfig } from 'vitest/config';

// テストの時間切れは60秒（多くは数秒で終わるが、何百羽も走らせるテストやサーバーのテストは、ほかと同時に流れて重いと20秒に近づく。
// 2026-11-21 に、ときどき1つだけ落ちて、流し直すと通ることがあった。時間切れのほかに落ちる理由は見つからなかった）
export default defineConfig({
  // setupFiles: テストごとに、たまった通信をいったん流す（重いテストが続くと、見張りへの返事が60秒を超えて遅れた。tests/setup-yield.ts）
  test: { root: '.', include: ['tests/**/*.test.ts'], testTimeout: 60_000, setupFiles: ['tests/setup-yield.ts'] },
});
