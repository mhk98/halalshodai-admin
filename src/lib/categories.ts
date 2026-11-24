import type { Category } from '../types';

/** Flatten a flat category list into [{ id, label }] ordered as a tree with indentation. */
export function categoryOptions(flat: Category[], lang: 'bn' | 'en' = 'bn', excludeId?: number) {
  const children = new Map<number | null, Category[]>();
  for (const c of flat) {
    const key = c.parentId ?? null;
    if (!children.has(key)) children.set(key, []);
    children.get(key)!.push(c);
  }
  for (const list of children.values()) list.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));

  const out: { id: number; label: string; depth: number }[] = [];
  const walk = (parentId: number | null, depth: number) => {
    for (const c of children.get(parentId) ?? []) {
      if (c.id === excludeId) continue; // also skips its subtree (prevents cycles in the UI)
      const name = lang === 'bn' && c.nameBn ? c.nameBn : c.name;
      out.push({ id: c.id, label: `${'— '.repeat(depth)}${name}`, depth });
      walk(c.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}
