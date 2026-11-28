import { describe, expect, it } from 'vitest';
import { json, markdown } from '../src/card/markdown.ts';
import { readCard } from '../src/card/read.ts';
import { bare, calderwyn, hesperwick } from './helpers.ts';

describe('the card as Markdown', () => {
  it('has the name, the motto, the facts as a table, the seats and the history, and ends with the link', () => {
    const text = markdown(calderwyn(), 'https://card.eurth.org/?c=1.abc');
    const lines = text.split('\n');
    expect(lines[0]).toBe('# Kingdom of Calderwyn');
    expect(text).toContain('*By tide and by lantern*');
    expect(text).toContain('| Fact | Value |\n| --- | --- |\n| Capital | Haldermouth |');
    expect(text).toContain('| Population | 12\\.5 million |');
    expect(text).toMatch(/\n## The Moot: \d+ seats\n/);
    expect(text).toMatch(/\n- [^\n]+: \d+\n/);
    expect(text).toMatch(/\n## [^\n]+\n\n- \*\*\d+[^*]*\*\*: /);
    expect(text.trimEnd().endsWith('[Kingdom of Calderwyn as a country fact card](https://card.eurth.org/?c=1.abc)')).toBe(true);
    expect(text.endsWith('\n')).toBe(true);
  });

  it('is short for a short card, and has no link unless one is given', () => {
    expect(markdown(bare())).toBe('# Nowhere\n');
    expect(markdown(hesperwick())).not.toContain('](');
    expect(markdown(readCard({}))).toBe('# Unnamed nation\n');
  });

  it('writes what a profile holds literally: nothing typed turns into markup', () => {
    const hostile = '**bold** [x](https://example.org) | <b>';
    const data = readCard({
      meta: { nation: hostile },
      identity: { motto: hostile, capital: hostile },
      seats: { chamber: hostile, total: 10, parties: [{ name: hostile, seats: 10 }] },
      timeline: { title: hostile, events: [{ year: 1200, title: hostile }] },
    });
    const text = markdown(data, 'https://card.eurth.org/');
    expect(text).not.toContain('**bold**');
    expect(text).not.toContain('[x](');
    expect(text).not.toContain('<b>');
    // The only link is the card's own.
    expect(text.match(/\]\(/g)).toHaveLength(1);
    // A pipe from the profile can't add a column.
    for (const row of text.split('\n').filter((line) => line.startsWith('| '))) expect(row.replace(/\\\|/g, '').match(/\|/g), row).toHaveLength(3);
  });
});

describe('the card as JSON', () => {
  it('is the card’s facts, seats and events, with its link', () => {
    const out = JSON.parse(json(calderwyn(), 'https://card.eurth.org/?c=1.abc')) as Record<string, any>;
    expect(out.name).toBe('Kingdom of Calderwyn');
    expect(out.commonName).toBe('Calderwyn');
    expect(out.facts[0]).toEqual({ id: 'capital', label: 'Capital', value: 'Haldermouth' });
    expect(out.seats.parties[0]).toEqual({ name: expect.any(String), seats: expect.any(Number) });
    expect(out.timeline.events[0]).toEqual({ year: expect.any(Number), title: expect.any(String) });
    expect(out.sections).toHaveLength(16);
    expect(out.link).toBe('https://card.eurth.org/?c=1.abc');
  });

  it('leaves the pictures to the profile file, and leaves out what a card lacks', () => {
    const text = json(calderwyn());
    expect(text).not.toContain('<svg');
    const small = JSON.parse(json(bare())) as Record<string, unknown>;
    expect(small).toEqual({ name: 'Nowhere', facts: [], sections: [] });
  });
});
