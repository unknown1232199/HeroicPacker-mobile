import * as JSZip from 'jszip';
import * as FileSaver from 'file-saver';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { FileData } from 'types';

function blobToBase64(blob: Blob): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => {
			const result = String(reader.result || "");
			resolve(result.substring(result.indexOf(",") + 1));
		};
		reader.onerror = () => reject(reader.error);
		reader.readAsDataURL(blob);
	});
}

class Downloader {
	static async run(files: FileData[], fileName: string) {
		const zip = new JSZip();
		const now = new Date();
		const date = new Date(now.getTime() - now.getTimezoneOffset() * 60000);

		for (const file of files) {
			zip.file(file.name, file.content, { base64: !!file.base64, date });
		}

		if (fileName.split('.').pop() !== 'zip') fileName += '.zip';

		try {
			const content = await zip.generateAsync({ type: 'blob', compression: 'STORE' });

			if (Capacitor.isNativePlatform()) {
				const saved = await Filesystem.writeFile({
					path: fileName,
					data: await blobToBase64(content),
					directory: Directory.Cache
				});
				await Share.share({
					title: fileName,
					text: 'Exported from Heroic Packer',
					files: [saved.uri],
					dialogTitle: 'Save exported pack'
				});
			}
			else {
				FileSaver.saveAs(content, fileName);
			}
		}
		catch (error) {
			console.error("Export failed", error);
			throw error;
		}
	}
}

export default Downloader;
