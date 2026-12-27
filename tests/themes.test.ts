import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, type PresenterSettings } from '../src/types';
import {
	SLIDE_THEME_PRESETS,
	getSlideThemePreset,
	isDarkBackgroundColor,
	resolveSlideTheme,
} from '../src/themes/slideThemes';
import { formatDuration, formatElapsedTimer } from '../src/ui/stageHelpers';

void test('SLIDE_THEME_PRESETS exposes 5 curated presets with valid hex colors', () => {
	assert.equal(SLIDE_THEME_PRESETS.length, 5);
	const hexPattern = /^#[0-9a-f]{6}$/i;
	for (const preset of SLIDE_THEME_PRESETS) {
		assert.match(preset.baseColor, hexPattern, `${preset.id} baseColor`);
		assert.match(preset.mainColor, hexPattern, `${preset.id} mainColor`);
		assert.match(preset.accentColor, hexPattern, `${preset.id} accentColor`);
		assert.match(preset.popColor, hexPattern, `${preset.id} popColor`);
		assert.equal(getSlideThemePreset(preset.id)?.id, preset.id);
	}
	assert.equal(getSlideThemePreset('nonexistent'), undefined);
});

void test('isDarkBackgroundColor detects light and dark colors accurately', () => {
	assert.equal(isDarkBackgroundColor('#0f172a'), true);
	assert.equal(isDarkBackgroundColor('#000'), true);
	assert.equal(isDarkBackgroundColor('black'), true);
	assert.equal(isDarkBackgroundColor('rgb(10, 15, 25)'), true);
	assert.equal(isDarkBackgroundColor('#ffffff'), false);
	assert.equal(isDarkBackgroundColor('#faf8f5'), false);
	assert.equal(isDarkBackgroundColor('white'), false);
});

void test('resolveSlideTheme applies preset, frontmatter overrides, and custom fallback', () => {
	// 1. Default preset (minimal-light)
	const def = resolveSlideTheme({}, DEFAULT_SETTINGS);
	assert.equal(def.id, 'minimal-light');
	assert.equal(def.baseColor, '#ffffff');
	assert.equal(def.headingStyle, 'clean');
	assert.equal(def.cardStyle, 'soft');
	assert.equal(def.isDark, false);

	// 2. Frontmatter theme preset overrides settings theme
	const fmTheme = resolveSlideTheme({ theme: 'midnight-slate' }, DEFAULT_SETTINGS);
	assert.equal(fmTheme.id, 'midnight-slate');
	assert.equal(fmTheme.baseColor, '#0f172a');
	assert.equal(fmTheme.accentColor, '#38bdf8');
	assert.equal(fmTheme.isDark, true);
	assert.equal(fmTheme.cardStyle, 'bordered');

	// 3. Explicit frontmatter colors override preset colors
	const fmColorOverride = resolveSlideTheme(
		{ theme: 'executive-navy', accentColor: '#e11d48', baseColor: '#111827' },
		DEFAULT_SETTINGS
	);
	assert.equal(fmColorOverride.id, 'executive-navy');
	assert.equal(fmColorOverride.accentColor, '#e11d48');
	assert.equal(fmColorOverride.baseColor, '#111827');
	assert.equal(fmColorOverride.isDark, true);

	// 4. Custom settings fallback
	const customSettings: PresenterSettings = {
		...DEFAULT_SETTINGS,
		theme: 'custom',
		defaultBaseColor: '#18181b',
		defaultMainColor: '#fafafa',
		defaultAccentColor: '#a855f7',
		defaultPopColor: '#22c55e',
	};
	const custom = resolveSlideTheme({}, customSettings);
	assert.equal(custom.id, 'custom');
	assert.equal(custom.baseColor, '#18181b');
	assert.equal(custom.mainColor, '#fafafa');
	assert.equal(custom.accentColor, '#a855f7');
	assert.equal(custom.popColor, '#22c55e');
	assert.equal(custom.isDark, true);
});

void test('formatDuration and formatElapsedTimer format time labels cleanly', () => {
	assert.equal(formatDuration(0), '0s');
	assert.equal(formatDuration(45), '45s');
	assert.equal(formatDuration(60), '1m');
	assert.equal(formatDuration(135), '2m 15s');

	assert.equal(formatElapsedTimer(0), '00:00');
	assert.equal(formatElapsedTimer(65), '01:05');
	assert.equal(formatElapsedTimer(3661), '01:01:01');
});
