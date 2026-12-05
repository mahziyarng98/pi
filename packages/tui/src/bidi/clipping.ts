// Clip visual terminal columns while retaining the source text in logical order.
import { AnsiCodeTracker, extractAnsiCode, sliceWithWidth, visibleWidth } from "../utils.ts";
import { BIDI_END, bidiMarker } from "./markers.ts";
import { type BidiGlyph, parseBidiLine, visualBidiGlyphs } from "./render.ts";
import { detectBidiTerminal } from "./terminal.ts";

/** Select visual cells, keeping original resolved levels and forms so hidden neighbors cannot change joins. */
export function sliceBidiLine(
	line: string,
	start: number,
	length: number,
	strict: boolean,
): { text: string; width: number } {
	const end = start + length;
	const tracker = new AnsiCodeTracker();
	const software = detectBidiTerminal(process.env).mode === "software";
	let column = 0;
	let text = "";
	let width = 0;
	for (const part of parseBidiLine(line)) {
		if (part.kind === "plain") {
			const partWidth = visibleWidth(part.text);
			if (column + partWidth > start && column < end) {
				const selected = sliceWithWidth(
					tracker.getActiveCodes() + part.text,
					Math.max(0, start - column),
					Math.min(end - column, partWidth) - Math.max(0, start - column),
					strict,
				);
				text += selected.text;
				width += selected.width;
			}
			for (let i = 0; i < part.text.length; ) {
				const ansi = extractAnsiCode(part.text, i);
				if (ansi) tracker.process(ansi.code);
				i += ansi?.length ?? 1;
			}
			column += partWidth;
			continue;
		}
		const kept = new Set<BidiGlyph>();
		for (const glyph of software ? visualBidiGlyphs(part.glyphs) : part.glyphs) {
			if (column >= start && column < end && (!strict || column + glyph.width <= end)) kept.add(glyph);
			column += glyph.width;
		}
		const logical = part.glyphs.filter((glyph) => kept.has(glyph));
		if (logical.length) {
			const levels = new Uint8Array(logical.reduce((sum, glyph) => sum + glyph.levels.length, 0));
			let index = 0;
			let body = "";
			for (const glyph of logical) {
				levels.set(glyph.levels, index);
				index += glyph.levels.length;
				body += `\x1b[0m\x1b]8;;\x07${glyph.style}${glyph.commands}${glyph.text}`;
				width += glyph.width;
			}
			text +=
				bidiMarker({ base: part.data.base, levels, shaped: logical.map((glyph) => glyph.shaped).join("") }) +
				body +
				`\x1b[0m\x1b]8;;\x07${part.finalStyle}` +
				BIDI_END;
		}
		tracker.clear();
		tracker.process(part.finalStyle);
	}
	return { text, width };
}
