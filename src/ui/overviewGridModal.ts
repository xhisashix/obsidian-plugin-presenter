import { type App, Component, setIcon } from 'obsidian';
import type { PresenterSettings, SlideData, SlideFrontmatter } from '../types';
import { renderSlide } from './slideRenderer';
import { getSlideDimensions } from './stageHelpers';

export interface OverviewRenderContext {
	app: App;
	config: SlideFrontmatter;
	settings: PresenterSettings;
	sourcePath: string;
}

export class OverviewGridModal {
	private overlayEl: HTMLElement | null = null;
	private keydownHandler: ((e: KeyboardEvent) => void) | null = null;
	private renderComponent: Component | null = null;
	private resizeObserver: ResizeObserver | null = null;
	private isOpen = false;

	constructor(
		private slides: SlideData[],
		private currentIndex: number,
		private onSelectSlide: (index: number) => void,
		private renderContext?: OverviewRenderContext
	) {}

	open(): void {
		this.close();
		this.isOpen = true;

		const overlay = document.body.createDiv({ cls: 'presenter-overview-overlay' });
		this.overlayEl = overlay;

		// Header
		const header = overlay.createDiv({ cls: 'presenter-overview-header' });
		const titleEl = header.createDiv({ cls: 'presenter-overview-title' });
		const titleIcon = titleEl.createSpan({ cls: 'presenter-overview-title-icon' });
		setIcon(titleIcon, 'layout-grid');
		titleEl.createSpan({ text: 'Slide overview' });
		titleEl.createSpan({
			cls: 'presenter-overview-count',
			text: `${this.slides.length} ${this.slides.length === 1 ? 'slide' : 'slides'}`,
		});

		const closeBtn = header.createEl('button', {
			cls: 'presenter-overview-close-btn',
			attr: { 'aria-label': 'Close overview (esc)', type: 'button' },
		});
		setIcon(closeBtn, 'x');
		closeBtn.addEventListener('click', () => this.close());

		// Grid Container
		const grid = overlay.createDiv({ cls: 'presenter-overview-grid' });
		const previewFrames: HTMLElement[] = [];

		this.slides.forEach((slide, idx) => {
			const isCurrent = idx === this.currentIndex;
			const layout = slide.layout ?? slide.type;
			const isSection = layout === 'section';

			const thumb = grid.createDiv({
				cls: `presenter-overview-thumb${isCurrent ? ' is-active' : ''}${isSection ? ' is-section' : ''}${this.renderContext ? ' has-visual' : ''}`,
				attr: { role: 'button', tabindex: '0' },
			});

			if (this.renderContext) {
				const frame = thumb.createDiv({ cls: 'presenter-overview-preview-frame' });
				const aspectRatio =
					this.renderContext.config.aspectRatio ||
					this.renderContext.settings.aspectRatio ||
					'16:9';
				frame.style.aspectRatio = aspectRatio === '4:3' ? '4 / 3' : '16 / 9';
				previewFrames.push(frame);
			}

			const footer = thumb.createDiv({ cls: 'presenter-overview-thumb-meta' });
			const badgeRow = footer.createDiv({ cls: 'presenter-overview-thumb-badge' });
			const typeLabel =
				layout === 'cover'
					? 'Cover'
					: isSection
						? 'Section'
						: layout === 'quote'
							? 'Quote'
							: String(idx + 1).padStart(2, '0');
			badgeRow.setText(typeLabel);

			const slideTitle = footer.createDiv({ cls: 'presenter-overview-thumb-title' });
			slideTitle.setText(slide.title || `Slide ${idx + 1}`);

			const selectSlide = () => {
				this.close();
				this.onSelectSlide(idx);
			};
			thumb.addEventListener('click', selectSlide);
			thumb.addEventListener('keydown', (e: KeyboardEvent) => {
				if (e.key === 'Enter' || e.key === ' ') {
					e.preventDefault();
					selectSlide();
				}
			});
		});

		if (this.renderContext && previewFrames.length > 0) {
			void this.renderThumbnails(previewFrames, this.renderContext);
		}

		// Close on Escape, G, or O
		this.keydownHandler = (e: KeyboardEvent) => {
			if (
				e.key === 'Escape' ||
				e.key === 'g' ||
				e.key === 'G' ||
				e.key === 'o' ||
				e.key === 'O'
			) {
				e.preventDefault();
				e.stopPropagation();
				this.close();
			}
		};
		window.addEventListener('keydown', this.keydownHandler, true);

		// Dismiss on overlay background click
		overlay.addEventListener('click', (e) => {
			if (e.target === overlay) {
				this.close();
			}
		});
	}

	private async renderThumbnails(
		frames: HTMLElement[],
		ctx: OverviewRenderContext
	): Promise<void> {
		const component = new Component();
		component.load();
		this.renderComponent = component;

		const aspectRatio = ctx.config.aspectRatio || ctx.settings.aspectRatio || '16:9';
		const { width: baseWidth, height: baseHeight } = getSlideDimensions(aspectRatio);

		const scaleFrame = (frame: HTMLElement) => {
			const card = frame.querySelector<HTMLElement>('.presenter-slide-card');
			if (!card) return;
			const rect = frame.getBoundingClientRect();
			if (rect.width <= 0 || rect.height <= 0) return;
			const scale = Math.min(rect.width / baseWidth, rect.height / baseHeight);
			card.style.transform = `scale(${scale})`;
		};

		this.resizeObserver = new ResizeObserver(() => {
			for (const frame of frames) {
				scaleFrame(frame);
			}
		});
		if (this.overlayEl) {
			this.resizeObserver.observe(this.overlayEl);
		}

		for (let i = 0; i < this.slides.length; i++) {
			if (!this.isOpen) return;
			const slide = this.slides[i];
			const frame = frames[i];
			if (!slide || !frame) continue;

			try {
				const card = await renderSlide(frame, {
					app: ctx.app,
					slide,
					totalSlides: this.slides.length,
					config: ctx.config,
					settings: ctx.settings,
					sourcePath: ctx.sourcePath,
					component,
				});
				if (!this.isOpen) return;
				card.addClass('is-thumbnail');
				scaleFrame(frame);
			} catch (err) {
				console.error('Failed to render overview thumbnail:', err);
			}
		}
	}

	close(): void {
		this.isOpen = false;
		if (this.keydownHandler) {
			window.removeEventListener('keydown', this.keydownHandler, true);
			this.keydownHandler = null;
		}
		if (this.resizeObserver) {
			this.resizeObserver.disconnect();
			this.resizeObserver = null;
		}
		if (this.renderComponent) {
			this.renderComponent.unload();
			this.renderComponent = null;
		}
		if (this.overlayEl) {
			this.overlayEl.remove();
			this.overlayEl = null;
		}
	}
}
