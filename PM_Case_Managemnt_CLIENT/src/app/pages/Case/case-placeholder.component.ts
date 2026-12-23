import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';

interface PlaceholderMeta {
  eyebrow: string;
  title: string;
  description: string;
}

@Component({
  selector: 'app-case-placeholder',
  standalone: false,
  template: `
    <div class="page">
      <header class="page-heading">
        <div>
          <p class="eyebrow">{{ meta().eyebrow }}</p>
          <h1>{{ meta().title }}</h1>
          <p>{{ meta().description }}</p>
        </div>
        <a class="table-action" routerLink="/office/cases">
          <app-icon name="arrow-left" />
          Back to cases
        </a>
      </header>

      <section class="panel">
        <div class="empty-state">
          <span class="icon-tile tone-blue" aria-hidden="true"><app-icon name="layers" /></span>
          <strong>Planned module area</strong>
          <p>This route is registered and permission-protected. We will design and implement its features next.</p>
        </div>
      </section>
    </div>
  `,
})
export class CasePlaceholderComponent {
  private readonly route = inject(ActivatedRoute);

  readonly meta = toSignal(
    this.route.data.pipe(
      map((d) => ({
        eyebrow: (d['eyebrow'] as string) ?? 'Case management',
        title: (d['title'] as string) ?? 'Coming soon',
        description: (d['description'] as string) ?? '',
      })),
    ),
    {
      initialValue: {
        eyebrow: 'Case management',
        title: 'Coming soon',
        description: '',
      } satisfies PlaceholderMeta,
    },
  );
}
