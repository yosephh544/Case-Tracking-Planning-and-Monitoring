import { UnitOption } from '../models/admin.models';
import { OrgUnitType } from '../models/enums';
import { naturalOrder } from './natural-order';

export type PerformanceBand = 'good' | 'watch' | 'risk' | 'empty';

export interface OrgPerformanceMetrics {
  score: number;
  band: PerformanceBand;
  assignedJobs?: number;
  completedJobs?: number;
  totalUsers?: number;
  activeUsers?: number;
  inactiveUsers?: number;
  lockedUsers?: number;
}

export interface OrgChartNode {
  id: string;
  parentUnitId: string | null;
  name: string;
  unitType: OrgUnitType;
  path: string;
  performance?: OrgPerformanceMetrics;
}

export interface OrgTreeNode<T extends { id: string; parentUnitId: string | null; name: string }> {
  unit: T;
  children: OrgTreeNode<T>[];
  depth: number;
}

export function buildOrgTree<T extends { id: string; parentUnitId: string | null; name: string }>(
  units: readonly T[],
): OrgTreeNode<T>[] {
  const nodes = new Map<string, OrgTreeNode<T>>();
  for (const unit of units) {
    nodes.set(unit.id, { unit, children: [], depth: 0 });
  }

  const roots: OrgTreeNode<T>[] = [];
  for (const node of nodes.values()) {
    const parent = node.unit.parentUnitId ? nodes.get(node.unit.parentUnitId) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }

  const order = (list: OrgTreeNode<T>[], depth: number): void => {
    list.sort((a, b) => a.unit.name.localeCompare(b.unit.name));
    for (const node of list) {
      node.depth = depth;
      order(node.children, depth + 1);
    }
  };
  order(roots, 0);
  return roots;
}

export interface UnitOptionGroup {
  /** Null for units without a parent: they are listed first, without a heading. */
  parentName: string | null;
  units: UnitOption[];
}

/**
 * Units under their parent unit's name, for dropdowns that show each parent as a heading.
 * Parentless units come first, then the top unit's own children, then the other parents A–Z.
 */
export function groupUnitsByParent(units: readonly UnitOption[]): UnitOptionGroup[] {
  const groups = new Map<string, UnitOption[]>();
  for (const unit of units) {
    const key = unit.parentName ?? '';
    let list = groups.get(key);
    if (!list) groups.set(key, (list = []));
    list.push(unit);
  }
  const tops = new Set(units.filter((u) => !u.parentName).map((u) => u.name));
  const rank = (parent: string) => (parent === '' ? 0 : tops.has(parent) ? 1 : 2);
  return [...groups]
    .sort(([a], [b]) => rank(a) - rank(b) || naturalOrder.compare(a, b))
    .map(([parent, list]) => ({
      parentName: parent || null,
      units: list.sort((a, b) => naturalOrder.compare(a.name, b.name)),
    }));
}
