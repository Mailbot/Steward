// The soft echo: a petitioner may be told what the Steward is working on, to let it show in their
// own concern without naming it. Only a petitioner, only when there is work, and only as often as
// the scheduler is set to; with no work, the scheduler draws nothing, so play is as before.

import { describe, expect, it } from 'vitest';
import { ECHO_TASK, Scheduler, buildRequest, fill, newRealm, seededRng, succeed, type WriteRequest } from '../src/index.ts';
import { ManualClock, ScriptWriter, stubTheme, visitor } from './helpers.ts';

const theme = stubTheme();
const WORK = 'Build a website for the bakery, running the tests';

describe('a petitioner', () => {
  it('is told of the work in the realm\'s words, to echo it without naming it', () => {
    const s = newRealm();
    const told = buildRequest(theme, 'petition', { world: s.world, reign: s.reign, avoid: [], work: WORK }, seededRng(1)).user;
    expect(told).toContain(fill(ECHO_TASK, { steward: theme.lexicon.work.steward, work: WORK, realm: theme.lexicon.realm }));
    expect(buildRequest(theme, 'petition', { world: s.world, reign: s.reign, avoid: [] }, seededRng(1)).user).not.toContain('ECHO SOFTLY');
  });

  it('is the only kind told of it', () => {
    const s = newRealm();
    expect(buildRequest(theme, 'news', { world: s.world, reign: s.reign, avoid: [], work: WORK }, seededRng(1)).user).not.toContain('ECHO SOFTLY');
  });
});

describe('the scheduler', () => {
  async function asked(echo: number, work: string | null): Promise<WriteRequest[]> {
    const seen: WriteRequest[] = [];
    const writer = new ScriptWriter((req) => {
      seen.push(req);
      return null;
    });
    const sch = new Scheduler({ theme, writer, clock: new ManualClock(), rng: seededRng(4), state: newRealm(), target: 6, echo });
    sch.setWork(work);
    sch.start();
    await sch.idle();
    sch.stop();
    return seen.filter((r) => r.kind === 'petition');
  }

  it('echoes the work in about as many petitions as it is set to, and in none without work', async () => {
    const always = await asked(1, WORK);
    expect(always.length).toBeGreaterThan(3);
    expect(always.every((r) => r.user.includes('ECHO SOFTLY'))).toBe(true);
    expect((await asked(0, WORK)).some((r) => r.user.includes('ECHO SOFTLY'))).toBe(false);
    expect((await asked(1, null)).some((r) => r.user.includes('ECHO SOFTLY'))).toBe(false);
  });
});

describe("a Steward's report", () => {
  it('goes back ahead of the rest at a succession, not among the news', () => {
    const s = newRealm();
    const report = visitor({ id: 'vR', kind: 'news', name: 'Steward Flimbo', steward: 's1' });
    s.reign.current = report;
    s.queue.ahead.news = visitor({ id: 'vN', kind: 'news' });
    const after = succeed(s, stubTheme());
    expect(after.queue.ahead.steward?.id).toBe('vR');
    expect(after.queue.ahead.news?.id).toBe('vN');
  });

  it('keeps a report ahead when it does not know its session', () => {
    const s = newRealm();
    s.reign.current = visitor({ id: 'vR', kind: 'news', name: 'Steward Flimbo', steward: '' });
    expect(succeed(s, stubTheme()).queue.ahead.steward?.id).toBe('vR');
  });
});
