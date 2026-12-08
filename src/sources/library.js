// Built-in, offline care library adapter.
import { LIBRARY } from './library-data.js';

const SOURCE = 'Built-in care library (RHS & extension guidance)';

function rhsLink(entry) {
  return `https://www.rhs.org.uk/search?query=${encodeURIComponent(entry.name.replace(/\s*\(.*\)/, ''))}`;
}

function score(entry, q) {
  const names = [entry.name, entry.scientificName, entry.id, ...entry.aliases].map((s) => s.toLowerCase());
  if (names.some((n) => n === q)) return 3;
  if (names.some((n) => n.startsWith(q))) return 2;
  if (names.some((n) => n.includes(q) || (q.length > 3 && q.includes(n)))) return 1;
  return 0;
}

export const library = {
  id: 'library',
  name: 'Built-in care library',
  kinds: ['care'],
  enabled: () => true,

  async searchCare(q) {
    const query = q.trim().toLowerCase();
    if (!query) return [];
    return LIBRARY.map((e) => ({ e, s: score(e, query) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 5)
      .map(({ e }) => ({
        source: 'library', id: e.id, name: e.name, scientificName: e.scientificName,
        summary: e.description, thumbnail: null,
      }));
  },

  async getCare(id) {
    const e = LIBRARY.find((x) => x.id === id);
    if (!e) return null;
    const { tasks, aliases, id: _id, name, scientificName, family, description, ...rest } = e;
    return {
      source: SOURCE,
      sourceUrl: rhsLink(e),
      id: e.id,
      name,
      scientificName,
      image: null,
      fields: {
        description,
        family,
        commonNames: [name, ...aliases.map((a) => a.charAt(0).toUpperCase() + a.slice(1))].join(', '),
        ...rest,
      },
      suggestedTasks: tasks,
    };
  },
};

export { LIBRARY };
