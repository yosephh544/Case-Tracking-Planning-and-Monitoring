import { Component, input, output } from '@angular/core';
import { IconName } from '../icon/icon.component';
import { OrgUnitType } from '../../models/enums';
import { OrgChartNode, OrgTreeNode, PerformanceBand } from '../../utils/org-tree';

@Component({
  selector: 'app-org-chart',
  standalone: false,
  template: `
    <div
      class="org-chart"
      [class.is-performance]="variant() === 'performance'"
      role="tree"
      [attr.aria-label]="variant() === 'performance' ? 'Organization performance organogram' : 'Organization structure organogram'"
    >
      <ul class="org-tree">
        <ng-container *ngTemplateOutlet="branch; context: { $implicit: nodes(), depth: 0 }"></ng-container>
      </ul>
    </div>

    <ng-template #branch let-list let-depth="depth">
      @for (node of list; track node.unit.id) {
        <li role="treeitem" [attr.aria-expanded]="node.children.length ? true : null">
          <article
            class="org-node"
            [class]="'org-node type-' + node.unit.unitType.toLowerCase()"
            [class.is-root]="depth === 0"
            [class.is-dimmed]="highlightIds() !== null && !highlightIds()!.has(node.unit.id)"
            [class.has-band]="variant() === 'performance'"
            [class.band-good]="node.unit.performance?.band === 'good'"
            [class.band-watch]="node.unit.performance?.band === 'watch'"
            [class.band-risk]="node.unit.performance?.band === 'risk'"
            [class.band-empty]="node.unit.performance?.band === 'empty'"
          >
            <div class="org-node-head">
              <span class="org-node-icon" aria-hidden="true">
                <app-icon [name]="nodeIcon(node.unit.unitType, depth)" />
              </span>
              <div class="org-node-title">
                <strong>{{ node.unit.name }}</strong>
                <span class="org-type">{{ node.unit.unitType }}</span>
              </div>
            </div>

            @if (variant() === 'performance' && node.unit.performance; as metrics) {
              <div class="org-score-row">
                <span class="org-score">{{ metrics.score }}<small>%</small></span>
                <span class="org-band-pill">
                  <span class="band-dot" aria-hidden="true"></span>
                  {{ bandLabel(metrics.band) }}
                </span>
              </div>
              <span class="org-progress" aria-hidden="true">
                <span [style.transform]="'scaleX(' + metrics.score / 100 + ')'"></span>
              </span>
              <div class="org-stats">
                <span title="Active staff"><strong>{{ metrics.activeUsers }}</strong> active</span>
                <span title="Inactive staff"><strong>{{ metrics.inactiveUsers }}</strong> inactive</span>
                <span title="Locked accounts"><strong>{{ metrics.lockedUsers }}</strong> locked</span>
              </div>
              <span class="org-node-foot">{{ metrics.totalUsers }} {{ metrics.totalUsers === 1 ? 'person' : 'people' }} in scope</span>
            } @else if (variant() === 'performance') {
              <span class="org-node-foot">No performance data</span>
            }

            @if (variant() === 'structure') {
              <div class="org-node-actions">
                <span class="org-child-count">
                  <app-icon name="layers" aria-hidden="true" />
                  {{ node.children.length }}
                </span>
                <div class="org-node-btns">
                  <button
                    type="button"
                    class="org-icon-btn"
                    (click)="addChild.emit(node.unit)"
                    [attr.aria-label]="'Add unit under ' + node.unit.name"
                    title="Add sub-unit"
                  >
                    <app-icon name="plus" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    class="org-edit"
                    (click)="edit.emit(node.unit)"
                    [attr.aria-label]="'Edit ' + node.unit.name"
                  >
                    <app-icon name="edit" aria-hidden="true" />
                    Edit
                  </button>
                </div>
              </div>
            }
          </article>

          @if (node.children.length) {
            <ul role="group">
              <ng-container
                *ngTemplateOutlet="branch; context: { $implicit: node.children, depth: depth + 1 }"
              ></ng-container>
            </ul>
          }
        </li>
      }
    </ng-template>
  `,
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
