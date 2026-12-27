import {
	type App,
	type Component,
	MarkdownRenderer,
	TFile,
} from 'obsidian';
import type {
	PresenterSettings,
	SlideData,
	SlideFrontmatter,
} from '../types';
import { resolveSlideTheme } from '../themes/slideThemes';
import {
	fitContentToSlideBody,
	isAutoFitEnabled,
} from './overflow';
import { getSlideDimensions } from './stageHelpers';

export interface RenderSlideOptions {
	app: App;
	slide: SlideData;
	totalSlides: number;
	config: SlideFrontmatter;
	settings: PresenterSettings;
	sourcePath: string;
	component: Component;
}

/**
 * Resolves a logo string to a usable resource path or URL.
 */
export function resolveLogoUrl(app: App, logoStr: string, sourcePath: string): string | null {
	if (!logoStr || !logoStr.trim()) return null;
	const trimmed = logoStr.trim();

	// Check if already an absolute URL or data URI
	if (
		trimmed.startsWith('http://') ||
		trimmed.startsWith('https://') ||
		trimmed.startsWith('data:')
	) {
		return trimmed;
	}

	// Try resolving via Obsidian vault file
	// Case 1: Exact vault path
	const file = app.vault.getAbstractFileByPath(trimmed);
	if (file instanceof TFile) {
		return app.vault.adapter.getResourcePath(file.path);
	}

	// Case 2: Link path destination (e.g. "logo.png" or "[[logo.png]]")
	const cleanLink = trimmed.replace(/^\[\[/, '').replace(/\]\]$/, '');
	const destFile = app.metadataCache.getFirstLinkpathDest(cleanLink, sourcePath);
	if (destFile instanceof TFile) {
		return app.vault.adapter.getResourcePath(destFile.path);
	}

	return null;
}

/**
 * Renders an individual slide into the target container element.
 */
