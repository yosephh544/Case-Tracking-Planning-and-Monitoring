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
  templateUrl: './case-placeholder.component.html',
  styleUrl: './case-placeholder.component.css',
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
