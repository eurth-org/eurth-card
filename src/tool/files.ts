// Picking and dropping profile files, several at a time. @eurth/profile's own `pickProfile` and
// `profileDrop` take one file, as the other tools need; Card gathers a nation's files into one,
// so its picker and its drop take as many as the nation has. Each file is still read and checked
// by @eurth/profile's `readProfileFile`: size first, then the JSON, then the schema.

import { readProfileFile, type EurthProfile } from '@eurth/profile';
import { MAX_FILES, type Refusal } from '../card/gather.ts';

export interface Picked {
  /** The files that are profiles, in the order they were given. */
  profiles: EurthProfile[];
  /** The files that could not be used, each with the reason. */
  refused: Refusal[];
}

/** Reads the files as profiles. Never rejects: a file that can't be used is listed, not thrown. */
export async function readFiles(files: readonly File[]): Promise<Picked> {
  if (files.length > MAX_FILES) {
    return { profiles: [], refused: [{ name: '', message: `That is more than ${MAX_FILES} files. Pick only your nation's profile files, which end in .eurth.json.` }] };
  }
  const results = await Promise.all(files.map((file) => readProfileFile(file)));
  const picked: Picked = { profiles: [], refused: [] };
  results.forEach((result, index) => {
    if (result.ok) picked.profiles.push(result.profile);
    else picked.refused.push({ name: files[index]?.name ?? '', message: result.errors[0]?.message ?? "That file isn't a nation profile." });
  });
  return picked;
}

/**
 * Asks for the nation's profile files: one, or several picked together. Call it from a click.
 * Null when the dialogue is closed with nothing picked.
 */
export function pickProfiles(): Promise<Picked | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.multiple = true;
    input.hidden = true;
    const finish = (result: Picked | null) => {
      input.remove();
      resolve(result);
    };
    input.addEventListener(
      'change',
      () => {
        const files = Array.from(input.files ?? []);
        if (files.length) void readFiles(files).then(finish);
        else finish(null);
      },
      { once: true },
    );
    input.addEventListener('cancel', () => finish(null), { once: true });
    // In the page, so that the change event arrives in every browser.
    document.body.append(input);
    input.click();
  });
}

const dragged = (event: Event): DataTransfer | null => {
  const transfer = (event as DragEvent).dataTransfer ?? null;
  return transfer && Array.from(transfer.types ?? []).includes('Files') ? transfer : null;
};

/**
 * Takes profile files dropped on the element, or on the whole window. A drag that carries no
 * file (text, a link, a picture from the page) is left alone. Gives back how to stop listening.
 */
export function profilesDrop(element: HTMLElement | Window | Document, onfiles: (picked: Picked) => void): () => void {
  const over = (event: Event) => {
    const transfer = dragged(event);
    if (!transfer) return;
    // Without this the browser would open the file instead of handing it over.
    event.preventDefault();
    transfer.dropEffect = 'copy';
  };
  const drop = (event: Event) => {
    const transfer = dragged(event);
    if (!transfer) return;
    event.preventDefault();
    const files = Array.from(transfer.files ?? []);
    if (files.length) void readFiles(files).then(onfiles);
  };
  element.addEventListener('dragenter', over);
  element.addEventListener('dragover', over);
  element.addEventListener('drop', drop);
  return () => {
    element.removeEventListener('dragenter', over);
    element.removeEventListener('dragover', over);
    element.removeEventListener('drop', drop);
  };
}
