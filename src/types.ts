export type ColumnStyle = 'card' | 'plain';
export type ColumnRatio = '2:1' | '1:2' | '3:1' | '1:3' | '3:2' | '2:3';
export type ColumnVariant = 'normal' | 'step' | 'pyramid' | 'funnel' | 'matrix' | 'cycle' | 'grid';

export type SlideThemeId =
	| 'minimal-light'
	| 'midnight-slate'
	| 'editorial-warm'
	| 'executive-navy'
	| 'swiss-mono'
	| 'custom';

export type SlideHeadingStyle = 'clean' | 'accent-bar' | 'underline';
export type SlideCardStyle = 'soft' | 'bordered' | 'elevated';

export type SlideLayout = 'cover' | 'content' | 'section' | 'quote';
export type SlideType = SlideLayout;

export interface PresenterSettings {
	theme: SlideThemeId;
	defaultBaseColor: string;
	defaultMainColor: string;
	defaultAccentColor: string;
	defaultPopColor: string;
	defaultHeader: string;
	defaultFooter: string;
	defaultLogo: string;
	aspectRatio: '16:9' | '4:3';
	defaultColumnStyle: ColumnStyle;
	showNotes: boolean;
	enableBadges: boolean;
	autoFitOverflow: boolean;
	enableSmartLayouts: boolean;
	inheritSlideHeadings: boolean;
	headingContinuationPrefix: string;
}

export const DEFAULT_SETTINGS: PresenterSettings = {
	theme: 'minimal-light',
	defaultBaseColor: '#ffffff',
	defaultMainColor: '#0f172a',
	defaultAccentColor: '#2563eb',
	defaultPopColor: '#ea580c',
	defaultHeader: '',
	defaultFooter: '',
	defaultLogo: '',
	aspectRatio: '16:9',
	defaultColumnStyle: 'card',
	showNotes: false,
	enableBadges: true,
	autoFitOverflow: true,
	enableSmartLayouts: true,
	inheritSlideHeadings: true,
	headingContinuationPrefix: '[続き] ',
};

export interface SlideFrontmatter {
	baseColor?: string;
	mainColor?: string;
	accentColor?: string;
	popColor?: string;
	header?: string;
	footer?: string;
	logo?: string;
	aspectRatio?: '16:9' | '4:3';
	theme?: string;
	columnStyle?: ColumnStyle;
	fit?: 'auto' | 'none' | boolean;
	smartLayouts?: boolean;
	inheritHeadings?: boolean;
	continuationPrefix?: string;
	continuationSuffix?: string;
}

export const VIEW_TYPE_PRESENTER_PREVIEW = 'presenter-preview-view';

export interface SlideData {
	index: number;
	type: SlideType;
	layout?: SlideLayout;
	title: string;
	markdown: string;
	notes?: string;
	startLine?: number;
	endLine?: number;
}

export interface PresentationData {
	title: string;
	frontmatter: SlideFrontmatter;
	slides: SlideData[];
}

export interface ParseOptions {
	defaultColumnStyle?: ColumnStyle;
	enableBadges?: boolean;
	enableSmartLayouts?: boolean;
	inheritSlideHeadings?: boolean;
	headingContinuationPrefix?: string;
	headingContinuationSuffix?: string;
}

export interface SlideOverflowInfo {
	slideIndex: number;
	title: string;
	isOverflowing: boolean;
	overflowRatio: number; // e.g. 1.15 for +15%
	fittedScale: number;   // 0.70 to 1.00
	canSplitByHeading: boolean;
	splitHeadingTitle?: string;
	splitLineOffset?: number; // 0-indexed line relative to slide start
	absoluteSplitLine?: number; // absolute line in source note
}
