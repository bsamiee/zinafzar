import { joined, notice, plain } from './activity.js';
import { absent, basename, dirname, readAutoMemory, realPath, updateStore, warn } from './host.js';

// --- [VALUES] --------------------------------------------------------------------------

const indexName = 'MEMORY.md';
const statuses = { added: 'new', modified: 'edited', deleted: 'removed' };
const messages = { Finding: ({ severity, path, line, message }) => `${severity}: ${path}:${line}: ${message}`, Refusal: ({ message }) => message };
const session = { ...unread() };
const lane = { tail: Promise.resolve() };

// --- [OPERATIONS] ----------------------------------------------------------------------

function unread() {
    return { root: undefined, snapshot: undefined, isAsked: false, isTouched: false, hasChanged: false, announced: new Set(), surfaced: unsurfaced() };
}

function unsurfaced() {
    return { turn: 0, loaded: new Map(), cued: new Map() };
}

// --- [FOLDER]

const isTopicName = (name) => !name.startsWith('.') && name.endsWith('.md') && name !== indexName;

async function locate($, configured) {
    const { context } = await $.session.usage({ breakdown: 'summary' });
    const loaded = context.breakdown?.memoryFiles.find(({ type, path }) => type === 'AutoMem' && basename(path) === indexName)?.path;
    const { transcriptPath } = await $.session.info();
    const root = (loaded && dirname(loaded)) ?? configured ?? (transcriptPath ? `${dirname(transcriptPath)}/memory` : undefined);
    return root === undefined ? undefined : realPath($, root);
}

async function readRoot($) {
    const { isEnabled, directory } = await readAutoMemory($);
    return isEnabled ? (session.root ??= await locate($, directory)) : undefined;
}

function resolveRoot($) {
    return readRoot($).catch(warn($, 'memory directory unresolved'));
}

async function listTopics($, folder) {
    const entries = (await $.fs.list(folder).catch(absent([]))).filter(({ name }) => isTopicName(name));
    const files = await Promise.all(
        entries.map(async (entry) => {
            const path = `${folder}/${entry.name}`;
            const { kind, size, mtimeMs } = entry.isLink ? await $.fs.stat(path, { resolve: true }).catch(absent({})) : entry;
            return { name: entry.name, stem: entry.name.slice(0, -3), path, kind, size, mtimeMs };
        }),
    );
    return files.filter(({ kind }) => kind === 'file');
}

// --- [SNAPSHOT]

function stamp($, path) {
    return $.fs.stat(path, { resolve: true }).then((stat) => [stat.realPath, stat.size, stat.mtimeMs, stat.version].join(':'), absent(undefined));
}

async function readSnapshot($, folder) {
    const names = (await $.fs.list(folder).catch(absent([]))).filter(({ name, kind }) => !name.startsWith('.') && name.endsWith('.md') && kind !== 'dir').map(({ name }) => name);
    const stamps = await Promise.all(names.map((name) => stamp($, `${folder}/${name}`)));
    return Object.fromEntries(Iterator.zip([names, stamps]).filter(([, held]) => held !== undefined));
}

const isSameSnapshot = (...snapshots) => new Set(snapshots.map((entries) => JSON.stringify(Object.entries(entries).toSorted()))).size === 1;

const heldSnapshot = (folder) => (session.snapshot?.folder === folder ? session.snapshot : undefined);

const headOf = (folder) => heldSnapshot(folder)?.head;

async function seedSnapshot($, folder) {
    session.snapshot = heldSnapshot(folder) ?? { folder, entries: await readSnapshot($, folder) };
}

async function isDirty($, folder) {
    const current = await readSnapshot($, folder);
    const held = heldSnapshot(folder);
    return held !== undefined && !isSameSnapshot(current, held.entries);
}

// --- [OUTCOME]

const isFailure = ({ _tag, severity }) => _tag === 'Refusal' || severity === 'error';

const outcomeText = ({ rows }) => rows.flatMap((row) => messages[row._tag]?.(row) ?? []).join('\n');

const byteText = (bytes) => (bytes < 1024 ? `${bytes} B` : `${Number((bytes / 1024).toFixed(2))} KiB`);

const changesOf = ({ rows }) =>
    rows
        .filter(({ _tag }) => _tag === 'Change')
        .map(({ path, stem, status, insertions, deletions, bytes, held }) => {
            const reasons = rows.filter((row) => row._tag === 'Finding' && row.path === path && isFailure(row)).map(({ message }) => message);
            const sizes = status === 'modified' ? [{ text: `+${insertions}`, color: 'diffAdded' }, ' ', { text: `-${deletions}`, color: 'diffRemoved' }] : [byteText(bytes)];
            const blocked = held ? [', ', ['not committed', ...(reasons.length > 0 ? [reasons.join('; ')] : [])].join(': ')] : [];
            const line = [`${statuses[status]} ${stem} (`, ...sizes, ...blocked, ')'];
            return { held, line, text: plain(line) };
        });

const changeLine = (outcome) =>
    joined(
        changesOf(outcome).map(({ line }) => line),
        ', ',
    );

async function announce($, outcome) {
    const fresh = changesOf(outcome).filter(({ held, text }) => !held || !session.announced.has(text));
    fresh.filter(({ held }) => held).forEach(({ text }) => session.announced.add(text));
    const line = joined(
        fresh.map((change) => change.line),
        ', ',
    );
    return line.length === 0 ? undefined : notice($, ['memory: ', ...line]);
}

// --- [INDEX]

function scriptPath($) {
    return `${$.plugin.root}/skills/memory/scripts/index.py`;
}

