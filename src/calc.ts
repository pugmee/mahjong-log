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

export type SessionTotal = {
  playerId: string;
  games: number;
  point: number;
  chips: number;
  /** 円。ポイント × レート + チップ − 場代の割り勘 */
  money: number;
};

/** 集まりの合計と精算 */
export function sessionTotals(session: Session): SessionTotal[] {
  const { rules } = session;
  const feeShare = session.playerIds.length > 0 ? session.fee / session.playerIds.length : 0;
  return session.playerIds.map((id) => {
    let games = 0;
    let point = 0;
    for (const g of session.games) {
      const r = scoreGame(g, rules).find((x) => x.playerId === id);
      if (r) {
        games++;
        point += r.point;
      }
    }
    const chips = session.chips[id] ?? 0;
    return {
      playerId: id,
      games,
      point: tidy(point),
      chips,
      money: Math.round(point * rules.rate + chips * rules.chipValue - feeShare),
    };
  });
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
