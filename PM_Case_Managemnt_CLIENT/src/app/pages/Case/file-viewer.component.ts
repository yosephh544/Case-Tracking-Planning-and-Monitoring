import { Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { DomSanitizer, SafeResourceUrl, SafeUrl } from '@angular/platform-browser';
import { formatBytes, previewKind } from './case.models';

interface Preview {
  name: string;
  size: number;
  kind: 'image' | 'pdf';
  objectUrl: string;
  url: SafeResourceUrl;
  rawUrl: SafeUrl;
}

/** Shows a PDF or image in a modal; used for uploaded case documents and files picked before upload. */
@Component({
  selector: 'app-file-viewer',
  standalone: false,
  templateUrl: './file-viewer.component.html',
  styleUrl: './file-viewer.component.css',
})
export class FileViewerComponent {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly preview = signal<Preview | null>(null);
  readonly formatBytes = formatBytes;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.release());
  }

  /** Returns false when the browser cannot display this type (Word, Excel). */
  show(file: Blob, name: string): boolean {
    const kind = previewKind(file.type);
    if (!kind) return false;
    this.release();
    const objectUrl = URL.createObjectURL(file);
    // The URL is a blob created here from a file or API response, never text from a user.
    this.preview.set({
      name,
      size: file.size,
      kind,
      objectUrl,
      url: this.sanitizer.bypassSecurityTrustResourceUrl(objectUrl),
      rawUrl: this.sanitizer.bypassSecurityTrustUrl(objectUrl),
    });
    const dialog = this.dialog().nativeElement;
    if (!dialog.open) dialog.showModal();
    return true;
  }

  close(): void {
    this.dialog().nativeElement.close();
  }

  release(): void {
    const current = this.preview();
    if (!current) return;
    this.preview.set(null);
    URL.revokeObjectURL(current.objectUrl);
  }
}
