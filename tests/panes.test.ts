import { describe, expect, it } from "vitest";
import { showsOnePane } from "../src/ui/navigator/panes";

describe("showsOnePane", () => {
	it("is one pane on a phone, below 520px, or with the list pane collapsed", () => {
		expect(showsOnePane(800, false, true)).toBe(true);
		expect(showsOnePane(519, false, false)).toBe(true);
		expect(showsOnePane(800, true, false)).toBe(true);
	});

	it("is two panes when wide and not collapsed", () => {
		expect(showsOnePane(520, false, false)).toBe(false);
	});
});
