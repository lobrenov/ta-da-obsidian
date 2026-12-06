import { ISOWeek, LocalDate } from "../model/localDate";

/**
 * Reads a typed week such as "this week", "next week", "last week", "w50", "week 50" or "2026-W50" as an ISO week. A
 * week number without a year is in today's ISO year. A week the year doesn't have gives null.
 */
export function parseWeekPhrase(text: string, today: LocalDate): ISOWeek | null {
	const phrase = text
		.toLowerCase()
		.split(/\s+/)
		.filter((word) => word !== "")
		.join(" ");
	const relative = /^(this|next|last) (?:week|wk)$/.exec(phrase);
	if (relative) return today.isoWeek.addingWeeks(relative[1] === "this" ? 0 : relative[1] === "next" ? 1 : -1);
	const numbered = /^(?:([0-9]{4}) ?-? ?)?(?:week|wk|w) ?([0-9]{1,2})$/.exec(phrase);
	if (!numbered) return null;
	const year = numbered[1] === undefined ? today.isoWeek.year : Number(numbered[1]);
	const week = Number(numbered[2]);
	const lastDay = LocalDate.of(year, 12, 28);
	if (!lastDay || week < 1 || week > lastDay.isoWeek.week) return null;
	return new ISOWeek(year, week);
}
