// Resolve paragraph direction before wrapping; defer display changes until terminal output.
import type { BidiCharTypeName } from "bidi-js";
import { AnsiCodeTracker, extractAnsiCode, stripTerminalSequences, visibleWidth, wrapTextWithAnsi } from "../utils.ts";
import { shapeArabic } from "./arabic.ts";
import { BIDI_END, bidiMarker } from "./markers.ts";
import { bidi } from "./unicode.ts";

export interface BidiParagraph {
	text: string;
	shaped: string;
	base: number;
	levels: Uint8Array;
}

const bidiCandidate =
	/[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff\u200e\u200f\u202a-\u202e\u2066-\u2069\u{10800}-\u{10fff}\u{1e800}-\u{1eeff}]/u;

const bidiRepresentatives: Record<BidiCharTypeName, string> = {
	L: "a",
	R: "א",
	AL: "ا",
	EN: "0",
	AN: "\u0660",
	ES: "+",
	ET: "$",
	CS: ",",
	B: "\n",
	S: "\t",
	WS: " ",
	ON: "\ufffc",
	BN: "\u00ad",
	NSM: "\u0300",
	LRO: "\u202d",
	RLO: "\u202e",
	LRE: "\u202a",
	RLE: "\u202b",
	PDF: "\u202c",
	LRI: "\u2066",
	RLI: "\u2067",
	FSI: "\u2068",
	PDI: "\u2069",
};

/** Resolve a complete logical paragraph, with an allocation-free path for ordinary LTR text. */
export function analyzeBidiParagraph(text: string): BidiParagraph | undefined {
	if (!bidiCandidate.test(text)) return undefined;
	const plain = stripTerminalSequences(text);
	if (!bidiCandidate.test(plain)) return undefined;
	// bidi-js 1.1 indexes UTF-16 units. Represent supplementary characters by two BMP characters
	// of the same BiDi class so surrogate halves cannot introduce a false strong LTR direction.
	const analysis = plain.replace(/[\u{10000}-\u{10ffff}]/gu, (char) => {
		const representative = bidiRepresentatives[bidi.getBidiCharTypeName(char)];
		return representative + representative;
	});
	const resolved = bidi.getEmbeddingLevels(analysis, "auto");
	return {
		text: plain,
		shaped: shapeArabic(plain),
		base: resolved.paragraphs[0]?.level ?? 0,
		levels: resolved.levels,
	};
}

/** Mark a logical slice, retaining paragraph levels and joining context across soft wraps. */
export function markBidiLine(
	text: string,
	paragraph: BidiParagraph,
	start: number,
	width: number,
	sourceLength?: number,
): string {
	const plain = stripTerminalSequences(text);
	const sourceEnd = start + (sourceLength ?? plain.length);
	const padding = paragraph.base % 2 ? " ".repeat(Math.max(0, width - visibleWidth(text))) : "";
	const levels = new Uint8Array(plain.length + padding.length).fill(paragraph.base);
	levels.set(paragraph.levels.subarray(start, sourceEnd));
	// UBA L1: trailing whitespace and formatting controls take the paragraph level on each display line.
	const trailing = /[\s\u200e\u200f\u202a-\u202e\u2066-\u2069]*$/.exec(plain)![0].length;
	levels.fill(paragraph.base, plain.length - trailing);
	const shaped = paragraph.shaped.slice(start, sourceEnd).padEnd(plain.length, " ") + padding;
	return bidiMarker({ base: paragraph.base, levels, shaped }) + text + padding + BIDI_END;
}

/** Wrap logical paragraphs with existing ANSI semantics and retain direction on every continuation. */
export function wrapBidiTextWithAnsi(text: string, width: number): string[] {
	if (!bidiCandidate.test(text)) return wrapTextWithAnsi(text, width);
	const result: string[] = [];
	const tracker = new AnsiCodeTracker();
	for (const source of text.split(/\r\n|\r|\n/)) {
		const styled = tracker.getActiveCodes() + source;
		const paragraph = analyzeBidiParagraph(styled);
		let offset = 0;
		for (const line of wrapTextWithAnsi(styled, width)) {
			if (!paragraph) {
				result.push(line);
				continue;
			}
			const plain = stripTerminalSequences(line);
			const start = paragraph.text.indexOf(plain, offset);
			result.push(markBidiLine(line, paragraph, start, width));
			offset = start + plain.length;
		}
		for (let i = 0; i < source.length; ) {
			const ansi = extractAnsiCode(source, i);
			if (ansi) tracker.process(ansi.code);
			i += ansi?.length ?? 1;
		}
	}
	return result;
}
