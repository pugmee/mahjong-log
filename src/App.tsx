import { useEffect, useState } from 'react';

import { GroupSettings } from './components/GroupSettings';
import { groupsEnabled, loadCurrent, loadGroups, PERSONAL, saveCurrent, saveGroups, takeGroupIdFromUrl, type GroupRef } from './spaces';
import { useData } from './store';
import type { AppData } from './types';
import { loadCloud, useGroupData } from './useGroupData';
import { SessionList } from './views/SessionList';
import { SessionView } from './views/SessionView';
import { Settings } from './views/Settings';
import { Stats } from './views/Stats';

type Tab = 'sessions' | 'stats' | 'settings';

// 招待リンク（…#g=合言葉）から開かれたら、そのグループに参加する。アプリを開いたときに1回だけ見る
const invitedId = takeGroupIdFromUrl();

function initialSpaces(): { groups: GroupRef[]; space: string } {
  let groups = loadGroups();
  if (invitedId) {
    if (!groups.some((g) => g.id === invitedId)) {
      groups = [...groups, { id: invitedId, name: '新しいグループ' }];
      saveGroups(groups);
    }
    saveCurrent(invitedId);
  }
  return { groups, space: loadCurrent(groups) };
}

export default function App() {
  const [personalData, personalUpdate] = useData();
  const [init] = useState(initialSpaces);
  const [savedGroups, setGroups] = useState<GroupRef[]>(init.groups);
  const [space, setSpace] = useState<string>(init.space);
  const [writeError, setWriteError] = useState('');

  const [tab, setTab] = useState<Tab>('sessions');
  const [openId, setOpenId] = useState<string | null>(null);

  const isGroup = space !== PERSONAL;
  const group = useGroupData(isGroup ? space : null, setWriteError);

  // 開いているグループの名前は、読み込んだ最新の名前を使う（参加したばかりのときや、だれかが名前を変えたとき）
  const loadedName = group.status === 'ready' ? group.name : null;
  const groups = savedGroups.map((g) => (g.id === space && loadedName !== null ? { ...g, name: loadedName } : g));
  const groupName = groups.find((g) => g.id === space)?.name ?? '';

  // その名前を、この端末にも覚えておく
  useEffect(() => {
    if (!isGroup || loadedName === null) return;
    const list = loadGroups();
    if (list.find((g) => g.id === space)?.name === loadedName) return;
    saveGroups(list.map((g) => (g.id === space ? { ...g, name: loadedName } : g)));
  }, [isGroup, space, loadedName]);

  const switchTo = (s: string) => {
    setSpace(s);
    saveCurrent(s);
    setOpenId(null);
    setWriteError('');
  };

  const addGroup = (g: GroupRef) => {
    const next = groups.some((x) => x.id === g.id) ? groups : [...groups, g];
    setGroups(next);
    saveGroups(next);
    switchTo(g.id);
    setTab('sessions');
  };

  const leaveGroup = (gid: string) => {
    const next = groups.filter((g) => g.id !== gid);
    setGroups(next);
    saveGroups(next);
    if (space === gid) switchTo(PERSONAL);
  };

  const createGroup = async (name: string, initial: AppData) => {
    const cloud = await loadCloud();
    const gid = cloud.createGroup(name, initial, (e) => setWriteError(`グループを作れませんでした（${String(e)}）`));
    addGroup({ id: gid, name });
  };

  const renameGroup = async (name: string) => {
    if (!isGroup) return;
    const cloud = await loadCloud();
    cloud.renameGroup(space, name, (e) => setWriteError(`名前を変えられませんでした（${String(e)}）`));
  };

  const go = (t: Tab) => {
    setTab(t);
    setOpenId(null);
  };

  // 今の記録先のデータ
  const current: { data: AppData; update: typeof personalUpdate } | null = !isGroup
    ? { data: personalData, update: personalUpdate }
    : group.status === 'ready'
      ? { data: group.data, update: group.update }
      : null;
  const open = current?.data.sessions.find((s) => s.id === openId) ?? null;

  const groupSettings = (
    <GroupSettings
      personalData={personalData}
      groups={groups}
      space={space}
      groupName={group.status === 'ready' ? group.name : groupName}
      onCreate={createGroup}
      onJoin={(id) => addGroup({ id, name: '新しいグループ' })}
      onLeave={leaveGroup}
      onRename={renameGroup}
    />
  );

  return (
    <>
      <header className="topbar">
        <h1>麻雀成績</h1>
        <nav>
          <button className={tab === 'sessions' ? 'on' : ''} onClick={() => go('sessions')}>
            記録
          </button>
          <button className={tab === 'stats' ? 'on' : ''} onClick={() => go('stats')}>
            成績
          </button>
          <button className={tab === 'settings' ? 'on' : ''} onClick={() => go('settings')}>
            設定
          </button>
        </nav>
      </header>

      {(groupsEnabled || groups.length > 0) && (
        <div className="spacebar">
          <label>
            記録先
            <select value={space} onChange={(e) => switchTo(e.target.value)}>
              <option value={PERSONAL}>個人（この端末だけ）</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  グループ：{g.name}
                </option>
              ))}
            </select>
          </label>
          {isGroup && group.status === 'ready' && group.offline && <span className="badge">オフライン</span>}
        </div>
      )}

      <main>
        {writeError && <p className="warn">{writeError}</p>}

        {!current ? (
          <section className="card">
            {group.status === 'error' ? (
              <>
                <p className="warn">{group.message}</p>
                <div className="row">
                  <button className="btn sub" onClick={() => switchTo(PERSONAL)}>
                    個人の記録にもどる
                  </button>
                  <button className="btn danger" onClick={() => leaveGroup(space)}>
                    このグループを一覧から消す
                  </button>
                </div>
              </>
            ) : (
              <p className="muted">グループの記録を読み込んでいます…</p>
            )}
          </section>
        ) : (
          <>
            {tab === 'sessions' &&
              (open ? (
                <SessionView
                  key={open.id}
                  data={current.data}
                  update={current.update}
                  session={open}
                  onBack={() => setOpenId(null)}
                />
              ) : (
                <SessionList data={current.data} update={current.update} onOpen={setOpenId} />
              ))}
            {tab === 'stats' && <Stats data={current.data} />}
            {tab === 'settings' && (
              <Settings data={current.data} update={current.update} groupSettings={groupSettings} isGroup={isGroup} />
            )}
          </>
        )}
        {!current && tab === 'settings' && groupSettings}
      </main>
    </>
  );
}
