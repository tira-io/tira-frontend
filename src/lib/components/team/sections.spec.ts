import { expect, it } from 'vitest';
import { firstSection } from './sections.ts';

it('opens the first section of something the task accepts', () => {
	expect(firstSection(['code', 'docker', 'runs', 'models'])).toBe('/tasks/[id]/submissions/[team]');
	expect(firstSection(['code', 'runs'])).toBe('/tasks/[id]/submissions/[team]/code');
	expect(firstSection(['runs'])).toBe('/tasks/[id]/submissions/[team]/uploads');
	expect(firstSection(['models'])).toBe('/tasks/[id]/submissions/[team]');
});
