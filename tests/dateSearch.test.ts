import { describe, expect, it } from "vitest";
import { defaultDailyNoteNames } from "../src/core/index/dailyNotes";
import { VaultIndex } from "../src/core/index/vaultIndex";
import { LocalDate } from "../src/core/model/localDate";
import { matchDate, selectionTitle } from "../src/ui/navigator/dateSearch";
import { context, describeList, list } from "./navigatorSupport";
import { makeItem } from "./support";

const date = (text: string): LocalDate => LocalDate.parse(text) as LocalDate;
const today = date("2026-10-02");
const reading = { order: "dayMonth", firstWeekday: 2 } as const;
const text = (query: string, weekNotes = true): string | null => {
	const found = matchDate(query, today, weekNotes, reading);
	return found ? (found.kind === "day" ? `day ${found.date}` : `week ${found.week}`) : null;
};

describe("matchDate", () => {
	it("reads a week first while week notes are on, else a day", () => {
		expect(text("next week")).toBe("week 2026-W41");
		expect(text("w50")).toBe("week 2026-W50");
		expect(text("fri")).toBe("day 2026-10-02");
		expect(text("25/12")).toBe("day 2026-12-25");
		expect(text("zzz")).toBeNull();
	});

	it("skips weeks with week notes off", () => {
		expect(text("w50", false)).toBeNull();
		expect(text("next week", false)).toBe("day 2026-10-05");
	});

	it("titles a day or week, with the year when it isn't this one", () => {
		expect(selectionTitle({ kind: "day", date: today }, today)).toBe("Friday 2 Oct");
		expect(selectionTitle({ kind: "day", date: date("2027-01-04") }, today)).toBe("Monday 4 Jan 2027");
		expect(selectionTitle({ kind: "week", week: today.isoWeek }, today)).toBe("Week 40");
		expect(selectionTitle({ kind: "week", week: date("2027-01-11").isoWeek }, today)).toBe("Week 2 2027");
	});
});

describe("search date row", () => {
	const index = new VaultIndex([
		makeItem("Ta Da/tasks/Water the garden.md", "type: task\nstatus: Not Started"),
	]);

	it("comes first, marked new when the note doesn't exist", () => {
		expect(describeList(list({ kind: "search", query: "next week" }, context(index, today)))[1]).toBe("    dateMatch | Week 41 | Week note | new");
	});

	it("points at the existing note, and sits above matching tasks", () => {
		const ctx = context(new VaultIndex([makeItem("Ta Da/tasks/Fri party.md", "type: task\nstatus: Not Started"), makeItem("Daily notes/2026-10-02.md", "")]), today);
		const model = list({ kind: "search", query: "fri" }, ctx);
		const lines = describeList(model);
		expect(lines[1]).toMatch(/^ {4}dateMatch \| Friday 2 Oct \| Daily note/);
		expect(lines).toHaveLength(3);
	});

	it("is absent when the query names no date, or week notes are off for a week", () => {
		expect(describeList(list({ kind: "search", query: "garden" }, context(index, today)))).toEqual(["# -", "    Water the garden | [Not Started]"]);
		const off = context(index, today, { notes: { names: defaultDailyNoteNames, weekNotes: false } });
		expect(list({ kind: "search", query: "w50" }, off).empty).toBe("No results");
	});
});
