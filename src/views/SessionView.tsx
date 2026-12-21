import { useState } from 'react';

import { fmtPoint, fmtYen, newId, scoreGame, scoreGap, sessionTotals, YEN_UNIT } from '../calc';
import { NumberField } from '../components/NumberField';
import { PlayerPicker } from '../components/PlayerPicker';
import { RulesEditor } from '../components/RulesEditor';
import { rulesSummary } from '../rules';
import type { Update } from '../store';
import type { AppData, Game, Player, Session } from '../types';

type Props = { data: AppData; update: Update; session: Session; onBack: () => void };

export function SessionView({ data, update, session, onBack }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [showMembers, setShowMembers] = useState(false);

  const name = (id: string) => data.players.find((p) => p.id === id)?.name ?? '?';
  const patch = (p: Partial<Session>) =>
    update((d) => ({ ...d, sessions: d.sessions.map((s) => (s.id === session.id ? { ...s, ...p } : s)) }));

  // 途中から来た人を参加者に加える（名簿にいなければ名簿にも加える）
  const addMember = (p: { id?: string; name: string }) => {
    const id = p.id ?? newId();
    update((d) => ({
      ...d,
      players: p.id ? d.players : [...d.players, { id, name: p.name }],
      sessions: d.sessions.map((s) =>
        s.id === session.id && !s.playerIds.includes(id) ? { ...s, playerIds: [...s.playerIds, id] } : s,
      ),
    }));
    return id;
  };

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
        others={data.players.filter((p) => !session.playerIds.includes(p.id))}
        onAddMember={addMember}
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

/**
 * 半荘の入力。
 * その日の参加者から4人をタップで選ぶ。途中から来た人は、その場で参加者に加えられる。
 * 3人分の点数を入れると、残りの1人は合計が合うように自動で入る。
 */
function GameForm({
  session,
  name,
  others,
  onAddMember,
  initial,
  isEdit,
  onSave,
  onCancel,
  onDelete,
}: {
  session: Session;
  name: (id: string) => string;
  /** 名簿にいて、まだこの日の参加者になっていない人 */
  others: Player[];
  /** 参加者に加える。名簿にいない人は id なしで渡す。加えた人の id を返す */
  onAddMember: (p: { id?: string; name: string }) => string;
  initial: Game | null;
  isEdit: boolean;
  onSave: (g: Game) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  // 新しい半荘は前の半荘と同じ4人を選んだ状態で、点数は空にしておく
  const [seats, setSeats] = useState<string[]>(() => {
    const prev = initial?.results.map((r) => r.playerId) ?? session.playerIds.slice(0, 4);
    return prev.filter((id) => session.playerIds.includes(id));
  });
  const [scores, setScores] = useState<Record<string, string>>(() =>
    isEdit && initial ? Object.fromEntries(initial.results.map((r) => [r.playerId, String(r.score)])) : {},
  );
  const [notice, setNotice] = useState('');
  // 同点のとき、上の順位にすると選んだ順（直すときは、保存してある並び順＝前に決めた順位）
  const [tieOrder, setTieOrder] = useState<string[]>(() =>
    isEdit && initial ? initial.results.map((r) => r.playerId) : [],
  );

  const total = session.rules.startPoints * 4;
  const parse = (s: string | undefined) => {
    const t = (s ?? '').trim();
    return t === '' || t === '-' ? null : Number(t);
  };

  // 空いているのが1人だけなら、その人の点数を自動で決める
  const empty = seats.filter((id) => parse(scores[id]) === null);
  const autoId = seats.length === 4 && empty.length === 1 ? empty[0] : null;
  const autoScore =
    autoId === null ? null : total - seats.filter((id) => id !== autoId).reduce((s, id) => s + parse(scores[id])!, 0);
  const scoreOf = (id: string) => (id === autoId ? autoScore : parse(scores[id]));

  const complete = seats.length === 4 && seats.every((id) => scoreOf(id) !== null);

  // 同点の人たち（2人以上で同じ点数）
  const tieGroups = complete
    ? [...new Set(seats.map((id) => scoreOf(id)!))]
        .map((score) => ({ score, ids: seats.filter((id) => scoreOf(id) === score) }))
        .filter((g) => g.ids.length > 1)
        .sort((a, b) => b.score - a.score)
    : [];
  const tieRank = (id: string) => (tieOrder.includes(id) ? tieOrder.indexOf(id) : Infinity);
  // それぞれの同点グループで、最後の1人以外の順番が決まっていればよい
  const tiesDecided = tieGroups.every((g) => g.ids.filter((id) => tieOrder.includes(id)).length >= g.ids.length - 1);

  // 保存する並び順：点数の高い順、同点は選んだ順。計算（scoreGame）は並び順が早い人を同点の上位にする
  const ordered = [...seats].sort((a, b) => scoreOf(b)! - scoreOf(a)! || tieRank(a) - tieRank(b));
  const game: Game | null = complete
    ? {
        // 新しい半荘の id と時刻は保存するときに決める
        id: isEdit && initial ? initial.id : '',
        createdAt: isEdit && initial ? initial.createdAt : 0,
        results: ordered.map((playerId) => ({ playerId, score: scoreOf(playerId)! })),
      }
    : null;
  const gap = game ? scoreGap(game, session.rules) : 0;
  const preview = game && gap === 0 && tiesDecided ? scoreGame(game, session.rules) : null;

  const tapTie = (id: string) =>
    setTieOrder(tieOrder.includes(id) ? tieOrder.filter((x) => x !== id) : [...tieOrder, id]);

  const save = () => {
    if (game) onSave({ ...game, id: game.id || newId(), createdAt: game.createdAt || Date.now() });
  };

  const tap = (id: string) => {
    setNotice('');
    if (seats.includes(id)) {
      setSeats(seats.filter((x) => x !== id));
      const rest = { ...scores };
      delete rest[id];
      setScores(rest);
    } else if (seats.length < 4) {
      setSeats([...seats, id]);
    } else {
      setNotice('もう4人選ばれています。先に、外す人をタップしてください。');
    }
  };

  // 途中から来た人を参加者に加え、4人に空きがあれば選んだ状態にする
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const addAndSelect = (p: { id?: string; name: string }) => {
    const id = onAddMember(p);
    if (seats.length < 4) setSeats([...seats, id]);
    setAdding(false);
    setNotice('');
  };
  const addNew = () => {
    const n = newName.trim();
    if (!n) return;
    if (session.playerIds.some((id) => name(id) === n)) {
      setNotice(`${n} はもう参加者にいます。`);
      return;
    }
    const existing = others.find((p) => p.name === n);
    addAndSelect(existing ?? { name: n });
    setNewName('');
  };

  const setScore = (id: string, v: string) => setScores({ ...scores, [id]: v.replace(/[^\d-]/g, '') });
  const flipSign = (id: string) => {
    const s = (scores[id] ?? '').trim();
    setScore(id, s.startsWith('-') ? s.slice(1) : `-${s}`);
  };

  return (
    <section className="card">
      <h2>{isEdit ? '半荘を直す' : `${session.games.length + 1}半荘目を入力`}</h2>

      <div>
        <div className="label">打つ4人をタップ</div>
        <div className="chips">
          {session.playerIds.map((id) => (
            <button key={id} type="button" className={seats.includes(id) ? 'chip on' : 'chip'} onClick={() => tap(id)}>
              {name(id)}
            </button>
          ))}
          <button type="button" className="chip add" onClick={() => setAdding(!adding)}>
            {adding ? '閉じる' : '＋ メンバー追加'}
          </button>
        </div>
        {notice && <p className="warn">{notice}</p>}
      </div>

      {adding && (
        <div className="addbox">
          {others.length > 0 && (
            <>
              <div className="label">名簿から加える</div>
              <div className="chips">
                {others.map((p) => (
                  <button key={p.id} type="button" className="chip" onClick={() => addAndSelect({ id: p.id, name: p.name })}>
                    ＋ {p.name}
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addNew()}
              placeholder="新しい人の名前"
            />
            <button type="button" className="btn sub" onClick={addNew}>
              加える
            </button>
          </div>
        </div>
      )}

      {seats.length > 0 && (
        <>
          <p className="muted">
            終わったときの持ち点（合計 {total.toLocaleString()} 点）。3人分入れると、残りの1人は自動で入ります。
          </p>
          {seats.map((id) => {
            const isAuto = id === autoId;
            return (
              <div key={id} className="seat">
                <span className="seat-name">{name(id)}</span>
                <div className="row" style={{ flexWrap: 'nowrap', gap: 4 }}>
                  <button type="button" className="btn sub small" onClick={() => flipSign(id)} title="マイナスにする">
                    ±
                  </button>
                  <input
                    inputMode="numeric"
                    className={isAuto ? 'auto' : undefined}
                    value={isAuto ? String(autoScore) : (scores[id] ?? '')}
                    onChange={(e) => setScore(id, e.target.value)}
                    placeholder="25000"
                  />
                </div>
              </div>
            );
          })}
          {autoId && <p className="muted">{name(autoId)} の点数は自動で入れました（直すこともできます）。</p>}
        </>
      )}

      {seats.length > 0 && seats.length < 4 && <p className="muted">あと{4 - seats.length}人選んでください。</p>}
      {gap === 0 &&
        tieGroups.map((g) => {
          const picked = g.ids.filter((id) => tieOrder.includes(id)).sort((a, b) => tieRank(a) - tieRank(b));
          const decided = picked.length >= g.ids.length - 1;
          return (
            <div key={g.score} className="warn">
              <div>
                {g.ids.map(name).join('・')} が同点（{g.score.toLocaleString()}点）です。
                {decided ? '順位：' : '上の順位にする人から順にタップしてください。'}
                {decided &&
                  [...picked, ...g.ids.filter((id) => !picked.includes(id))].map(name).join(' → ')}
              </div>
              <div className="chips" style={{ marginTop: 6, marginBottom: 0 }}>
                {g.ids.map((id) => {
                  const n = picked.indexOf(id);
                  return (
                    <button key={id} type="button" className={n >= 0 ? 'chip on' : 'chip'} onClick={() => tapTie(id)}>
                      {n >= 0 ? `${n + 1}. ` : ''}
                      {name(id)}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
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
  const { rate, chipValue, startChips } = session.rules;
  // 終わったときの枚数の合計は「人数 × 最初の枚数」になるはず（入っていない人は最初の枚数のまま）
  const chipsTotal = session.playerIds.reduce((s, id) => s + (session.chipsEnd[id] ?? startChips), 0);
  const chipsExpected = session.playerIds.length * startChips;

  const setChipsEnd = (id: string, n: number | null) => {
    const next = { ...session.chipsEnd };
    if (n === null) delete next[id];
    else next[id] = n;
    patch({ chipsEnd: next });
  };

  return (
    <section className="card">
      <h2>チップ・精算</h2>
      <div className="label">終わったときのチップの枚数（最初は1人 {startChips} 枚）</div>
      <div className="grid4">
        {session.playerIds.map((id) => {
          const end = session.chipsEnd[id];
          const diff = end === undefined ? null : end - startChips;
          // 空のときは最初の枚数から増やす・減らす
          const step = (d: number) => setChipsEnd(id, Math.max(0, (end ?? startChips) + d));
          return (
            <div key={id} className="field">
              <span>
                {name(id)}
                {diff !== null && (
                  <span className={diff >= 0 ? 'plus' : 'minus'}>
                    （{diff > 0 ? '+' : ''}
                    {diff}枚）
                  </span>
                )}
              </span>
              <div className="stepper">
                <button
                  type="button"
                  className="btn sub"
                  aria-label={`${name(id)}のチップを1枚減らす`}
                  disabled={(end ?? startChips) <= 0}
                  onClick={() => step(-1)}>
                  −
                </button>
                <NumberField value={end ?? null} placeholder={String(startChips)} onChange={(n) => setChipsEnd(id, n)} />
                <button
                  type="button"
                  className="btn sub"
                  aria-label={`${name(id)}のチップを1枚増やす`}
                  onClick={() => step(1)}>
                  ＋
                </button>
              </div>
            </div>
          );
        })}
      </div>
      {chipsTotal !== chipsExpected && (
        <p className="warn">
          チップの合計が {chipsTotal} 枚です（{session.playerIds.length}人 × {startChips}枚 ＝ {chipsExpected}枚 になるはず）。
        </p>
      )}
      <label style={{ maxWidth: 240 }}>
        場代の合計（P）
        <NumberField value={session.fee} emptyValue={0} placeholder="0" onChange={(n) => patch({ fee: n ?? 0 })} />
      </label>
      {session.fee > 0 && (
        <p className="muted">
          {session.games.length > 0
            ? `1半荘あたり ${Math.round(session.fee / session.games.length).toLocaleString()}P（1人 ${Math.round(
                session.fee / session.games.length / 4,
              ).toLocaleString()}P）を、打った人で割ります。`
            : '半荘を記録すると、打った回数に応じて割ります。'}
        </p>
      )}

      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>名前</th>
              <th>半荘</th>
              <th>ポイント</th>
              <th>チップ</th>
              <th>やりとり</th>
              {session.fee > 0 && <th>場代</th>}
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
                  <td className={t.play >= 0 ? 'plus' : 'minus'}>{fmtYen(t.play)}</td>
                  {session.fee > 0 && <td>{t.fee ? `-${t.fee.toLocaleString()}P` : '0P'}</td>}
                  <td className={t.money >= 0 ? 'plus' : 'minus'}>
                    <b>{fmtYen(t.money)}</b>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <p className="muted">
        やりとり ＝ ポイント × {rate}P ＋ チップ × {chipValue}P を{YEN_UNIT}P単位に四捨五入（端数のずれはトップで調整）。
        {session.fee > 0 &&
          ` 収支 ＝ やりとり − 場代。場代も${YEN_UNIT}P単位で、合計が場代とぴったり合うように、いちばん多く打った人で調整します。`}
      </p>

      <Transfers totals={totals.map((t) => ({ id: t.playerId, play: t.play }))} name={name} />
    </section>
  );
}

/** 誰が誰にいくら払うか（なるべく少ない回数で）。場代は店に払うので含めない */
function Transfers({ totals, name }: { totals: { id: string; play: number }[]; name: (id: string) => string }) {
  const payers = totals.filter((b) => b.play < 0).map((b) => ({ id: b.id, v: b.play })).sort((a, b) => a.v - b.v);
  const receivers = totals.filter((b) => b.play > 0).map((b) => ({ id: b.id, v: b.play })).sort((a, b) => b.v - a.v);

  const lines: string[] = [];
  let i = 0;
  let j = 0;
  while (i < payers.length && j < receivers.length) {
    const amount = Math.min(-payers[i].v, receivers[j].v);
    if (amount > 0) lines.push(`${name(payers[i].id)} → ${name(receivers[j].id)}　${amount.toLocaleString()}P`);
    payers[i].v += amount;
    receivers[j].v -= amount;
    if (payers[i].v === 0) i++;
    if (receivers[j].v === 0) j++;
  }

  if (lines.length === 0) return null;
  return (
    <div>
      <div className="label">支払い（場代は別にお店へ）</div>
      {lines.map((l) => (
        <div key={l}>{l}</div>
      ))}
    </div>
  );
}
