/** Copies text to the clipboard and tells for a moment that it worked. */
export class CopyFeedback {
	copied = $state(false);
	#timer: ReturnType<typeof setTimeout> | undefined;

	async copy(text: string) {
		try {
			await navigator.clipboard.writeText(text);
		} catch {
			return; // No permission or no clipboard: nothing to confirm.
		}
		this.copied = true;
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => (this.copied = false), 2000);
	}

	/** Stops the pending reset, for when the owner is destroyed. */
	dispose() {
		clearTimeout(this.#timer);
	}
}
