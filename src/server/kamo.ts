/**
 * KAMO CUP のサーバー側。画面から届いた手順（TurnChoice の列）を、同じ鍵と種で再現して結果を決め、保存する（D068）。
 * 鍵はサーバーがプレイヤーごとに決める（画面が好きな鍵を選んで、やさしい相手を探せないように）。
 */
import { titleNames } from './kamotitles.ts';
import {
  LAST_RACE_TITLE,
  careerScore,
  closeSeason,
  dailyFinal,
  ghostsBetter,
  newCareer,
  ownerNickname,
  parimutuelOdds,
  rarityPoints,
  rarityTitle,
  WAZA_NAME,
  KUSE_NAME,
  type Kuse,
  type Waza,
  simulateRace,
  topPercentOf,
  type Career,
  type Rival,
  type Stage,
  COURSES,
  type Entrant,
  type Weather,
  bestSection,
  genOf,
  sexOf,
  type Lineage,
  type Parent,
  type Section,
  type Sex,
} from '../core/duckrace.ts';
import { MAIN_TITLE } from '../core/duckcup.ts';
import { STARS } from '../core/duckstars.ts';
import { FIELD_SIZE, rulesFor } from '../core/duckrace.ts';
import { careerHead, playTurn, quizHits, validChoice, validQuiz, type TurnChoice, careerTag, type FixedRace } from '../core/duckturn.ts';
import { checkDuckName, checkNick } from '../core/duckname.ts';
import { applyStartItems, FRAME_COLORS, STAGE_STYLES, type ItemId } from '../core/duckshop.ts';
import { credit, equipOf, itemsFor } from './kamowallet.ts';
import { practiceCupsOf } from './kamoextra.ts';
import { EN } from '../web/duck/strings-en.ts';
import { toEnglish } from '../web/duck/trx.ts';
import { sha256Hex } from '../core/commit.ts';
import type { Album } from '../core/duckalbum.ts';
import { missingChars } from '../pixel/text.ts';
import { GameError, textOf, type GameCtx, type Who } from './ctx.ts';
import { seasonLabel } from './kamoseason.ts';
import { HTTP } from './http.ts';
import { DATE_DAY_START, DATE_MONTH_END, DATE_MONTH_START, DAY_MS, ISO_DATE_LEN, JST_OFFSET_MS } from './time.ts';
import { HEX_RADIX, SEED_HEX_LEN } from './encoding.ts';
import { PODIUM_PLACES, SHORT_CODE_LEN } from './numbers.ts';

/** 1羽の手順の数の上限（版1は1日10戦、版2は成長の型で15戦まで＋夜の G1。余裕を見て24。D204）。 */
const MAX_TURNS = 24;
/** プレイヤーが自分で引退させられる決まりの版（D204）。 */
const RETIRE_RULES = 2;
/** おかわりの卵の番号の上限（それより先は受け付けない）。 */
/** おかわりの卵は1日1個まで（D145。持ち主の「1日1回まででいい」）。卵の番号は 0 が今週の卵、1 がその日のおかわり。 */
const MAX_EGG_NO = 1;
/** プレイヤーの KAMO CUP の鍵の長さ（16進の字数） */
const KAMO_KEY_LEN = 16;
/** 父カモの候補に出す、ほかの人の優勝したオスの数の上限 */
const OTHER_SIRES_MAX = 12;
/** 引き継ぎコードの字数 */
const TRANSFER_CODE_LEN = 8;
/** 引き継ぎコードの有効な時間（ミリ秒。24時間） */
const TRANSFER_VALID_MS = DAY_MS;
/** 相手のゴーストの候補にする、ここ何日の分（日） */
const GHOST_RECENT_DAYS = 3;
/** 相手が足りないときに広げる、何日前までの分（日）。遊ぶ人が少ないうちは CPU ばかりになるので、同じクラスの人のカモを2か月前まで探す（D204） */
const GHOST_OLDER_DAYS = 60;
/** 留守のあいだの成績で、最近のレースとして見せる数 */
const NEWS_RECENT_MAX = 5;

/** プレイヤーの KAMO CUP の鍵（プレイヤーの番号と秘密の塩から決まる。画面には教えるが、画面は選べない）。 */
export async function kamoKey(salt: string, playerId: string): Promise<string> {
  return (await sha256Hex(`kamo:${salt}:${playerId}`)).slice(0, KAMO_KEY_LEN);
}

/** 日本時間の日付（YYYY-MM-DD）。 */
export function jstDate(ms: number): string {
  return new Date(ms + JST_OFFSET_MS).toISOString().slice(0, ISO_DATE_LEN);
}

/** 受け付ける日付（今日と昨日。日付をまたいで遊んだ人のため）と、今週・先週のシーズン（月曜の日付。D106）。 */
export function acceptableDates(now: number): string[] {
  const today = jstDate(now);
  // 今日の卵（D147）: 今日と、前の日（日が変わって終わらなかったカモを、走った分で引退させる）
  return [...new Set([today, jstDate(now - DAY_MS)])];
}

export interface RunInput {
  /** 画面の言語（'en' のときだけ英語のカードにする）。 */
  lang?: unknown;
  date: string;
  eggNo: number;
  /** カモの名前（画面から届いたまま。replayTurns で確かめる）。 */
  name: unknown;
  turns: TurnChoice[];
  quiz: unknown;
  /** 版2（D204）: プレイヤーが「引退させる」を押した（走った分で引退にする）。 */
  retire?: unknown;
}

export interface RunRow {
  id: number;
  player_id: string;
  network_key: string;
  turns: string;
  date: string;
  egg_no: number;
  name: string;
  look: number;
  score: number;
  head: string;
  end_reason: string;
  strip: string;
  read_hits: number;
  beat: number;
  prize: number;
  created_at: string;
  /** 引退したときの上位〇%と、比べた数・相手（real は本物のプレイヤー、ghost はゴースト）。 */
  top_percent: number | null;
  trials: number | null;
  rank_kind: string | null;
  /** 覚えていたわざ（Waza の配列の JSON）。 */
  waza: string | null;
  /** ヒントを出さずに育てた（1）。 */
  nohint: number;
  /** 引退したときの画面の言語。 */
  lang: string;
  /** 引退したときにつけていた飾り（JSON。枠・背景）。 */
  deco: string | null;
  /** 血統（D128）: 生まれつきの得意な区間と天気（公開しない）・代・父と母の記録の番号。 */
  best: string | null;
  /** 引退したときのカモ（Career の JSON。カモ小屋のカモで対戦するとき。公開しない。D154）。 */
  duck?: string | null;
  weather: string | null;
  /** 代（列は NOT NULL だが、読むときは念のため null もありうるとして 1 とみなす）。 */
  gen: number | null;
  sire: number | null;
  dam: number | null;
}

/** 手順を再現して、引退までのカモを作る（形がおかしい・途中で終わっていない手順はエラー）。 */
/** 自動マッチングで決めた相手（番号 → 何レース目か・相手）。 */
export type MatchMap = Map<number, { raceNo: number; rivals: Rival[] }>;
/** 毎晩21時の G1 の組（組の番号 → そのプレイヤーから見た組。D125）。 */
export type CupMap = Map<number, FixedRace>;

/** 再現したとき、1レースごとの自分のカモ（ほかの人の相手として残す）。 */
export interface GhostOut {
  stage: Stage;
  rival: Omit<Rival, 'owner'>;
}

/** 再現したとき、ゴーストと走った結果（ゴーストの番号・ゴーストの着順・自分の着順）。 */
export interface Faced {
  gid: number;
  ghostPlace: number;
  myPlace: number;
}

/**
 * 手順を再現する（途中まででよい。シーズンの1戦ごとの保存に使う）。
 * @returns カモ・一緒に走った見た目・ゴーストとして残すカモ（レースごと）・ほかの人のゴーストとの着順
 */
