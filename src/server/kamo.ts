/**
 * KAMO CUP のサーバー側。画面から届いた手順（TurnChoice の列）を、同じ鍵と種で再現して結果を決め、保存する（D068）。
 * 鍵はサーバーがプレイヤーごとに決める（画面が好きな鍵を選んで、やさしい相手を探せないように）。
 */
import { FIRST_EGG_RANK_FROM, countsForRank, prizePt, type RaceRecord } from '../core/duckrace.ts';
import {
  LAST_RACE_TITLE,
  careerRecord,
  careerScore,
  recordParts,
  closeSeason,
  dailyFinal,
  poolRank,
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
  type Entrant,
  type Weather,
  bestSection,
  courseById,
  genOf,
  sexOf,
  type Lineage,
  type Parent,
  type Section,
  type Sex,
} from '../core/duckrace.ts';
import { MAIN_TITLE } from '../core/duckcup.ts';
import { STARS } from '../core/duckstars.ts';
import { ALL_EGGS_FROM, FIELD_SIZE, bornLook, dressedLook, raceCapOn, raceGapOn, raceTacticOn, rulesFor } from '../core/duckrace.ts';
import { careerTitle } from '../core/ducktitle.ts';
import { careerHead, playTurn, quizHits, validChoice, validQuiz, type TurnChoice, careerTag, type FixedRace } from '../core/duckturn.ts';
import { checkDuckName } from '../core/duckname.ts';
import { FRAME_COLORS, STAGE_STYLES, hatOfDeco } from '../core/duckshop.ts';
import { credit, dressFor, equipOf, prizeCredited } from './kamowallet.ts';
import { EN } from '../web/duck/strings-en.ts';
import { toEnglish } from '../web/duck/trx.ts';
import { sha256Hex } from '../core/commit.ts';
import type { Album } from '../core/duckalbum.ts';
import { missingChars } from '../pixel/text.ts';
import { GameError, textOf, type GameCtx, type Who } from './ctx.ts';
import { ghostPool } from './kamoghost.ts';
import { roomMates } from './kamoroom.ts';
import { HTTP } from './http.ts';
import { DATE_DAY_START, DATE_MONTH_END, DATE_MONTH_START, DAY_MS, ISO_DATE_LEN, JST_OFFSET_MS } from './time.ts';
import { HEX_RADIX, SEED_HEX_LEN } from './encoding.ts';
import { PODIUM_PLACES } from './numbers.ts';

/** 1羽の手順の数の上限（版1は1日10戦、版2は成長の型で15戦まで＋夜の G1。余裕を見て24。D204）。 */
const MAX_TURNS = 24;
/**
 * 1日に割れる卵の番号の上限（羽。D213 で「いくつでも」にした。1羽は少なくとも数分かかるので、ふつうは届かない。
 * 荒らしで行がふくらまないための、念のための上限）。
 */
export const MAX_EGGS_PER_DAY = 99;
/** プレイヤーが自分で引退させられる決まりの版（D204）。 */
const RETIRE_RULES = 2;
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
  /** ヒントを出さずに育てた（1。D207 でヒントはいつも出すようにしたので、新しい記録はいつも 0）。 */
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

/** 引退の記録の着順の帯（格・着順・レース名の番号・KAMO CUP の戦か。D264）。JSON の文字で残す。 */
export function stripOf(races: readonly Pick<RaceRecord, 'stage' | 'place' | 'title' | 'cup'>[]): string {
  return JSON.stringify(
    races.map((r) => ({
      stage: r.stage,
      place: r.place,
      ...(r.title === undefined ? {} : { title: r.title }),
      ...(r.cup === undefined ? {} : { cup: r.cup }),
    })),
  );
}

/**
 * 共有カードの戦績（D245）。着順の帯にレース名の番号が残っていない前の記録（D245 より前）は、主な勝ちを出さない
 * （G1 の勝ちを KAMO CUP とまちがえないように。未勝利戦だけの勝ちは名前がいらないので出す）。
 */
