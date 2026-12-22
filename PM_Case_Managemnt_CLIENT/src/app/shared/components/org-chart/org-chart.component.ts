import { Component, input, output } from '@angular/core';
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
            [class.is-root]="depth === 0"
            [class.has-band]="variant() === 'performance'"
            [class.band-good]="node.unit.performance?.band === 'good'"
            [class.band-watch]="node.unit.performance?.band === 'watch'"
            [class.band-risk]="node.unit.performance?.band === 'risk'"
            [class.band-empty]="node.unit.performance?.band === 'empty'"
          >
            <div class="org-node-head">
              <span class="org-node-icon" aria-hidden="true">
                <app-icon [name]="depth === 0 ? 'building' : 'layers'" />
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
                  <app-icon name="layers" />
                  {{ node.children.length }} {{ node.children.length === 1 ? 'sub-unit' : 'sub-units' }}
                </span>
                <button type="button" class="org-edit" (click)="edit.emit(node.unit)">
                  <app-icon name="edit" />
                  Edit
                </button>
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
  readonly edit = output<OrgChartNode>();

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
