import { useState } from 'react';

import { groupLink, groupsEnabled, parseGroupId, PERSONAL, type GroupRef } from '../spaces';
import { DEFAULT_RULES } from '../store';
import type { AppData } from '../types';

type Props = {
  personalData: AppData;
  groups: GroupRef[];
  space: string;
  groupName: string;
  onCreate: (name: string, initial: AppData) => Promise<void>;
  onJoin: (gid: string) => void;
  onLeave: (gid: string) => void;
  onRename: (name: string) => Promise<void>;
};

/** グループで使うための設定（作る・参加する・招待する） */
export function GroupSettings({ personalData, groups, space, groupName, onCreate, onJoin, onLeave, onRename }: Props) {
  if (!groupsEnabled) {
    return (
      <section className="card">
        <h2>グループで使う</h2>
        <p className="muted">準備中です（Firebase の設定がまだ入っていません）。</p>
      </section>
    );
  }

  return (
    <>
      {space !== PERSONAL && (
        <CurrentGroup key={space} gid={space} name={groupName} onRename={onRename} onLeave={() => onLeave(space)} />
      )}
      <CreateGroup personalData={personalData} onCreate={onCreate} />
      <JoinGroup groups={groups} onJoin={onJoin} />
    </>
  );
}

function CurrentGroup({
  gid,
  name,
  onRename,
  onLeave,
}: {
  gid: string;
  name: string;
  onRename: (name: string) => Promise<void>;
  onLeave: () => void;
}) {
  const [newName, setNewName] = useState(name);
  const [message, setMessage] = useState('');
  const link = groupLink(gid);

  const share = async () => {
    const text = `麻雀成績「${name}」の記録です。開いて使ってください。\n${link}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `麻雀成績：${name}`, text, url: link });
        return;
      } catch {
        // 閉じられたときなど。下でコピーする
      }
    }
    await copy();
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setMessage('リンクをコピーしました。グループの LINE に貼ってください。');
    } catch {
      setMessage('コピーできませんでした。下のリンクを長押ししてコピーしてください。');
    }
  };

  return (
    <section className="card">
      <h2>このグループ</h2>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <input value={newName} onChange={(e) => setNewName(e.target.value)} />
        <button
          className="btn sub"
          disabled={!newName.trim() || newName.trim() === name}
          onClick={() => void onRename(newName.trim())}>
          名前を変える
        </button>
      </div>

      <div>
        <div className="label">招待リンク（このリンクを知っている人は、誰でも記録を見たり直したりできます）</div>
        <div className="linkbox">{link}</div>
      </div>
      <div className="row">
        <button className="btn" onClick={() => void share()}>
          LINE などで送る
        </button>
        <button className="btn sub" onClick={() => void copy()}>
          リンクをコピー
        </button>
      </div>
      {message && <p className="muted">{message}</p>}
      <p className="muted">
        LINE でリンクを押すと LINE の中のブラウザで開きます。右上のメニューから「Safari で開く」を選び、ホーム画面に追加して使ってください。
        ホーム画面のアプリでこのグループが出ないときは、「設定 → リンクでグループに参加」にリンクを貼ってください。
      </p>

      <button
        className="btn danger small"
        onClick={() => {
          if (confirm('この端末の一覧から、このグループを外しますか？（記録は消えません。リンクがあればまた参加できます）')) onLeave();
        }}>
        この端末の一覧から外す
      </button>
    </section>
  );
}

function CreateGroup({
  personalData,
  onCreate,
}: {
  personalData: AppData;
  onCreate: (name: string, initial: AppData) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [copyPersonal, setCopyPersonal] = useState(false);
  const [busy, setBusy] = useState(false);
  const hasPersonal = personalData.sessions.length > 0 || personalData.players.length > 0;

  const create = async () => {
    setBusy(true);
    const initial: AppData = copyPersonal
      ? personalData
      : { version: 2, players: [], sessions: [], defaultRules: personalData.defaultRules ?? DEFAULT_RULES };
    await onCreate(name.trim(), initial);
    setName('');
    setBusy(false);
  };

  return (
    <section className="card">
      <h2>グループを作る</h2>
      <p className="muted">
        作ったグループの記録はネット上（Firebase）に保存され、招待リンクを送った人と一緒に入力できます。作るときはネットにつながっていてください。
      </p>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="グループの名前　例：金曜麻雀" />
      {hasPersonal && (
        <label className="check">
          <input type="checkbox" checked={copyPersonal} onChange={(e) => setCopyPersonal(e.target.checked)} />
          個人の記録（集まり {personalData.sessions.length} 回分とメンバー）をコピーして始める
        </label>
      )}
      <button className="btn" disabled={!name.trim() || busy} onClick={() => void create()}>
        グループを作る
      </button>
    </section>
  );
}

function JoinGroup({ groups, onJoin }: { groups: GroupRef[]; onJoin: (gid: string) => void }) {
  const [text, setText] = useState('');
  const [message, setMessage] = useState('');

  const join = () => {
    const gid = parseGroupId(text);
    if (!gid) return setMessage('リンクを読み取れませんでした。招待リンクをそのまま貼ってください。');
    if (groups.some((g) => g.id === gid)) setMessage('このグループにはもう参加しています。');
    onJoin(gid);
    setText('');
  };

  return (
    <section className="card">
      <h2>リンクでグループに参加</h2>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="招待リンクを貼る" />
        <button className="btn sub" disabled={!text.trim()} onClick={join}>
          参加
        </button>
      </div>
      {message && <p className="muted">{message}</p>}
    </section>
  );
}
