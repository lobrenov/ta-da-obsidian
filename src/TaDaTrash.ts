import type { DataAdapter } from "obsidian";
import { trashFolder } from "./core/storage/vault";
import { trashedItems, type TrashedItem } from "./core/storage/trash";

/** How many adapter calls run at once. */
export const maxParallelReads = 8;

/** A function that runs the tasks given to it, at most `limit` at a time. */
function limited(limit: number): <T>(task: () => Promise<T>) => Promise<T> {
	let running = 0;
	const waiting: (() => void)[] = [];
	return async (task) => {
		if (running >= limit) await new Promise<void>((resolve) => waiting.push(resolve));
		running++;
		try {
			return await task();
		} finally {
			running--;
			waiting.shift()?.();
		}
	};
}

/** The Ta Da files and notes in `.trash/`, which Obsidian's vault API hides, read through the adapter. */
export async function readTrash(adapter: DataAdapter): Promise<TrashedItem[]> {
	const files: { path: string; text: string }[] = [];
	const run = limited(maxParallelReads);
	const walk = async (folder: string): Promise<void> => {
		const listing = await run(() => adapter.list(folder)).catch(() => ({ files: [], folders: [] }));
		await Promise.all([
			...listing.files
				.filter((path) => path.toLowerCase().endsWith(".md") && !isHidden(path))
				.map(async (path) => {
					const text = await run(() => adapter.read(path)).catch(() => null);
					if (text !== null) files.push({ path, text });
				}),
			...listing.folders.filter((path) => !isHidden(path)).map(walk),
		]);
	};
	await walk(trashFolder);
	return trashedItems(files);
}

/** `.trash/`'s Ta Da files and notes, read once and shared by the views; a delete in the index marks them for reading again. */
export class Trash {
	items: TrashedItem[] = [];
	/** `.trash/` changed since it was last read. */
	stale = true;
	private reading: Promise<void> | null = null;
	private readonly listeners = new Set<() => void>();

	constructor(private readonly adapter: DataAdapter) {}

	/** Calls `listener` each time a read ends. Returns a function that stops listening. */
	onChange(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	/** Reads `.trash/` if it's stale, once however many ask; a read asked for during one follows it. */
	read(): Promise<void> {
		if (this.reading) return this.reading.then(() => this.read());
		if (!this.stale) return Promise.resolve();
		this.stale = false;
		this.reading = readTrash(this.adapter).then((items) => {
			this.items = items;
			this.reading = null;
			for (const listener of [...this.listeners]) listener();
		});
		return this.reading;
	}
}

/** A hidden file or folder below `.trash/`. */
function isHidden(path: string): boolean {
	return path.split("/").slice(1).some((part) => part.startsWith("."));
}
