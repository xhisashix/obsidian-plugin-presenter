import {
	Component,
	ItemView,
	MarkdownView,
	Menu,
	Notice,
	type TFile,
	type WorkspaceLeaf,
	setIcon,
} from 'obsidian';
import {
	estimateScriptMetrics,
	extractAiSlideBlueprint,
	extractPresentationSummary,
} from '../commands/exportSummary';
import { getSlideIndexAtLine, parsePresentation } from '../parser/slideParser';
import {
	type PresentationData,
	type SlideData,
	type SlideOverflowInfo,
	VIEW_TYPE_PRESENTER_PREVIEW,
} from '../types';
import { renderSlide, renderSlideNotes } from './slideRenderer';
import {
	type SlideOverflowCache,
	checkPresentationOverflow,
} from './overflow';
import {
	applyStageScale,
	formatDuration,
	openSlideJumpModal,
	openSlideOverflowModal,
	updateOverflowButton,
} from './stageHelpers';
import { TemplateNavigatorModal } from './templateNavigatorModal';
import type PresenterPlugin from '../main';

export class PresenterPreviewView extends ItemView {
	private plugin: PresenterPlugin;
	private presentation: PresentationData | null = null;
	private currentFile: TFile | null = null;
	private currentIndex = 0;
	private followCursor = true;
	private showScriptDock = true;
	private showFilmstrip = false;
	private scriptDockHeight = 168;
	private isResizingDock = false;
	private cachedRawMarkdown = '';

	private stageEl!: HTMLElement;
	private counterButtonEl!: HTMLButtonElement;
	private pinButtonEl!: HTMLButtonElement;
	private filmstripToggleBtnEl!: HTMLButtonElement;
	private notesToggleBtnEl!: HTMLButtonElement;
	private emptyMessageEl!: HTMLElement;
	private stageWrapperEl!: HTMLElement;
	private filmstripEl!: HTMLElement;
	private scriptDockEl!: HTMLElement;
	private scriptResizerEl!: HTMLElement;
	private scriptMetaEl!: HTMLElement;
	private scriptTotalMetaEl!: HTMLElement;
	private scriptBodyEl!: HTMLElement;
	private overflowBtn!: HTMLButtonElement;
	private overflowReports: SlideOverflowInfo[] = [];
	private overflowCache: SlideOverflowCache = new Map();

	private resizeObserver!: ResizeObserver;
	private component: Component;
	private debounceTimer: number | null = null;
	private cursorCheckTimer: number | null = null;
	private overflowCheckTimer: number | null = null;

	constructor(leaf: WorkspaceLeaf, plugin: PresenterPlugin) {
		super(leaf);
		this.plugin = plugin;
		this.showScriptDock = plugin.settings.showNotes ?? true;
		this.component = new Component();
	}

	getViewType(): string {
		return VIEW_TYPE_PRESENTER_PREVIEW;
	}

	getDisplayText(): string {
		return 'Presenter studio';
	}

	getIcon(): string {
		return 'presentation';
	}

	async onOpen(): Promise<void> {
		this.component.load();

		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('presenter-preview-container');

		// 1. 3-Zone Studio Toolbar
		this.buildToolbar(contentEl);

		// 2. Stage wrapper and Stage (16:9 Visual Storyboard)
		this.stageWrapperEl = contentEl.createDiv({ cls: 'presenter-preview-stage-wrapper' });
		this.stageEl = this.stageWrapperEl.createDiv({ cls: 'presenter-stage presenter-preview-stage' });

		// 3. Polished Empty State
		this.buildEmptyState(this.stageWrapperEl);

		// 4. Collapsible Filmstrip
		this.filmstripEl = contentEl.createDiv({
			cls: `presenter-preview-filmstrip${this.showFilmstrip ? '' : ' is-hidden'}`,
		});

		// 5. Smart Resizable Speaker Script & Context Dock
		this.buildScriptDock(contentEl);

		// 6. Setup responsive scaling & drag resizer
		this.setupResponsiveScaling();
		this.setupDockResizer();

		// 7. Register workspace and DOM events
		this.setupEventListeners();

		// 8. Initial render from active file
		await this.syncFromActiveView();
	}

