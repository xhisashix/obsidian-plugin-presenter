import {
	type App,
	Component,
	MarkdownRenderer,
	type TFile,
} from 'obsidian';
import { resolveSlideTheme, type ResolvedSlideTheme } from '../themes/slideThemes';
import type {
	PresentationData,
	PresenterSettings,
} from '../types';
import {
	escapeHtml,
	inlineLocalImages,
	resolveLogoDataUrl,
} from './imageInliner';
import { getExportStyles } from './exportStyles';
import { getExportScript } from './exportScript';

export interface RenderedExportSlide {
	index: number;
	type: string;
	title: string;
	bodyHtml: string;
	notesHtml: string;
}

/**
 * Builds HTML markup for full-screen presentation slide cards.
 */
export function buildSlideCardsHtml(
	renderedSlides: RenderedExportSlide[],
	headerText: string,
	footerText: string,
	inlineLogoHtml: string,
	totalSlides: number,
	theme?: ResolvedSlideTheme
): string {
	const darkClass = theme?.isDark ? ' is-dark-slide' : '';
	const themeAttrs = theme
		? ` data-theme="${escapeHtml(theme.id)}" data-heading-style="${escapeHtml(theme.headingStyle)}" data-card-style="${escapeHtml(theme.cardStyle)}"`
		: '';
	return renderedSlides
		.map((slide, idx) => {
			const hasHeader = Boolean(headerText || inlineLogoHtml);
			return `
			<div class="slide-card presenter-slide-${slide.type}${darkClass}${idx === 0 ? ' active' : ''}" id="slide-${idx}"${themeAttrs}>
				${hasHeader ? `
				<div class="presenter-slide-header">
					<div class="presenter-header-title">${escapeHtml(headerText)}</div>
					${inlineLogoHtml}
				</div>` : ''}
				<div class="presenter-slide-body">
					${slide.bodyHtml}
				</div>
				<div class="presenter-slide-footer">
					<div class="presenter-footer-text">${escapeHtml(footerText)}</div>
					<div class="presenter-footer-counter">${idx + 1} / ${totalSlides}</div>
				</div>
			</div>`;
		})
		.join('\n');
}

/**
 * Builds HTML markup for document reading handout cards.
 */
export function buildHandoutItemsHtml(
	renderedSlides: RenderedExportSlide[],
	footerText: string,
	totalSlides: number
): string {
	return renderedSlides
		.map((slide, idx) => {
			return `
			<article class="handout-item" id="handout-item-${idx}">
				<div class="handout-slide-preview">
					<div class="presenter-slide-body">
						${slide.bodyHtml}
					</div>
					<div class="presenter-slide-footer">
						<div class="presenter-footer-text">${escapeHtml(footerText)}</div>
						<div class="presenter-footer-counter">Slide ${idx + 1} of ${totalSlides}</div>
					</div>
				</div>
				<div class="handout-notes-box">
					<div class="handout-notes-badge">💡 解説・背景メモ</div>
					<div class="handout-notes-content">
						${slide.notesHtml || '<span class="notes-empty">特記事項はありません。</span>'}
					</div>
				</div>
			</article>`;
		})
		.join('\n');
}

/**
 * Builds hierarchical HTML markup for the handout mode table of contents sidebar.
 */
export function buildHandoutTocHtml(renderedSlides: RenderedExportSlide[]): string {
	const hasAnySection = renderedSlides.some((s) => s.type === 'section');

	if (!hasAnySection) {
		const itemsHtml = renderedSlides
			.map((slide) => {
				const title = escapeHtml(slide.title || `Slide ${slide.index + 1}`);
				return `
				<li class="handout-toc-item">
					<a href="#handout-item-${slide.index}" class="handout-toc-link" data-index="${slide.index}">
						<span class="handout-toc-num">${slide.index + 1}.</span>
						<span class="handout-toc-text">${title}</span>
					</a>
				</li>`;
			})
			.join('');
		return `<ul class="handout-toc-list">${itemsHtml}</ul>`;
	}

	interface TocGroup {
		index: number;
		title: string;
		isSection: boolean;
		slides: Array<{ index: number; title: string }>;
	}

	const groups: TocGroup[] = [];
	let currentGroup: TocGroup | null = null;

	for (const slide of renderedSlides) {
		if (slide.type === 'section') {
			currentGroup = {
				index: slide.index,
				title: slide.title || `Section ${groups.length + 1}`,
				isSection: true,
				slides: [],
			};
			groups.push(currentGroup);
		} else if (currentGroup) {
			currentGroup.slides.push({
				index: slide.index,
				title: slide.title || `Slide ${slide.index + 1}`,
			});
		} else {
			// Slides before the first section (e.g., cover or intro)
			if (slide.type === 'cover' || groups.length === 0) {
				currentGroup = {
					index: slide.index,
					title: slide.title || (slide.type === 'cover' ? 'Title' : 'Overview'),
					isSection: false,
					slides: [],
				};
				groups.push(currentGroup);
			} else {
				const firstGroup = groups[0];
				if (firstGroup) {
					firstGroup.slides.push({
						index: slide.index,
						title: slide.title || `Slide ${slide.index + 1}`,
					});
				}
			}
		}
	}

	return groups
		.map((group) => {
			const groupTitle = escapeHtml(group.title);
			const subItemsHtml = group.slides
				.map((child) => {
					const childTitle = escapeHtml(child.title);
					return `
					<li class="handout-toc-subitem">
						<a href="#handout-item-${child.index}" class="handout-toc-link" data-index="${child.index}">
							<span class="handout-toc-num">${child.index + 1}.</span>
							<span class="handout-toc-text">${childTitle}</span>
						</a>
					</li>`;
				})
				.join('');

			return `
			<div class="handout-toc-group">
				<a href="#handout-item-${group.index}" class="handout-toc-section-link${group.isSection ? ' is-section' : ''}" data-index="${group.index}">
					<span class="handout-toc-section-icon">${group.isSection ? '📌' : '📄'}</span>
					<span class="handout-toc-section-title">${groupTitle}</span>
				</a>
				${subItemsHtml ? `<ul class="handout-toc-sublist">${subItemsHtml}</ul>` : ''}
			</div>`;
		})
		.join('\n');
}

