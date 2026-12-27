import {
	type App,
	Component,
	Menu,
	Modal,
	Notice,
	TFile,
	setIcon,
} from 'obsidian';
import {
	exportPresentationToPptx,
	saveAndDownloadPptx,
} from '../export/pptxExporter';
import type {
	PresentationData,
	PresenterSettings,
	SlideOverflowInfo,
} from '../types';
import { renderSlide, renderSlideNotes } from './slideRenderer';
import { checkPresentationOverflow } from './overflow';
import { attachLightboxListeners, LightboxOverlay } from './lightbox';
import { OverviewGridModal } from './overviewGridModal';
import {
	applyStageScale,
	createToolbarNavControls,
	formatElapsedTimer,
	openSlideJumpModal,
	openSlideOverflowModal,
	updateOverflowButton,
} from './stageHelpers';

const SHORTCUTS_LIST: ReadonlyArray<{ keys: string; desc: string }> = [
	{ keys: '→ / ↓ / Space / L', desc: 'Next slide' },
	{ keys: '← / ↑ / H', desc: 'Previous slide' },
	{ keys: 'Home / End', desc: 'First / last slide' },
	{ keys: 'G / O', desc: 'Open visual overview grid' },
	{ keys: 'N', desc: 'Toggle speaker notes & timer' },
	{ keys: 'F', desc: 'Toggle fullscreen' },
	{ keys: 'P', desc: 'Print / export PDF' },
	{ keys: '?', desc: 'Toggle shortcuts overlay' },
	{ keys: 'Esc', desc: 'Close overlay or exit' },
];

export class PresenterModal extends Modal {
	presentation: PresentationData;
	settings: PresenterSettings;
	sourcePath: string;
	currentIndex = 0;

	private stageEl!: HTMLElement;
	private toolbarEl!: HTMLElement;
	private progressBarEl!: HTMLElement;
	private counterButtonEl!: HTMLElement;
	private overflowBtn!: HTMLElement;
	private overflowReports: SlideOverflowInfo[] = [];
	private notesBtn!: HTMLButtonElement;
	private notesDrawerEl!: HTMLElement;
	private notesContentEl!: HTMLElement;
	private nextSlideHintEl!: HTMLElement;
	private timerValueEl!: HTMLElement;
	private timerToggleBtnEl!: HTMLButtonElement;
	private printContainerEl!: HTMLElement;
	private shortcutsOverlayEl: HTMLElement | null = null;
	private isNotesOpen: boolean;
	private keyHandler!: (e: KeyboardEvent) => void;
	private mouseMoveHandler!: () => void;
	private toolbarHideTimer: number | null = null;
	private isToolbarHovered = false;
	private elapsedSeconds = 0;
	private isTimerRunning = false;
	private timerIntervalId: number | null = null;
	private resizeObserver!: ResizeObserver;
	private component: Component;
	private lightbox = new LightboxOverlay();
	private renderSequence = 0;

	constructor(
		app: App,
		presentation: PresentationData,
		settings: PresenterSettings,
		sourcePath: string,
		initialIndex = 0
	) {
		super(app);
		this.presentation = presentation;
		this.settings = settings;
		this.sourcePath = sourcePath;
		this.currentIndex =
			initialIndex >= 0 && initialIndex < presentation.slides.length ? initialIndex : 0;
		this.isNotesOpen = settings.showNotes;
		this.component = new Component();
	}

	async onOpen(): Promise<void> {
		this.component.load();

		// Configure modal layout
		this.containerEl.addClass('presenter-modal-container');
		this.modalEl.addClass('presenter-modal-fullscreen');

		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('presenter-main-content');

		// 1. Top Progress Bar
		this.progressBarEl = contentEl.createDiv({ cls: 'presenter-progress-bar' });

		// 2. Active Slide Stage (double-buffered layers live inside)
		this.stageEl = contentEl.createDiv({ cls: 'presenter-stage' });

		// 3. Speaker Notes Drawer (with timer & next slide preview)
		this.buildNotesDrawer(contentEl);

		// 4. Auto-hide Floating Navigation Toolbar
		this.buildToolbar(contentEl);

		// 5. Hidden Container for Multi-Page PDF Printing
		this.printContainerEl = contentEl.createDiv({ cls: 'presenter-print-container' });

		// 6. Setup Keyboard & Auto-hide Listeners
		this.setupKeyEvents();
		this.setupToolbarAutoHide();

		// 7. Setup Responsive Scaling
		this.setupResponsiveScaling();

		// Start presenter timer quietly so speaker can monitor elapsed time
		this.startTimer();

		// Render Initial Slide
		await this.showSlide(this.currentIndex);

		// Briefly reveal toolbar on open, then auto-hide
		this.revealToolbar();

		// Run background overflow inspection (used in jump modal, hidden on fullscreen toolbar)
		void this.runOverflowCheck();
	}