const refused = (message) => ({ failed: true, isUnread: true, rows: [{ _tag: 'Refusal', message }] });

async function runScript($, args) {
    const env = { CLAUDE_CODE_SESSION_ID: await $.session.id(), PYTHON_LAZY_IMPORTS: 'all' };
    const { exitCode, stdout, stderr } = await $.process.run(['env', '-u', 'UV_CACHE_DIR', 'uv', 'run', '--no-config', '--locked', '--script', scriptPath($), ...args], { env, timeoutMs: 120_000 });
    const rows = await Promise.try(() =>
        stdout
            .split('\n')
            .filter(Boolean)
            .map((line) => JSON.parse(line)),
    ).catch(() => undefined);
    const isRead = rows !== undefined && (exitCode === 0 || rows.length > 0);
    return isRead ? { failed: exitCode !== 0, rows } : refused(['index.py printed no rows', stderr.trim() || stdout.trim()].filter(Boolean).join(': '));
}

async function keepOutcome($, folder, { before, rows }) {
    const after = await readSnapshot($, folder);
    const { [indexName]: _, ...topics } = before;
    const entries = { ...topics, ...(indexName in after && { [indexName]: after[indexName] }) };
    const head = rows.find(({ _tag }) => _tag === 'Head')?.commit ?? headOf(folder);
    session.snapshot = { folder, entries, head };
    const standing = rows.filter(({ _tag, held }) => held || _tag in messages);
    await $.store.set(`index:${folder}`, { entries, script: await stamp($, scriptPath($)), rows: standing, ...(head !== undefined && { head }) }).catch(warn($, 'index stamp not stored'));
}

function refresh($, folder, args) {
    const work = async () => {
        const before = await readSnapshot($, folder);
        const outcome = await runScript($, [...args, folder]).catch((error) => refused(`index.py did not run: ${error.message}`));
        await (outcome.isUnread ? undefined : keepOutcome($, folder, { before, rows: outcome.rows }));
        $.ui.invalidate('prompt.context');
        return outcome;
    };
    return (lane.tail = lane.tail.then(work, work));
}

async function reindex($, folder, { source, since }) {
    const outcome = await refresh($, folder, ['--source', source, ...(since === undefined ? [] : ['--since', since])]);
    session.hasChanged ||= source !== 'dream' && changesOf(outcome).some(({ held }) => !held);
    await (source === 'manual' ? announce($, outcome) : undefined);
    return outcome;
}

async function reindexChanged($, folder) {
    const { entries, script, held } = await Promise.allKeyed({ entries: readSnapshot($, folder), script: stamp($, scriptPath($)), held: $.store.get(`index:${folder}`).catch(() => undefined) });
    const isCurrent = held?.script === script && isSameSnapshot(entries, held.entries);
    const rows = held?.rows ?? [];
    session.snapshot = isCurrent ? { folder, entries, head: held.head } : session.snapshot;
    return isCurrent ? announce($, { rows }).then(() => ({ failed: rows.some(isFailure), rows })) : reindex($, folder, { source: 'manual' });
}

function undoDream($, folder) {
    return refresh($, folder, ['--undo']);
}

async function removeTopic($, folder, { stem, source }) {
    const topics = await listTopics($, folder);
    const target = topics.find((topic) => topic.stem === stem);
    const link = new RegExp(`\\[\\[${RegExp.escape(stem)}(?:[\\|#][^\\]]*)?\\]\\]`, 'v');
    const linked = await Promise.all(topics.map(async (topic) => ({ ...topic, isLinker: topic !== target && link.test(await $.fs.read(topic.path)) })));
    const linkers = linked.filter(({ isLinker }) => isLinker).map((topic) => topic.stem);
    const refusal = [
        [!/^[0-9a-z]+(?:-[0-9a-z]+)*$/v.test(stem), `invalid memory stem "${stem}"`],
        [target === undefined, `${stem}.md does not exist`],
        [linkers.length > 0, `${stem} is still linked by ${linkers.join(', ')}; update or remove those links first`],
    ].find(([isRefused]) => isRefused);
    await (refusal === undefined ? $.fs.remove(target.path) : Promise.reject(new Error(refusal[1])));
    return reindex($, folder, { source });
}

// --- [RECALLS]

async function recallStats($, folder) {
    return (await $.store.get(`recall:${folder}`)) ?? { total: 0, counts: {} };
}

async function markLoaded($, folder, name) {
    const { kind, size, mtimeMs } = await $.fs.stat(`${folder}/${name}`, { resolve: true });
    return kind === 'file' ? session.surfaced.loaded.set(name.slice(0, -3), { size, mtimeMs }) : undefined;
}

async function recordRecalls($, folder, stems) {
    const matched = (await listTopics($, folder)).filter(({ stem }) => stems.includes(stem));
    matched.forEach(({ stem, size, mtimeMs }) => session.surfaced.loaded.set(stem, { size, mtimeMs }));
    return matched.length === 0 ? undefined : updateStore($, `recall:${folder}`, ({ total, counts } = { total: 0, counts: {} }) => ({ total: total + 1, counts: { ...counts, ...Object.fromEntries(matched.map(({ stem }) => [stem, (counts[stem] ?? 0) + 1])) } }));
}

// --- [EXPORTS] -------------------------------------------------------------------------

export { changeLine, headOf, indexName, isDirty, isTopicName, listTopics, markLoaded, outcomeText, recallStats, recordRecalls, reindex, reindexChanged, removeTopic, resolveRoot, seedSnapshot, session, undoDream, unread, unsurfaced };
