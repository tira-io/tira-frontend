/** Whether a URL points to a ZIP file; Zenodo download URLs end with `?download=1`. */
export function isZipUrl(url: string): boolean {
	return /\.zip(?:$|[?#])/i.test(url.trim());
}
