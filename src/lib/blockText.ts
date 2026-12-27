// Rich notes (tasks.content, projects.notes) are jsonb lists of blocks from the
// BlockNote editor. These helpers read them without loading the editor.

interface Block {
  type?: string;
  content?: unknown;
  children?: unknown;
}

/** The stored value as blocks. It is usually parsed already, but very old rows hold JSON or plain text. */
export function toBlocks(value: unknown): Block[] {
  if (typeof value === "string") {
    if (!value.trim()) return [];
    try {
      const parsed: unknown = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed as Block[];
      if (parsed && typeof parsed === "object") return [];
    } catch {
      // Not JSON, so it is the text itself.
    }
    return value.split(/\n+/).map((line) => ({ type: "paragraph", content: line }));
  }
  return Array.isArray(value) ? (value as Block[]) : [];
}

function textOf(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(textOf).join("");
  if (!value || typeof value !== "object") return "";
  const part = value as { text?: unknown; content?: unknown };
  return typeof part.text === "string" ? part.text : textOf(part.content);
}

/** The words in some notes, on one line, for a preview. Empty when there is nothing in them. */
export function blocksText(value: unknown): string {
  const lines: string[] = [];
  const read = (blocks: Block[]) =>
    blocks.forEach((block) => {
      lines.push(textOf(block.content));
      if (Array.isArray(block.children)) read(block.children as Block[]);
    });
  read(toBlocks(value));
  return lines
    .map((line) => line.trim())
    .filter(Boolean)
    .join(" ");
}
