/** Space kept between an open popover and the edges of the window, in px. */
export const WINDOW_MARGIN_PX = 8;

/**
 * Where to open a `position: fixed` popover: `gapPx` below `anchor` and aligned with its right
 * edge, but inside the window. Pass the open `panel` to keep its left edge inside the window too.
 */
export function belowRightEdge(
	anchor: Element,
	{ panel, gapPx = 4 }: { panel?: HTMLElement; gapPx?: number } = {}
): { top: number; right: number } {
	const rect = anchor.getBoundingClientRect();
	const maxRight = window.innerWidth - (panel?.offsetWidth ?? 0) - WINDOW_MARGIN_PX;
	return {
		top: rect.bottom + gapPx,
		right: Math.max(WINDOW_MARGIN_PX, Math.min(window.innerWidth - rect.right, maxRight))
	};
}

/** Like `belowRightEdge`, but aligned with the left edge of `anchor`, for triggers on the left. */
export function belowLeftEdge(
	anchor: Element,
	{ panel, gapPx = 4 }: { panel?: HTMLElement; gapPx?: number } = {}
): { top: number; left: number } {
	const rect = anchor.getBoundingClientRect();
	const maxLeft = window.innerWidth - (panel?.offsetWidth ?? 0) - WINDOW_MARGIN_PX;
	return {
		top: rect.bottom + gapPx,
		left: Math.max(WINDOW_MARGIN_PX, Math.min(rect.left, maxLeft))
	};
}
