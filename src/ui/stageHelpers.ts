import { type App, type TFile, setIcon } from 'obsidian';
import type { SlideData, SlideOverflowInfo } from '../types';
import { JumpToSlideModal } from './jumpModal';
import { OverflowReportModal } from './overflowReportModal';

export const SLIDE_BASE_WIDTH = 1280;
export const DEFAULT_MAX_SCALE = 1.5;

export interface SlideDimensions {
	width: number;
	height: number;
}

/**
 * Calculates the intrinsic pixel dimensions of a slide card based on the aspect ratio.
 */
export function getSlideDimensions(aspectRatio: '16:9' | '4:3' = '16:9'): SlideDimensions {
	const targetRatio = aspectRatio === '4:3' ? 4 / 3 : 16 / 9;
	return {
		width: SLIDE_BASE_WIDTH,
		height: SLIDE_BASE_WIDTH / targetRatio,
	};
}

/**
 * Formats a duration in seconds as a compact human-readable label (e.g. "45s" or "4m 30s").
 */
export function formatDuration(seconds: number): string {
	const safe = Math.max(0, Math.round(seconds));
	if (safe < 60) {
		return `${safe}s`;
	}
	const mins = Math.floor(safe / 60);
	const rem = safe % 60;
	return rem === 0 ? `${mins}m` : `${mins}m ${rem}s`;
}

/**
 * Formats elapsed timer seconds as MM:SS (or HH:MM:SS for long talks).
 */
export function formatElapsedTimer(seconds: number): string {
	const safe = Math.max(0, Math.floor(seconds));
	const hrs = Math.floor(safe / 3600);
	const mins = Math.floor((safe % 3600) / 60);
	const secs = safe % 60;
	if (hrs > 0) {
		return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
	}
	return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface StageScaleOptions {
	aspectRatio?: '16:9' | '4:3';
	padding: number;
	minScale: number;
	maxScale?: number;
}

/**
 * Scales the rendered `.presenter-slide-card` inside `stageEl` to fit within `measureEl`.
 */
export function applyStageScale(
	stageEl: HTMLElement,
	measureEl: HTMLElement,
	options: StageScaleOptions
): void {
	const cards = stageEl.querySelectorAll<HTMLElement>('.presenter-slide-card');
	if (cards.length === 0) return;

	const availableWidth = measureEl.clientWidth - options.padding;
	const availableHeight = measureEl.clientHeight - options.padding;

	if (availableWidth <= 0 || availableHeight <= 0) return;

	const { width: baseWidth, height: baseHeight } = getSlideDimensions(
		options.aspectRatio || '16:9'
	);

	const scaleX = availableWidth / baseWidth;
	const scaleY = availableHeight / baseHeight;
	const maxScale = options.maxScale ?? DEFAULT_MAX_SCALE;
	const scale = Math.max(Math.min(scaleX, scaleY, maxScale), options.minScale);

	for (const cardEl of Array.from(cards)) {
		cardEl.style.width = `${baseWidth}px`;
		cardEl.style.height = `${baseHeight}px`;
		cardEl.style.transform = `scale(${scale})`;
	}
}

export interface ToolbarNavCallbacks {
	initialCounterText: string;
	prevLabel?: string;
	nextLabel?: string;
	counterLabel?: string;
	showOverflowButton?: boolean;
	showSeparator?: boolean;
	onPrev: () => void;
	onNext: () => void;
	onJump: () => void;
	onOverflowClick: () => void;
}

export interface ToolbarNavElements {
	counterButtonEl: HTMLButtonElement;
	overflowBtn: HTMLButtonElement;
}

/**
 * Builds the shared navigation controls (Previous, Slide Counter, Next, Overflow Alert, and Separator)
 * used in both the fullscreen presentation toolbar and the live preview toolbar.
 */
export function createToolbarNavControls(
	toolbarEl: HTMLElement,
	callbacks: ToolbarNavCallbacks
): ToolbarNavElements {
	// Prev Button
	const prevBtn = toolbarEl.createEl('button', {
		cls: 'presenter-toolbar-btn',
		attr: { 'aria-label': callbacks.prevLabel ?? 'Previous slide' },
	});
	setIcon(prevBtn, 'chevron-left');
	prevBtn.onclick = callbacks.onPrev;

	// Slide Counter / Jump
	const counterButtonEl = toolbarEl.createEl('button', {
		cls: 'presenter-toolbar-counter',
		text: callbacks.initialCounterText,
		attr: { 'aria-label': callbacks.counterLabel ?? 'Jump to slide' },
	});
	counterButtonEl.onclick = callbacks.onJump;

	// Next Button
	const nextBtn = toolbarEl.createEl('button', {
		cls: 'presenter-toolbar-btn',
		attr: { 'aria-label': callbacks.nextLabel ?? 'Next slide' },
	});
	setIcon(nextBtn, 'chevron-right');
	nextBtn.onclick = callbacks.onNext;

	// Slide overflow inspection button
	const overflowBtn = toolbarEl.createEl('button', {
		cls: 'presenter-toolbar-overflow-btn is-hidden',
		attr: { 'aria-label': 'Slide overflow inspection' },
	});
	setIcon(overflowBtn, 'alert-triangle');
	overflowBtn.createSpan({ cls: 'presenter-toolbar-overflow-count', text: '0' });
	overflowBtn.onclick = callbacks.onOverflowClick;
	if (callbacks.showOverflowButton === false) {
		overflowBtn.addClass('is-suppressed');
	}

	if (callbacks.showSeparator !== false) {
		toolbarEl.createDiv({ cls: 'presenter-toolbar-sep' });
	}

	return { counterButtonEl, overflowBtn };
}

/**
 * Updates the visibility, badge count, and accessibility label of the overflow alert button.
 */
export function updateOverflowButton(
	overflowBtn: HTMLElement,
	reports: SlideOverflowInfo[]
): void {
	const overflowing = reports.filter((r) => r.isOverflowing);
	if (overflowing.length > 0 && !overflowBtn.hasClass('is-suppressed')) {
		overflowBtn.removeClass('is-hidden');
		const countSpan = overflowBtn.querySelector('.presenter-toolbar-overflow-count');
		if (countSpan) {
			countSpan.setText(String(overflowing.length));
		}
		overflowBtn.setAttribute(
			'aria-label',
			`${overflowing.length} slide(s) exceed 1-slide-1-message density. Click to split or move details to > [!note].`
		);
	} else {
		overflowBtn.addClass('is-hidden');
	}
}

/**
 * Opens the searchable JumpToSlideModal pre-populated with slide metadata and overflowing indices.
 */
export function openSlideJumpModal(
	app: App,
	slidesOrTotal: SlideData[] | number,
	reports: SlideOverflowInfo[],
	onSelect: (index: number) => void
): void {
	const total = Array.isArray(slidesOrTotal) ? slidesOrTotal.length : slidesOrTotal;
	if (total <= 0) return;
	const overflowingIndices = new Set(
		reports.filter((r) => r.isOverflowing).map((r) => r.slideIndex)
	);
	new JumpToSlideModal(app, slidesOrTotal, onSelect, overflowingIndices).open();
}

/**
 * Opens the OverflowReportModal for inspecting and splitting overflowing slides.
 */
export function openSlideOverflowModal(
	app: App,
	reports: SlideOverflowInfo[],
	file: TFile | null,
	onJump: (slideIndex: number) => void
): void {
	new OverflowReportModal(app, reports, file, onJump).open();
}