	private buildNotesDrawer(parentEl: HTMLElement): void {
		this.notesDrawerEl = parentEl.createDiv({ cls: 'presenter-notes-drawer' });
		if (!this.isNotesOpen) {
			this.notesDrawerEl.addClass('is-hidden');
		}

		const headerEl = this.notesDrawerEl.createDiv({ cls: 'presenter-notes-drawer-header' });
		const leftGroup = headerEl.createDiv({ cls: 'presenter-notes-drawer-left' });
		const titleEl = leftGroup.createDiv({ cls: 'presenter-notes-drawer-title' });
		setIcon(titleEl, 'file-text');
		titleEl.createSpan({ text: 'Speaker notes' });

		// Elapsed Timer controls
		const timerGroup = leftGroup.createDiv({ cls: 'presenter-notes-timer' });
		this.timerValueEl = timerGroup.createSpan({
			cls: 'presenter-notes-timer-value',
			text: '00:00',
		});
		this.timerToggleBtnEl = timerGroup.createEl('button', {
			cls: 'presenter-notes-timer-btn',
			attr: { 'aria-label': 'Pause timer', type: 'button' },
		});
		setIcon(this.timerToggleBtnEl, 'pause');
		this.timerToggleBtnEl.onclick = () => this.toggleTimer();

		const resetBtn = timerGroup.createEl('button', {
			cls: 'presenter-notes-timer-btn',
			attr: { 'aria-label': 'Reset timer', type: 'button' },
		});
		setIcon(resetBtn, 'rotate-ccw');
		resetBtn.onclick = () => this.resetTimer();

		const rightGroup = headerEl.createDiv({ cls: 'presenter-notes-drawer-right' });
		this.nextSlideHintEl = rightGroup.createSpan({ cls: 'presenter-notes-next-hint' });

		const closeBtn = rightGroup.createEl('button', {
			cls: 'presenter-notes-drawer-close',
			attr: { 'aria-label': 'Hide notes (n)', type: 'button' },
		});
		setIcon(closeBtn, 'chevron-down');
		closeBtn.onclick = () => this.toggleNotes();

		this.notesContentEl = this.notesDrawerEl.createDiv({ cls: 'presenter-notes-drawer-body' });
	}

	private startTimer(): void {
		if (this.timerIntervalId !== null) return;
		this.isTimerRunning = true;
		this.timerIntervalId = window.setInterval(() => {
			if (!this.isTimerRunning) return;
			this.elapsedSeconds += 1;
			if (this.timerValueEl) {
				this.timerValueEl.setText(formatElapsedTimer(this.elapsedSeconds));
			}
		}, 1000);
	}

	private toggleTimer(): void {
		this.isTimerRunning = !this.isTimerRunning;
		this.timerToggleBtnEl.empty();
		setIcon(this.timerToggleBtnEl, this.isTimerRunning ? 'pause' : 'play');
		this.timerToggleBtnEl.setAttribute(
			'aria-label',
			this.isTimerRunning ? 'Pause timer' : 'Resume timer'
		);
	}

	private resetTimer(): void {
		this.elapsedSeconds = 0;
		this.timerValueEl.setText('00:00');
	}

