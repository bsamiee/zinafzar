import { mark } from './activity.js';
import { searchMemories } from './corpus.js';
import { basename, dirname, realPath, warn } from './host.js';
import { isTopicName, markLoaded, recordRecalls, resolveRoot, session } from './memories.js';

// --- [VALUES] --------------------------------------------------------------------------

const maxCues = 3;
const maxContext = 1024;
const shell = /^\s*<bash-input>(?<command>[\s\S]*?)<\/bash-input>/v;
const markup = /<pasted_content\b[\s\S]*?<\/pasted_content[^>]*>|<!--[\s\S]*?-->|^[\t ]*>.*$/gmv;
const typed = /^(?:composer|bridge|sdk)$/v;

// --- [OPERATIONS] ----------------------------------------------------------------------

const isSame = (seen, file) => seen?.size === file.size && seen.mtimeMs === file.mtimeMs;

const canCue = ({ file, score }) => {
    const { turn, loaded, cued } = session.surfaced;
    const last = cued.get(file.stem);
    return !isSame(loaded.get(file.stem), file) && !(isSame(last, file) && turn - last.turn < 6 && score < last.score * 1.5);
};

async function findCues($, text) {
    const query = (shell.exec(text)?.groups.command ?? text).replaceAll(markup, ' ').trim();
    const folder = query === '' ? undefined : await resolveRoot($);
    const found = folder === undefined ? [] : await searchMemories($, folder, query);
    return { folder, hits: found.values().filter(canCue).take(maxCues).toArray() };
}

const cueText = ({ folder, hits }) => {
    const text = [`Memory files in ${folder} share rare words with this prompt; read one before acting only if its description applies, and follow the prompt where a memory disagrees:`, ...hits.map(({ file, description }) => ['-', [file.name, description].filter(Boolean).join(': ')].join(' '))].join('\n');
    return text.length > maxContext ? `${text.slice(0, maxContext - 3)}...` : text;
};

function recordCues($, hits) {
    const { surfaced } = session;
    hits.forEach(({ file: { stem, size, mtimeMs }, score }) => surfaced.cued.set(stem, { size, mtimeMs, score, turn: surfaced.turn }));
    surfaced.turn += 1;
    mark($, hits.length === 0 ? undefined : { line: [`memory cued ${hits.length}`], color: 'suggestion' });
}

async function recordFile($, { tool, file_path: path }) {
    const name = basename(path);
    const folder = isTopicName(name) ? await resolveRoot($) : undefined;
    const isMemory = folder !== undefined && dirname(await realPath($, path)) === folder;
    return isMemory ? (tool === 'Read' ? recordRecalls($, folder, [name.slice(0, -3)]) : markLoaded($, folder, name)) : undefined;
}

// --- [COMPOSITION] ---------------------------------------------------------------------

const recallMemories = (on) => {
    on('prompt.submit', async ($, e, next) => {
        const isOwner = typed.test(e.origin.kind) && e.isMeta !== true && e.command === undefined;
        const cues = (isOwner && (await findCues($, e.text).catch(warn($, 'prompt recall failed')))) || { hits: [] };
        const answer = await next(cues.hits.length === 0 ? e : { ...e, context: [...(e.context ?? []), cueText(cues)] });
        const isKept = answer.drop === undefined;
        session.isAsked = isKept ? isOwner || (e.turnId !== undefined && session.isAsked) : session.isAsked;
        await (isKept && isOwner ? recordCues($, cues.hits) : undefined);
        return answer;
    });
    on('tool.call', { tool: ['Read', 'Write', 'Edit'], file_path: /\.md$/v }, async ($, e, next) => {
        const answer = await next(e);
        const isDone = e.agentId === undefined && answer.deny === undefined && answer.isError !== true;
        await (isDone ? recordFile($, e).catch(warn($, 'memory read not counted')) : undefined);
        return answer;
    });
    on('prompt.attachment', { type: 'relevant_memories' }, async ($, e, next) => {
        const answer = await next(e);
        const stems = [...(answer.text ?? '').matchAll(/\b(?<stem>[0-9a-z]+(?:-[0-9a-z]+)*)\.md\b/gv)].map(({ groups }) => groups.stem);
        const folder = e.agentId === undefined && stems.length > 0 ? await resolveRoot($) : undefined;
        await (folder === undefined ? undefined : recordRecalls($, folder, stems).catch(warn($, 'memory recalls not counted')));
        return answer;
    });
};

// --- [EXPORTS] -------------------------------------------------------------------------

export { recallMemories };
