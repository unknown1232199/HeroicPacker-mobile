import * as React from 'react';
import type { PackResultsData } from 'types';
import type { Rect } from 'api/types';
import TypedObserver from 'TypedObserver';
import { Observer, GLOBAL_EVENT } from '../Observer';
import I18 from '../locale/I18';
import { blendModeCss } from '../utils/BlendModes';
import PreviewOptimizer from '../utils/PreviewOptimizer';

interface TextureViewProps {
	readonly data: PackResultsData;
	readonly scale: number;
	readonly selectedImages: string[];
	readonly displayOutline: boolean;
	readonly textureBack: string;
	readonly blendMode: string;
}

class TextureView extends React.Component<TextureViewProps> {
	private readonly backRef: React.RefObject<HTMLDivElement> = React.createRef();
	private readonly viewRef: React.RefObject<HTMLCanvasElement> = React.createRef();

	constructor(props: TextureViewProps) {
		super(props);
	}

	override componentDidMount = () => {
		this.updateView();
	}

	override componentDidUpdate() {
		this.updateView();
	}

	updateView = () => {
		const view = this.viewRef.current;
		if(!view) return;

		const source = this.props.data.buffer;
		const preview = PreviewOptimizer.optimize(source);
		const scaleX = preview.width / source.width;
		const scaleY = preview.height / source.height;

		view.width = preview.width;
		view.height = preview.height;
		view.style.width = Math.floor(source.width * this.props.scale) + "px";
		view.style.height = Math.floor(source.height * this.props.scale) + "px";

		const ctx = view.getContext("2d");
		if(!ctx) {
			Observer.emit(GLOBAL_EVENT.HIDE_PROCESSING);
			TypedObserver.showMessage.emit(I18.f('ERROR_NO_CONTEXT'));
			return;
		}

		ctx.clearRect(0, 0, view.width, view.height);
		if(this.props.selectedImages.length) ctx.globalAlpha = 0.35;
		ctx.drawImage(preview, 0, 0);

		if(this.props.displayOutline) {
			for(const item of this.props.data.data) {
				if(!item.cloned) this.drawOutline(ctx, item, scaleX, scaleY);
			}
		}

		ctx.globalAlpha = 1;
		for(const item of this.props.data.data) {
			if(this.props.selectedImages.indexOf(item.file) < 0 && this.props.selectedImages.indexOf(item.originalFile) < 0) continue;

			const frame = item.frame;
			const width = (item.rotated ? frame.h : frame.w) * scaleX;
			const height = (item.rotated ? frame.w : frame.h) * scaleY;
			const x = frame.x * scaleX;
			const y = frame.y * scaleY;

			ctx.clearRect(x, y, width, height);
			ctx.drawImage(preview, x, y, width, height, x, y, width, height);
			if(this.props.displayOutline) this.drawOutline(ctx, item, scaleX, scaleY);

			ctx.beginPath();
			if(ctx.setLineDash) ctx.setLineDash([4, 2]);
			ctx.strokeStyle = "#000";
			ctx.lineWidth = 1;
			ctx.rect(x, y, width, height);
			ctx.stroke();
		}

		const back = this.backRef.current;
		if(back) back.className = "texture-view " + this.props.textureBack;
	}

	drawOutline(ctx: CanvasRenderingContext2D, item: Rect, scaleX: number, scaleY: number) {
		const frame = item.frame;
		const width = (item.rotated ? frame.h : frame.w) * scaleX;
		const height = (item.rotated ? frame.w : frame.h) * scaleY;
		const x = frame.x * scaleX;
		const y = frame.y * scaleY;

		ctx.strokeStyle = "#00F";
		ctx.fillStyle = "rgba(0,0,255,0.25)";
		ctx.lineWidth = 1;
		ctx.beginPath();
		ctx.fillRect(x, y, width, height);
		ctx.rect(x, y, width, height);
		ctx.moveTo(x, y);
		ctx.lineTo(x + width, y + height);
		ctx.stroke();
	}

	onViewClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
		let selectedItem = null;
		const canvas = this.viewRef.current;
		const rect = canvas.getBoundingClientRect();
		const x = (e.clientX - rect.left) / this.props.scale;
		const y = (e.clientY - rect.top) / this.props.scale;

		for(const item of this.props.data.data) {
			let width = item.frame.w;
			let height = item.frame.h;
			if(item.rotated) {
				width = item.frame.h;
				height = item.frame.w;
			}

			if(x >= item.frame.x && x < item.frame.x + width && y >= item.frame.y && y < item.frame.y + height) {
				selectedItem = item;
				break;
			}
		}

		if(selectedItem) {
			TypedObserver.imageSelected.emit({
				isFolder: false,
				path: selectedItem.file,
				ctrlKey: e.ctrlKey || e.shiftKey,
				shiftKey: false
			});
			this.selectCloned(selectedItem);
		}

		e.preventDefault();
		e.stopPropagation();
		return false;
	}

	selectCloned = (selectedItem: Rect) => {
		for(const item of this.props.data.data) {
			if(item.cloned && item.file === selectedItem.file) {
				TypedObserver.imageSelected.emit({
					isFolder: false,
					path: item.originalFile,
					ctrlKey: true,
					shiftKey: false
				});
			}
		}
	}

	override render() {
		return (
			<div ref={this.backRef} className="texture-view">
				<canvas ref={this.viewRef} onClick={this.onViewClick} style={{mixBlendMode: blendModeCss(this.props.blendMode)}}></canvas>
			</div>
		);
	}
}

export default TextureView;