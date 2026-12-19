import { useState } from 'react';

import { fmtPoint, fmtYen, newId, scoreGame, scoreGap, sessionTotals } from '../calc';
import { PlayerPicker } from '../components/PlayerPicker';
import { RulesEditor } from '../components/RulesEditor';
import { rulesSummary } from '../rules';
import type { Update } from '../store';
import type { AppData, Game, Session } from '../types';

const WINDS = ['東', '南', '西', '北'];

type Props = { data: AppData; update: Update; session: Session; onBack: () => void };

export function SessionView({ data, update, session, onBack }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [showMembers, setShowMembers] = useState(false);

  const name = (id: string) => data.players.find((p) => p.id === id)?.name ?? '?';
  const patch = (p: Partial<Session>) =>
    update((d) => ({ ...d, sessions: d.sessions.map((s) => (s.id === session.id ? { ...s, ...p } : s)) }));

  const saveGame = (game: Game) => {
    const exists = session.games.some((g) => g.id === game.id);
    patch({ games: exists ? session.games.map((g) => (g.id === game.id ? game : g)) : [...session.games, game] });
    setEditingId(null);
  };

  const deleteGame = (id: string) => {
    if (!confirm('この半荘を消しますか？')) return;
    patch({ games: session.games.filter((g) => g.id !== id) });
    setEditingId(null);
  };

  const deleteSession = () => {
    if (!confirm('この集まりの記録をすべて消しますか？')) return;
    update((d) => ({ ...d, sessions: d.sessions.filter((s) => s.id !== session.id) }));
    onBack();
  };

  const editing = session.games.find((g) => g.id === editingId) ?? null;
  const lastGame = session.games.at(-1);

  return (
    <>
      <div className="row spread">
        <button className="linkbtn" onClick={onBack}>
          ‹ 記録一覧へ
        </button>
        <button className="btn danger small" onClick={deleteSession}>
          この集まりを削除
        </button>
      </div>

      <section className="card">
        <div className="grid2">
          <label>
            日付
            <input type="date" value={session.date} onChange={(e) => patch({ date: e.target.value })} />
          </label>
          <label>
            場所・メモ
            <input value={session.place} onChange={(e) => patch({ place: e.target.value })} />
          </label>
        </div>
        <p className="muted">
          ルール：{rulesSummary(session.rules)}{' '}
          <button className="linkbtn" onClick={() => setShowRules(!showRules)}>
            {showRules ? '閉じる' : '変える'}
          </button>
        </p>
        {showRules && (
          <>
            <p className="warn">ここで変えたルールは、この集まりの全半荘に使われます。</p>
            <RulesEditor rules={session.rules} onChange={(rules) => patch({ rules })} />
          </>
        )}
        <p className="muted">
          参加者：{session.playerIds.map(name).join('、')}{' '}
          <button className="linkbtn" onClick={() => setShowMembers(!showMembers)}>
            {showMembers ? '閉じる' : '変える'}
          </button>
        </p>
        {showMembers && (
          <PlayerPicker
            data={data}
            update={update}
            selected={session.playerIds}
            onChange={(ids) => {
              // 対局に出ている人は外せない
              const playing = new Set(session.games.flatMap((g) => g.results.map((r) => r.playerId)));
              const keep = session.playerIds.filter((id) => playing.has(id) && !ids.includes(id));
              patch({ playerIds: [...ids, ...keep] });
            }}
          />
        )}
      </section>

      <GameForm
        key={editingId ?? `new-${session.games.length}`}
        session={session}
        name={name}
        initial={editing ?? lastGame ?? null}
        isEdit={editing !== null}
        onSave={saveGame}
        onCancel={() => setEditingId(null)}
        onDelete={editing ? () => deleteGame(editing.id) : undefined}
      />

      {session.games.length > 0 && (
        <ScoreTable session={session} name={name} editingId={editingId} onEdit={setEditingId} />
      )}

      <Settlement session={session} name={name} patch={patch} />
    </>
  );
}

// ------------------------------------------------------------ 半荘の入力

