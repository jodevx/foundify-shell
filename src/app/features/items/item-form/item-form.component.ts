import { Component, ElementRef, OnInit, ViewChild, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { NavbarComponent } from '../../../shared/components/navbar/navbar.component';
import { ItemsService } from '../../../core/services/items.service';
import { CategoriesService } from '../../../core/services/categories.service';
import { Item, CreateItemRequest, ItemType } from '../../../core/interfaces/item.interface';

const INITIAL_STATUS_BY_TYPE: Record<string, string> = {
  lost_item: 'reportado_perdido',
  found_item: 'reportado_encontrado',
};

@Component({
  selector: 'app-item-form',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, NavbarComponent],
  templateUrl: './item-form.component.html',
  styleUrls: ['./item-form.component.scss']
})
export class ItemFormComponent implements OnInit {
  readonly router = inject(Router);
  readonly route = inject(ActivatedRoute);
  readonly itemsService = inject(ItemsService);
  readonly categoriesService = inject(CategoriesService);

  readonly editMode = signal(false);
  readonly loadingItem = signal(false);
  readonly submitting = signal(false);
  readonly error = signal('');
  readonly editingLocked = signal(false);
  readonly photoPreview = signal<string | null>(null);
  @ViewChild('photoInput') private photoInputRef?: ElementRef<HTMLInputElement>;

  readonly today = new Date().toISOString().split('T')[0];

  form: CreateItemRequest = {
    title: '',
    description: '',
    type: 'lost_item',
    categorySlug: '',
    location: '',
    eventDate: '',
    color: '',
    material: '',
    brand: '',
    photoFile: undefined,
  };

  private itemId: string | null = null;

  ngOnInit() {
    this.categoriesService.load().subscribe();

    this.itemId = this.route.snapshot.paramMap.get('id');
    if (this.itemId) {
      this.editMode.set(true);
      this.loadItem(this.itemId);
    }
  }

  loadItem(id: string) {
    this.loadingItem.set(true);
    this.itemsService.getById(id).subscribe({
      next: (item: Item) => {
        const isEditable =
          item.status === INITIAL_STATUS_BY_TYPE[item.type];

        if (!isEditable) {
          this.editingLocked.set(true);
          this.error.set(
            'Esta publicación no se puede editar porque ya cambió de estado. Reábrela desde el detalle para editarla.',
          );
          this.loadingItem.set(false);
          return;
        }

        this.form = {
          title: item.title,
          description: item.description,
          type: item.type,
          categorySlug: item.category?.slug ?? '',
          location: item.location,
          eventDate: item.eventDate.split('T')[0],
          color: item.color ?? '',
          material: item.material ?? '',
          brand: item.brand ?? '',
          photoFile: undefined,
        };
        this.photoPreview.set(item.photoUrl ?? null);
        this.loadingItem.set(false);
      },
      error: () => {
        this.router.navigate(['/items']);
      }
    });
  }

  submit() {
    if (this.editingLocked()) {
      this.error.set(
        'Reabre la publicación desde el detalle para habilitar la edición.',
      );
      return;
    }

    if (!this.form.title || !this.form.description || !this.form.categorySlug || !this.form.location || !this.form.eventDate) {
      this.error.set('Por favor completa todos los campos obligatorios.');
      return;
    }
    this.error.set('');
    this.submitting.set(true);

    const payload = {
      ...this.form,
      color: this.form.color || undefined,
      material: this.form.material || undefined,
      brand: this.form.brand || undefined,
      photoFile: this.form.photoFile,
    };

    const request$ = this.editMode() && this.itemId
      ? this.itemsService.update(this.itemId, payload)
      : this.itemsService.create(payload);

    request$.subscribe({
      next: (item) => {
        this.router.navigate(['/items', item.id]);
      },
      error: (err) => {
        this.submitting.set(false);
        this.error.set(err?.error?.message ?? 'Ocurrió un error. Intenta de nuevo.');
      }
    });
  }

  onPhotoSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      this.error.set('El archivo debe ser una imagen válida.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      this.error.set('La imagen no debe superar 5MB.');
      return;
    }

    this.form.photoFile = file;
    this.error.set('');

    const reader = new FileReader();
    reader.onload = () => this.photoPreview.set(reader.result as string);
    reader.readAsDataURL(file);
  }

  openPhotoPicker() {
    this.photoInputRef?.nativeElement.click();
  }

  clearPhoto() {
    this.form.photoFile = undefined;
    this.photoPreview.set(null);
    if (this.photoInputRef?.nativeElement) {
      this.photoInputRef.nativeElement.value = '';
    }
  }
}
