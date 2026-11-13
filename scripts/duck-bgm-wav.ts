/**
 * KAMO CUP の BGM を WAV に書き出す（持ち主が、遊ばずに聞いて確かめるための見本）。
 * 画面と同じ楽譜（src/web/duck/sound-data.ts）を、同じ波の形（旋律は矩形波、ベースは三角波）で、2周ぶん鳴らす。
 * 使い方: tsx scripts/duck-bgm-wav.ts → docs/sample/sound/bgm-home.wav, bgm-race.wav
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { BGM, noteFreq, parseScore, type BgmName } from '../src/web/duck/sound-data.ts';

const RATE = 22050;

/** 1つの声を、サンプルの列に足しこむ。 */
function voice(out: Float32Array, score: string, unit: number, wave: 'square' | 'triangle', vol: number, loops: number): void {
  const notes = parseScore(score);
  let at = 0;
  for (let l = 0; l < loops; l++) {
    for (const [note, len] of notes) {
      const dur = len * unit;
      const f = noteFreq(note);
      const s0 = Math.floor(at * RATE);
      const n = Math.floor(dur * RATE);
      if (note !== '-' && f > 0) {
        for (let i = 0; i < n && s0 + i < out.length; i++) {
          const t = i / RATE;
          const ph = (t * f) % 1;
          const v = wave === 'square' ? (ph < 0.5 ? 1 : -1) : 1 - 4 * Math.abs(ph - 0.5);
          // 終わりの15%で消す（画面と同じ）
          const env = i > n * 0.95 ? 0 : i > n * 0.8 ? 1 - (i - n * 0.8) / (n * 0.15) : 1;
          out[s0 + i]! += v * vol * env;
        }
      }
      at += dur;
    }
  }
}

function wav(samples: Float32Array): Uint8Array {
  const data = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) data[i] = Math.max(-1, Math.min(1, samples[i]!)) * 32767;
  const buf = new ArrayBuffer(44 + data.byteLength);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + data.byteLength, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true);
  v.setUint32(28, RATE * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, data.byteLength, true);
  new Int16Array(buf, 44).set(data);
  return new Uint8Array(buf);
}

mkdirSync('docs/sample/sound', { recursive: true });
for (const name of Object.keys(BGM) as BgmName[]) {
  const song = BGM[name];
  const unit = 60 / song.tempo / 2;
  const units = parseScore(song.melody).reduce((a, [, d]) => a + d, 0);
  const loops = 2;
  const out = new Float32Array(Math.ceil(units * unit * loops * RATE) + RATE / 2);
  voice(out, song.melody, unit, 'square', 0.18, loops);
  voice(out, song.bass, unit, 'triangle', 0.3, loops);
  writeFileSync(`docs/sample/sound/bgm-${name}.wav`, wav(out));
  process.stdout.write(`docs/sample/sound/bgm-${name}.wav（${(units * unit * loops).toFixed(1)}秒）\n`);
}

// 効果音も1つのファイルに（0.5秒あけて順に。並びは SFX の書いた順）
{
  const { SFX, sfxLength } = await import('../src/web/duck/sound-data.ts');
  const names = Object.keys(SFX) as Array<keyof typeof SFX>;
  const total = names.reduce((a, n) => a + sfxLength(SFX[n]) + 0.5, 0.3);
  const out = new Float32Array(Math.ceil(total * RATE));
  let at = 0.3;
  let seed = 1;
  for (const n of names) {
    const s = SFX[n];
    let t0 = at;
    for (const [note, dur] of s.notes) {
      const f = noteFreq(note);
      const s0 = Math.floor(t0 * RATE);
      const len = Math.floor(dur * RATE);
      if (note !== '-') {
        for (let i = 0; i < len; i++) {
          const ph = ((i / RATE) * f) % 1;
          seed = (seed * 1103515245 + 12345) >>> 0;
          const v = s.wave === 'noise' ? seed / 2 ** 31 - 1 : s.wave === 'square' ? (ph < 0.5 ? 1 : -1) : 1 - 4 * Math.abs(ph - 0.5);
          const env = i > len * 0.7 ? 1 - (i - len * 0.7) / (len * 0.3) : 1;
          out[s0 + i]! += v * s.vol * 0.4 * env;
        }
      }
      t0 += dur;
    }
    at += sfxLength(s) + 0.5;
  }
  writeFileSync('docs/sample/sound/se-all.wav', wav(out));
  process.stdout.write(`docs/sample/sound/se-all.wav（${names.join('・')}）\n`);
}
