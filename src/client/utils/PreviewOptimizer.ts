const MAX_PREVIEW_EDGE = 768;
const MAX_PREVIEW_PIXELS = 512 * 512;

const previews = new WeakMap<HTMLCanvasElement, {
	width: number;
	height: number;
	preview: HTMLCanvasElement;
}>();

class PreviewOptimizer {
	static getPreviewSize(width: number, height: number) {
		const ratio = Math.min(1, MAX_PREVIEW_EDGE / Math.max(width, height), Math.sqrt(MAX_PREVIEW_PIXELS / (width * height)));
		return { width: Math.max(1, Math.floor(width * ratio)), height: Math.max(1, Math.floor(height * ratio)) };
	}

	static drawPreview(source: CanvasImageSource, target: HTMLCanvasElement, width: number, height: number) {
		const size = this.getPreviewSize(width, height);
		target.width = size.width;
		target.height = size.height;
		const context = target.getContext("2d");
		if(!context) return { scaleX: 1, scaleY: 1, width, height };
		context.clearRect(0, 0, size.width, size.height);
		context.imageSmoothingEnabled = size.width < width || size.height < height;
		context.imageSmoothingQuality = "low";
		context.drawImage(source, 0, 0, size.width, size.height);
		return { scaleX: size.width / width, scaleY: size.height / height, ...size };
	}

	static invalidate(source: HTMLCanvasElement): void {
		const cached = previews.get(source);
		if(!cached) return;

		cached.preview.width = 0;
		cached.preview.height = 0;
		previews.delete(source);
	}

	static optimize(source: HTMLCanvasElement): HTMLCanvasElement {
		const cached = previews.get(source);
		if(cached && cached.width === source.width && cached.height === source.height) return cached.preview;

		const width = source.width;
		const height = source.height;
		if(!width || !height) return source;

		const ratio = Math.min(
			1,
			MAX_PREVIEW_EDGE / Math.max(width, height),
			Math.sqrt(MAX_PREVIEW_PIXELS / (width * height))
		);
		if(ratio >= 1) return source;

		const preview = document.createElement("canvas");
		preview.width = Math.max(1, Math.floor(width * ratio));
		preview.height = Math.max(1, Math.floor(height * ratio));

		const context = preview.getContext("2d");
		if(!context) return source;

		context.imageSmoothingEnabled = true;
		context.imageSmoothingQuality = "low";
		context.drawImage(source, 0, 0, preview.width, preview.height);

		previews.set(source, { width, height, preview });
		return preview;
	}
}

export default PreviewOptimizer;