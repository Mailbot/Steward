// The theme validator: each kind of error names its file and key, every error is found in one
// pass, and a theme that tries to change the numbers is refused.

import { describe, expect, it } from 'vitest';
import { readThemeFiles } from '../../server/src/themes.ts';
import { checkTheme, formatError, type ThemeError } from '../src/index.ts';
import { STUB_DIR } from './helpers.ts';

/** A fresh copy of the stub pack's two files, as parsed objects, to break one key at a time. */
function stubFiles(): { theme: Record<string, any>; art: Record<string, any> } {
  const { files } = readThemeFiles(STUB_DIR);
  return { theme: files.theme as Record<string, any>, art: files.art as Record<string, any> };
}

const where = (errors: ThemeError[]) => errors.map((e) => `${e.file} ${e.key}`);

describe('the validator', () => {
  it('passes the stub pack, text and art', () => {
    const r = checkTheme(stubFiles());
    expect(r.errors.map(formatError)).toEqual([]);
    expect(r.theme?.id).toBe('stub');
    expect(r.theme?.art?.portraits.blib).toHaveLength(16);
    expect(r.theme?.art?.scenes.story).toHaveLength(1);
  });

  it('names a missing lexicon key, and an unknown one', () => {
    const f = stubFiles();
    delete f.theme.lexicon.waiting.who;
    f.theme.lexicon.wating = 'typo';
    const r = checkTheme(f);
    expect(r.theme).toBeNull();
    expect(r.errors).toContainEqual({ file: 'theme.yaml', key: 'lexicon.waiting.who', message: 'missing' });
    expect(r.errors).toContainEqual({ file: 'theme.yaml', key: 'lexicon.wating', message: 'unknown key' });
  });

  it('names a look without a portrait', () => {
    const f = stubFiles();
    f.theme.looks.push('blab');
    const r = checkTheme(f);
    expect(r.errors).toEqual([{ file: 'art.yaml', key: 'portraits.blab', message: 'missing: the look "blab" has no portrait' }]);
  });

  it('names a sprite of the wrong size, with its size', () => {
    const f = stubFiles();
    f.art.portraits.blib = f.art.portraits.blib.replace(/^#/gm, '');
    f.art.figure.stand = '###########\n';
    const r = checkTheme(f);
    expect(where(r.errors)).toEqual(['art.yaml portraits.blib', 'art.yaml figure.stand']);
    expect(formatError(r.errors[0]!)).toBe('art.yaml: portraits.blib: is 15 x 16; portraits sprites are 16 x 16 (width x height)');
    expect(r.errors[1]!.message).toContain('at most 10 x 8');
  });

  it('names a dilemma without its token, ask, look or book', () => {
    const f = stubFiles();
    delete f.theme.dilemmas.D03.token;
    delete f.theme.dilemmas.D05.ask;
    f.theme.dilemmas.D07.look = 'nobody';
    delete f.theme.dilemmas.D09.book.plea;
    delete f.theme.dilemmas.D12;
    const r = checkTheme(f);
    expect(where(r.errors)).toEqual([
      'theme.yaml dilemmas.D03.token',
      'theme.yaml dilemmas.D05.ask',
      'theme.yaml dilemmas.D07.look',
      'theme.yaml dilemmas.D09.book.plea',
      'theme.yaml dilemmas.D12',
    ]);
  });

  it('names an unknown placeholder, and a brace that opens none', () => {
    const f = stubFiles();
    f.theme.lexicon.tap = 'Tup: {mov}';
    f.theme.meters.power.label = 'Grax {meter}';
    f.theme.prompt.tasks = { petition: 'zap {title}', story: 'zap {turn}', bogus: 'x' };
    f.theme.book_outcome.approved = '{name yay';
    const r = checkTheme(f);
    const messages = Object.fromEntries(r.errors.map((e) => [e.key, e.message]));
    expect(messages['lexicon.tap']).toBe('unknown placeholder {mov} (it may use {move})');
    expect(messages['meters.power.label']).toBe('unknown placeholder {meter} (it takes none)');
    expect(messages['prompt.tasks.petition']).toMatch(/^unknown placeholder \{title\}/);
    expect(messages['prompt.tasks.story']).toBeUndefined();
    expect(messages['prompt.tasks.bogus']).toMatch(/^unknown task/);
    expect(messages['book_outcome.approved']).toMatch(/brace that opens no placeholder/);
  });

  it('names what an item kind is said to do when it is missing, unknown, or has a placeholder it does not take', () => {
    const f = stubFiles();
    delete f.theme.items.meter_ward;
    delete f.theme.items.second_wind;
    f.theme.items.tokens = { ward: 'wardo', keepsake: 'keepo' };
    f.theme.items.ward = 'wardo {meter}';
    const r = checkTheme(f);
    expect(r.theme).toBeNull();
    expect(r.errors).toEqual([
      { file: 'theme.yaml', key: 'items.tokens', message: 'unknown key' },
      { file: 'theme.yaml', key: 'items.meter_ward', message: 'missing' },
      { file: 'theme.yaml', key: 'items.ward', message: 'unknown placeholder {meter} (it takes none)' },
      { file: 'theme.yaml', key: 'items.second_wind', message: 'missing' },
    ]);
    const meter = stubFiles();
    meter.theme.items.meter_ward = 'wardo {meters}';
    expect(checkTheme(meter).errors).toEqual([{ file: 'theme.yaml', key: 'items.meter_ward', message: 'unknown placeholder {meters} (it may use {meter})' }]);
  });

  it('wants the words for a choice turned back and for an item spent this reign', () => {
    const f = stubFiles();
    delete f.theme.lexicon.reprieved;
    f.theme.lexicon.item_used = 'usedo {item}';
    expect(checkTheme(f).errors).toEqual([
      { file: 'theme.yaml', key: 'lexicon.reprieved', message: 'missing' },
      { file: 'theme.yaml', key: 'lexicon.item_used', message: 'unknown placeholder {item} (it takes none)' },
    ]);
    const meter = stubFiles();
    meter.theme.lexicon.reprieved = '{item} unzibbo {meter}.';
    expect(checkTheme(meter).errors).toEqual([{ file: 'theme.yaml', key: 'lexicon.reprieved', message: 'unknown placeholder {meter} (it may use {item})' }]);
  });

  it('wants each meter to have a label of its own', () => {
    const f = stubFiles();
    f.theme.meters.power.label = 'FIZZ';
    expect(checkTheme(f).errors).toEqual([{ file: 'theme.yaml', key: 'meters', message: 'each meter needs a label of its own' }]);
  });

  it('refuses a rules block: themes cannot change the numbers', () => {
    const f = stubFiles();
    f.theme.rules = { stakes: 2 };
    const r = checkTheme(f);
    expect(r.theme).toBeNull();
    expect(r.errors).toEqual([{ file: 'theme.yaml', key: 'rules', message: 'themes cannot change the numbers: every theme plays the same rules' }]);
  });

  it('refuses a fifth meter, a thirteenth dilemma and a bad scene', () => {
    const f = stubFiles();
    f.theme.meters.luck = { label: 'Luck', noun: 'luck', empty: 'x', full: 'y' };
    f.theme.dilemmas.D13 = f.theme.dilemmas.D01;
    f.art.scenes.story = [{ situation: 'parade', count: 40 }];
    const r = checkTheme(f);
    expect(where(r.errors)).toEqual(['theme.yaml meters.luck', 'theme.yaml dilemmas.D13', 'art.yaml scenes.story.0.situation', 'art.yaml scenes.story.0.count']);
  });

  it('wants at least 8 epic ideas for major stories', () => {
    const f = stubFiles();
    f.theme.prompt.epics = f.theme.prompt.epics.slice(0, 7);
    expect(checkTheme(f).errors).toEqual([{ file: 'theme.yaml', key: 'prompt.epics', message: 'needs at least 8' }]);
    delete f.theme.prompt.epics;
    expect(checkTheme(f).errors).toEqual([{ file: 'theme.yaml', key: 'prompt.epics', message: 'missing' }]);
    f.theme.prompt.epics = [...stubFiles().theme.prompt.epics, ''];
    expect(checkTheme(f).errors).toEqual([{ file: 'theme.yaml', key: 'prompt.epics.8', message: 'must not be empty' }]);
  });

  it('wants the major story\'s words, each with its placeholders, and its two facts', () => {
    const f = stubFiles();
    delete f.theme.lexicon.major.inherited;
    f.theme.lexicon.major.behind = 'Zib {nth} farro, {title}.';
    f.theme.lexicon.major.typo = 'x';
    f.theme.lexicon.facts.chapter = 'Zib {nth} chappo.';
    f.theme.lexicon.facts.major = '{title} {epithets}';
    expect(checkTheme(f).errors).toEqual([
      { file: 'theme.yaml', key: 'lexicon.facts.major', message: 'unknown placeholder {epithets} (it may use {title}, {epithet})' },
      { file: 'theme.yaml', key: 'lexicon.major.inherited', message: 'missing' },
      { file: 'theme.yaml', key: 'lexicon.major.behind', message: 'unknown placeholder {title} (it may use {nth}, {chapter})' },
      { file: 'theme.yaml', key: 'lexicon.major.typo', message: 'unknown key' },
    ]);
    const none = stubFiles();
    delete none.theme.lexicon.major;
    expect(checkTheme(none).errors.map((e) => e.key)).toContain('lexicon.major.heading');
  });

  it('wants the theme\'s own major story whole: each keystone\'s and the finale\'s look one of the looks, kind a slot or a token, and which choice serves', () => {
    const good = checkTheme(stubFiles()).theme!.major_book[0]!;
    // Kinds given as a slot or as a token are both its slot.
    expect(good.chapters.map((c) => c.keystone.slot)).toEqual(['D01', 'D02', 'D03', 'D06', 'D11']);
    expect(good).toMatchObject({ book: 'big-zorp', finale: { slot: 'D10', serves: 'approve', won: 'The zorp nappo, happo.' }, relic: { name: 'Zorp Toofo' } });
    const f = stubFiles();
    const m = f.theme.major_book[0];
    m.extra = 1;
    m.chapters[1].keystone.look = 'dragon';
    m.chapters[2].keystone.kind = 'bribe';
    m.chapters[3].keystone.serves = 'maybe';
    delete m.chapters[4].brief;
    delete m.finale.costly;
    m.relic.name = 'The {name}';
    expect(checkTheme(f).errors).toEqual([
      { file: 'theme.yaml', key: 'major_book.0.extra', message: 'unknown key' },
      { file: 'theme.yaml', key: 'major_book.0.chapters.1.keystone.look', message: '"dragon" is not one of the looks' },
      { file: 'theme.yaml', key: 'major_book.0.chapters.2.keystone.kind', message: '"bribe" is neither a slot (D01 to D12) nor a dilemma\'s token' },
      { file: 'theme.yaml', key: 'major_book.0.chapters.3.keystone.serves', message: 'must be approve or refuse' },
      { file: 'theme.yaml', key: 'major_book.0.chapters.4.brief', message: 'missing' },
      { file: 'theme.yaml', key: 'major_book.0.finale.costly', message: 'missing' },
      { file: 'theme.yaml', key: 'major_book.0.relic.name', message: 'unknown placeholder {name} (it takes none)' },
    ]);
  });

  it('wants one or more major stories in the book, each of exactly five chapters, each with an id of its own', () => {
    const f = stubFiles();
    const [m] = f.theme.major_book;
    f.theme.major_book.push(structuredClone(m), { ...structuredClone(m), id: 'six', chapters: [...m.chapters, m.chapters[0]] });
    expect(checkTheme(f).errors).toEqual([
      { file: 'theme.yaml', key: 'major_book.1.id', message: '"big-zorp" is another major story\'s id too' },
      { file: 'theme.yaml', key: 'major_book.2.chapters', message: 'needs exactly 5 chapters, not 6' },
    ]);
    f.theme.major_book = [];
    expect(checkTheme(f).errors).toEqual([{ file: 'theme.yaml', key: 'major_book', message: 'needs at least 1' }]);
    delete f.theme.major_book;
    expect(checkTheme(f).errors).toEqual([{ file: 'theme.yaml', key: 'major_book', message: 'missing' }]);
  });

  it('lets a theme draw its own lines for a chapter won and the finale', () => {
    const f = stubFiles();
    f.art.scenes.chapter = [{ situation: 'crowd', pose: 'cheer', count: 3, mood: 'glory' }];
    f.art.scenes.finale = [{ situation: 'place', place: 'tower', mood: 'glory' }, { situation: 'pair', thing: 'prize' }];
    expect(checkTheme(f).errors).toEqual([]);
    expect(checkTheme(f).theme?.art?.scenes.finale).toHaveLength(2);
  });

  it('checks the text alone when asked, and wants art.yaml otherwise', () => {
    const { theme } = stubFiles();
    expect(checkTheme({ theme }, { text: true }).errors).toEqual([]);
    expect(checkTheme({ theme }, { text: true }).theme?.art).toBeNull();
    expect(checkTheme({ theme }).errors).toEqual([{ file: 'art.yaml', key: '', message: 'missing: a theme needs its art.yaml' }]);
  });
});
