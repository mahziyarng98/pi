// Internal, zero-cell paragraph metadata. The visible string remains logical Unicode.
export const BIDI_START = "\x1b_pi:b:";
export const BIDI_END = "\x1b_pi:/b\x07";

export interface BidiLineData {
	base: number;
	levels: Uint8Array;
	shaped: string;
}

/** Encode resolved line metadata using the same APC convention as Pi's cursor marker. */
export function bidiMarker(data: BidiLineData): string {
	return `${BIDI_START}${data.base}:${Buffer.from(data.levels).toString("base64")}:${Buffer.from(data.shaped).toString("base64")}\x07`;
}

/** Read a marker at the rendered-string boundary; ignore malformed external APC input. */
export function readBidiMarker(code: string): BidiLineData | undefined {
	const match = /^\x1b_pi:b:([01]):([A-Za-z0-9+/=]*):([A-Za-z0-9+/=]*)\x07$/.exec(code);
	if (!match) return undefined;
	const levels = Buffer.from(match[2], "base64");
	const shaped = Buffer.from(match[3], "base64").toString();
	if (shaped.length !== levels.length || levels.some((level) => level > 126)) return undefined;
	return { base: Number(match[1]), levels, shaped };
}