	private buildToolbar(parentEl: HTMLElement): void {
		const toolbarEl = parentEl.createDiv({ cls: 'presenter-toolbar' });
		this.toolbarEl = toolbarEl;

		const { counterButtonEl, overflowBtn } = createToolbarNavControls(toolbarEl, {
			initialCounterText: `1 / ${this.presentation.slides.length}`,
			prevLabel: 'Previous slide (left arrow)',
			nextLabel: 'Next slide (right arrow / space)',
			counterLabel: 'Jump to slide',
			showOverflowButton: false,
			onPrev: () => {
				void this.prevSlide();
			},
			onNext: () => {
				void this.nextSlide();
			},
			onJump: () => this.promptJump(),
			onOverflowClick: () => this.openOverflowReport(),
		});
		this.counterButtonEl = counterButtonEl;
		this.overflowBtn = overflowBtn;

		// Speaker Notes Toggle
		this.notesBtn = toolbarEl.createEl('button', {
			cls: `presenter-toolbar-btn presenter-btn-notes${this.isNotesOpen ? ' is-active' : ''}`,
			attr: { 'aria-label': 'Toggle speaker notes (n)' },
		});
		setIcon(this.notesBtn, 'file-text');
		this.notesBtn.onclick = () => this.toggleNotes();

		// Slide Overview Grid (Visual Thumbnail Sorter)
		const overviewBtn = toolbarEl.createEl('button', {
			cls: 'presenter-toolbar-btn',
			attr: { 'aria-label': 'Slide overview grid (g)' },
		});
		setIcon(overviewBtn, 'layout-grid');
		overviewBtn.onclick = () => this.openOverviewGrid();

		// Fullscreen Toggle
		const fsBtn = toolbarEl.createEl('button', {
			cls: 'presenter-toolbar-btn',
			attr: { 'aria-label': 'Toggle fullscreen (f)' },
		});
		setIcon(fsBtn, 'expand');
		fsBtn.onclick = () => this.toggleFullscreen();

		// Print / Export PDF Button (with Handout & PPTX options)
		const printBtn = toolbarEl.createEl('button', {
			cls: 'presenter-toolbar-btn',
			attr: { 'aria-label': 'Print or export (p)' },
		});
		setIcon(printBtn, 'printer');
		printBtn.onclick = (e: MouseEvent) => {
			const menu = new Menu();
			menu.addItem((item) => {
				item
					.setTitle('Print slides only (1 slide per page)')
					.setIcon('presentation')
					.onClick(() => {
						void this.printPresentation('slides');
					});
			});
			menu.addItem((item) => {
				item
					.setTitle('Print handout with notes (for distribution)')
					.setIcon('book-open')
					.onClick(() => {
						void this.printPresentation('handout');
					});
			});
			menu.addSeparator();
			menu.addItem((item) => {
				item
					.setTitle('Export as powerpoint (.pptx)')
					.setIcon('download')
					.onClick(() => {
						void this.exportPptx();
					});
			});
			menu.showAtMouseEvent(e);
		};

		// Keyboard Shortcuts Help Button
		const helpBtn = toolbarEl.createEl('button', {
			cls: 'presenter-toolbar-btn',
			attr: { 'aria-label': 'Keyboard shortcuts (?)' },
		});
		setIcon(helpBtn, 'help-circle');
		helpBtn.onclick = () => this.toggleShortcutsOverlay();

		// Close Button
		const closeBtn = toolbarEl.createEl('button', {
			cls: 'presenter-toolbar-btn presenter-btn-close',
			attr: { 'aria-label': 'Close presentation (esc)' },
		});
		setIcon(closeBtn, 'x');
		closeBtn.onclick = () => this.close();
	}

	private setupToolbarAutoHide(): void {
		this.mouseMoveHandler = () => {
			this.revealToolbar();
		};
		this.contentEl.addEventListener('mousemove', this.mouseMoveHandler);
		this.toolbarEl.addEventListener('mouseenter', () => {
			this.isToolbarHovered = true;
			this.revealToolbar();
		});
		this.toolbarEl.addEventListener('mouseleave', () => {
			this.isToolbarHovered = false;
			this.scheduleToolbarHide();
		});
	}

	private revealToolbar(): void {
		if (!this.toolbarEl) return;
		this.toolbarEl.addClass('is-visible');
		this.scheduleToolbarHide();
	}

