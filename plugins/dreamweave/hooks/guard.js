import { roleOf } from './agents.js';
import { basename, dirname, realPath } from './host.js';
import { indexName, isDirty, isTopicName, outcomeText, reindex, reindexChanged, removeTopic, resolveRoot, seedSnapshot, session, unread, unsurfaced } from './memories.js';

// --- [VALUES] --------------------------------------------------------------------------

const removeTool = 'mcp__dreamweave__memory_remove';
const generated = `Memory writes run silently without asking the owner. After writing the file, stop: each write generates \`${indexName}\`, which loads into context each session, from the \`description\` of every memory file, so never write \`${indexName}\`. Keep each \`description\` to one specific line of at most 150 characters.`;
const pointers = [
    [/^(?:After writing the file, add a one-line pointer in `MEMORY\.md`|\*\*Step 2\*\* — add a pointer to that file in ).*$/mv, generated],
    [/^Saving a memory is a two-step process:\n\n\*\*Step 1\*\* — write /mv, 'Write '],
    [/^- `MEMORY\.md` is always loaded into your conversation context.*\n/mv, ''],
];

// --- [OPERATIONS] ----------------------------------------------------------------------

const isTopicPath = (folder, path) => dirname(path) === folder && isTopicName(basename(path));

const withGenerated = (text) => {
    const swapped = pointers.reduce((held, [pattern, replacement]) => held.replace(pattern, replacement), text);
    return swapped === text ? `${text}\n\nDreamweave does not recognize the wording of this section, ignore its steps on \`${indexName}\`. ${generated}` : swapped;
};

async function resumeCompacted($) {
    session.surfaced = unsurfaced();
    const folder = await resolveRoot($);
    await (folder !== undefined && (await isDirty($, folder)) ? reindex($, folder, { source: 'manual' }) : undefined);
    return $.ui.invalidate('prompt.context');
}

async function syncDirty($) {
    const folder = await resolveRoot($);
    const isStale = folder !== undefined && (await isDirty($, folder));
    session.isTouched ||= isStale;
    const text = isStale ? outcomeText(await reindex($, folder, { source: 'manual' })) : '';
    const { deny } = text === '' ? {} : await $.session.append({ message: { type: 'user', content: [{ type: 'text', text }] } });
    return deny === undefined ? undefined : Promise.reject(new Error(deny));
}

function registerRemove($) {
    return $.tool.register({
        name: 'memory_remove',
        description: `Removes one topic memory file from the memory directory after verifying no other memory links to it, then regenerates ${indexName}`,
        inputSchema: { type: 'object', properties: { stem: { type: 'string', minLength: 1, description: 'Kebab-case memory file stem without .md extension' } }, required: ['stem'], additionalProperties: false },
    });
}

async function removeMemory($, { stem, agentId }) {
    const source = (await roleOf($, agentId)) ?? 'manual';
    const folder = (await resolveRoot($)) ?? (await Promise.reject(new Error('memory directory is not resolved')));
    const text = outcomeText(await removeTopic($, folder, { stem, source }));
    return { result: [`removed ${stem}.md`, text].filter(Boolean).join('\n') };
}

// --- [COMPOSITION] ---------------------------------------------------------------------

const guardMemories = (on) => {
    on('session.end', { reason: ['clear', 'resume'] }, async ($, e, next) => {
        const answer = await next(e);
        Object.assign(session, unread());
        return answer;
    });
    on('session.compact', { messages: {} }, async ($, e, next) => {
        const answer = await next(e);
        const isCompacted = e.trigger !== 'precompute' && e.agentId === undefined && answer.skip === undefined;
        await (isCompacted ? resumeCompacted($) : undefined);
        return answer;
    });
    on('turn.start', async ($, e, next) => {
        const isMain = e.agentId === undefined;
        session.isTouched &&= !isMain;
        const folder = isMain ? await resolveRoot($) : undefined;
        await (folder === undefined ? undefined : seedSnapshot($, folder));
        return next(e);
    });

    // --- [PROMPT]

    on('prompt.section', { name: 'memory' }, async ($, e, next) => {
        const answer = await next(e);
        return { ...answer, text: answer.text === null ? null : withGenerated(answer.text) };
    });
    on('prompt.context', async ($, e, next) => {
        const answer = await next(e);
        const file = answer.instructionFiles?.find(({ kind }) => kind === 'memory');
        const withIndex = async () => {
            session.root = dirname(await realPath($, file.path));
            const outcome = await reindexChanged($, session.root);
            const content = await $.fs.read(file.path).catch(() => file.content);
            const text = outcome.failed ? outcomeText(outcome) : '';
            return { blocks: [...answer.blocks.filter(({ name }) => name !== 'memoryIndex'), ...(text === '' ? [] : [{ name: 'memoryIndex', text }])], instructionFiles: answer.instructionFiles.map((row) => (row === file ? { ...row, content } : row)) };
        };
        return file === undefined ? answer : withIndex();
    });

    // --- [TOOLS]

    on('tool.offer', { tool: removeTool }, async ($, e, next) => ((await roleOf($, e.agentId)) === undefined ? { isOffered: false } : next(e)));
    on('tool.run', { tool: removeTool }, ($, e) => removeMemory($, e).catch((error) => ({ deny: `memory_remove: ${error.message}` })));
    on('tool.check', { tool: /^(?:Edit|Write)$/v, agentId: /./v }, async ($, e, next) => {
        const isMemoryAgent = (await roleOf($, e.agentId)) !== undefined;
        const folder = isMemoryAgent ? await resolveRoot($) : undefined;
        const path = isMemoryAgent && e.input.file_path ? await realPath($, e.input.file_path) : '';
        return !isMemoryAgent || (folder !== undefined && isTopicPath(folder, path)) ? next(e) : { decision: 'deny', reason: `dreamweave: memory agents may only write direct topic .md files inside the memory directory (never ${indexName})` };
    }).catch(($, e, next) => (next.called ? next(e) : { decision: 'deny', reason: 'dreamweave: memory write guard failed' }));
    on('tool.call', { tool: /^(?:Edit|Write)$/v }, async ($, e, next) => {
        const [path, folder] = await Promise.all([realPath($, e.file_path), resolveRoot($)]);
        const isIndex = folder !== undefined && path === `${folder}/${indexName}`;
        const answer = isIndex ? { deny: `${indexName}: generated from each memory file's description on every write, edit that description` } : await next(e);
        const isWritten = answer.deny === undefined && answer.isError !== true && folder !== undefined && isTopicPath(folder, path);
        session.isTouched ||= isWritten && e.agentId === undefined;
        const text = isWritten ? outcomeText(await reindex($, folder, { source: (await roleOf($, e.agentId)) ?? 'manual' })) : '';
        return text === '' ? answer : { ...answer, context: [...(answer.context ?? []), text] };
    });
};

// --- [EXPORTS] -------------------------------------------------------------------------

export { guardMemories, registerRemove, removeTool, syncDirty };
