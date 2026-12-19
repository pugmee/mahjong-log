import { useState } from 'react';

import { useData } from './store';
import { SessionList } from './views/SessionList';
import { SessionView } from './views/SessionView';
import { Settings } from './views/Settings';
import { Stats } from './views/Stats';

type Tab = 'sessions' | 'stats' | 'settings';

export default function App() {
  const [data, update] = useData();
  const [tab, setTab] = useState<Tab>('sessions');
  const [openId, setOpenId] = useState<string | null>(null);

  const open = data.sessions.find((s) => s.id === openId) ?? null;

  const go = (t: Tab) => {
    setTab(t);
    setOpenId(null);
  };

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
      <main>
        {tab === 'sessions' &&
          (open ? (
            <SessionView key={open.id} data={data} update={update} session={open} onBack={() => setOpenId(null)} />
          ) : (
            <SessionList data={data} update={update} onOpen={setOpenId} />
          ))}
        {tab === 'stats' && <Stats data={data} />}
        {tab === 'settings' && <Settings data={data} update={update} />}
      </main>
    </>
  );
}
