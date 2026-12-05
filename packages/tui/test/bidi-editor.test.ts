import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Editor } from "../src/components/editor.ts";
import { Input } from "../src/components/input.ts";
import type { TUI } from "../src/tui.ts";
import { TuiAltScreen } from "../src/tui-alt-screen.ts";
import { TuiMainScreen } from "../src/tui-main-screen.ts";
import { visibleWidth } from "../src/utils.ts";
import { defaultEditorTheme } from "./test-themes.ts";
import { VirtualTerminal } from "./virtual-terminal.ts";

const salam = "\ufee1\ufe8e\ufee0\ufeb3";
const controls = [
	{
		kind: "editor",
		create: (tui: TUI) => {
			const editor = new Editor(tui, defaultEditorTheme, { paddingX: 1 });
			editor.setText("سلام");
			return editor;
		},
	},
	{
		kind: "input",
		create: (_tui: TUI) => {
			const input = new Input();
			input.setValue("سلام");
			return input;
		},
	},
];

describe("logical editing with BiDi display", () => {
	for (const Screen of [TuiMainScreen, TuiAltScreen]) {
		for (const { kind, create } of controls) {
			it(`tracks the RTL caret at end, middle and start in ${Screen.name} ${kind}`, async () => {
				const terminal = new VirtualTerminal(12, 6);
				const tui = new Screen(terminal, true);
				const component = create(tui);
				tui.addChild(component);
				tui.setFocus(component);
				tui.start();
				try {
					await terminal.waitForRender();
					const expectedEnd = kind === "editor" ? 6 : 7;
					assert.ok(terminal.getViewport().some((line) => line.includes(salam)));
					assert.equal(terminal.getCursorPosition().x, expectedEnd);
					component.handleInput("\x1b[D");
					tui.requestRender();
					await terminal.waitForRender();
					assert.equal(terminal.getCursorPosition().x, expectedEnd + 1);
					component.handleInput("\x01");
					tui.requestRender();
					await terminal.waitForRender();
					assert.equal(terminal.getCursorPosition().x, kind === "editor" ? 10 : 11);
				} finally {
					tui.stop();
				}
			});
		}
	}

	it("leaves typed, deleted and submitted mixed text in logical order", async () => {
		const terminal = new VirtualTerminal(32, 8);
		const tui = new TuiMainScreen(terminal);
		const editor = new Editor(tui, defaultEditorTheme);
		let submitted = "";
		editor.onSubmit = (text) => {
			submitted = text;
		};
		tui.addChild(editor);
		tui.setFocus(editor);
		tui.start();
		try {
			editor.handleInput("سلام من deep seek هستم");
			editor.handleInput("x");
			editor.handleInput("\x7f");
			tui.requestRender();
			await terminal.waitForRender();
			assert.ok(terminal.getViewport().some((line) => line.includes(`deep seek \ufee6\ufee3 ${salam}`)));
			assert.equal(editor.getText(), "سلام من deep seek هستم");
			editor.handleInput("\r");
			assert.equal(submitted, "سلام من deep seek هستم");
		} finally {
			tui.stop();
		}
	});

	it("inherits the editor paragraph direction on Latin-leading continuations", async () => {
		const terminal = new VirtualTerminal(12, 10);
		const tui = new TuiMainScreen(terminal, true);
		const editor = new Editor(tui, defaultEditorTheme, { paddingX: 1 });
		editor.setText("سلام من deep seek هستم");
		tui.addChild(editor);
		tui.setFocus(editor);
		tui.start();
		try {
			await terminal.waitForRender();
			assert.ok(terminal.getViewport().includes("  deep seek "), JSON.stringify(terminal.getViewport()));
			terminal.resize(9, 10);
			await terminal.waitForRender();
			assert.equal(editor.getText(), "سلام من deep seek هستم");
			for (let width = 1; width < 15; width++) {
				assert.ok(
					editor.render(width).every((line) => visibleWidth(line) <= width),
					`editor width ${width}`,
				);
				const input = new Input();
				input.setValue("سلام من deep seek هستم");
				assert.ok(
					input.render(width).every((line) => visibleWidth(line) <= width),
					`input width ${width}`,
				);
			}
		} finally {
			tui.stop();
		}
	});
});