	private buildToolbar(parentEl: HTMLElement): void {
		const toolbarEl = parentEl.createDiv({ cls: 'presenter-preview-toolbar' });

		// Left Zone: Slide navigation + tracking + filmstrip toggle
		const leftZone = toolbarEl.createDiv({ cls: 'presenter-toolbar-zone is-left' });

		const prevBtn = leftZone.createEl('button', {
			cls: 'presenter-toolbar-btn',
			attr: { 'aria-label': 'Previous slide' },
		});
		setIcon(prevBtn, 'chevron-left');
		prevBtn.onclick = () => {
			void this.prevSlide();
		};

		this.counterButtonEl = leftZone.createEl('button', {
			cls: 'presenter-toolbar-counter',
			text: '0 / 0',
			attr: { 'aria-label': 'Jump to slide' },
		});
		this.counterButtonEl.onclick = () => this.promptJump();

		const nextBtn = leftZone.createEl('button', {
			cls: 'presenter-toolbar-btn',
			attr: { 'aria-label': 'Next slide' },
		});
		setIcon(nextBtn, 'chevron-right');
		nextBtn.onclick = () => {
			void this.nextSlide();
		};

		leftZone.createDiv({ cls: 'presenter-toolbar-sep' });

		this.pinButtonEl = leftZone.createEl('button', {
			cls: 'presenter-toolbar-btn presenter-pin-btn',
		});
		setIcon(this.pinButtonEl, 'locate');
		this.pinButtonEl.onclick = () => this.toggleFollowCursor();
		this.updateFollowCursorUi();

		this.filmstripToggleBtnEl = leftZone.createEl('button', {
			cls: `presenter-toolbar-btn presenter-btn-filmstrip${this.showFilmstrip ? ' is-active' : ''}`,
			attr: { 'aria-label': 'Toggle slide filmstrip' },
		});
		setIcon(this.filmstripToggleBtnEl, 'gallery-horizontal');
		this.filmstripToggleBtnEl.onclick = () => this.toggleFilmstrip();

		// Center Zone: Quiet status / overflow badge
		const centerZone = toolbarEl.createDiv({ cls: 'presenter-toolbar-zone is-center' });
		this.overflowBtn = centerZone.createEl('button', {
			cls: 'presenter-toolbar-overflow-btn is-hidden',
			attr: { 'aria-label': 'Slide overflow inspection' },
		});
		setIcon(this.overflowBtn, 'alert-triangle');
		this.overflowBtn.createSpan({ cls: 'presenter-toolbar-overflow-count', text: '0' });
		this.overflowBtn.onclick = () => this.openOverflowReport();

		// Right Zone: Templates, Script dock, Share/Export menu, Primary Present CTA
		const rightZone = toolbarEl.createDiv({ cls: 'presenter-toolbar-zone is-right' });

		const templateBtn = rightZone.createEl('button', {
			cls: 'presenter-toolbar-btn presenter-btn-templates',
			attr: { 'aria-label': 'Open template navigator' },
		});
		setIcon(templateBtn, 'layout-template');
		templateBtn.onclick = () => {
			new TemplateNavigatorModal(this.app, {
				targetFilePath: this.currentFile?.path ?? null,
			}).open();
		};

		this.notesToggleBtnEl = rightZone.createEl('button', {
			cls: `presenter-toolbar-btn presenter-btn-notes${this.showScriptDock ? ' is-active' : ''}`,
			attr: { 'aria-label': 'Toggle speaker script dock' },
		});
		setIcon(this.notesToggleBtnEl, 'file-text');
		this.notesToggleBtnEl.onclick = () => this.toggleScriptDock();

		const shareBtn = rightZone.createEl('button', {
			cls: 'presenter-toolbar-btn presenter-btn-blueprint',
			attr: { 'aria-label': 'Share & export options' },
		});
		setIcon(shareBtn, 'share-2');
		shareBtn.onclick = (e: MouseEvent) => {
			const menu = new Menu();
			menu.addItem((item) => {
				item
					.setTitle('Copy AI slide prompt & storyboard blueprint')
					.setIcon('sparkles')
					.onClick(() => {
						void this.copyAiBlueprint();
					});
			});
			menu.addItem((item) => {
				item
					.setTitle('Copy executive summary for sharing')
					.setIcon('clipboard-copy')
					.onClick(() => {
						void this.copySummary();
					});
			});
			menu.addSeparator();
			menu.addItem((item) => {
				item
					.setTitle('Export as standalone HTML')
					.setIcon('globe')
					.onClick(() => {
						void this.plugin.exportHtmlForActiveFile();
					});
			});
			menu.addItem((item) => {
				item
					.setTitle('Export as powerpoint (.pptx)')
					.setIcon('download')
					.onClick(() => {
						void this.plugin.exportPptxForActiveFile();
					});
			});
			menu.showAtMouseEvent(e);
		};

		const playBtn = rightZone.createEl('button', {
			cls: 'presenter-toolbar-primary-btn presenter-btn-start',
			attr: { 'aria-label': 'Start fullscreen presentation' },
		});
		const playIcon = playBtn.createSpan({ cls: 'presenter-toolbar-primary-icon' });
		setIcon(playIcon, 'play');
		playBtn.createSpan({ text: 'Present' });
		playBtn.onclick = () => {
			if (this.currentFile) {
				void this.plugin.startPresentationForFile(this.currentFile, this.currentIndex);
			}
		};
	}

