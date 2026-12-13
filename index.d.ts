export type Span = { start: number; end: number };
export type TextSegment = { type: "text"; span: Span; raw: string; display?: string };
type MarkedFields = {
  span: Span; raw: string;
  baseSpan: Span; readingSpan: Span; base: string; reading: string;
  side: "default" | "left";
  notation: "explicit" | "implicit" | "parentheses" | "annotation-reference" | "annotation-range" | "pixiv" | "hash";
};
export type RubySegment = MarkedFields & {type: "ruby"};
export type NoteSegment = MarkedFields & {type: "note"};
export type MarkedSegment = RubySegment | NoteSegment;
export type RubyProfile = "generic" | "narou" | "aozora" | "kakuyomu" | "estar" | "noveldays" | "novelup" | "hameln" | "pixiv" | "note" | "novema";
export type ParseFormat = RubyProfile | "legacy";
export type RubyRules = {
  maxBaseLength: number; maxRubyLength: number;
  maxKanaRubyLength?: number; maxAsciiBaseLength?: number; maxAsciiRubyLength?: number;
  implicitBase: "none" | "han" | "narou" | "han-ascii" | "aozora" | "mixed";
  implicitReading: "any" | "kana";
  parentheses: "none" | "kana" | "explicit-any" | "any";
  angle: boolean; alternateAngle: boolean; pixiv: boolean; hash: boolean; annotations: boolean;
  fullwidthBar: boolean; halfwidthBar: boolean; escapeAngle: boolean;
  escapeParentheses: "none" | "hide" | "preserve";
  symbols: "any" | "narou" | "noveldays";
};
export type RubyMarkerPair = {open:string; close:string; explicitOnly?:boolean};
export type RubyOptions<F extends RubyProfile = RubyProfile> = Partial<RubyRules> & {
  profile?: F;
  /** Replace the profile's ordinary bracket pairs; [] disables them. */
  markers?: readonly RubyMarkerPair[];
  /** Add ordinary bracket pairs to the resolved list. */
  additionalMarkers?: readonly RubyMarkerPair[];
  /** Replace the profile's explicit parent-start markers. */
  baseMarkers?: readonly string[];
  additionalBaseMarkers?: readonly string[];
};
export const RUBY_PROFILES: Readonly<Record<RubyProfile,Readonly<RubyRules>>>;
export type ParseResult<F extends ParseFormat = ParseFormat> = {
  source: string; format: F;
  segments: (TextSegment | MarkedSegment)[];
  diagnostics: { code: string; span: Span }[];
};
export function parseRuby(source: string, options?: RubyOptions<"generic">): ParseResult<"generic">;
export function parseRuby<F extends RubyProfile>(source: string, options: RubyOptions<F> & {profile:F}): ParseResult<F>;
export function parseRuby(source: string, options: RubyOptions): ParseResult<RubyProfile>;
export function parseNarou(source: string): ParseResult<"narou">;
export function parseAozora(source: string): ParseResult<"aozora">;
export function restoreOriginal(result: ParseResult): string;

export type OutputDiagnostic = {code: string; span: Span};
export type ConversionResult = {
  ok: boolean; format: ParseFormat; text: string; diagnostics: OutputDiagnostic[];
};
export function convertNotation(result: ParseResult, target: "narou" | "aozora"): ConversionResult;
/** Signed CSS-pixel displacement from native ruby placement. */
export type RenderHtmlOptions = {rubyOffsetPx?: number; rubyFontSizePercent?: number};
export function renderHtml(result: ParseResult, options?: RenderHtmlOptions): {html: string; diagnostics: OutputDiagnostic[]};

export type RubyMarkers = {open: string; close: string};
export type LegacyOptions = {maxBaseLength?: number; maxRubyLength?: number; allowLooseImplicitBase?: boolean; allowLooseNarouImplicitBase?: boolean; allowLoosePageImplicitBase?: boolean};
export type LegacySegment = {type:"text";text:string} | {type:"ruby";text:string;base:string;ruby:string};
export const DEFAULT_RUBY_MARKERS: Readonly<RubyMarkers>;
export function parseLegacyRuby(source: string,markers?: Partial<RubyMarkers>,options?: LegacyOptions): ParseResult<"legacy">;
export function parseRubySegments(source: string,markers?: Partial<RubyMarkers>,options?: LegacyOptions): LegacySegment[];
export function parseRenderableRubySegments(source: string,markers?: Partial<RubyMarkers>,options?: LegacyOptions): LegacySegment[];
export function normalizeNarouRubyText(source: string,options?: LegacyOptions): string;
export function inspectRubyPairLimits(base: string,ruby: string,options?: LegacyOptions): {
  baseLength:number; rubyLength:number; maxBaseLength:number|null; maxRubyLength:number|null;
  baseWithinLimit:boolean; rubyWithinLimit:boolean; accepted:boolean;
};
export function hasRubySegments(segments: unknown): boolean;
