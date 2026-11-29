// The tuning knobs, read from the environment: STEWARD_QUEUE, STEWARD_STALL_MS, STEWARD_NUM_PREDICT
// (by kind) and STEWARD_KEEP_ALIVE; STEWARD_DIFFICULTY, a new realm's difficulty;
// STEWARD_MIN_ANSWER_MS, the least time before an answer is taken; and STEWARD_PAUSE_MINUTES, the
// pause once no one plays. Each one unset or blank is its default; each one that cannot be read is
// said in one log line, and its default is used.

import { describe, expect, it } from 'vitest';
import { memoryLogger, numPredictText, parseKeepAlive, parseNumPredict, readConfig } from '../src/index.ts';

const read = (env: Record<string, string>) => {
  const log = memoryLogger();
  const c = readConfig(env, { webRoot: '/app/web', log });
  return { knobs: { queue: c.queue, stallMs: c.stallMs, numPredict: c.numPredict, keepAlive: c.keepAlive }, lines: log.lines };
};

/** `n` tokens for every kind of visitor; a major story's outline keeps its own unless given. */
const each = (n: number, major = 1000) => ({ petition: n, seed: n, story: n, echo: n, news: n, major });

describe('the tuning knobs', () => {
  it('are their defaults when unset or blank', () => {
    const want = { queue: 3, stallMs: 15000, numPredict: each(420), keepAlive: '30m' };
    expect(read({})).toEqual({ knobs: want, lines: [] });
    expect(read({ STEWARD_QUEUE: ' ', STEWARD_STALL_MS: '', STEWARD_NUM_PREDICT: '  ', STEWARD_KEEP_ALIVE: '' })).toEqual({ knobs: want, lines: [] });
  });

  it('are read when they are what they should be', () => {
    const r = read({ STEWARD_QUEUE: '5', STEWARD_STALL_MS: '30000', STEWARD_NUM_PREDICT: 'petition=160, news=80', STEWARD_KEEP_ALIVE: '2h' });
    expect(r).toEqual({ knobs: { queue: 5, stallMs: 30000, numPredict: { ...each(420), petition: 160, news: 80 }, keepAlive: '2h' }, lines: [] });
  });

  it('give tokens to every kind with a number alone, and to the kinds named after it', () => {
    expect(parseNumPredict('300')).toEqual(each(300));
    expect(parseNumPredict('news=80,300')).toEqual({ ...each(300), news: 80 });
    expect(parseNumPredict('story=600,')).toEqual({ ...each(420), story: 600 });
  });

  it('give a major story\'s outline its own tokens, which a number alone leaves at 1000', () => {
    expect(parseNumPredict('major=1500')).toEqual(each(420, 1500));
    expect(parseNumPredict('200,major=900')).toEqual(each(200, 900));
    expect(parseNumPredict('4096')).toEqual(each(4096, 1000));
    expect(parseNumPredict('major=8')).toBeNull();
  });

  it('keep the model loaded for a duration, or for whole seconds (-1: for good)', () => {
    expect(parseKeepAlive('1h30m')).toBe('1h30m');
    expect(parseKeepAlive('90s')).toBe('90s');
    expect(parseKeepAlive('-1')).toBe(-1);
    expect(parseKeepAlive('0')).toBe(0);
    expect(parseKeepAlive('300')).toBe(300);
    expect(parseKeepAlive('forever')).toBeNull();
    expect(parseKeepAlive('30 minutes')).toBeNull();
  });

  it('fall back to their defaults, each with a log line, when they cannot be read', () => {
    const r = read({ STEWARD_QUEUE: '0', STEWARD_STALL_MS: '50', STEWARD_NUM_PREDICT: 'petition=160,boat=10', STEWARD_KEEP_ALIVE: 'forever' });
    expect(r.knobs).toEqual({ queue: 3, stallMs: 15000, numPredict: each(420), keepAlive: '30m' });
    expect(r.lines).toEqual([
      'warn STEWARD_STALL_MS=50 is not a whole number from 100 to 600000; using 15000',
      'warn STEWARD_QUEUE=0 is not a whole number from 1 to 10; using 3',
      'warn STEWARD_NUM_PREDICT=petition=160,boat=10 is not <kind>=<tokens>, comma-separated (kinds petition, seed, story, echo, news, major; 16 to 4096 tokens; a number alone for every visitor); using 420 for every visitor, major=1000',
      'warn STEWARD_KEEP_ALIVE=forever is not a duration such as 30m or 2h, or whole seconds (-1: for good); using 30m',
    ]);
  });

  it('refuse a count too small, too big or not a number, and a queue that is not a whole number up to 10', () => {
    for (const bad of ['petition=8', 'news=5000', 'seed=lots', 'petition', '=80', 'petition=1.5']) expect([bad, parseNumPredict(bad)]).toEqual([bad, null]);
    for (const bad of ['three', '11', '2.5', '-1']) expect(read({ STEWARD_QUEUE: bad }).knobs.queue).toBe(3);
    expect(read({ STEWARD_QUEUE: '10' }).knobs.queue).toBe(10);
    expect(read({ STEWARD_QUEUE: '1' }).knobs.queue).toBe(1);
  });

  it('are said back as they would be set', () => {
    const n = parseNumPredict('petition=160,news=80')!;
    expect(numPredictText(n)).toBe('petition=160,seed=420,story=420,echo=420,news=80,major=1000');
    expect(parseNumPredict(numPredictText(n))).toEqual(n);
    expect(numPredictText(each(420))).toBe('420 for every visitor, major=1000');
  });
});

