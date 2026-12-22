import { expect, it } from 'vitest';
import { firstSection } from './sections.ts';

it('opens the first section of something the task accepts', () => {
	expect(firstSection(['code', 'docker', 'runs', 'models'])).toBe('/tasks/[id]/submissions');
	expect(firstSection(['code', 'runs'])).toBe('/tasks/[id]/submissions/code');
	expect(firstSection(['runs'])).toBe('/tasks/[id]/submissions/uploads');
	expect(firstSection(['models'])).toBe('/tasks/[id]/submissions');
});
