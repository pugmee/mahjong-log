import { RATE_PRESETS, ROUNDING, UMA_PRESETS } from '../rules';
import type { Rules } from '../types';

function NumberInput({ value, onChange, step = 1 }: { value: number; onChange: (n: number) => void; step?: number }) {
  return (
    <input
      type="number"
      inputMode="numeric"
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value) || 0)}
    />
  );
}

/** ルールの設定。持ち点・返し・ウマ・端数・レート・チップ */
export function RulesEditor({ rules, onChange }: { rules: Rules; onChange: (r: Rules) => void }) {
  const set = (patch: Partial<Rules>) => onChange({ ...rules, ...patch });
  const oka = ((rules.returnPoints - rules.startPoints) * 4) / 1000;

  return (
    <div className="stack">
      <div className="grid2">
        <label>
          持ち点
          <NumberInput value={rules.startPoints} step={1000} onChange={(n) => set({ startPoints: n })} />
        </label>
        <label>
          返し
          <NumberInput value={rules.returnPoints} step={1000} onChange={(n) => set({ returnPoints: n })} />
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
              <NumberInput
                value={u}
                onChange={(n) => set({ uma: rules.uma.map((x, j) => (j === i ? n : x)) as Rules['uma'] })}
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
        <div className="label">レート（1ポイント = 1000点あたりの円）</div>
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
        <div className="grid2">
          <label>
            1ポイントあたり（円）
            <NumberInput value={rules.rate} onChange={(n) => set({ rate: n })} />
          </label>
          <label>
            チップ1枚（円）
            <NumberInput value={rules.chipValue} step={50} onChange={(n) => set({ chipValue: n })} />
          </label>
        </div>
      </div>
    </div>
  );
}

