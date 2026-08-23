import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { NavbarComponent } from '../../../shared/components/navbar/navbar.component';
import { ItemsService } from '../../../core/services/items.service';
import { CategoriesService } from '../../../core/services/categories.service';
import { AuthService } from '../../../core/services/auth.service';
import { Item, ItemType, ItemFilters } from '../../../core/interfaces/item.interface';

@Component({
  selector: 'app-items-list',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, NavbarComponent],
  templateUrl: './items-list.component.html',
  styleUrls: ['./items-list.component.scss']
})
export class ItemsListComponent implements OnInit {
  readonly router = inject(Router);
  readonly authService = inject(AuthService);
  readonly itemsService = inject(ItemsService);
  readonly categoriesService = inject(CategoriesService);

  readonly items = signal<Item[]>([]);
  readonly loading = signal(false);
  readonly filters = signal<ItemFilters>({ page: 1, limit: 12 });
  readonly currentPage = signal(1);
  readonly totalPages = signal(1);

  searchText = '';
  selectedCategory = '';

  ngOnInit() {
    this.categoriesService.load().subscribe();
    this.loadItems();
  }

  loadItems() {
    this.loading.set(true);
    this.itemsService.getAll(this.filters()).subscribe({
      next: res => {
        this.items.set(res.data);
        this.currentPage.set(res.page);
        this.totalPages.set(res.totalPages);
        this.loading.set(false);
      },
      error: () => this.loading.set(false)
    });
  }

  setType(type: ItemType | undefined) {
    // When selecting a type (or 'Todos'), clear the 'onlyMine' flag
    // so the view doesn't remain stuck on "Mis publicaciones".
    this.filters.update(f => ({ ...f, type, onlyMine: undefined, page: 1 }));
    this.loadItems();
  }

  onSearch() {
    this.filters.update(f => ({ ...f, search: this.searchText || undefined, page: 1 }));
    this.loadItems();
  }

  onCategoryChange() {
    this.filters.update(f => ({ ...f, category: this.selectedCategory || undefined, page: 1 }));
    this.loadItems();
  }

  setOnlyMine(onlyMine: boolean) {
    if (onlyMine && !this.authService.isAuthenticated()) {
      this.router.navigate(['/login']);
      return;
    }
    this.filters.update(f => ({ ...f, onlyMine: onlyMine ? true : undefined, page: 1 }));
    // If enabling onlyMine, clear other type filters to avoid confusion
    if (onlyMine) this.filters.update(f => ({ ...f, type: undefined }));
    this.loadItems();
  }

  goToPage(page: number) {
    this.filters.update(f => ({ ...f, page }));
    this.loadItems();
  }

  formatStatus(status: string): string {
    const labels: Record<string, string> = {
      reportado_perdido: '🔍 En búsqueda',
      reportado_encontrado: '📦 Reportado encontrado',
      en_validacion: 'En validación',
      recuperado: '✅ Recuperado',
      cerrado_sin_recuperar: 'Cerrado sin recuperar',
      devuelto_propietario: '✅ Devuelto al propietario',
      entregado_autoridad: 'Entregado a autoridad',
      cerrado_sin_reclamo: 'Cerrado sin reclamo',
    };
    return labels[status] ?? status.replace(/_/g, ' ');
  }

  shouldShowStatusBadge(item: Item): boolean {
    return !(item.type === 'found_item' && item.status === 'reportado_encontrado');
  }
}
