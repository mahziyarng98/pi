import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { wrapBidiTextWithAnsi } from "../src/bidi/paragraph.ts";
import { highlightLogicalColumns, renderBidiLine } from "../src/bidi/render.ts";
import { Markdown } from "../src/components/markdown.ts";
import { Text } from "../src/components/text.ts";
import { compositeTuiLine } from "../src/tui.ts";
import { TuiAltScreen } from "../src/tui-alt-screen.ts";
import { TuiMainScreen } from "../src/tui-main-screen.ts";
import { extractSegments, sliceByColumn, stripTerminalSequences, truncateToWidth, visibleWidth } from "../src/utils.ts";
import { defaultMarkdownTheme } from "./test-themes.ts";
import { VirtualTerminal } from "./virtual-terminal.ts";

const salam = "\ufee1\ufe8e\ufee0\ufeb3";
const plain = (line: string) => stripTerminalSequences(renderBidiLine(line));

describe("BiDi layout integration", () => {
	it("clips visual columns while preserving logical source and original joining", () => {
		const line = wrapBidiTextWithAnsi("سلام", 4)[0];
		const left = sliceByColumn(line, 0, 2, true);
		assert.equal(plain(left), "\ufee1\ufe8e");
		assert.equal(stripTerminalSequences(left), "ام");
		assert.equal(plain(sliceByColumn(line, 1, 2, true)), "\ufe8e\ufee0");
		assert.equal(plain(sliceByColumn(line, 2, 2, true)), "\ufee0\ufeb3");
		assert.equal(plain(truncateToWidth(line, 2, "")), "\ufee1\ufe8e");
	});

	it("excludes partial wide graphemes and retains balanced metadata", () => {
		const line = wrapBidiTextWithAnsi("سلام 界", 7)[0];
		assert.equal(plain(sliceByColumn(line, 1, 3, true)), " \ufee1");
		assert.equal(plain(sliceByColumn(line, 0, 1, true)), "");
		const parts = extractSegments(line, 2, 5, 2, true);
		assert.equal(plain(parts.before), "界");
		assert.equal(plain(parts.after), "\ufee0\ufeb3");
	});

	it("composites overlays without moving uncovered letters or neighboring columns", () => {
		const line = `│${wrapBidiTextWithAnsi("سلام", 4)[0]}│abc`;
		assert.equal(plain(compositeTuiLine(line, "XX", 2, 2, 9)), `│\ufee1XX\ufeb3│abc`);
		assert.equal(plain(compositeTuiLine(line, wrapBidiTextWithAnsi("אב", 2)[0], 6, 2, 9)), `│${salam}│באc`);
	});

	it("highlights logical matches without dividing the paragraph into separate directions", () => {
		const line = wrapBidiTextWithAnsi("سلام من", 7)[0];
		const highlighted = highlightLogicalColumns(line, 0, 4, (text) => `\x1b[7m${text}\x1b[27m`);
		assert.equal(plain(highlighted), `\ufee6\ufee3 ${salam}`);
		assert.equal(stripTerminalSequences(highlighted), "سلام من");
	});

	it("keeps Text logical until output and right-aligns only its content area", () => {
		const text = new Text("سلام", 1, 0);
		const lines = text.render(10);
		assert.equal(stripTerminalSequences(lines[0]), " سلام     ");
		assert.equal(plain(lines[0]), `     ${salam} `);
		assert.equal(text.render(10), lines);
	});

	it("keeps quote borders, list markers and table columns fixed, and code logical", () => {
		for (const [source, prefix] of [
			["> سلام", "│ "],
			["- سلام", "- "],
			["### سلام", "### "],
		]) {
			const markdown = new Markdown(source, 0, 0, defaultMarkdownTheme);
			const line = plain(markdown.render(12)[0]);
			assert.equal(line, `${prefix}${" ".repeat(12 - prefix.length - 4)}${salam}`);
		}
		const table = new Markdown("| فارسی | en |\n|---|---|\n| سلام | hi |", 0, 0, defaultMarkdownTheme)
			.render(20)
			.map(plain);
		assert.ok(
			table.some((line) => line.startsWith(`│  ${salam} │ hi │`)),
			table.join("\n"),
		);
		const code = new Markdown("```\nسلام\n```", 0, 0, defaultMarkdownTheme).render(12).map(plain);
		assert.ok(code.some((line) => line.trim() === "سلام"));
	});

	for (const Screen of [TuiMainScreen, TuiAltScreen]) {
		it(`writes visual cells in ${Screen.name}, including resize and exit`, async () => {
			const terminal = new VirtualTerminal(12, 5);
			const tui = new Screen(terminal);
			const text = new Text("سلام", 0, 0);
			tui.addChild(text);
			tui.start();
			try {
				await terminal.waitForRender();
				assert.ok(terminal.getViewport().some((line) => line === `        ${salam}`));
				terminal.resize(8, 5);
				await terminal.waitForRender();
				assert.ok(terminal.getViewport().some((line) => line === `    ${salam}`));
				assert.equal(visibleWidth(text.render(8)[0]), 8);
			} finally {
				tui.stop();
			}
			await terminal.flush();
			assert.ok(terminal.getScrollBuffer().some((line) => line.includes(salam)));
		});
	}
});
