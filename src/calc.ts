import type { Game, Rounding, Rules, Session } from './types';

export const newId = () => Math.random().toString(36).slice(2, 10);

export const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** 浮動小数の誤差を消して 0.1 単位にそろえる */
const tidy = (n: number) => Math.round(n * 10) / 10;

/** 素点との差（点）をポイント（1000 点 = 1）にする */
function toPoint(diff: number, rounding: Rounding): number {
  const sign = diff < 0 ? -1 : 1;
  const abs = Math.abs(diff);
  switch (rounding) {
    case 'none':
      return tidy(diff / 1000);
    case 'shishaGonyu':
      // 500 点以上を切り上げ
      return sign * Math.floor((abs + 500) / 1000);
    case 'goshaRokunyu':
      // 600 点以上を切り上げ（500 点は切り捨て）
      return sign * Math.floor((abs + 400) / 1000);
  }
}

export type GameResult = {
  playerId: string;
  seat: number; // results の中での並び順（同点のときに早い方が上）
  score: number;
  rank: number; // 1〜4
  point: number;
};

/**
 * 半荘の順位とポイント。
 * 同点は results の並び順が早い人を上にする（入力画面で、同点のときに選んでもらった順）。
 * 2〜4 着は計算どおり、トップは合計が 0 になるように決める（端数の誤差もトップが持つ）。
 */
export function scoreGame(game: Game, rules: Rules): GameResult[] {
  const order = game.results
    .map((r, seat) => ({ ...r, seat }))
    .sort((a, b) => b.score - a.score || a.seat - b.seat);

  const ranked = order.map((r, i) => ({ ...r, rank: i + 1, point: 0 }));
  let othersSum = 0;
  for (let i = 1; i < 4; i++) {
    const p = tidy(toPoint(ranked[i].score - rules.returnPoints, rules.rounding) + rules.uma[i]);
    ranked[i].point = p;
    othersSum += p;
  }
  ranked[0].point = tidy(-othersSum);

  return ranked.sort((a, b) => a.seat - b.seat);
}

/** 点数の合計が合っているか。ずれ（点）を返す。0 なら OK */
export function scoreGap(game: Game, rules: Rules): number {
  return game.results.reduce((s, r) => s + r.score, 0) - rules.startPoints * 4;
}

/** 精算の単位（円） */
export const YEN_UNIT = 100;

/** 100 円単位に四捨五入（マイナスも同じ向きで丸める） */
const roundYen = (n: number) => Math.sign(n) * Math.round(Math.abs(n) / YEN_UNIT) * YEN_UNIT;

export type SessionTotal = {
  playerId: string;
  games: number;
  point: number;
  chips: number;
  /** 人とのやりとり（円・100円単位）。ポイント × レート + チップ。全員の合計は 0 */
  play: number;
  /**
   * 場代の負担（円・100円単位）。場代の合計 ÷ 半荘数 ÷ 4 × 打った半荘数。
   * 全員の合計は場代とぴったり同じ（丸めのずれは、いちばん多く打った人で調整）
   */
  fee: number;
  /** 収支（円）＝ やりとり − 場代 */
  money: number;
};

/** 集まりの合計と精算 */
export function sessionTotals(session: Session): SessionTotal[] {
  const { rules } = session;
  const feePerGame = session.games.length > 0 ? session.fee / session.games.length / 4 : 0;

  const rows = session.playerIds.map((id) => {
    let games = 0;
    let point = 0;
    for (const g of session.games) {
      const r = scoreGame(g, rules).find((x) => x.playerId === id);
      if (r) {
        games++;
        point += r.point;
      }
    }
    // チップの増減 ＝ 終わったときの枚数 − 最初の枚数（終わった枚数が入っていなければ 0）
    const chips = (session.chipsEnd[id] ?? rules.startChips) - rules.startChips;
    const raw = point * rules.rate + chips * rules.chipValue;
    return { playerId: id, games, point: tidy(point), chips, raw, play: roundYen(raw), fee: roundYen(games * feePerGame) };
  });

  // 丸めで合計が 0 にならなかった分は、いちばん勝った人で調整する
  const diff = rows.reduce((s, r) => s + r.play, 0);
  if (diff !== 0 && rows.length > 0) {
    const top = rows.reduce((a, b) => (b.raw > a.raw ? b : a));
    top.play -= diff;
  }

  // 場代の負担の合計が、実際の場代とぴったり同じになるように、いちばん多く打った人で調整する
  const feeDiff = rows.reduce((s, r) => s + r.fee, 0) - session.fee;
  if (feeDiff !== 0 && session.games.length > 0) {
    const most = rows.reduce((a, b) => (b.games > a.games ? b : a));
    most.fee -= feeDiff;
  }

  return rows.map(({ raw: _raw, ...r }) => ({ ...r, money: r.play - r.fee }));
}

export type PlayerStats = {
  playerId: string;
  games: number;
  ranks: [number, number, number, number];
  avgRank: number;
  point: number;
  avgScore: number;
  money: number;
  sessions: number;
};

/** 全期間（または絞り込んだ集まり）の成績 */
export function playerStats(sessions: Session[], playerIds: string[]): PlayerStats[] {
  return playerIds.map((id) => {
    const ranks: [number, number, number, number] = [0, 0, 0, 0];
    let point = 0;
    let scoreSum = 0;
    let money = 0;
    let sessionsJoined = 0;
    for (const s of sessions) {
      if (!s.playerIds.includes(id)) continue;
      sessionsJoined++;
      money += sessionTotals(s).find((t) => t.playerId === id)?.money ?? 0;
      for (const g of s.games) {
        const r = scoreGame(g, s.rules).find((x) => x.playerId === id);
        if (!r) continue;
        ranks[r.rank - 1]++;
        point += r.point;
        scoreSum += r.score;
      }
    }
    const games = ranks.reduce((a, b) => a + b, 0);
    return {
      playerId: id,
      games,
      ranks,
      avgRank: games ? (ranks[0] + ranks[1] * 2 + ranks[2] * 3 + ranks[3] * 4) / games : 0,
      point: tidy(point),
      avgScore: games ? Math.round(scoreSum / games) : 0,
      money,
      sessions: sessionsJoined,
    };
  });
}

/** +12.3 / -4.0 のような表示 */
export const fmtPoint = (p: number) => `${p > 0 ? '+' : ''}${p.toFixed(1)}`;

/** +1,200円 のような表示 */
export const fmtYen = (n: number) => `${n > 0 ? '+' : ''}${n.toLocaleString('ja-JP')}円`;
