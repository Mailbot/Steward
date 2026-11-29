// The model's answers, checked: fields clipped, a leaked token written out, echoed instructions
// refused, field names written into the plea refused, a story's part that repeats an earlier one
// refused, an unknown look or kind replaced, not_people filtered, and no name or request is no
// visitor at all.

import { describe, expect, it } from 'vitest';
import { LENGTHS, SLOTS, clip, parseAnswer, samePlea, seededRng, type Story } from '../src/index.ts';
import { stubTheme } from './helpers.ts';

const theme = stubTheme();
const rng = () => seededRng(2);
const answer = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ name: 'Ada', look: 'blob', request: 'Help us.', kind: 'zork_bork', ifApproved: 'Yes.', ifRefused: 'No.', ...over });
const zorp: Story = { id: 'sZ', title: 'The Zorp', premise: 'p', people: ['Bo'], entries: [], part: 4, touched: 0, resolved: false, ending: null };

describe('an answer', () => {
  it('is taken as written when it fits', () => {
    const v = parseAnswer(`Here it is: ${answer()} hope that helps`, 'petition', theme, rng())!;
    expect(v).toMatchObject({ kind: 'petition', name: 'Ada', look: 'blob', request: 'Help us.', slot: 'D02', ifApproved: 'Yes.', ifRefused: 'No.', remember: '', written: true });
  });

  it('is clipped to each field\'s length, at a word', () => {
    expect(clip('one two  three\nfour', 100)).toBe('one two three four');
    expect(clip('alpha beta gamma delta', 12)).toBe('alpha beta…');
    const v = parseAnswer(answer({ name: 'N'.repeat(60), request: 'word '.repeat(80) }), 'petition', theme, rng())!;
    expect(v.name).toHaveLength(LENGTHS.name);
    expect(v.request.length).toBeLessThanOrEqual(LENGTHS.request);
    expect(v.request.endsWith('…')).toBe(true);
  });

  it('has a leaked token written out as what it asks', () => {
    const v = parseAnswer(answer({ request: 'I beg you, flim_flam now.', ifApproved: 'The nim_nom went well.' }), 'petition', theme, rng())!;
    expect(v.request).toBe('I beg you, flim the flams now.');
    expect(v.ifApproved).toBe('The nom the nims went well.');
  });

  it('is refused when it echoes the instructions', () => {
    expect(parseAnswer(answer({ name: 'a memorable name, with a trade' }), 'petition', theme, rng())).toBeNull();
    expect(parseAnswer(answer({ request: 'What they ask, in a single sentence of their own.' }), 'petition', theme, rng())).toBeNull();
  });

  it('is refused when it writes its own field names into the plea, as a small model sometimes does', () => {
    const leaked = "ifApproved: the king's will is found, ifRefused: the war goes on, remember: the oak";
    expect(parseAnswer(answer({ request: leaked }), 'petition', theme, rng())).toBeNull();
    expect(parseAnswer(answer({ request: 'If approved: we feast.' }), 'petition', theme, rng())).toBeNull();
    // The words alone are no field names.
    expect(parseAnswer(answer({ request: 'Remember: the debt falls due if approved by spring.' }), 'petition', theme, rng())).not.toBeNull();
  });

  it('is refused as a story\'s next part when it only asks again what an earlier part asked', () => {
    const asked = (request: string) => ({ reign: 1, day: 2, asked: `Kael asked: ${request}`, approved: true, outcome: 'So it was.' });
    const story: Story = { ...zorp, part: 3, entries: [asked('We must ensure the soldiers are well-fed to hold the border.'), asked('Open the granaries to the villagers.')] };
    expect(parseAnswer(answer({ request: 'We must ensure the soldiers are well fed to hold the border!' }), 'story', theme, rng(), story)).toBeNull();
    expect(parseAnswer(answer({ request: 'open the granaries to the villagers' }), 'story', theme, rng(), story)).toBeNull();
    expect(parseAnswer(answer({ request: 'The border fort is burning; send water carts from the granaries.' }), 'story', theme, rng(), story)).not.toBeNull();
    // A petitioner has no story to repeat.
    expect(parseAnswer(answer({ request: 'Open the granaries to the villagers.' }), 'petition', theme, rng())).not.toBeNull();
  });

  it('says two pleas are the same when most of their words are shared', () => {
    expect(samePlea('Allow the royal granaries to be shared', 'allow the royal granaries to be shared!')).toBe(true);
    expect(samePlea('Allow the royal granaries to be shared among all', 'Allow the royal granaries to be shared among the villagers')).toBe(true);
    expect(samePlea('Allow the royal granaries to be shared', 'Burn the royal granaries before the enemy comes')).toBe(false);
    expect(samePlea('', 'anything')).toBe(false);
  });

  it('gets the engine\'s pick for an unknown look or kind', () => {
    const v = parseAnswer(answer({ look: 'dragon', kind: 'bribe' }), 'petition', theme, rng())!;
    expect(SLOTS).toContain(v.slot);
    expect(v.look).toBe(theme.dilemmas[v.slot].look);
    const blank = parseAnswer(answer({ ifApproved: '', ifRefused: '   ' }), 'petition', theme, rng())!;
    expect([blank.ifApproved, blank.ifRefused]).toEqual(['Ada yarps off.', 'Ada narps off.']);
  });

  it('keeps the theme\'s not_people, and the story\'s own name, out of its people', () => {
    const v = parseAnswer(answer({ title: 'The Zorp', premise: 'A zorp is loose.', remember: 'Zorps!', people: ['Zib', 'the zibhat', 'Wubs', 'Bo', 'The Zorp', '', 'Cy', 'Di', 'Ed', 'Flo'] }), 'seed', theme, rng())!;
    expect(v.kind).toBe('seed');
    expect(v.about).toEqual(['Bo', 'Cy', 'Di', 'Ed']);
    expect(v.remember).toBe('Zorps!');
  });

  it('is no visitor without a name or a request, or without JSON', () => {
    expect(parseAnswer(answer({ name: '' }), 'petition', theme, rng())).toBeNull();
    expect(parseAnswer(answer({ request: ' ' }), 'petition', theme, rng())).toBeNull();
    expect(parseAnswer('nonsense', 'petition', theme, rng())).toBeNull();
    expect(parseAnswer('{"name": broken', 'petition', theme, rng())).toBeNull();
  });

  it('is only a petition when a story it begins has no title', () => {
    const v = parseAnswer(answer({ title: '', premise: 'Something.', remember: 'Kept?' }), 'seed', theme, rng())!;
    expect(v).toMatchObject({ kind: 'petition', title: null, remember: '' });
  });
});

