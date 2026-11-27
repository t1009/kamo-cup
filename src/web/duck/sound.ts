/**
 * 効果音と BGM を鳴らす。最初は消音。右上の「BGM」と「効果音」のボタンで、べつべつに入れたり切ったりする（D195）。その端末で覚える。
 * ブラウザは操作のあとでないと音を出せないので、AudioContext は最初に鳴らすときに作る。
 *
 * 音はフリー素材のファイル（D114。src/web/public/sound/。出どころとライセンスは assets/sound/SOURCES.md）:
 * - 効果音: こんとどぅふぇ・イワシロ音楽素材（D199。商用無料・クレジットは任意だが画面の下に書く。素材そのものの再配布と AI の学習は禁止）
 * - BGM: 魔王魂（商用無料・クレジット必須「音楽：魔王魂」。画面の下と遊び方のページに書く）
 * ファイルがまだ読めていないとき・読めないとき（オフラインなど）は、前の合成音（sound-data.ts の楽譜）で鳴らす。
 */
import { BGM, SFX, noteFreq, parseScore, type BgmName, type SfxName } from './sound-data.ts';

/** 音の出し方（off: 出さない、se: 効果音だけ、all: 効果音と BGM）。 */

// ---------------------------------------------------------------- 音の数（秒・大きさ・割合）

/** 効果音の「ザッ」に使う雑音の長さ（秒）。 */
const NOISE_SEC = 0.2;
/** 雑音を作る種つきの乱数（線形合同法）の掛ける数。 */
const LCG_MUL = 1_103_515_245;
/** 雑音を作る種つきの乱数（線形合同法）の足す数。 */
const LCG_ADD = 12_345;
/** 32ビットの数の半分（2の31乗）。乱数を -1〜1 にそろえるのに使う。 */
const UINT32_HALF = 0x80000000;
/** 効果音の大きさ（SE_VOL に書いていない音。0〜1）。 */
const SE_VOL_DEFAULT = 0.6;
/** 合成の効果音を鳴らし始めるまでの余裕（秒）。 */
const SYNTH_LEAD_SEC = 0.01;
/** 合成の効果音で、1音の長さのうち同じ大きさで鳴らす割合（残りで消す）。 */
const SYNTH_HOLD = 0.7;
/** BGM を止めるとき、音を消していく速さ（秒。setTargetAtTime の時定数）。 */
const BGM_FADE_SEC = 0.05;
/** BGM を止めるとき、音が消えてから片づけるまでの時間（ミリ秒）。 */
const BGM_STOP_DELAY_MS = 400;
/** 合成の BGM の大きさ（曲ごとの大きさに掛ける）。 */
const SYNTH_BGM_VOL = 0.06;
/** 1分（秒）。テンポ（1分の拍数）から1拍の秒数を出すのに使う。 */
const MINUTE_SEC = 60;
/** 合成の BGM を鳴らし始めるまでの余裕（秒）。 */
const SYNTH_BGM_LEAD_SEC = 0.05;
/** 合成の BGM を、どれだけ先まで予約しておくか（秒）。 */
const SYNTH_BGM_AHEAD_SEC = 0.25;
/** 合成の BGM で、1音の長さのうち同じ大きさで鳴らす割合。 */
const SYNTH_BGM_HOLD = 0.8;
/** 合成の BGM で、1音の長さのうち音が消えきるまでの割合（そのあとは無音で、音の切れ目を作る）。 */
const SYNTH_BGM_RELEASE = 0.95;
/** 合成の BGM の音を予約し直す間隔（ミリ秒）。 */
const SYNTH_BGM_TICK_MS = 60;

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
/**
 * BGM と効果音は、べつべつに入れたり切ったりする（D195。持ち主の「切りかえが分かりにくい」。1つのボタンで3段を回すのをやめた）。
 * はじめはどちらも切ってある（ブラウザは、さわる前に音を出せない）。端末に覚える。前の版の kamo_sound（0・1 効果音だけ・2 音楽も）も読む。
 */
const saved = ((): { music: boolean; se: boolean } => {
  try {
    const m = localStorage.getItem('kamo_bgm');
    const e = localStorage.getItem('kamo_se');
    if (m !== null || e !== null) return { music: m === '1', se: e === '1' };
    const old = localStorage.getItem('kamo_sound');
    return { music: old === '2', se: old === '1' || old === '2' };
  } catch {
    return { music: false, se: false };
  }
})();
let musicOn = saved.music;
let seOn = saved.se;
/** いま鳴らしたい曲（音楽を止めていても覚えておき、音楽をつけたらすぐ鳴らす）。 */
let wanted: BgmName | null = null;

