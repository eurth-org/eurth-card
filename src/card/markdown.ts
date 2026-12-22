// The card as text to take elsewhere: Markdown, which the Eurth forum and most wikis take, and
// JSON, for other tools and spreadsheets. Both say what the card says, in the card's order, and
// end with the link that brings the card back.
//
// Everything in a card came from a profile or a link, so it is someone else's text: in Markdown
// every piece of it is written literally, and can't turn into markup.

import { markdownTable, markdownText } from '@eurth/style';
import { facts } from './facts.ts';
import * as format from './format.ts';
import { displayName, timelineEra, type CardData } from './model.ts';

/** The card as Markdown: the name, the motto, the facts as a table, the seats and the history. */
export function markdown(data: CardData, link?: string): string {
  const parts: string[] = [`# ${markdownText(displayName(data))}`];
  if (data.motto) parts.push(`*${markdownText(data.motto)}*`);

  const rows = facts(data).map((fact) => [fact.label, fact.value]);
  if (rows.length) parts.push(markdownTable(['Fact', 'Value'], rows));

  const seats = data.seats;
  if (seats) {
    const count = `${format.group(seats.total)} ${seats.total === 1 ? 'seat' : 'seats'}`;
    const lines = [`## ${markdownText(seats.chamber ?? 'Legislature')}: ${count}`];
    const held = seats.parties.reduce((sum, party) => sum + party.seats, 0);
    const from = [seats.election, seats.system].filter((part): part is string => Boolean(part)).map(markdownText);
    if (from.length) lines.push(from.join(', '));
    if (seats.parties.length) {
      const list = seats.parties.map((party) => `- ${markdownText(party.name)}: ${format.group(party.seats)}`);
      if (seats.total > held) list.push(`- Other seats: ${format.group(seats.total - held)}`);
      lines.push(list.join('\n'));
    }
    parts.push(lines.join('\n\n'));
  }

  const timeline = data.timeline;
  if (timeline?.events.length) {
    const list = timeline.events.map((event) => `- **${markdownText(format.year(event.year, timelineEra(data)))}**: ${markdownText(event.title)}`);
    parts.push(`## ${markdownText(timeline.title ?? 'History')}\n\n${list.join('\n')}`);
  }

  if (link) parts.push(`[${markdownText(displayName(data))} as a country fact card](${link})`);
  return `${parts.join('\n\n')}\n`;
}

/**
 * The card as JSON: the facts as the card words them, the seats and the events as numbers and
 * names. The flag and the arms are left out, since the profile file is where pictures travel.
 */
export function json(data: CardData, link?: string): string {
  const out = {
    name: displayName(data),
    commonName: data.commonName,
    motto: data.motto,
    facts: facts(data).map((fact) => ({ id: fact.id, label: fact.label, value: fact.value })),
    seats: data.seats && {
      chamber: data.seats.chamber,
      total: data.seats.total,
      system: data.seats.system,
      election: data.seats.election,
      parties: data.seats.parties.map((party) => ({ name: party.name, seats: party.seats })),
    },
    timeline: data.timeline && { title: data.timeline.title, events: data.timeline.events },
    sections: data.filled,
    link,
  };
  return `${JSON.stringify(out, null, 2)}\n`;
}
