import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { describe, it } from "node:test";
import { wrapBidiTextWithAnsi } from "../src/bidi/paragraph.ts";
import { renderBidiLine } from "../src/bidi/render.ts";
import { Markdown } from "../src/components/markdown.ts";
import { sliceByColumn, stripTerminalSequences } from "../src/utils.ts";
import { defaultMarkdownTheme } from "./test-themes.ts";

describe("BiDi boundary cases", () => {
	it("preserves existing wrapping of long LTR headings", () => {
		const markdown = new Markdown("### abc def ghi", 0, 0, defaultMarkdownTheme);
		assert.deepEqual(
			markdown.render(8).map((line) => stripTerminalSequences(line).trimEnd()),
			["### abc", "def ghi"],
		);
	});

	it("clips logical columns when software rendering is disabled", () => {
		const saved = process.env.PI_BIDI;
		process.env.PI_BIDI = "off";
		try {
			const line = wrapBidiTextWithAnsi("سلام", 4)[0];
			assert.equal(stripTerminalSequences(renderBidiLine(sliceByColumn(line, 0, 2, true))), "سل");
		} finally {
			if (saved === undefined) delete process.env.PI_BIDI;
			else process.env.PI_BIDI = saved;
		}
	});

	it("makes progress on an unsupported escape while highlighting", () => {
		// A child bounds a synchronous parser hang so a regression cannot stall the suite.
		const module = new URL("../src/bidi/render.ts", import.meta.url).href;
		const script = `import { highlightLogicalColumns } from ${JSON.stringify(module)}; process.stdout.write(highlightLogicalColumns("a\\x1b?", 0, 1, text => text.toUpperCase()));`;
		const child = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
			encoding: "utf8",
			timeout: 2000,
		});
		assert.equal(child.error, undefined);
		assert.equal(child.status, 0, child.stderr);
		assert.equal(child.stdout, "A\x1b?");
	});
});
