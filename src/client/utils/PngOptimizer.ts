import init, { optimise } from '@jsquash/oxipng/codec/pkg/squoosh_oxipng.js';

let wasmReady: ReturnType<typeof init> | undefined;

export async function optimisePngBlob(blob: Blob, level: number = 3): Promise<Blob> {
  wasmReady ||= init();
  await wasmReady;
  const data = new Uint8Array(await blob.arrayBuffer());
  const optimised = optimise(data, level, false, true);
  return new Blob([optimised], { type: 'image/png' });
}

export function arrayBufferToBase64(data: ArrayBuffer | Uint8Array): string {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const chunkSize = 0x8000;
  let binary = '';

  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }

  return btoa(binary);
}

export async function optimisePng(base64: string, level: number = 3): Promise<string> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index++) {
    bytes[index] = binary.charCodeAt(index);
  }

  const optimized = await optimisePngBlob(new Blob([bytes], { type: 'image/png' }), level);
  const reader = new FileReader();

  return new Promise((resolve, reject) => {
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.onerror = () => reject(reader.error || new Error('Could not read optimized PNG.'));
    reader.readAsDataURL(optimized);
  });
}
