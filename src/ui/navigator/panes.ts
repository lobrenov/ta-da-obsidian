/** Below this width the navigator shows one pane at a time. */
export const narrowBelow = 520;

/** Whether the navigator shows one pane at a time: on a phone, when narrow, or with the list pane collapsed. */
export function showsOnePane(width: number, collapsed: boolean, phone: boolean): boolean {
	return phone || collapsed || width < narrowBelow;
}
