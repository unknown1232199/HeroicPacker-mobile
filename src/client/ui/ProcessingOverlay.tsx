import * as React from 'react';

interface Props {
	message: string;
	progress: number | null;
}

class ProcessingOverlay extends React.Component<Props> {
	private readonly overlayRef: React.RefObject<HTMLDivElement> = React.createRef();
	private showTimer: NodeJS.Timeout | null = null;

	override componentDidMount = () => {
		const overlay = this.overlayRef.current;
		if(overlay) {
			overlay.style.visibility = "hidden";
			this.showTimer = setTimeout(() => {
				if(this.overlayRef.current) this.overlayRef.current.style.visibility = "visible";
			}, 100);
		}
	}

	override componentWillUnmount = () => {
		if(this.showTimer) clearTimeout(this.showTimer);
	}

	override render() {
		const { message, progress } = this.props;
		const hasProgress = progress !== null;
		return (
			<div ref={this.overlayRef} className="processing-overlay color-white">
				<div className="processing-content">
					<img className="processing-logo" src="static/images/logoBig.png" alt="Heroic Packer" />
					<img className="processing-spinner" src="static/images/processing.gif" alt="" />
				</div>
				<div className="processing-footer">
					<div className="processing-status">
						<span>{message}</span>
						{hasProgress ? <span>{Math.round(progress)}%</span> : null}
					</div>
					<div className="processing-progress-track">
						<div className={hasProgress ? "processing-progress-fill" : "processing-progress-fill processing-progress-indeterminate"} style={hasProgress ? {width: progress + "%"} : undefined}></div>
					</div>
				</div>
			</div>
		);
	}
}

export default ProcessingOverlay;
