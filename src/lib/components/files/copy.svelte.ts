/** How long `copied` stays true after copying. */
const FEEDBACK_MS = 2000;

/** Copies text to the clipboard and tells for a moment that it worked. */
export class CopyFeedback {
	copied = $state(false);
	#timer: ReturnType<typeof setTimeout> | undefined;

	/**
	 * Copies `text`. A function is called by the click and its result copied, for content that is
	 * only fetched then, like a token. Nothing is copied if it resolves to `undefined` or rejects.
	 */
	async copy(text: string | (() => Promise<string | undefined>)) {
		try {
			if (typeof text === 'string') await navigator.clipboard.writeText(text);
			else await writeWhenLoaded(text());
		} catch {
			return; // No permission, no clipboard or nothing to copy: nothing to confirm.
		}
		this.copied = true;
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => (this.copied = false), FEEDBACK_MS);
	}

	/** Stops the pending reset, for when the owner is destroyed. */
	dispose() {
		clearTimeout(this.#timer);
	}
}

/**
 * Safari only lets a click write to the clipboard if it does so right away, so where possible the
 * clipboard gets an item whose content is still loading.
 */
async function writeWhenLoaded(pending: Promise<string | undefined>): Promise<void> {
	const text = pending.then((value) => {
		if (value === undefined) throw new Error('Nothing to copy');
		return value;
	});
	if (typeof ClipboardItem === 'undefined') {
		await navigator.clipboard.writeText(await text);
		return;
	}
	const blob = text.then((value) => new Blob([value], { type: 'text/plain' }));
	await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
}
