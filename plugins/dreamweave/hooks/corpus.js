import { warn } from './host.js';
import { listTopics } from './memories.js';
import { stem } from './stem.js';
import { stopwords } from './stopwords.js';

// --- [VALUES] --------------------------------------------------------------------------

const weights = { stem: 3, description: 2, body: 1 };
const saturation = 1.2;
const lengthShare = 0.75;
const minScore = 1.2;
const windowGroups = 16;
const strideGroups = 4;
const smallCorpus = 8;
const maxChars = 65_536;
const maxFiles = 2000;
const maxDescription = 150;

const group = /[CFGcfg](?:\+\+|#)|[\p{L}\p{N}]+(?:['\-.\/:_][\p{L}\p{N}]+)*/gv;
const connector = /[\-\/:_]|(?<!\p{N})\.|\.(?!\p{N})/v;
const camel = /(?<=\p{Ll})(?=\p{Lu})|(?<=\p{Lu})(?=\p{Lu}\p{Ll}{2})/v;
const significant = /\p{L}|\p{N}\.\p{N}/v;
const frontmatter = /^\u{FEFF}?---\r?\n(?<yaml>[\s\S]*?)\r?\n---[\t ]*(?:\r?\n|$)/v;
const described = /^description:[\t ]*(?:"(?<double>(?:[^"\\]|\\[\s\S])*)"|'(?<single>(?:[^']|'')*)'|(?:[>\|][^\n]*\n)?(?<plain>[^\n]*(?:\n[\t ]+[^\n]*)*))/mv;

const held = { corpus: undefined };

// --- [OPERATIONS] ----------------------------------------------------------------------

// --- [TERMS]

const normalized = (word) => (/^[a-z]+$/v.test(word) ? stem(word) : word);

const isTerm = (word) => word.length >= 2 && significant.test(word);

const partsOf = (segment, whole) => {
    const split = segment.replaceAll("'", '').split(camel);
    const parts = split
        .values()
        .map((part) => part.toLowerCase())
        .filter((part) => isTerm(part) && !stopwords.has(part))
        .map(normalized)
        .filter((part) => part.length >= 2 && part !== whole);
    return split.length === 1 ? [] : [...new Set(parts)];
};

const segmentsOf = (text) => {
    const raw = text.split(connector);
    return raw.flatMap((segment) => {
        const lower = segment.toLowerCase();
        const clean = lower.replaceAll("'", '');
        const isKept = isTerm(clean) && !(raw.length === 1 && stopwords.has(lower));
        const whole = isKept ? normalized(clean) : '';
        return whole.length < 2 ? [] : [{ whole, parts: partsOf(segment, whole) }];
    });
};

const groupsOf = (text) =>
    text
        .normalize('NFKD')
        .replaceAll(/\p{M}/gv, '')
        .replaceAll('’', "'")
        .matchAll(group)
        .map(([match]) => segmentsOf(match))
        .filter(({ length }) => length > 0)
        .toArray();

const termsOf = (segments) => segments.values().flatMap(({ whole, parts }) => [whole, ...parts]);

// --- [DOCUMENTS]

