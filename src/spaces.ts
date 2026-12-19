// 記録先（個人 or グループ）の切り替え。どのグループに参加しているかは、この端末の中に覚えておく。

import { firebaseConfig } from './firebase-config';

export const PERSONAL = 'personal';

export type GroupRef = { id: string; name: string };

const GROUPS_KEY = 'mahjong-log/groups';
const CURRENT_KEY = 'mahjong-log/current';

/** グループの機能が使えるか（Firebase の設定が入っているか） */
export const groupsEnabled = firebaseConfig !== null;

const isGroupId = (s: string) => /^[A-Za-z0-9]{20,64}$/.test(s);

export function loadGroups(): GroupRef[] {
  try {
    const list = JSON.parse(localStorage.getItem(GROUPS_KEY) ?? '[]') as GroupRef[];
    return Array.isArray(list) ? list.filter((g) => isGroupId(g.id)) : [];
  } catch {
    return [];
  }
}

export function saveGroups(list: GroupRef[]) {
  localStorage.setItem(GROUPS_KEY, JSON.stringify(list));
}

/** 前回開いていた記録先 */
export function loadCurrent(groups: GroupRef[]): string {
  const cur = localStorage.getItem(CURRENT_KEY) ?? PERSONAL;
  return cur === PERSONAL || groups.some((g) => g.id === cur) ? cur : PERSONAL;
}

export function saveCurrent(space: string) {
  localStorage.setItem(CURRENT_KEY, space);
}

/** グループに招待するリンク */
export function groupLink(gid: string): string {
  return `${location.origin}${import.meta.env.BASE_URL}#g=${gid}`;
}

/** リンク（または合言葉そのもの）からグループの id を取り出す */
export function parseGroupId(text: string): string | null {
  const t = text.trim();
  const m = t.match(/[#&?]g=([A-Za-z0-9]+)/);
  const id = m ? m[1] : t;
  return isGroupId(id) ? id : null;
}

/** 開いたアドレスに招待の合言葉（#g=...）があれば取り出し、アドレスからは消す */
export function takeGroupIdFromUrl(): string | null {
  const id = parseGroupId(location.hash);
  if (id) history.replaceState(null, '', location.pathname + location.search);
  return id;
}
