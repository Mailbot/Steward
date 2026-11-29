// The fantasy theme, word for word: the book of petitioners, how a reign ends, what items are said
// to do, what the model is told, and the model's answers checked in the fantasy's own words.

import { describe, expect, it } from 'vitest';
import {
  SLOTS,
  bookVisitor,
  buildRequest,
  decide,
  ITEM_KINDS,
  endText,
  fill,
  itemText,
  newRealm,
  parseAnswer,
  seededRng,
  systemMessage,
  type Visitor,
} from '@steward/engine';
import { findTheme } from '../src/play.ts';

const fantasy = findTheme('fantasy');

describe('the fantasy book', () => {
  it('holds a petitioner for every request, each with their look', () => {
    const book = SLOTS.map((s) => [fantasy.dilemmas[s].token, fantasy.dilemmas[s].book.name, fantasy.dilemmas[s].look].join(' / '));
    expect(book).toEqual([
      'mend_bridge / Mason Bertil / smith',
      'salt_charter / Guildmaster Orrin / merchant',
      'pardon_poachers / Goodwife Hettie / farmer',
      'open_school / Magister Hollin / wizard',
      'fell_grove / Captain Brannoch / soldier',
      'joust / Lord Aldous Fane / noble',
      'ban_seers / Abbot Corwin / priest',
      'clip_coins / Mintmaster Ebbe / rogue',
      'healing_house / Old Mother Wren / elder',
      'wake_golem / Alchemist Ysolde / wizard',
      'silver_spears / Armourer Gauld / smith',
      'winter_stores / Little Pip / child',
    ]);
  });

  it('sends them off as before', () => {
    const v = bookVisitor(fantasy, 'D01');
    expect(v.request).toBe('The bridge sags a little more every market day, Majesty. One cart too many and we all go swimming.');
    expect([v.ifApproved, v.ifRefused]).toEqual(['Mason Bertil bows low and leaves content.', 'Mason Bertil leaves the hall, disappointed.']);
  });
});

describe('the end of a fantasy reign', () => {
  it('is told in the meter\'s own words, and remembered', () => {
    const s = newRealm();
    s.reign.meters.people = 1;
    s.reign.current = { ...bookVisitor(fantasy, 'D01'), id: 'v1' } as Visitor;
    const after = decide(s, false, fantasy).state;
    expect(endText(fantasy, after.reign.end!)).toBe('The people left, village by village, until you ruled a kingdom of empty roads.');
    expect(after.world.facts.at(-1)!.text).toBe('The 1st ruler reigned 1 days. The people left, village by village, until you ruled a kingdom of empty roads.');
    expect(fill(fantasy.lexicon.over.text, { end: 'X.', nth: '3rd', days: 12 })).toBe('X. The 3rd ruler reigned 12 days. The realm remembers.');
  });
});

describe('fantasy items', () => {
  it('are said to do what they do', () => {
    expect(ITEM_KINDS.map((k) => itemText(fantasy, k))).toEqual([
      'steadies the treasury',
      'steadies the people',
      'steadies the army',
      'steadies the magic',
      'once a reign, rescues the treasury from the brink',
      'once a reign, rescues the people from the brink',
      'once a reign, rescues the army from the brink',
      'once a reign, rescues the magic from the brink',
      'once a reign, keeps a bar from its edge',
      'once a reign, undoes a blunder that would lose you the throne',
      'part of the tale',
    ]);
    expect(fill(fantasy.lexicon.saved, { item: 'Old Ward', meter: 'gold' })).toBe('Old Ward kept your gold from ruin.');
    expect(fill(fantasy.lexicon.reprieved, { item: 'The Hourglass' })).toBe('The Hourglass undid that blunder. The throne is still yours.');
    expect(fantasy.lexicon.item_used).toBe('spent this reign');
  });

  it('are told to the model at a climax, which names one to fit', () => {
    const s = newRealm();
    const story = { id: 'sA', title: 'The Bell', premise: 'A bell rings.', people: [], entries: [], part: 4, touched: 0, resolved: false, ending: null };
    const user = buildRequest(fantasy, 'story', { world: s.world, reign: s.reign, story, avoid: [], gift: 'ward_wealth' }, seededRng(1)).user;
    expect(user).toContain('One choice wins the crown something (a relic, an ally\'s token, a blessing). What it does: once a reign, rescues the treasury from the brink.');
  });
});