const describe = (yaml, body) => {
    const { double, single, plain } = described.exec(yaml)?.groups ?? {};
    const written = double?.replaceAll(/\\(["\\\/])/gv, '$1') ?? single?.replaceAll("''", "'") ?? plain?.replaceAll(/[\t ]#.*$/gmv, '');
    const text = written?.trim() || (/^#[\t ]+(?<heading>\S.*)$/mv.exec(body)?.groups.heading ?? '');
    return text.trim().replaceAll(/\s+/gv, ' ').slice(0, maxDescription).trimEnd();
};

async function readDocument($, file) {
    const raw = await $.fs.read(file.path);
    const text = raw.includes('\0') ? '' : raw.slice(0, maxChars);
    const head = frontmatter.exec(text);
    const body = text.slice(head?.[0].length ?? 0);
    const description = describe(head?.groups.yaml ?? '', body);
    const fields = Object.entries({ stem: file.stem, description, body }).map(([field, value]) => [field, groupsOf(value).flat()]);
    const frequencies = new Map();
    fields.forEach(([field, segments]) =>
        termsOf(segments).forEach((term) => {
            frequencies.getOrInsertComputed(term, () => ({ stem: 0, description: 0, body: 0 }))[field] += 1;
        }),
    );
    return { file, description, frequencies, lengths: Object.fromEntries(fields.map(([field, { length }]) => [field, length])) };
}

const buildCorpus = (folder, documents) => {
    const postings = new Map();
    documents.values().forEach(({ file, frequencies }) => frequencies.keys().forEach((term) => postings.getOrInsertComputed(term, () => new Set()).add(file.stem)));
    const average = Object.fromEntries(Object.keys(weights).map((field) => [field, Math.max(1, Math.sumPrecise(documents.values().map(({ lengths }) => lengths[field])) / Math.max(1, documents.size))]));
    return { folder, documents, postings, average };
};

async function loadCorpus($, folder) {
    const base = held.corpus?.folder === folder ? held.corpus : buildCorpus(folder, new Map());
    const files = (await listTopics($, folder))
        .filter(({ size }) => size <= maxChars)
        .toSorted((left, right) => right.mtimeMs - left.mtimeMs || (left.name < right.name ? -1 : 1))
        .slice(0, maxFiles);
    const isKnown = ({ stem: name, size, mtimeMs }) => {
        const known = base.documents.get(name)?.file;
        return known?.size === size && known.mtimeMs === mtimeMs;
    };
    const { true: known = [], false: changed = [] } = Object.groupBy(files, isKnown);
    const read = await Promise.all(changed.map((file) => readDocument($, file).catch(warn($, 'memory file unread'))));
    const documents = [...known.map(({ stem: name }) => base.documents.get(name)), ...read.filter(Boolean)];
    held.corpus = changed.length === 0 && known.length === base.documents.size ? base : buildCorpus(folder, new Map(documents.map((document) => [document.file.stem, document])));
    return held.corpus;
}

// --- [SCORES]

const scoreTerm = ({ documents, postings, average }, { frequencies, lengths }, term) => {
    const counts = frequencies.get(term);
    const rarity = documents.size <= 1 ? 1 : Math.log(documents.size / (postings.get(term)?.size ?? documents.size)) / Math.log(documents.size);
    const weighted = counts === undefined ? 0 : Math.sumPrecise(Object.entries(weights).map(([field, weight]) => (weight * counts[field]) / (1 - lengthShare + (lengthShare * lengths[field]) / average[field])));
    return { value: rarity * (weighted / (weighted + saturation)), isCurated: counts !== undefined && rarity >= 0.5 && counts.stem + counts.description > 0 };
};

const scoreGroup = (corpus, document, segments) => {
    const scores = segments.map(({ whole, parts }) => {
        const base = scoreTerm(corpus, document, whole);
        const children = parts.map((part) => scoreTerm(corpus, document, part));
        return { value: Math.max(base.value, Math.sumPrecise(children.map(({ value }) => value)) / Math.max(1, parts.length)), isCurated: base.isCurated || children.some(({ isCurated }) => isCurated) };
    });
    const value = Math.sumPrecise(scores.map((score) => score.value)) / segments.length;
    return { value, isCurated: value > 0 && scores.some(({ isCurated }) => isCurated) };
};

const windowHits = (corpus, groups) => {
    const { documents, postings } = corpus;
    const maxHolders = Math.floor(Math.sqrt(documents.size));
    const unique = new Map(groups.map((segments) => [[...new Set(segments.map(({ whole }) => whole))].toSorted().join(' '), segments])).values().toArray();
    const hits = unique.flatMap((segments) => [
        ...termsOf(segments)
            .map((term) => postings.get(term) ?? new Set())
            .filter(({ size }) => size <= maxHolders)
            .reduce((matched, holders) => matched.union(holders), new Set()),
    ]);
    const floor = Math.max(minScore, Math.sqrt(unique.length) / 2);
    return Map.groupBy(hits, (name) => name)
        .entries()
        .filter(([, { length }]) => length >= 2)
        .map(([name]) => {
            const { file, description, ...document } = documents.get(name);
            const scores = unique.map((segments) => scoreGroup(corpus, document, segments));
            return { file, description, score: Math.sumPrecise(scores.map(({ value }) => value)), curated: scores.filter(({ isCurated }) => isCurated).length };
        })
        .filter(({ score, curated }) => score >= floor && curated >= (documents.size <= smallCorpus ? 2 : 1));
};

const search = (corpus, query) => {
    const bounded = query.length <= maxChars ? query : `${query.slice(0, maxChars / 2)} ${query.slice(-maxChars / 2)}`;
    const groups = corpus.documents.size === 0 ? [] : groupsOf(bounded);
    const lastStart = Math.max(0, groups.length - windowGroups);
    const starts = Array.from({ length: Math.ceil(lastStart / strideGroups) + 1 }, (_, index) => Math.min(index * strideGroups, lastStart));
    const ranked = starts.flatMap((start) => windowHits(corpus, groups.slice(start, start + windowGroups)).toArray()).toSorted((left, right) => right.score - left.score || (left.file.stem < right.file.stem ? -1 : 1));
    return Map.groupBy(ranked, ({ file }) => file.stem)
        .values()
        .map(([best]) => best)
        .filter(({ score }) => score >= ranked[0].score / 2)
        .toArray();
};

async function searchMemories($, folder, query) {
    return search(await loadCorpus($, folder), query);
}

// --- [EXPORTS] -------------------------------------------------------------------------

export { searchMemories };