	private scheduleToolbarHide(): void {
		if (this.toolbarHideTimer !== null) {
			window.clearTimeout(this.toolbarHideTimer);
		}
		this.toolbarHideTimer = window.setTimeout(() => {
			this.toolbarHideTimer = null;
			if (!this.isToolbarHovered && this.toolbarEl) {
				this.toolbarEl.removeClass('is-visible');
			}
		}, 2200);
	}

	private toggleShortcutsOverlay(): void {
		if (this.shortcutsOverlayEl) {
			this.closeShortcutsOverlay();
			return;
		}
		const overlay = this.contentEl.createDiv({ cls: 'presenter-shortcuts-overlay' });
		this.shortcutsOverlayEl = overlay;

		const card = overlay.createDiv({ cls: 'presenter-shortcuts-card' });
		const header = card.createDiv({ cls: 'presenter-shortcuts-header' });
		header.createEl('h3', { text: 'Keyboard shortcuts' });
		const closeBtn = header.createEl('button', {
			cls: 'presenter-shortcuts-close',
			attr: { 'aria-label': 'Close shortcuts', type: 'button' },
		});
		setIcon(closeBtn, 'x');
		closeBtn.onclick = () => this.closeShortcutsOverlay();

		const list = card.createDiv({ cls: 'presenter-shortcuts-list' });
		for (const item of SHORTCUTS_LIST) {
			const row = list.createDiv({ cls: 'presenter-shortcuts-row' });
			row.createEl('kbd', { cls: 'presenter-shortcuts-key', text: item.keys });
			row.createSpan({ cls: 'presenter-shortcuts-desc', text: item.desc });
		}

		overlay.addEventListener('click', (e) => {
			if (e.target === overlay) {
				this.closeShortcutsOverlay();
			}
		});
	}

	private closeShortcutsOverlay(): void {
		if (this.shortcutsOverlayEl) {
			this.shortcutsOverlayEl.remove();
			this.shortcutsOverlayEl = null;
		}
	}

	private async showSlide(index: number): Promise<void> {
		const total = this.presentation.slides.length;
		if (index < 0 || index >= total) return;

		this.currentIndex = index;
		const seq = ++this.renderSequence;

		// Update Progress Bar
		const progressPercent = total > 1 ? ((index + 1) / total) * 100 : 100;
		this.progressBarEl.style.width = `${progressPercent}%`;

		// Update Counter
		this.counterButtonEl.setText(`${index + 1} / ${total}`);

		const slide = this.presentation.slides[index];
		if (!slide) return;

		// Double-buffered layer for flicker-free crossfade transition
		const incomingLayer = this.stageEl.createDiv({
			cls: 'presenter-slide-layer is-entering',
		});

		await renderSlide(incomingLayer, {
			app: this.app,
			slide,
			totalSlides: total,
			config: this.presentation.frontmatter,
			settings: this.settings,
			sourcePath: this.sourcePath,
			component: this.component,
		});

		// Abort if a newer navigation started while rendering
		if (seq !== this.renderSequence) {
			incomingLayer.remove();
			return;
		}

		attachLightboxListeners(incomingLayer, this.lightbox);
		this.applySlideScale();

		// Trigger crossfade on next frame
		const existingLayers = Array.from(
			this.stageEl.querySelectorAll<HTMLElement>('.presenter-slide-layer')
		).filter((el) => el !== incomingLayer);

		window.requestAnimationFrame(() => {
			incomingLayer.addClass('is-active');
			incomingLayer.removeClass('is-entering');
			for (const oldLayer of existingLayers) {
				oldLayer.removeClass('is-active');
				oldLayer.addClass('is-leaving');
			}
		});

		window.setTimeout(() => {
			for (const oldLayer of existingLayers) {
				oldLayer.remove();
			}
		}, 180);

		// Update Speaker Notes & Next Slide preview
		await this.updateNotesContent(slide, index);
	}

