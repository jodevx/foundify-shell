import { Injectable, inject } from '@angular/core';
import { Observable, catchError, from, map, of, switchMap } from 'rxjs';
import { supabase } from '../supabase/supabase.client';
import { AuthService } from './auth.service';
import { CategoriesService } from './categories.service';
import {
  Item,
  CreateItemRequest,
  UpdateItemRequest,
  ItemFilters,
  PaginatedResponse,
} from '../interfaces/item.interface';

const ITEM_SELECT = '*, category:categories(*)';

type PgResult = Promise<{ data: any; error: any; count?: number | null }>;

@Injectable({ providedIn: 'root' })
export class ItemsService {
  private readonly authService      = inject(AuthService);
  private readonly categoriesService = inject(CategoriesService);

  getAll(filters: ItemFilters = {}): Observable<PaginatedResponse<Item>> {
    const page      = filters.page  ?? 1;
    const limit     = filters.limit ?? 12;
    const rangeFrom = (page - 1) * limit;
    const rangeTo   = rangeFrom + limit - 1;
    const uid       = this.authService.currentUser()?.id;

    let q = supabase
      .from('items')
      .select(ITEM_SELECT, { count: 'exact' })
      .eq('deleted', false)
      .order('created_at', { ascending: false })
      .range(rangeFrom, rangeTo);

    // Filtrar solo mis publicaciones cuando se solicite
    if (filters.onlyMine) {
      if (!uid) {
        // Usuario no autenticado → devolver paginado vacío
        return of({ data: [], total: 0, page, limit, totalPages: 0 });
      }
      q = q.eq('user_id', uid);
    }

    if (filters.type)     q = q.eq('type', filters.type);
    if (filters.status)   q = q.eq('status', filters.status);
    if (filters.search)   q = q.ilike('title', `%${filters.search}%`);
    if (filters.category) {
      const cat = this.categoriesService.categories().find(c => c.slug === filters.category);
      if (cat) q = q.eq('category_id', cat.id);
    }

    return from(q as unknown as PgResult).pipe(
      map(({ data, error, count }) => {
        if (error) throw error;
        const items = (data ?? []).map((r: any) => this.mapItem(r, uid));
        return { data: items, total: count ?? 0, page, limit, totalPages: Math.ceil((count ?? 0) / limit) };
      })
    );
  }

  getById(id: string): Observable<Item> {
    const uid = this.authService.currentUser()?.id;
    return from(
      supabase.from('items').select(ITEM_SELECT).eq('id', id).eq('deleted', false).single() as unknown as PgResult
    ).pipe(
      map(({ data, error }) => {
        if (error) throw error;
        return this.mapItem(data, uid);
      })
    );
  }

  create(data: CreateItemRequest): Observable<Item> {
    const uid        = this.authService.currentUser()!.id;
    const categoryId = this.resolveCategoryId(data.categorySlug);

    return from(
      supabase
        .from('items')
        .insert({
          title:       data.title,
          description: data.description,
          type:        data.type,
          category_id: categoryId,
          status:      data.type === 'lost_item' ? 'reportado_perdido' : 'reportado_encontrado',
          location:    data.location,
          event_date:  data.eventDate,
          color:       data.color    ?? null,
          material:    data.material ?? null,
          brand:       data.brand    ?? null,
          photo_url:   null,
          user_id:     uid,
        })
        .select(ITEM_SELECT)
        .single() as unknown as PgResult
    ).pipe(
      switchMap(({ data: row, error }) => {
        if (error) throw error;
        const item = this.mapItem(row, uid);
        if (!data.photoFile) return of(item);
        return from(this.uploadItemPhoto(uid, item.id, data.photoFile)).pipe(
          map(photoUrl => ({ ...item, photoUrl: photoUrl ?? item.photoUrl })),
          catchError(() => of(item))
        );
      })
    );
  }

  update(id: string, data: UpdateItemRequest): Observable<Item> {
    const uid: string = this.authService.currentUser()!.id;
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };

    if (data.title       !== undefined) patch['title']       = data.title;
    if (data.description !== undefined) patch['description'] = data.description;
    if (data.location    !== undefined) patch['location']    = data.location;
    if (data.eventDate   !== undefined) patch['event_date']  = data.eventDate;
    if (data.status      !== undefined) patch['status']      = data.status;
    if (data.color       !== undefined) patch['color']       = data.color    ?? null;
    if (data.material    !== undefined) patch['material']    = data.material ?? null;
    if (data.brand       !== undefined) patch['brand']       = data.brand    ?? null;
    if (data.categorySlug !== undefined) patch['category_id'] = this.resolveCategoryId(data.categorySlug);

    return from(
      supabase.from('items').update(patch).eq('id', id).select(ITEM_SELECT).single() as unknown as PgResult
    ).pipe(
      switchMap(({ data: row, error }) => {
        if (error) throw error;
        const item = this.mapItem(row, uid);
        if (!data.photoFile) return of(item);
        return from(this.uploadItemPhoto(uid, item.id, data.photoFile)).pipe(
          map(photoUrl => ({ ...item, photoUrl: photoUrl ?? item.photoUrl })),
          catchError(() => of(item))
        );
      })
    );
  }

  remove(id: string): Observable<void> {
    return from(
      supabase
        .from('items')
        .update({ deleted: true, updated_at: new Date().toISOString() })
        .eq('id', id) as unknown as PgResult
    ).pipe(
      map(({ error }) => {
        if (error) throw error;
      })
    );
  }

  private resolveCategoryId(slug: string): string {
    const cat = this.categoriesService.categories().find(c => c.slug === slug);
    if (!cat) throw new Error(`Categoría no encontrada: ${slug}`);
    return cat.id;
  }

  /** Sube una foto al bucket `items-photos` y actualiza photo_url en la tabla items. */
  private async uploadItemPhoto(userId: string, itemId: string, file: File): Promise<string | null> {
    const ext  = file.name.split('.').pop() ?? 'jpg';
    const path = `${userId}/${itemId}.${ext}`;

    const { error } = await supabase.storage
      .from('items-photos')
      .upload(path, file, { upsert: true });

    if (error) return null;

    const { data: { publicUrl } } = supabase.storage.from('items-photos').getPublicUrl(path);

    await supabase.from('items').update({ photo_url: publicUrl }).eq('id', itemId);

    return publicUrl;
  }

  private mapItem(r: any, uid?: string): Item {
    return {
      id:                r.id,
      title:             r.title,
      description:       r.description,
      type:              r.type,
      status:            r.status,
      categoryId:        r.category_id,
      category:          r.category
        ? { id: r.category.id, name: r.category.name, slug: r.category.slug,
            icon: r.category.icon ?? '', description: r.category.description ?? null }
        : undefined,
      location:          r.location,
      eventDate:         r.event_date,
      color:             r.color    ?? null,
      material:          r.material ?? null,
      brand:             r.brand    ?? null,
      photoUrl:          r.photo_url ?? null,
      userId:            r.user_id,
      user:              undefined, // TODO: join profiles (Paso siguiente)
      isOwner:           uid ? r.user_id === uid : false,
      pendingClaimsCount: undefined,
      createdAt:         r.created_at,
      updatedAt:         r.updated_at,
    };
  }
}