export function replayTurns(
  key: string,
  input: Pick<RunInput, 'date' | 'eggNo' | 'name' | 'turns'> & { lineage?: Lineage | undefined },
  ng: readonly string[],
  matches: MatchMap = new Map(),
  items: readonly ItemId[] = [],
  cups: CupMap = new Map(),
): { career: Career; looks: number[]; ghosts: GhostOut[]; faced: Faced[] } {
  const name = checkDuckName(textOf(input.name ?? ''), ng, missingChars);
  if (!name.ok) throw new GameError(name.reason);
  // おかわりの卵の道具（サーバーの帳面にあるものだけ。今日の卵には何もしない）
  // 血統（今週の卵だけ。サーバーが記録から決めたもの。D128）
  let c: Career = applyStartItems({ ...newCareer(input.date, key, input.eggNo, input.eggNo === 0 ? input.lineage : undefined), name: name.name }, items, key);
  const looks = new Set<number>();
  const ghosts: GhostOut[] = [];
  const faced: Faced[] = [];
  if (!Array.isArray(input.turns) || input.turns.length === 0 || input.turns.length > MAX_TURNS) throw new GameError('レースの記録が読めません');
  for (const [raceNo, t] of input.turns.entries()) {
    if (c.stage === 'retired') throw new GameError('レースの記録が多すぎます');
    if (!validChoice(c, key, t)) throw new GameError('レースの記録が読めません');
    const choice: TurnChoice = { option: t.option, training: t.training, food: t.food, ...(t.tactic ? { tactic: t.tactic } : {}) };
    // 自動マッチングの相手（このプレイヤーの、このレースのものだけ）
    let rivals: Rival[] = [];
    if (t.match !== undefined) {
      const m = matches.get(t.match);
      if (m?.raceNo !== raceNo) throw new GameError('レースの相手の記録が見つかりません');
      rivals = m.rivals;
    }
    // 毎晩21時の G1・21時15分のファイナルレース（サーバーが走らせた組。D125・D130）。ファイナルレースは未勝利のカモだけ
    let fixed: FixedRace | undefined;
    if (t.cup !== undefined) {
      fixed = cups.get(t.cup);
      // 今週の卵は cupsOf の組、おかわりの卵はおかわりの組（practiceCupsOf。D145）だけが渡される
      const want = fixed?.title === LAST_RACE_TITLE ? 'maiden' : 'kessho';
      if (!fixed || c.stage !== want) throw new GameError('G1 の組の記録が見つかりません');
    }
    const stage = c.stage;
    const out = playTurn(c, key, choice, false, rivals, fixed);
    for (const e of out.prep.field) looks.add(e.look);
    const me = out.prep.field[out.me]!;
    // 自分以外の枠に、先頭から rivals が入っている（nextField）。その着順を残す
    const others = out.prep.field.map((e, i) => ({ e, i })).filter((x) => !x.e.isPlayer);
    rivals.forEach((rv, k) => {
      const o = others[k];
      if (rv.gid && o) faced.push({ gid: rv.gid, ghostPlace: out.result.order.indexOf(o.i) + 1, myPlace: out.place });
    });
    ghosts.push({
      stage,
      rival: {
        name: me.name,
        look: me.look,
        ability: me.ability,
        cond: me.cond,
        tactic: me.tactic ?? 'jizai',
        ...(me.waza?.length ? { waza: me.waza } : {}),
        ...(me.kuse?.length ? { kuse: me.kuse } : {}),
      },
    });
    c = out.career;
  }
  return { career: c, looks: [...looks], ghosts, faced };
}

/**
 * 引退まで再現する。partial なら、7戦に届いていなくても走った分で終える（週が終わったシーズン）。
 */
export function replayRun(
  key: string,
  input: RunInput,
  ng: readonly string[],
  matches: MatchMap = new Map(),
  items: readonly ItemId[] = [],
  partial = false,
  cups: CupMap = new Map(),
  lineage?: Lineage,
): { career: Career; readHits: number; looks: number[]; ghosts: GhostOut[]; faced: Faced[] } {
  const r = replayTurns(key, { ...input, lineage }, ng, matches, items, cups);
  const c = partial ? closeSeason(r.career) : r.career;
  if (c.stage !== 'retired') throw new GameError('まだ引退していません');
  if (!validQuiz(input.quiz)) throw new GameError('読み当ての答えが読めません');
  return { ...r, career: c, readHits: quizHits(c, input.quiz) };
}

/**
 * その週に、そのプレイヤーが出た21時の G1 の組（D125）。組の番号 → そのプレイヤーから見た組（自分は me 番目）。
 * 出走表の player_id は画面に出さない（自分の位置 me だけ渡す）。
 */
export async function cupsOf(ctx: GameCtx, playerId: string, week: string): Promise<{ map: CupMap; obj: Record<string, FixedRace> }> {
  // 今日の卵（D147）: その日の夜の組だけ
  const end = new Date(Date.parse(`${week}T00:00:00Z`) + DAY_MS).toISOString().slice(0, ISO_DATE_LEN);
  const rows = await ctx.db.all<{ id: number; heat: number; kind: string; seed: number; course: string; weather: string; field: string; players: string }>(
    'SELECT id, heat, kind, seed, course, weather, field, players FROM kamo_cup_heat WHERE date >= ? AND date < ? AND players LIKE ?',
    week,
    end,
    `%"${playerId}"%`,
  );
  const map: CupMap = new Map();
  const obj: Record<string, FixedRace> = {};
  for (const r of rows) {
    const players = JSON.parse(r.players) as (string | null)[];
    const me = players.indexOf(playerId);
    const course = COURSES.find((x) => x.id === r.course);
    if (me < 0 || !course) continue;
    const fixed: FixedRace = {
      field: JSON.parse(r.field) as Entrant[],
      me,
      seed: Number(r.seed),
      course,
      weather: r.weather as Weather,
      ...(r.kind === 'cup' ? { cup: Number(r.heat) } : { title: r.kind === 'last' ? LAST_RACE_TITLE : MAIN_TITLE }),
    };
    map.set(Number(r.id), fixed);
    obj[String(r.id)] = fixed;
  }
  return { map, obj };
}

/** 親にできるカモ（自分が育てた今週の卵で、前の週までに引退したもの。新しい順に20羽）。D128 */
export async function parentCandidates(ctx: GameCtx, playerId: string, week: string): Promise<(Parent & { sex: Sex; date: string; head: string })[]> {
  const rows = await ctx.db.all<{ id: number; name: string; look: number; best: string; weather: string; gen: number; date: string; head: string }>(
    'SELECT id, name, look, best, weather, gen, date, head FROM kamo_run WHERE player_id = ? AND egg_no = 0 AND date < ? AND best IS NOT NULL ORDER BY date DESC, id DESC LIMIT 20',
    playerId,
    week,
  );
  return rows.map((r) => ({
    id: Number(r.id),
    name: r.name,
    look: Number(r.look),
    best: r.best as Section,
    weather: r.weather as Weather,
    gen: Number(r.gen),
    sex: sexOf(Number(r.look)),
    date: r.date,
    head: r.head,
  }));
}

/** 種カモ（ほかの人が育てた、KAMO CUP・G1 で優勝したオスのカモ。新しい順に12羽）。父にだけ選べる。D142 */
export async function studCandidates(
  ctx: GameCtx,
  playerId: string,
  week: string,
): Promise<(Parent & { sex: Sex; date: string; head: string; owner?: string; note?: string })[]> {
  const rows = await ctx.db.all<{
    id: number;
    player_id: string;
    name: string;
    look: number;
    best: string;
    weather: string;
    gen: number;
    date: string;
    head: string;
  }>(
    "SELECT id, player_id, name, look, best, weather, gen, date, head FROM kamo_run WHERE player_id <> ? AND egg_no = 0 AND date < ? AND end_reason = 'kanso' AND best IS NOT NULL ORDER BY date DESC, id DESC LIMIT 60",
    playerId,
    week,
  );
  // 名物のカモ（初日から選べる。何も受け継がない。D144）のあとに、ほかの人の優勝したオス
  const stars = STARS.map((st) => ({ id: st.id, name: st.name, look: st.look, gen: 1, sex: 'm' as const, date: '', head: '', note: st.note }));
  return [
    ...stars,
    ...rows
      .filter((r) => sexOf(Number(r.look)) === 'm')
      .slice(0, OTHER_SIRES_MAX)
      .map((r) => ({
        id: Number(r.id),
        name: r.name,
        look: Number(r.look),
        best: r.best as Section,
        weather: r.weather as Weather,
        gen: Number(r.gen),
        sex: 'm' as const,
        date: r.date,
        head: r.head,
        owner: ownerNickname(r.player_id),
      })),
  ];
}

