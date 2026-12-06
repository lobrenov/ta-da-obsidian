import { type DayOrder, parseDatePhrase } from "../../core/writing/datePhrase";
import { parseWeekPhrase } from "../../core/writing/weekPhrase";
import type { LocalDate } from "../../core/model/localDate";
import type { AgendaSelection } from "./agenda";
import { wideWeekdayDayMonth } from "./dates";

/** How a typed date reads: the numeric order, and the first weekday as Calendar numbers (1 = Sunday). */
export interface DateReading {
	order: DayOrder;
	firstWeekday: number;
}

/** The day or week a search query names: a week only while week notes are on, then a day. */
export function matchDate(query: string, today: LocalDate, weekNotes: boolean, reading: DateReading): AgendaSelection | null {
	const week = weekNotes ? parseWeekPhrase(query, today) : null;
	if (week) return { kind: "week", week };
	const date = parseDatePhrase(query, today, reading.order, reading.firstWeekday);
	return date ? { kind: "day", date } : null;
}

/** `Thursday 1 Oct`, or `Week 50`, with the year when it isn't `today`'s. */
export function selectionTitle(selection: AgendaSelection, today: LocalDate): string {
	if (selection.kind === "day") {
		const text = wideWeekdayDayMonth(selection.date);
		return selection.date.year === today.year ? text : `${text} ${selection.date.year}`;
	}
	const text = `Week ${selection.week.week}`;
	return selection.week.year === today.year ? text : `${text} ${selection.week.year}`;
}
