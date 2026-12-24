import { joined, mark, notice, track } from './activity.js';
import { inFlight, runAgent, singleFlight } from './agents.js';
import { removeTool } from './guard.js';
import { detach, isInteractive } from './host.js';
import { changeLine, headOf, outcomeText, reindex, session } from './memories.js';

// --- [VALUES] --------------------------------------------------------------------------

const judge = `Read ONLY the latest turn. Save a memory only for one of these, seen in this turn:
- trap: a tool, compiler, package, or host behaved against its docs or against what the agent expected, with the fix that worked
- mistake: the agent did something that broke work, with what broke and what to do instead
Never save owner wishes, preferences, taste, designs, plans, or decisions; pointers to files, folders, runbooks, or accounts; anything CLAUDE.md, AGENTS.md, a skill, a tracked file, or a lint config already says; status, progress, or one run's output; guesses; or facts about another repository.
When in doubt, reply Skip.
List in candidateStems the MEMORY.md stems that already cover the subject.
Reply with ONLY raw JSON matching one of:
{"_tag":"Skip"}
{"_tag":"Capture","facts":[{"kind":"trap"|"mistake","claim":"...","evidence":"...","expiry":"..."}],"candidateStems":["..."]}`;

const writer = `You are the silent Dreamweave memory writer. Follow the preloaded dreamweave:memory skill ([01]-[06]), and write only traps and mistakes.
Inspect candidateStems or search the memory directory first; update an existing memory in place if it owns the fact, otherwise create a new topic .md file.
Never write MEMORY.md (regenerated automatically on every write). Use memory_remove only when deleting a superseded topic file.
If a tool result reports index.py validation errors, fix them before stopping. When done, reply with one concise summary line.`;

const unchanged = { line: ['memory unchanged'], color: 'inactive' };

// --- [OPERATIONS] ----------------------------------------------------------------------

const readVerdict = (text) => {
    const { _tag, facts = [], candidateStems = [] } = JSON.parse(/```(?:json)?\s*\n(?<body>[\s\S]*?)\n?```/v.exec(text)?.groups.body ?? text);
    return { facts: _tag === 'Capture' ? facts.filter(({ kind }) => kind === 'trap' || kind === 'mistake') : [], candidateStems };
};

async function judgeTurn($, { fork_effort: effort }) {
    const { isAnswered, text, reason, error } = await $.model.fork({ prompt: judge, ...(effort !== 'session' && { effort }) });
    const isSilent = reason === 'nothing-to-fork' || reason === 'aborted';
    return isAnswered ? readVerdict(text) : isSilent ? undefined : Promise.reject(new Error(`judge: ${error ?? reason}`));
}

async function writeFacts($, folder, { facts, candidateStems, settings }) {
    const since = headOf(folder);
    const { reason } = await runAgent($, 'fork', {
        description: 'Updating project memories',
        about: 'Writes verified project memories silently',
        system: writer,
        tools: ['Read', 'Write', 'Edit', 'Grep', 'Glob', removeTool],
        effort: settings.fork_writer_effort,
        model: settings.fork_model,
        maxTurns: 8,
        prompt: [`Memory directory: ${folder}`, ...(candidateStems.length > 0 ? [`Candidate existing stems: ${candidateStems.join(', ')}`] : []), 'Verified facts to capture:', ...facts.map(({ kind, claim, evidence, expiry }, index) => `${index + 1}. ${kind}: ${claim} | Evidence: ${evidence} | Expiry: ${expiry}`)].join(
            '\n',
        ),
    });
    const outcome = await reindex($, folder, { source: 'fork', since });
    const changes = changeLine(outcome);
    const report = outcome.failed ? outcomeText(outcome) : '';
    const notes = [changes, reason === 'answer' ? [] : [`writer stopped on ${reason}`], report === '' ? [] : [`index failed: ${report}`]].filter(({ length }) => length > 0);
    mark($, changes.length === 0 ? unchanged : { line: ['memory ', ...changes], color: 'success' });
    return notes.length === 0 ? undefined : notice($, ['memory capture: ', ...joined(notes, ' — ')]);
}

async function capture($, folder, settings) {
    const verdict = await judgeTurn($, settings);
    return verdict === undefined ? undefined : verdict.facts.length === 0 ? mark($, unchanged) : track($, 'updating memory', () => writeFacts($, folder, { ...verdict, settings }));
}

async function captureTurn($, folder, { isAsked, settings }) {
    const { turns, limits, interactive } = await Promise.allKeyed({ turns: $.session.turns(), limits: $.agent.limits(), interactive: isInteractive($) });
    const isEligible = isAsked && settings.fork_enabled && limits.isBackgroundEnabled && !session.isTouched && !inFlight('fork') && turns > 0 && (interactive || settings.fork_sync_headless);
    const run = () => singleFlight('fork', () => capture($, folder, settings));
    return isEligible ? (interactive ? detach($, 'memory capture', run()) : run()) : undefined;
}

// --- [EXPORTS] -------------------------------------------------------------------------

export { captureTurn };
