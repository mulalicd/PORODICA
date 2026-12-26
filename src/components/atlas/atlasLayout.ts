import type { AtlasPerson, AtlasRelationship } from './atlasModel';

export const ATLAS_NODE_WIDTH = 240;
export const ATLAS_NODE_HEIGHT = 300;
export const ATLAS_PARTNER_GAP = 48;
export const ATLAS_UNIT_GAP = 42;

export interface AtlasLayoutPosition {
  x: number;
  y: number;
}

export interface AtlasPartnerPair {
  leftId: string;
  rightId: string;
  center: AtlasLayoutPosition;
}

interface AtlasUnit {
  ids: string[];
  x: number;
  y: number;
}

function partnerGroups(people: AtlasPerson[], relationships: AtlasRelationship[]): string[][] {
  const ids = people.map((person) => person.id);
  const knownIds = new Set(ids);
  const adjacent = new Map(ids.map((id) => [id, new Set<string>()]));
  for (const relationship of relationships) {
    if (
      relationship.kind !== 'partner' ||
      relationship.fromId === relationship.toId ||
      !knownIds.has(relationship.fromId) ||
      !knownIds.has(relationship.toId)
    ) {
      continue;
    }
    adjacent.get(relationship.fromId)?.add(relationship.toId);
    adjacent.get(relationship.toId)?.add(relationship.fromId);
  }
  const visited = new Set<string>();
  const groups: string[][] = [];
  for (const id of ids) {
    if (visited.has(id)) continue;
    const queue = [id];
    const group: string[] = [];
    visited.add(id);
    while (queue.length > 0) {
      const current = queue.shift() as string;
      group.push(current);
      for (const next of adjacent.get(current) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    if (group.length > 1) groups.push(group);
  }
  return groups;
}

export function alignAtlasPartners(
  layout: Map<string, AtlasLayoutPosition>,
  people: AtlasPerson[],
  relationships: AtlasRelationship[]
): Map<string, AtlasLayoutPosition> {
  const result = new Map(layout);
  const groups = partnerGroups(people, relationships);
  if (groups.length === 0) return result;
  const groupedIds = new Set(groups.flat());
  const personOrder = new Map(people.map((person, index) => [person.id, index]));
  const units: AtlasUnit[] = [];

  for (const group of groups) {
    const positions = group.map((id) => layout.get(id));
    if (positions.some((position) => !position)) continue;
    const ordered = [...group].sort((left, right) => {
      const positionDifference = (layout.get(left)?.x ?? 0) - (layout.get(right)?.x ?? 0);
      return positionDifference || (personOrder.get(left) ?? 0) - (personOrder.get(right) ?? 0);
    });
    units.push({
      ids: ordered,
      x: Math.min(...positions.map((position) => position?.x ?? 0)),
      y: Math.min(...positions.map((position) => position?.y ?? 0))
    });
  }

  for (const person of people) {
    if (groupedIds.has(person.id)) continue;
    const position = layout.get(person.id);
    if (position) units.push({ ids: [person.id], x: position.x, y: position.y });
  }

  units.sort((left, right) =>
    left.y - right.y || left.x - right.x || (personOrder.get(left.ids[0]) ?? 0) - (personOrder.get(right.ids[0]) ?? 0)
  );

  const rows: Array<{ baseY: number; units: AtlasUnit[] }> = [];
  for (const unit of units) {
    const row = rows[rows.length - 1];
    if (!row || Math.abs(unit.y - row.baseY) > ATLAS_NODE_HEIGHT / 2) {
      rows.push({ baseY: unit.y, units: [unit] });
    } else {
      row.units.push(unit);
    }
  }

  for (const row of rows) {
    const rowY = Math.round(row.units.reduce((sum, unit) => sum + unit.y, 0) / row.units.length);
    let cursor = Math.max(0, Math.min(...row.units.map((unit) => unit.x)));
    for (const unit of row.units) {
      unit.ids.forEach((id, index) => {
        result.set(id, {
          x: cursor + index * (ATLAS_NODE_WIDTH + ATLAS_PARTNER_GAP),
          y: rowY
        });
      });
      cursor += unit.ids.length * ATLAS_NODE_WIDTH +
        Math.max(0, unit.ids.length - 1) * ATLAS_PARTNER_GAP + ATLAS_UNIT_GAP;
    }
  }
  return result;
}

export function atlasPartnerPairForRelationship(
  relationship: AtlasRelationship,
  positions: Map<string, AtlasLayoutPosition>
): AtlasPartnerPair | null {
  if (relationship.kind !== 'partner') return null;
  const from = positions.get(relationship.fromId);
  const to = positions.get(relationship.toId);
  if (!from || !to) return null;
  const fromIsLeft = from.x <= to.x;
  const leftId = fromIsLeft ? relationship.fromId : relationship.toId;
  const rightId = fromIsLeft ? relationship.toId : relationship.fromId;
  const left = fromIsLeft ? from : to;
  const right = fromIsLeft ? to : from;
  return {
    leftId,
    rightId,
    center: {
      x: (left.x + ATLAS_NODE_WIDTH + right.x) / 2,
      y: left.y + ATLAS_NODE_HEIGHT
    }
  };
}

export function atlasPartnerCenterForPerson(
  personId: string,
  relationships: AtlasRelationship[],
  positions: Map<string, AtlasLayoutPosition>
): AtlasLayoutPosition | null {
  for (const relationship of relationships) {
    if (
      relationship.kind !== 'partner' ||
      (relationship.fromId !== personId && relationship.toId !== personId)
    ) {
      continue;
    }
    const pair = atlasPartnerPairForRelationship(relationship, positions);
    if (pair) return pair.center;
  }
  return null;
}

export async function layoutAtlasPeople(
  people: AtlasPerson[],
  relationships: AtlasRelationship[]
): Promise<Map<string, AtlasLayoutPosition>> {
  if (people.length === 0) return new Map();
  const { default: ELK } = await import('elkjs/lib/elk.bundled');
  const elk = new ELK();
  const personIds = new Set(people.map((person) => person.id));
  const layoutRelationships = relationships.filter(
    (relationship) =>
      relationship.kind === 'parent' &&
      relationship.parentId &&
      relationship.childId &&
      personIds.has(relationship.parentId) &&
      personIds.has(relationship.childId)
  );
  const graph = {
    id: 'roots-atlas',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.spacing.nodeNode': String(ATLAS_UNIT_GAP),
      'elk.layered.spacing.nodeNodeBetweenLayers': '76',
      'elk.padding': '[top=36,left=36,bottom=36,right=36]'
    },
    children: people.map((person) => ({
      id: person.id,
      width: ATLAS_NODE_WIDTH,
      height: ATLAS_NODE_HEIGHT
    })),
    edges: layoutRelationships.map((relationship) => ({
      id: relationship.id,
      sources: [relationship.parentId as string],
      targets: [relationship.childId as string]
    }))
  };
  const layout = await elk.layout(graph);
  const positions = new Map<string, AtlasLayoutPosition>(
    (layout.children ?? []).map((node) => [
      node.id,
      { x: node.x ?? 0, y: node.y ?? 0 }
    ])
  );
  return alignAtlasPartners(positions, people, relationships);
}

export function fallbackAtlasLayout(
  people: AtlasPerson[],
  relationships: AtlasRelationship[] = []
): Map<string, AtlasLayoutPosition> {
  const layout = new Map<string, AtlasLayoutPosition>(
    people.map((person, index) => [
      person.id,
      { x: (index % 4) * (ATLAS_NODE_WIDTH + ATLAS_PARTNER_GAP), y: Math.floor(index / 4) * (ATLAS_NODE_HEIGHT + 56) }
    ])
  );
  return alignAtlasPartners(layout, people, relationships);
}
