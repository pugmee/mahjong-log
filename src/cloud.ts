// グループの記録を Firebase（Firestore）に置いて、みんなで読み書きする。
// 個人モードでは読み込まない（App から import() で必要なときだけ読む）。
//
// 置き方（グループの合言葉 = gid）:
//   groups/{gid}                    { name, defaultRules, createdAt }
//   groups/{gid}/players/{playerId} { name, order }
//   groups/{gid}/sessions/{id}      { date, place, playerIds, rules, chipsEnd, fee, memo }
//   groups/{gid}/games/{gameId}     { sessionId, createdAt, results }
// 半荘やメンバーを1件ずつ別に置くので、2人が同時に別の半荘を入れても消し合わない。

import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  signInAnonymously,
} from 'firebase/auth';
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteField,
  doc,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  serverTimestamp,
  writeBatch,
  type DocumentData,
  type DocumentReference,
  type Firestore,
} from 'firebase/firestore';

import { firebaseConfig } from './firebase-config';
import type { AppData, Game, Player, Rules, Session } from './types';

// ------------------------------------------------------------ 準備

let db: Firestore | null = null;
let signedIn: Promise<void> | null = null;

/** Firebase を使う準備。ログインは名前なし（匿名）で、端末に覚えておく */
function init(): { db: Firestore; signedIn: Promise<void> } {
  if (!firebaseConfig) throw new Error('Firebase の設定がありません');
  if (!db || !signedIn) {
    const app = initializeApp(firebaseConfig);
    // 電波がないときも読み書きできるように、端末の中にも保存しておく
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
    // getAuth は Safari で、ログイン画面用の部品（別サイトの iframe）を先に読み込もうとして止まることがある。
    // 匿名ログインしか使わないので、その部品なしで準備する
    const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
    signedIn = new Promise((resolve, reject) => {
      const stop = onAuthStateChanged(auth, (user) => {
        if (user) {
          stop();
          resolve();
        } else {
          signInAnonymously(auth).catch((e: unknown) => {
            stop();
            reject(e);
          });
        }
      });
    });
  }
  return { db, signedIn };
}

