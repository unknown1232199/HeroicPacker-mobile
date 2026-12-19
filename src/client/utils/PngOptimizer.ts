import init, { optimise } from '@jsquash/oxipng/codec/pkg/squoosh_oxipng.js';

let wasmReady: ReturnType<typeof init> | undefined;

export async function optimisePngBlob(blob: Blob, level: number = 3): Promise<Blob> {
  wasmReady ||= init();
  await wasmReady;
  const data = new Uint8Array(await blob.arrayBuffer());
  const optimised = optimise(data, level, false, true);
  return new Blob([optimised], { type: 'image/png' });
}
