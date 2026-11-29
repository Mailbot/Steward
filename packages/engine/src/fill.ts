// Template text: `{slot}` placeholders, filled strictly. A slot with no value, or a brace that opens
// no slot, is an error where it is made, never a stray brace in a prompt or on a screen. Also the
// small number words templates are filled with ("3rd", "IV").

const SLOT = /\{([A-Za-z_][A-Za-z0-9_]*)\}/g;

/** The placeholders in `template`, in order. Throws on a brace that is not part of one. */
export function placeholders(template: string): string[] {
  const names: string[] = [];
  const rest = template.replace(SLOT, (_, name: string) => {
    names.push(name);
    return '';
  });
  if (/[{}]/.test(rest)) throw new Error(`a stray brace in "${template}"`);
  return names;
}

/** `template` with every `{slot}` replaced by its value. Throws on a slot it was not given. */
export function fill(template: string, slots: Readonly<Record<string, string | number | null | undefined>>): string {
  placeholders(template);
  return template.replace(SLOT, (_, name: string) => {
    if (!Object.hasOwn(slots, name)) throw new Error(`unknown slot {${name}} in "${template}"`);
    const v = slots[name];
    if (v === undefined || v === null) throw new Error(`unfilled slot {${name}} in "${template}"`);
    return String(v);
  });
}

/** "1st", "2nd", "3rd", "11th". */
export function ordinal(n: number): string {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${suffix}`;
}

/** "IV"; numbers it cannot write (0, 4000) stay as they are. */
export function roman(n: number): string {
  if (!Number.isInteger(n) || n <= 0 || n >= 4000) return String(n);
  let out = '';
  let left = n;
  for (const [v, s] of ROMAN) {
    for (; left >= v; left -= v) out += s;
  }
  return out;
}

const ROMAN: readonly [number, string][] = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
  [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
];

/** A ruler's number, as the theme writes them. */
export function numeral(n: number, style: 'roman' | 'arabic'): string {
  return style === 'roman' ? roman(n) : String(n);
}

/** "the realm" to "The realm". */
export function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
