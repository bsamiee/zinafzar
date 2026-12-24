import { drawActivity } from './activity.js';
import { followAgents } from './agents.js';
import { captureTurn } from './capture.js';
import { answerDream, dreamAlone, isDreamDue, recordSession, registerDream } from './dream.js';
import { guardMemories, registerRemove, syncDirty } from './guard.js';
import { configured, readSettings, warn } from './host.js';
import { resolveRoot, session } from './memories.js';
import { recallMemories } from './recall.js';
import { keepSkills } from './skills.js';

// --- [OPERATIONS] ----------------------------------------------------------------------

async function finishTurn($, { reason }) {
    const { isAsked } = session;
    session.isAsked = false;
    await (reason === 'answer' ? syncDirty($) : undefined);
    const folder = reason === 'answer' ? await resolveRoot($) : undefined;
    const remember = async () => {
        await (session.hasChanged ? recordSession($, folder) : undefined);
        const settings = await readSettings($);
        const isDue = await isDreamDue($, folder, settings).catch(warn($, 'dream eligibility unread'));
        return isDue ? dreamAlone($, folder) : captureTurn($, folder, { isAsked, settings });
    };
    return folder === undefined ? undefined : remember();
}

// --- [ENTRY_POINTS] --------------------------------------------------------------------

/** @type {import('claude-code').Register} */
const register = (on, options) => {
    Object.assign(configured, options);
    on('session.start', async ($, e, next) => {
        await Promise.all([registerRemove($), registerDream($)]);
        return next(e);
    });
    drawActivity(on);
    followAgents(on);
    guardMemories(on);
    keepSkills(on);
    answerDream(on);
    on('turn.complete', async ($, e, next) => {
        const answer = await next(e);
        await (e.agentId === undefined ? finishTurn($, e).catch(warn($, 'turn.complete hook failed')) : undefined);
        return answer;
    });
    recallMemories(on);
};

// --- [EXPORTS] -------------------------------------------------------------------------

export { register };
