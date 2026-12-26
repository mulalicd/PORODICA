export const CONFIDENCE_OPTIONS = [
  { key: 'primary', label: '[PRIMARNI DOKUMENT]', shortLabel: 'PRIMARNI' },
  { key: 'family', label: '[PORODIČNA BAZA / SVJEDOČANSTVO]', shortLabel: 'PORODIČNA BAZA' },
  { key: 'tradition', label: '[NOVINSKI INTERVJU / PORODIČNO PREDANJE]', shortLabel: 'PREDANJE' },
  { key: 'external', label: '[VANJSKI HISTORIJSKI IZVOR]', shortLabel: 'VANJSKI IZVOR' },
  { key: 'candidate', label: '[KANDIDAT / NEPOTVRĐENO]', shortLabel: 'KANDIDAT' },
  { key: 'unknown', label: '[NEPOZNATO / OTVORENO]', shortLabel: 'NEPOZNATO' }
] as const;

export type ConfidenceKey = typeof CONFIDENCE_OPTIONS[number]['key'];
export type KnowledgeRecord = Record<string, unknown>;

export interface KnowledgeImport {
  persons: KnowledgeRecord[];
  relationships: KnowledgeRecord[];
  evidence: KnowledgeRecord[];
  burialPlots: KnowledgeRecord[];
  warnings: string[];
  excludedFiles: string[];
}

export interface KnowledgeChange {
  id: string;
  title: string;
  action: 'create' | 'update' | 'unchanged';
}

export interface KnowledgeDiff {
  persons: KnowledgeChange[];
  relationships: KnowledgeChange[];
  evidence: KnowledgeChange[];
}

const IMAGE_EXTENSION = /\.(avif|bmp|gif|jpe?g|png|webp)$/i;
const FILE_EXTENSION = /\.(avif|bmp|gif|jpe?g|png|webp|pdf|docx?|xls|xlsx|txt|csv|md)$/i;

