import { readFileSync } from 'node:fs';

const sql = readFileSync(new URL('../../prisma/seeds/event-categories.sql', import.meta.url), 'utf8');
export const originalEventCategoryNames = Object.freeze(
    Array.from(sql.matchAll(/\('([^']+)', NULL\)/g), ([, name]) => name),
);

if (originalEventCategoryNames.length !== 16 || new Set(originalEventCategoryNames).size !== 16) {
    throw new Error('Original EventHub event categories are incomplete');
}

const originalNames = new Set(originalEventCategoryNames);

export function eventCategoriesForDiscovery(categories) {
    const canonical = categories.filter(category => originalNames.has(category.name));
    return canonical.length === originalNames.size ? canonical : categories;
}
