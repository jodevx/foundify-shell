import { Injectable, inject } from '@angular/core';
import { Observable, from, map } from 'rxjs';
import { supabase } from '../supabase/supabase.client';
import { AuthService } from './auth.service';
import {
  Claim, ClaimStatus,
  CreateClaimRequest,
  InboxNotification, InboxResponse, ItemType,
} from '../interfaces/item.interface';

type PgResult = Promise<{ data: any; error: any }>;

@Injectable({ providedIn: 'root' })
export class ClaimsService {
  private readonly authService = inject(AuthService);

  create(itemId: string, data: CreateClaimRequest): Observable<Claim> {
    const claimantId = this.authService.currentUser()!.id;
    return from(
      supabase
        .from('claims')
        .insert({ item_id: itemId, claimant_id: claimantId, claim_message: data.claimMessage })
        .select()
        .single() as unknown as PgResult
    ).pipe(
      map(({ data: row, error }) => {
        if (error) throw error;
        return mapClaim(row);
      })
    );
  }

  getByItem(itemId: string): Observable<{ data: Claim[] }> {
    return from(
      supabase
        .from('claims')
        .select('*')
        .eq('item_id', itemId)
        .order('created_at', { ascending: false }) as unknown as PgResult
    ).pipe(
      map(({ data, error }) => {
        if (error) throw error;
        return { data: (data ?? []).map(mapClaim) };
      })
    );
  }

  manage(itemId: string, claimId: string, action: 'aceptado' | 'rechazado'): Observable<Claim> {
    return from(
      supabase
        .from('claims')
        .update({ status: action, updated_at: new Date().toISOString() })
        .eq('id', claimId)
        .select()
        .single() as unknown as PgResult
    ).pipe(
      map(({ data, error }) => {
        if (error) throw error;
        return mapClaim(data);
      })
    );
  }

  cancel(_itemId: string, claimId: string): Observable<void> {
    return from(
      supabase
        .from('claims')
        .update({ status: 'cancelado', updated_at: new Date().toISOString() })
        .eq('id', claimId) as unknown as PgResult
    ).pipe(
      map(({ error }) => {
        if (error) throw error;
      })
    );
  }

  getInbox(): Observable<InboxResponse> {
    return from(
      supabase.rpc('get_inbox_for_user') as unknown as PgResult
    ).pipe(
      map(({ data, error }) => {
        if (error) throw error;
        const notifications: InboxNotification[] = (data ?? []).map((r: any) => ({
          id:               r.id,
          itemId:           r.item_id,
          itemTitle:        r.item_title,
          itemType:         r.item_type as ItemType,
          claimMessage:     r.claim_message,
          status:           r.status    as ClaimStatus,
          createdAt:        r.created_at,
          claimant:         { id: r.claimant_id, name: r.claimant_name ?? 'Usuario' },
          interactionLabel: (r.item_type === 'lost_item' ? 'aviso' : 'reclamo') as 'aviso' | 'reclamo',
        }));
        return { data: notifications };
      })
    );
  }

  getInboxCount(): Observable<number> {
    return from(
      supabase.rpc('get_inbox_for_user') as unknown as PgResult
    ).pipe(
      map(({ data, error }) => {
        if (error) return 0;
        return (data ?? []).length;
      })
    );
  }
}

function mapClaim(r: any): Claim {
  return {
    id:           r.id,
    itemId:       r.item_id,
    claimantId:   r.claimant_id,
    claimMessage: r.claim_message,
    status:       r.status as ClaimStatus,
    createdAt:    r.created_at,
  };
}
