import { useEffect, useRef, useState } from 'react';

import type { GroupState } from './cloud';
import type { Update } from './store';
import type { AppData } from './types';

type Cloud = typeof import('./cloud');

export type GroupView =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; name: string; data: AppData; offline: boolean; update: Update };

/** Firebase の部品は大きいので、グループを開いたときに初めて読み込む */
let cloudPromise: Promise<Cloud> | null = null;
export const loadCloud = () => (cloudPromise ??= import('./cloud'));

/**
 * グループの記録。gid が null のあいだは何もしない。
 * 書きかえはすぐ画面に出し（あとから Firebase の内容で上書きされる）、変わったところだけを送る。
 */
export function useGroupData(gid: string | null, onWriteError: (message: string) => void): GroupView {
  const [state, setState] = useState<{ gid: string; s: GroupState } | null>(null);
  const latest = useRef<AppData | null>(null);
  const cloud = useRef<Cloud | null>(null);

  useEffect(() => {
    if (!gid) return;
    let stop: (() => void) | null = null;
    let cancelled = false;
    loadCloud()
      .then((c) => {
        if (cancelled) return;
        cloud.current = c;
        stop = c.subscribeGroup(gid, (s) => {
          if (s.status === 'ready') latest.current = s.data;
          setState({ gid, s });
        });
      })
      .catch((e: unknown) =>
        setState({ gid, s: { status: 'error', reason: 'other', message: `読み込めませんでした（${String(e)}）` } }),
      );
    return () => {
      cancelled = true;
      stop?.();
      latest.current = null;
    };
  }, [gid]);

  if (!gid || !state || state.gid !== gid) return { status: 'loading' };
  const s = state.s;
  if (s.status === 'error') return { status: 'error', message: s.message };

  const update: Update = (fn) => {
    const prev = latest.current;
    if (!prev || !cloud.current) return;
    const next = fn(prev);
    latest.current = next;
    setState({ gid, s: { ...s, data: next } });
    cloud.current.writeGroup(gid, prev, next, (e) => onWriteError(`保存できませんでした（${String(e)}）`));
  };

  return { status: 'ready', name: s.name, data: s.data, offline: s.offline, update };
}
