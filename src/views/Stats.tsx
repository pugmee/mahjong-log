import { useState } from 'react';

import { fmtPoint, fmtYen, playerStats } from '../calc';
import type { AppData } from '../types';

const pct = (n: number, total: number) => (total ? `${((n / total) * 100).toFixed(1)}%` : '—');

export function Stats({ data }: { data: AppData }) {
  const years = [...new Set(data.sessions.map((s) => s.date.slice(0, 4)))].sort().reverse();
  const [year, setYear] = useState<string>('all');

  const sessions = year === 'all' ? data.sessions : data.sessions.filter((s) => s.date.startsWith(year));
  const stats = playerStats(
    sessions,
    data.players.map((p) => p.id),
  )
    .filter((s) => s.games > 0)
    .sort((a, b) => b.point - a.point);
  const name = (id: string) => data.players.find((p) => p.id === id)?.name ?? '?';

  return (
    <>
      <section className="card">
        <h2>成績</h2>
        <div className="chips">
          <button className={year === 'all' ? 'chip on' : 'chip'} onClick={() => setYear('all')}>
            全期間
          </button>
          {years.map((y) => (
            <button key={y} className={year === y ? 'chip on' : 'chip'} onClick={() => setYear(y)}>
              {y}年
            </button>
          ))}
        </div>
        {stats.length === 0 ? (
          <p className="muted">まだ記録がありません</p>
        ) : (
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>名前</th>
                  <th>半荘</th>
                  <th>合計pt</th>
                  <th>平均順位</th>
                  <th>トップ率</th>
                  <th>連対率</th>
                  <th>ラス率</th>
                  <th>平均素点</th>
                  <th>収支</th>
                </tr>
              </thead>
              <tbody>
                {stats.map((s) => (
                  <tr key={s.playerId}>
                    <td>{name(s.playerId)}</td>
                    <td>{s.games}</td>
                    <td className={s.point >= 0 ? 'plus' : 'minus'}>{fmtPoint(s.point)}</td>
                    <td>{s.avgRank.toFixed(2)}</td>
                    <td>{pct(s.ranks[0], s.games)}</td>
                    <td>{pct(s.ranks[0] + s.ranks[1], s.games)}</td>
                    <td>{pct(s.ranks[3], s.games)}</td>
                    <td>{s.avgScore.toLocaleString()}</td>
                    <td className={s.money >= 0 ? 'plus' : 'minus'}>{fmtYen(s.money)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {stats.length > 0 && (
        <section className="card">
          <h3>着順の回数</h3>
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>名前</th>
                  <th>1着</th>
                  <th>2着</th>
                  <th>3着</th>
                  <th>4着</th>
                  <th>参加回数</th>
                </tr>
              </thead>
              <tbody>
                {stats.map((s) => (
                  <tr key={s.playerId}>
                    <td>{name(s.playerId)}</td>
                    {s.ranks.map((r, i) => (
                      <td key={i}>{r}</td>
                    ))}
                    <td>{s.sessions}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
