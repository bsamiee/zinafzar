// --- [VALUES] --------------------------------------------------------------------------

const configured = {};

// --- [OPERATIONS] ----------------------------------------------------------------------

// --- [LOG]

async function report($, text) {
    return $.ui.log(text, { to: (await isInteractive($)) ? 'transcript' : 'debug' });
}

function warn($, label) {
    return (error) => $.ui.log(`${label}: ${error.message}`, { to: 'debug' });
}

function detach($, label, work) {
    return $.session.waitUntil(
        work.catch((error) => report($, `${label} failed: ${error.message}`)),
        { label },
    );
}

// --- [SESSION]

async function isInteractive($) {
    return (await $.session.surfaces()).length > 0;
}

async function readSettings($) {
    const prefix = `${$.plugin.name}.`;
    const rows = (await $.config.list()).filter(({ key }) => key.startsWith(prefix));
    return { ...configured, ...Object.fromEntries(rows.map(({ key, value }) => [key.slice(prefix.length), value])) };
}

async function readAutoMemory($) {
    const { disabled, safeMode, enabled, directory } = await Promise.allKeyed({ disabled: $.env.get('CLAUDE_CODE_DISABLE_AUTO_MEMORY'), safeMode: $.env.get('CLAUDE_CODE_SAFE_MODE'), enabled: $.settings.read({ key: 'autoMemoryEnabled' }), directory: $.settings.read({ key: 'autoMemoryDirectory' }) });
    const on = /^(?:1|on|true|y|yes)$/v;
    return { isEnabled: !on.test(safeMode) && !on.test(disabled) && (enabled !== false || /^(?:0|false|n|no|off)$/v.test(disabled)), directory };
}

// --- [STORE]

async function updateStore($, key, change, remaining = 6) {
    const { value, version } = await $.store.get(key, { isVersioned: true });
    const next = change(value);
    const isDone = next === undefined || (await $.store.set(key, next, { ifVersion: version })).isSet;
    return isDone ? next : remaining === 0 ? Promise.reject(new Error(`${key}: changed by another session`)) : $.clock.sleep(10 * 2 ** (6 - remaining) * (0.8 + Math.random() * 0.4)).then(() => updateStore($, key, change, remaining - 1));
}

async function claimLease($, key, { owner, ttl, isAlive }) {
    const now = await $.clock.now();
    const lease = { owner, expiresAtMs: now + ttl.total('milliseconds') };
    const { value, version } = await $.store.get(key, { isVersioned: true });
    const isFree = value === undefined || !(value.expiresAtMs > now) || !(await isAlive(value.owner));
    const claim = isFree ? await $.store.set(key, lease, { ifVersion: version }) : { isSet: false };
    return claim.isSet ? { [Symbol.asyncDispose]: () => $.store.delete(key, { ifVersion: claim.version }).then(() => undefined, warn($, 'lease not released')) } : undefined;
}

// --- [PATHS]

const basename = (path) => path.slice(path.lastIndexOf('/') + 1);

const dirname = (path) => path.slice(0, Math.max(1, path.lastIndexOf('/')));

const absent = (value) => (error) => (/\bENOENT\b/v.test(error.message) ? value : Promise.reject(error));

async function realPath($, path) {
    const landing = (target) =>
        $.fs.stat(target, { resolve: true }).then(
            (stat) => stat.realPath,
            () => undefined,
        );
    const direct = await landing(path);
    const parent = direct === undefined ? await landing(dirname(path)) : undefined;
    return direct ?? (parent === undefined ? path : `${parent}/${basename(path)}`);
}

// --- [EXPORTS] -------------------------------------------------------------------------

export { absent, basename, claimLease, configured, detach, dirname, isInteractive, readAutoMemory, readSettings, realPath, report, updateStore, warn };