/** 3代の血統表（今週の卵の父母と、その父母の名前）。D142 */
export interface Pedigree {
  sire?: { name: string; look: number; sire?: string; dam?: string };
  dam?: { name: string; look: number; sire?: string; dam?: string };
}
/** 父母の記録をたどって血統表を作る（親の記録がないときは null。名物のカモは祖父母を載せない）。 */
export async function pedigreeOf(ctx: GameCtx, lineage: Lineage | undefined): Promise<Pedigree | null> {
  if (!lineage) return null;
  const nameOf = async (id: number | null): Promise<string | undefined> =>
    id === null ? undefined : (await ctx.db.get<{ name: string }>('SELECT name FROM kamo_run WHERE id = ?', id))?.name;
  const one = async (p: Parent | undefined) => {
    if (!p) return undefined;
    // 名物のカモには、親の記録がない
    if (p.id < 0) return { name: p.name, look: p.look };
    const r = await ctx.db.get<{ sire: number | null; dam: number | null }>('SELECT sire, dam FROM kamo_run WHERE id = ?', p.id);
    const s = await nameOf(r?.sire ?? null);
    const d = await nameOf(r?.dam ?? null);
    return { name: p.name, look: p.look, ...(s ? { sire: s } : {}), ...(d ? { dam: d } : {}) };
  };
  const sire = await one(lineage.sire);
  const dam = await one(lineage.dam);
  return { ...(sire ? { sire } : {}), ...(dam ? { dam } : {}) };
}

/** その週の今週の卵の親（選んでいなければ undefined）。D128 */
export async function lineageOf(ctx: GameCtx, playerId: string, week: string): Promise<Lineage | undefined> {
  const row = await ctx.db.get<{ sire: number | null; dam: number | null }>(
    'SELECT sire, dam FROM kamo_lineage WHERE player_id = ? AND week = ?',
    playerId,
    week,
  );
  if (!row || (row.sire === null && row.dam === null)) return undefined;
  const one = async (id: number | null): Promise<Parent | undefined> => {
    if (id === null) return undefined;
    // 名物のカモの種カモ（D144）: 何も受け継がない（得意・天気なし）
    const st = STARS.find((x) => x.id === id);
    if (st) return { id: st.id, name: st.name, look: st.look, gen: 1 };
    // 父は種カモ（ほかの人のカモ。D142）のこともあるので、記録の番号で読む（親を決めるときに、自分のカモか種カモかを確かめている）
    const r = await ctx.db.get<{ id: number; name: string; look: number; best: string | null; weather: string | null; gen: number }>(
      'SELECT id, name, look, best, weather, gen FROM kamo_run WHERE id = ?',
      id,
    );
    return r?.best && r.weather
      ? { id: Number(r.id), name: r.name, look: Number(r.look), best: r.best as Section, weather: r.weather as Weather, gen: Number(r.gen) }
      : undefined;
  };
  const sire = await one(row.sire);
  const dam = await one(row.dam);
  return sire || dam ? { ...(sire ? { sire } : {}), ...(dam ? { dam } : {}) } : undefined;
}

/** 今週の卵の親を決める（卵を割る前〜1戦目を走るまで。父はオス、母はメス。どちらも自分の育てたカモ）。D128 */
export async function setLineage(ctx: GameCtx, playerId: string, week: string, raw: unknown): Promise<Lineage | undefined> {
  if (!raw || typeof raw !== 'object') throw new GameError('送られた中身が読めません');
  const { sire, dam } = raw as { sire?: unknown; dam?: unknown };
  const started = await ctx.db.get<{ races: number }>('SELECT races FROM kamo_season WHERE player_id = ? AND week = ?', playerId, week);
  if (started && Number(started.races) > 0) throw new GameError('1戦目を走ったあとは、親を変えられません');
  const own = await parentCandidates(ctx, playerId, week);
  const studs = await studCandidates(ctx, playerId, week);
  const pick = (v: unknown, sex: Sex): number | null => {
    if (v === null || v === undefined) return null;
    // 父は、自分のオスか種カモ（ほかの人の優勝したオス）。母は自分のメスだけ（D142）
    const c = [...own, ...(sex === 'm' ? studs : [])].find((x) => x.id === v);
    if (!c)
      throw new GameError(
        sex === 'm' ? '父にできるのは、自分が育てたオスか、種カモ（優勝したオス）だけです' : '母にできるのは、自分が育てたメスのカモだけです',
      );
    if (c.sex !== sex) throw new GameError(sex === 'm' ? '父はオスのカモから選びます' : '母はメスのカモから選びます');
    return c.id;
  };
  const s = pick(sire, 'm');
  const d = pick(dam, 'f');
  await ctx.db.run(
    'INSERT INTO kamo_lineage (player_id, week, sire, dam, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (player_id, week) DO UPDATE SET sire = excluded.sire, dam = excluded.dam, created_at = excluded.created_at',
    playerId,
    week,
    s,
    d,
    new Date(ctx.now()).toISOString(),
  );
  return lineageOf(ctx, playerId, week);
}

