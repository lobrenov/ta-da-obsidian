import { describe, expect, it, vi } from "vitest";
import { VaultIndex } from "../src/core/index/vaultIndex";
import { Trash } from "../src/TaDaTrash";

vi.mock("obsidian", () => ({
	ItemView: class {
		async setState(): Promise<void> {}
	},
	Keymap: {},
	Menu: class {},
	Modal: class {},
	SuggestModal: class {},
	Notice: class {},
	Platform: { isMobile: false },
	TFile: class {},
	debounce: (fn: unknown) => fn,
	setIcon: () => undefined,
}));
const observers: (() => void)[] = [];
vi.stubGlobal("window", globalThis);
vi.stubGlobal("requestAnimationFrame", (callback: () => void) => setTimeout(callback, 1));
vi.stubGlobal("cancelAnimationFrame", (frame: number) => clearTimeout(frame));
vi.stubGlobal(
	"ResizeObserver",
	class {
		constructor(callback: () => void) {
			observers.push(callback);
		}
		observe(): void {}
		disconnect(): void {}
	},
);

const { NavigatorView } = await import("../src/ui/navigator/NavigatorView");

const frame = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 5));

/** A trash adapter holding one trashed task, counting its listings. */
function trashAdapter(): { adapter: never; lists: () => number } {
	let lists = 0;
	const adapter = {
		list: async (folder: string) => {
			lists++;
			return folder === ".trash" ? { files: [".trash/Old.md"], folders: [] } : { files: [], folders: [] };
		},
		read: async () => "---\ntype: task\n---\n",
	};
	return { adapter: adapter as never, lists: () => lists };
}

type TestView = {
	onOpen(): Promise<void>;
	onClose(): Promise<void>;
	setState(state: unknown, result: unknown): Promise<void>;
	refresh: ReturnType<typeof vi.fn>;
	requestRefresh(): void;
	trashCount(): number;
};

/** A Tasks view as Obsidian opens it, with `refresh` counted and the index and trash shared through `deps`. */
function makeView(deps: { trash: Trash; changed: Set<() => void> }, shown: { value: boolean }): TestView {
	const cleanups: (() => void)[] = [];
	const view = Object.assign(Object.create(NavigatorView.prototype) as object, {
		kind: "tasks",
		domain: { kind: "loose" },
		showingList: false,
		frame: null,
		dirty: false,
		scheduleTrash: Object.assign(() => undefined, { cancel: () => undefined }),
		opened: false,
		closed: false,
		containerEl: { isShown: () => shown.value },
		contentEl: { clientWidth: 800 },
		app: { workspace: { on: () => ({}), getActiveFile: () => null } },
		deps: {
			taDaIndex: {
				index: new VaultIndex(),
				ready: Promise.resolve(),
				onChange: (listener: () => void) => {
					deps.changed.add(listener);
					return () => deps.changed.delete(listener);
				},
				onDeleted: () => () => undefined,
			},
			settings: { onChange: () => () => undefined },
			trash: deps.trash,
		},
		build: () => undefined,
		applyCollapse: () => undefined,
		register: (cleanup: () => void) => cleanups.push(cleanup),
		registerEvent: () => undefined,
		registerInterval: () => undefined,
		refresh: vi.fn(),
		trashCount(this: { deps: { trash: Trash } }) {
			return this.deps.trash.items.length;
		},
	}) as unknown as TestView;
	const close = view.onClose.bind(view);
	view.onClose = async () => {
		cleanups.forEach((cleanup) => cleanup());
		await close();
	};
	return view;
}

describe("a Tasks view's redraws", () => {
	it("draws once for an open, a restored state and an index change in the same frame", async () => {
		const deps = { trash: new Trash(trashAdapter().adapter), changed: new Set<() => void>() };
		const view = makeView(deps, { value: true });
		await view.onOpen();
		await view.setState({ domain: { kind: "loose" } }, {});
		for (const listener of deps.changed) listener();
		await frame();
		expect(view.refresh).toHaveBeenCalledTimes(1);
	});

	it("doesn't draw while hidden, and draws once when shown", async () => {
		const deps = { trash: new Trash(trashAdapter().adapter), changed: new Set<() => void>() };
		const shown = { value: false };
		observers.length = 0;
		const view = makeView(deps, shown);
		await view.onOpen();
		for (const listener of deps.changed) listener();
		await frame();
		for (const listener of deps.changed) listener();
		await frame();
		expect(view.refresh).not.toHaveBeenCalled();

		shown.value = true;
		observers.forEach((resized) => resized());
		await frame();
		expect(view.refresh).toHaveBeenCalledTimes(1);
	});
});

describe("Trash", () => {
	it("is read once for the Tasks views opened after it, and again once a delete marks it stale", async () => {
		const { adapter, lists } = trashAdapter();
		const deps = { trash: new Trash(adapter), changed: new Set<() => void>() };
		const first = makeView(deps, { value: true });
		await first.onOpen();
		await deps.trash.read();
		expect(first.trashCount()).toBe(1);
		await first.onClose();
		await makeView(deps, { value: true }).onOpen();
		await deps.trash.read();
		expect(lists()).toBe(1);

		deps.trash.stale = true;
		await Promise.all([deps.trash.read(), deps.trash.read()]);
		expect(lists()).toBe(2);
	});

	it("reads again after a read that was running when it went stale", async () => {
		const { adapter, lists } = trashAdapter();
		const trash = new Trash(adapter);
		const running = trash.read();
		trash.stale = true;
		await Promise.all([running, trash.read()]);
		expect(lists()).toBe(2);
		expect(trash.stale).toBe(false);
	});

	it("tells listeners when a read ends", async () => {
		const trash = new Trash(trashAdapter().adapter);
		const listener = vi.fn();
		trash.onChange(listener);
		await trash.read();
		await trash.read();
		expect(listener).toHaveBeenCalledTimes(1);
	});
});
