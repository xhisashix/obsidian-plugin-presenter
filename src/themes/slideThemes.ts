import type {
	PresenterSettings,
	SlideCardStyle,
	SlideFrontmatter,
	SlideHeadingStyle,
	SlideThemeId,
} from '../types';

export type { SlideCardStyle, SlideHeadingStyle, SlideThemeId };

export interface SlideThemePreset {
	id: Exclude<SlideThemeId, 'custom'>;
	name: string;
	description: string;
	baseColor: string;
	mainColor: string;
	accentColor: string;
	popColor: string;
	isDark: boolean;
	headingStyle: SlideHeadingStyle;
	cardStyle: SlideCardStyle;
}

export interface ResolvedSlideTheme {
	id: SlideThemeId;
	baseColor: string;
	mainColor: string;
	accentColor: string;
	popColor: string;
	isDark: boolean;
	headingStyle: SlideHeadingStyle;
	cardStyle: SlideCardStyle;
}

export const SLIDE_THEME_PRESETS: readonly SlideThemePreset[] = [
	{
		id: 'minimal-light',
		name: 'Minimal light',
		description: 'Clean Keynote-inspired canvas with crisp hierarchy and soft cards.',
		baseColor: '#ffffff',
		mainColor: '#0f172a',
		accentColor: '#2563eb',
		popColor: '#ea580c',
		isDark: false,
		headingStyle: 'clean',
		cardStyle: 'soft',
	},
	{
		id: 'midnight-slate',
		name: 'Midnight slate',
		description: 'Modern dark deck with luminous cyan accents and sharp borders.',
		baseColor: '#0f172a',
		mainColor: '#f8fafc',
		accentColor: '#38bdf8',
		popColor: '#f59e0b',
		isDark: true,
		headingStyle: 'clean',
		cardStyle: 'bordered',
	},
	{
		id: 'editorial-warm',
		name: 'Editorial warm',
		description: 'Warm paper surface with understated amber rules for storytelling.',
		baseColor: '#faf8f5',
		mainColor: '#1c1917',
		accentColor: '#b45309',
		popColor: '#dc2626',
		isDark: false,
		headingStyle: 'underline',
		cardStyle: 'soft',
	},
	{
		id: 'executive-navy',
		name: 'Executive navy',
		description: 'Classic boardroom contrast with structured accent bars and borders.',
		baseColor: '#ffffff',
		mainColor: '#0f172a',
		accentColor: '#1e3a8a',
		popColor: '#d97706',
		isDark: false,
		headingStyle: 'accent-bar',
		cardStyle: 'bordered',
	},
	{
		id: 'swiss-mono',
		name: 'Swiss mono',
		description: 'High-contrast monochrome layout punctuated by a single rose accent.',
		baseColor: '#ffffff',
		mainColor: '#111827',
		accentColor: '#111827',
		popColor: '#e11d48',
		isDark: false,
		headingStyle: 'underline',
		cardStyle: 'bordered',
	},
] as const;

const THEME_PRESET_MAP = new Map<string, SlideThemePreset>(
	SLIDE_THEME_PRESETS.map((preset) => [preset.id, preset])
);

/**
 * Returns the preset definition matching the given theme ID, if it is a built-in preset.
 */
export function getSlideThemePreset(id: string | undefined): SlideThemePreset | undefined {
	if (!id) return undefined;
	return THEME_PRESET_MAP.get(id.trim().toLowerCase());
}

/**
 * Detects whether a CSS hex color string represents a perceptually dark background.
 */
export function isDarkBackgroundColor(color: string): boolean {
	const cleaned = color.trim().toLowerCase();
	let hex = '';
	if (cleaned.startsWith('#')) {
		const raw = cleaned.slice(1);
		if (/^[0-9a-f]{3}$/.test(raw)) {
			hex = raw
				.split('')
				.map((ch) => ch + ch)
				.join('');
		} else if (/^[0-9a-f]{6}$/.test(raw) || /^[0-9a-f]{8}$/.test(raw)) {
			hex = raw.slice(0, 6);
		}
	} else if (cleaned === 'black') {
		return true;
	} else if (cleaned === 'white') {
		return false;
	} else {
		const rgbMatch = cleaned.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
		if (rgbMatch) {
			const r = Math.min(255, Math.max(0, Number(rgbMatch[1])));
			const g = Math.min(255, Math.max(0, Number(rgbMatch[2])));
			const b = Math.min(255, Math.max(0, Number(rgbMatch[3])));
			return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.45;
		}
	}

	if (!hex) return false;
	const r = parseInt(hex.slice(0, 2), 16);
	const g = parseInt(hex.slice(2, 4), 16);
	const b = parseInt(hex.slice(4, 6), 16);
	return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.45;
}

/**
 * Resolves the effective slide theme from presentation frontmatter and plugin settings.
 *
 * Priority:
 * 1. Explicit frontmatter colors (`baseColor`, `mainColor`, `accentColor`, `popColor`)
 * 2. Frontmatter `theme` preset
 * 3. Settings `theme` preset (unless set to `'custom'`)
 * 4. Settings `default*Color` values
 */
export function resolveSlideTheme(
	config: SlideFrontmatter,
	settings: PresenterSettings
): ResolvedSlideTheme {
	const frontmatterPreset = getSlideThemePreset(config.theme);
	const settingsPreset =
		settings.theme && settings.theme !== 'custom'
			? getSlideThemePreset(settings.theme)
			: undefined;
	const activePreset = frontmatterPreset ?? settingsPreset;

	const baseColor =
		config.baseColor ||
		frontmatterPreset?.baseColor ||
		settingsPreset?.baseColor ||
		settings.defaultBaseColor ||
		'#ffffff';
	const mainColor =
		config.mainColor ||
		frontmatterPreset?.mainColor ||
		settingsPreset?.mainColor ||
		settings.defaultMainColor ||
		'#0f172a';
	const accentColor =
		config.accentColor ||
		frontmatterPreset?.accentColor ||
		settingsPreset?.accentColor ||
		settings.defaultAccentColor ||
		'#2563eb';
	const popColor =
		config.popColor ||
		frontmatterPreset?.popColor ||
		settingsPreset?.popColor ||
		settings.defaultPopColor ||
		'#ea580c';

	const id: SlideThemeId = frontmatterPreset
		? frontmatterPreset.id
		: config.theme === 'custom'
			? 'custom'
			: settingsPreset
				? settingsPreset.id
				: 'custom';

	return {
		id,
		baseColor,
		mainColor,
		accentColor,
		popColor,
		isDark: isDarkBackgroundColor(baseColor),
		headingStyle: activePreset?.headingStyle ?? 'accent-bar',
		cardStyle: activePreset?.cardStyle ?? 'soft',
	};
}
