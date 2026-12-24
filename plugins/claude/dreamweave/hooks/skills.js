import { updateStore, warn } from './host.js';

// --- [VALUES] --------------------------------------------------------------------------

const maxBytes = 2 * 1024 * 1024;
const maxSkills = 16;
const cut = /(?<head>### Skill: (?<name>[^\n]+)\n(?:[^\n]+\n)*\n)(?<prefix>(?:(?!### Skill: ).)*?)\n\n\[\.\.\. skill content truncated for compaction; use Read on the skill path if you need the full text\]/gsv;

// --- [OPERATIONS] ----------------------------------------------------------------------

function cacheKey($) {
    return `${$.plugin.name}:skills`;
}

const byteLength = (text) => new TextEncoder().encode(text).byteLength;

const withinLimits = (entries) =>
    entries.reduce(
        ({ bytes, kept }, entry) => {
            const total = bytes + byteLength(entry.text);
            return total <= maxBytes && kept.length < maxSkills ? { bytes: total, kept: [...kept, entry] } : { bytes, kept };
        },
        { bytes: 0, kept: [] },
    ).kept;

function saveSkill($, name, text) {
    return updateStore($, cacheKey($), (held = []) => withinLimits([{ name, text }, ...held.filter((entry) => entry.name !== name)]));
}

async function restoreSkills($, text) {
    const held = text.search(cut) >= 0 ? await $.store.get(cacheKey($)).catch(warn($, 'skill cache unread')) : undefined;
    const saved = new Map(held?.map(({ name, text: full }) => [name, full]));
    return text.replaceAll(cut, (match, head, name, prefix) => {
        const full = saved.get(name);
        return full?.length > prefix.length && full.startsWith(prefix) ? head + full : match;
    });
}

// --- [COMPOSITION] ---------------------------------------------------------------------

const keepSkills = (on) => {
    on('skill.prompt', async ($, e, next) => {
        const answer = await next(e);
        const isKept = e.skill !== '' && byteLength(answer.text) <= maxBytes;
        await (isKept ? saveSkill($, e.skill, answer.text).catch(warn($, 'skill cache not stored')) : undefined);
        return answer;
    });
    on('prompt.attachment', { type: 'invoked_skills' }, async ($, e, next) => {
        const answer = await next(e);
        return answer.text === null ? answer : { ...answer, text: await restoreSkills($, answer.text) };
    });
};

// --- [EXPORTS] -------------------------------------------------------------------------

export { keepSkills };
