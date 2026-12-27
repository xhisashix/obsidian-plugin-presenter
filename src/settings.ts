import { App, PluginSettingTab, Setting, type ColorComponent, type TextComponent } from 'obsidian';
import type PresenterPlugin from './main';
import {
	SLIDE_THEME_PRESETS,
	getSlideThemePreset,
	resolveSlideTheme,
	type SlideThemeId,
} from './themes/slideThemes';

interface ColorControlRefs {
	picker?: ColorComponent;
	text?: TextComponent;
}

export class PresenterSettingTab extends PluginSettingTab {
	plugin: PresenterPlugin;
	private previewCardEl: HTMLElement | null = null;
	private themeCardEls = new Map<SlideThemeId, HTMLElement>();
	private colorRefs: Record<
		'defaultBaseColor' | 'defaultMainColor' | 'defaultAccentColor' | 'defaultPopColor',
		ColorControlRefs
	> = {
		defaultBaseColor: {},
		defaultMainColor: {},
		defaultAccentColor: {},
		defaultPopColor: {},
	};

	constructor(app: App, plugin: PresenterPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions() {
		return [
			{
				type: 'group',
				heading: 'Theme & visual preview',
				items: [
					{
						name: 'Slide theme',
						desc: 'Choose a curated visual theme preset or switch to custom colors (override with frontmatter `theme`).',
						control: {
							type: 'dropdown',
							key: 'theme',
							options: {
								'minimal-light': 'Minimal light',
								'midnight-slate': 'Midnight slate',
								'editorial-warm': 'Editorial warm',
								'executive-navy': 'Executive navy',
								'swiss-mono': 'Swiss mono',
								custom: 'Custom',
							},
						},
					},
				],
			},
			{
				type: 'group',
				heading: 'Slide text & branding',
				items: [
					{
						name: 'Default header',
						desc: 'Header text displayed at the top of slides (override with frontmatter `header`).',
						control: {
							type: 'text',
							key: 'defaultHeader',
							placeholder: 'Company or presentation title',
						},
					},
					{
						name: 'Default footer',
						desc: 'Footer text displayed at the bottom of slides (override with frontmatter `footer`).',
						control: {
							type: 'text',
							key: 'defaultFooter',
							placeholder: 'Confidential - all rights reserved',
						},
					},
					{
						name: 'Default logo',
						desc: 'Path to logo image within vault or URL (override with frontmatter `logo`).',
						control: {
							type: 'text',
							key: 'defaultLogo',
							placeholder: 'Attachments/logo.png',
						},
					},
				],
			},
			{
				type: 'group',
				heading: 'Color palette',
				items: [
					{
						name: 'Default base color (background)',
						desc: 'Default background color for slides (override with frontmatter `baseColor`).',
						control: {
							type: 'color',
							key: 'defaultBaseColor',
						},
					},
					{
						name: 'Default main color (text)',
						desc: 'Default text and heading color for slides (override with frontmatter `mainColor`).',
						control: {
							type: 'color',
							key: 'defaultMainColor',
						},
					},
					{
						name: 'Default accent color',
						desc: 'Color for highlights, list markers, borders, and emphasis (override with frontmatter `accentColor`).',
						control: {
							type: 'color',
							key: 'defaultAccentColor',
						},
					},
					{
						name: 'Default pop color (highlight)',
						desc: '5% focal highlight color for KPI metrics, primary chart bars, and key conclusions (override with frontmatter `popColor`).',
						control: {
							type: 'color',
							key: 'defaultPopColor',
						},
					},
				],
			},
			{
				type: 'group',
				heading: 'Layout & grid',
				items: [
					{
						name: 'Aspect ratio',
						desc: 'Slide aspect ratio: 16:9 widescreen or 4:3 standard (override with frontmatter `aspectRatio`).',
						control: {
							type: 'dropdown',
							key: 'aspectRatio',
							options: {
								'16:9': '16:9 (widescreen)',
								'4:3': '4:3 (standard)',
							},
						},
					},
					{
						name: 'Default column style',
						desc: 'Default style for multi-column layouts (override with frontmatter `columnStyle` or block keyword).',
						control: {
							type: 'dropdown',
							key: 'defaultColumnStyle',
							options: {
								card: 'Card (background & border)',
								plain: 'Plain (transparent & borderless)',
							},
						},
					},
					{
						name: 'Auto-fit overflowing slides',
						desc: 'Automatically scale down typography and margins (down to 70%) for slides exceeding the card boundary (override with frontmatter `fit: auto`).',
						control: {
							type: 'toggle',
							key: 'autoFitOverflow',
						},
					},
					{
						name: 'Enable smart slide layouts',
						desc: 'Automatically infer section divider and quote layouts from Markdown structure (override with frontmatter `smartLayouts` or `<!-- slide: [layout] -->`).',
						control: {
							type: 'toggle',
							key: 'enableSmartLayouts',
						},
					},
					{
						name: 'Inherit section headings on split slides',
						desc: 'Automatically repeat and number headings on continuation slides split by `---` as `Title 1-1, Title 1-2, ... Title 1-N` (override with frontmatter `inheritHeadings`).',
						control: {
							type: 'toggle',
							key: 'inheritSlideHeadings',
						},
					},
				],
			},
			{
				type: 'group',
				heading: 'Speaker notes & handouts',
				items: [
					{
						name: 'Show notes by default',
						desc: 'Display speaker script & presenter notes (`> [!note]`) by default in live preview and fullscreen presentations.',
						control: {
							type: 'toggle',
							key: 'showNotes',
						},
					},
				],
			},
			{
				type: 'group',
				heading: 'Badges & labels',
				items: [
					{
						name: 'Enable label badges',
						desc: 'Render `[label] text` syntax as styled accent badges in slides. Disable to keep raw square brackets.',
						control: {
							type: 'toggle',
							key: 'enableBadges',
						},
					},
				],
			},
		];
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		this.themeCardEls.clear();
		this.colorRefs = {
			defaultBaseColor: {},
			defaultMainColor: {},
			defaultAccentColor: {},
			defaultPopColor: {},
		};

		const descEl = containerEl.createEl('p', {
			cls: 'setting-item-description',
		});
		descEl.setText(
			'Configure vault-wide defaults for all presentations. Markdown notes do not require any frontmatter to start presenting. Add frontmatter properties only when overriding defaults for a specific note.'
		);

		new Setting(containerEl).setName('Theme & visual preview').setHeading();
		this.renderThemeSection(containerEl);

		new Setting(containerEl).setName('Slide text & branding').setHeading();

		new Setting(containerEl)
			.setName('Default header')
			.setDesc('Header text displayed at the top of slides (override with frontmatter `header`).')
			.addText((text) =>
				text
					.setPlaceholder('Company or presentation title')
					.setValue(this.plugin.settings.defaultHeader)
					.onChange(async (val) => {
						this.plugin.settings.defaultHeader = val;
						await this.plugin.saveSettings();
						this.updateLivePreview();
					})
			);

		new Setting(containerEl)
			.setName('Default footer')
			.setDesc('Footer text displayed at the bottom of slides (override with frontmatter `footer`).')
			.addText((text) =>
				text
					.setPlaceholder('Confidential - all rights reserved')
					.setValue(this.plugin.settings.defaultFooter)
					.onChange(async (val) => {
						this.plugin.settings.defaultFooter = val;
						await this.plugin.saveSettings();
						this.updateLivePreview();
					})
			);

		new Setting(containerEl)
			.setName('Default logo')
			.setDesc('Path to logo image within vault or URL (override with frontmatter `logo`).')
			.addText((text) =>
				text
					.setPlaceholder('Attachments/logo.png')
					.setValue(this.plugin.settings.defaultLogo)
					.onChange(async (val) => {
						this.plugin.settings.defaultLogo = val;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl).setName('Color palette').setHeading();
		this.addColorSetting(
			containerEl,
			'Default base color (background)',
			'Default background color for slides (override with frontmatter `baseColor`).',
			'defaultBaseColor'
		);
		this.addColorSetting(
			containerEl,
			'Default main color (text)',
			'Default text and heading color for slides (override with frontmatter `mainColor`).',
			'defaultMainColor'
		);
		this.addColorSetting(
			containerEl,
			'Default accent color',
			'Color for highlights, list markers, borders, and emphasis (override with frontmatter `accentColor`).',
			'defaultAccentColor'
		);
		this.addColorSetting(
			containerEl,
			'Default pop color (highlight)',
			'5% focal highlight color for KPI metrics, primary chart bars, and key conclusions (override with frontmatter `popColor`).',
			'defaultPopColor'
		);

		new Setting(containerEl).setName('Layout & grid').setHeading();

		new Setting(containerEl)
			.setName('Aspect ratio')
			.setDesc('Slide aspect ratio: 16:9 widescreen or 4:3 standard (override with frontmatter `aspectRatio`).')
			.addDropdown((dropdown) =>
				dropdown
					.addOption('16:9', '16:9 (widescreen)')
					.addOption('4:3', '4:3 (standard)')
					.setValue(this.plugin.settings.aspectRatio)
					.onChange(async (val) => {
						this.plugin.settings.aspectRatio = val as '16:9' | '4:3';
						await this.plugin.saveSettings();
						this.updateLivePreview();
					})
			);

		new Setting(containerEl)
			.setName('Default column style')
			.setDesc('Default style for multi-column layouts (override with frontmatter `columnStyle` or block keyword).')
			.addDropdown((dropdown) =>
				dropdown
					.addOption('card', 'Card (background & border)')
					.addOption('plain', 'Plain (transparent & borderless)')
					.setValue(this.plugin.settings.defaultColumnStyle)
					.onChange(async (val) => {
						this.plugin.settings.defaultColumnStyle = val as 'card' | 'plain';
						await this.plugin.saveSettings();
						this.updateLivePreview();
					})
			);

		new Setting(containerEl)
			.setName('Auto-fit overflowing slides')
			.setDesc('Automatically scale down typography and margins (down to 70%) for slides exceeding the card boundary (override with frontmatter `fit: auto`).')
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.autoFitOverflow)
					.onChange(async (val) => {
						this.plugin.settings.autoFitOverflow = val;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName('Enable smart slide layouts')
			.setDesc('Automatically infer section divider and quote layouts from Markdown structure (override with frontmatter `smartLayouts` or `<!-- slide: [layout] -->`).')
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.enableSmartLayouts)
					.onChange(async (val) => {
						this.plugin.settings.enableSmartLayouts = val;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName('Inherit section headings on split slides')
			.setDesc('Automatically repeat and number headings on continuation slides split by `---` as `Title 1-1, Title 1-2, ... Title 1-N` (override with frontmatter `inheritHeadings`).')
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.inheritSlideHeadings)
					.onChange(async (val) => {
						this.plugin.settings.inheritSlideHeadings = val;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl).setName('Speaker notes & handouts').setHeading();

		new Setting(containerEl)
			.setName('Show notes by default')
			.setDesc('Display speaker script & presenter notes (`> [!note]`) by default in live preview and fullscreen presentations.')
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.showNotes)
					.onChange(async (val) => {
						this.plugin.settings.showNotes = val;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl).setName('Badges & labels').setHeading();

		new Setting(containerEl)
			.setName('Enable label badges')
			.setDesc('Render `[label] text` syntax as styled accent badges in slides. Disable to keep raw square brackets.')
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.enableBadges)
					.onChange(async (val) => {
						this.plugin.settings.enableBadges = val;
						await this.plugin.saveSettings();
					})
			);
	}

	private renderThemeSection(containerEl: HTMLElement): void {
		const wrapper = containerEl.createDiv({ cls: 'presenter-settings-theme-section' });

		// Miniature Live Preview
		const previewWrap = wrapper.createDiv({ cls: 'presenter-settings-preview-wrap' });
		this.previewCardEl = previewWrap.createDiv({ cls: 'presenter-settings-preview-card' });
		this.updateLivePreview();

		// Preset Grid (5 built-in presets + Custom)
		const grid = wrapper.createDiv({ cls: 'presenter-theme-preset-grid' });

		for (const preset of SLIDE_THEME_PRESETS) {
			const card = grid.createDiv({
				cls: `presenter-theme-preset-card${this.plugin.settings.theme === preset.id ? ' is-selected' : ''}`,
				attr: { role: 'button', tabindex: '0', 'aria-label': preset.name },
			});
			this.themeCardEls.set(preset.id, card);

			const swatches = card.createDiv({ cls: 'presenter-theme-swatches' });
			for (const color of [
				preset.baseColor,
				preset.mainColor,
				preset.accentColor,
				preset.popColor,
			]) {
				const dot = swatches.createSpan({ cls: 'presenter-theme-swatch' });
				dot.style.backgroundColor = color;
			}

			card.createDiv({ cls: 'presenter-theme-preset-name', text: preset.name });
			card.createDiv({ cls: 'presenter-theme-preset-desc', text: preset.description });

			const selectPreset = () => {
				void this.applyThemePreset(preset.id);
			};
			card.addEventListener('click', selectPreset);
			card.addEventListener('keydown', (e: KeyboardEvent) => {
				if (e.key === 'Enter' || e.key === ' ') {
					e.preventDefault();
					selectPreset();
				}
			});
		}

		// Custom card
		const customCard = grid.createDiv({
			cls: `presenter-theme-preset-card is-custom${this.plugin.settings.theme === 'custom' ? ' is-selected' : ''}`,
			attr: { role: 'button', tabindex: '0', 'aria-label': 'Custom' },
		});
		this.themeCardEls.set('custom', customCard);
		const customSwatches = customCard.createDiv({ cls: 'presenter-theme-swatches' });
		for (const color of [
			this.plugin.settings.defaultBaseColor,
			this.plugin.settings.defaultMainColor,
			this.plugin.settings.defaultAccentColor,
			this.plugin.settings.defaultPopColor,
		]) {
			const dot = customSwatches.createSpan({ cls: 'presenter-theme-swatch' });
			dot.style.backgroundColor = color;
		}
		customCard.createDiv({ cls: 'presenter-theme-preset-name', text: 'Custom' });
		customCard.createDiv({
			cls: 'presenter-theme-preset-desc',
			text: 'Fine-tune your own colors in the palette below.',
		});
		const selectCustom = () => {
			void this.applyThemePreset('custom');
		};
		customCard.addEventListener('click', selectCustom);
		customCard.addEventListener('keydown', (e: KeyboardEvent) => {
			if (e.key === 'Enter' || e.key === ' ') {
				e.preventDefault();
				selectCustom();
			}
		});
	}

	private async applyThemePreset(themeId: SlideThemeId): Promise<void> {
		this.plugin.settings.theme = themeId;
		const preset = getSlideThemePreset(themeId);
		if (preset) {
			this.plugin.settings.defaultBaseColor = preset.baseColor;
			this.plugin.settings.defaultMainColor = preset.mainColor;
			this.plugin.settings.defaultAccentColor = preset.accentColor;
			this.plugin.settings.defaultPopColor = preset.popColor;
			this.syncColorInputs();
		}
		await this.plugin.saveSettings();
		this.updateThemeSelectionUi();
		this.updateLivePreview();
	}

	private syncColorInputs(): void {
		const keys: Array<
			'defaultBaseColor' | 'defaultMainColor' | 'defaultAccentColor' | 'defaultPopColor'
		> = ['defaultBaseColor', 'defaultMainColor', 'defaultAccentColor', 'defaultPopColor'];
		for (const key of keys) {
			const value = this.plugin.settings[key];
			const refs = this.colorRefs[key];
			refs.picker?.setValue(value);
			refs.text?.setValue(value);
		}
	}

	private updateThemeSelectionUi(): void {
		for (const [id, el] of this.themeCardEls.entries()) {
			if (id === this.plugin.settings.theme) {
				el.addClass('is-selected');
			} else {
				el.removeClass('is-selected');
			}
		}
		const customCard = this.themeCardEls.get('custom');
		if (customCard) {
			const dots = customCard.querySelectorAll<HTMLElement>('.presenter-theme-swatch');
			const colors = [
				this.plugin.settings.defaultBaseColor,
				this.plugin.settings.defaultMainColor,
				this.plugin.settings.defaultAccentColor,
				this.plugin.settings.defaultPopColor,
			];
			dots.forEach((dot, idx) => {
				const c = colors[idx];
				if (c) dot.style.backgroundColor = c;
			});
		}
	}

	private updateLivePreview(): void {
		if (!this.previewCardEl) return;
		const resolved = resolveSlideTheme({}, this.plugin.settings);
		const el = this.previewCardEl;
		el.empty();
		el.dataset.theme = resolved.id;
		el.dataset.headingStyle = resolved.headingStyle;
		el.dataset.cardStyle = resolved.cardStyle;
		if (resolved.isDark) {
			el.addClass('is-dark-slide');
		} else {
			el.removeClass('is-dark-slide');
		}
		el.style.setProperty('--presenter-base-color', resolved.baseColor);
		el.style.setProperty('--presenter-main-color', resolved.mainColor);
		el.style.setProperty('--presenter-accent-color', resolved.accentColor);
		el.style.setProperty('--presenter-pop-color', resolved.popColor);
		el.style.aspectRatio = this.plugin.settings.aspectRatio === '4:3' ? '4 / 3' : '16 / 9';

		if (this.plugin.settings.defaultHeader) {
			el.createDiv({
				cls: 'presenter-mini-header',
				text: this.plugin.settings.defaultHeader,
			});
		}

		const body = el.createDiv({ cls: 'presenter-mini-body' });
		body.createDiv({
			cls: 'presenter-mini-title',
			text: 'Clear story drives every decision',
		});
		body.createDiv({
			cls: 'presenter-mini-subtitle',
			text: 'Live preview of your active theme and column style.',
		});

		const cols = body.createDiv({
			cls: `presenter-mini-cols is-${this.plugin.settings.defaultColumnStyle}`,
		});
		const left = cols.createDiv({ cls: 'presenter-mini-col' });
		left.createDiv({ cls: 'presenter-mini-eyebrow', text: 'Key metric' });
		left.createDiv({ cls: 'presenter-mini-kpi', text: '+140%' });
		left.createDiv({ cls: 'presenter-mini-text', text: 'Faster deck prep' });

		const right = cols.createDiv({ cls: 'presenter-mini-col' });
		right.createDiv({ cls: 'presenter-mini-eyebrow', text: 'Structure' });
		right.createDiv({ cls: 'presenter-mini-line' });
		right.createDiv({ cls: 'presenter-mini-line is-short' });
		right.createDiv({ cls: 'presenter-mini-line is-accent' });

		const footer = el.createDiv({ cls: 'presenter-mini-footer' });
		footer.createSpan({ text: this.plugin.settings.defaultFooter || '' });
		footer.createSpan({ text: '2 / 12' });
	}

	private addColorSetting(
		containerEl: HTMLElement,
		name: string,
		desc: string,
		key: 'defaultBaseColor' | 'defaultMainColor' | 'defaultAccentColor' | 'defaultPopColor'
	): void {
		new Setting(containerEl)
			.setName(name)
			.setDesc(desc)
			.addColorPicker((picker) => {
				this.colorRefs[key].picker = picker;
				picker.setValue(this.plugin.settings[key]).onChange(async (val) => {
					this.plugin.settings[key] = val;
					this.plugin.settings.theme = 'custom';
					this.colorRefs[key].text?.setValue(val);
					await this.plugin.saveSettings();
					this.updateThemeSelectionUi();
					this.updateLivePreview();
				});
			})
			.addText((text) => {
				this.colorRefs[key].text = text;
				text.setValue(this.plugin.settings[key]).onChange(async (val) => {
					this.plugin.settings[key] = val;
					this.plugin.settings.theme = 'custom';
					if (/^#[0-9a-f]{6}$/i.test(val.trim())) {
						this.colorRefs[key].picker?.setValue(val.trim());
					}
					await this.plugin.saveSettings();
					this.updateThemeSelectionUi();
					this.updateLivePreview();
				});
			});
	}
}
