import { describe, expect, it, vi } from "vitest";

// jsdom's window by hand: the jsdom environment can't resolve a mocked "obsidian".
const { dom } = await vi.hoisted(async () => ({ dom: new (await import("jsdom")).JSDOM("") }));
const { document, window } = dom.window;
const menus: { titles: string[]; click: (title: string) => void }[] = [];
vi.mock("obsidian", () => ({
	ItemView: class {},
	Keymap: {},
	Menu: class {
		entries: { title: string; click: () => void }[] = [];
		constructor() {
			menus.push({ titles: [], click: (title) => this.entries.find((entry) => entry.title === title)?.click() });
		}
		addItem(build: (item: unknown) => void): this {
			const entry: { title: string; click: () => void } = { title: "", click: () => undefined };
			const item = {
				setTitle: (title: string) => ((entry.title = title), item),
				setIcon: () => item,
				onClick: (click: () => void) => ((entry.click = click), item),
			};
			build(item);
			this.entries.push(entry);
			menus[menus.length - 1]?.titles.push(entry.title);
			return this;
		}
		showAtMouseEvent(): void {}
	},
	Modal: class {},
	SuggestModal: class {},
	Notice: class {},
	Platform: { isMobile: false },
	TFile: class {},
	debounce: (fn: unknown) => fn,
	setIcon: () => undefined,
}));
type Options = { cls?: string; text?: string };
const createEl = function (this: HTMLElement, tag: string, options: Options = {}) {
	const el = this.ownerDocument.createElement(tag);
	if (options.cls) el.className = options.cls;
	if (options.text) el.textContent = options.text;
	this.appendChild(el);
	return el;
};
Object.assign(window.HTMLElement.prototype, {
	createDiv(this: HTMLElement, options?: Options) {
		return createEl.call(this, "div", options);
	},
	createSpan(this: HTMLElement, options?: Options) {
		return createEl.call(this, "span", options);
	},
	addClass(this: HTMLElement, name: string) {
		this.classList.add(name);
	},
});

const { NavigatorView } = await import("../src/ui/navigator/NavigatorView");

type Domain = { kind: string; path?: string };
type View = {
	backgroundMenu(event: MouseEvent, context: object, kinds: string[]): void;
	listNewKinds(): string[];
	headerMenu(el: HTMLElement, kind: "project" | "area", path: string): void;
	navRow(parent: HTMLElement, item: object, active: boolean, icon: boolean): HTMLElement;
};

function setup(kind: "tasks" | "agenda", domain: Domain) {
	const newTask = vi.fn();
	const view = Object.assign(Object.create(NavigatorView.prototype) as object, {
		kind,
		domain,
		query: "",
		agenda: { selection: { kind: "day", date: "d" } },
		deps: { newTask },
		expanded: new Set(),
	}) as unknown as View;
	return { view, newTask };
}

function rightClick(el: HTMLElement): void {
	menus.length = 0;
	el.dispatchEvent(new window.Event("contextmenu", { cancelable: true, bubbles: true }));
}

const titles = () => menus.map((menu) => menu.titles);

describe("the list pane's background menu", () => {
	it.each([
		["tasks", { kind: "loose" }, ["area", "project", "task"]],
		["tasks", { kind: "tag", path: "home" }, ["area", "project", "task"]],
		["tasks", { kind: "area", path: "a.md" }, ["project", "task"]],
		["tasks", { kind: "project", path: "p.md" }, ["task"]],
		["agenda", { kind: "agenda" }, ["task"]],
	] as const)("in %s on %j offers %j", (kind, domain, expected) => {
		expect(setup(kind, domain).view.listNewKinds()).toEqual(expected);
	});

	it("shows New area, New project and New task, making each from the context", () => {
		const { view, newTask } = setup("tasks", { kind: "loose" });
		const pane = document.createElement("div");
		const context = { domain: { kind: "area", path: "a.md" }, selection: { kind: "day", date: "d" } };
		pane.addEventListener("contextmenu", (event) => view.backgroundMenu(event as MouseEvent, context, ["area", "project", "task"]));
		rightClick(pane);
		expect(titles()).toEqual([["New area", "New project", "New task"]]);
		menus[0]?.click("New project");
		menus[0]?.click("New task");
		expect(newTask).toHaveBeenNthCalledWith(1, { ...context, kind: "project" });
		expect(newTask).toHaveBeenNthCalledWith(2, context);
	});

	it("stays closed for a right-click a row already took", () => {
		const { view } = setup("tasks", { kind: "loose" });
		const pane = document.createElement("div");
		const row = pane.appendChild(document.createElement("div"));
		row.addEventListener("contextmenu", (event) => event.preventDefault());
		pane.addEventListener("contextmenu", (event) => view.backgroundMenu(event as MouseEvent, {}, ["task"]));
		rightClick(row);
		expect(menus).toEqual([]);
	});

	it("leaves a text field's own menu", () => {
		const { view } = setup("tasks", { kind: "loose" });
		const pane = document.createElement("div");
		const field = pane.appendChild(document.createElement("input"));
		pane.addEventListener("contextmenu", (event) => view.backgroundMenu(event as MouseEvent, {}, ["task"]));
		rightClick(field);
		expect(menus).toEqual([]);
	});
});

describe("the Loose row's menu", () => {
	it("offers New task only, and the pane's menu stays closed", () => {
		const { view, newTask } = setup("tasks", { kind: "loose" });
		const pane = document.createElement("div");
		pane.addEventListener("contextmenu", (event) => view.backgroundMenu(event as MouseEvent, {}, ["area", "project", "task"]));
		const item = { id: "loose", domain: { kind: "loose" }, label: "Loose", icon: { type: "icon", name: "inbox" }, count: null, depth: 0, gap: false, strong: false, expanded: null };
		const outer = view.navRow(pane, item, false, false);
		rightClick(outer.firstElementChild as HTMLElement);
		expect(titles()).toEqual([["New task"]]);
		menus[0]?.click("New task");
		expect(newTask).toHaveBeenCalledWith({ domain: { kind: "loose" }, selection: { kind: "day", date: "d" } });
	});
});

describe("an Agenda group header's menu", () => {
	it("offers New task in its project or area", () => {
		const { view, newTask } = setup("agenda", { kind: "agenda" });
		const el = document.createElement("div");
		view.headerMenu(el, "project", "Ta Da/projects/Home.md");
		rightClick(el);
		expect(titles()).toEqual([["New task"]]);
		menus[0]?.click("New task");
		expect(newTask).toHaveBeenCalledWith({ domain: { kind: "project", path: "Ta Da/projects/Home.md" }, selection: { kind: "day", date: "d" } });
	});

	it("is Agenda only", () => {
		const el = document.createElement("div");
		setup("tasks", { kind: "loose" }).view.headerMenu(el, "area", "Ta Da/areas/Personal.md");
		rightClick(el);
		expect(menus).toEqual([]);
	});
});
