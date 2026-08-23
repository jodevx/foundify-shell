import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { NavbarComponent } from '../../../shared/components/navbar/navbar.component';
import { ItemsService } from '../../../core/services/items.service';
import { ClaimsService } from '../../../core/services/claims.service';
import { AuthService } from '../../../core/services/auth.service';
import { Item, ItemStatus } from '../../../core/interfaces/item.interface';

const CLAIMABLE_STATUSES = ['reportado_perdido', 'reportado_encontrado'];
const INITIAL_STATUS_BY_TYPE: Record<string, string> = {
  lost_item: 'reportado_perdido',
  found_item: 'reportado_encontrado',
};

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  reportado_perdido: ['recuperado', 'cerrado_sin_recuperar'],
  recuperado: ['reportado_perdido'],
  cerrado_sin_recuperar: ['reportado_perdido'],

  reportado_encontrado: ['devuelto_propietario', 'entregado_autoridad', 'cerrado_sin_reclamo'],
  devuelto_propietario: ['reportado_encontrado'],
  entregado_autoridad: ['reportado_encontrado'],
  cerrado_sin_reclamo: ['reportado_encontrado'],
};

const STATUS_LABELS: Record<string, string> = {
  reportado_perdido: '🔍 En búsqueda',
  reportado_encontrado: '📦 Reportado encontrado',
  en_validacion: 'En validación',
  recuperado: '✅ Recuperado',
  cerrado_sin_recuperar: 'Cerrado sin recuperar',
  devuelto_propietario: '✅ Devuelto al propietario',
  entregado_autoridad: 'Entregado a autoridad',
  cerrado_sin_reclamo: 'Cerrado sin reclamo',
};

@Component({
  selector: 'app-item-detail',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, NavbarComponent],
  templateUrl: './item-detail.component.html',
  styleUrls: ['./item-detail.component.scss']
})
export class ItemDetailComponent implements OnInit {
  readonly router = inject(Router);
  readonly route = inject(ActivatedRoute);
  readonly authService = inject(AuthService);
  readonly itemsService = inject(ItemsService);
  readonly claimsService = inject(ClaimsService);

  readonly item = signal<Item | null>(null);
  readonly loading = signal(true);
  readonly showClaimForm = signal(false);
  readonly submittingClaim = signal(false);
  readonly claimError = signal('');

  claimMessage = '';

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id')!;
    this.itemsService.getById(id).subscribe({
      next: item => {
        this.item.set(item);
        this.loading.set(false);
      },
      error: () => this.loading.set(false)
    });
  }

  isClaimable(): boolean {
    return CLAIMABLE_STATUSES.includes(this.item()!.status);
  }

  claimPrimaryActionLabel(): string {
    if (this.item()?.type === 'lost_item') {
      return '📩 Yo lo tengo';
    }
    return '🙋 Creo que es mío';
  }

  claimSubmitLabel(): string {
    if (this.item()?.type === 'lost_item') {
      return 'Enviar aviso';
    }
    return 'Enviar reclamo';
  }

  claimHintText(): string {
    if (this.item()?.type === 'lost_item') {
      return 'Describe cómo ayudarías a devolverlo y cómo pueden contactarte para coordinar la entrega.';
    }
    return 'Describe por qué crees que este objeto es tuyo. Incluye detalles que solo el dueño sabría.';
  }

  claimPlaceholderText(): string {
    if (this.item()?.type === 'lost_item') {
      return 'Ej: Creo tener tu billetera. La encontré en la salida norte del metro y puedo entregarla hoy en la tarde...';
    }
    return 'Ej: Es mi mochila azul Nike, adentro tiene una libreta con mi nombre y unas llaves plateadas...';
  }

  claimLoginPromptPrefix(): string {
    if (this.item()?.type === 'lost_item') {
      return '¿Lo tienes?';
    }
    return '¿Es tuyo?';
  }

  claimFormTitle(): string {
    if (this.item()?.type === 'lost_item') {
      return 'Enviar aviso';
    }
    return 'Enviar reclamo';
  }

  allowedTransitions(): string[] {
    return ALLOWED_TRANSITIONS[this.item()!.status] ?? [];
  }

  canEditItem(): boolean {
    const currentItem = this.item();
    if (!currentItem) return false;
    return currentItem.status === INITIAL_STATUS_BY_TYPE[currentItem.type];
  }

  formatStatus(status: string): string {
    return STATUS_LABELS[status] ?? status.replace(/_/g, ' ');
  }

  formatTransitionLabel(nextStatus: string): string {
    const currentItem = this.item();
    if (!currentItem) return this.formatStatus(nextStatus);

    const initialStatus = INITIAL_STATUS_BY_TYPE[currentItem.type];
    const isReopenAction =
      nextStatus === initialStatus && currentItem.status !== initialStatus;

    return isReopenAction
      ? '🔓 Reabrir publicación'
      : this.formatStatus(nextStatus);
  }

  shouldShowStatusBadge(): boolean {
    const currentItem = this.item();
    if (!currentItem) return false;
    return !(currentItem.type === 'found_item' && currentItem.status === 'reportado_encontrado');
  }

  changeStatus(status: string) {
    const id = this.item()!.id;
    this.itemsService.update(id, { status: status as ItemStatus }).subscribe({
      next: updated => this.item.set({ ...this.item()!, status: updated.status }),
    });
  }

  submitClaim() {
    if (!this.claimMessage.trim()) {
      this.claimError.set(
        this.item()?.type === 'lost_item'
          ? 'Por favor escribe un mensaje con el aviso.'
          : 'Por favor escribe un mensaje para tu reclamo.',
      );
      return;
    }
    this.claimError.set('');
    this.submittingClaim.set(true);
    this.claimsService.create(this.item()!.id, { claimMessage: this.claimMessage }).subscribe({
      next: () => {
        this.showClaimForm.set(false);
        this.claimMessage = '';
        this.submittingClaim.set(false);
        // Actualizar item para mostrar nuevo estado
        this.itemsService.getById(this.item()!.id).subscribe(i => this.item.set(i));
      },
      error: (err) => {
        this.submittingClaim.set(false);
        this.claimError.set(err?.error?.message ?? 'No se pudo enviar el reclamo.');
      }
    });
  }

  deleteItem() {
    if (!confirm('¿Seguro que deseas eliminar esta publicación?')) return;
    this.itemsService.remove(this.item()!.id).subscribe({
      next: () => this.router.navigate(['/items'])
    });
  }
}