function GameForm({
  session,
  name,
  initial,
  isEdit,
  onSave,
  onCancel,
  onDelete,
}: {
  session: Session;
  name: (id: string) => string;
  initial: Game | null;
  isEdit: boolean;
  onSave: (g: Game) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  // 新しい半荘は前の半荘と同じ席順で、点数は空にしておく
  const [seats, setSeats] = useState<string[]>(
    initial ? initial.results.map((r) => r.playerId) : session.playerIds.slice(0, 4),
  );
  const [scores, setScores] = useState<string[]>(
    isEdit && initial ? initial.results.map((r) => String(r.score)) : ['', '', '', ''],
  );

  const total = session.rules.startPoints * 4;
  const parsed = scores.map((s) => (s.trim() === '' || s.trim() === '-' ? null : Number(s)));
  const filled = parsed.filter((n): n is number => n !== null && !Number.isNaN(n));
  const emptyCount = parsed.filter((n) => n === null).length;
  const duplicate = new Set(seats).size !== 4 || seats.some((s) => !s);

  const game: Game | null =
    filled.length === 4 && !duplicate
      ? {
          // 新しい半荘の id と時刻は保存するときに決める
          id: isEdit && initial ? initial.id : '',
          createdAt: isEdit && initial ? initial.createdAt : 0,
          results: seats.map((playerId, i) => ({ playerId, score: parsed[i]! })),
        }
      : null;
  const save = () => {
    if (game) onSave({ ...game, id: game.id || newId(), createdAt: game.createdAt || Date.now() });
  };
  const gap = game ? scoreGap(game, session.rules) : 0;
  const preview = game && gap === 0 ? scoreGame(game, session.rules) : null;

  const setScore = (i: number, v: string) => setScores(scores.map((s, j) => (j === i ? v : s)));
  const flipSign = (i: number) => {
    const s = scores[i].trim();
    setScore(i, s.startsWith('-') ? s.slice(1) : `-${s}`);
  };
  // 空いている1人の点数を、合計が合うように埋める
  const autoFill = () => {
    const i = parsed.findIndex((n) => n === null);
    setScore(i, String(total - filled.reduce((a, b) => a + b, 0)));
  };

  return (
    <section className="card">
      <h2>{isEdit ? '半荘を直す' : `${session.games.length + 1}半荘目を入力`}</h2>
      <p className="muted">終わったときの持ち点を入れてください（合計 {total.toLocaleString()} 点）。</p>
      {WINDS.map((w, i) => (
        <div key={w} className="seat">
          <b>{w}</b>
          <select value={seats[i] ?? ''} onChange={(e) => setSeats(seats.map((s, j) => (j === i ? e.target.value : s)))}>
            <option value="">選ぶ</option>
            {session.playerIds.map((id) => (
              <option key={id} value={id}>
                {name(id)}
              </option>
            ))}
          </select>
          <div className="row" style={{ flexWrap: 'nowrap', gap: 4 }}>
            <button type="button" className="btn sub small" onClick={() => flipSign(i)} title="マイナスにする">
              ±
            </button>
            <input
              inputMode="numeric"
              value={scores[i]}
              onChange={(e) => setScore(i, e.target.value.replace(/[^\d-]/g, ''))}
              placeholder="25000"
            />
          </div>
        </div>
      ))}

      {duplicate && <p className="warn">同じ人が2回入っているか、選ばれていない席があります。</p>}
      {emptyCount === 1 && !duplicate && (
        <button className="btn sub" onClick={autoFill}>
          残りの1人を自動で入れる
        </button>
      )}
      {game && gap !== 0 && (
        <p className="warn">
          合計が {Math.abs(gap).toLocaleString()} 点{gap > 0 ? '多い' : '少ない'}です。
        </p>
      )}
      {preview && (
        <p className="muted">
          {[...preview]
            .sort((a, b) => a.rank - b.rank)
            .map((r) => `${r.rank}着 ${name(r.playerId)} ${fmtPoint(r.point)}`)
            .join('　')}
        </p>
      )}

      <div className="row">
        <button className="btn" disabled={!preview} onClick={save}>
          {isEdit ? '直す' : '記録する'}
        </button>
        {isEdit && (
          <button className="btn sub" onClick={onCancel}>
            やめる
          </button>
        )}
        {onDelete && (
          <button className="btn danger" onClick={onDelete}>
            この半荘を削除
          </button>
        )}
      </div>
    </section>
  );
}

// ------------------------------------------------------------ 成績表

function ScoreTable({
  session,
  name,
  editingId,
  onEdit,
}: {
  session: Session;
  name: (id: string) => string;
  editingId: string | null;
  onEdit: (id: string) => void;
}) {
  const totals = sessionTotals(session);
  return (
    <section className="card">
      <h2>成績表</h2>
      <p className="muted">行を押すと、その半荘を直せます。</p>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>#</th>
              {session.playerIds.map((id) => (
                <th key={id}>{name(id)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {session.games.map((g, i) => {
              const res = scoreGame(g, session.rules);
              return (
                <tr
                  key={g.id}
                  onClick={() => onEdit(g.id)}
                  style={{ cursor: 'pointer', background: g.id === editingId ? 'var(--accent-soft)' : undefined }}>
                  <td>{i + 1}</td>
                  {session.playerIds.map((id) => {
                    const r = res.find((x) => x.playerId === id);
                    return (
                      <td key={id}>
                        {r ? (
                          <>
                            <span className={r.point >= 0 ? 'plus' : 'minus'}>{fmtPoint(r.point)}</span>{' '}
                            <span className={r.rank === 1 ? 'rank rank1' : 'rank'}>{r.rank}着</span>
                          </>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td>計</td>
              {totals.map((t) => (
                <td key={t.playerId} className={t.point >= 0 ? 'plus' : 'minus'}>
                  {fmtPoint(t.point)}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

// ------------------------------------------------------------ チップ・精算

function Settlement({
  session,
  name,
  patch,
}: {
  session: Session;
  name: (id: string) => string;
  patch: (p: Partial<Session>) => void;
}) {
  const totals = sessionTotals(session);
  const chipSum = session.playerIds.reduce((s, id) => s + (session.chips[id] ?? 0), 0);
  const { rate, chipValue } = session.rules;

  return (
    <section className="card">
      <h2>チップ・精算</h2>
      <div className="grid4">
        {session.playerIds.map((id) => (
          <label key={id}>
            {name(id)} のチップ（枚）
            <input
              type="number"
              inputMode="numeric"
              value={session.chips[id] ?? 0}
              onChange={(e) => patch({ chips: { ...session.chips, [id]: Number(e.target.value) || 0 } })}
            />
          </label>
        ))}
      </div>
      {chipSum !== 0 && <p className="warn">チップの合計が {chipSum > 0 ? '+' : ''}{chipSum} 枚です（ふつうは 0）。</p>}
      <label style={{ maxWidth: 240 }}>
        場代の合計（円・全員で割り勘）
        <input
          type="number"
          inputMode="numeric"
          value={session.fee}
          onChange={(e) => patch({ fee: Number(e.target.value) || 0 })}
        />
      </label>

      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>名前</th>
              <th>半荘</th>
              <th>ポイント</th>
              <th>チップ</th>
              <th>収支</th>
            </tr>
          </thead>
          <tbody>
            {[...totals]
              .sort((a, b) => b.money - a.money)
              .map((t) => (
                <tr key={t.playerId}>
                  <td>{name(t.playerId)}</td>
                  <td>{t.games}</td>
                  <td className={t.point >= 0 ? 'plus' : 'minus'}>{fmtPoint(t.point)}</td>
                  <td>{t.chips > 0 ? `+${t.chips}` : t.chips}</td>
                  <td className={t.money >= 0 ? 'plus' : 'minus'}>
                    <b>{fmtYen(t.money)}</b>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <p className="muted">
        収支 ＝ ポイント × {rate}円 ＋ チップ × {chipValue}円
        {session.fee ? ` − 場代 ${Math.round(session.fee / session.playerIds.length).toLocaleString()}円` : ''}
      </p>

      <Transfers totals={totals.map((t) => ({ id: t.playerId, money: t.money }))} name={name} fee={session.fee} />
    </section>
  );
}

/** 誰が誰にいくら払うか（なるべく少ない回数で） */
function Transfers({
  totals,
  name,
  fee,
}: {
  totals: { id: string; money: number }[];
  name: (id: string) => string;
  fee: number;
}) {
  // 場代は店に払うので、人どうしのやりとりからは除く
  const share = totals.length ? fee / totals.length : 0;
  const balance = totals.map((t) => ({ id: t.id, v: Math.round(t.money + share) }));
  const payers = balance.filter((b) => b.v < 0).sort((a, b) => a.v - b.v);
  const receivers = balance.filter((b) => b.v > 0).sort((a, b) => b.v - a.v);

  const lines: string[] = [];
  let i = 0;
  let j = 0;
  while (i < payers.length && j < receivers.length) {
    const amount = Math.min(-payers[i].v, receivers[j].v);
    if (amount > 0) lines.push(`${name(payers[i].id)} → ${name(receivers[j].id)}　${amount.toLocaleString()}円`);
    payers[i].v += amount;
    receivers[j].v -= amount;
    if (payers[i].v === 0) i++;
    if (receivers[j].v === 0) j++;
  }

  if (lines.length === 0) return null;
  return (
    <div>
      <div className="label">支払い（場代は別）</div>
      {lines.map((l) => (
        <div key={l}>{l}</div>
      ))}
    </div>
  );
}
