/**
 * 効果音と BGM を鳴らす。最初は消音。音のボタンは「音なし → 効果音 → 音楽も」の順に切り替わり、その端末で覚える。
 * ブラウザは操作のあとでないと音を出せないので、AudioContext は最初に鳴らすときに作る。
 *
 * 音はフリー素材のファイル（D114。src/web/public/sound/。出どころとライセンスは assets/sound/SOURCES.md）:
 * - 効果音: 効果音ラボ（商用無料・クレジット不要。素材そのものの再配布は禁止）
 * - BGM: 魔王魂（商用無料・クレジット必須「音楽：魔王魂」。画面の下と遊び方のページに書く）
 * ファイルがまだ読めていないとき・読めないとき（オフラインなど）は、前の合成音（sound-data.ts の楽譜）で鳴らす。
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

/** いまの音の設定（なし・効果音だけ・音楽も）。 */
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
  if (mode !== 'off') {
    preloadSe();
    play('select');
  }
  if (mode === 'all' && wanted) startBgm(wanted);
  else stopBgm();
  return mode;
}

/** 音を鳴らす元を返す（初めて使うときに作り、止まっていたら起こす）。作れない端末では null。 */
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

/** 効果音の「ザッ」に使う0.2秒の雑音。1回だけ作って使い回す。 */
function noiseBuffer(ac: AudioContext): AudioBuffer {
  if (!noise) {
    noise = ac.createBuffer(1, ac.sampleRate * 0.2, ac.sampleRate);
    const d = noise.getChannelData(0);
    let x = 1;
    // 種つきの乱数（Math.random でもよいが、毎回同じ音にする）
    for (let i = 0; i < d.length; i++) {
      x = (x * 1103515245 + 12345) >>> 0;
      d[i] = x / 2 ** 31 - 1;
    }
  }
  return noise;
}

// ---------------------------------------------------------------- 音のファイル（D114）

/** 曲のファイル。 */
const BGM_FILE: Record<BgmName, string> = { home: '/sound/bgm/home.mp3', race: '/sound/bgm/race.mp3' };
/** 効果音の大きさ（ファイルごとの大きさのちがいをそろえる。0〜1）。 */
const SE_VOL: Partial<Record<SfxName, number>> = { talk: 0.25, tap: 0.5, select: 0.5, win: 0.55, card: 0.55 };
/** BGM の大きさ。 */
const BGM_VOL = 0.28;
/** 読み終えた音（読んでいる途中は Promise、読めなかったら null）。 */
const buffers = new Map<string, AudioBuffer | Promise<AudioBuffer | null> | null>();

/** 音のファイルを読む（同じファイルは1回だけ）。 */
function load(url: string): Promise<AudioBuffer | null> {
  const have = buffers.get(url);
  if (have instanceof AudioBuffer) return Promise.resolve(have);
  if (have === null) return Promise.resolve(null);
  if (have) return have;
  const ac = audio();
  if (!ac) return Promise.resolve(null);
  const p = fetch(url)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((b) => ac.decodeAudioData(b))
    .then((buf) => {
      buffers.set(url, buf);
      return buf;
    })
    .catch(() => {
      buffers.set(url, null);
      return null;
    });
  buffers.set(url, p);
  return p;
}

/** 効果音を先に読んでおく（音をつけたとき）。 */
function preloadSe(): void {
  for (const n of Object.keys(SFX) as SfxName[]) void load(`/sound/se/${n}.mp3`);
}

/** 効果音を鳴らす（消音なら何もしない）。ファイルが読めていなければ、合成音で鳴らす。 */
export function play(name: SfxName): void {
  if (mode === 'off') return;
  const ac = audio();
  if (!ac) return;
  const url = `/sound/se/${name}.mp3`;
  const b = buffers.get(url);
  if (b instanceof AudioBuffer) {
    const g = ac.createGain();
    g.gain.value = SE_VOL[name] ?? 0.6;
    g.connect(ac.destination);
    const src = ac.createBufferSource();
    src.buffer = b;
    src.connect(g);
    src.start();
    return;
  }
  void load(url);
  synth(ac, name);
}

/** 合成音で効果音を鳴らす（ファイルが読めないとき）。 */
function synth(ac: AudioContext, name: SfxName): void {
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

/** 鳴っている曲（ファイルのとき src、合成音のとき timer）。 */
let current: { name: BgmName; timer: number; master: GainNode; src?: AudioBufferSourceNode } | null = null;
/** 曲を始めるたびに増やす（読み終わる前に別の曲に切りかわったら、古いほうは鳴らさない）。 */
let bgmTurn = 0;

/** 画面ごとに、鳴らしたい曲を伝える（同じ曲なら続けて鳴らす。音楽が止まっていれば覚えるだけ）。 */
export function bgm(name: BgmName | null): void {
  wanted = name;
  if (mode !== 'all' || !name) {
    stopBgm();
    return;
  }
  if (current?.name === name) return;
  startBgm(name);
}

/** 鳴っている曲を止める。ぷつっと切らず、すっと消してから片づける。 */
function stopBgm(): void {
  if (!current) return;
  window.clearInterval(current.timer);
  const ac = ctx;
  // ぷつっと切らず、すっと消す
  if (ac) current.master.gain.setTargetAtTime(0, ac.currentTime, 0.05);
  const m = current.master;
  const src = current.src;
  window.setTimeout(() => {
    src?.stop();
    m.disconnect();
  }, 400);
  current = null;
}

/** 曲を鳴らす。曲のファイルが読めなければ、その場で作った音で代わりに鳴らす。 */
function startBgm(name: BgmName): void {
  stopBgm();
  const ac = audio();
  if (!ac) return;
  const turn = ++bgmTurn;
  void load(BGM_FILE[name]).then((buf) => {
    // 読んでいるあいだに、ほかの曲・音楽なしに切りかわっていたら鳴らさない
    if (turn !== bgmTurn || mode !== 'all' || wanted !== name) return;
    if (!buf) {
      startSynthBgm(ac, name);
      return;
    }
    stopBgm();
    const master = ac.createGain();
    master.gain.value = BGM_VOL;
    master.connect(ac.destination);
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(master);
    src.start();
    current = { name, timer: 0, master, src };
  });
}

/** 合成音で曲を鳴らす（ファイルが読めないとき）。 */
function startSynthBgm(ac: AudioContext, name: BgmName): void {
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
