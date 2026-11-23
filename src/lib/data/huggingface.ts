/** `organization/model-name`, as Hugging Face names its models. */
const HUGGING_FACE_MODEL = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;

export function isHuggingFaceModel(value: string): boolean {
	return HUGGING_FACE_MODEL.test(value.trim());
}
