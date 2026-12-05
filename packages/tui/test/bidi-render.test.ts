import assert from "node:assert/strict";
import { describe, it } from "node:test";
import xterm from "@xterm/headless";
import { analyzeBidiParagraph, markBidiLine, wrapBidiTextWithAnsi } from "../src/bidi/paragraph.ts";
import { renderBidiLine } from "../src/bidi/render.ts";
import { getOsc8LinkAtColumn, stripTerminalSequences, visibleWidth } from "../src/utils.ts";

const cursor = "\x1b_pi:c\x07";

function render(text: string, width = visibleWidth(text)): string {
	return wrapBidiTextWithAnsi(text, width)
		.map((line) => renderBidiLine(line))
		.join("\n");
}

describe("automatic paragraph BiDi", () => {
	it("renders the Persian/English example with intact Latin words", () => {
		assert.equal(
			stripTerminalSequences(render("سلام من deep seek هستم")),
			"\ufee2\ufe98\ufeb4\ufeeb deep seek \ufee6\ufee3 \ufee1\ufe8e\ufee0\ufeb3",
		);
	});

	it("preserves LTR output byte for byte, including ANSI and hyperlinks", () => {
		const text = "\x1b[31mhi im deepseek\x1b[0m";
		assert.equal(render(text, 30), text);
		assert.equal(analyzeBidiParagraph(text), undefined);
	});

	it("inherits direction on a Latin-leading wrapped continuation", () => {
		const lines = wrapBidiTextWithAnsi("سلام من deep seek هستم", 10).map((line) =>
			stripTerminalSequences(renderBidiLine(line)),
		);
		assert.deepEqual(lines, [
			"   \ufee6\ufee3 \ufee1\ufe8e\ufee0\ufeb3",
			" deep seek",
			"      \ufee2\ufe98\ufeb4\ufeeb",
		]);
	});

	it("resolves first-strong direction separately for explicit paragraphs", () => {
		assert.equal(stripTerminalSequences(render("שלום abc\nabc שלום", 8)), "abc םולש\nabc םולש");
		assert.equal(stripTerminalSequences(render("שלום", 8)), "    םולש");
	});

	it("mirrors brackets and retains European/Persian digit order", () => {
		assert.equal(stripTerminalSequences(render("سلام (123) ۱۲۳")), "۱۲۳ (123) \ufee1\ufe8e\ufee0\ufeb3");
	});

	it("keeps combining marks, join controls and emoji in their graphemes", () => {
		assert.equal(stripTerminalSequences(render("بَت 👩🏽‍💻")), "👩🏽‍💻 \ufe96\ufe91َ");
		const marked = wrapBidiTextWithAnsi("می\u200cروم", 12)[0];
		assert.equal(visibleWidth(marked), 12);
		assert.equal(stripTerminalSequences(marked), "می\u200cروم       ");
		assert.ok(renderBidiLine(marked).includes("\ufbfd\u200c\ufee3"));
	});

	it("keeps color, OSC8 and a caret attached to the logical grapheme", async () => {
		const text = `\x1b[44mس\x1b[31m\x1b]8;;https://example.org\x07${cursor}ل\x1b]8;;\x07\x1b[39mام\x1b[49m`;
		const output = render(text);
		assert.equal(stripTerminalSequences(output), "\ufee1\ufe8e\ufee0\ufeb3");
		assert.equal(visibleWidth(output.slice(0, output.indexOf(cursor))), 2);
		assert.equal(getOsc8LinkAtColumn(output, 2), "https://example.org");
		assert.equal(getOsc8LinkAtColumn(output, 1), undefined);
		const term = new xterm.Terminal({ cols: 12, rows: 2, allowProposedApi: true });
		try {
			// The TUI consumes its caret APC before writing to the actual terminal.
			await new Promise<void>((resolve) => term.write(output.replace(cursor, ""), resolve));
			const line = term.buffer.active.getLine(0)!;
			assert.equal(line.getCell(2)!.getFgColor(), 1);
			assert.equal(line.getCell(0)!.getFgColor(), -1);
			assert.equal(line.getCell(0)!.getBgColor(), 4);
			assert.equal(line.getCell(4)!.getBgColor(), -1);
		} finally {
			term.dispose();
		}
	});

	it("retains a paragraph's levels and joining forms when marking a slice", () => {
		const paragraph = analyzeBidiParagraph("ببت")!;
		const line = markBidiLine("ب", paragraph, 1, 1);
		assert.equal(stripTerminalSequences(renderBidiLine(line)), "\ufe92");
	});

	it("honors off/native rendering without leaking internal markers", () => {
		const line = wrapBidiTextWithAnsi("سلام", 8)[0];
		assert.equal(renderBidiLine(line, "off"), "سلام    ");
		assert.equal(renderBidiLine(line, "native"), "سلام    ");
		assert.ok(!renderBidiLine(line).includes("\x1b_pi:b"));
	});
});
