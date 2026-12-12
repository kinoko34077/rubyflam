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
export type ParseFormat = "generic" | "narou" | "aozora" | "legacy";
export type ParseResult<F extends ParseFormat = ParseFormat> = {
  source: string; format: F;
  segments: (TextSegment | MarkedSegment)[];
  diagnostics: { code: string; span: Span }[];
};
export function parseRuby(source: string): ParseResult<"generic">;
export function parseNarou(source: string): ParseResult<"narou">;
export function parseAozora(source: string): ParseResult<"aozora">;
export function restoreOriginal(result: ParseResult): string;

export type OutputDiagnostic = {code: string; span: Span};
export type ConversionResult = {
  ok: boolean; format: ParseFormat; text: string; diagnostics: OutputDiagnostic[];
};
export function convertNotation(result: ParseResult, target: "narou" | "aozora"): ConversionResult;
/** Signed CSS-pixel displacement from native ruby placement. */
export type RenderHtmlOptions = {rubyOffsetPx?: number};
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
