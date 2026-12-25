import { Component, input, output, ViewEncapsulation } from '@angular/core';
import { IconName } from '../icon/icon.component';
import { OrgUnitType } from '../../models/enums';
import { OrgChartNode, OrgTreeNode, PerformanceBand } from '../../utils/org-tree';

@Component({
  selector: 'app-org-chart',
  standalone: false,
  templateUrl: './org-chart.component.html',
  styleUrl: './org-chart.component.css',
  encapsulation: ViewEncapsulation.None,
})
export class OrgChartComponent {
  readonly nodes = input.required<OrgTreeNode<OrgChartNode>[]>();
  readonly variant = input<'structure' | 'performance'>('structure');
  readonly highlightIds = input<ReadonlySet<string> | null>(null);
  readonly edit = output<OrgChartNode>();
  readonly addChild = output<OrgChartNode>();

  nodeIcon(type: OrgUnitType, depth: number): IconName {
    if (depth === 0 || type === OrgUnitType.Organization) return 'building';
    if (type === OrgUnitType.Team) return 'users';
    if (type === OrgUnitType.Branch) return 'globe';
    return 'layers';
  }

  bandLabel(band: PerformanceBand): string {
    switch (band) {
      case 'good':
        return 'Strong';
      case 'watch':
        return 'Watch';
      case 'risk':
        return 'Needs attention';
      default:
        return 'No staff';
    }
  }
}