export function cardRecordOf(races: readonly { stage: Stage; place: number; title?: number }[], en = false): { record: string; mainWin: string | null } {
  const { head, main } = recordParts({ races }, en);
  const titled = races.some((r) => r.stage !== 'maiden' && r.title !== undefined && r.title !== LAST_RACE_TITLE);
  const best = careerRecord({ races }).main;
  return { record: head, mainWin: titled || best?.stage === 'maiden' ? main : null };
}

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
  cups: CupMap = new Map(),
): { career: Career; looks: number[]; ghosts: GhostOut[]; faced: Faced[] } {
  const name = checkDuckName(textOf(input.name ?? ''), ng, missingChars);
  if (!name.ok) throw new GameError(name.reason);
  // 血統（今日の卵だけ。サーバーが記録から決めたもの。D128）
  let c: Career = { ...newCareer(input.date, key, input.eggNo, input.eggNo === 0 ? input.lineage : undefined), name: name.name };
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
    // 毎晩21時の G1（サーバーが走らせた組。D125）。D207 で外したファイナルレースの古い組（未勝利のカモだけ）も、前の日の分を再現できるように読む
    let fixed: FixedRace | undefined;
    if (t.cup !== undefined) {
      fixed = cups.get(t.cup);
      const want = fixed?.title === LAST_RACE_TITLE ? 'maiden' : 'kessho';
      if (!fixed || c.stage !== want) throw new GameError('G1 の組の記録が見つかりません');
    }
    const stage = c.stage;
    const out = playTurn(c, key, choice, false, rivals, fixed);
    // 図鑑には生まれつきの見た目で数える（出走表には持ち主のかぶりものをかぶった番号が入る。D217）
    for (const e of out.prep.field) looks.add(bornLook(e.look));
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
        // そのレースの前の戦績（D240。出走表に出す）
        record: careerRecord(c),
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
  partial = false,
  cups: CupMap = new Map(),
  lineage?: Lineage,
): { career: Career; readHits: number; looks: number[]; ghosts: GhostOut[]; faced: Faced[] } {
  const r = replayTurns(key, { ...input, lineage }, ng, matches, cups);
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
    const course = courseById(r.course);
    if (me < 0 || !course) continue;
    const fixed: FixedRace = {
      field: JSON.parse(r.field) as Entrant[],
      me,
      seed: Number(r.seed),
      course,
      weather: r.weather as Weather,
      // KAMO CUP（SG）の昼の組（D215）は、1組だけの本戦と同じ（組の番号 0）
      ...(r.kind === 'cup' ? { cup: Number(r.heat) } : r.kind === 'sg' ? { cup: 0 } : { title: r.kind === 'last' ? LAST_RACE_TITLE : MAIN_TITLE }),
    };
    map.set(Number(r.id), fixed);
    obj[String(r.id)] = fixed;
  }
  return { map, obj };
}

