/**
 * 効果音と BGM を鳴らす（Web Audio で合成）。最初は消音。音のボタンは「音なし → 効果音 → 音楽も」の順に切り替わり、その端末で覚える。
 * ブラウザは操作のあとでないと音を出せないので、AudioContext は最初に鳴らすときに作る。
 */
import { BGM, SFX, noteFreq, parseScore, type BgmName, type SfxName } from './sound-data.ts';

/** 音の出し方（off: 出さない、se: 効果音だけ、all: 効果音と BGM）。 */
export type SoundMode = 'off' | 'se' | 'all';

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let mode: SoundMode = ((): SoundMode => {
  try {
    const v = localStorage.getItem('kamo_sound');
    // 前の版は '1' が「音あり」（効果音だけ）
    return v === '2' ? 'all' : v === '1' ? 'se' : 'off';
  } catch {
    return 'off';
  }
})();
/** いま鳴らしたい曲（音楽を止めていても覚えておき、音楽をつけたらすぐ鳴らす）。 */
let wanted: BgmName | null = null;

export function soundMode(): SoundMode {
  return mode;
}

/** 音を出すか（効果音）。 */
export function soundOn(): boolean {
  return mode !== 'off';
}

/** 音のボタン: 音なし → 効果音 → 音楽も → 音なし。 */
export function toggleSound(): SoundMode {
  mode = mode === 'off' ? 'se' : mode === 'se' ? 'all' : 'off';
  try {
    localStorage.setItem('kamo_sound', mode === 'all' ? '2' : mode === 'se' ? '1' : '0');
  } catch {
    /* 覚えられなくても、その場では切り替わる */
  }
  if (mode !== 'off') play('select');
  if (mode === 'all' && wanted) startBgm(wanted);
  else stopBgm();
  return mode;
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
  if (mode === 'off') return;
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

// ---------------------------------------------------------------- BGM

/** 鳴っている曲の予定（少し先までの音を、細かく予約していく）。 */
let current: { name: BgmName; timer: number; master: GainNode } | null = null;

/** 画面ごとに、鳴らしたい曲を伝える（同じ曲なら続けて鳴らす。音楽が止まっていれば覚えるだけ）。 */
export function bgm(name: BgmName | null): void {
  wanted = name;
  if (mode !== 'all' || !name) return stopBgm();
  if (current?.name === name) return;
  startBgm(name);
}

function stopBgm(): void {
  if (!current) return;
  window.clearInterval(current.timer);
  const ac = ctx;
  // ぷつっと切らず、すっと消す
  if (ac) current.master.gain.setTargetAtTime(0, ac.currentTime, 0.05);
  const m = current.master;
  window.setTimeout(() => m.disconnect(), 400);
  current = null;
}

function startBgm(name: BgmName): void {
  stopBgm();
  const ac = audio();
  if (!ac) return;
  const song = BGM[name];
  const master = ac.createGain();
  master.gain.value = song.vol * 0.06;
  master.connect(ac.destination);
  const unit = 60 / song.tempo / 2; // 8分音符の秒数
  const voices = [
    { notes: parseScore(song.melody), wave: 'square' as OscillatorType, vol: 1, k: 0, at: ac.currentTime + 0.05 },
    { notes: parseScore(song.bass), wave: 'triangle' as OscillatorType, vol: 1.6, k: 0, at: ac.currentTime + 0.05 },
  ];
  const tick = () => {
    for (const v of voices) {
      while (v.at < ac.currentTime + 0.25) {
        const [note, len] = v.notes[v.k]!;
        const dur = len * unit;
        const f = noteFreq(note);
        if (note !== '-' && f > 0) {
          const g = ac.createGain();
          g.gain.setValueAtTime(v.vol, v.at);
          g.gain.setValueAtTime(v.vol, v.at + dur * 0.8);
          g.gain.linearRampToValueAtTime(0, v.at + dur * 0.95);
          g.connect(master);
          const o = ac.createOscillator();
          o.type = v.wave;
          o.frequency.setValueAtTime(f, v.at);
          o.connect(g);
          o.start(v.at);
          o.stop(v.at + dur);
        }
        v.at += dur;
        v.k = (v.k + 1) % v.notes.length;
      }
    }
  };
  tick();
  current = { name, timer: window.setInterval(tick, 60), master };
}

// 画面を隠したら（ほかのタブ・ホーム画面）、音楽を止める。もどったら続きから鳴らす
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopBgm();
    else if (mode === 'all' && wanted) startBgm(wanted);
  });
}
