import { NumberField } from './NumberField';
import { RATE_PRESETS, ROUNDING, UMA_PRESETS } from '../rules';
import type { Rules } from '../types';

/** ルールの設定。持ち点・返し・ウマ・端数・レート・チップ */
export function RulesEditor({ rules, onChange }: { rules: Rules; onChange: (r: Rules) => void }) {
  const set = (patch: Partial<Rules>) => onChange({ ...rules, ...patch });
  const oka = ((rules.returnPoints - rules.startPoints) * 4) / 1000;

  return (
    <div className="stack">
      <div className="grid2">
        <label>
          持ち点
          <NumberField value={rules.startPoints} emptyValue={0} placeholder="0" onChange={(n) => set({ startPoints: n ?? 0 })} />
        </label>
        <label>
          返し
          <NumberField value={rules.returnPoints} emptyValue={0} placeholder="0" onChange={(n) => set({ returnPoints: n ?? 0 })} />
        </label>
      </div>
      <p className="muted">オカ：トップに {oka > 0 ? '+' : ''}{oka} ポイント</p>

      <div>
        <div className="label">ウマ</div>
        <div className="chips">
          {UMA_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              className={rules.uma.join() === p.uma.join() ? 'chip on' : 'chip'}
              onClick={() => set({ uma: p.uma })}>
              {p.label}
            </button>
          ))}
        </div>
        <div className="grid4">
          {rules.uma.map((u, i) => (
            <label key={i}>
              {i + 1}着
              <NumberField
                signed
                value={u}
                emptyValue={0}
                placeholder="0"
                onChange={(n) => set({ uma: rules.uma.map((x, j) => (j === i ? (n ?? 0) : x)) as Rules['uma'] })}
              />
            </label>
          ))}
        </div>
      </div>

      <div>
        <div className="label">1000点未満の端数</div>
        <div className="chips">
          {ROUNDING.map((r) => (
            <button
              key={r.value}
              type="button"
              className={rules.rounding === r.value ? 'chip on' : 'chip'}
              onClick={() => set({ rounding: r.value })}>
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="label">レート（1ポイント = 1000点あたりのP）</div>
        <div className="chips">
          {RATE_PRESETS.map((p) => (
            <button
              key={p.value}
              type="button"
              className={rules.rate === p.value ? 'chip on' : 'chip'}
              onClick={() => set({ rate: p.value })}>
              {p.label}
            </button>
          ))}
        </div>
        <label style={{ maxWidth: 240 }}>
          1ポイントあたり（P）
          <NumberField value={rules.rate} emptyValue={0} placeholder="0" onChange={(n) => set({ rate: n ?? 0 })} />
        </label>
      </div>

      <div>
        <div className="label">チップ</div>
        <div className="grid2">
          <label>
            最初の枚数（1人あたり）
            <NumberField
              value={rules.startChips}
              emptyValue={0}
              placeholder="0"
              onChange={(n) => set({ startChips: n ?? 0 })}
            />
          </label>
          <label>
            1枚あたり（P）
            <NumberField
              value={rules.chipValue}
              emptyValue={0}
              placeholder="0"
              onChange={(n) => set({ chipValue: n ?? 0 })}
            />
          </label>
        </div>
      </div>
    </div>
  );
}