/** 引退したカモを受け取り、再現して保存する。同じ卵をもう一度送ったら、前の記録を返す（二重送信に強い）。 */
export async function submitRun(ctx: GameCtx, who: Who, key: string, raw: unknown): Promise<RunRow> {
  if (!raw || typeof raw !== 'object') throw new GameError('送られた中身が読めません');
  const input = raw as RunInput;
  if (typeof input.date !== 'string' || !acceptableDates(ctx.now()).includes(input.date)) throw new GameError('この日の卵は、もう受け付けていません');
  if (!Number.isInteger(input.eggNo) || input.eggNo < 0 || input.eggNo > MAX_EGG_NO) throw new GameError('卵の番号が読めません');
  const before = await ctx.db.get<RunRow>('SELECT * FROM kamo_run WHERE player_id = ? AND date = ? AND egg_no = ?', who.playerId, input.date, input.eggNo);
  if (before) return before;
  const used = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_run WHERE network_key = ? AND date = ?', who.networkKey, input.date);
  if (Number(used?.n ?? 0) >= RUNS_PER_NETWORK_PER_DAY) throw new GameError('今日はこれ以上受け付けられません。また明日どうぞ', HTTP.tooMany);
  const rows = await ctx.db.all<{ id: number; race_no: number; rivals: string }>(
    'SELECT id, race_no, rivals FROM kamo_match WHERE player_id = ? AND date = ? AND egg_no = ?',
    who.playerId,
    input.date,
    input.eggNo,
  );
  const matches: MatchMap = new Map(rows.map((r) => [r.id, { raceNo: r.race_no, rivals: JSON.parse(r.rivals) as Rival[] }]));
  const items = await itemsFor(ctx, who.playerId, input.date, input.eggNo);
  // シーズン（今週の卵）は、1戦ごとにサーバーに残した手順と同じものだけ。週が終わっていれば、走った分で終える（D106）
  const season = input.eggNo === 0;
  if (season) {
    const saved = await ctx.db.get<{ turns: string }>('SELECT turns FROM kamo_season WHERE player_id = ? AND week = ?', who.playerId, input.date);
    if (saved?.turns === undefined || saved.turns !== JSON.stringify(input.turns)) throw new GameError('シーズンの記録が合いません。開き直してください');
  }
  // 日が終わった今日の卵と、版2でプレイヤーが「引退させる」を押したカモは、走った分で引退にする（D204）
  const partial = season && (input.date < jstDate(ctx.now()) || (input.retire === true && rulesFor(input.date) >= RETIRE_RULES));
  const cups = season
    ? (await cupsOf(ctx, who.playerId, input.date)).map
    : input.eggNo > 0
      ? (await practiceCupsOf(ctx, who.playerId, input.date)).map
      : new Map<number, FixedRace>();
  const lineage = season ? await lineageOf(ctx, who.playerId, input.date) : undefined;
  const { career, readHits, looks, ghosts, faced } = replayRun(key, input, ctx.words.ng, matches, items, partial, cups, lineage);
  const deco = await equipOf(ctx, who.playerId);
  // ファイナルレース（D130）の1戦は title も残す（引退カードのひとこと「ファイナルで一発逆転」に使う）
  const strip = JSON.stringify(career.races.map((r) => ({ stage: r.stage, place: r.place, ...(r.title === LAST_RACE_TITLE ? { title: r.title } : {}) })));
  const beat = career.races.reduce((a, r) => a + (r.beat ?? 0), 0);
  const createdAt = new Date(ctx.now()).toISOString();
  await ctx.db.run(
    `INSERT OR IGNORE INTO kamo_run (player_id, network_key, date, egg_no, name, look, score, head, end_reason, strip, read_hits, beat, prize, turns, created_at, waza, nohint, lang, deco, best, weather, gen, sire, dam, duck)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    who.playerId,
    who.networkKey,
    input.date,
    input.eggNo,
    career.name,
    career.look,
    careerScore(career),
    careerHead(career),
    career.endReason ?? 'mishori',
    strip,
    readHits,
    beat,
    career.prize,
    JSON.stringify(input.turns),
    createdAt,
    JSON.stringify([...(career.waza ?? []), ...(career.kuse ?? []).map((k) => `kuse:${k}`)]),
    // すべてのレースをヒントなしで選んだときだけ（画面の申告。結果には関係しない飾りの印）
    // 21時の G1 の1戦（cup）はヒントを出さない画面で決めるので、印を問わない（D125）
    input.turns.every((t) => t.cup !== undefined || t.nohint === true) ? 1 : 0,
    input.lang === 'en' ? 'en' : 'ja',
    Object.keys(deco).length ? JSON.stringify(deco) : null,
    // 血統（D128）: 生まれつきいちばん得意だった区間と得意な天気（親になったとき子に受け継ぐ）・代・親。今週の卵だけ
    season ? bestSection(career.egg) : null,
    season ? career.ability.weather : null,
    season ? genOf(lineage) : 1,
    lineage?.sire?.id ?? null,
    lineage?.dam?.id ?? null,
    // カモ小屋のカモで対戦するときの、引退したときのカモ（D154。公開しない）
    JSON.stringify(career),
  );
  // ゴースト・留守のあいだの成績・図鑑: シーズンは1戦ごとに残してあるので、おかわりの卵のときだけ
  if (!season) await recordRaces(ctx, who, input.date, ghosts, faced, looks, createdAt);
  const row = await ctx.db.get<RunRow>('SELECT * FROM kamo_run WHERE player_id = ? AND date = ? AND egg_no = ?', who.playerId, input.date, input.eggNo);
  if (!row) throw new GameError('保存できませんでした。もう一度どうぞ', HTTP.serverError);
  // 引退したときの順位を決めて残す（本物が30人以上なら本物、足りなければゴースト。おかわりもゴーストで出す）
  const real = await rankOf(ctx, row);
  const rank =
    real && real.topPercent !== null
      ? { top: real.topPercent, trials: real.total, kind: 'real' }
      : row.egg_no === 0
        ? { top: topPercentOf(ghostsBetter(career, 0, GHOST_TRIALS), GHOST_TRIALS), trials: GHOST_TRIALS, kind: 'ghost' }
        : // おかわりの卵は順位に入らず、いくつでも遊べるので、軽いゴースト（300羽・約0.7秒）で比べる（サーバー代を抑える）
          { top: topPercentOf(ghostsBetter(career, 0, GHOST_TRIALS_EXTRA), GHOST_TRIALS_EXTRA), trials: GHOST_TRIALS_EXTRA, kind: 'ghost' };
  await ctx.db.run('UPDATE kamo_run SET top_percent = ?, trials = ?, rank_kind = ? WHERE id = ?', rank.top, rank.trials, rank.kind, row.id);
  // pt: 賞金と、今日の卵なら珍しさ pt（記録ごとに1回だけ。D103）
  await credit(ctx, who.playerId, 'run', String(row.id), Number(row.prize) + (row.egg_no === 0 ? rarityPoints(rank.top) : 0), row.name);
  return { ...row, top_percent: rank.top, trials: rank.trials, rank_kind: rank.kind };
}

/** 走ったレースを残す: ゴースト（ほかの人の相手）・留守のあいだの成績と宿敵・図鑑（一緒に走った見た目）。シーズンは1戦ごと、おかわりは引退のときに呼ぶ。 */
export async function recordRaces(
  ctx: GameCtx,
  who: Who,
  date: string,
  ghosts: readonly GhostOut[],
  faced: readonly Faced[],
  looks: readonly number[],
  createdAt: string,
): Promise<void> {
  const input = { date };
  // 自動マッチング: 走ったカモを、ほかの人の相手として残す（持ち主の呼び名はプレイヤーの番号から作る）
  const nick = ownerNickname(who.playerId);
  await ctx.db.batch(
    ghosts.map((g) => ({
      sql: 'INSERT INTO kamo_ghost (date, stage, owner_player_id, rival, created_at) VALUES (?, ?, ?, ?, ?)',
      params: [input.date, g.stage, who.playerId, JSON.stringify({ ...g.rival, owner: nick }), createdAt],
    })),
  );
  // 留守のあいだの成績と、人どうしの勝ち負け（ゴーストの持ち主ごと）
  if (faced.length) {
    const owners = new Map<number, string>();
    for (const f of faced) {
      const g = await ctx.db.get<{ owner_player_id: string; rival: string }>('SELECT owner_player_id, rival FROM kamo_ghost WHERE id = ?', f.gid);
      if (g) owners.set(f.gid, g.owner_player_id);
      const ownerId = owners.get(f.gid);
      if (!ownerId || ownerId === who.playerId) continue;
      const gname = g ? (JSON.parse(g.rival) as { name: string }).name : '';
      const won = f.myPlace < f.ghostPlace;
      await ctx.db.batch([
        {
          sql: 'INSERT INTO kamo_ghost_log (owner_player_id, date, ghost_name, place, racer_player_id, racer_place, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          params: [ownerId, input.date, gname, f.ghostPlace, who.playerId, f.myPlace, createdAt],
        },
        {
          sql: 'INSERT INTO kamo_versus (player_id, other_id, wins, losses, last_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (player_id, other_id) DO UPDATE SET wins = wins + excluded.wins, losses = losses + excluded.losses, last_at = excluded.last_at',
          params: [who.playerId, ownerId, won ? 1 : 0, won ? 0 : 1, createdAt],
        },
        {
          sql: 'INSERT INTO kamo_versus (player_id, other_id, wins, losses, last_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (player_id, other_id) DO UPDATE SET wins = wins + excluded.wins, losses = losses + excluded.losses, last_at = excluded.last_at',
          params: [ownerId, who.playerId, won ? 0 : 1, won ? 1 : 0, createdAt],
        },
      ]);
    }
  }
  // 図鑑: 一緒に走ったカモ（自分も含む）
  await ctx.db.batch(looks.map((l) => ({ sql: 'INSERT OR IGNORE INTO kamo_seen (player_id, look) VALUES (?, ?)', params: [who.playerId, l] })));
}

/** 同じ回線のまとまりから、順位と予想の人数に数える人数（家族で遊ぶ分は数える）。 */
export const PER_NETWORK = 3;
/** 同じ回線のまとまりから、1日に受け付ける引退の記録の数（荒らしで DB がふくらまないように）。 */
export const RUNS_PER_NETWORK_PER_DAY = 200;

/**
 * ゴーストの数（本物が30人に届くまでの日だけ計算する）。D129: 重賞8羽・G1 10羽と（当時の）カーブで1羽あたり約5.8ミリ秒になり、
 * 1,500羽では8秒をこえて画面の待ち時間（10秒）に届きかけたので、500羽（約3秒、順位の刻みは0.2%）にした。画面の手元の比べも同じ数。
 */
export const GHOST_TRIALS = 500;
/** おかわりの卵のゴーストの数。 */
export const GHOST_TRIALS_EXTRA = 300;

/** 本物のプレイヤーだけで順位を出せる人数（これより少ないうちは、画面がゴーストで補う。AGENTS.md の「30人で最低ライン」）。 */
export const MIN_REAL_FOR_RANK = 30;

export interface Rank {
  /** その日の今日の卵（1つ目）を引退まで育てた人数。 */
  total: number;
  /** 自分より点の高かった人数。 */
  better: number;
  /** 上位〇%（total が MIN_REAL_FOR_RANK 未満なら null。画面がゴーストで補う）。 */
  topPercent: number | null;
}

/** 同じ卵（その日の1つ目の卵）を育てた全員の中での順位。おかわりの卵は順位に入らない（null）。 */
export async function rankOf(ctx: GameCtx, row: Pick<RunRow, 'id' | 'date' | 'egg_no' | 'score'>): Promise<Rank | null> {
  if (row.egg_no !== 0) return null;
  // 同じ回線のまとまりからは、先に来た PER_NETWORK 人までを数える（クッキーを消して低い点を足し、自分の順位を上げるずるを防ぐ）
  const r = await ctx.db.get<{ total: number; better: number; mine: number }>(
    `WITH c AS (SELECT id, score, ROW_NUMBER() OVER (PARTITION BY network_key ORDER BY id) AS rn FROM kamo_run WHERE date = ? AND egg_no = 0)
     SELECT COUNT(*) AS total, SUM(CASE WHEN score > ? THEN 1 ELSE 0 END) AS better, SUM(CASE WHEN id = ? THEN 1 ELSE 0 END) AS mine FROM c WHERE rn <= ?`,
    row.date,
    row.score,
    row.id,
    PER_NETWORK,
  );
  // 自分が数の外でも、自分は人数に入れる
  const total = Number(r?.total ?? 0) + (Number(r?.mine ?? 0) ? 0 : 1);
  const better = Number(r?.better ?? 0);
  // 自分を除いた人数と比べる（topPercentOf は「自分を足した人数」で割る）
  return { total, better, topPercent: total >= MIN_REAL_FOR_RANK ? topPercentOf(better, total - 1) : null };
}

/** 引退カードの絵に渡す中身（サーバーで OGP 画像を描くとき）。 */
export function cardDataOf(
  run: PublicRun,
  lookName: string,
): {
  name: string;
  look: number;
  lookName: string;
  dayLabel: string;
  head: string;
  tone: 'win' | 'good' | 'bad';
  races: { stage: Stage; place: number }[];
  topPercent: number;
  trials: number;
  title: string;
  readHits: number;
  readOf: number;
  losers: null;
  waza: string[];
  kuse: string[];
  nohint: boolean;
  en: boolean;
  frame?: string;
  stage?: string;
  tag: string | null;
} {
  const races = JSON.parse(run.strip) as { stage: Stage; place: number; title?: number }[];
  const last = races[races.length - 1];
  const tone = run.end_reason === 'mishori' ? 'bad' : run.end_reason === 'kanso' && last?.place === 1 ? 'win' : 'good';
  const top = run.top_percent ?? 100;
  const en = run.lang === 'en';
  const m = Number(run.date.slice(DATE_MONTH_START, DATE_MONTH_END));
  const day = Number(run.date.slice(DATE_DAY_START, ISO_DATE_LEN));
  const tx = (s: string) => (en ? toEnglish(s) : s);
  const gen = run.gen ?? 1;
  return {
    name: run.name,
    look: run.look,
    en,
    lookName: en
      ? lookName
          .split('・')
          .filter(Boolean)
          .map((x) => EN[x] ?? x)
          .join(', ')
      : lookName,
    // 今週の卵は「〇月〇日の週」（D106。date は週の月曜）
    // 今日の卵（D147）は「11月16日」、おかわりは「11月16日のおかわり」
    dayLabel: en
      ? `${MONTHS_EN[m - 1]} ${day}${run.egg_no ? ' extra egg' : ''}${gen >= 2 ? ` · Gen ${gen}` : ''}`
      : `${m}月${day}日${run.egg_no ? 'のおかわり' : ''}${gen >= 2 ? `・${gen}代目` : ''}`,
    tag: (() => {
      const t = careerTag(races, run.end_reason as Career['endReason']);
      return t && en ? toEnglish(t) : t;
    })(),
    head: tx(run.head),
    tone,
    races,
    topPercent: top,
    trials: run.trials ?? GHOST_TRIALS,
    title: tx(rarityTitle(top)),
    readHits: run.read_hits,
    readOf: 3,
    losers: null,
    waza: (JSON.parse(run.waza ?? '[]') as (Waza | `kuse:${Kuse}`)[]).filter((w): w is Waza => w in WAZA_NAME).map((w) => tx(WAZA_NAME[w])),
    kuse: (JSON.parse(run.waza ?? '[]') as string[])
      .filter((w) => w.startsWith('kuse:'))
      .map((w) => w.slice('kuse:'.length) as Kuse)
      .filter((k) => k in KUSE_NAME)
      .map((k) => tx(KUSE_NAME[k])),
    nohint: run.nohint === 1,
    ...decoOf(run.deco),
  };
}

/** 記録の飾り（JSON）から、カードの枠と背景。知らない名前は捨てる。 */
function decoOf(raw: string | null): { frame?: string; stage?: string } {
  if (!raw) return {};
  try {
    const d = JSON.parse(raw) as { frame?: unknown; stage?: unknown };
    return {
      ...(typeof d.frame === 'string' && d.frame in FRAME_COLORS ? { frame: d.frame } : {}),
      ...(typeof d.stage === 'string' && d.stage in STAGE_STYLES ? { stage: d.stage } : {}),
    };
  } catch {
    return {};
  }
}

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 外に出してよい記録（プレイヤーの番号・回線の符号・手順は出さない）。 */
export type PublicRun = Omit<RunRow, 'player_id' | 'network_key' | 'turns' | 'best' | 'weather' | 'duck'>;

/** 外に出さない項目の名前（PublicRun で Omit したもの）。 */
const HIDDEN_RUN_KEYS: ReadonlySet<string> = new Set(['player_id', 'network_key', 'turns', 'best', 'weather', 'duck']);

/** 記録の行から、外に出さない項目（プレイヤーの番号・回線の符号・手順・生まれつきの得意など）を外す。 */
export function publicRun(row: RunRow): PublicRun {
  // 生まれつきの得意（答え）は公開しない（引退カードの「答えは載らない」。D128）
  return Object.fromEntries(Object.entries(row).filter(([k]) => !HIDDEN_RUN_KEYS.has(k))) as PublicRun;
}

/** 記録を1件読む（シェアの着地ページ・OGP 用）。 */
export async function getRun(ctx: GameCtx, id: number): Promise<PublicRun | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const row = await ctx.db.get<RunRow>('SELECT * FROM kamo_run WHERE id = ?', id);
  return row ? publicRun(row) : null;
}

// ---------------------------------------------------------------- 今夜の予想レース（R5）

/** 今夜の予想レースの締切（日本時間の21時。AGENTS.md「締切は夜の決まった時刻にそろえる」）。 */
export const FINAL_CLOSE_HOUR_JST = 21;

/** 今夜の予想レース（みんなのカモの夜）の枠の数（予想の枠は1〜6）。 */
export const FINAL_LANES = 6;

/** その日の決勝の締切の時刻（ミリ秒）。 */
export function finalCloseAt(date: string): number {
  return Date.parse(`${date}T${String(FINAL_CLOSE_HOUR_JST).padStart(2, '0')}:00:00+09:00`);
}

/**
 * 決勝のレースの種。締切までは秘密（秘密の塩から作る）。締切のあとに公開し、全員が同じレースを再生する。
 * 出走表は日付で決まって公開だが、種がないと結果は計算できない（賭ける前に結果を知るずるを防ぐ）。
 */
export async function finalSeed(salt: string, date: string): Promise<number> {
  return parseInt((await sha256Hex(`final:${salt}:${date}`)).slice(0, SEED_HEX_LEN), HEX_RADIX);
}

export interface FinalView {
  date: string;
  closeAt: string;
  closed: boolean;
  /** 枠ごとの予想した人数（本物）。 */
  counts: number[];
  /** 倍率（パリミュチュエル。各枠に呼び水 FINAL_SEED を置く）。 */
  odds: number[];
  /** 自分の予想（なければ null）。 */
  mine: number | null;
  /** 締切のあとだけ: レースの種と、1着の枠。 */
  seed: number | null;
  winnerLane: number | null;
  /** 締切のあとだけ: 1〜3着の枠（2連単・ワイドの答え合わせ。D162）。 */
  top3?: number[] | null;
}

/** 今夜の予想レースの様子（締切の前は人数と倍率まで、締切のあとは種と結果も）。 */
export async function getFinal(ctx: GameCtx, salt: string, playerId: string | null, date: string): Promise<FinalView> {
  const { field, option } = dailyFinal(date);
  // 同じ回線のまとまりからは、先に予想した PER_NETWORK 人までを数える
  const rows = await ctx.db.all<{ lane: number; n: number }>(
    'WITH c AS (SELECT lane, ROW_NUMBER() OVER (PARTITION BY network_key ORDER BY created_at, player_id) AS rn FROM kamo_bet WHERE date = ?) SELECT lane, COUNT(*) AS n FROM c WHERE rn <= ? GROUP BY lane',
    date,
    PER_NETWORK,
  );
  const counts = field.map((e) => Number(rows.find((r) => r.lane === e.lane)?.n ?? 0));
  const mineRow = playerId ? await ctx.db.get<{ lane: number }>('SELECT lane FROM kamo_bet WHERE player_id = ? AND date = ?', playerId, date) : undefined;
  const close = finalCloseAt(date);
  const closed = ctx.now() >= close;
  let seed: number | null = null;
  let winnerLane: number | null = null;
  let top3: number[] | null = null;
  if (closed) {
    seed = await finalSeed(salt, date);
    const res = simulateRace(field, seed, option.course, option.weather);
    winnerLane = field[res.order[0]!]!.lane;
    top3 = res.order.slice(0, PODIUM_PLACES).map((i) => field[i]!.lane);
  }
  return {
    date,
    closeAt: new Date(close).toISOString(),
    closed,
    counts,
    odds: parimutuelOdds(counts.map((n) => n * 100)),
    mine: mineRow?.lane ?? null,
    seed,
    winnerLane,
    top3,
  };
}

/** 今夜の予想レースに予想する（締切まで、1人1つ。出し直すと置きかわる）。 */
export async function placeFinalBet(ctx: GameCtx, who: Who, raw: unknown, maxLane = FINAL_LANES): Promise<void> {
  if (!raw || typeof raw !== 'object') throw new GameError('送られた中身が読めません');
  const { date, lane } = raw as { date?: unknown; lane?: unknown };
  if (typeof date !== 'string' || date !== jstDate(ctx.now())) throw new GameError('今夜の予想レースにだけ予想できます');
  if (ctx.now() >= finalCloseAt(date)) throw new GameError('今夜の予想レースは締め切りました');
  if (!Number.isInteger(lane) || (lane as number) < 1 || (lane as number) > maxLane) throw new GameError('枠の番号が読めません');
  await ctx.db.run(
    `INSERT INTO kamo_bet (player_id, date, lane, network_key, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (player_id, date) DO UPDATE SET lane = excluded.lane, created_at = excluded.created_at`,
    who.playerId,
    date,
    lane as number,
    who.networkKey,
    new Date(ctx.now()).toISOString(),
  );
}

// ---------------------------------------------------------------- 図鑑・連続日数・引き継ぎ（R6）

/** 図鑑（src/core/duckalbum.ts の Album と同じ形）。画面は端末の図鑑とあわせる。 */
export async function getAlbum(ctx: GameCtx, playerId: string): Promise<Album> {
  const runs = await ctx.db.all<RunRow>('SELECT * FROM kamo_run WHERE player_id = ? ORDER BY id', playerId);
  const seen = await ctx.db.all<{ look: number }>('SELECT look FROM kamo_seen WHERE player_id = ? ORDER BY look', playerId);
  return {
    days: [
      ...new Set([
        ...runs.filter((r) => r.egg_no > 0).map((r) => r.date),
        ...(await ctx.db.all<{ date: string }>('SELECT date FROM kamo_day WHERE player_id = ?', playerId)).map((d) => d.date),
      ]),
    ].sort(),
    raised: runs.map((r) => ({
      id: r.id,
      date: r.date,
      eggNo: r.egg_no,
      look: r.look,
      name: r.name,
      head: r.head,
      topPercent: r.top_percent ?? 100,
      title: rarityTitle(r.top_percent ?? 100),
      strip: (JSON.parse(r.strip) as { place: number }[]).map((x) => x.place).join('-'),
    })),
    seen: seen.map((x) => x.look),
  };
}

/** 引き継ぎコードの文字（見まちがえやすい 0 O 1 I L を除く）。 */
const CODE_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** 引き継ぎコードを出す（24時間有効・1回だけ）。前に出したコードは消す。 */
export async function issueTransfer(ctx: GameCtx, playerId: string): Promise<{ code: string; expiresAt: string }> {
  const b = new Uint8Array(TRANSFER_CODE_LEN);
  crypto.getRandomValues(b);
  const code = [...b].map((x) => CODE_CHARS[x % CODE_CHARS.length]).join('');
  const expiresAt = new Date(ctx.now() + TRANSFER_VALID_MS).toISOString();
  await ctx.db.batch([
    { sql: 'DELETE FROM kamo_transfer WHERE player_id = ? OR expires_at < ?', params: [playerId, new Date(ctx.now()).toISOString()] },
    { sql: 'INSERT INTO kamo_transfer (code, player_id, expires_at) VALUES (?, ?, ?)', params: [code, playerId, expiresAt] },
  ]);
  return { code, expiresAt };
}

/** 引き継ぎコードを使う。正しければ、そのプレイヤーの番号を返す（コードは消える）。 */
export async function redeemTransfer(ctx: GameCtx, raw: unknown): Promise<string> {
  const code = typeof raw === 'string' ? raw.toUpperCase().replace(/[^0-9A-Z]/g, '') : '';
  if (code.length !== TRANSFER_CODE_LEN) throw new GameError('コードは8文字です');
  const row = await ctx.db.get<{ player_id: string; expires_at: string }>('SELECT player_id, expires_at FROM kamo_transfer WHERE code = ?', code);
  if (!row || row.expires_at < new Date(ctx.now()).toISOString()) throw new GameError('コードが見つからないか、期限が切れています');
  await ctx.db.run('DELETE FROM kamo_transfer WHERE code = ?', code);
  return row.player_id;
}

// ---------------------------------------------------------------- 自動マッチング（D078）

/** 1レースの相手の数（自分のほかの枠。重賞は8羽、G1 は10羽。D126）。 */
const rivalsFor = (stage: Stage): number => FIELD_SIZE[stage === 'retired' ? 'kessho' : stage] - 1;
const STAGES_FOR_MATCH: Stage[] = ['maiden', 'yosen', 'junkessho', 'g2', 'kessho'];

/**
 * 1レースの相手を決める。同じ段を走ったほかの人のカモを、今日の分から優先して最大5羽。足りない枠は画面とサーバーの両方で CPU が埋める。
 * 同じプレイヤー・同じ卵・同じレースには、一度決めた相手をそのまま返す（引き直して弱い相手を探せないように）。
 */
export async function createMatch(ctx: GameCtx, who: Who, raw: unknown): Promise<{ id: number; rivals: Rival[] }> {
  if (!raw || typeof raw !== 'object') throw new GameError('送られた中身が読めません');
  const { date, eggNo, raceNo, stage } = raw as { date?: unknown; eggNo?: unknown; raceNo?: unknown; stage?: unknown };
  if (typeof date !== 'string' || !acceptableDates(ctx.now()).includes(date)) throw new GameError('この日の卵は、もう受け付けていません');
  if (!Number.isInteger(eggNo) || (eggNo as number) < 0 || (eggNo as number) > MAX_EGG_NO) throw new GameError('卵の番号が読めません');
  if (!Number.isInteger(raceNo) || (raceNo as number) < 0 || (raceNo as number) >= MAX_TURNS) throw new GameError('レースの番号が読めません');
  if (!STAGES_FOR_MATCH.includes(stage as Stage)) throw new GameError('段が読めません');
  const find = () =>
    ctx.db.get<{ id: number; rivals: string }>(
      'SELECT id, rivals FROM kamo_match WHERE player_id = ? AND date = ? AND egg_no = ? AND race_no = ?',
      who.playerId,
      date,
      eggNo as number,
      raceNo as number,
    );
  const before = await find();
  if (before) return { id: before.id, rivals: JSON.parse(before.rivals) as Rival[] };
  // 候補: 同じ段・自分以外・ここ3日と今週。今日（今週）の分を先に、新しい順
  // ここ3日か今週（シーズンのゴーストは週の月曜の日付で残る）の、早いほうから
  const since = jstDate(Date.parse(date + 'T12:00:00+09:00') - GHOST_RECENT_DAYS * DAY_MS);
  const pool = await ctx.db.all<{ id: number; owner_player_id: string; rival: string }>(
    'SELECT id, owner_player_id, rival FROM kamo_ghost WHERE stage = ? AND owner_player_id != ? AND date >= ? ORDER BY (date = ?) DESC, id DESC LIMIT 60',
    stage as string,
    who.playerId,
    since,
    date,
  );
  // 同じクラスのカモが足りなければ、1つ下のクラスのカモ（代わりのカモ）と、先週の同じクラスのカモも候補に（D116。G1 は人が少ないので）
  const primary = new Set(pool.map((g) => g.id));
  if (new Set(pool.map((g) => g.owner_player_id)).size < rivalsFor(stage as Stage)) {
    const lower = ({ yosen: 'maiden', junkessho: 'yosen', kessho: 'junkessho' } as Partial<Record<Stage, Stage>>)[stage as Stage];
    const older = jstDate(Date.parse(date + 'T12:00:00+09:00') - GHOST_OLDER_DAYS * DAY_MS);
    pool.push(
      ...(await ctx.db.all<{ id: number; owner_player_id: string; rival: string }>(
        'SELECT id, owner_player_id, rival FROM kamo_ghost WHERE stage = ? AND owner_player_id != ? AND date >= ? AND date < ? ORDER BY id DESC LIMIT 30',
        stage as string,
        who.playerId,
        older,
        since,
      )),
    );
    if (lower)
      pool.push(
        ...(await ctx.db.all<{ id: number; owner_player_id: string; rival: string }>(
          'SELECT id, owner_player_id, rival FROM kamo_ghost WHERE stage = ? AND owner_player_id != ? AND date >= ? ORDER BY id DESC LIMIT 30',
          lower,
          who.playerId,
          since,
        )),
      );
  }
  // 同じ人のカモは1羽まで。候補の中からでたらめに選ぶ（同じクラスの今週の分を先に入れてある）
  const seen = new Set<string>();
  const distinct = pool.filter((g) => {
    if (seen.has(g.owner_player_id)) return false;
    seen.add(g.owner_player_id);
    return true;
  });
  // 同じクラスの今週のカモを先に（その中はでたらめ）、足りない分を代わりのカモで（その中もでたらめ）
  const shuffle = <T>(xs: T[]): T[] => {
    for (let i = xs.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [xs[i], xs[j]] = [xs[j]!, xs[i]!];
    }
    return xs;
  };
  const ordered = [...shuffle(distinct.filter((g) => primary.has(g.id))), ...shuffle(distinct.filter((g) => !primary.has(g.id)))];
  distinct.splice(0, distinct.length, ...ordered);
  // 仲間（同じリーグの人）のカモが同じ段にいれば、2羽まで先に入れる
  const mates = new Set(await leagueMates(ctx, who.playerId));
  if (mates.size) {
    const friendly = await ctx.db.all<{ id: number; owner_player_id: string; rival: string }>(
      'SELECT id, owner_player_id, rival FROM kamo_ghost WHERE stage = ? AND owner_player_id != ? AND date >= ? ORDER BY (date = ?) DESC, id DESC LIMIT 60',
      stage as string,
      who.playerId,
      since,
      date,
    );
    const picked: typeof friendly = [];
    for (const g of friendly) {
      if (picked.length >= 2) break;
      if (mates.has(g.owner_player_id) && !picked.some((x) => x.owner_player_id === g.owner_player_id)) picked.push(g);
    }
    for (const g of picked.reverse()) {
      const at = distinct.findIndex((x) => x.owner_player_id === g.owner_player_id);
      if (at >= 0) distinct.splice(at, 1);
      distinct.unshift(g);
    }
  }
  // 宿敵（いちばん負けている人）のカモが同じ段にいれば、先に入れる
  const nem = await nemesisOf(ctx, who.playerId);
  if (nem) {
    const ng = await ctx.db.get<{ id: number; owner_player_id: string; rival: string }>(
      'SELECT id, owner_player_id, rival FROM kamo_ghost WHERE stage = ? AND owner_player_id = ? AND date >= ? ORDER BY id DESC LIMIT 1',
      stage as string,
      nem.otherId,
      since,
    );
    if (ng) {
      const at = distinct.findIndex((g) => g.owner_player_id === ng.owner_player_id);
      if (at >= 0) distinct.splice(at, 1);
      distinct.unshift(ng);
    }
  }
  const rivals = distinct.slice(0, rivalsFor(stage as Stage)).map((g) => ({
    ...(JSON.parse(g.rival) as Rival),
    gid: g.id,
    ...(nem?.otherId === g.owner_player_id ? { nemesis: true } : {}),
    ...(mates.has(g.owner_player_id) ? { mate: true } : {}),
  }));
  await ctx.db.run(
    'INSERT OR IGNORE INTO kamo_match (player_id, date, egg_no, race_no, stage, rivals, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    who.playerId,
    date,
    eggNo as number,
    raceNo as number,
    stage as string,
    JSON.stringify(rivals),
    new Date(ctx.now()).toISOString(),
  );
  const row = await find();
  if (!row) throw new GameError('相手を決められませんでした', HTTP.serverError);
  return { id: row.id, rivals: JSON.parse(row.rivals) as Rival[] };
}

// ---------------------------------------------------------------- 殿堂（D081）

export interface HallEntry {
  name: string;
  look: number;
  head: string;
  owner: string;
  topPercent: number | null;
}

/** 先週の殿堂: 先週のシーズン（週の月曜の日付）で、点のいちばん高かったカモ3羽（同じ点なら先に引退したほう）。 */
export async function getHall(ctx: GameCtx): Promise<{ date: string; entries: HallEntry[] }> {
  // 先週のシーズン（月曜の日付）の上位3羽（D106）
  // 今日の卵（D147）: 前の日のカモの上位3羽
  const date = jstDate(ctx.now() - DAY_MS);
  const rows = await ctx.db.all<RunRow>('SELECT * FROM kamo_run WHERE date = ? AND egg_no = 0 ORDER BY score DESC, id ASC LIMIT 3', date);
  return { date, entries: rows.map((r) => ({ name: r.name, look: r.look, head: r.head, owner: ownerNickname(r.player_id), topPercent: r.top_percent })) };
}

// ---------------------------------------------------------------- 留守のあいだの成績・宿敵（D082）

/** 宿敵: いちばん負けている人（2敗以上で、負けが勝ちより多い人。同じなら最近の人）。 */
export async function nemesisOf(ctx: GameCtx, playerId: string): Promise<{ otherId: string; nick: string; wins: number; losses: number } | null> {
  const r = await ctx.db.get<{ other_id: string; wins: number; losses: number }>(
    'SELECT other_id, wins, losses FROM kamo_versus WHERE player_id = ? AND losses >= 2 AND losses > wins ORDER BY losses DESC, last_at DESC LIMIT 1',
    playerId,
  );
  return r ? { otherId: r.other_id, nick: ownerNickname(r.other_id), wins: Number(r.wins), losses: Number(r.losses) } : null;
}

export interface News {
  /** この番号より新しい記録まで見た（画面は次から since にこれを渡す）。 */
  lastId: number;
  races: number;
  wins: number;
  podium: number;
  recent: { ghostName: string; place: number; racer: string; racerPlace: number }[];
  nemesis: { nick: string; wins: number; losses: number } | null;
}

/** 留守のあいだに、あなたのカモがほかの人のレースで走った成績（since より新しい分）と、宿敵。 */
export async function getNews(ctx: GameCtx, playerId: string, since: number): Promise<News> {
  const rows = await ctx.db.all<{ id: number; ghost_name: string; place: number; racer_player_id: string; racer_place: number }>(
    'SELECT id, ghost_name, place, racer_player_id, racer_place FROM kamo_ghost_log WHERE owner_player_id = ? AND id > ? ORDER BY id DESC LIMIT 200',
    playerId,
    since,
  );
  const nem = await nemesisOf(ctx, playerId);
  return {
    lastId: rows.length ? rows[0]!.id : since,
    races: rows.length,
    wins: rows.filter((r) => r.place === 1).length,
    podium: rows.filter((r) => r.place <= PODIUM_PLACES).length,
    recent: rows
      .slice(0, NEWS_RECENT_MAX)
      .map((r) => ({ ghostName: r.ghost_name, place: r.place, racer: ownerNickname(r.racer_player_id), racerPlace: r.racer_place })),
    nemesis: nem ? { nick: nem.nick, wins: nem.wins, losses: nem.losses } : null,
  };
}

// ---------------------------------------------------------------- 仲間内リーグ（D084）

/** 1つのリーグの人数の上限と、1人が入れるリーグの数の上限。 */
/** リーグの人数（配信者のリスナーが入れるよう、200人まで）。 */
const LEAGUE_MAX_MEMBERS = 200;
const LEAGUES_PER_PLAYER = 5;

export interface LeagueRow {
  nick: string;
  /** 選んでいる称号（D165）。 */
  title?: string;
  duck: string | null;
  head: string | null;
  topPercent: number | null;
  me: boolean;
}

export interface LeagueView {
  code: string;
  name: string;
  members: number;
  /** 今日の卵（1つ目）の、仲間の中の順位（点の高い順。まだの人は後ろ）。 */
  rows: LeagueRow[];
}

/** リーグの合言葉（6文字）をでたらめに作る。読み違えやすい 0・1・I・L・O は使わない。 */
function newCode(): string {
  const b = new Uint8Array(SHORT_CODE_LEN);
  crypto.getRandomValues(b);
  return [...b].map((x) => CODE_CHARS[x % CODE_CHARS.length]).join('');
}

/** リーグを作る（作った人が最初の仲間）。名前はカモの名前と同じ決まり（かな・漢字8文字まで）。 */
export async function createLeague(ctx: GameCtx, playerId: string, raw: unknown): Promise<{ code: string }> {
  const name = checkDuckName(textOf((raw as { name?: unknown } | null)?.name ?? 'なかま'), ctx.words.ng, missingChars);
  if (!name.ok) throw new GameError(name.reason);
  const mine = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_league_member WHERE player_id = ?', playerId);
  if (Number(mine?.n ?? 0) >= LEAGUES_PER_PLAYER) throw new GameError('入れるリーグは5つまでです');
  const code = newCode();
  const at = new Date(ctx.now()).toISOString();
  await ctx.db.batch([
    { sql: 'INSERT INTO kamo_league (code, name, owner_player_id, created_at) VALUES (?, ?, ?, ?)', params: [code, name.name, playerId, at] },
    { sql: 'INSERT INTO kamo_league_member (code, player_id, joined_at) VALUES (?, ?, ?)', params: [code, playerId, at] },
  ]);
  return { code };
}

/** リーグに入る（招待リンクのコードで）。 */
export async function joinLeague(ctx: GameCtx, playerId: string, raw: string): Promise<{ code: string; name: string }> {
  const code = raw.toUpperCase().replace(/[^0-9A-Z]/g, '');
  const lg = await ctx.db.get<{ code: string; name: string }>('SELECT code, name FROM kamo_league WHERE code = ?', code);
  if (!lg) throw new GameError('そのリーグは見つかりません', HTTP.notFound);
  const already = await ctx.db.get<{ code: string }>('SELECT code FROM kamo_league_member WHERE code = ? AND player_id = ?', code, playerId);
  if (already) return lg;
  const n = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_league_member WHERE code = ?', code);
  if (Number(n?.n ?? 0) >= LEAGUE_MAX_MEMBERS) throw new GameError(`このリーグは満員です（${LEAGUE_MAX_MEMBERS}人まで）`);
  const mine = await ctx.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM kamo_league_member WHERE player_id = ?', playerId);
  if (Number(mine?.n ?? 0) >= LEAGUES_PER_PLAYER) throw new GameError('入れるリーグは5つまでです');
  await ctx.db.run('INSERT OR IGNORE INTO kamo_league_member (code, player_id, joined_at) VALUES (?, ?, ?)', code, playerId, new Date(ctx.now()).toISOString());
  return lg;
}

/** リーグでの自分の呼び名を変える（空にすると、自動の呼び名に戻す）。 */
export async function setLeagueNick(ctx: GameCtx, playerId: string, rawCode: string, raw: unknown): Promise<{ nick: string }> {
  const code = rawCode.toUpperCase().replace(/[^0-9A-Z]/g, '');
  const me = await ctx.db.get<{ code: string }>('SELECT code FROM kamo_league_member WHERE code = ? AND player_id = ?', code, playerId);
  if (!me) throw new GameError('そのリーグに入っていません', HTTP.notFound);
  const text = raw && typeof raw === 'object' ? textOf((raw as { nick?: unknown }).nick ?? '') : '';
  if (!text.trim()) {
    await ctx.db.run('UPDATE kamo_league_member SET nick = NULL WHERE code = ? AND player_id = ?', code, playerId);
    return { nick: ownerNickname(playerId) };
  }
  const chk = checkNick(text, ctx.words.ng);
  if (!chk.ok) throw new GameError(chk.reason);
  await ctx.db.run('UPDATE kamo_league_member SET nick = ? WHERE code = ? AND player_id = ?', chk.name, code, playerId);
  return { nick: chk.name };
}

/** 自分のリーグと、それぞれの今日の順位。 */
export async function myLeagues(ctx: GameCtx, playerId: string, date: string): Promise<LeagueView[]> {
  const leagues = await ctx.db.all<{ code: string; name: string }>(
    'SELECT l.code, l.name FROM kamo_league l JOIN kamo_league_member m ON m.code = l.code WHERE m.player_id = ? ORDER BY m.joined_at',
    playerId,
  );
  const out: LeagueView[] = [];
  for (const lg of leagues) {
    const members = await ctx.db.all<{ player_id: string; nick: string | null }>('SELECT player_id, nick FROM kamo_league_member WHERE code = ?', lg.code);
    const nickOf = new Map(members.map((m) => [m.player_id, m.nick ?? ownerNickname(m.player_id)]));
    // 今週のシーズン（1戦ごとに残る）の、仲間の中の順位。終わった人は引退の記録の上位%も出す（D106）
    const week = date;
    const runs = await ctx.db.all<{ player_id: string; name: string; stage: string; races: number; score: number; top_percent: number | null }>(
      `SELECT s.player_id, s.name, s.stage, s.races, s.score, r.top_percent FROM kamo_season s JOIN kamo_league_member m ON m.player_id = s.player_id
       LEFT JOIN kamo_run r ON r.player_id = s.player_id AND r.date = s.week AND r.egg_no = 0
       WHERE m.code = ? AND s.week = ? ORDER BY s.score DESC`,
      lg.code,
      week,
    );
    const played = new Set(runs.map((r) => r.player_id));
    const titles = await titleNames(
      ctx,
      members.map((x) => x.player_id),
    );
    const withTitle = (pid: string) => (titles.has(pid) ? { title: titles.get(pid)! } : {});
    out.push({
      code: lg.code,
      name: lg.name,
      members: members.length,
      rows: [
        ...runs.map((r) => ({
          nick: nickOf.get(r.player_id) ?? ownerNickname(r.player_id),
          ...withTitle(r.player_id),
          duck: r.name,
          head: `${seasonLabel(r.stage, Number(r.score))}・${r.races}戦`,
          topPercent: r.top_percent,
          me: r.player_id === playerId,
        })),
        ...members
          .filter((m) => !played.has(m.player_id))
          .map((m) => ({
            nick: nickOf.get(m.player_id) ?? ownerNickname(m.player_id),
            ...withTitle(m.player_id),
            duck: null,
            head: null,
            topPercent: null,
            me: m.player_id === playerId,
          })),
      ],
    });
  }
  return out;
}

/** 仲間（同じリーグの人）の番号。 */
async function leagueMates(ctx: GameCtx, playerId: string): Promise<string[]> {
  const rows = await ctx.db.all<{ player_id: string }>(
    'SELECT DISTINCT b.player_id FROM kamo_league_member a JOIN kamo_league_member b ON a.code = b.code WHERE a.player_id = ? AND b.player_id != ?',
    playerId,
    playerId,
  );
  return rows.map((r) => r.player_id);
}
