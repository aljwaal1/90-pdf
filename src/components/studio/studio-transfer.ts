let outgoing: { toolId: string; file: File } | null = null;

export function passStudioToolFile(toolId: string, file: File): void {
  outgoing = { toolId, file };
}

export function takeStudioToolFile(toolId: string): File | null {
  if (outgoing?.toolId !== toolId) return null;
  const file = outgoing.file;
  outgoing = null;
  return file;
}
