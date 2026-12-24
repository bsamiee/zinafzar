import { absent } from './host.js';
import { indexName, listTopics, recallStats } from './memories.js';

// --- [VALUES] --------------------------------------------------------------------------

const staleAge = Temporal.Duration.from({ hours: 60 * 24 });
const metadata = [/^[\t ]+node_type:/mv, /^[\t ]+modified:/mv, /^[\t ]+originSessionId:/mv];

// --- [OPERATIONS] ----------------------------------------------------------------------

const splitFrontmatter = (raw) => {
    const lines = raw.split(/\r?\n/v);
    const closing = lines[0] === '---' ? lines.slice(1, 30).indexOf('---') : -1;
    return closing === -1 ? { frontmatter: '', body: raw } : { frontmatter: lines.slice(1, closing + 1).join('\n'), body: lines.slice(closing + 2).join('\n') };
};

const sourcedPaths = (prose) => {
    const entries = [...prose.matchAll(/\(sourced:(?<entries>[^\n\)]+)\)/gv)].flatMap(({ groups }) => groups.entries.split(/[,;]/v));
    const paths = entries.map((entry) =>
        entry
            .trim()
            .replaceAll(/^`|`$/gv, '')
            .replace(/:L?\d+(?:-L?\d+)?$/v, ''),
    );
    return [...new Set(paths)].filter((path) => path.includes('/') && !/^(?:https?:\/\/|@|\/|\.\.\/)|[ *]/v.test(path));
};

async function deadPaths($, root, prose) {
    const paths = root === undefined ? [] : sourcedPaths(prose);
    const found = await Promise.all(paths.map((path) => $.fs.exists(`${root}/${path}`).catch(() => true)));
    return paths.filter((_, index) => !found[index]);
}

const staleDates = (prose, now) => [...prose.matchAll(/\(tried\s+(?<date>\d{4}-\d{2}-\d{2})\)/gv)].map(({ groups }) => groups.date).filter((date) => now - Date.parse(date) > staleAge.total('milliseconds'));

async function probeTopic($, { stem, path }, { stems, root, now }) {
    const raw = await $.fs.read(path);
    const bytes = new TextEncoder().encode(raw).byteLength;
    const { frontmatter, body } = splitFrontmatter(raw);
    const prose = body.replaceAll(/^```[^\n]*\n[\s\S]*?^```/gmv, '');
    const links = [...prose.matchAll(/\[\[(?<link>[^\n\[\]]+)\]\]/gv)].map(({ groups }) => groups.link);
    return {
        bytes,
        found: {
            'Oversized (>4096 B)': bytes > 4096 ? [`${stem} (${bytes} B)`] : [],
            'Broken/illegal wikilinks': links.filter((link) => !stems.has(link)).map((link) => `${stem}:[[${link}]]`),
            'Dead sourced paths': (await deadPaths($, root, prose)).map((target) => `${stem}:${target}`),
            'Missing harness metadata': metadata.every((pattern) => pattern.test(frontmatter)) ? [] : [stem],
            'Retired triggers key': /^triggers:/mv.test(frontmatter) ? [stem] : [],
            'Top-level type key': /^type:/mv.test(frontmatter) ? [stem] : [],
            'Stale (tried >60d)': staleDates(prose, now).map((date) => `${stem} (${date})`),
        },
    };
}

async function probeFolder($, folder, root) {
    const { files, index, recalls, now } = await Promise.allKeyed({ files: listTopics($, folder), index: $.fs.read(`${folder}/${indexName}`).catch(absent('')), recalls: recallStats($, folder), now: $.clock.now() });
    const stems = new Set(files.map(({ stem }) => stem));
    const topics = await Promise.all(files.map((file) => probeTopic($, file, { stems, root, now })));
    const text = index.trim();
    const unrecalled = recalls.total > 0 ? [...stems].filter((stem) => !recalls.counts[stem]) : [];
    const titles = Object.keys(topics[0]?.found ?? {});
    const findings = [...titles.map((title) => [title, topics.flatMap(({ found }) => found[title])]), ['Unrecalled stems (0 recalls)', unrecalled]];
    return {
        count: files.length,
        text: [
            `Corpus: ${files.length} topic files (${Math.sumPrecise(topics.map(({ bytes }) => bytes))} B), ${indexName} ${text === '' ? 0 : text.split('\n').length}/200 lines, ${text.length}/25000 UTF-16 chars`,
            ...findings.filter(([, found]) => found.length > 0).map(([title, found]) => `${title}: ${found.join(', ')}`),
        ].join('\n'),
    };
}

// --- [EXPORTS] -------------------------------------------------------------------------

export { probeFolder };