/** 親にできるカモ（自分が育てた今週の卵で、前の週までに引退したもの。新しい順に20羽）。D128 */
export async function parentCandidates(ctx: GameCtx, playerId: string, week: string): Promise<(Parent & { sex: Sex; date: string; head: string })[]> {
  const rows = await ctx.db.all<{ id: number; name: string; look: number; best: string; weather: string; gen: number; date: string; head: string }>(
    `SELECT id, name, look, best, weather, gen, date, head FROM kamo_run WHERE player_id = ? AND ${COUNTED_EGG_SQL} AND date < ? AND best IS NOT NULL ORDER BY date DESC, id DESC LIMIT 20`,
    playerId,
    ALL_EGGS_FROM,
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
    `SELECT id, player_id, name, look, best, weather, gen, date, head FROM kamo_run WHERE player_id <> ? AND ${COUNTED_EGG_SQL} AND date < ? AND end_reason = 'kanso' AND best IS NOT NULL ORDER BY date DESC, id DESC LIMIT 60`,
    playerId,
    ALL_EGGS_FROM,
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
  const started = await ctx.db.get<{ races: number; egg_no: number }>('SELECT races, egg_no FROM kamo_season WHERE player_id = ? AND week = ?', playerId, week);
  if (started && Number(started.races) > 0) throw new GameError('1戦目を走ったあとは、親を変えられません');
  // 親を受け継ぐのは、その日の1羽目の卵だけ（D213。2羽目からの卵で変えると、1羽目の記録とずれる）
  if (started && Number(started.egg_no) > 0) throw new GameError('親を選べるのは、その日の1羽目の卵だけです');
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
  // 1日に何羽でも（D213）: 卵の番号は、その日の今の卵（シーズンの行の egg_no）と同じものだけ（下で確かめる）
  if (!Number.isInteger(input.eggNo) || input.eggNo < 0 || input.eggNo > MAX_EGGS_PER_DAY) throw new GameError('卵の番号が読めません');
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
  // 今日の卵は、1戦ごとにサーバーに残した手順と同じものだけ（D106）
  const saved = await ctx.db.get<{ turns: string; egg_no: number }>(
    'SELECT turns, egg_no FROM kamo_season WHERE player_id = ? AND week = ?',
    who.playerId,
    input.date,
  );
  if (saved?.turns === undefined || saved.turns !== JSON.stringify(input.turns) || Number(saved.egg_no) !== input.eggNo)
    throw new GameError('シーズンの記録が合いません。開き直してください');
  // 日が終わった今日の卵と、版2でプレイヤーが「引退させる」を押したカモは、走った分で引退にする（D204）
  const partial = input.date < jstDate(ctx.now()) || (input.retire === true && rulesFor(input.date) >= RETIRE_RULES);
  const cups = (await cupsOf(ctx, who.playerId, input.date)).map;
  // 親を受け継ぐのは、その日の1羽目の卵だけ（D213）
  const lineage = input.eggNo === 0 ? await lineageOf(ctx, who.playerId, input.date) : undefined;
  const { career, readHits } = replayRun(key, input, ctx.words.ng, matches, partial, cups, lineage);
  const deco = await equipOf(ctx, who.playerId);
  // レース名の番号（title）も残す（引退カードのひとこと「ファイナルで一発逆転」と、共有カードの「主な勝ち」に使う。D130・D245）
  const strip = stripOf(career.races);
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
    // ヒントなしの印（D207 でヒントはいつも出すようにしたので、いつも 0。古い記録の印はカードに残る）
    0,
    input.lang === 'en' ? 'en' : 'ja',
    Object.keys(deco).length ? JSON.stringify(deco) : null,
    // 血統（D128）: 生まれつきいちばん得意だった区間と得意な天気（親になったとき子に受け継ぐ）・代・親
    bestSection(career.egg),
    career.ability.weather,
    genOf(lineage),
    lineage?.sire?.id ?? null,
    lineage?.dam?.id ?? null,
    // カモ小屋のカモで対戦するときの、引退したときのカモ（D154。公開しない）
    JSON.stringify(career),
  );
  const row = await ctx.db.get<RunRow>('SELECT * FROM kamo_run WHERE player_id = ? AND date = ? AND egg_no = ?', who.playerId, input.date, input.eggNo);
  if (!row) throw new GameError('保存できませんでした。もう一度どうぞ', HTTP.serverError);
  // シーズンの行も引退に（自分で引退させたカモが、夜の KAMO CUP の出走表に入らないように。次の卵を割るまで、この行は引退したカモのまま。D213）
  await ctx.db.run("UPDATE kamo_season SET stage = 'retired' WHERE player_id = ? AND week = ? AND egg_no = ?", who.playerId, input.date, input.eggNo);
  // 引退したときの順位を決めて残す（本物が30人以上なら本物、足りなければゴースト）
  const real = await rankOf(ctx, row);
  // 画面の時間切れのあとの送り直しでは、前に決めたゴーストの順位をそのまま使う（重い計算をくり返さない。D284）
  const ghost = (): { top: number; trials: number; kind: string } | null => {
    if (row.rank_kind === 'ghost' && row.top_percent !== null && row.trials !== null) return { top: row.top_percent, trials: row.trials, kind: 'ghost' };
    return null;
  };
  // ためておいたゴースト（D285。1戦ごとに少しずつ走らせた点）と比べる。足りなければ続きを走らせる
  const fresh = async (): Promise<{ top: number; trials: number; kind: string }> => {
    const g = poolRank(career, await ghostPool(ctx, who.playerId, input.date, input.eggNo));
    return { top: topPercentOf(g.better, g.trials), trials: g.trials, kind: 'ghost' };
  };
  const rank = real && real.topPercent !== null ? { top: real.topPercent, trials: real.total, kind: 'real' } : (ghost() ?? (await fresh()));
  await ctx.db.run('UPDATE kamo_run SET top_percent = ?, trials = ?, rank_kind = ? WHERE id = ?', rank.top, rank.trials, rank.kind, row.id);
  // pt: 賞金と珍しさ pt（記録ごとに1回だけ。D103）。1戦ごとにもう入れた賞金は引く（D210）。
  // 2羽目からは、賞金は3分の1で、珍しさ pt はない（順位に入らないおかわり。D221）
  const paid = await prizeCredited(ctx, who.playerId, input.date, input.eggNo);
  const counted = countsForRank(input.date, input.eggNo);
  await credit(
    ctx,
    who.playerId,
    'run',
    String(row.id),
    Math.max(0, prizePt(input.date, input.eggNo, Number(row.prize)) - paid) + (counted ? rarityPoints(rank.top) : 0),
    row.name,
  );
  return { ...row, top_percent: rank.top, trials: rank.trials, rank_kind: rank.kind };
}

