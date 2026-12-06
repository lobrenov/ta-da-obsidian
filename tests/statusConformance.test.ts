import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { VaultIndex } from "../src/core/index/vaultIndex";
import type { Status } from "../src/core/model/status";
import { type ClosedStatus, planAnswer, planStatus, planToggle, type StatusChange, type StatusPlan } from "../src/core/writing/statusRules";
import { loadFixtureIndex } from "./fixtureVault";
import { taDaRepo } from "./taDaRepo";

type PlanJson =
	| { ask: { project: string; status: Status; tasks: string[] } }
	| { changes: StatusChange[]; unlog: { paths: string[]; doing: string[] } | null };
interface StatusExport {
	plans: { vault: string; path: string; status?: Status; toggle?: true; plan: PlanJson }[];
	answers: { vault: string; project: string; status: ClosedStatus; tasksAs: ClosedStatus; changes: StatusChange[] }[];
}

const fixture = JSON.parse(
	readFileSync(resolve(taDaRepo, "Packages/TaDaCore/Tests/TaDaCoreTests/Fixtures/Conformance/status.json"), "utf8"),
) as StatusExport;

const indexes = new Map<string, VaultIndex>();
const indexFor = (vault: string): VaultIndex => {
	const index = indexes.get(vault) ?? loadFixtureIndex(vault);
	indexes.set(vault, index);
	return index;
};

/** The plan in the export's shape: paths for items, `unlog` always present. */
function asJson(plan: StatusPlan): PlanJson {
	if ("ask" in plan) return { ask: { project: plan.ask.project.path, status: plan.ask.status, tasks: plan.ask.tasks.map((task) => task.path) } };
	return { changes: plan.changes, unlog: plan.unlog ?? null };
}

describe("status rules: conformance with TaDaCore", () => {
	it("plans every status and toggle as TaDaCore does", () => {
		expect(fixture.plans.length).toBeGreaterThan(0);
		for (const { vault, path, status, plan } of fixture.plans) {
			const index = indexFor(vault);
			const item = index.get(path);
			expect(item, `${vault}: ${path}`).toBeDefined();
			if (!item) continue;
			const actual = status ? planStatus(index, item, status) : planToggle(index, item);
			expect(asJson(actual), `${vault}: ${path} ${status ?? "toggle"}`).toEqual(plan);
		}
	});

	it("answers each question as TaDaCore does", () => {
		expect(fixture.answers.length).toBeGreaterThan(0);
		for (const { vault, project, status, tasksAs, changes } of fixture.answers) {
			const index = indexFor(vault);
			const plan = planStatus(index, index.get(project)!, status);
			if (!("ask" in plan)) throw new Error(`${vault}: ${project} doesn't ask`);
			expect(planAnswer(index, plan.ask, tasksAs), `${vault}: ${project} ${tasksAs}`).toEqual(changes);
		}
	});
});
