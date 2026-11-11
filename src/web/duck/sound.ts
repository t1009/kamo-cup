/**
 * 効果音を鳴らす（Web Audio で合成）。最初は消音。音のボタンで鳴らすと、その端末で覚える。
 * ブラウザは操作のあとでないと音を出せないので、AudioContext は最初に鳴らすときに作る。
 */
import { SFX, noteFreq, type SfxName } from './sound-data.ts';

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let on = ((): boolean => {
  try {
    return localStorage.getItem('kamo_sound') === '1';
  } catch {
    return false;
  }
})();

export function soundOn(): boolean {
  return on;
}

/** 音のあり・なしを切り替える（ボタンを押したときに呼ぶ）。 */
export function toggleSound(): boolean {
  on = !on;
  try {
    localStorage.setItem('kamo_sound', on ? '1' : '0');
  } catch {
    /* 覚えられなくても、その場では切り替わる */
  }
  if (on) play('select');
  return on;
}

function audio(): AudioContext | null {
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function noiseBuffer(ac: AudioContext): AudioBuffer {
  if (!noise) {
    noise = ac.createBuffer(1, ac.sampleRate * 0.2, ac.sampleRate);
    const d = noise.getChannelData(0);
    let x = 1;
    // 種つきの乱数（Math.random でもよいが、毎回同じ音にする）
    for (let i = 0; i < d.length; i++) {
      x = (x * 1103515245 + 12345) >>> 0;
      d[i] = (x / 2 ** 31) - 1;
    }
  }
  return noise;
}

/** 効果音を鳴らす（消音なら何もしない）。 */
export function play(name: SfxName): void {
  if (!on) return;
  const ac = audio();
  if (!ac) return;
  const s = SFX[name];
  const master = 0.18;
  let t = ac.currentTime + 0.01;
  for (const [note, dur] of s.notes) {
    const f = noteFreq(note);
    if (note !== '-') {
      const g = ac.createGain();
      g.gain.setValueAtTime(s.vol * master, t);
      g.gain.setValueAtTime(s.vol * master, t + dur * 0.7);
      g.gain.linearRampToValueAtTime(0, t + dur);
      g.connect(ac.destination);
      if (s.wave === 'noise') {
        const src = ac.createBufferSource();
        src.buffer = noiseBuffer(ac);
        src.connect(g);
        src.start(t);
        src.stop(t + dur);
      } else if (f > 0) {
        const o = ac.createOscillator();
        o.type = s.wave;
        o.frequency.setValueAtTime(f, t);
        o.connect(g);
        o.start(t);
        o.stop(t + dur);
      }
    }
    t += dur;
  }
}
