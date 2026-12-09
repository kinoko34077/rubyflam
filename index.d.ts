export type Span = { start: number; end: number };
export type TextSegment = { type: "text"; span: Span; raw: string };
export type RubySegment = {
  type: "ruby"; span: Span; raw: string;
  baseSpan: Span; readingSpan: Span; base: string; reading: string;
  side: "default"; notation: "explicit" | "implicit" | "parentheses";
};
export type ParseResult = {
  source: string; format: "narou" | "aozora";
  segments: (TextSegment | RubySegment)[];
  diagnostics: { code: string; span: Span }[];
};
export function parseNarou(source: string): ParseResult;
export function parseAozora(source: string): ParseResult;
export function restoreOriginal(result: ParseResult): string;
