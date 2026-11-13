/**
 * Splits an ID for a pill that is shortened in the middle. Task IDs share long beginnings and
 * differ at the end (`…-authorship-verification-panclef-2025` / `…-2026`), so the end must stay
 * readable: `head` may be cut with "…", `tail` is always shown.
 *
 * The tail is cut at a hyphen, so it holds whole words (`-panclef-2026`), at most `maxTail`
 * characters. Short IDs are not split.
 */
export function splitForPill(id: string, maxTail = 14): { head: string; tail: string } {
	if (id.length <= maxTail * 2) return { head: id, tail: '' };
	let cut = -1;
	for (let index = id.length - maxTail; index < id.length - 1; index++) {
		if (id[index] === '-') {
			cut = index;
			break;
		}
	}
	// No hyphen near the end: keep a fixed number of characters.
	if (cut < 0) cut = id.length - Math.ceil(maxTail / 2);
	return { head: id.slice(0, cut), tail: id.slice(cut) };
}
