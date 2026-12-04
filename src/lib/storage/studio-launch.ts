/** A single-use, in-memory transfer between the workspace picker and Studio.
 * Never writes a document or its contents into persistent browser storage.
 */
let pendingFile: File | null = null;

export function enqueueStudioLaunch(file: File): void {
  pendingFile = file;
}

export function takeStudioLaunch(): File | null {
  const file = pendingFile;
  pendingFile = null;
  return file;
}
