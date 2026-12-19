import { useState } from 'react';

const parse = (t: string): number | null => {
  if (t === '' || t === '-') return null;
  const n = Number(t);
  return Number.isNaN(n) ? null : n;
};

/**
 * 数字の入力欄。空にできる。
 * 打っている途中の文字（空や「-」）は手元で持ち、親には数字だけを渡す。
 */
export function NumberField({
  value,
  onChange,
  placeholder,
  signed = false,
  emptyValue = null,
}: {
  value: number | null;
  onChange: (n: number | null) => void;
  placeholder?: string;
  /** マイナスを入れられるようにする（iPad の数字だけのキーボードにはマイナスがないので、普通のキーボードにする） */
  signed?: boolean;
  /** 空にしたとき親に渡す値（ルールの欄は 0、終わったときのチップは null など） */
  emptyValue?: number | null;
}) {
  const [text, setText] = useState(value === null || value === emptyValue ? '' : String(value));

  // 外で値が変わったとき（ほかの所で直した、など）は表示も合わせる
  const current = parse(text) ?? emptyValue;
  if (current !== value) setText(value === null ? '' : String(value));

  return (
    <input
      inputMode={signed ? 'text' : 'numeric'}
      value={text}
      placeholder={placeholder}
      onChange={(e) => {
        const t = e.target.value.replace(signed ? /[^\d-]/g : /\D/g, '');
        setText(t);
        onChange(parse(t) ?? emptyValue);
      }}
    />
  );
}