/** 推測されない長い合言葉（英数字 24 文字、約 140 ビット） */
function newGroupId(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

const groupRef = (gid: string) => doc(init().db, 'groups', gid);
const sub = (gid: string, name: string, id: string) => doc(init().db, 'groups', gid, name, id);

// ------------------------------------------------------------ 読む

export type GroupState =
  | { status: 'ready'; name: string; data: AppData; offline: boolean }
  | { status: 'error'; reason: 'notFound' | 'offlineFirst' | 'denied' | 'other'; message: string };

type PlayerDoc = { name: string; order: number };
type SessionDoc = Omit<Session, 'id' | 'games'>;
type GameDoc = Omit<Game, 'id'> & { sessionId: string };

/** グループの記録を見張り、変わるたびに onChange を呼ぶ。止めるときは返り値を呼ぶ */
export function subscribeGroup(gid: string, onChange: (s: GroupState) => void): () => void {
  const { db, signedIn } = init();
  let group: { name: string; defaultRules: Rules } | null = null;
  let groupExists: boolean | null = null;
  let players: (Player & { order: number })[] | null = null;
  let sessions: (SessionDoc & { id: string })[] | null = null;
  let games: (GameDoc & { id: string })[] | null = null;
  let fromCache = true;
  const stops: (() => void)[] = [];
  let stopped = false;

  const emit = () => {
    if (groupExists === false) {
      onChange(
        fromCache
          ? { status: 'error', reason: 'offlineFirst', message: 'はじめて開くグループは、ネットにつながった状態で開いてください。' }
          : { status: 'error', reason: 'notFound', message: 'このグループは見つかりませんでした。リンクが正しいか確かめてください。' },
      );
      return;
    }
    if (!group || !players || !sessions || !games) return;
    const data: AppData = {
      version: 2,
      defaultRules: group.defaultRules,
      players: [...players].sort((a, b) => a.order - b.order).map(({ id, name }) => ({ id, name })),
      sessions: sessions.map((s) => ({
        ...s,
        games: games!
          .filter((g) => g.sessionId === s.id)
          .sort((a, b) => a.createdAt - b.createdAt)
          .map(({ sessionId: _sessionId, ...g }) => g),
      })),
    };
    onChange({ status: 'ready', name: group.name, data, offline: fromCache });
  };

  const fail = (e: { code?: string; message?: string }) => {
    if (stopped) return;
    const denied = e.code === 'permission-denied';
    onChange({
      status: 'error',
      reason: denied ? 'denied' : 'other',
      message: denied ? 'このグループを開く権限がありません。' : `読み込めませんでした（${e.message ?? e.code ?? '不明なエラー'}）`,
    });
  };

  // ログインが終わってから見張る（電波がなくても、前にログインしていれば端末に覚えている）
  signedIn
    .catch(() => undefined)
    .then(() => {
      if (stopped) return;
      const base = ['groups', gid] as const;
      stops.push(
        onSnapshot(
          doc(db, ...base),
          { includeMetadataChanges: true },
          (snap) => {
            fromCache = snap.metadata.fromCache;
            groupExists = snap.exists();
            const d = snap.data();
            group = d ? { name: String(d.name ?? ''), defaultRules: d.defaultRules as Rules } : null;
            emit();
          },
          fail,
        ),
        onSnapshot(
          collection(db, ...base, 'players'),
          (snap) => {
            players = snap.docs.map((d) => ({ id: d.id, ...(d.data() as PlayerDoc) }));
            emit();
          },
          fail,
        ),
        onSnapshot(
          collection(db, ...base, 'sessions'),
          (snap) => {
            sessions = snap.docs.map((d) => ({ id: d.id, ...(d.data() as SessionDoc) }));
            emit();
          },
          fail,
        ),
        onSnapshot(
          collection(db, ...base, 'games'),
          (snap) => {
            games = snap.docs.map((d) => ({ id: d.id, ...(d.data() as GameDoc) }));
            emit();
          },
          fail,
        ),
      );
    });

  return () => {
    stopped = true;
    stops.forEach((s) => s());
  };
}

// ------------------------------------------------------------ 書く

/** 書き込みをまとめて送る（1回 500 件までなので分ける）。電波がないときは端末に置いておき、つながったら送られる */
class Writer {
  private batches: ReturnType<typeof writeBatch>[] = [];
  private count = 0;
  private db: Firestore;
  constructor(db: Firestore) {
    this.db = db;
  }
  private batch() {
    if (this.batches.length === 0 || this.count >= 450) {
      this.batches.push(writeBatch(this.db));
      this.count = 0;
    }
    this.count++;
    return this.batches[this.batches.length - 1];
  }
  set(ref: DocumentReference, data: DocumentData) {
    this.batch().set(ref, data);
  }
  update(ref: DocumentReference, data: DocumentData) {
    this.batch().update(ref, data);
  }
  delete(ref: DocumentReference) {
    this.batch().delete(ref);
  }
  /** 送る。送り終わるのは電波があるとき。失敗したときだけ onError を呼ぶ */
  commit(onError: (e: unknown) => void) {
    // はじめての端末では、ログインが済む前に送ると断られるので待つ
    const batches = this.batches;
    init()
      .signedIn.then(() => Promise.all(batches.map((b) => b.commit())))
      .catch(onError);
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const sessionDoc = (s: Session): SessionDoc => {
  const { id: _id, games: _games, ...rest } = s;
  return rest;
};

/** 変わる前と後を比べて、変わったところだけを書き込む */
function diff(w: Writer, gid: string, prev: AppData, next: AppData) {
  if (!same(prev.defaultRules, next.defaultRules)) w.update(groupRef(gid), { defaultRules: next.defaultRules });

  // メンバー
  const prevPlayers = new Map(prev.players.map((p) => [p.id, p]));
  const nextIds = new Set(next.players.map((p) => p.id));
  next.players.forEach((p, i) => {
    const old = prevPlayers.get(p.id);
    if (!old) w.set(sub(gid, 'players', p.id), { name: p.name, order: Date.now() + i });
    else if (old.name !== p.name) w.update(sub(gid, 'players', p.id), { name: p.name });
  });
  for (const p of prev.players) if (!nextIds.has(p.id)) w.delete(sub(gid, 'players', p.id));

  // 集まり（半荘以外）
  const prevSessions = new Map(prev.sessions.map((s) => [s.id, s]));
  const nextSessionIds = new Set(next.sessions.map((s) => s.id));
  for (const s of next.sessions) {
    const ref = sub(gid, 'sessions', s.id);
    const old = prevSessions.get(s.id);
    if (!old) {
      w.set(ref, sessionDoc(s));
      continue;
    }
    const fields: DocumentData = {};
    for (const key of ['date', 'place', 'rules', 'fee', 'memo'] as const) {
      if (!same(old[key], s[key])) fields[key] = s[key];
    }
    // チップは人ごとに書く（2人が別の人のチップを同時に入れても消し合わない）
    for (const pid of new Set([...Object.keys(old.chipsEnd), ...Object.keys(s.chipsEnd)])) {
      if (old.chipsEnd[pid] !== s.chipsEnd[pid]) {
        fields[`chipsEnd.${pid}`] = s.chipsEnd[pid] === undefined ? deleteField() : s.chipsEnd[pid];
      }
    }
    if (Object.keys(fields).length > 0) w.update(ref, fields);
    // 参加者は足す・外すで書く（2人が同時に別の人を加えても消し合わない）
    const added = s.playerIds.filter((id) => !old.playerIds.includes(id));
    const removed = old.playerIds.filter((id) => !s.playerIds.includes(id));
    if (added.length) w.update(ref, { playerIds: arrayUnion(...added) });
    if (removed.length) w.update(ref, { playerIds: arrayRemove(...removed) });
  }
  for (const s of prev.sessions) if (!nextSessionIds.has(s.id)) w.delete(sub(gid, 'sessions', s.id));

  // 半荘
  const prevGames = new Map(prev.sessions.flatMap((s) => s.games.map((g) => [g.id, { ...g, sessionId: s.id }] as const)));
  const nextGames = new Map(next.sessions.flatMap((s) => s.games.map((g) => [g.id, { ...g, sessionId: s.id }] as const)));
  for (const [id, g] of nextGames) {
    if (!same(prevGames.get(id), g)) {
      const { id: _id, ...rest } = g;
      w.set(sub(gid, 'games', id), rest);
    }
  }
  for (const id of prevGames.keys()) if (!nextGames.has(id)) w.delete(sub(gid, 'games', id));
}

/** グループの記録を書きかえる */
export function writeGroup(gid: string, prev: AppData, next: AppData, onError: (e: unknown) => void) {
  const w = new Writer(init().db);
  diff(w, gid, prev, next);
  w.commit(onError);
}

/** グループを作る。initial を最初の記録にする（個人の記録をコピーするときなど）。合言葉を返す */
export function createGroup(name: string, initial: AppData, onError: (e: unknown) => void): string {
  const gid = newGroupId();
  const w = new Writer(init().db);
  w.set(groupRef(gid), { name, defaultRules: initial.defaultRules, createdAt: serverTimestamp() });
  diff(w, gid, { ...initial, players: [], sessions: [] }, initial);
  w.commit(onError);
  return gid;
}

/** グループの名前を変える */
export function renameGroup(gid: string, name: string, onError: (e: unknown) => void) {
  const w = new Writer(init().db);
  w.update(groupRef(gid), { name });
  w.commit(onError);
}
