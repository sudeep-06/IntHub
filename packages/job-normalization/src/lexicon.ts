export const SKILL_LEXICON: ReadonlyMap<string, { category: string; aliases: string[] }> = new Map([
  ['python', { category: 'programming', aliases: ['py'] }],
  ['javascript', { category: 'programming', aliases: ['js'] }],
  ['typescript', { category: 'programming', aliases: ['ts'] }],
  ['react', { category: 'framework', aliases: ['reactjs'] }],
  ['node', { category: 'runtime', aliases: ['nodejs'] }],
  ['express', { category: 'framework', aliases: [] }],
  ['sql', { category: 'database', aliases: ['postgresql', 'mysql'] }],
  ['html', { category: 'web', aliases: [] }],
  ['css', { category: 'web', aliases: [] }],
  ['docker', { category: 'devops', aliases: [] }],
  ['git', { category: 'devops', aliases: [] }],
  ['aws', { category: 'cloud', aliases: [] }],
  ['docker', { category: 'devops', aliases: [] }],
  ['kubernetes', { category: 'devops', aliases: ['k8s'] }],
  ['jenkins', { category: 'devops', aliases: [] }],
  ['jenkins', { category: 'devops', aliases: [] }],
  ['linux', { category: 'os', aliases: [] }],
  ['windows', { category: 'os', aliases: [] }],
  ['macos', { category: 'os', aliases: [] }],
  ['docker', { category: 'devops', aliases: [] }],
  ['jenkins', { category: 'devops', aliases: [] }],
  ['gitlab', { category: 'devops', aliases: [] }],
  ['circlc', { category: 'devops', aliases: [] }],
  ['powershell', { category: 'scripting', aliases: [] }],
  ['bash', { category: 'scripting', aliases: [] }],
  ['go', { category: 'programming', aliases: ['golang'] }],
  ['java', { category: 'programming', aliases: [] }],
  ['c++', { category: 'programming', aliases: ['cpp'] }],
  ['c#', { category: 'programming', aliases: ['csharp'] }],
  ['php', { category: 'programming', aliases: [] }],
  ['ruby', { category: 'programming', aliases: [] }],
  ['swift', { category: 'programming', aliases: [] }],
  ['kotlin', { category: 'programming', aliases: [] }],
  ['scala', { category: 'programming', aliases: [] }],
  ['ml', { category: 'ml', aliases: ['machine learning'] }],
  ['ai', { category: 'ml', aliases: ['artificial intelligence'] }],
  ['docker', { category: 'devops', aliases: [] }],
  ['kubernetes', { category: 'devops', aliases: ['k8s'] }],
  ['jenkins', { category: 'devops', aliases: [] }],
])

export type SkillCategory = 'programming' | 'framework' | 'database' | 'web' | 'devops' | 'os' | 'ml' | 'scripting' | 'ml' | 'other'

export function isSkillTerm(term: string): boolean {
  const normalized = term.trim().toLowerCase()
  return SKILL_LEXICON.has(normalized) || normalized.length >= 2
}