function normalized(value: unknown): string {
  return String(value ?? '')
    .toLocaleLowerCase('bs')
    .replace(/ć/g, 'c')
    .replace(/č/g, 'c')
    .replace(/š/g, 's')
    .replace(/ž/g, 'z')
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function slug(value: unknown): string {
  return normalized(value).replace(/\s+/g, '-') || 'record';
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
}

function cleanMarkdown(value: string): string {
  return value
    .replace(/\*\*/g, '')
    .replace(/`/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeId(value: unknown, prefix: 'I' | 'F' | 'person' | 'relationship' | 'evidence'): string {
  const raw = text(value).replace(/^@|@$/g, '');
  if (raw.startsWith(`${prefix}-`)) return raw;
  if (/^[IF]\d+[a-z]?$/i.test(raw)) return raw.toUpperCase();
  return `${prefix}-${slug(raw)}`;
}

function isSourceId(value: unknown): value is string {
  return typeof value === 'string' && /^[IF]\d+[a-z]?$/i.test(value);
}

function uniqueStrings(values: unknown[]): string[] {
  return [...new Set(values
    .filter((value): value is string => typeof value === 'string')
    .map((value) => value.trim())
    .filter(Boolean))];
}

function idsIn(value: unknown, prefix: 'I' | 'F'): string[] {
  return Array.from(text(value).matchAll(new RegExp(`@${prefix}\\d+[a-z]?@`, 'gi')))
    .map((match) => normalizeId(match[0], prefix));
}

function confidenceOption(value: unknown) {
  const raw = normalized(value);
  if (!raw) return CONFIDENCE_OPTIONS[5];
  if (raw === 'primary' || raw.includes('primarni dokument')) return CONFIDENCE_OPTIONS[0];
  if (raw === 'tradition' || raw.includes('novinski intervju') || raw.includes('porodicno predanje')) return CONFIDENCE_OPTIONS[2];
  if (raw === 'family' || raw.includes('porodicna baza') || raw.includes('svjedo') || raw.includes('svedoc')) return CONFIDENCE_OPTIONS[1];
  if (raw === 'external' || raw.includes('vanjski historijski') || raw.includes('vanjski izvor')) return CONFIDENCE_OPTIONS[3];
  if (raw === 'candidate' || raw.includes('kandidat') || raw.includes('nepotvr')) return CONFIDENCE_OPTIONS[4];
  return CONFIDENCE_OPTIONS[5];
}

function confidenceIn(value: unknown) {
  const raw = normalized(value);
  const labels = CONFIDENCE_OPTIONS.filter((option) => raw.includes(normalized(option.label)));
  const selected = labels[0] ?? confidenceOption(value);
  return { ...selected, labels: labels.map((option) => option.label) };
}

function isExcludedFile(value: unknown): boolean {
  const file = normalized(value);
  return (
    file.includes('090623 programi kultura') ||
    file.includes('adresar web 2013') ||
    file.includes('burger stit') ||
    file.includes('gottfried') ||
    file.includes('g a buerger') ||
    file.includes('goe skulptur') ||
    file.includes('gottingen grave')
  );
}

function sourceFiles(value: unknown): string[] {
  const files = Array.from(text(value).matchAll(/`([^`]+)`/g))
    .map((match) => match[1].replace(/\\/g, '/').trim())
    .filter((file) => FILE_EXTENSION.test(file));
  return [...new Set(files)];
}

function dateIn(value: string): string {
  const full = value.match(/\b\d{1,2}\.\s*\d{1,2}\.\s*\d{4}\.?/);
  if (full) return full[0];
  const year = value.match(/\b(1[5-9]\d{2}|20\d{2})\b/);
  return year?.[0] ?? '';
}

function birthAndDeath(value: string, bold: string): { birth: string; death: string } {
  const birthMatch = value.match(/rođ\.\s*([^;]+)/i) ?? value.match(/rođen\s+([^;]+)/i);
  const deathMatch = value.match(/†\s*([^;]+)/) ?? value.match(/\bumr(?:o|a|ao|la)\b\s*([^;]+)/i);
  let birth = birthMatch ? dateIn(birthMatch[1]) : '';
  let death = deathMatch ? dateIn(deathMatch[1]) : '';
  if (!birth || !death) {
    const parts = (bold || value).split(/[–—]/);
    if (parts.length > 1) {
      if (!birth) birth = dateIn(parts[0]);
      if (!death) death = dateIn(parts[parts.length - 1]);
    }
  }
  if (!birth || !death) {
    const dates = Array.from((bold || value).matchAll(/\b\d{1,2}\.\s*\d{1,2}\.\s*\d{4}\.?|\b(?:1[5-9]\d{2}|20\d{2})\b/g))
      .map((match) => match[0]);
    if (!birth && dates[0]) birth = dates[0];
    if (!death && dates[1]) death = dates[1];
  }
  return { birth, death };
}

function marriageDateAndPlace(value: unknown): { date: string; place: string; detail: string } {
  const detail = cleanMarkdown(typeof value === 'string' ? value : '');
  if (!detail || /^[-—–]+$/.test(detail)) return { date: '', place: '', detail };
  const date = dateIn(detail);
  let remainder = date ? detail.replace(date, '') : detail;
  remainder = remainder.replace(/^[,;.\s]+|[,;.\s]+$/g, '');
  let place = remainder.split('(')[0].replace(/[,;.\s]+$/g, '').trim();
  if (!place || /\d{4}/.test(place)) {
    const parenthetical = remainder.match(/\(([^()]*)\)/)?.[1] ?? '';
    place = /\b(?:br|sv|pag|str)\b/i.test(parenthetical)
      ? ''
      : cleanMarkdown(parenthetical).trim();
  }
  if (/^[-—–]+$/.test(place)) place = '';
  return { date, place, detail };
}

function burialIns(value: unknown): string[] {
  const raw = text(value).replace(/[`*]/g, '').replace(/\s+/g, ' ');
  const plots: string[] = [];
  if (/K6/i.test(raw) && /Red\s*0?7/i.test(raw) && /Broj\s*58/i.test(raw)) plots.push('Bare K6-07-58');
  if (/K6/i.test(raw) && /Red\s*11/i.test(raw) && /Broj\s*57/i.test(raw)) plots.push('Bare K6-11-57');
  if (/K6-07-58/i.test(raw)) plots.push('Bare K6-07-58');
  if (/K6-11-57/i.test(raw)) plots.push('Bare K6-11-57');
  if (/Star(?:o|om)\s+groblj(?:e|u)\s+Prača/i.test(raw)) plots.push('Staro groblje Prača');
  if (/Stara željeznička stanica Prača/i.test(raw)) plots.push('Stara željeznička stanica Prača');
  return [...new Set(plots)];
}

function burialIn(value: unknown): string {
  return burialIns(value)[0] ?? '';
}

function timeIn(value: string): string {
  return value.match(/\b\d{1,2}:\d{2}\s*h\b/i)?.[0] ?? '';
}

function burialDateIn(value: string): string {
  const match = value.match(/(?:sahranjen|sahranjena|sahrana|ukop|pokop)[^;]*/i);
  return match ? dateIn(match[0]) : '';
}

function deathPlaceFromBold(bold: string, death: string): string {
  if (!death) return '';
  const parts = bold.split(/[–—]/);
  if (parts.length < 2) return '';
  const afterDeath = parts[parts.length - 1].replace(/\b\d{1,2}\.\s*\d{1,2}\.\s*\d{4}\.?/g, '');
  const candidate = afterDeath
    .split(',')
    .pop()
    ?.replace(/[()]/g, '')
    .replace(/\b\d{1,2}:\d{2}\s*h\b/ig, '')
    .replace(/^\s*(?:u|umr(?:o|a|ao|la))\s*/i, '')
    .replace(/^[\s.;:,-]+|[\s.;:,-]+$/g, '')
    .trim();
  return candidate && !burialIn(candidate) && !/^\d/.test(candidate) ? cleanMarkdown(candidate) : '';
}

function nameMentioned(value: unknown, name: unknown): boolean {
  const haystack = ` ${normalized(value)} `;
  const needle = normalized(name);
  if (!needle || needle.split(' ').length < 2) return false;
  return haystack.includes(` ${needle} `);
}

function section(markdown: string, number: number): string {
  const expression = new RegExp(`^##\\s+${number}\\.\\s*([\\s\\S]*?)(?=^##\\s+\\d+\\.|(?![\\s\\S]))`, 'mi');
  return markdown.match(expression)?.[1] ?? '';
}

function subsection(markdown: string, letter: string, nextLetter: string): string {
  const expression = new RegExp(`^###\\s+${letter}\\.\\s*([\\s\\S]*?)(?=^###\\s+${nextLetter}\\.|(?![\\s\\S]))`, 'mi');
  return markdown.match(expression)?.[1] ?? '';
}

function boldIn(line: string): string {
  return line.match(/^-\s*\*\*(.+?)\*\*/)?.[1] ?? '';
}

function splitTopLevel(value: string, delimiter: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (character === '(') depth += 1;
    if (character === ')') depth = Math.max(0, depth - 1);
    if (character === delimiter && depth === 0) {
      parts.push(value.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(value.slice(start));
  return parts;
}

function isAlternativeName(value: string): boolean {
  const candidate = cleanMarkdown(
    value
      .replace(/@[IF]\d+[a-z]?@/gi, '')
      .replace(/#\d+/g, '')
      .replace(/[*?]/g, '')
  ).trim();
  return candidate.length > 0 &&
    !/\d/.test(candidate) &&
    !/[,;|]/.test(candidate) &&
    !/^(?:nepoznat|unknown)$/i.test(candidate) &&
    !/\b(?:br|sv|pag|str|crkv|rođ|umr|sahran|groblj|ulica|trg|bolnic|kuma|kum|župnik|profesor)\b/i.test(candidate);
}

function preserveAlternativeNames(value: string): string {
  return value.replace(/\(([^()]*)\)/g, (whole, inner: string) =>
    isAlternativeName(inner) ? whole : ' '
  );
}

function personNameFromCell(cell: string): string {
  return cleanMarkdown(
    preserveAlternativeNames(
      cell
        .replace(/@[IF]\d+[a-z]?@/gi, '')
        .replace(/#\d+/g, '')
        .replace(/\(\s*(?:nepoznat|unknown)[^)]*\)/gi, ' ')
    )
  ).replace(/\s+/g, ' ').replace(/\(\s*\)/g, ' ').replace(/\s+/g, ' ').trim();
}

function alternativeNamesIn(value: string): string[] {
  return Array.from(value.matchAll(/\(([^()]*)\)/g))
    .filter((match) => isAlternativeName(match[1]))
    .map((match) => cleanMarkdown(
      match[1]
        .replace(/@[IF]\d+[a-z]?@/gi, '')
        .replace(/#\d+/g, '')
        .replace(/[*?]/g, '')
    ).trim());
}

function basePersonName(value: string): string {
  return cleanMarkdown(value.replace(/\([^)]*\)/g, ' ')).replace(/\s+/g, ' ').trim();
}

function childEntries(value: string): string[] {
  const primary = splitTopLevel(value, ';')[0] ?? '';
  return splitTopLevel(primary, ',')
    .map((entry) => entry.trim())
    .filter((entry) => {
      const name = personNameFromCell(entry);
      return name.length > 0 && !/^(?:—|–|-)$/.test(name);
    });
}

function personNameFromBold(bold: string): string {
  return cleanMarkdown(
    preserveAlternativeNames(
      bold.replace(/@[IF]\d+[a-z]?@/gi, '')
    )
  ).replace(/\(\s*\)/g, ' ').replace(/[:;]+$/, '').replace(/\s+/g, ' ').trim();
}

function makePerson(
  id: string,
  displayName: string,
  line: string,
  bold: string,
  family = ''
): KnowledgeRecord {
  const { birth, death } = birthAndDeath(line, bold);
  const confidence = confidenceIn(line);
  const burialLocations = burialIns(line);
  const burialPlot = burialLocations[0] ?? '';
  const deathIndex = death ? line.lastIndexOf(death) : -1;
  const deathTime = deathIndex >= 0 ? timeIn(line.slice(deathIndex + death.length)) : '';
  const burialDate = burialDateIn(line);
  const deathPlace = deathPlaceFromBold(bold, death);
  const files = sourceFiles(line).filter((file) => !isExcludedFile(file));
  return {
    personId: normalizeId(id, 'person'),
    displayName,
    name: displayName,
    recordKind: 'real',
    placeholder: false,
    isLiving: death ? false : undefined,
    living: death ? false : undefined,
    livingStatus: death ? 'deceased' : 'unknown',
    visibility: 'private',
    birth: birth || undefined,
    death: death || undefined,
    deathTime: deathTime || undefined,
    deathPlace: deathPlace || undefined,
    burialDate: burialDate || undefined,
    branchScope: family || undefined,
    family: family || undefined,
    biography: cleanMarkdown(line),
    cemetery: burialPlot || undefined,
    burialPlot: burialPlot || undefined,
    burialLocations: burialLocations.length > 0 ? burialLocations : undefined,
    confidence: confidence.key,
    confidenceLabel: confidence.label,
    confidenceLabels: confidence.labels.length > 0 ? confidence.labels : [confidence.label],
    sourceFiles: files,
    evidenceIds: files.map((file) => `photo-${slug(file)}`),
    forensicCorrections: confidence.key === 'primary' ? [cleanMarkdown(line)] : []
  };
}

function makePlaceholder(id: string): KnowledgeRecord {
  return {
    personId: normalizeId(id, 'person'),
    displayName: 'Nerešena osoba',
    name: '',
    recordKind: 'placeholder',
    placeholder: true,
    placeholderStatus: 'unresolved',
    isLiving: undefined,
    living: undefined,
    livingStatus: 'unknown',
    visibility: 'private',
    confidence: 'unknown',
    confidenceLabel: '[NEPOZNATO / OTVORENO]'
  };
}

function stableHash(value: string): string {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) | 0;
  }
  return (hash >>> 0).toString(36);
}

function jsonRecordId(record: KnowledgeRecord, prefix: 'person' | 'relationship' | 'evidence', index: number): string {
  const explicit = record.personId ?? record.relationshipId ?? record.evidenceId ?? record.id;
  if (text(explicit)) return normalizeId(explicit, prefix);
  const label = prefix === 'person'
    ? text(record.displayName ?? record.name)
    : prefix === 'relationship'
      ? `${text(record.fromPersonId ?? record.fromId)}-${text(record.toPersonId ?? record.toId)}`
      : text(record.title ?? record.sourceFile ?? record.localPath);
  return `${prefix}-${slug(label || `record-${index}`)}-${stableHash(JSON.stringify(record))}`;
}

function livingStatusFields(record: KnowledgeRecord): KnowledgeRecord {
  const status = text(record.livingStatus).toLowerCase();
  if (status === 'unknown') return { livingStatus: 'unknown', isLiving: undefined, living: undefined };
  if (status === 'deceased') return { livingStatus: 'deceased', isLiving: false, living: false };
  if (status === 'living') return { livingStatus: 'living', isLiving: true, living: true };
  return {};
}

function normalizeJsonRecord(record: KnowledgeRecord, prefix: 'person' | 'relationship' | 'evidence', index = 0): KnowledgeRecord {
  const confidence = confidenceIn(record.confidenceLabel ?? record.confidence ?? record.kind);
  const id = jsonRecordId(record, prefix, index);
  return {
    ...record,
    ...(prefix === 'person' ? { personId: id, name: text(record.displayName ?? record.name), displayName: text(record.displayName ?? record.name, 'Nerešena osoba'), ...livingStatusFields(record) } : {}),
    ...(prefix === 'relationship' ? { relationshipId: id, fromPersonId: text(record.fromPersonId ?? record.fromId), toPersonId: text(record.toPersonId ?? record.toId), fromId: text(record.fromId ?? record.fromPersonId), toId: text(record.toId ?? record.toPersonId) } : {}),
    ...(prefix === 'evidence' ? { evidenceId: id } : {}),
    confidence: confidence.key,
    confidenceLabel: confidence.label,
    confidenceLabels: confidence.labels.length > 0 ? confidence.labels : [confidence.label]
  };
}

function parseJson(input: string): KnowledgeImport {
  const parsed = JSON.parse(input) as KnowledgeRecord | KnowledgeRecord[];
  const source = Array.isArray(parsed) ? { persons: parsed } : parsed;
  const persons = Array.isArray(source.persons) ? source.persons.map((record, index) => normalizeJsonRecord(record, 'person', index)) : [];
  const relationships = Array.isArray(source.relationships) ? source.relationships.map((record, index) => normalizeJsonRecord(record, 'relationship', index)) : [];
  const evidence = Array.isArray(source.evidence) ? source.evidence.map((record, index) => normalizeJsonRecord(record, 'evidence', index)) : [];
  const burialPlots = Array.isArray(source.burialPlots)
    ? source.burialPlots.map((record, index) => normalizeJsonRecord({ ...record, recordType: 'burial_plot', kind: 'record' }, 'evidence', index))
    : [];
  const allEvidence = [...evidence, ...burialPlots];
  const excludedFiles = allEvidence.map((record) => text(record.sourceFile ?? record.localPath)).filter(isExcludedFile);
  return {
    persons,
    relationships,
    evidence: allEvidence.filter((record) => !isExcludedFile(record.sourceFile ?? record.localPath)),
    burialPlots: burialPlots.filter((record) => !isExcludedFile(record.sourceFile ?? record.localPath)),
    warnings: excludedFiles.length > 0 ? [`Isključeno ${excludedFiles.length} neodobrenih fajlova.`] : [],
    excludedFiles: [...new Set(excludedFiles)]
  };
}

function parseMarkdown(input: string): KnowledgeImport {
  const persons = new Map<string, KnowledgeRecord>();
  const relationships = new Map<string, KnowledgeRecord>();
  const evidence = new Map<string, KnowledgeRecord>();
  const burialPlots = new Map<string, KnowledgeRecord>();
  const warnings: string[] = [];
  const excludedFiles = new Set<string>();
  const peopleByName = new Map<string, string>();
  const peopleById = new Map<string, string>();

  const registerPerson = (person: KnowledgeRecord, aliases: string[] = []): void => {
    const id = text(person.personId);
    if (!id) return;
    const previous = persons.get(id) ?? {};
    const merged: KnowledgeRecord = { ...previous };
    for (const [key, value] of Object.entries(person)) {
      if (value === undefined) continue;
      if (['sourceIds', 'aliases', 'alternativeNames'].includes(key) && Array.isArray(value)) {
        const prior = Array.isArray(previous[key]) ? previous[key] as unknown[] : [];
        merged[key] = uniqueStrings([...prior, ...value]);
      } else {
        merged[key] = value;
      }
    }
    Object.assign(merged, livingStatusFields(merged));
    const sourceIds = uniqueStrings([
      ...(Array.isArray(merged.sourceIds) ? merged.sourceIds : []),
      ...(isSourceId(id) ? [id] : []),
      ...aliases.filter(isSourceId).map((alias) => normalizeId(alias, 'I'))
    ]);
    const alternativeNames = uniqueStrings([
      ...(Array.isArray(merged.alternativeNames) ? merged.alternativeNames : []),
      ...alternativeNamesIn(`${text(person.displayName)} ${text(person.name)}`)
    ]);
    const aliasValues = uniqueStrings([
      ...(Array.isArray(merged.aliases) ? merged.aliases : []),
      ...aliases,
      ...alternativeNames,
      ...sourceIds.filter((alias) => alias !== id)
    ]);
    if (sourceIds.length > 0) merged.sourceIds = sourceIds;
    if (alternativeNames.length > 0) merged.alternativeNames = alternativeNames;
    if (aliasValues.length > 0) merged.aliases = aliasValues;
    persons.set(id, merged);
    for (const alias of [id, ...aliases, ...sourceIds]) peopleById.set(alias, id);
    const name = text(person.displayName ?? person.name);
    for (const variant of [name, basePersonName(name)]) {
      const normalizedName = normalized(variant);
      if (normalizedName) peopleByName.set(normalizedName, id);
    }
  };

  const personForCell = (cell: string, relationshipId: string, side: string): KnowledgeRecord => {
    const explicitId = idsIn(cell, 'I')[0];
    const aliasedId = explicitId
      ? peopleById.get(explicitId) ?? (persons.has(explicitId) ? explicitId : undefined)
      : undefined;
    const existingById = aliasedId ? persons.get(aliasedId) : undefined;
    const cellName = personNameFromCell(cell);
    if (existingById) {
      const existingId = text(existingById.personId);
      if (explicitId) peopleById.set(explicitId, existingId);
      if (cellName) peopleByName.set(normalized(cellName), existingId);
      return existingById;
    }
    if (/nepoznat/i.test(cell) || /^(?:—|–|-)$/.test(cellName) || !cellName) {
      const placeholder = makePlaceholder(`unknown-${relationshipId}-${side}`);
      registerPerson(placeholder, explicitId ? [explicitId] : []);
      return placeholder;
    }
    const existingId = peopleByName.get(normalized(cellName));
    const existing = existingId ? persons.get(existingId) : undefined;
    if (existing) {
      const id = text(existing.personId);
      if (explicitId) peopleById.set(explicitId, id);
      return existing;
    }
    const generatedId = explicitId ?? `person-${slug(cellName || `${relationshipId}-${side}`)}`;
    const person = makePerson(generatedId, cellName, cell, cellName, '');
    registerPerson(person, explicitId ? [explicitId] : []);
    return person;
  };

  const personSection = section(input, 4);
  let currentFamily = '';
  for (const line of personSection.split('\n')) {
    const heading = line.match(/^###\s+[A-Z]\.\s*(.+)$/);
    if (heading) {
      currentFamily = cleanMarkdown(heading[1]);
      continue;
    }
    if (!line.startsWith('- **')) continue;
    const bold = boldIn(line);
    const name = personNameFromBold(bold);
    if (!name || /^(djeca|ostali|rođak|porodične)/i.test(name)) continue;
    const id = idsIn(bold, 'I')[0] ?? `person-${slug(name)}`;
    registerPerson(makePerson(id, name, line, bold, currentFamily));
  }

  const familySection = section(input, 3);
  for (const line of familySection.split('\n')) {
    if (!line.startsWith('|') || !/@F\d/i.test(line)) continue;
    const cells = line.split('|').slice(1, -1).map((cell) => cell.trim());
    if (cells.length < 6) continue;
    const relationshipId = normalizeId(idsIn(cells[0], 'F')[0] ?? cells[0], 'relationship');
    const left = personForCell(cells[1], relationshipId, 'left');
    const right = personForCell(cells[2], relationshipId, 'right');
    const fromPersonId = text(left.personId);
    const toPersonId = text(right.personId);
    if (!fromPersonId || !toPersonId || fromPersonId === toPersonId) {
      warnings.push(`Preskočena veza ${relationshipId}: neispravni endpoint-i.`);
      continue;
    }
    const confidence = confidenceIn(line);
    const marriage = marriageDateAndPlace(cells[3]);
    const childrenIds: string[] = [];
    const entries = childEntries(cells[5] ?? '');
    for (let index = 0; index < entries.length; index += 1) {
      const child = personForCell(entries[index], `${relationshipId}-child-${index + 1}`, 'child');
      const childId = text(child.personId);
      if (!childId || childId === fromPersonId || childId === toPersonId || childrenIds.includes(childId)) continue;
      childrenIds.push(childId);
      const childRelationshipId = `${relationshipId}-child-${childId}`;
      if (!relationships.has(childRelationshipId)) {
        relationships.set(childRelationshipId, {
          relationshipId: childRelationshipId,
          fromPersonId,
          toPersonId: childId,
          fromId: fromPersonId,
          toId: childId,
          direction: 'parent_to_child',
          role: 'parent',
          relationshipType: 'biological',
          cardinalityRuleId: 'many-to-many',
          cardinalityRule: { min: 0, max: null },
          confidence: confidence.key,
          confidenceLabel: confidence.label
        });
      }
    }
    const relationship: KnowledgeRecord = {
      relationshipId,
      fromPersonId,
      toPersonId,
      fromId: fromPersonId,
      toId: toPersonId,
      direction: 'parent_to_child',
      role: 'partner',
      relationshipType: 'marriage',
      cardinalityRuleId: 'one-to-one',
      cardinalityRule: { min: 0, max: 1 },
      marriageDate: marriage.date || undefined,
      marriagePlace: marriage.place || undefined,
      marriageDetail: marriage.detail || undefined,
      status: cleanMarkdown(cells[4]),
      childrenIds,
      confidence: confidence.key,
      confidenceLabel: confidence.label
    };
    relationships.set(relationshipId, relationship);
  }

  const forensicSection = section(input, 2);
  for (const line of forensicSection.split('\n')) {
    if (!/^\d+\.\s+\*\*/.test(line)) continue;
    const title = cleanMarkdown(line.match(/^\d+\.\s+\*\*(.+?)\*\*/)?.[1] ?? 'Forenzička ispravka');
    const confidence = confidenceIn(line);
    const ids = idsIn(line, 'I');
    const files = sourceFiles(line).filter((file) => {
      if (isExcludedFile(file)) {
        excludedFiles.add(file);
        return false;
      }
      return true;
    });
    const id = `forensic-${slug(title)}`;
    evidence.set(id, {
      evidenceId: id,
      kind: confidence.key === 'primary' ? 'primary_source' : confidence.key === 'candidate' || confidence.key === 'tradition' || confidence.key === 'unknown' ? 'unconfirmed_claim' : 'record',
      recordType: 'forensic_correction',
      title,
      description: cleanMarkdown(line),
      forensicCorrection: true,
      subjectPersonId: ids[0],
      personIds: ids,
      sourceFiles: files,
      confidence: confidence.key,
      confidenceLabel: confidence.label,
      confidenceLabels: confidence.labels
    });
  }

  const burialSection = subsection(section(input, 5), 'A', 'B');
  for (const line of burialSection.split('\n')) {
    if (!line.startsWith('- **')) continue;
    const title = cleanMarkdown(boldIn(line));
    const burialPlot = burialIn(line);
    if (!title || !burialPlot) continue;
    const ids = idsIn(line, 'I');
    const linkedIds = ids.length > 0 ? ids : [...peopleByName.entries()]
      .filter(([name]) => name && nameMentioned(line, name))
      .map(([, id]) => id);
    const id = `burial-${slug(title)}`;
    const confidence = confidenceIn(line);
    const record: KnowledgeRecord = {
      evidenceId: id,
      kind: 'record',
      recordType: 'burial_plot',
      title,
      description: cleanMarkdown(line),
      location: cleanMarkdown(title),
      burialPlot,
      subjectPersonId: linkedIds[0],
      personIds: [...new Set(linkedIds)],
      confidence: confidence.key,
      confidenceLabel: confidence.label,
      confidenceLabels: confidence.labels
    };
    burialPlots.set(id, record);
    evidence.set(id, record);
  }

  for (const person of persons.values()) {
    const personId = text(person.personId);
    if (!personId) continue;
    const locations = Array.isArray(person.burialLocations)
      ? person.burialLocations.map((location) => text(location)).filter(Boolean)
      : [text(person.burialPlot ?? person.cemetery)].filter(Boolean);
    for (const plot of locations) {
      const burial = [...burialPlots.values()].find((record) => record.burialPlot === plot);
      if (!burial) continue;
      const personIds = Array.isArray(burial.personIds) ? burial.personIds : [];
      burial.personIds = [...new Set([...personIds, personId])];
      if (!burial.subjectPersonId) burial.subjectPersonId = personId;
    }
  }

  const ensureFileEvidence = (file: string): void => {
    if (isExcludedFile(file)) {
      excludedFiles.add(file);
      return;
    }
    const id = `photo-${slug(file)}`;
    if (evidence.has(id)) return;
    const normalizedFile = normalized(file);
    const linkedIds = [...peopleByName.entries()]
      .filter(([name]) => {
        if (!name || name === normalized('Nerešena osoba')) return false;
        return name.split(' ').every((part) => normalizedFile.includes(part));
      })
      .map(([, personId]) => personId);
    const image = IMAGE_EXTENSION.test(file);
    evidence.set(id, {
      evidenceId: id,
      kind: 'record',
      recordType: image ? 'photo' : 'document',
      title: file.split('/').pop() ?? file,
      description: image ? `Arhivska fotografija: ${file}` : `Arhivski dokument: ${file}`,
      sourceFile: file,
      localPath: file,
      subjectPersonId: linkedIds[0],
      personIds: [...new Set(linkedIds)],
      confidence: linkedIds.length > 0 ? 'candidate' : 'unknown',
      confidenceLabel: linkedIds.length > 0 ? '[KANDIDAT / NEPOTVRĐENO]' : '[NEPOZNATO / OTVORENO]'
    });
  };

  const photoSection = subsection(section(input, 5), 'C', 'D');
  for (const file of sourceFiles(photoSection)) {
    if (IMAGE_EXTENSION.test(file)) ensureFileEvidence(file);
  }
  for (const file of sourceFiles(input)) ensureFileEvidence(file);

  for (const match of input.matchAll(/`([^`]+)`/g)) {
    if (isExcludedFile(match[1])) excludedFiles.add(match[1].replace(/\\/g, '/'));
  }
  if (excludedFiles.size > 0) warnings.push(`Isključeno ${excludedFiles.size} fajlova iz sekcije 5.D ili neodobrenih izvora.`);

  for (const [alias, canonicalId] of peopleById.entries()) {
    if (!isSourceId(alias) || alias === canonicalId) continue;
    const person = persons.get(canonicalId);
    if (!person) continue;
    persons.set(canonicalId, {
      ...person,
      sourceIds: uniqueStrings([
        ...(Array.isArray(person.sourceIds) ? person.sourceIds : []),
        alias
      ]),
      aliases: uniqueStrings([
        ...(Array.isArray(person.aliases) ? person.aliases : []),
        alias
      ])
    });
  }

  return {
    persons: [...persons.values()],
    relationships: [...relationships.values()],
    evidence: [...evidence.values()],
    burialPlots: [...burialPlots.values()],
    warnings,
    excludedFiles: [...excludedFiles]
  };
}

export function parseKnowledgeBase(input: string): KnowledgeImport {
  const trimmed = input.trim();
  if (!trimmed) throw new Error('Fajl je prazan.');
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return parseJson(trimmed);
  return parseMarkdown(trimmed);
}

function changedFields(incoming: KnowledgeRecord, existing: KnowledgeRecord): boolean {
  const ignored = new Set(['ownerUid', 'createdAt', 'updatedAt', 'sourceText']);
  return Object.entries(incoming).some(([key, value]) => {
    if (ignored.has(key) || value === undefined) return false;
    return JSON.stringify(existing[key]) !== JSON.stringify(value);
  });
}

function changesFor(
  incoming: KnowledgeRecord[],
  existing: KnowledgeRecord[],
  idKey: string,
  titleKey: string
): KnowledgeChange[] {
  const existingById = new Map(existing.map((record) => [text(record[idKey]), record]));
  return incoming.map((record) => {
    const id = text(record[idKey]);
    const previous = existingById.get(id);
    return {
      id,
      title: text(record[titleKey] ?? record.displayName ?? record.name ?? record.title, id),
      action: !previous ? 'create' : changedFields(record, previous) ? 'update' : 'unchanged'
    };
  });
}

export function diffKnowledgeBase(
  incoming: KnowledgeImport,
  existing: { persons?: KnowledgeRecord[]; relationships?: KnowledgeRecord[]; evidence?: KnowledgeRecord[] }
): KnowledgeDiff {
  return {
    persons: changesFor(incoming.persons, existing.persons ?? [], 'personId', 'displayName'),
    relationships: changesFor(incoming.relationships, existing.relationships ?? [], 'relationshipId', 'relationshipType'),
    evidence: changesFor(incoming.evidence, existing.evidence ?? [], 'evidenceId', 'title')
  };
}
