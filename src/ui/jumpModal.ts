import { type App, SuggestModal, setIcon } from 'obsidian';
import type { SlideData } from '../types';

export interface JumpSlideItem {
	index: number;
	title: string;
	typeLabel: string;
	isSection: boolean;
	hasNotes: boolean;
	isOverflowing: boolean;
}

/**
 * Searchable SuggestModal for jumping directly to any slide by number, title, or type.
 * Accepts either a SlideData array or a total slide count for backward compatibility.
 */
export class JumpToSlideModal extends SuggestModal<JumpSlideItem> {
	private items: JumpSlideItem[];
	private onSelect: (slideIndex: number) => void;

	constructor(
		app: App,
		slidesOrTotal: SlideData[] | number,
		onSelect: (slideIndex: number) => void,
		overflowingIndices?: Set<number>
	) {
		super(app);
		this.onSelect = onSelect;
		const overflowSet = overflowingIndices ?? new Set<number>();

		if (Array.isArray(slidesOrTotal)) {
			this.items = slidesOrTotal.map((slide, idx) => {
				const layout = slide.layout ?? slide.type;
				const typeLabel =
					layout === 'cover'
						? 'Cover'
						: layout === 'section'
							? 'Section'
							: layout === 'quote'
								? 'Quote'
								: 'Content';
				return {
					index: idx,
					title: slide.title || (layout === 'cover' ? 'Cover slide' : `Slide ${idx + 1}`),
					typeLabel,
					isSection: layout === 'section',
					hasNotes: Boolean(slide.notes && slide.notes.trim().length > 0),
					isOverflowing: overflowSet.has(idx),
				};
			});
		} else {
			this.items = Array.from({ length: slidesOrTotal }, (_, idx) => ({
				index: idx,
				title: `Slide ${idx + 1}`,
				typeLabel: 'Content',
				isSection: false,
				hasNotes: false,
				isOverflowing: overflowSet.has(idx),
			}));
		}

		this.setPlaceholder('Jump to slide by number, title, or type (cover, section, quote)...');
		this.setInstructions([
			{ command: '↑↓', purpose: 'to navigate' },
			{ command: '↵', purpose: 'to jump' },
			{ command: 'esc', purpose: 'to dismiss' },
		]);
	}

	getSuggestions(query: string): JumpSlideItem[] {
		const trimmed = query.trim().toLowerCase();
		if (!trimmed) {
			return this.items;
		}
		return this.items.filter((item) => {
			const numStr = String(item.index + 1);
			return (
				numStr.includes(trimmed) ||
				item.title.toLowerCase().includes(trimmed) ||
				item.typeLabel.toLowerCase().includes(trimmed)
			);
		});
	}

	renderSuggestion(item: JumpSlideItem, el: HTMLElement): void {
		const row = el.createDiv({
			cls: `presenter-jump-item${item.isSection ? ' is-section' : ''}`,
		});

		row.createSpan({
			cls: 'presenter-jump-num',
			text: String(item.index + 1).padStart(2, '0'),
		});

		const main = row.createDiv({ cls: 'presenter-jump-main' });
		main.createSpan({
			cls: 'presenter-jump-title',
			text: item.title,
		});

		const meta = row.createDiv({ cls: 'presenter-jump-meta' });
		if (item.typeLabel !== 'Content') {
			meta.createSpan({
				cls: `presenter-jump-type is-${item.typeLabel.toLowerCase()}`,
				text: item.typeLabel,
			});
		}
		if (item.hasNotes) {
			const noteIcon = meta.createSpan({
				cls: 'presenter-jump-icon',
				attr: { 'aria-label': 'Has speaker notes' },
			});
			setIcon(noteIcon, 'file-text');
		}
		if (item.isOverflowing) {
			const warnBadge = meta.createSpan({
				cls: 'presenter-jump-overflow',
			});
			const warnIcon = warnBadge.createSpan({ cls: 'presenter-jump-overflow-icon' });
			setIcon(warnIcon, 'alert-triangle');
			warnBadge.createSpan({ text: 'Overflow' });
		}
	}

	onChooseSuggestion(item: JumpSlideItem): void {
		this.onSelect(item.index);
	}
}
