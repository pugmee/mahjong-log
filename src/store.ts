import { useEffect, useState } from 'react';

import type { AppData, Rules, Session } from './types';

// 保存場所の名前。変えると今までの記録が読めなくなるので、データの形が変わってもこのままにする
const STORAGE_KEY = 'mahjong-log/v1';

export const DEFAULT_RULES: Rules = {
  startPoints: 25000,
  returnPoints: 30000,
  uma: [30, 10, -10, -30],
  rounding: 'none',
  rate: 50,
  chipValue: 100,
  startChips: 20,
};

const emptyData = (): AppData => ({ version: 2, players: [], sessions: [], defaultRules: DEFAULT_RULES });

/** 前の版（version 1）のデータ。チップは増減で持っていて、最初の枚数がなかった */
type V1Rules = Omit<Rules, 'startChips'>;
type V1Data = {
  version: 1;
  players: AppData['players'];
  defaultRules: V1Rules;
  sessions: (Omit<Session, 'rules' | 'chipsEnd'> & { rules: V1Rules; chips: Record<string, number> })[];
};

/** 前の版のデータを今の形に直す。チップは「最初の枚数 + 増減」を終わったときの枚数にする */
function migrate(d: V1Data | AppData): AppData {
  if (d.version === 2) return d;
  const start = DEFAULT_RULES.startChips;
  return {
    version: 2,
    players: d.players,
    defaultRules: { ...d.defaultRules, startChips: start },
    sessions: d.sessions.map(({ chips, ...s }) => ({
      ...s,
      rules: { ...s.rules, startChips: start },
      chipsEnd: Object.fromEntries(
        Object.entries(chips)
          .filter(([, n]) => n !== 0)
          .map(([id, n]) => [id, start + n]),
      ),
    })),
  };
}

/** 読み込んだ JSON が使えるデータか、ざっくり確かめて今の形にする */
export function parseData(text: string): AppData | null {
  try {
    const d = JSON.parse(text) as V1Data | AppData;
    if ((d.version === 1 || d.version === 2) && Array.isArray(d.players) && Array.isArray(d.sessions) && d.defaultRules)
      return migrate(d);
  } catch {
    // 下で null
  }
  return null;
}

function load(): AppData {
  const raw = localStorage.getItem(STORAGE_KEY);
  return (raw && parseData(raw)) || emptyData();
}

export type Update = (fn: (d: AppData) => AppData) => void;

/** アプリ全体のデータ。変わるたびにブラウザに保存する */
export function useData(): [AppData, Update] {
  const [data, setData] = useState<AppData>(load);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }, [data]);
  return [data, setData];
}

/** バックアップ用に JSON ファイルとしてダウンロードする */
export function downloadBackup(data: AppData) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `mahjong-log-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