/** 走ったレースを残す: ゴースト（ほかの人の相手）・留守のあいだの成績と宿敵・図鑑（一緒に走った見た目）。今日の卵の1戦ごとに呼ぶ。 */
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
  // ゴーストの見た目は、持ち主が今かぶせているかぶりもの（ほかの人のレースにも着せ替えが見える。D217）
  const dressed = await Promise.all(ghosts.map((g) => dressFor(ctx, who.playerId, g.rival.look)));
  await ctx.db.batch(
    ghosts.map((g, i) => ({
      sql: 'INSERT INTO kamo_ghost (date, stage, owner_player_id, rival, created_at) VALUES (?, ?, ?, ?, ?)',
      params: [input.date, g.stage, who.playerId, JSON.stringify({ ...g.rival, look: dressed[i], owner: nick }), createdAt],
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
  await ctx.db.batch(looks.map((l) => ({ sql: 'INSERT OR IGNORE INTO kamo_seen (player_id, look) VALUES (?, ?)', params: [who.playerId, bornLook(l)] })));
}

/** 同じ回線のまとまりから、順位と予想の人数に数える人数（家族で遊ぶ分は数える）。 */
export const PER_NETWORK = 3;
/** 同じ回線のまとまりから、1日に受け付ける引退の記録の数（荒らしで DB がふくらまないように）。 */
export const RUNS_PER_NETWORK_PER_DAY = 200;

/**
 * ゴーストの数（本物が30人に届くまでの日だけ計算する）。D129: 重賞8羽・G1 10羽と（当時の）カーブで1羽あたり約5.8ミリ秒になり、
 * 1,500羽では8秒をこえて画面の待ち時間（10秒）に届きかけたので、500羽（約3秒、順位の刻みは0.2%）にした。
 * D284 からは、走らせたレースの数で区切る（ghostRank。100羽ほど）。この数は、比べた数の残っていない古い記録に使う。
 */
export const GHOST_TRIALS = 500;

/** 本物のプレイヤーだけで順位を出せる人数（これより少ないうちは、画面がゴーストで補う。AGENTS.md の「30人で最低ライン」）。 */
export const MIN_REAL_FOR_RANK = 30;

export interface Rank {
  /** その日の今日の卵を引退まで育てた人数（1人が何羽育てても1人。D213）。 */
  total: number;
  /** 自分より点の高かった人数（ほかの人は、その日いちばんよいカモで比べる）。 */
  better: number;
  /** 上位〇%（total が MIN_REAL_FOR_RANK 未満なら null。画面がゴーストで補う）。 */
  topPercent: number | null;
}

/**
 * その日の引退の記録のうち、順位や親に数えるもの（1日に何羽でもの日（D213）からは何羽目の卵でも。それより前の古いおかわりの卵は数えない）。
 * SQL の条件で、? には ALL_EGGS_FROM を渡す。
 */
export const COUNTED_EGG_SQL = '(egg_no = 0 OR date >= ?)';

/**
 * 同じ日の今日の卵を育てた全員の中での順位（古いおかわりの卵の記録は順位に入らない。null）。
 * ほかの人は、その日いちばんよいカモ（点のいちばん高い引退の記録）で比べる（D213）。
 */
export async function rankOf(ctx: GameCtx, row: Pick<RunRow, 'id' | 'date' | 'egg_no' | 'score'>): Promise<Rank | null> {
  if (row.egg_no !== 0 && row.date < ALL_EGGS_FROM) return null;
  // 2026-11-22 の卵からは、1羽目だけ（D221。2羽目からはおかわりで、人と比べる順位はつかない）
  if (!countsForRank(row.date, row.egg_no)) return null;
  // 同じ回線のまとまりからは、先に来た PER_NETWORK 人までを数える（クッキーを消して低い点を足し、自分の順位を上げるずるを防ぐ）
  const r = await ctx.db.get<{ total: number; better: number; mine: number }>(
    `WITH me AS (SELECT player_id FROM kamo_run WHERE id = ?),
     b AS (SELECT player_id, MIN(network_key) AS nk, MAX(score) AS score, MIN(id) AS first FROM kamo_run WHERE date = ? AND ${COUNTED_EGG_SQL} AND (egg_no = 0 OR date < ?) GROUP BY player_id),
     c AS (SELECT player_id, score, ROW_NUMBER() OVER (PARTITION BY nk ORDER BY first) AS rn FROM b)
     SELECT COUNT(*) AS total,
       SUM(CASE WHEN score > ? AND player_id <> (SELECT player_id FROM me) THEN 1 ELSE 0 END) AS better,
       SUM(CASE WHEN player_id = (SELECT player_id FROM me) THEN 1 ELSE 0 END) AS mine
     FROM c WHERE rn <= ?`,
    row.id,
    row.date,
    ALL_EGGS_FROM,
    FIRST_EGG_RANK_FROM,
    row.score,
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
  races: { stage: Stage; place: number; cup?: number }[];
  topPercent: number;
  trials: number;
  title: string;
  rankReal: boolean;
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
  record: string;
  mainWin: string | null;
} {
  const races = JSON.parse(run.strip) as { stage: Stage; place: number; title?: number; cup?: number }[];
  const last = races[races.length - 1];
  const tone = run.end_reason === 'mishori' ? 'bad' : run.end_reason === 'kanso' && last?.place === 1 ? 'win' : 'good';
  const top = run.top_percent ?? 100;
  const en = run.lang === 'en';
  const m = Number(run.date.slice(DATE_MONTH_START, DATE_MONTH_END));
  const day = Number(run.date.slice(DATE_DAY_START, ISO_DATE_LEN));
  const tx = (s: string) => (en ? toEnglish(s) : s);
  const gen = run.gen ?? 1;
  // 1日に何羽でもの日（D213）より前の、2羽目からの卵は、外したおかわりの卵
  const extra = run.date < ALL_EGGS_FROM;
  const { hat, ...deco } = decoOf(run.deco);
  return {
    name: run.name,
    // 絵は着せ替えたかぶりもので描く（D214）。見た目の名前（lookName）は生まれつきのまま
    look: dressedLook(run.look, hat ?? null),
    en,
    lookName: en
      ? lookName
          .split('・')
          .filter(Boolean)
          .map((x) => EN[x] ?? x)
          .join(', ')
      : lookName,
    // 今日の卵（D147）は「11月16日」。その日の2羽目からは「11月23日・2羽目」（D213）。D207 で外したおかわりの卵の古い記録は「11月16日のおかわり」
    dayLabel: en
      ? `${MONTHS_EN[m - 1]} ${day}${run.egg_no ? (extra ? ' extra egg' : ` · Duck #${run.egg_no + 1}`) : ''}${gen >= 2 ? ` · Gen ${gen}` : ''}`
      : `${m}月${day}日${run.egg_no ? (extra ? 'のおかわり' : `・${run.egg_no + 1}羽目`) : ''}${gen >= 2 ? `・${gen}代目` : ''}`,
    tag: (() => {
      const t = careerTag(races, run.end_reason as Career['endReason']);
      return t && en ? toEnglish(t) : t;
    })(),
    head: tx(run.head),
    tone,
    races,
    // 戦績（D241・D245）: 着順の帯（レース名の番号つき）から
    ...cardRecordOf(races, en),
    topPercent: top,
    trials: run.trials ?? GHOST_TRIALS,
    // そのカモだけの肩書き（D211）。カモの記録が残っていない古い引退は、前の二つ名
    title: (en ? run.title_en : run.title_ja) ?? tx(rarityTitle(top)),
    rankReal: run.rank_kind === 'real',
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
    ...deco,
  };
}

/** 記録の飾り（JSON）から、カードの枠と背景と、かぶりもの（D214。1〜9）。知らない名前は捨てる。 */
function decoOf(raw: string | null): { frame?: string; stage?: string; hat?: number } {
  if (!raw) return {};
  try {
    const d = JSON.parse(raw) as { frame?: unknown; stage?: unknown; hat?: unknown };
    const hat = typeof d.hat === 'string' ? hatOfDeco(d.hat) : null;
    return {
      ...(typeof d.frame === 'string' && d.frame in FRAME_COLORS ? { frame: d.frame } : {}),
      ...(typeof d.stage === 'string' && d.stage in STAGE_STYLES ? { stage: d.stage } : {}),
      ...(hat !== null ? { hat } : {}),
    };
  } catch {
    return {};
  }
}

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 外に出してよい記録（プレイヤーの番号・回線の符号・手順は出さない）。 */
export type PublicRun = Omit<RunRow, 'player_id' | 'network_key' | 'turns' | 'best' | 'weather' | 'duck'> & {
  /** そのカモだけの肩書き（D211。カモの記録が残っていない古い引退にはない）。 */
  title_ja?: string;
  title_en?: string;
};

/** 外に出さない項目の名前（PublicRun で Omit したもの）。 */
const HIDDEN_RUN_KEYS: ReadonlySet<string> = new Set(['player_id', 'network_key', 'turns', 'best', 'weather', 'duck']);

/** 記録の行から、外に出さない項目（プレイヤーの番号・回線の符号・手順・生まれつきの得意など）を外す。 */
export function publicRun(row: RunRow): PublicRun {
  // 生まれつきの得意（答え）は公開しない（引退カードの「答えは載らない」。D128）
  const pub = Object.fromEntries(Object.entries(row).filter(([k]) => !HIDDEN_RUN_KEYS.has(k))) as PublicRun;
  if (!row.duck) return pub;
  const t = careerTitle(JSON.parse(row.duck) as Career);
  return { ...pub, title_ja: t.ja, title_en: t.en };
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
    const res = simulateRace(field, seed, option.course, option.weather, false, 'ryo', 1, raceGapOn(date), raceCapOn(date), raceTacticOn(date));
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
        // D207 で外したおかわりの卵の古い記録の日も、遊んだ日に数える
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
/** 相手にするゴーストの、戦数のちがいの上限（D250。これより離れたゴーストは、育ち方がちがいすぎるので入れない）。 */
const GHOST_RUN_GAP = 3;
/** 未勝利戦で、戦数の離れた（育った）ゴーストを1羽まぜる見込み（D250。強い相手がいないのも不自然なので、5回に1回くらい）。 */
const STRONG_RIVAL_CHANCE = 0.2;

/**
 * 1レースの相手を決める。同じ段を走ったほかの人のカモを、今日の分から優先して最大5羽。足りない枠は画面とサーバーの両方で CPU が埋める。
 * 同じプレイヤー・同じ卵・同じレースには、一度決めた相手をそのまま返す（引き直して弱い相手を探せないように）。
 */
export async function createMatch(ctx: GameCtx, who: Who, raw: unknown): Promise<{ id: number; rivals: Rival[] }> {
  if (!raw || typeof raw !== 'object') throw new GameError('送られた中身が読めません');
  const { date, eggNo, raceNo, stage } = raw as { date?: unknown; eggNo?: unknown; raceNo?: unknown; stage?: unknown };
  if (typeof date !== 'string' || !acceptableDates(ctx.now()).includes(date)) throw new GameError('この日の卵は、もう受け付けていません');
  // 1日に何羽でも（D213）: その日の今の卵（シーズンの行の egg_no。まだ行がなければ 0）だけ
  const cur = await ctx.db.get<{ egg_no: number }>('SELECT egg_no FROM kamo_season WHERE player_id = ? AND week = ?', who.playerId, date);
  if (!Number.isInteger(eggNo) || eggNo !== Number(cur?.egg_no ?? 0)) throw new GameError('卵の番号が読めません');
  if (!Number.isInteger(raceNo) || (raceNo as number) < 0 || (raceNo as number) >= MAX_TURNS) throw new GameError('レースの番号が読めません');
  if (!STAGES_FOR_MATCH.includes(stage as Stage)) throw new GameError('段が読めません');
  const find = () =>
    ctx.db.get<{ id: number; rivals: string }>(
      'SELECT id, rivals FROM kamo_match WHERE player_id = ? AND date = ? AND egg_no = ? AND race_no = ?',
      who.playerId,
      date,
      eggNo,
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
    // 版5の日（D292）は、1つ下のクラスのカモを借りない（L を勝っていないカモが重賞に、重賞を勝っていないカモが G1 に入っていた）
    if (lower && rulesFor(date) < NO_LOWER_RIVAL_RULES)
      pool.push(
        ...(await ctx.db.all<{ id: number; owner_player_id: string; rival: string }>(
          'SELECT id, owner_player_id, rival FROM kamo_ghost WHERE stage = ? AND owner_player_id != ? AND date >= ? ORDER BY id DESC LIMIT 30',
          lower,
          who.playerId,
          since,
        )),
      );
  }
  // 自分の戦数に近いときのゴーストを選ぶ（D250。育ちきったゴーストが1〜2戦目の相手に入っていた）。未勝利戦では、離れすぎたものは入れない（CPU で埋める）。
  // 戦績を残していない古いゴーストは、離れていないものとして、近いものの後ろに並べる
  const runsGap = (g: { rival: string }): number => {
    const runs = (JSON.parse(g.rival) as Rival).record?.runs;
    return runs === undefined ? GHOST_RUN_GAP : Math.abs(runs - (raceNo as number));
  };
  // 離れすぎたものを外すのは未勝利戦だけ（上のクラスは人が少ないので、ほかの人のカモを残す。近いものを先にするだけ）
  // 上のクラスでは、まだ1戦も走っていないとき（0戦）のゴーストは入れない（下のクラスから借りたとき、出走表で「0戦0勝」に印がついていた。D262）
  const neverRan = (g: { rival: string }): boolean => (JSON.parse(g.rival) as Rival).record?.runs === 0;
  const near = pool.filter((g) => (stage === 'maiden' ? runsGap(g) <= GHOST_RUN_GAP : !neverRan(g))).sort((a, b) => runsGap(a) - runsGap(b));
  // ただし未勝利戦でも、ときどき（STRONG_RIVAL_CHANCE）は、戦数の離れた育ったゴーストを1羽まぜる（持ち主の「未勝利クラスでも強いのはでる」）
  const far = stage === 'maiden' ? pool.filter((g) => !near.includes(g)).sort((a, b) => runsGap(a) - runsGap(b)) : [];
  // どの強いカモを入れるかは、候補からでたらめに（D275。持ち主の「出てくる強敵が同じカモばっかり」。前は戦数のいちばん近いものを毎回選んでいた）
  if (far.length && Math.random() < STRONG_RIVAL_CHANCE) near.push(far[Math.floor(Math.random() * far.length)]!);
  pool.splice(0, pool.length, ...near);
  // 同じ人のカモは1羽まで（いちばん戦数の近いもの）。候補の中からでたらめに選ぶ（同じクラスの今週の分を先に入れてある）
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
  // 同じ卵の前のレースで当たったカモ（持ち主と名前）は、ほかの候補のあとに（D275。人が少ないうちは同じカモが続けて出ていた）
  const facedRows = await ctx.db.all<{ rivals: string }>(
    'SELECT rivals FROM kamo_match WHERE player_id = ? AND date = ? AND egg_no = ?',
    who.playerId,
    date,
    eggNo,
  );
  const faced = new Set(facedRows.flatMap((r) => (JSON.parse(r.rivals) as Rival[]).map((x) => `${x.owner}\u0000${x.name}`)));
  // 同じカモは1日に MAX_SAME_RIVAL_PER_DAY 回まで（D291。その日のどの卵の出走表でも数える）。こえたカモは入れない
  const dayRows = await ctx.db.all<{ rivals: string }>('SELECT rivals FROM kamo_match WHERE player_id = ? AND date = ?', who.playerId, date);
  const times = new Map<string, number>();
  for (const r of dayRows)
    for (const x of JSON.parse(r.rivals) as Rival[]) times.set(`${x.owner}\u0000${x.name}`, (times.get(`${x.owner}\u0000${x.name}`) ?? 0) + 1);
  const tooMany = (g: { rival: string }) => {
    const x = JSON.parse(g.rival) as Rival;
    return (times.get(`${x.owner}\u0000${x.name}`) ?? 0) >= MAX_SAME_RIVAL_PER_DAY;
  };
  // この卵で、もう宿敵の札を出したか（D291。1羽の卵で1回まで）
  const nemesisShown = facedRows.some((r) => (JSON.parse(r.rivals) as Rival[]).some((x) => x.nemesis));
  const fresh = (g: { rival: string }) => {
    const x = JSON.parse(g.rival) as Rival;
    return !faced.has(`${x.owner}\u0000${x.name}`);
  };
  distinct.splice(0, distinct.length, ...distinct.filter((g) => !tooMany(g)));
  const ordered = [
    ...shuffle(distinct.filter((g) => primary.has(g.id) && fresh(g))),
    ...shuffle(distinct.filter((g) => !primary.has(g.id) && fresh(g))),
    ...shuffle(distinct.filter((g) => !fresh(g))),
  ];
  distinct.splice(0, distinct.length, ...ordered);
  // 宿敵（いちばん負けている人）のカモが同じ段にいれば、ときどき（NEMESIS_CHANCE）先に入れる（D269。毎回だと同じカモが出すぎた）
  // 宿敵の札も、その回だけ（たまたま出走表に入っただけの回は、ふつうの相手。人が少ないうちは同じカモがよく入るので、札が出すぎた）
  // 宿敵のカモは、絞りこみ（戦数の近さ・0戦を入れない）を通った候補の中から（D275。前は別に引いていて、育ちきったカモが入ることがあった）
  const nemAll = await nemesisOf(ctx, who.playerId);
  const nem = nemAll && !nemesisShown && Math.random() < NEMESIS_CHANCE ? nemAll : null;
  const nemAt = nem ? distinct.findIndex((g) => g.owner_player_id === nem.otherId) : -1;
  if (nemAt > 0) distinct.unshift(...distinct.splice(nemAt, 1));
  const nemOn = nemAt >= 0;
  // リスナー参戦（D243）: 部屋の仲間（配信者ならリスナー、リスナーなら配信者）の、同じ段のいちばん新しいカモを、宿敵よりも先に入れる
  const mates = await roomMates(ctx, who.playerId, date);
  const role = new Map(mates.map((m) => [m.playerId, m.role]));
  for (const m of [...mates].reverse()) {
    const g = await ctx.db.get<{ id: number; owner_player_id: string; rival: string }>(
      'SELECT id, owner_player_id, rival FROM kamo_ghost WHERE stage = ? AND owner_player_id = ? AND date = ? ORDER BY id DESC LIMIT 1',
      stage as string,
      m.playerId,
      date,
    );
    if (!g) continue;
    const at = distinct.findIndex((x) => x.owner_player_id === g.owner_player_id);
    if (at >= 0) distinct.splice(at, 1);
    distinct.unshift(g);
  }
  const rivals = distinct.slice(0, rivalsFor(stage as Stage)).map((g) => ({
    ...(JSON.parse(g.rival) as Rival),
    gid: g.id,
    ...(nemOn && nem?.otherId === g.owner_player_id ? { nemesis: true } : {}),
    ...(role.get(g.owner_player_id) === 'listener' ? { listener: true } : {}),
    ...(role.get(g.owner_player_id) === 'streamer' ? { streamer: true } : {}),
  }));
  await ctx.db.run(
    'INSERT OR IGNORE INTO kamo_match (player_id, date, egg_no, race_no, stage, rivals, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    who.playerId,
    date,
    eggNo,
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

/** 殿堂に出すカモの数（羽） */
const HALL_SIZE = 3;
/** 殿堂の候補として読む記録の数（同じ人の2羽目からを外したあとに3羽残るように、多めに読む） */
const HALL_POOL = 60;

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
  // 1日に何羽でも（D213）: 1人1羽（その人のいちばんよいカモ）
  const all = await ctx.db.all<RunRow>(
    `SELECT * FROM kamo_run WHERE date = ? AND ${COUNTED_EGG_SQL} ORDER BY score DESC, id ASC LIMIT ?`,
    date,
    ALL_EGGS_FROM,
    HALL_POOL,
  );
  const rows: RunRow[] = [];
  for (const r of all) if (rows.length < HALL_SIZE && !rows.some((x) => x.player_id === r.player_id)) rows.push(r);
  return { date, entries: rows.map((r) => ({ name: r.name, look: r.look, head: r.head, owner: ownerNickname(r.player_id), topPercent: r.top_percent })) };
}

// ---------------------------------------------------------------- 留守のあいだの成績・宿敵（D082）

/** 1つ下のクラスのカモを相手に借りない決まりの版（D292）。 */
const NO_LOWER_RIVAL_RULES = 5;

/** 同じカモ（持ち主と名前）を、1人の出走表に入れる1日の回数の上限（D291。持ち主の「ムクベエとポコ兵衛に当たりすぎ」。こえたら CPU で埋める）。 */
export const MAX_SAME_RIVAL_PER_DAY = 3;

/** 宿敵のカモを出走表に入れる確率（D269。持ち主の「宿敵に同じカモが出すぎかも」。3回に1回くらい）。1羽の卵で1回まで（D291）。 */
const NEMESIS_CHANCE = 0.35;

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
