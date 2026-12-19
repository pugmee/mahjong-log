import { useState } from 'react';

import { fmtPoint, fmtYen, newId, sessionTotals, todayKey } from '../calc';
import { PlayerPicker } from '../components/PlayerPicker';
import type { Update } from '../store';
import type { AppData } from '../types';

export function SessionList({ data, update, onOpen }: { data: AppData; update: Update; onOpen: (id: string) => void }) {
  const [date, setDate] = useState(todayKey);
  const [place, setPlace] = useState('');
  const [members, setMembers] = useState<string[]>([]);

  const name = (id: string) => data.players.find((p) => p.id === id)?.name ?? '?';

  const create = () => {
    const id = newId();
    update((d) => ({
      ...d,
      sessions: [
        { id, date, place: place.trim(), playerIds: members, rules: d.defaultRules, games: [], chipsEnd: {}, fee: 0, memo: '' },
        ...d.sessions,
      ],
    }));
    setPlace('');
    setMembers([]);
    onOpen(id);
  };

  const sessions = [...data.sessions].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <>
      <section className="card">
        <h2>新しい集まり</h2>
        <div className="grid2">
          <label>
            日付
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label>
            場所・メモ
            <input value={place} onChange={(e) => setPlace(e.target.value)} placeholder="例：〇〇雀荘、自宅" />
          </label>
        </div>
        <div>
          <div className="label">参加者（4人以上）</div>
          <PlayerPicker data={data} update={update} selected={members} onChange={setMembers} />
        </div>
        <button className="btn" disabled={members.length < 4} onClick={create}>
          {members.length < 4 ? `あと${4 - members.length}人選んでください` : 'はじめる'}
        </button>
      </section>

      <section className="card">
        <h2>これまでの記録</h2>
        {sessions.length === 0 && <p className="muted">まだありません</p>}
        <div>
          {sessions.map((s) => {
            const totals = sessionTotals(s).sort((a, b) => b.point - a.point);
            return (
              <div key={s.id} className="list-item" onClick={() => onOpen(s.id)}>
                <div>
                  <div>
                    <b>{s.date.replaceAll('-', '/')}</b> {s.place}
                  </div>
                  <div className="muted">
                    {s.games.length}半荘 ・{' '}
                    {totals
                      .map((t) => `${name(t.playerId)} ${s.rules.rate ? fmtYen(t.money) : fmtPoint(t.point)}`)
                      .join(' / ')}
                  </div>
                </div>
                <span className="muted">›</span>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
