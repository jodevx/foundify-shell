import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { NavbarComponent } from '../../../shared/components/navbar/navbar.component';
import { ClaimsService } from '../../../core/services/claims.service';
import { InboxNotification } from '../../../core/interfaces/item.interface';

@Component({
  selector: 'app-inbox',
  standalone: true,
  imports: [CommonModule, RouterModule, NavbarComponent],
  templateUrl: './inbox.component.html',
  styleUrls: ['./inbox.component.scss']
})
export class InboxComponent implements OnInit {
  private readonly claimsService = inject(ClaimsService);
  private readonly router = inject(Router);

  readonly loading = signal(true);
  readonly notifications = signal<InboxNotification[]>([]);

  ngOnInit(): void {
    this.loadInbox();
  }

  loadInbox(): void {
    this.loading.set(true);
    this.claimsService.getInbox().subscribe({
      next: (response) => {
        this.notifications.set(response.data);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  goToItem(itemId: string): void {
    this.router.navigate(['/items', itemId]);
  }

  manage(notification: InboxNotification, action: 'aceptado' | 'rechazado'): void {
    this.claimsService.manage(notification.itemId, notification.id, action).subscribe({
      next: () => {
        this.notifications.update((current) =>
          current.filter((item) => item.id !== notification.id),
        );
      },
    });
  }
}
