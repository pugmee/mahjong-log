import { useState } from 'react';

import { newId } from '../calc';
import type { Update } from '../store';
import type { AppData } from '../types';

/** メンバーを選ぶ。名簿にいない人はその場で追加できる */
export function PlayerPicker({
  data,
  update,
  selected,
  onChange,
}: {
  data: AppData;
  update: Update;
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const [newName, setNewName] = useState('');

  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  const add = () => {
    const name = newName.trim();
    if (!name) return;
    const existing = data.players.find((p) => p.name === name);
    if (existing) {
      if (!selected.includes(existing.id)) onChange([...selected, existing.id]);
    } else {
      const id = newId();
      update((d) => ({ ...d, players: [...d.players, { id, name }] }));
      onChange([...selected, id]);
    }
    setNewName('');
  };

  return (
    <div className="stack">
      {data.players.length > 0 && (
        <div className="chips">
          {data.players.map((p) => (
            <button
              key={p.id}
              type="button"
              className={selected.includes(p.id) ? 'chip on' : 'chip'}
              onClick={() => toggle(p.id)}>
              {p.name}
            </button>
          ))}
        </div>
      )}
      <div className="row">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          placeholder="新しいメンバーの名前"
          style={{ flex: 1 }}
        />
        <button type="button" className="btn sub" onClick={add}>
          追加
        </button>
      </div>
    </div>
  );
}