	private buildEmptyState(parentEl: HTMLElement): void {
		this.emptyMessageEl = parentEl.createDiv({ cls: 'presenter-preview-empty' });
		const iconEl = this.emptyMessageEl.createDiv({ cls: 'presenter-preview-empty-icon' });
		setIcon(iconEl, 'presentation');
		this.emptyMessageEl.createDiv({
			cls: 'presenter-preview-empty-title',
			text: 'No active slide deck',
		});
		this.emptyMessageEl.createDiv({
			cls: 'presenter-preview-empty-desc',
			text: 'Open a Markdown note using # H1 for the cover and ## H2 for each slide, or start from a curated layout template.',
		});
		const ctaBtn = this.emptyMessageEl.createEl('button', {
			cls: 'presenter-preview-empty-cta',
			attr: { type: 'button' },
		});
		const ctaIcon = ctaBtn.createSpan({ cls: 'presenter-preview-empty-cta-icon' });
		setIcon(ctaIcon, 'layout-template');
		ctaBtn.createSpan({ text: 'Browse templates' });
		ctaBtn.onclick = () => {
			new TemplateNavigatorModal(this.app, {
				targetFilePath: this.currentFile?.path ?? null,
			}).open();
		};
	}

	private buildScriptDock(parentEl: HTMLElement): void {
		this.scriptDockEl = parentEl.createDiv({
			cls: `presenter-preview-script-dock${this.showScriptDock ? '' : ' is-hidden'}`,
		});
		this.scriptDockEl.style.height = `${this.scriptDockHeight}px`;

		this.scriptResizerEl = this.scriptDockEl.createDiv({
			cls: 'presenter-preview-script-resizer',
			attr: { 'aria-label': 'Resize speaker script dock', role: 'separator' },
		});

		const headerEl = this.scriptDockEl.createDiv({ cls: 'presenter-preview-script-header' });
		const titleEl = headerEl.createDiv({ cls: 'presenter-preview-script-title' });
		const iconSpan = titleEl.createSpan({ cls: 'presenter-preview-script-icon' });
		setIcon(iconSpan, 'file-text');
		titleEl.createSpan({ text: 'Speaker script' });

		const metaGroup = headerEl.createDiv({ cls: 'presenter-preview-script-meta-group' });
		this.scriptMetaEl = metaGroup.createSpan({ cls: 'presenter-preview-script-meta' });
		this.scriptTotalMetaEl = metaGroup.createSpan({ cls: 'presenter-preview-script-total' });

		this.scriptBodyEl = this.scriptDockEl.createDiv({ cls: 'presenter-preview-script-body' });
	}

	private setupDockResizer(): void {
		let startY = 0;
		let startHeight = this.scriptDockHeight;

		const onPointerMove = (e: PointerEvent) => {
			if (!this.isResizingDock) return;
			const delta = startY - e.clientY;
			const maxH = Math.max(120, Math.round(this.contentEl.clientHeight * 0.55));
			this.scriptDockHeight = Math.max(80, Math.min(maxH, startHeight + delta));
			this.scriptDockEl.removeClass('is-compact');
			this.scriptDockEl.style.height = `${this.scriptDockHeight}px`;
			this.applySlideScale();
		};

		const onPointerUp = () => {
			if (!this.isResizingDock) return;
			this.isResizingDock = false;
			this.scriptDockEl.removeClass('is-resizing');
			document.body.removeClass('presenter-resizing-dock');
		};

		this.registerDomEvent(this.scriptResizerEl, 'pointerdown', (e: PointerEvent) => {
			if (this.scriptDockEl.hasClass('is-compact')) return;
			e.preventDefault();
			this.isResizingDock = true;
			startY = e.clientY;
			startHeight = this.scriptDockEl.getBoundingClientRect().height;
			this.scriptDockEl.addClass('is-resizing');
			document.body.addClass('presenter-resizing-dock');
		});

		this.registerDomEvent(window, 'pointermove', onPointerMove);
		this.registerDomEvent(window, 'pointerup', onPointerUp);
	}

