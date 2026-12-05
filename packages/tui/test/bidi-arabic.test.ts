import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { shapeArabic } from "../src/bidi/arabic.ts";
import { visibleWidth } from "../src/utils.ts";

describe("width-preserving Arabic joining", () => {
	const fixtures = [
		["سلام", "\ufeb3\ufee0\ufe8e\ufee1"],
		["پژگکی", "\ufb58\ufb8b\ufb94\ufb91\ufbfd"],
		["لا", "\ufedf\ufe8e"],
		["می\u200cروم", "\ufee3\ufbfd\u200c\ufead\ufeed\ufee1"],
		["بَت", "\ufe91َ\ufe96"],
		["ب\u200dت", "\ufe91\u200d\ufe96"],
		["بــت", "\ufe91ــ\ufe96"],
		["abc שלום 👩🏽‍💻", "abc שלום 👩🏽‍💻"],
	];
	for (const [logical, shaped] of fixtures) {
		it(`joins ${logical} without changing cells or code units`, () => {
			assert.equal(shapeArabic(logical), shaped);
			assert.equal(shapeArabic(logical).length, logical.length);
			assert.equal(visibleWidth(shapeArabic(logical)), visibleWidth(logical));
		});
	}
});
