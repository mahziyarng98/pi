// Run: node packages/tui/test/bidi-demo.ts [--alt]. No model or API credentials are used.
import { Editor } from "../src/components/editor.ts";
import { Markdown } from "../src/components/markdown.ts";
import { Text } from "../src/components/text.ts";
import { matchesKey } from "../src/keys.ts";
import { ProcessTerminal } from "../src/terminal.ts";
import type { TUI } from "../src/tui.ts";
import { TuiAltScreen } from "../src/tui-alt-screen.ts";
import { TuiMainScreen } from "../src/tui-main-screen.ts";
import { defaultEditorTheme, defaultMarkdownTheme } from "./test-themes.ts";

const terminal = new ProcessTerminal();
const tui: TUI = process.argv.includes("--alt") ? new TuiAltScreen(terminal) : new TuiMainScreen(terminal);
tui.addChild(new Text("Pi / Persian and English", 1, 0));
tui.addChild(
	new Markdown(
		"سلام من deep seek هستم\n\nhi im deepseek\n\nعددها و پرانتز: (123) و ۱۲۳ — می‌روم\n\n> این یک نقل‌قول با English text است.\n\n- فارسی در فهرست\n\n| فارسی | English |\n|---|---|\n| سلام | hello |",
		1,
		1,
		defaultMarkdownTheme,
	),
);
const editor = new Editor(tui, defaultEditorTheme, { paddingX: 1 });
editor.setText("سلام من deep seek هستم");
editor.onSubmit = (text) => {
	tui.addChild(new Text(text, 1, 1));
	tui.requestRender();
};
tui.addChild(editor);
tui.setFocus(editor);
tui.addInputListener((data) => {
	if (matchesKey(data, "ctrl+c")) {
		tui.stop();
		process.exit(0);
	}
});
tui.start();
