// Reorder styled graphemes only inside declared text regions at the terminal boundary.
import { AnsiCodeTracker, extractAnsiCode, getGraphemeSegmenter, visibleWidth } from "../utils.ts";
import { BIDI_END, BIDI_START, type BidiLineData, readBidiMarker } from "./markers.ts";
import { type BidiTerminal, detectBidiTerminal } from "./terminal.ts";
import { bidi } from "./unicode.ts";

export interface BidiGlyph {
	text: string;
	shaped: string;
	levels: Uint8Array;
	level: number;
	style: string;
	commands: string;
	width: number;
}

export type BidiPart =
	| { kind: "plain"; text: string }
	| {
			kind: "region";
			data: BidiLineData;
			glyphs: BidiGlyph[];
			initialStyle: string;
			finalStyle: string;
			tail: string;
	  };

const reset = "\x1b[0m\x1b]8;;\x07";
const directionControls = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

/** Transform marked prose, leaving layout and unmarked source code byte-for-byte intact. */
export function renderBidiLine(line: string, mode?: BidiTerminal["mode"]): string {
	if (!line.includes(BIDI_START)) return line;
	if ((mode ?? detectBidiTerminal(process.env).mode) !== "software")
		return line.replace(/\x1b_pi:b:[^\x07]*\x07|\x1b_pi:\/b\x07/g, "");
	let output = "";
	for (const part of parseBidiLine(line)) {
		if (part.kind === "plain") {
			output += part.text;
			continue;
		}
		let style = part.initialStyle;
		for (const glyph of visualBidiGlyphs(part.glyphs)) {
			if (glyph.style !== style) output += reset + glyph.style;
			style = glyph.style;
			const mirrored =
				glyph.level % 2
					? [...glyph.shaped].map((char) => bidi.getMirroredCharacter(char) ?? char).join("")
					: glyph.shaped;
			output += glyph.commands + mirrored.replace(directionControls, "");
		}
		if (style !== part.finalStyle) output += reset + part.finalStyle;
		output += part.tail;
	}
	return output;
}

/** Parse logical regions with style snapshots for display and visual-column clipping. */
export function parseBidiLine(line: string): BidiPart[] {
	const parts: BidiPart[] = [];
	const tracker = new AnsiCodeTracker();
	let plain = "";
	for (let i = 0; i < line.length; ) {
		const ansi = extractAnsiCode(line, i);
		const data = ansi ? readBidiMarker(ansi.code) : undefined;
		if (!data) {
			plain += ansi?.code ?? line[i];
			if (ansi) tracker.process(ansi.code);
			i += ansi?.length ?? 1;
			continue;
		}
		if (plain) parts.push({ kind: "plain", text: plain });
		plain = "";
		i += ansi!.length;
		const end = line.indexOf(BIDI_END, i);
		if (end < 0) continue;
		const initialStyle = tracker.getActiveCodes();
		const styles: string[] = [];
		const commands = new Map<number, string>();
		let text = "";
		while (i < end) {
			const code = extractAnsiCode(line, i);
			if (code) {
				if (code.code.startsWith("\x1b_")) commands.set(text.length, (commands.get(text.length) ?? "") + code.code);
				else tracker.process(code.code);
				i += code.length;
			} else {
				styles.push(tracker.getActiveCodes());
				text += line[i++];
			}
		}
		const glyphs: BidiGlyph[] = [];
		for (const { segment, index } of getGraphemeSegmenter().segment(text)) {
			glyphs.push({
				text: segment,
				shaped: data.shaped.slice(index, index + segment.length),
				levels: data.levels.subarray(index, index + segment.length),
				level: data.levels[index] ?? data.base,
				style: styles[index],
				commands: commands.get(index) ?? "",
				width: visibleWidth(segment),
			});
		}
		parts.push({
			kind: "region",
			data,
			glyphs,
			initialStyle,
			finalStyle: tracker.getActiveCodes(),
			tail: commands.get(text.length) ?? "",
		});
		i = end + BIDI_END.length;
	}
	if (plain) parts.push({ kind: "plain", text: plain });
	return parts;
}

/** Apply UBA L2 to whole graphemes, retaining each grapheme's logical style and caret. */
export function visualBidiGlyphs(glyphs: readonly BidiGlyph[]): BidiGlyph[] {
	const result = [...glyphs];
	let maximum = 0;
	let minimumOdd = Infinity;
	for (const glyph of glyphs) {
		maximum = Math.max(maximum, glyph.level);
		if (glyph.level % 2) minimumOdd = Math.min(minimumOdd, glyph.level);
	}
	for (let level = maximum; level >= minimumOdd; level--) {
		for (let i = 0; i < result.length; i++) {
			if (result[i].level < level) continue;
			const start = i;
			while (i + 1 < result.length && result[i + 1].level >= level) i++;
			for (let left = start, right = i; left < right; left++, right--) {
				[result[left], result[right]] = [result[right], result[left]];
			}
		}
	}
	return result;
}

/** Highlight a logical match inside a region without changing its paragraph boundaries. */
export function highlightLogicalColumns(
	line: string,
	start: number,
	end: number,
	highlight: (text: string) => string,
): string {
	const tracker = new AnsiCodeTracker();
	let output = "";
	let column = 0;
	for (let i = 0; i < line.length; ) {
		const ansi = extractAnsiCode(line, i);
		if (ansi) {
			tracker.process(ansi.code);
			output += ansi.code;
			i += ansi.length;
			continue;
		}
		const nextEscape = line.indexOf("\x1b", i + 1);
		const textEnd = nextEscape < 0 ? line.length : nextEscape;
		for (const { segment } of getGraphemeSegmenter().segment(line.slice(i, textEnd))) {
			const width = visibleWidth(segment);
			output += column >= start && column + width <= end ? highlight(segment) + tracker.getActiveCodes() : segment;
			column += width;
		}
		i = textEnd;
	}
	return output;
}
