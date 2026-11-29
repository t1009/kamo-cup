/**
 * Remotion の入口（D346）。使い方: npx tsx scripts/remotion-frames.ts <録画のフォルダ>/raw のあと、
 * npx remotion render video/index.ts S2 <出力先の mp4> --public-dir=video/public
 */
import { registerRoot } from 'remotion';
import { RemotionRoot } from './Root.tsx';

registerRoot(RemotionRoot);
