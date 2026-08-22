import { Injectable, signal } from '@angular/core';
import { Observable, from, map } from 'rxjs';
import { supabase } from '../supabase/supabase.client';
import { Category } from '../interfaces/item.interface';

@Injectable({ providedIn: 'root' })
export class CategoriesService {
  readonly categories = signal<Category[]>([]);

  load(): Observable<Category[]> {
    return from(
      supabase.from('categories').select('*').order('name') as unknown as Promise<{ data: any[]; error: any }>
    ).pipe(
      map(({ data, error }) => {
        if (error) throw error;
        const cats: Category[] = (data ?? []).map((r: any) => ({
          id:          r.id,
          name:        r.name,
          slug:        r.slug,
          icon:        r.icon        ?? '',
          description: r.description ?? null,
        }));
        this.categories.set(cats);
        return cats;
      })
    );
  }
}