describe('an item', () => {
  it('is won only at a story\'s climax or on an echo', () => {
    const gift = { gift: 'approve', giftName: 'Ring', giftAbout: 'Shiny.' };
    expect(parseAnswer(answer(gift), 'petition', theme, rng(), undefined, 'ward')).toMatchObject({ gift: 'none', giftKind: null });
    expect(parseAnswer(answer(gift), 'story', theme, rng(), { ...zorp, part: 2 }, 'ward')).toMatchObject({ gift: 'none', giftKind: null });
    expect(parseAnswer(answer(gift), 'story', theme, rng(), zorp, 'steady_magic')).toMatchObject({ gift: 'approve', giftName: 'Ring', giftKind: 'steady_magic', part: 4, storyId: 'sZ' });
    expect(parseAnswer(answer({ ...gift, gift: 'refuse' }), 'echo', theme, rng(), zorp, 'second_wind')).toMatchObject({ gift: 'refuse', giftKind: 'second_wind' });
    expect(parseAnswer(answer({ ...gift, gift: 'none' }), 'echo', theme, rng(), zorp, 'second_wind')).toMatchObject({ gift: 'none', giftKind: null });
  });

  it('is of the kind the engine picked, whatever the answer says it is', () => {
    const won = (giftKind: string) => parseAnswer(answer({ gift: 'approve', giftName: 'Ring', giftKind }), 'story', theme, rng(), zorp, 'ward_wealth')!.giftKind;
    expect([won('ward'), won('second_wind'), won('wardo')]).toEqual(['ward_wealth', 'ward_wealth', 'ward_wealth']);
    // With no kind picked, a keepsake.
    expect(parseAnswer(answer({ gift: 'approve', giftName: 'Ring', giftKind: 'ward' }), 'story', theme, rng(), zorp)!.giftKind).toBe('keepsake');
  });

  it('is always won at a climax, approving if the model said neither; and not without a name', () => {
    expect(parseAnswer(answer({ gift: 'maybe', giftName: 'Ring' }), 'story', theme, rng(), zorp)!.gift).toBe('approve');
    expect(parseAnswer(answer({ gift: 'maybe', giftName: 'Ring' }), 'echo', theme, rng(), zorp)!.gift).toBe('none');
    expect(parseAnswer(answer({ gift: 'approve', giftName: '' }), 'story', theme, rng(), zorp)!.gift).toBe('none');
  });
});

describe('news', () => {
  it('looks as the theme\'s news looks, with no outcomes', () => {
    const v = parseAnswer(JSON.stringify({ name: 'Pip', request: 'It rained.' }), 'news', theme, rng())!;
    expect(v).toMatchObject({ kind: 'news', look: 'blub', ifApproved: '', ifRefused: '', remember: '' });
  });
});
