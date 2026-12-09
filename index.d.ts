export type Span = { start: number; end: number };
export type TextSegment = { type: "text"; span: Span; raw: string };
export type MarkedSegment = {
  type: "ruby" | "note"; span: Span; raw: string;
  baseSpan: Span; readingSpan: Span; base: string; reading: string;
  side: "default" | "left";
  notation: "explicit" | "implicit" | "parentheses" | "annotation-reference" | "annotation-range";
};
export type RubySegment = MarkedSegment & {type: "ruby"};
export type NoteSegment = MarkedSegment & {type: "note"};
export type ParseResult = {
  source: string; format: "narou" | "aozora";
  segments: (TextSegment | MarkedSegment)[];
  diagnostics: { code: string; span: Span }[];
};
export function parseNarou(source: string): ParseResult;
export function parseAozora(source: string): ParseResult;
export function restoreOriginal(result: ParseResult): string;

export type OutputDiagnostic = {code: string; span: Span};
export type ConversionResult = {
  ok: boolean; format: "narou" | "aozora"; text: string; diagnostics: OutputDiagnostic[];
};
export function convertNotation(result: ParseResult, target: "narou" | "aozora"): ConversionResult;
export function renderHtml(result: ParseResult): {html: string; diagnostics: OutputDiagnostic[]};
