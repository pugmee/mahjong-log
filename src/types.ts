/** 端数の扱い。none は 0.1 単位までそのまま */
export type Rounding = 'none' | 'goshaRokunyu' | 'shishaGonyu';

export type Rules = {
  /** 配給原点（持ち点） 例 25000 */
  startPoints: number;
  /** 返し（原点） 例 30000。持ち点との差 × 4 人がオカとしてトップへ */
  returnPoints: number;
  /** 順位ウマ（1着〜4着、ポイント） 例 [20, 10, -10, -20] */
  uma: [number, number, number, number];
  rounding: Rounding;
  /** 1 ポイント（1000 点）あたりの円。点5 なら 50。0 なら精算しない */
  rate: number;
  /** チップ 1 枚あたりの円 */
  chipValue: number;
};

export type Player = { id: string; name: string };

/** 1 回の半荘。results は 4 人。同点のときは並び順が早い人を上の順位にする */
export type Game = {
  id: string;
  createdAt: number;
  results: { playerId: string; score: number }[];
};

/** 1 回の集まり */
export type Session = {
  id: string;
  date: string; // "2026-12-19"
  place: string;
  playerIds: string[];
  /** この集まりのルール（あとで既定のルールを変えても、過去の記録は変わらない） */
  rules: Rules;
  games: Game[];
  /** チップの増減（枚）。合計は 0 になるはず */
  chips: Record<string, number>;
  /** 場代の合計（円）。参加者で割り勘 */
  fee: number;
  memo: string;
};

export type AppData = {
  version: 1;
  players: Player[];
  sessions: Session[];
  defaultRules: Rules;
};
