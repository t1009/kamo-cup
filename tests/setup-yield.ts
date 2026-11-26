/**
 * テストごとに、たまった通信をいったん流す（vitest の setupFiles）。
 * 何百レースも走らせる重いテストが同じファイルに続くと、テストの合間も処理が止まったままになり、
 * vitest の見張りへの返事が60秒を超えて「Timeout calling onTaskUpdate」のエラーが出ることがあった（2026-11-27。テストは全部通っていた）。
 * setImmediate で1回待つと、たまった返事を受け取ってから次のテストに進む。
 */
import { beforeEach } from 'vitest';

beforeEach(async () => {
  await new Promise<void>((resolve) => setImmediate(resolve));
});
