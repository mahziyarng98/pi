// Terminal policy for automatic bidirectional display.
export interface BidiTerminal {
	terminal: string;
	mode: "software" | "native" | "off";
}

/** Detect BiDi support; PI_BIDI overrides uncertain environment hints. */
export function detectBidiTerminal(env: NodeJS.ProcessEnv): BidiTerminal {
	const term = env.TERM?.toLowerCase() ?? "";
	const program = env.TERM_PROGRAM?.toLowerCase() ?? "";
	let terminal = program || term || "unknown";
	let native = false;
	// Multiplexers do their own cell layout; inherited outer-terminal hints do not describe their output.
	if (!env.TMUX && !term.startsWith("tmux") && !term.startsWith("screen")) {
		if (term.startsWith("mlterm")) {
			terminal = "mlterm";
			native = true;
		} else if (env.KONSOLE_VERSION || program === "konsole") {
			terminal = "konsole";
			native = true;
		} else if (env.VTE_VERSION) {
			terminal = "vte";
			native = true;
		}
	}
	// Kitty needs force_ltr=yes for visual-order output; its environment does not expose that setting.
	const mode = env.PI_BIDI === "off" ? "off" : env.PI_BIDI === "on" ? "software" : native ? "native" : "software";
	return { terminal, mode };
}
