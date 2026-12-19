import type { FirebaseOptions } from 'firebase/app';

/**
 * Firebase の設定値。Firebase コンソールの「プロジェクトの設定 → マイアプリ」に出ている値を入れる。
 * この値は公開されても問題ない（誰が何をできるかは firestore.rules で決めている）。
 * null のあいだは、グループの機能は使えない。
 */
export const firebaseConfig: FirebaseOptions | null = null;