/**
 * Builds HTML markup for slide overview grid cards.
 */
export function buildOverviewGridHtml(renderedSlides: RenderedExportSlide[]): string {
	return renderedSlides
		.map((slide, idx) => {
			const isSection = slide.type === 'section';
			const typeLabel =
				slide.type === 'cover'
					? 'TITLE'
					: isSection
						? 'SECTION'
						: slide.type === 'quote'
							? 'QUOTE'
							: `SLIDE ${idx + 1}`;
			const slideTitle = escapeHtml(slide.title || (slide.type === 'cover' ? 'Title' : `Slide ${idx + 1}`));
			return `
			<div id="overview-thumb-${idx}" class="presenter-overview-thumb${idx === 0 ? ' is-active' : ''}${isSection ? ' is-section' : ''}" data-index="${idx}">
				<div class="presenter-overview-thumb-badge">${escapeHtml(typeLabel)}</div>
				<div class="presenter-overview-thumb-title">${slideTitle}</div>
			</div>`;
		})
		.join('\n');
}

/**
 * Exports a presentation to a standalone, portable HTML file that can be opened
 * by anyone in any web browser without Obsidian. Includes both full-screen presentation
 * mode and reading handout mode.
 */
export async function exportPresentationToHtml(
	app: App,
	file: TFile,
	presentation: PresentationData,
	settings: PresenterSettings
): Promise<string> {
	const component = new Component();
	component.load();

	const totalSlides = presentation.slides.length;
	const config = presentation.frontmatter;

	const resolvedTheme = resolveSlideTheme(config, settings);
	const baseColor = resolvedTheme.baseColor;
	const mainColor = resolvedTheme.mainColor;
	const accentColor = resolvedTheme.accentColor;
	const popColor = resolvedTheme.popColor;
	const headerText = config.header !== undefined ? config.header : settings.defaultHeader;
	const footerText = config.footer !== undefined ? config.footer : settings.defaultFooter;
	const aspectRatio = config.aspectRatio || settings.aspectRatio || '16:9';
	const targetRatio = aspectRatio === '4:3' ? 4 / 3 : 16 / 9;
	const baseWidth = 1280;
	const baseHeight = Math.round(baseWidth / targetRatio);

	// Image cache to avoid re-reading and re-encoding repeated images
	const imageCache = new Map<string, string>();

	// Resolve logo as Base64 data URL so it renders in standalone browsers outside Obsidian
	let inlineLogoHtml = '';
	const logoInput = config.logo !== undefined ? config.logo : settings.defaultLogo;
	if (logoInput && logoInput.trim()) {
		const logoDataUrl = await resolveLogoDataUrl(app, logoInput, file.path, imageCache);
		if (logoDataUrl) {
			inlineLogoHtml = `<div class="presenter-header-logo"><img class="presenter-logo-image" src="${escapeHtml(logoDataUrl)}" alt="Logo" /></div>`;
		}
	}

	// Render each slide and note into HTML strings
	const renderedSlides: RenderedExportSlide[] = [];
	const doc = typeof activeDocument !== 'undefined' ? activeDocument : document;
	const tempContainer = doc.body.createDiv({ cls: 'presenter-hidden-export' });

	try {
		for (const slide of presentation.slides) {
			// 1. Render slide markdown
			const slideDiv = tempContainer.createDiv();
			await MarkdownRenderer.render(app, slide.markdown, slideDiv, file.path, component);
			await inlineLocalImages(app, slideDiv, file.path, imageCache);
			const bodyHtml = slideDiv.innerHTML;

			// 2. Render notes markdown
			let notesHtml = '';
			if (slide.notes && slide.notes.trim()) {
				const notesDiv = tempContainer.createDiv();
				await MarkdownRenderer.render(app, slide.notes, notesDiv, file.path, component);
				await inlineLocalImages(app, notesDiv, file.path, imageCache);
				notesHtml = notesDiv.innerHTML;
			}

			renderedSlides.push({
				index: slide.index,
				type: slide.type,
				title: slide.title,
				bodyHtml,
				notesHtml,
			});

			tempContainer.empty();
		}
	} finally {
		component.unload();
		tempContainer.remove();
	}

	const styles = getExportStyles({
		baseColor,
		mainColor,
		accentColor,
		popColor,
		baseWidth,
		baseHeight,
	});

	const script = getExportScript({
		totalSlides,
		baseWidth,
		baseHeight,
		slidesData: renderedSlides.map((s) => ({
			index: s.index,
			notesHtml: s.notesHtml,
		})),
	});

	const slideCardsHtml = buildSlideCardsHtml(
		renderedSlides,
		headerText,
		footerText,
		inlineLogoHtml,
		totalSlides,
		resolvedTheme
	);

	const handoutItemsHtml = buildHandoutItemsHtml(
		renderedSlides,
		footerText,
		totalSlides
	);

	const handoutTocHtml = buildHandoutTocHtml(renderedSlides);
	const overviewThumbsHtml = buildOverviewGridHtml(renderedSlides);

	return `<!DOCTYPE html>
<html lang="ja">
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<title>${escapeHtml(presentation.title)}</title>
	<style>${styles}
	</style>
</head>
<body>
	<!-- Top Navigation Bar -->
	<header class="navbar">
		<div class="nav-left">
			<span class="nav-badge">Presentation</span>
			<span>${escapeHtml(presentation.title)}</span>
		</div>
		<div class="nav-right">
			<div class="view-switch">
				<button id="btn-mode-presentation" class="view-switch-btn active" title="Switch to slide presentation mode">
					🖥 スライド表示
				</button>
				<button id="btn-mode-handout" class="view-switch-btn" title="Switch to reading handout mode">
					📄 配布資料（詳細解説）
				</button>
			</div>
			<button id="btn-overview" class="btn-tool" title="Slide overview grid (G)">
				📑 一覧 / 目次
			</button>
			<button id="btn-toggle-notes" class="btn-tool" title="Toggle speaker notes drawer (N)">
				📝 ノート
			</button>
			<button id="btn-print" class="btn-tool" title="Print document or export as PDF">
				🖨 印刷 / PDF
			</button>
		</div>
	</header>

	<div id="progress-bar" class="progress-bar"></div>

	<!-- Slide Overview Grid / Table of Contents Modal -->
	<div id="overview-modal" class="presenter-overview-overlay hidden">
		<div class="presenter-overview-header">
			<div class="presenter-overview-title">
				<span>📑 一覧 / 目次</span>
				<span class="presenter-overview-count">${totalSlides} slides</span>
			</div>
			<button id="btn-overview-close" class="presenter-overview-close-btn" title="Close (Esc)">✕</button>
		</div>
		<div class="presenter-overview-grid">
${overviewThumbsHtml}
		</div>
	</div>

	<!-- Mode 1: Slide Presentation Mode -->
	<main id="presentation-mode">
		<div class="stage-container" id="stage-container">
${slideCardsHtml}
		</div>

		<!-- Floating Navigation Bar -->
		<div class="floating-controls">
			<button id="btn-prev" class="nav-btn" title="Previous slide (Left Arrow)">◀</button>
			<span id="slide-counter" class="counter-label">1 / ${totalSlides}</span>
			<button id="btn-next" class="nav-btn" title="Next slide (Right Arrow)">▶</button>
			<button id="btn-fullscreen" class="nav-btn" title="Fullscreen (F)">⛶</button>
		</div>

		<!-- Bottom Speaker Notes Drawer -->
		<div id="notes-drawer" class="notes-drawer hidden">
			<div class="notes-header">
				<span>Speaker notes & details</span>
				<span style="font-size: 11px; opacity: 0.7;">Press [N] to toggle</span>
			</div>
			<div id="notes-content" class="notes-body">
				${renderedSlides[0]?.notesHtml || '<span class="notes-empty">No notes for this slide.</span>'}
			</div>
		</div>
	</main>

	<!-- Mode 2: Handout (Reading Document) Mode -->
	<main id="handout-mode" class="hidden">
		<div class="handout-container">
			<!-- Handout Table of Contents Sidebar -->
			<aside class="handout-sidebar">
				<div class="handout-sidebar-header">
					<div class="handout-sidebar-title">
						<span class="handout-sidebar-icon">📑</span>
						<span>目次</span>
					</div>
					<span class="handout-sidebar-count">${totalSlides} slides</span>
				</div>
				<nav class="handout-toc" id="handout-toc">
${handoutTocHtml}
				</nav>
			</aside>

			<!-- Handout Main Content Wrapper -->
			<div class="handout-wrapper">
				<div class="handout-header-card">
					<h1>${escapeHtml(presentation.title)}</h1>
					<div class="handout-meta">
						Total: ${totalSlides} Slides &bull; ${escapeHtml(headerText ? headerText + ' &bull; ' : '')} Generated with Obsidian Presenter
					</div>
				</div>
${handoutItemsHtml}
			</div>
		</div>
	</main>

	<script>${script}
	</script>
</body>
</html>`;
}
