import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  Claim,
  CreateClaimRequest,
  InboxResponse,
} from '../interfaces/item.interface';

const API = `${environment.apiBaseUrl}`;

@Injectable({ providedIn: 'root' })
export class ClaimsService {
  private readonly http = inject(HttpClient);

  create(itemId: string, data: CreateClaimRequest): Observable<Claim> {
    return this.http.post<Claim>(`${API}/items/${itemId}/claims`, data);
  }

  getByItem(itemId: string): Observable<{ data: Claim[] }> {
    return this.http.get<{ data: Claim[] }>(`${API}/items/${itemId}/claims`);
  }

  manage(itemId: string, claimId: string, action: 'aceptado' | 'rechazado'): Observable<Claim> {
    return this.http.patch<Claim>(`${API}/items/${itemId}/claims/${claimId}`, { status: action });
  }

  cancel(itemId: string, claimId: string): Observable<void> {
    return this.http.patch<void>(`${API}/items/${itemId}/claims/${claimId}`, { status: 'cancelado' });
  }

  getInbox(): Observable<InboxResponse> {
    return this.http.get<InboxResponse>(`${API}/claims/inbox`);
  }

  getInboxCount(): Observable<number> {
    return this.getInbox().pipe(
      map((res) => res.data.length),
      catchError(() => of(0)),
    );
  }
}