	private toggleFilmstrip(): void {
		this.showFilmstrip = !this.showFilmstrip;
		if (this.showFilmstrip) {
			this.filmstripEl.removeClass('is-hidden');
			this.filmstripToggleBtnEl.addClass('is-active');
			this.renderFilmstrip();
		} else {
			this.filmstripEl.addClass('is-hidden');
			this.filmstripToggleBtnEl.removeClass('is-active');
		}
		window.setTimeout(() => {
			this.applySlideScale();
		}, 30);
	}

	private renderFilmstrip(): void {
		this.filmstripEl.empty();
		if (!this.presentation || this.presentation.slides.length === 0) return;

		const overflowIndices = new Set(
			this.overflowReports.filter((r) => r.isOverflowing).map((r) => r.slideIndex)
		);

		this.presentation.slides.forEach((slide, idx) => {
			const layout = slide.layout ?? slide.type;
			const isActive = idx === this.currentIndex;
			const hasNotes = Boolean(slide.notes && slide.notes.trim().length > 0);
			const isOverflowing = overflowIndices.has(idx);

			const card = this.filmstripEl.createDiv({
				cls: `presenter-filmstrip-item${isActive ? ' is-active' : ''}${layout === 'section' ? ' is-section' : ''}${isOverflowing ? ' is-overflowing' : ''}`,
				attr: { role: 'button', tabindex: '0' },
			});

			const topRow = card.createDiv({ cls: 'presenter-filmstrip-item-top' });
			topRow.createSpan({
				cls: 'presenter-filmstrip-num',
				text: String(idx + 1),
			});

			const badges = topRow.createDiv({ cls: 'presenter-filmstrip-indicators' });
			if (layout === 'cover' || layout === 'section' || layout === 'quote') {
				badges.createSpan({
					cls: 'presenter-filmstrip-type',
					text: layout === 'cover' ? 'Cover' : layout === 'section' ? 'Sec' : 'Quote',
				});
			}
			if (hasNotes) {
				const noteDot = badges.createSpan({
					cls: 'presenter-filmstrip-dot is-note',
					attr: { title: 'Has speaker script' },
				});
				noteDot.setAttribute('aria-label', 'Has speaker script');
			}
			if (isOverflowing) {
				const warnDot = badges.createSpan({
					cls: 'presenter-filmstrip-dot is-warn',
					attr: { title: 'Overflow warning' },
				});
				warnDot.setAttribute('aria-label', 'Overflow warning');
			}

			card.createDiv({
				cls: 'presenter-filmstrip-title',
				text: slide.title || (layout === 'cover' ? 'Cover slide' : `Slide ${idx + 1}`),
			});

			card.addEventListener('click', () => {
				void this.showSlide(idx);
			});
			card.addEventListener('keydown', (e: KeyboardEvent) => {
				if (e.key === 'Enter' || e.key === ' ') {
					e.preventDefault();
					void this.showSlide(idx);
				}
			});

			if (isActive && typeof card.scrollIntoView === 'function') {
				window.requestAnimationFrame(() => {
					card.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
				});
			}
		});
	}

	private updateFilmstripActiveState(): void {
		if (!this.showFilmstrip) return;
		const items = this.filmstripEl.querySelectorAll<HTMLElement>('.presenter-filmstrip-item');
		items.forEach((item, idx) => {
			if (idx === this.currentIndex) {
				item.addClass('is-active');
				if (typeof item.scrollIntoView === 'function') {
					item.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
				}
			} else {
				item.removeClass('is-active');
			}
		});
	}

	private toggleScriptDock(): void {
		this.showScriptDock = !this.showScriptDock;
		if (this.showScriptDock) {
			this.scriptDockEl.removeClass('is-hidden');
			this.notesToggleBtnEl.addClass('is-active');
		} else {
			this.scriptDockEl.addClass('is-hidden');
			this.notesToggleBtnEl.removeClass('is-active');
		}
		window.setTimeout(() => {
			this.applySlideScale();
		}, 30);
	}

