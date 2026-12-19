import { useEffect, useState } from 'react';

import type { AppData, Rules } from './types';

const STORAGE_KEY = 'mahjong-log/v1';

export const DEFAULT_RULES: Rules = {
  startPoints: 25000,
  returnPoints: 30000,
  uma: [30, 10, -10, -30],
  rounding: 'none',
  rate: 50,
  chipValue: 100,
};

const emptyData = (): AppData => ({ version: 1, players: [], sessions: [], defaultRules: DEFAULT_RULES });

/** 読み込んだ JSON が使えるデータか、ざっくり確かめる */
export function parseData(text: string): AppData | null {
  try {
    const d = JSON.parse(text) as AppData;
    if (d.version === 1 && Array.isArray(d.players) && Array.isArray(d.sessions) && d.defaultRules) return d;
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
