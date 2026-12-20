import { Observer, GLOBAL_EVENT } from './Observer';
import TextureRenderer from './utils/TextureRenderer';
import { getFilterByType } from './filters';
import I18 from './locale/I18';
import type { RenderSettings } from 'api/exporters';
import { exportedName, startExporter } from 'api/exporters';
import Downloader from './utils/Downloader';
import type { FileData, MessageBoxData, PackResultsData } from 'types';
import TypedObserver from 'TypedObserver';
import type { PackerCombo } from 'api/packers/Packer';
import type { LoadedImages, PackOptions, Rect } from 'api/types';
import ErrorHandler from './ErrorHandler';
import FunkinPackerApi from 'api/FunkinPackerApi';
import { optimisePngBlob } from './utils/PngOptimizer';
import { getPackedSpriteOffsets, parseAnimationJson, transformAnimationJson } from 'api/utils/AnimateAtlas';
import { AnimateTimeline } from 'api/utils/AnimateTimeline';
import { buildCharacterFile, labelGroups, type CharacterFile, type CharacterFileFormat, type CharacterFrame } from 'api/utils/Character';
import Filter from './filters/Filter';
import { buildAnimationJson } from 'api/utils/AtlasExport';
import { checkRepack, type CheckedSheet } from './utils/RepackChecker';

const ANIMATION_FILE = "Animation.json";

function canvasToBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not encode texture.")), type));
}
function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => { const value = String(reader.result || ""); resolve(value.substring(value.indexOf(",") + 1)); };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

let INSTANCE:APP;

class APP {
	images: LoadedImages;
	packOptions: PackOptions;
	packResult: PackResultsData[] | null;

	api: FunkinPackerApi;

	private packQueued: boolean = false;
	private packPromise: Promise<void> | null = null;
	private exportInProgress: boolean = false;
	private packScale: number = 1;

	constructor() {
		INSTANCE = this;

		this.images = {};
		this.packOptions = {};
		this.packResult = null;

		this.api = new FunkinPackerApi();

		TypedObserver.imagesListChanged.on(this.onImagesListChanged, this);
		TypedObserver.packOptionsChanged.on(this.onPackOptionsChanged, this);
		TypedObserver.packExporterChanged.on(this.onPackExporterOptionsChanged, this);
		Observer.on(GLOBAL_EVENT.START_EXPORT, this.startExport, this);
	}

	static get i() {
		return INSTANCE;
	}

	private onImagesListChanged = (data: LoadedImages) => {
		this.images = data;
		this.pack();
	}

	private onPackOptionsChanged = (data: PackOptions) => {
		this.packOptions = data;
		this.pack();
	}

	private onPackExporterOptionsChanged = (data: PackOptions) => {
		this.packOptions = data;
	}

	private pack() {
		const keys = Object.keys(this.images);

		if (keys.length > 0) {
			Observer.emit(GLOBAL_EVENT.SHOW_PROCESSING);
			this.packQueued = true;

			if (this.packPromise) return;

			this.packPromise = (async () => {
				while (this.packQueued) {
					this.packQueued = false;
					await this.doPack();
				}
			})().finally(() => {
				this.packPromise = null;
				if (this.packQueued) this.pack();
			});
		}
		else {
			this.packResult = null;
			this.doPack();
		}
	}

	private async doPack() {
		try {
			this.api.loadImages(this.images);
			this.api.setOptions(this.packOptions);
			const {result, usedPacker, scale} = await this.api.pack();
			this.packScale = scale;
			this.onPackComplete(result, usedPacker);
		}
		catch (e:any) {
			this.onPackError({
				description: ErrorHandler.translateError(e)
			});
			console.error(e);
		}
	}

	private onPackComplete = (res:Rect[][], usedPacker:PackerCombo) => {
		this.packResult = [];

		for (const data of res) {
			const renderer = new TextureRenderer(data, this.packOptions);

			this.packResult.push({
				data,
				buffer: renderer.buffer,
				renderer
			});
		}

		TypedObserver.packComplete.emit({
			packResults: this.packResult,
			usedPacker: usedPacker,
			scale: this.packScale
		});
		if (!this.packQueued && !this.exportInProgress) Observer.emit(GLOBAL_EVENT.HIDE_PROCESSING);
	}

	private onPackError = (err: MessageBoxData) => {
		if (!this.packQueued && !this.exportInProgress) Observer.emit(GLOBAL_EVENT.HIDE_PROCESSING);
		TypedObserver.showMessage.emit(err.description);
	}