	private async copyAiBlueprint(): Promise<void> {
		if (!this.presentation) {
			new Notice('Please open a presentation note first.');
			return;
		}
		try {
			const blueprint = extractAiSlideBlueprint(this.presentation);
			await navigator.clipboard.writeText(blueprint);
			new Notice('AI slide blueprint & speaker script copied to clipboard.');
		} catch (err) {
			console.error('Failed to copy AI slide blueprint:', err);
			new Notice('Failed to copy AI slide blueprint.');
		}
	}

	private async copySummary(): Promise<void> {
		if (!this.presentation) {
			new Notice('Please open a presentation note first.');
			return;
		}
		try {
			const summary = extractPresentationSummary(this.presentation);
			await navigator.clipboard.writeText(summary);
			new Notice('Presentation summary copied to clipboard.');
		} catch (err) {
			console.error('Failed to copy presentation summary:', err);
			new Notice('Failed to copy presentation summary.');
		}
	}

	private computeTotalEstimatedSeconds(): number {
		if (!this.presentation) return 0;
		return this.presentation.slides.reduce((sum, slide) => {
			const { estimatedSeconds } = estimateScriptMetrics(slide.notes);
			return sum + estimatedSeconds;
		}, 0);
	}

	private async updateScriptDock(slide: SlideData): Promise<void> {
		this.scriptBodyEl.empty();
		this.scriptMetaEl.empty();

		const totalSec = this.computeTotalEstimatedSeconds();
		this.scriptTotalMetaEl.setText(totalSec > 0 ? `Total ~${formatDuration(totalSec)}` : '');

		if (slide.notes && slide.notes.trim() && this.currentFile) {
			this.notesToggleBtnEl.addClass('has-notes');
			this.scriptDockEl.removeClass('is-compact');
			this.scriptDockEl.style.height = `${this.scriptDockHeight}px`;

			const { charCount, estimatedSeconds } = estimateScriptMetrics(slide.notes);
			if (charCount > 0) {
				this.scriptMetaEl.setText(`${charCount} chars · ~${formatDuration(estimatedSeconds)}`);
			}
			await renderSlideNotes(this.scriptBodyEl, {
				app: this.app,
				markdown: slide.notes,
				sourcePath: this.currentFile.path,
				component: this.component,
			});
		} else {
			this.notesToggleBtnEl.removeClass('has-notes');
			this.scriptDockEl.addClass('is-compact');
			this.scriptDockEl.setCssProps({ height: '' });
			this.scriptMetaEl.setText('No script · add > [!note]');
		}
	}

	private updateFollowCursorUi(): void {
		if (this.followCursor) {
			this.pinButtonEl.addClass('is-active');
			this.pinButtonEl.setAttribute(
				'aria-label',
				'Cursor tracking: enabled (click to lock)'
			);
		} else {
			this.pinButtonEl.removeClass('is-active');
			this.pinButtonEl.setAttribute(
				'aria-label',
				'Cursor tracking: locked (click to enable)'
			);
		}
	}

	private toggleFollowCursor(): void {
		this.followCursor = !this.followCursor;
		this.updateFollowCursorUi();
		if (this.followCursor) {
			this.checkCursorSync();
		}
	}

	private setupResponsiveScaling(): void {
		this.resizeObserver = new ResizeObserver(() => {
			this.applySlideScale();
		});
		this.resizeObserver.observe(this.stageWrapperEl);
	}

	private applySlideScale(): void {
		applyStageScale(this.stageEl, this.stageWrapperEl, {
			aspectRatio: this.presentation?.frontmatter.aspectRatio || this.plugin.settings.aspectRatio,
			padding: 24,
			minScale: 0.05,
		});
	}