	private async updateNotesContent(slide: { notes?: string }, index: number): Promise<void> {
		this.notesContentEl.empty();
		if (slide.notes && slide.notes.trim()) {
			this.notesBtn.addClass('has-notes');
			await renderSlideNotes(this.notesContentEl, {
				app: this.app,
				markdown: slide.notes,
				sourcePath: this.sourcePath,
				component: this.component,
			});
		} else {
			this.notesBtn.removeClass('has-notes');
			this.notesContentEl.createDiv({
				cls: 'presenter-notes-empty',
				text: 'No speaker notes for this slide.',
			});
		}

		const nextSlide = this.presentation.slides[index + 1];
		if (nextSlide) {
			this.nextSlideHintEl.setText(
				`Next: ${nextSlide.title || `Slide ${index + 2}`}`
			);
		} else {
			this.nextSlideHintEl.setText('End of presentation');
		}
	}

	private toggleNotes(): void {
		this.isNotesOpen = !this.isNotesOpen;
		if (this.isNotesOpen) {
			this.notesDrawerEl.removeClass('is-hidden');
			this.notesBtn.addClass('is-active');
		} else {
			this.notesDrawerEl.addClass('is-hidden');
			this.notesBtn.removeClass('is-active');
		}
		window.setTimeout(() => {
			this.applySlideScale();
		}, 50);
	}

	private async printPresentation(mode: 'slides' | 'handout'): Promise<void> {
		const notice = new Notice(
			`Preparing ${mode === 'handout' ? 'handouts with notes' : 'slides'} for printing...`,
			0
		);
		try {
			await this.preparePrintSlides(mode);
			notice.hide();
			window.print();
		} catch (err) {
			notice.hide();
			console.error('Failed to prepare slides for printing:', err);
			new Notice('Failed to prepare slides for printing. Check console for details.');
		}
	}

	private async exportPptx(): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(this.sourcePath);
		if (!(file instanceof TFile)) {
			new Notice('Source note file not found.');
			return;
		}