	private startExport = async () => {
		if (this.exportInProgress) return;

		this.exportInProgress = true;
		Observer.emit(GLOBAL_EVENT.SHOW_PROCESSING);

		try {
			while (this.packPromise) {
				const pendingPack = this.packPromise;
				await pendingPack;
			}

			if (!this.packResult || !this.packResult.length) {
				TypedObserver.showMessage.emit(I18.f("NO_IMAGES_ERROR"));
				return;
			}

			await this.doExport();
		}
		catch (e: any) {
			TypedObserver.showMessage.emit(I18.f("EXPORTER_ERROR", ErrorHandler.translateError(e)));
			console.error("Export failed", e);
		}
		finally {
			this.exportInProgress = false;
			Observer.emit(GLOBAL_EVENT.HIDE_PROCESSING);
		}
	}

	private async doExport() {
		const exporter = this.packOptions.exporterCls;
		const fileName = this.packOptions.fileName;
		const filterClass = getFilterByType(this.packOptions.filter);
		const filter = new filterClass();
		const files:FileData[] = [];
		const textureFormat = this.packOptions.textureFormat ?? "png";
		const pixelFormat = textureFormat === "png" ? "RGBA8888" : "RGB888";
		const scale = this.packScale;
		const optimizePNG = textureFormat === "png" && (this.packOptions.optimizePNG ?? true);
		const sheetNames: string[] = [];
		const checked: CheckedSheet[] = [];
		let ix = 0;
		for (const item of this.packResult) {
			const fName = exporter.animateAtlas ? "spritemap" + (ix + 1) : fileName + (this.packResult.length > 1 ? "-" + ix : "");
			sheetNames.push(fName);
			const buffer = item.renderer.getBuffer();
			const outputCanvas = filter.apply(buffer);
			let imageBlob = await canvasToBlob(outputCanvas, textureFormat === "png" ? "image/png" : "image/jpeg");
			if (optimizePNG) {
				const originalSize = imageBlob.size;
				try {
					const optimisedBlob = await optimisePngBlob(imageBlob, 3);
					imageBlob = optimisedBlob;
					const savedBytes = originalSize - imageBlob.size;
					console.info(
						`PNG optimization completed: ${(originalSize / 1024).toFixed(1)} KB -> ${(imageBlob.size / 1024).toFixed(1)} KB (${savedBytes >= 0 ? savedBytes : -savedBytes} bytes ${savedBytes >= 0 ? 'saved' : 'added'}).`
					);
				} catch (e) {
					console.error("PNG optimization failed; exporting the original PNG instead.", e);
				}
			}
			const imageData = await blobToBase64(imageBlob);
			files.push({ name: `${fName}.${textureFormat}`, content: imageBlob, base64: false });
			const options:RenderSettings = {
				imageName: fName, imageFile: `${fName}.${textureFormat}`, imageData,
				spritePadding: this.packOptions.spritePadding ?? 3, borderPadding: this.packOptions.borderPadding ?? 1,
				format: pixelFormat, textureFormat, imageWidth: buffer.width, imageHeight: buffer.height,
				removeFileExtension: this.packOptions.removeFileExtension ?? true,
				prependFolderName: this.packOptions.prependFolderName ?? true,
				base64Export: this.packOptions.base64Export ?? false, scale, changedScale: scale !== 1,
				trimMode: this.packOptions.trimMode ?? "trim", sortExportedRows: this.packOptions.sortExportedRows ?? true
			};
			try {
				const content = await startExporter(this.api, exporter, item.data, options);
				files.push({ name: fName + "." + exporter.fileExt, content, base64: false });
				checked.push({ data: item.data, buffer, content });
			} catch (e) {
				TypedObserver.showMessage.emit(I18.f("EXPORTER_ERROR", ErrorHandler.translateError(e)));
				console.error(e); return;
			}
			ix++;
			Observer.emit(GLOBAL_EVENT.UPDATE_PROCESSING, { message: `Preparing texture ${ix} of ${this.packResult.length}...`, progress: 8 + ix / this.packResult.length * 64 });
		}
		const characterFile = this.packOptions.characterFile ?? "none";
		const atlas = Boolean(exporter.animateAtlas);
		const atlasName = fileName || "character";
		const character = characterFile !== "none" && (atlas || (exporter.exporterName === "Sparrow" && !this.api.hasAnimation()))
			? this.getCharacterFile(characterFile, atlas ? [atlasName] : sheetNames, atlas) : null;
		if (exporter.animateAtlas) {
			try {
				files.push({
					name: files.some(file => file.name === ANIMATION_FILE) ? fileName + "-" + ANIMATION_FILE : ANIMATION_FILE,
					content: this.api.hasAnimation() ? this.getPackedAnimation() : buildAnimationJson(this.packResult.map(sheet => sheet.data), {
						name: fileName || "texture", scale,
						removeFileExtension: this.packOptions.removeFileExtension ?? true,
						prependFolderName: this.packOptions.prependFolderName ?? true,
						trimMode: this.packOptions.trimMode ?? "trim", stored: this.api.getCharacterAnimations()
					}), base64: false
				});
			} catch (e) {
				TypedObserver.showMessage.emit(I18.f("EXPORTER_ERROR", ErrorHandler.translateError(e)));
				console.error(e); return;
			}
		}
		if (character) {
			if (this.packOptions.modLayout) {
				const folder = "images/" + character.imageFolder + (atlas ? atlasName + "/" : "");
				for (const file of files) file.name = folder + file.name;
			}
			files.push({ name: character.name, content: character.content, base64: false });
		}
		await Downloader.run(files, this.packOptions.fileName, (message, progress) => {
			Observer.emit(GLOBAL_EVENT.UPDATE_PROCESSING, { message, progress });
		});
		const checkable = exporter.exporterName === "Sparrow" && textureFormat === "png" && scale === 1 && filterClass === Filter && this.packOptions.trimMode !== "crop";
		TypedObserver.repackCheck.emit(null);
		if (checkable) setTimeout(() => TypedObserver.repackCheck.emit(checkRepack(checked, {
			removeFileExtension: this.packOptions.removeFileExtension ?? true,
			prependFolderName: this.packOptions.prependFolderName ?? true,
			alphaThreshold: Math.max(0, Math.min(255, this.packOptions.alphaThreshold || 0))
		})), 0);
	}
	getPackScale() {
		return this.packScale;
	}