	private setupEventListeners(): void {
		this.registerEvent(
			this.app.workspace.on('file-open', (file) => {
				if (file && file.extension === 'md') {
					void this.loadFile(file);
				}
			})
		);

		this.registerEvent(
			this.app.workspace.on('active-leaf-change', (leaf) => {
				if (leaf?.view instanceof MarkdownView && leaf.view.file) {
					void this.loadFile(leaf.view.file);
				}
			})
		);

		this.registerEvent(
			this.app.workspace.on('editor-change', (editor, info) => {
				const activeFile = info?.file || this.app.workspace.getActiveFile();
				if (!activeFile || activeFile.extension !== 'md') return;

				if (this.currentFile?.path !== activeFile.path) {
					this.currentFile = activeFile;
				}

				const cursorLine = editor.getCursor().line;
				this.debouncedUpdate(editor.getValue(), cursorLine);
			})
		);

		this.registerDomEvent(document, 'selectionchange', () => {
			this.debouncedCursorCheck();
		});
	}

	private debouncedCursorCheck(): void {
		if (!this.followCursor) return;
		if (this.cursorCheckTimer !== null) {
			window.clearTimeout(this.cursorCheckTimer);
		}
		this.cursorCheckTimer = window.setTimeout(() => {
			this.cursorCheckTimer = null;
			this.checkCursorSync();
		}, 60);
	}

	private checkCursorSync(): void {
		if (!this.followCursor || !this.presentation || this.presentation.slides.length === 0) return;

		const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
		if (!activeView || !activeView.file || activeView.file.path !== this.currentFile?.path) return;

		const cursorLine = activeView.editor.getCursor().line;
		const targetSlideIndex = getSlideIndexAtLine(this.presentation.slides, cursorLine);

		if (targetSlideIndex !== this.currentIndex) {
			void this.showSlide(targetSlideIndex);
		}
	}

	private debouncedUpdate(rawMarkdown: string, cursorLine?: number): void {
		if (this.debounceTimer !== null) {
			window.clearTimeout(this.debounceTimer);
		}

		this.debounceTimer = window.setTimeout(() => {
			this.debounceTimer = null;
			this.updatePresentation(rawMarkdown, cursorLine);
		}, 250);
	}

	private async syncFromActiveView(): Promise<void> {
		const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
		if (activeView && activeView.file) {
			await this.loadFile(activeView.file);
		} else {
			const activeFile = this.app.workspace.getActiveFile();
			if (activeFile && activeFile.extension === 'md') {
				await this.loadFile(activeFile);
			} else {
				this.showEmptyState();
			}
		}
	}

	public async loadFile(file: TFile): Promise<void> {
		if (file.extension !== 'md') return;
		const fileChanged = this.currentFile?.path !== file.path;
		this.currentFile = file;
		if (fileChanged) {
			this.cachedRawMarkdown = '';
			this.overflowCache.clear();
		}

		try {
			const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
			let content = '';
			let cursorLine: number | undefined;

			if (activeView && activeView.file?.path === file.path) {
				content = activeView.editor.getValue();
				cursorLine = activeView.editor.getCursor().line;
			} else {
				content = await this.app.vault.read(file);
			}

			this.updatePresentation(content, cursorLine);
		} catch (err) {
			console.error('Failed to load presentation preview file:', err);
			this.showEmptyState();
		}
	}

	private updatePresentation(content: string, cursorLine?: number): void {
		if (!this.currentFile) {
			this.showEmptyState();
			return;
		}

		if (this.cachedRawMarkdown === content && this.presentation) {
			if (this.followCursor && cursorLine !== undefined) {
				const targetIndex = getSlideIndexAtLine(this.presentation.slides, cursorLine);
				if (targetIndex !== this.currentIndex) {
					void this.showSlide(targetIndex);
				}
			}
			return;
		}

		this.cachedRawMarkdown = content;
		this.presentation = parsePresentation(content, {
			defaultColumnStyle: this.plugin.settings.defaultColumnStyle,
			enableBadges: this.plugin.settings.enableBadges,
			enableSmartLayouts: this.plugin.settings.enableSmartLayouts,
			inheritSlideHeadings: this.plugin.settings.inheritSlideHeadings,
			headingContinuationPrefix: this.plugin.settings.headingContinuationPrefix,
		});

		if (this.presentation.slides.length === 0) {
			this.showEmptyState();
			return;
		}

		this.emptyMessageEl.addClass('is-hidden');
		this.stageEl.removeClass('is-hidden');

		let targetIndex = this.currentIndex;
		if (this.followCursor && cursorLine !== undefined) {
			targetIndex = getSlideIndexAtLine(this.presentation.slides, cursorLine);
		} else if (targetIndex >= this.presentation.slides.length) {
			targetIndex = this.presentation.slides.length - 1;
		}

		void this.showSlide(targetIndex);
		if (this.showFilmstrip) {
			this.renderFilmstrip();
		}
		this.scheduleOverflowCheck();
	}