describe('what the fantasy model is told', () => {
  it('opens with the kingdom, the same every time', () => {
    const sys = systemMessage(fantasy);
    expect(sys.split('\n').slice(0, 4)).toEqual([
      'You write for The Crooked Crown: a whimsical fantasy kingdom.',
      'Each day one visitor comes to the throne room, before the ruler, who approves or refuses their request. Keep names, places and events consistent with what the realm remembers.',
      'Give each new visitor a plain, memorable name (not alliterative, not a jester).',
      'The ruler keeps four meters: Gold, People, Army, Magic. A meter at 0 or 10 ends a reign.',
    ]);
  });

  it('tells a petitioner which ruler, without the realm\'s memory, and offers what was not asked lately', () => {
    const s = newRealm();
    s.world.reign = 2;
    s.world.items.push({ name: 'Moonwell Chalice', about: '', kind: 'steady_magic', tick: 1 });
    s.world.facts.push({ text: 'The lake bell rang.', about: [], tick: 1 });
    const alone = buildRequest(fantasy, 'petition', { world: s.world, reign: s.reign, avoid: ['D01', 'D02'] }, seededRng(3)).user;
    expect(alone).toContain('THE REALM NOW: the 2nd ruler. Gold 5/10, People 5/10, Army 5/10, Magic 5/10.');
    expect(alone).toContain('a memorable name, with a trade or a title');
    expect(alone).not.toContain('REMEMBERS');
    expect(alone).not.toContain('Moonwell');
    expect(alone).not.toContain('mend_bridge (');
    expect(alone).not.toContain('salt_charter (');
    const news = buildRequest(fantasy, 'news', { world: s.world, reign: s.reign, avoid: [] }, seededRng(3)).user;
    expect(news).toMatch(/^WRITE: a herald's news, no request: something that has happened in the realm/);
    expect(news).toContain('THE CROWN HOLDS: Moonwell Chalice.');
    expect(news).toContain('THE REALM REMEMBERS:\n- The lake bell rang.');
  });
});

describe('fantasy answers, checked', () => {
  const rng = () => seededRng(2);

  it('have a leaked token written out as what it asks', () => {
    const leak = parseAnswer('{"name":"Tod","look":"smith","request":"I beg for salt_charter, sire.","kind":"salt_charter","ifApproved":"a","ifRefused":"b"}', 'petition', fantasy, rng());
    expect(leak?.request).toBe('I beg for sell one guild the sole right to trade salt, sire.');
    const joust = parseAnswer('{"name":"Ada","look":"wizard","request":"Hold the joust!","kind":"joust","ifApproved":"a","ifRefused":"b"}', 'petition', fantasy, rng());
    expect(joust?.request).toBe('Hold the hold a great jousting tournament in the capital!');
  });

  it('begin a story as written, with the ruler and the crown kept out of its people', () => {
    const seed = parseAnswer(
      JSON.stringify({ name: 'Sir Bram', look: 'soldier', request: 'Let me hunt the beast.', kind: 'salt_charter', ifApproved: 'He rides out.', ifRefused: 'He sulks.', remember: 'Bram hunts the beast.', title: 'The Beast', premise: 'A beast stalks the hills.', people: ['Sir Bram', 'the King', 'Your Majesty', 'the crown', 'the hills'] }),
      'seed',
      fantasy,
      rng(),
    );
    expect(seed).toMatchObject({ kind: 'seed', title: 'The Beast', slot: 'D02', about: ['Sir Bram', 'the hills'] });
  });

  it('are the game\'s own when not on its lists', () => {
    const odd = parseAnswer('{"name":"Ada","look":"dragon","request":"Gold!","kind":"bribe","ifApproved":"","ifRefused":""}', 'petition', fantasy, rng())!;
    expect(fantasy.looks).toContain(odd.look);
    expect([odd.ifApproved, odd.ifRefused]).toEqual(['Ada leaves, well pleased.', 'Ada leaves without a word.']);
  });
});
