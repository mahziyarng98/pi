// Arabic joining without ligatures or changes to the terminal cell grid.
import { arabicForms, joiningRanges } from "./arabic-data.ts";

/** Shape logical Arabic text with one presentation form per input letter. */
export function shapeArabic(text: string): string {
	const chars = [...text];
	const types = chars.map((char) => joiningType(char.codePointAt(0)!));
	const nextTypes = new Uint8Array(chars.length);
	let next = 0;
	for (let i = chars.length - 1; i >= 0; i--) {
		nextTypes[i] = next;
		if (types[i] !== 4) next = types[i];
	}
	let previous = 0;
	for (let i = 0; i < chars.length; i++) {
		const type = types[i];
		if (type === 4) continue;
		const forms = arabicForms[chars[i].codePointAt(0)!];
		if (forms) {
			const joinsPrevious = (previous & 2) !== 0 && (type & 1) !== 0;
			const joinsNext = (type & 2) !== 0 && (nextTypes[i] & 1) !== 0;
			const form = forms[Number(joinsPrevious) + 2 * Number(joinsNext)] || forms[0];
			if (form) chars[i] = String.fromCodePoint(form);
		}
		previous = type;
	}
	return chars.join("");
}

function joiningType(code: number): number {
	let low = 0;
	let high = joiningRanges.length - 1;
	while (low <= high) {
		const mid = (low + high) >>> 1;
		const [start, end, type] = joiningRanges[mid];
		if (code < start) high = mid - 1;
		else if (code > end) low = mid + 1;
		else return type;
	}
	return 0;
}