	private showEmptyState(): void {
		this.presentation = null;
		this.cachedRawMarkdown = '';
		this.overflowCache.clear();
		this.stageEl.empty();
		this.stageEl.addClass('is-hidden');
		this.emptyMessageEl.removeClass('is-hidden');
		this.counterButtonEl.setText('0 / 0');
		this.overflowReports = [];
		updateOverflowButton(this.overflowBtn, []);
		if (this.filmstripEl) {
			this.filmstripEl.empty();
		}
		if (this.scriptBodyEl && this.scriptMetaEl) {
			this.scriptBodyEl.empty();
			this.scriptMetaEl.setText('');
			this.scriptTotalMetaEl?.setText('');
			this.scriptDockEl?.addClass('is-compact');
			this.notesToggleBtnEl?.removeClass('has-notes');
		}
	}

	public async showSlide(index: number): Promise<void> {
		if (!this.presentation || this.presentation.slides.length === 0) {
			this.showEmptyState();
			return;
		}

		const total = this.presentation.slides.length;
		const boundedIndex = Math.max(0, Math.min(index, total - 1));
		this.currentIndex = boundedIndex;

		this.counterButtonEl.setText(`${boundedIndex + 1} / ${total}`);
		this.updateFilmstripActiveState();

		this.stageEl.empty();
		const slide = this.presentation.slides[boundedIndex];
		if (!slide || !this.currentFile) return;

		await renderSlide(this.stageEl, {
			app: this.app,
			slide,
			totalSlides: total,
			config: this.presentation.frontmatter,
			settings: this.plugin.settings,
			sourcePath: this.currentFile.path,
			component: this.component,
		});

		await this.updateScriptDock(slide);

		this.applySlideScale();
	}

	private async nextSlide(): Promise<void> {
		if (!this.presentation) return;
		if (this.currentIndex < this.presentation.slides.length - 1) {
			await this.showSlide(this.currentIndex + 1);
		}
	}

	private async prevSlide(): Promise<void> {
		if (!this.presentation) return;
		if (this.currentIndex > 0) {
			await this.showSlide(this.currentIndex - 1);
		}
	}

	private promptJump(): void {
		if (!this.presentation || this.presentation.slides.length === 0) return;
		openSlideJumpModal(
			this.app,
			this.presentation.slides,
			this.overflowReports,
			(index) => {
				void this.showSlide(index);
			}
		);
	}

	private scheduleOverflowCheck(): void {
		if (this.overflowCheckTimer !== null) {
			window.clearTimeout(this.overflowCheckTimer);
		}
		this.overflowCheckTimer = window.setTimeout(() => {
			this.overflowCheckTimer = null;
			void this.runOverflowCheck();
		}, 300);
	}

	private async runOverflowCheck(): Promise<void> {
		if (!this.presentation || !this.currentFile) {
			updateOverflowButton(this.overflowBtn, []);
			return;
		}

		try {
			const reports = await checkPresentationOverflow(
				this.app,
				this.presentation,
				this.plugin.settings,
				this.currentFile.path,
				this.component,
				this.overflowCache
			);
			this.overflowReports = reports;
			updateOverflowButton(this.overflowBtn, reports);
			if (this.showFilmstrip) {
				this.renderFilmstrip();
			}
		} catch (err) {
			console.error('Failed to check slide overflow:', err);
		}
	}

	private openOverflowReport(): void {
		if (!this.presentation) return;
		openSlideOverflowModal(
			this.app,
			this.overflowReports,
			this.currentFile,
			(slideIndex) => {
				void this.showSlide(slideIndex);
			}
		);
	}

	async onClose(): Promise<void> {
		if (this.debounceTimer !== null) {
			window.clearTimeout(this.debounceTimer);
		}
		if (this.cursorCheckTimer !== null) {
			window.clearTimeout(this.cursorCheckTimer);
		}
		if (this.overflowCheckTimer !== null) {
			window.clearTimeout(this.overflowCheckTimer);
		}
		if (this.resizeObserver) {
			this.resizeObserver.disconnect();
		}
		document.body.removeClass('presenter-resizing-dock');
		this.overflowCache.clear();
		this.component.unload();
		this.contentEl.empty();
	}
}
