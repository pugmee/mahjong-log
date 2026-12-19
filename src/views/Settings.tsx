import { useRef, useState, type ReactNode } from 'react';

import { newId } from '../calc';
import { RulesEditor } from '../components/RulesEditor';
import { DEFAULT_RULES, downloadBackup, parseData, type Update } from '../store';
import type { AppData } from '../types';

export function Settings({
  data,
  update,
  groupSettings,
  isGroup,
}: {
  data: AppData;
  update: Update;
  /** グループの設定（作る・参加する・招待する） */
  groupSettings: ReactNode;
  isGroup: boolean;
}) {
  const [newName, setNewName] = useState('');
  const [message, setMessage] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const used = new Set(data.sessions.flatMap((s) => s.playerIds));

  const addPlayer = () => {
    const name = newName.trim();
    if (!name || data.players.some((p) => p.name === name)) return;
    update((d) => ({ ...d, players: [...d.players, { id: newId(), name }] }));
    setNewName('');
  };

  const rename = (id: string, name: string) =>
    update((d) => ({ ...d, players: d.players.map((p) => (p.id === id ? { ...p, name } : p)) }));

  const remove = (id: string) => update((d) => ({ ...d, players: d.players.filter((p) => p.id !== id) }));

  const importFile = async (file: File) => {
    const parsed = parseData(await file.text());
    if (!parsed) return setMessage('このファイルは読み込めませんでした。');
    const where = isGroup ? 'このグループの記録（みんなの記録）' : '今の記録';
    if (!confirm(`${where}を、このファイルの内容に置きかえますか？`)) return;
    update(() => parsed);
    setMessage(`読み込みました（集まり ${parsed.sessions.length} 回分）。`);
  };

  return (
    <>
      {groupSettings}

      <section className="card">
        <h2>メンバー</h2>
        <p className="muted">名前を直すと、過去の記録の表示も変わります。記録があるメンバーは削除できません。</p>
        {data.players.map((p) => (
          <div key={p.id} className="row" style={{ flexWrap: 'nowrap' }}>
            <input value={p.name} onChange={(e) => rename(p.id, e.target.value)} />
            <button className="btn danger small" disabled={used.has(p.id)} onClick={() => remove(p.id)}>
              削除
            </button>
          </div>
        ))}
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addPlayer()}
            placeholder="新しいメンバーの名前"
          />
          <button className="btn sub" onClick={addPlayer}>
            追加
          </button>
        </div>
      </section>

      <section className="card">
        <h2>いつものルール</h2>
        <p className="muted">新しい集まりを始めるときに使われます。過去の集まりのルールは変わりません。</p>
        <RulesEditor rules={data.defaultRules} onChange={(defaultRules) => update((d) => ({ ...d, defaultRules }))} />
        <button className="btn sub" onClick={() => update((d) => ({ ...d, defaultRules: DEFAULT_RULES }))}>
          最初の設定にもどす
        </button>
      </section>

      <section className="card">
        <h2>バックアップ</h2>
        <p className="muted">
          {isGroup
            ? 'グループの記録はネット上に保存されています。念のため、ときどきファイルに書き出しておくと安心です。'
            : '記録はこのブラウザの中だけに保存されています。ブラウザのデータを消すと記録も消えるので、ときどきファイルに書き出しておいてください。'}
        </p>
        <div className="row">
          <button className="btn" onClick={() => downloadBackup(data)}>
            ファイルに書き出す
          </button>
          <button className="btn sub" onClick={() => fileRef.current?.click()}>
            ファイルから読み込む
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importFile(f);
              e.target.value = '';
            }}
          />
        </div>
        {message && <p className="muted">{message}</p>}
      </section>
    </>
  );
}
