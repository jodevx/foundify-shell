import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Category } from '../interfaces/item.interface';

@Injectable({ providedIn: 'root' })
export class CategoriesService {
  private readonly http = inject(HttpClient);

  readonly categories = signal<Category[]>([]);

  load(): Observable<Category[]> {
    return this.http
      .get<Category[]>(`${environment.apiBaseUrl}/categories`)
      .pipe(tap((cats) => this.categories.set(cats)));
  }
}
