import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, of, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { FileUploadService } from './file-upload.service';
import { AuthService } from './auth.service';
import {
  Item,
  CreateItemRequest,
  UpdateItemRequest,
  ItemFilters,
  PaginatedResponse,
} from '../interfaces/item.interface';

const API = `${environment.apiBaseUrl}/items`;

@Injectable({ providedIn: 'root' })
export class ItemsService {
  private readonly http = inject(HttpClient);
  private readonly fileUploadService = inject(FileUploadService);
  private readonly authService = inject(AuthService);

  getAll(filters: ItemFilters = {}): Observable<PaginatedResponse<Item>> {
    let params = new HttpParams()
      .set('page', filters.page ?? 1)
      .set('limit', filters.limit ?? 12);

    if (filters.onlyMine) params = params.set('onlyMine', 'true');
    if (filters.type) params = params.set('type', filters.type);
    if (filters.status) params = params.set('status', filters.status);
    if (filters.search) params = params.set('search', filters.search);
    if (filters.category) params = params.set('category', filters.category);

    return this.http.get<PaginatedResponse<Item>>(API, { params });
  }

  getById(id: string): Observable<Item> {
    return this.http.get<Item>(`${API}/${id}`);
  }

  create(data: CreateItemRequest): Observable<Item> {
    const { photoFile, ...body } = data;

    return this.http.post<Item>(API, body).pipe(
      switchMap((item) => {
        if (!photoFile) return of(item);
        return this.attachPhoto(item, photoFile);
      }),
    );
  }

  update(id: string, data: UpdateItemRequest): Observable<Item> {
    const { photoFile, ...body } = data;

    return this.http.patch<Item>(`${API}/${id}`, body).pipe(
      switchMap((item) => {
        if (!photoFile) return of(item);
        return this.attachPhoto(item, photoFile);
      }),
    );
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${API}/${id}`);
  }

  /** Sube la foto al bucket `items-photos` y guarda la URL en el item. */
  private attachPhoto(item: Item, photoFile: File): Observable<Item> {
    const accessToken = this.authService.getToken();
    if (!accessToken) return of(item);

    return this.fileUploadService.upload('items-photos', photoFile, accessToken).pipe(
      switchMap((photoUrl) => this.http.patch<Item>(`${API}/${item.id}`, { photoUrl })),
    );
  }
}
