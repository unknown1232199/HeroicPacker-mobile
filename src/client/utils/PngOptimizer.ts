import { optimise } from '@jsquash/oxipng';

export async function optimisePngBlob(blob: Blob, level: number = 3): Promise<Blob> {
  if (blob.type && blob.type !== 'image/png') {
    throw new Error(`OxiPNG only accepts PNG images, received: ${blob.type}`);
  }

  const input = await blob.arrayBuffer();
  const optimised = await optimise(input, {
    level,
    interlace: false,
    optimiseAlpha: true
  });

  const output = new Uint8Array(optimised);
  const isPng = output.length >= 8 &&
    output[0] === 0x89 && output[1] === 0x50 &&
    output[2] === 0x4e && output[3] === 0x47 &&
    output[4] === 0x0d && output[5] === 0x0a &&
    output[6] === 0x1a && output[7] === 0x0a;

  if (!isPng) {
    throw new Error('OxiPNG returned an invalid PNG buffer.');
  }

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
