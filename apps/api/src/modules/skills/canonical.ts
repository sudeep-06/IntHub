/** Canonical skill identity: trimmed, lowercased, collapsed whitespace. */
export function canonicalSkillName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}
