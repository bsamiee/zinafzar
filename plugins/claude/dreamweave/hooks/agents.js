import { warn } from './host.js';

// --- [VALUES] --------------------------------------------------------------------------

const names = { fork: 'capture', dream: 'dream' };
const roles = new Map();
const flights = new Set();
const completions = new Map();

// --- [OPERATIONS] ----------------------------------------------------------------------

function roleOfType($, type) {
    return Object.keys(names).find((role) => type === `${$.plugin.name}:${names[role]}`);
}

async function roleOf($, agentId) {
    const isUnknown = agentId !== undefined && !roles.has(agentId) && flights.size > 0;
    const listed = isUnknown ? (await $.agent.list()).find(({ id }) => id === agentId) : undefined;
    const role = roleOfType($, listed?.type);
    return role === undefined ? roles.get(agentId) : roles.getOrInsert(agentId, role);
}

const inFlight = (role) => flights.has(role);

const singleFlight = (role, work) =>
    inFlight(role)
        ? undefined
        : flights.add(role) &&
          Promise.try(work).finally(() => {
              flights.delete(role);
              (flights.size === 0 ? completions : new Map()).clear();
          });

const completionOf = (agentId) => completions.getOrInsertComputed(agentId, () => Promise.withResolvers());

async function runAgent($, role, { about, system, tools, effort, maxTurns, model, description, prompt }) {
    await using scope = new AsyncDisposableStack();
    const { agent, dispose } = await $.agent.register({ name: names[role], description: about, prompt: system, tools, maxTurns, skills: [`${$.plugin.name}:memory`], permissionMode: 'acceptEdits', model: 'inherit', background: true, ...(effort !== 'session' && { effort }) });
    scope.defer(() => dispose().catch(warn($, 'agent not disposed')));
    const { agentId, deny } = await $.agent.spawn({ subagentType: agent, description, prompt, ...(model !== 'session' && { model }) });
    scope.defer(() =>
        roles
            .entries()
            .filter(([, held]) => held === role)
            .toArray()
            .forEach(([id]) => roles.delete(id)),
    );
    return agentId === undefined ? Promise.reject(new Error(deny ?? `${agent} started without an id`)) : (roles.set(agentId, role), await completionOf(agentId).promise);
}

// --- [COMPOSITION] ---------------------------------------------------------------------

const followAgents = (on) => {
    on('agent.offer', ($, e, next) => (roleOfType($, e.agent) === undefined ? next(e) : { isOffered: false }));
    on('agent.report', ($, e, next) => (roleOfType($, e.subagentType) === undefined ? next(e) : { consumed: e.subagentType }));
    on('turn.complete', { agentId: /./v }, ($, e, next) => {
        const { resolve } = flights.size > 0 ? completionOf(e.agentId) : Promise.withResolvers();
        resolve({ answer: e.answer, reason: e.reason });
        return next(e);
    });
};

// --- [EXPORTS] -------------------------------------------------------------------------

export { followAgents, inFlight, roleOf, runAgent, singleFlight };