	private atlasGroups() {
		const animation = this.api.getAnimation();
		const json = animation ? parseAnimationJson(animation.data) : null;
		if (!json) return undefined;

		const timeline = new AnimateTimeline(json);
		return labelGroups(timeline.labels, timeline.frameRate);
	}

	private getCharacterFile(format: CharacterFileFormat, images: string[], atlas: boolean): CharacterFile {
		const removeFileExtension = this.packOptions.removeFileExtension ?? true;
		const prependFolderName = this.packOptions.prependFolderName ?? true;
		const frames: CharacterFrame[] = [];

		for (const sheet of this.packResult) {
			for (const rect of sheet.data) {
				const file = rect.originalFile || rect.file;
				if (!file) continue;

				frames.push({
					file,
					name: exportedName(file, removeFileExtension, prependFolderName),
					duration: rect.duration
				});
			}
		}

		return buildCharacterFile({
			format,
			name: this.packOptions.fileName || "character",
			images,
			frames,
			stored: this.api.getCharacterAnimations(),
			scale: this.packScale,
			settings: this.api.getCharacterSettings(),
			imported: this.api.getImportedCharacter(),
			atlas,
			groups: atlas && this.api.hasAnimation() ? this.atlasGroups() : undefined
		});
	}

	private exportedSpriteNames(sheets: ReadonlyArray<ReadonlyArray<Rect>>) {
		const removeFileExtension = this.packOptions.removeFileExtension ?? true;
		const prependFolderName = this.packOptions.prependFolderName ?? true;
		const names = new Map<string, string>();

		for (const sheet of sheets) {
			for (const rect of sheet) {
				const file = rect.originalFile || rect.file;
				if (!file) continue;

				const base = file.split("/").pop() as string;
				const dot = base.lastIndexOf(".");
				const bare = dot > 0 ? base.substring(0, dot) : base;
				const exported = exportedName(file, removeFileExtension, prependFolderName);

				if (exported !== bare && !names.has(bare)) names.set(bare, exported);
				if (exported !== base && !names.has(base)) names.set(base, exported);
			}
		}

		return names;
	}

	getPackedAnimation(withAnimationOffsets:boolean = true) {
		const animation = this.api.getAnimation();
		if (!animation || !this.packResult) return null;

		const sheets = this.packResult.map(sheet => sheet.data);
		const spriteOffsets = getPackedSpriteOffsets(sheets);
		const renames = withAnimationOffsets ? this.exportedSpriteNames(sheets) : undefined;

		return transformAnimationJson(animation.data, this.packScale, spriteOffsets, withAnimationOffsets ? this.api.getAnimationOffsets() : undefined, renames);
	}
}

export default APP;