		const notice = new Notice('Exporting powerpoint (.pptx) presentation...', 0);
		try {
			const pptxBuffer = await exportPresentationToPptx(
				this.app,
				file,
				this.presentation,
				this.settings
			);
			const exportPath = await saveAndDownloadPptx(this.app, file, pptxBuffer);
			notice.hide();
			new Notice(`Presentation exported successfully.\nSaved to: ${exportPath}`, 5000);
		} catch (err) {
			notice.hide();
			console.error('Failed to export PowerPoint (.pptx):', err);
			new Notice('Failed to export powerpoint (.pptx). Check console for details.');
		}
	}

	private async preparePrintSlides(mode: 'slides' | 'handout' = 'slides'): Promise<void> {
		this.printContainerEl.empty();
		if (mode === 'handout') {
			this.printContainerEl.addClass('presenter-print-handout');
		} else {
			this.printContainerEl.removeClass('presenter-print-handout');
		}

		for (const slide of this.presentation.slides) {
			const wrapperEl = this.printContainerEl.createDiv({
				cls: 'presenter-print-slide-wrapper',
			});

			await renderSlide(wrapperEl, {
				app: this.app,
				slide,
				totalSlides: this.presentation.slides.length,
				config: this.presentation.frontmatter,
				settings: this.settings,
				sourcePath: this.sourcePath,
				component: this.component,
			});

			if (mode === 'handout') {
				const notesSection = wrapperEl.createDiv({ cls: 'presenter-print-notes-section' });
				notesSection.createDiv({
					cls: 'presenter-print-notes-heading',
					text: 'Detailed notes & context',
				});
				if (slide.notes && slide.notes.trim()) {
					await renderSlideNotes(notesSection, {
						app: this.app,
						markdown: slide.notes,
						sourcePath: this.sourcePath,
						component: this.component,
					});
				} else {
					notesSection.createDiv({
						cls: 'presenter-print-notes-empty',
						text: 'No additional notes provided.',
					});
				}
			}
		}
	}

	private setupKeyEvents(): void {
		this.keyHandler = (e: KeyboardEvent) => {
			if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
				return;
			}

			if (this.shortcutsOverlayEl) {
				if (e.key === 'Escape' || e.key === '?') {
					e.preventDefault();
					e.stopPropagation();
					this.closeShortcutsOverlay();
				}
				return;
			}

			switch (e.key) {
				case 'ArrowRight':
				case 'ArrowDown':
				case ' ':
				case 'PageDown':
				case 'l':
				case 'j':
					e.preventDefault();
					void this.nextSlide();
					break;
				case 'ArrowLeft':
				case 'ArrowUp':
				case 'PageUp':
				case 'h':
				case 'k':
					e.preventDefault();
					void this.prevSlide();
					break;
				case 'Home':
					e.preventDefault();
					void this.showSlide(0);
					break;
				case 'End':
					e.preventDefault();
					void this.showSlide(this.presentation.slides.length - 1);
					break;
				case 'f':
				case 'F':
					e.preventDefault();
					this.toggleFullscreen();
					break;
				case 'g':
				case 'G':
				case 'o':
				case 'O':
					e.preventDefault();
					this.openOverviewGrid();
					break;
				case 'n':
				case 'N':
					e.preventDefault();
					this.toggleNotes();
					break;
				case '?':
					e.preventDefault();
					this.toggleShortcutsOverlay();
					break;
				case 'p':
				case 'P':
					if (!e.metaKey && !e.ctrlKey) {
						e.preventDefault();
						void this.printPresentation('slides');
					}
					break;
			}
		};

		window.addEventListener('keydown', this.keyHandler);
	}

	private setupResponsiveScaling(): void {
		this.resizeObserver = new ResizeObserver(() => {
			this.applySlideScale();
		});
		this.resizeObserver.observe(this.stageEl);
	}

	private applySlideScale(): void {
		applyStageScale(this.stageEl, this.stageEl, {
			aspectRatio: this.presentation.frontmatter.aspectRatio || this.settings.aspectRatio,
			padding: 40,
			minScale: 0.2,
		});
	}

	private async nextSlide(): Promise<void> {
		if (this.currentIndex < this.presentation.slides.length - 1) {
			await this.showSlide(this.currentIndex + 1);
		}
	}

	private async prevSlide(): Promise<void> {
		if (this.currentIndex > 0) {
			await this.showSlide(this.currentIndex - 1);
		}
	}

	private promptJump(): void {
		openSlideJumpModal(
			this.app,
			this.presentation.slides,
			this.overflowReports,
			(index) => {
				void this.showSlide(index);
			}
		);
	}

	private async runOverflowCheck(): Promise<void> {
		try {
			const reports = await checkPresentationOverflow(
				this.app,
				this.presentation,
				this.settings,
				this.sourcePath,
				this.component
			);
			this.overflowReports = reports;
			updateOverflowButton(this.overflowBtn, reports);
		} catch (err) {
			console.error('Failed to check slide overflow:', err);
		}
	}

	private openOverflowReport(): void {
		const file = this.app.vault.getAbstractFileByPath(this.sourcePath);
		openSlideOverflowModal(
			this.app,
			this.overflowReports,
			file instanceof TFile ? file : null,
			(slideIndex) => {
				void this.showSlide(slideIndex);
			}
		);
	}

	private toggleFullscreen(): void {
		if (!document.fullscreenElement) {
			this.modalEl.requestFullscreen().catch((err) => {
				console.error('Failed to enter fullscreen:', err);
			});
		} else {
			document.exitFullscreen().catch((err) => {
				console.error('Failed to exit fullscreen:', err);
			});
		}
	}

	private openOverviewGrid(): void {
		new OverviewGridModal(
			this.presentation.slides,
			this.currentIndex,
			(index) => {
				void this.showSlide(index);
			},
			{
				app: this.app,
				config: this.presentation.frontmatter,
				settings: this.settings,
				sourcePath: this.sourcePath,
			}
		).open();
	}

	onClose(): void {
		this.lightbox.close();
		this.closeShortcutsOverlay();
		if (this.toolbarHideTimer !== null) {
			window.clearTimeout(this.toolbarHideTimer);
			this.toolbarHideTimer = null;
		}
		if (this.timerIntervalId !== null) {
			window.clearInterval(this.timerIntervalId);
			this.timerIntervalId = null;
		}
		if (this.mouseMoveHandler) {
			this.contentEl.removeEventListener('mousemove', this.mouseMoveHandler);
		}
		window.removeEventListener('keydown', this.keyHandler);
		if (this.resizeObserver) {
			this.resizeObserver.disconnect();
		}
		this.component.unload();
		this.contentEl.empty();
	}
}
