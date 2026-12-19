import * as JSZip from 'jszip';
import * as FileSaver from 'file-saver';
import { Capacitor, registerPlugin } from '@capacitor/core';
import type { FileData } from 'types';

interface NativeDownloadsPlugin {
  begin(options: { fileName: string; mimeType: string }): Promise<{ uri: string }>;
  writeChunk(options: { data: string }): Promise<void>;
  finish(): Promise<{ uri: string }>;
  abort(): Promise<void>;
}
const NativeDownloads = registerPlugin<NativeDownloadsPlugin>('NativeDownloads');
const CHUNK_SIZE = 96 * 1024;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  return btoa(binary);
}

async function writeNativeBlob(blob: Blob, fileName: string, mimeType: string) {
  await NativeDownloads.begin({ fileName, mimeType });
  try {
    const reader = blob.stream().getReader();
    let pending: Uint8Array[] = [];
    let pendingSize = 0;
    const flush = async () => {
      if (!pendingSize) return;
      const merged = new Uint8Array(pendingSize);
      let offset = 0;
      for (const part of pending) { merged.set(part, offset); offset += part.length; }
      await NativeDownloads.writeChunk({ data: bytesToBase64(merged) });
      pending = [];
      pendingSize = 0;
    };
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      let offset = 0;
      while (offset < value.length) {
        const take = Math.min(CHUNK_SIZE - pendingSize, value.length - offset);
        pending.push(value.subarray(offset, offset + take));
        pendingSize += take;
        offset += take;
        if (pendingSize >= CHUNK_SIZE) await flush();
      }
    }
    await flush();
    await NativeDownloads.finish();
  } catch (error) {
    try { await NativeDownloads.abort(); } catch {}
    throw error;
  }
}

class Downloader {
  static async run(files: FileData[], fileName: string, onProgress?: (message: string, progress: number) => void) {
    const zip = new JSZip();
    const now = new Date();
    const date = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    for (const file of files) zip.file(file.name, file.content, { base64: !!file.base64, date });
    if (!fileName.toLowerCase().endsWith('.zip')) fileName += '.zip';

    try {
      if (Capacitor.isNativePlatform()) {
        onProgress?.('Building ZIP archive...', 76);
        await NativeDownloads.begin({ fileName, mimeType: 'application/zip' });
        try {
          const stream = zip.generateInternalStream({ type: 'uint8array', compression: 'STORE', streamFiles: true });
          await new Promise<void>((resolve, reject) => {
            let pending: Uint8Array[] = [];
            let pendingSize = 0;
            let chain = Promise.resolve();
            const flush = async () => {
              if (!pendingSize) return;
              const merged = new Uint8Array(pendingSize);
              let offset = 0;
              for (const part of pending) { merged.set(part, offset); offset += part.length; }
              await NativeDownloads.writeChunk({ data: bytesToBase64(merged) });
              pending = [];
              pendingSize = 0;
            };
            stream.on('data', (chunk: Uint8Array) => {
              stream.pause();
              chain = chain.then(async () => {
                let offset = 0;
                while (offset < chunk.length) {
                  const take = Math.min(CHUNK_SIZE - pendingSize, chunk.length - offset);
                  pending.push(chunk.subarray(offset, offset + take));
                  pendingSize += take;
                  offset += take;
                  if (pendingSize >= CHUNK_SIZE) await flush();
                }
                stream.resume();
              }).catch(error => { stream.pause(); reject(error); });
            });
            stream.on('error', reject);
            stream.on('end', () => chain.then(async () => { await flush(); resolve(); }).catch(reject));
            stream.resume();
          });
          await NativeDownloads.finish();
        } catch (error) {
          try { await NativeDownloads.abort(); } catch {}
          throw error;
        }
        onProgress?.('Download complete', 100);
      } else {
        onProgress?.('Compressing ZIP archive...', 76);
        const content = await zip.generateAsync({ type: 'blob', compression: 'STORE' }, metadata => {
          onProgress?.(`Compressing ZIP archive... ${Math.round(metadata.percent)}%`, 76 + metadata.percent * 0.20);
        });
        FileSaver.saveAs(content, fileName);
        onProgress?.('Download complete', 100);
      }
    } catch (error) {
      console.error('Export failed', error);
      throw error;
    }
  }

  static async saveBlob(blob: Blob, fileName: string) {
    if (Capacitor.isNativePlatform()) await writeNativeBlob(blob, fileName, blob.type || 'application/octet-stream');
    else FileSaver.saveAs(blob, fileName);
  }
}
export default Downloader;
