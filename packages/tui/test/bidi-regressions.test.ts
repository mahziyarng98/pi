import assert from "node:assert/strict";
import { describe, it } from "node:test";
import xterm from "@xterm/headless";
import { analyzeBidiParagraph, wrapBidiTextWithAnsi } from "../src/bidi/paragraph.ts";
import { renderBidiLine } from "../src/bidi/render.ts";
import { Editor, wordWrapLine } from "../src/components/editor.ts";
import { Input } from "../src/components/input.ts";
import { TuiMainScreen } from "../src/tui-main-screen.ts";
import { getOsc8LinkAtColumn, sliceByColumn, stripTerminalSequences, visibleWidth } from "../src/utils.ts";
import { defaultEditorTheme } from "./test-themes.ts";
import { VirtualTerminal } from "./virtual-terminal.ts";

describe("BiDi review regressions", () => {
	it("restores a clipped region's outgoing color and link state before plain text", async () => {
		const linked = "\x1b[31m\x1b]8;;https://example.org\x07سلام\x1b]8;;\x07\x1b[39m";
		const line = `${wrapBidiTextWithAnsi(linked, 4)[0]}OK`;
		const output = renderBidiLine(sliceByColumn(line, 0, 6, true));
		assert.equal(getOsc8LinkAtColumn(output, 0), "https://example.org");
		assert.equal(getOsc8LinkAtColumn(output, 4), undefined);
		const term = new xterm.Terminal({ cols: 8, rows: 2, allowProposedApi: true });
		try {
			await new Promise<void>((resolve) => term.write(output, resolve));
			assert.equal(term.buffer.active.getLine(0)!.getCell(4)!.getFgColor(), -1);
		} finally {
			term.dispose();
		}
	});

	it("uses a blank caret when the next source grapheme is too wide for Input", () => {
		const input = new Input();
		input.setValue("سلام😀");
		input.handleInput("\x1b[D");
		assert.equal(stripTerminalSequences(renderBidiLine(input.render(3)[0])), ">  ");
		assert.equal(input.getValue(), "سلام😀");
	});

	it("keeps synthetic caret metadata independent of hidden ZWJ emoji", () => {
		const source = "سلام 👩🏽‍💻 abc 🌎 سلام";
		const input = new Input({ prompt: "" });
		input.setValue(source);
		const graphemes = [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(source)];
		for (let cursor = graphemes.length; cursor >= 0; cursor--) {
			for (let width = 2; width <= 12; width++) {
				const output = stripTerminalSequences(renderBidiLine(input.render(width)[0]));
				assert.ok(!output.includes("\ufffd"), `width ${width}, cursor ${cursor}: ${output}`);
				assert.ok(visibleWidth(output) <= width, `width ${width}, cursor ${cursor}`);
			}
			input.handleInput("\x1b[D");
		}
		assert.equal(input.getValue(), source);
	});

	it("ignores emoji tag characters when finding the first strong direction", () => {
		const flag = "\u{1f3f4}\u{e0067}\u{e0062}\u{e0065}\u{e006e}\u{e0067}\u{e007f}";
		assert.equal(analyzeBidiParagraph(`${flag} سلام`)!.base, 1);
		assert.equal(
			stripTerminalSequences(renderBidiLine(wrapBidiTextWithAnsi(`${flag} سلام`, 7)[0])),
			`\ufee1\ufe8e\ufee0\ufeb3 ${flag}`,
		);
	});

	it("does not treat supplementary Arabic numbers as strong LTR letters", () => {
		assert.equal(analyzeBidiParagraph("\u{10e60} سلام")!.base, 1);
	});

	it("retains indivisible wide graphemes and their source positions during wrapping", () => {
		assert.deepEqual(wordWrapLine("a😀b", 1), [
			{ text: "a", startIndex: 0, endIndex: 1 },
			{ text: "😀", startIndex: 1, endIndex: 3 },
			{ text: "b", startIndex: 3, endIndex: 4 },
		]);
	});

	it("bounds indivisible wide graphemes in a one-column Editor content area", () => {
		for (const source of ["سلام😀", "😀", "界", "سلام 👩🏽‍💻"]) {
			for (const paddingX of [0, 1]) {
				const tui = new TuiMainScreen(new VirtualTerminal(3, 8));
				const editor = new Editor(tui, defaultEditorTheme, { paddingX });
				editor.setText(source);
				for (let width = 1; width <= 4; width++) {
					const lines = editor.render(width);
					assert.ok(
						lines.every((line) => visibleWidth(line) <= width),
						`${source}, width ${width}, padding ${paddingX}`,
					);
				}
				assert.equal(editor.getText(), source);
			}
		}
	});
});