export async function renderSlide(
	targetEl: HTMLElement,
	options: RenderSlideOptions
): Promise<HTMLElement> {
	const { app, slide, totalSlides, config, settings, sourcePath, component } = options;

	// Resolve theme and styling colors
	const resolvedTheme = resolveSlideTheme(config, settings);
	const headerText = config.header !== undefined ? config.header : settings.defaultHeader;
	const footerText = config.footer !== undefined ? config.footer : settings.defaultFooter;
	const logoInput = config.logo !== undefined ? config.logo : settings.defaultLogo;
	const logoUrl = resolveLogoUrl(app, logoInput, sourcePath);

	const aspectRatio = config.aspectRatio || settings.aspectRatio || '16:9';
	const { width: baseWidth, height: baseHeight } = getSlideDimensions(aspectRatio);

	const slideCardEl = targetEl.createDiv({
		cls: `presenter-slide-card presenter-slide-${slide.type}${resolvedTheme.isDark ? ' is-dark-slide' : ''}`,
	});
	slideCardEl.dataset.theme = resolvedTheme.id;
	slideCardEl.dataset.headingStyle = resolvedTheme.headingStyle;
	slideCardEl.dataset.cardStyle = resolvedTheme.cardStyle;

	slideCardEl.style.width = `${baseWidth}px`;
	slideCardEl.style.height = `${baseHeight}px`;

	// Apply CSS custom properties dynamically to this slide
	slideCardEl.style.setProperty('--presenter-base-color', resolvedTheme.baseColor);
	slideCardEl.style.setProperty('--presenter-main-color', resolvedTheme.mainColor);
	slideCardEl.style.setProperty('--presenter-accent-color', resolvedTheme.accentColor);
	slideCardEl.style.setProperty('--presenter-pop-color', resolvedTheme.popColor);

	// 1. Header (Logo & Header Text) - only render if present
	if (headerText || logoUrl) {
		const headerEl = slideCardEl.createDiv({ cls: 'presenter-slide-header' });
		if (headerText) {
			const headerTitleEl = headerEl.createDiv({ cls: 'presenter-header-title' });
			headerTitleEl.setText(headerText);
		}

		if (logoUrl) {
			const logoContainer = headerEl.createDiv({ cls: 'presenter-header-logo' });
			const logoImg = logoContainer.createEl('img', {
				cls: 'presenter-logo-image',
				attr: { alt: 'Presentation Logo' },
			});
			logoImg.src = logoUrl;
		}
	}

	// 2. Body / Content Area (Rendered via Obsidian MarkdownRenderer)
	const bodyEl = slideCardEl.createDiv({
		cls: 'presenter-slide-body markdown-rendered',
	});

	// Text density & length resilience classes
	if (slide.title && slide.title.length > 24) {
		bodyEl.addClass('has-long-title');
	}

	const rawMarkdown = slide.markdown.replace(/<!--[\s\S]*?-->/g, '').trim();
	const nonHeadingLines = rawMarkdown
		.split('\n')
		.map((l) => l.trim())
		.filter((l) => l.length > 0 && !/^#{1,6}\s/.test(l));
	if (
		slide.layout === 'content' &&
		!rawMarkdown.includes('<table') &&
		!rawMarkdown.includes('|') &&
		!rawMarkdown.includes('```') &&
		!rawMarkdown.includes('class="presenter-') &&
		nonHeadingLines.length > 0 &&
		nonHeadingLines.length <= 3 &&
		rawMarkdown.length < 140
	) {
		bodyEl.addClass('is-short-content');
	}

	// Render Markdown using Obsidian's native parser
	await MarkdownRenderer.render(
		app,
		slide.markdown,
		bodyEl,
		sourcePath,
		component
	);

	// Wait for asynchronous diagram blocks (such as Mermaid) to complete SVG rendering
	// so that text measurements and node dimensions are accurate before scaling or auto-fit
	await waitForEmbeddedDiagrams(bodyEl);

	// Check and apply auto-fit if enabled
	if (isAutoFitEnabled(config, settings)) {
		fitContentToSlideBody(bodyEl);
	}

	// 3. Footer (Footer Text & Slide Counter)
	const footerEl = slideCardEl.createDiv({ cls: 'presenter-slide-footer' });
	const footerTextEl = footerEl.createDiv({ cls: 'presenter-footer-text' });
	if (footerText) {
		footerTextEl.setText(footerText);
	}

	const footerCounterEl = footerEl.createDiv({ cls: 'presenter-footer-counter' });
	// Cover slide often hides counter or shows '1 / N'
	footerCounterEl.setText(`${slide.index + 1} / ${totalSlides}`);

	return slideCardEl;
}

/**
 * Renders slide notes into the target container element using Obsidian's MarkdownRenderer.
 */
export async function renderSlideNotes(
	targetEl: HTMLElement,
	options: {
		app: App;
		markdown: string;
		sourcePath: string;
		component: Component;
	}
): Promise<HTMLElement> {
	const { app, markdown, sourcePath, component } = options;
	const notesEl = targetEl.createDiv({ cls: 'presenter-notes-rendered markdown-rendered' });
	await MarkdownRenderer.render(app, markdown, notesEl, sourcePath, component);
	return notesEl;
}

/**
 * Waits for asynchronous code block processors (like Mermaid diagrams) to finish inserting their SVGs
 * into the DOM so that text bounding boxes are measured at unscaled 100% dimensions without distortion.
 */
export async function waitForEmbeddedDiagrams(container: HTMLElement, timeoutMs = 800): Promise<void> {
	const mermaidBlocks = container.querySelectorAll('.block-language-mermaid');
	if (mermaidBlocks.length === 0) return;

	const startTime = Date.now();
	while (Date.now() - startTime < timeoutMs) {
		let allRendered = true;
		for (const block of Array.from(mermaidBlocks)) {
			if (!block.querySelector('svg')) {
				allRendered = false;
				break;
			}
		}
		if (allRendered) {
			await new Promise((resolve) => window.setTimeout(resolve, 30));
			return;
		}
		await new Promise((resolve) => window.setTimeout(resolve, 30));
	}
}
