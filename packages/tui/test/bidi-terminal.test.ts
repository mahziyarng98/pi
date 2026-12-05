import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { detectBidiTerminal } from "../src/bidi/terminal.ts";

describe("BiDi terminal policy", () => {
	for (const env of [
		{ TERM: "xterm-kitty" },
		{ ALACRITTY_WINDOW_ID: "1" },
		{ TERM: "foot" },
		{ TERM_PROGRAM: "ghostty" },
		{ TERM_PROGRAM: "WezTerm" },
		{ TERM: "xterm-256color", SSH_TTY: "/dev/pts/1" },
		{},
	]) {
		it(`uses software rendering for ${JSON.stringify(env)}`, () => {
			assert.equal(detectBidiTerminal(env).mode, "software");
		});
	}

	for (const env of [{ VTE_VERSION: "8000" }, { KONSOLE_VERSION: "240800" }, { TERM: "mlterm" }]) {
		it(`keeps native BiDi for ${JSON.stringify(env)}`, () => {
			assert.equal(detectBidiTerminal(env).mode, "native");
			assert.equal(detectBidiTerminal({ ...env, PI_BIDI: "on" }).mode, "software");
			assert.equal(detectBidiTerminal({ ...env, PI_BIDI: "off" }).mode, "off");
		});
	}

	it("does not trust inherited native capabilities inside multiplexers", () => {
		assert.equal(detectBidiTerminal({ TERM: "tmux-256color", VTE_VERSION: "8000" }).mode, "software");
		assert.equal(detectBidiTerminal({ TERM: "screen", KONSOLE_VERSION: "240800" }).mode, "software");
		assert.equal(detectBidiTerminal({ TERM: "foot", PI_BIDI: "off" }).mode, "off");
	});
});