describe('the difficulty', () => {
  const difficulty = (env: Record<string, string>) => {
    const log = memoryLogger();
    return { difficulty: readConfig(env, { webRoot: '/app/web', log }).difficulty, lines: log.lines };
  };

  it('is normal when unset or blank, and read when it is easy, normal or hard', () => {
    expect(difficulty({})).toEqual({ difficulty: 'normal', lines: [] });
    expect(difficulty({ STEWARD_DIFFICULTY: '  ' })).toEqual({ difficulty: 'normal', lines: [] });
    for (const level of ['easy', 'normal', 'hard']) expect(difficulty({ STEWARD_DIFFICULTY: level })).toEqual({ difficulty: level, lines: [] });
    expect(difficulty({ STEWARD_DIFFICULTY: ' hard ' }).difficulty).toBe('hard');
  });

  it('falls back to normal, with a log line, when it is anything else', () => {
    for (const bad of ['extreme', 'Hard', '2']) {
      expect(difficulty({ STEWARD_DIFFICULTY: bad })).toEqual({ difficulty: 'normal', lines: [`warn STEWARD_DIFFICULTY=${bad} is not one of easy, normal, hard; using normal`] });
    }
  });
});

describe('the least time before an answer', () => {
  const least = (env: Record<string, string>) => {
    const log = memoryLogger();
    return { ms: readConfig(env, { webRoot: '/app/web', log }).minAnswerMs, lines: log.lines };
  };

  it('is none unless set, and read in milliseconds up to a minute', () => {
    expect(least({})).toEqual({ ms: 0, lines: [] });
    expect(least({ STEWARD_MIN_ANSWER_MS: '3000' })).toEqual({ ms: 3000, lines: [] });
  });

  it('falls back to none, with a log line, when it cannot be read', () => {
    expect(least({ STEWARD_MIN_ANSWER_MS: '2s' })).toEqual({ ms: 0, lines: ['warn STEWARD_MIN_ANSWER_MS=2s is not a whole number from 0 to 60000; using 0'] });
  });
});

describe('the pause', () => {
  const pause = (env: Record<string, string>) => {
    const log = memoryLogger();
    return { ms: readConfig(env, { webRoot: '/app/web', log }).pauseAfterMs, lines: log.lines };
  };

  it('never comes unless set, and is read in minutes, up to a day', () => {
    expect(pause({})).toEqual({ ms: 0, lines: [] });
    expect(pause({ STEWARD_PAUSE_MINUTES: '10' })).toEqual({ ms: 600000, lines: [] });
    expect(pause({ STEWARD_PAUSE_MINUTES: 'soon' })).toEqual({ ms: 0, lines: ['warn STEWARD_PAUSE_MINUTES=soon is not a whole number from 0 to 1440; using 0'] });
  });
});

describe('the echo', () => {
  const echo = (env: Record<string, string>) => {
    const log = memoryLogger();
    return { odds: readConfig(env, { webRoot: '/app/web', log }).echo, lines: log.lines };
  };

  it('is soft unless set: a third of petitioners, two thirds when strong, none when off', () => {
    expect(echo({})).toEqual({ odds: 1 / 3, lines: [] });
    expect(echo({ STEWARD_ECHO: 'strong' }).odds).toBe(2 / 3);
    expect(echo({ STEWARD_ECHO: 'off' }).odds).toBe(0);
    expect(echo({ STEWARD_ECHO: 'loud' })).toEqual({ odds: 1 / 3, lines: ['warn STEWARD_ECHO=loud is not one of off, soft, strong; using soft'] });
  });
});
