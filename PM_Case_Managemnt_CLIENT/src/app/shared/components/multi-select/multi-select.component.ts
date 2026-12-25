import { Component, ElementRef, HostListener, computed, inject, input, model, signal } from '@angular/core';
import { IconName } from '../icon/icon.component';

export interface MultiSelectOption {
  value: string;
  label: string;
  hint?: string;
}

// Dropdown with checkboxes. Selected items show as removable chips under the trigger.
// The panel opens in the page flow (not floating) so it is never clipped inside dialogs.
@Component({
  selector: 'app-multi-select',
  standalone: false,
  templateUrl: './multi-select.component.html',
  styleUrl: './multi-select.component.css',
})
export class MultiSelectComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private static nextId = 0;

  readonly options = input<readonly MultiSelectOption[]>([]);
  readonly selected = model<ReadonlySet<string>>(new Set());
  readonly placeholder = input('Select');
  readonly ariaLabel = input('Options');
  readonly chipIcon = input<IconName>('check');

  readonly panelId = `ms-panel-${MultiSelectComponent.nextId++}`;
  readonly open = signal(false);
  readonly query = signal('');

  readonly selectedOptions = computed(() => this.options().filter((o) => this.selected().has(o.value)));
  readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    return q ? this.options().filter((o) => `${o.label} ${o.hint ?? ''}`.toLowerCase().includes(q)) : this.options();
  });
  readonly summary = computed(() => {
    const n = this.selectedOptions().length;
    return n === 0 ? this.placeholder() : n === 1 ? this.selectedOptions()[0].label : `${n} selected`;
  });

  toggleOpen(): void {
    this.open.update((v) => !v);
    if (!this.open()) this.query.set('');
  }

  isChecked(value: string): boolean {
    return this.selected().has(value);
  }

  toggle(value: string): void {
    this.selected.update((current) => {
      const next = new Set(current);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });
  }

  remove(value: string): void {
    this.selected.update((current) => {
      const next = new Set(current);
      next.delete(value);
      return next;
    });
  }

  clear(): void {
    this.selected.set(new Set());
  }

  @HostListener('document:click', ['$event'])
  closeOnOutsideClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.close();
  }

  @HostListener('keydown.escape', ['$event'])
  closeOnEscape(event: Event): void {
    if (!this.open()) return;
    event.stopPropagation(); // don't also close the surrounding <dialog>
    event.preventDefault();
    this.close();
  }

  private close(): void {
    this.open.set(false);
    this.query.set('');
  }
}
