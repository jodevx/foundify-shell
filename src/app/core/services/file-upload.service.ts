import { Injectable } from '@angular/core';
import { Observable, from } from 'rxjs';
import { environment } from '../../../environments/environment';

type Bucket = 'avatars' | 'items-photos';

interface PresignResponse {
  uploadUrl: string;
  publicUrl: string;
}

@Injectable({ providedIn: 'root' })
export class FileUploadService {
  /** Sube el archivo directo al storage (URL prefirmada) y devuelve la URL pública final. */
  upload(bucket: Bucket, file: File, accessToken: string): Observable<string> {
    return from(this.uploadAsync(bucket, file, accessToken));
  }

  private async uploadAsync(bucket: Bucket, file: File, accessToken: string): Promise<string> {
    const presignRes = await fetch(`${environment.apiBaseUrl}/files/presign`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ bucket, fileName: file.name }),
    });
    if (!presignRes.ok) throw new Error('No se pudo iniciar la subida del archivo');
    const { uploadUrl, publicUrl }: PresignResponse = await presignRes.json();

    // PUT directo al storage: sin pasar por el interceptor, no debe llevar nuestro Bearer token.
    const uploadResult = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': file.type || 'application/octet-stream' },
      body: file,
    });
    if (!uploadResult.ok) throw new Error('No se pudo subir el archivo');

    return publicUrl;
  }
}