/** BGM を鳴らす設定か。 */
export function musicEnabled(): boolean {
  return musicOn;
}

/** 効果音を鳴らす設定か。 */
export function soundOn(): boolean {
  return seOn;
}

/** 設定を端末に覚える（覚えられなくても、その場では効く）。 */
function remember(): void {
  try {
    localStorage.setItem('kamo_bgm', musicOn ? '1' : '0');
    localStorage.setItem('kamo_se', seOn ? '1' : '0');
  } catch {
    /* その場だけ */
  }
}

/** BGM を入れる・切る。入れたら、いまの画面の曲をすぐ鳴らす。 */
export function toggleMusic(): boolean {
  musicOn = !musicOn;
  remember();
  if (musicOn && wanted) startBgm(wanted);
  else stopBgm();
  return musicOn;
}

/** 効果音を入れる・切る。入れたら、確かめの音を1つ鳴らす。 */
export function toggleSe(): boolean {
  seOn = !seOn;
  remember();
  if (seOn) {
    preloadSe();
    play('select');
  }
  return seOn;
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

/** 効果音の「ザッ」に使う NOISE_SEC 秒の雑音。1回だけ作って使い回す。 */
function noiseBuffer(ac: AudioContext): AudioBuffer {
  if (!noise) {
    noise = ac.createBuffer(1, ac.sampleRate * NOISE_SEC, ac.sampleRate);
    const d = noise.getChannelData(0);
    let x = 1;
    // 種つきの乱数（Math.random でもよいが、毎回同じ音にする）
    for (let i = 0; i < d.length; i++) {
      x = (x * LCG_MUL + LCG_ADD) >>> 0;
      d[i] = x / UINT32_HALF - 1;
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
  if (!seOn) return;
  const ac = audio();
  if (!ac) return;
  const url = `/sound/se/${name}.mp3`;
  const b = buffers.get(url);
  if (b instanceof AudioBuffer) {
    const g = ac.createGain();
    g.gain.value = SE_VOL[name] ?? SE_VOL_DEFAULT;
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
  let t = ac.currentTime + SYNTH_LEAD_SEC;
  for (const [note, dur] of s.notes) {
    const f = noteFreq(note);
    if (note !== '-') {
      const g = ac.createGain();
      g.gain.setValueAtTime(s.vol * master, t);
      g.gain.setValueAtTime(s.vol * master, t + dur * SYNTH_HOLD);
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
  if (!musicOn || !name) {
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
  if (ac) current.master.gain.setTargetAtTime(0, ac.currentTime, BGM_FADE_SEC);
  const m = current.master;
  const src = current.src;
  window.setTimeout(() => {
    src?.stop();
    m.disconnect();
  }, BGM_STOP_DELAY_MS);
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
    if (turn !== bgmTurn || !musicOn || wanted !== name) return;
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
  master.gain.value = song.vol * SYNTH_BGM_VOL;
  master.connect(ac.destination);
  const unit = MINUTE_SEC / song.tempo / 2; // 8分音符の秒数
  const voices = [
    { notes: parseScore(song.melody), wave: 'square' as OscillatorType, vol: 1, k: 0, at: ac.currentTime + SYNTH_BGM_LEAD_SEC },
    { notes: parseScore(song.bass), wave: 'triangle' as OscillatorType, vol: 1.6, k: 0, at: ac.currentTime + SYNTH_BGM_LEAD_SEC },
  ];
  const tick = () => {
    for (const v of voices) {
      while (v.at < ac.currentTime + SYNTH_BGM_AHEAD_SEC) {
        const [note, len] = v.notes[v.k]!;
        const dur = len * unit;
        const f = noteFreq(note);
        if (note !== '-' && f > 0) {
          const g = ac.createGain();
          g.gain.setValueAtTime(v.vol, v.at);
          g.gain.setValueAtTime(v.vol, v.at + dur * SYNTH_BGM_HOLD);
          g.gain.linearRampToValueAtTime(0, v.at + dur * SYNTH_BGM_RELEASE);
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
  current = { name, timer: window.setInterval(tick, SYNTH_BGM_TICK_MS), master };
}

// 画面を隠したら（ほかのタブ・ホーム画面）、音楽を止める。もどったら続きから鳴らす
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopBgm();
    else if (musicOn && wanted) startBgm(wanted);
  });
}
