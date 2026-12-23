import { OrgUnitType } from '../models/enums';

export type PerformanceBand = 'good' | 'watch' | 'risk' | 'empty';

export interface OrgPerformanceMetrics {
  score: number;
  band: PerformanceBand;
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  lockedUsers: number;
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
