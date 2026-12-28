import { naturalOrder } from './natural-order';

export interface AreaOptionGroup<T> {
  /** The parent area's path, e.g. "Bole" or "Bole › Woreda 03"; null for top-level areas, listed first. */
  heading: string | null;
  items: T[];
}

/**
 * Service areas under their parent area, for dropdowns that show each parent as a heading.
 * Top-level areas come first, then one group per parent in tree order, e.g. Bole's woredas,
 * then the kebeles of each Bole woreda, then the next sub-city.
 */
export function groupAreasByParent<T extends { id: string; parentId: string | null; name: string }>(
  areas: readonly T[],
): AreaOptionGroup<T>[] {
  const ids = new Set(areas.map((a) => a.id));
  const children = new Map<string | null, T[]>();
  for (const area of areas) {
    const key = area.parentId && ids.has(area.parentId) ? area.parentId : null;
    let list = children.get(key);
    if (!list) children.set(key, (list = []));
    list.push(area);
  }
  for (const list of children.values()) list.sort((a, b) => naturalOrder.compare(a.name, b.name));

  const top = children.get(null) ?? [];
  const groups: AreaOptionGroup<T>[] = top.length ? [{ heading: null, items: top }] : [];
  const addGroups = (area: T, path: string): void => {
    const kids = children.get(area.id);
    if (!kids) return;
    groups.push({ heading: path, items: kids });
    for (const kid of kids) addGroups(kid, `${path} › ${kid.name}`);
  };
  for (const area of top) addGroups(area, area.name);
  return groups;
}
