import type { Rounding, Rules } from './types';

export const RATE_PRESETS = [
  { label: 'なし', value: 0 },
  { label: '点1', value: 10 },
  { label: '点3', value: 30 },
  { label: '点5', value: 50 },
  { label: '点ピン', value: 100 },
];

export const UMA_PRESETS: { label: string; uma: Rules['uma'] }[] = [
  { label: 'ウマなし', uma: [0, 0, 0, 0] },
  { label: '5-10', uma: [10, 5, -5, -10] },
  { label: '10-20', uma: [20, 10, -10, -20] },
  { label: '10-30', uma: [30, 10, -10, -30] },
  { label: '20-30', uma: [30, 20, -20, -30] },
];

export const ROUNDING: { label: string; value: Rounding }[] = [
  { label: 'そのまま（0.1単位）', value: 'none' },
  { label: '五捨六入', value: 'goshaRokunyu' },
  { label: '四捨五入', value: 'shishaGonyu' },
];

/** ルールを1行で */
export function rulesSummary(r: Rules): string {
  const rate = RATE_PRESETS.find((p) => p.value === r.rate)?.label ?? `${r.rate}P/pt`;
  const uma = UMA_PRESETS.find((p) => p.uma.join() === r.uma.join())?.label ?? `ウマ ${r.uma.join('/')}`;
  const round = ROUNDING.find((x) => x.value === r.rounding)?.label.replace('（0.1単位）', '');
  return `${r.startPoints}持ち${r.returnPoints}返し・${uma === 'ウマなし' ? uma : `ウマ${uma}`}・${round}・${rate}・チップ${r.startChips}枚 1枚${r.chipValue}P`;
}
