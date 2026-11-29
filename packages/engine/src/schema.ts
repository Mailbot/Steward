// The shape of the model's answer for each kind of visitor. Each kind asks only for the fields it
// uses, which keeps the answer short: news is a name and the news. The enums (looks, what a
// request asks for) are the active theme's words, never the engine's ids. An item to be won is
// only named and described: what it does is the engine's pick, told to the model in the task. A
// chapter story's climax also says which choice serves the chapter. A major story's outline has a
// shape of its own: five chapters exactly, each with its keystone, then the finale and the relic.

import { SLOTS } from './dilemmas.ts';
import type { JsonSchema } from './ports.ts';
import type { Theme } from './theme.ts';
import { LIMITS, type VisitorKind } from './world.ts';

const text = { type: 'string' } as const;
const SERVES = { type: 'string', enum: ['approve', 'refuse'] } as const;

const looks = (theme: Theme) => ({ type: 'string', enum: theme.looks });
const kinds = (theme: Theme) => ({ type: 'string', enum: SLOTS.map((s) => theme.dilemmas[s].token) });

/** The fields asked of a kind; `climax`: a story's last part, which also wins an item; `serves`: a
 * chapter story's climax, which also says which choice serves the chapter. */
export function schemaFor(theme: Theme, kind: VisitorKind, climax = false, serves = false): JsonSchema {
  if (kind === 'news') return object({ name: text, request: text }, ['name', 'request']);
  const props: Record<string, unknown> = {
    name: text,
    look: looks(theme),
    request: text,
    kind: kinds(theme),
    ifApproved: text,
    ifRefused: text,
  };
  const required = Object.keys(props);
  if (kind === 'petition') return object(props, required);
  props.remember = text;
  required.push('remember');
  if (kind === 'seed') {
    Object.assign(props, { title: text, premise: text, people: { type: 'array', items: text } });
    required.push('title', 'premise', 'people');
  }
  const gifts = (kind === 'story' && climax) || kind === 'echo';
  if (gifts) {
    Object.assign(props, {
      gift: { type: 'string', enum: kind === 'echo' ? ['approve', 'refuse', 'none'] : ['approve', 'refuse'] },
      giftName: text,
      giftAbout: text,
    });
    required.push(...(kind === 'echo' ? ['gift'] : ['gift', 'giftName', 'giftAbout']));
  }
  if (kind === 'story' && climax && serves) {
    props.serves = SERVES;
    required.push('serves');
  }
  return object(props, required);
}

/** A major story's outline, in the order a small model should think it through: what it is and
 * how it is announced, the chapters that build to the finale, then what finishing it earns. */
export function outlineSchema(theme: Theme): JsonSchema {
  const visitor = { name: text, look: looks(theme), request: text, kind: kinds(theme), serves: SERVES };
  const keystone = object(visitor, Object.keys(visitor));
  const chapter = object({ title: text, brief: text, keystone }, ['title', 'brief', 'keystone']);
  const finale = { ...visitor, won: text, costly: text };
  const props = {
    title: text,
    premise: text,
    opening: text,
    chapters: { type: 'array', items: chapter, minItems: LIMITS.chapters, maxItems: LIMITS.chapters },
    finale: object(finale, Object.keys(finale)),
    epithet: text,
    relic: object({ name: text, about: text }, ['name', 'about']),
  };
  return object(props, Object.keys(props));
}

function object(properties: Record<string, unknown>, required: string[]): JsonSchema {
  return { type: 'object', properties, required };
}
