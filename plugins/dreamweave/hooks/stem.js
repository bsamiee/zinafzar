// --- [VALUES] --------------------------------------------------------------------------

const irregular = { __proto__: null, skis: 'ski', skies: 'sky', dying: 'die', lying: 'lie', tying: 'tie', idly: 'idl', gently: 'gentl', ugly: 'ugli', early: 'earli', only: 'onli', singly: 'singl' };
const invariant = /^(?:sky|news|howe|atlas|cosmos|bias|andes|.{0,2})$/v;
const finished = /^(?:(?:inn|out|cann|herr|earr)ing|(?:proc|exc|succ)eed)$/v;
const region = /^[^aeiouy]*[aeiouy]+[^aeiouy]/v;
const shortSyllable = /(?:[^aeiouy][aeiouy][^aeiouywxY]|^[aeiouy][^aeiouy])$/v;

const derived = {
    pattern: /(?:ational|tional|[ea]nci|abli|entli|izer|ization|ation|ator|alism|aliti|alli|fulness|ousli|ousness|iveness|iviti|biliti|bli|fulli|lessli|(?<=l)ogi|(?<=[cdeghkmnrt])li)$/v,
    endings: {
        ational: 'ate',
        tional: 'tion',
        enci: 'ence',
        anci: 'ance',
        abli: 'able',
        entli: 'ent',
        izer: 'ize',
        ization: 'ize',
        ation: 'ate',
        ator: 'ate',
        alism: 'al',
        aliti: 'al',
        alli: 'al',
        fulness: 'ful',
        ousli: 'ous',
        ousness: 'ous',
        iveness: 'ive',
        iviti: 'ive',
        biliti: 'ble',
        bli: 'ble',
        fulli: 'ful',
        lessli: 'less',
        ogi: 'og',
    },
};
const adjectival = { pattern: /(?:ational|tional|alize|icate|iciti|ical|ful|ness)$/v, endings: { ational: 'ate', tional: 'tion', alize: 'al', icate: 'ic', iciti: 'ic', ical: 'ic' } };
const ative = { pattern: /ative$/v, endings: {} };
const residual = { pattern: /(?:al|[ae]nce|er|ic|[ai]ble|ant|ement|ment|ent|ism|ate|iti|ous|ive|ize|(?<=[st])ion)$/v, endings: {} };

// --- [OPERATIONS] ----------------------------------------------------------------------

const regionAfter = (word, start) => start + (region.exec(word.slice(start))?.[0].length ?? word.length - start);

const replaced = (word, start, { pattern, endings }) => word.replace(pattern, (suffix, at) => (at >= start ? (endings[suffix] ?? '') : suffix));

const singular = (word) =>
    word
        .replace(/sses$/v, 'ss')
        .replace(/(?<=..)ie[ds]$/v, 'i')
        .replace(/(?<=^.?)ie[ds]$/v, 'ie')
        .replace(/(?<=[aeiouy].*[^su])s$/v, '');

const restored = (word, first) => {
    const isShort = first >= word.length && shortSyllable.test(word);
    return /(?:at|bl|iz)$/v.test(word) || (isShort && !/([bdfgmnprt])\1$/v.test(word)) ? `${word}e` : word.replace(/([bdfgmnprt])\1$/v, '$1');
};

const present = (word, first) => {
    const { eed, participle } = /(?:(?<eed>eed)|(?<participle>ed|ing))(?:ly)?$/v.exec(word)?.groups ?? {};
    const base = word.replace(/(?:eed|ed|ing)(?:ly)?$/v, '');
    return eed !== undefined ? (base.length >= first ? `${base}ee` : word) : participle !== undefined && /[aeiouy]/v.test(base) ? restored(base, first) : word;
};

const trimmed = (word, first, second) => {
    const at = word.length - 1;
    const isTrimmed = (word.endsWith('e') && (at >= second || (at >= first && !shortSyllable.test(word.slice(0, -1))))) || (word.endsWith('ll') && at >= second);
    return isTrimmed ? word.slice(0, -1) : word;
};

const suffixed = (word, first, second) => {
    const noun = replaced(present(word, first).replace(/(?<=.[^aeiouy])[yY]$/v, 'i'), first, derived);
    const adjective = replaced(noun, first, adjectival);
    return trimmed(replaced(adjective === noun ? replaced(noun, second, ative) : adjective, second, residual), first, second);
};

const stem = (word) => {
    const marked = word.replaceAll(/(?<=(?:^|[aeiou])(?:yy)*|[^aeiouy]y(?:yy)*)y/gv, 'Y');
    const first = /^(?:gener|arsen|commun)/v.exec(marked)?.[0].length ?? regionAfter(marked, 0);
    const base = singular(marked);
    return irregular[word] ?? (invariant.test(word) ? word : finished.test(base) ? base : suffixed(base, first, regionAfter(marked, first)).toLowerCase());
};

// --- [EXPORTS] -------------------------------------------------------------------------

export { stem };
