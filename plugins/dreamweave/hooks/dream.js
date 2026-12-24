import { joined, notice, plain, track } from './activity.js';
import { inFlight, runAgent, singleFlight } from './agents.js';
import { removeTool } from './guard.js';
import { claimLease, detach, isInteractive, readAutoMemory, readSettings, updateStore, warn } from './host.js';
import { changeLine, headOf, outcomeText, reindex, resolveRoot, undoDream } from './memories.js';
import { probeFolder } from './probes.js';

// --- [VALUES] --------------------------------------------------------------------------

const consolidator = `You are the silent Dreamweave consolidation agent. Follow the preloaded dreamweave:memory skill and read references/consolidate.md before editing any file.
Audit and restructure topic memories in the memory directory silently without prompting the owner. Never write MEMORY.md; use memory_remove for deletions.
Keep only traps and mistakes as the skill defines them, and delete every other memory with memory_remove. Search tracked repo files with Read/Grep and delete memories that repeat them. Never edit an instruction file.
Fix every index.py validation error reported in tool context. End with ONE concise summary line listing changed and deleted stems.`;

// --- [OPERATIONS] ----------------------------------------------------------------------

// --- [SCHEDULE]

const undreamt = { lastDreamMs: 0, sessionIds: [] };

async function recordSession($, folder) {
    const id = await $.session.id();
    return updateStore($, `dream:${folder}`, ({ lastDreamMs, sessionIds } = undreamt) => (sessionIds.includes(id) ? undefined : { lastDreamMs, sessionIds: [...sessionIds, id].slice(-200) })).catch(warn($, 'dream session not counted'));
}

async function isDreamDue($, folder, settings) {
    const { interactive, state = undreamt, now } = await Promise.allKeyed({ interactive: isInteractive($), state: $.store.get(`dream:${folder}`), now: $.clock.now() });
    const isRested = now - state.lastDreamMs >= Temporal.Duration.from({ hours: 1 }).total('milliseconds') * settings.dream_interval_hours;
    return settings.dream_enabled && interactive && !inFlight('dream') && isRested && state.sessionIds.length >= settings.dream_min_sessions;
}

// --- [CONSOLIDATION]

async function claimDream($, folder) {
    const { CLAUDE_PID: pid = 0 } = await $.process.hookEnv().catch(() => ({}));
    const isAlive = async (owner) => {
        const [holder] = owner.split(':');
        return (
            holder === '0' ||
            $.process.run(['ps', '-p', holder]).then(
                ({ exitCode }) => exitCode === 0,
                () => true,
            )
        );
    };
    return claimLease($, `lock:${folder}`, { owner: `${pid}:${await $.session.id()}`, ttl: Temporal.Duration.from({ minutes: 30 }), isAlive });
}

async function runDream($, folder, { root, probe, settings }) {
    const since = headOf(folder);
    const { answer, reason } = await runAgent($, 'dream', {
        description: 'Consolidating project memories',
        about: 'Audits and consolidates auto-memory files silently',
        system: consolidator,
        tools: ['Read', 'Write', 'Edit', 'Grep', 'Glob', removeTool],
        effort: settings.dream_effort,
        model: settings.dream_model,
        maxTurns: 24,
        prompt: [
            `Memory directory: ${folder}`,
            ...(root === undefined ? [] : [`Workspace root: ${root}`]),
            `Read ${$.plugin.root}/skills/memory/references/consolidate.md first before making any edits.`,
            'Deterministic diagnostics:',
            probe.text,
            'Consolidate in place and reply with ONE concise summary line naming changed and deleted stems.',
        ].join('\n'),
    });
    const outcome = await reindex($, folder, { source: 'dream', since });
    const changes = changeLine(outcome);
    const report = outcome.failed ? outcomeText(outcome) : '';
    const failures = [reason === 'answer' ? '' : `agent stopped on ${reason}`, report === '' ? '' : `index failed: ${report}`].filter(Boolean);
    const summary = reason === 'answer' ? answer.replaceAll(/\s+/gv, ' ').trim() : '';
    const notes = [changes, ...[summary, ...failures].filter(Boolean).map((note) => [note])].filter(({ length }) => length > 0);
    return { line: ['dream: ', ...(notes.length === 0 ? ['corpus clean, no changes'] : joined(notes, ' — '))], isNotable: changes.length > 0 || failures.length > 0 };
}

async function dream($, folder) {
    await using lease = await claimDream($, folder);
    const prepare = async () => {
        await $.store.set(`dream:${folder}`, { lastDreamMs: await $.clock.now(), sessionIds: [] });
        const { settings, repo, limits } = await Promise.allKeyed({ settings: readSettings($), repo: $.session.repo(), limits: $.agent.limits() });
        const probe = await probeFolder($, folder, repo?.root);
        return probe.count === 0 ? { line: ['dream: no topic memory files to consolidate'], isNotable: false } : limits.isBackgroundEnabled ? runDream($, folder, { root: repo?.root, probe, settings }) : { line: ['dream: background agents are disabled'], isNotable: true };
    };
    return lease === undefined ? { line: ['dream: consolidation already locked by another session'], isNotable: false } : await prepare();
}

function consolidate($, folder) {
    return singleFlight('dream', () => track($, 'dreaming', () => dream($, folder))) ?? { line: ['dream: consolidation already running'], isNotable: false };
}

function dreamAlone($, folder) {
    const work = async () => {
        const { line, isNotable } = await consolidate($, folder);
        return isNotable ? notice($, line) : undefined;
    };
    return detach($, 'dream', work());
}

// --- [COMMAND]

async function undo($, folder) {
    const outcome = await undoDream($, folder);
    const reverted = outcome.rows.find(({ _tag }) => _tag === 'Reverted');
    return reverted === undefined ? outcomeText(outcome) : [`dream undo: reverted ${reverted.commit}`, plain(changeLine(outcome))].filter(Boolean).join(' — ');
}

async function unresolved($) {
    return (await readAutoMemory($)).isEnabled ? 'dream: no memory directory resolved yet' : 'dream: auto memory is off in this session';
}

async function answerCommand($, args) {
    const folder = await resolveRoot($);
    const command = args.trim().toLowerCase();
    return folder === undefined ? unresolved($) : command === '' ? plain((await consolidate($, folder)).line) : command === 'undo' ? undo($, folder) : 'usage: /dream [undo]';
}

function registerDream($) {
    return $.command.register({ name: 'dream', description: 'Consolidate auto-memory, or undo the latest consolidation', argumentHint: '[undo]' });
}

// --- [COMPOSITION] ---------------------------------------------------------------------

const answerDream = (on) => {
    on('command.run', { command: 'dream' }, async ($, e) => ({ text: await answerCommand($, e.args).catch((error) => `/dream failed: ${error.message}`), isTextDisplayOnly: true }));
};

// --- [EXPORTS] -------------------------------------------------------------------------

export { answerDream, dreamAlone, isDreamDue, recordSession, registerDream };
