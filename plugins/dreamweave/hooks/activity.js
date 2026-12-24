import { report, warn } from './host.js';

// --- [VALUES] --------------------------------------------------------------------------

const running = [];
const notices = new Map();
const latest = { mark: undefined };

// --- [OPERATIONS] ----------------------------------------------------------------------

// --- [LINES]

const plain = (line) => line.map((run) => run.text ?? run).join('');

const joined = (lines, separator) => lines.flatMap((line, index) => (index === 0 ? line : [separator, ...line]));

// --- [STATE]

function redraw($) {
    return $.ui.invalidate('ui.render');
}

function mark($, held) {
    latest.mark = held;
    redraw($);
}

function track($, label, work) {
    running.push(label);
    redraw($);
    return work().finally(() => {
        running.splice(running.indexOf(label), 1);
        redraw($);
    });
}

async function notice($, line) {
    const id = crypto.randomUUID();
    notices.set(id, line);
    redraw($);
    const placed = await $.ui.place({ id }).catch(warn($, 'notice not placed'));
    return placed?.isPlaced ? undefined : report($, plain(line));
}

// --- [COMPOSITION] ---------------------------------------------------------------------

const drawActivity = (on) => {
    on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
        const { Box, Text } = $.ui.resolve(e);
        const marks = [...new Set(running).values().map((label) => ({ line: [label], color: 'remember' })), ...[latest.mark].filter(Boolean)];
        const modes = await next(e);
        return marks.length === 0 ? modes : Box({ gap: 1, children: [modes, ...marks.map(({ line, color }) => Text({ children: line.map((run) => Text({ color: run.color ?? color, children: run.text ?? run })) }))] });
    });
    on('ui.render', { component: 'Placed' }, ($, e, next) => {
        const { Text } = $.ui.resolve(e);
        const line = e.props.plugin === $.plugin.name ? notices.get(e.props.id) : undefined;
        return line === undefined ? next(e) : Text({ italic: true, children: [`${e.props.plugin}: `, ...line].map((run) => Text(run.text === undefined ? { dimColor: true, children: run } : { color: run.color, children: run.text })) });
    });
};

// --- [EXPORTS] -------------------------------------------------------------------------

export { drawActivity, joined, mark, notice, plain, track };
