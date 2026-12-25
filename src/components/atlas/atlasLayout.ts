import type { AtlasPerson, AtlasRelationship } from './atlasModel';

export const ATLAS_NODE_WIDTH = 240;
export const ATLAS_NODE_HEIGHT = 300;

export interface AtlasLayoutPosition {
  x: number;
  y: number;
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
      'elk.spacing.nodeNode': '42',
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
  return new Map(
    (layout.children ?? []).map((node) => [
      node.id,
      { x: node.x ?? 0, y: node.y ?? 0 }
    ])
  );
}

export function fallbackAtlasLayout(people: AtlasPerson[]): Map<string, AtlasLayoutPosition> {
  return new Map(
    people.map((person, index) => [
      person.id,
      { x: (index % 4) * (ATLAS_NODE_WIDTH + 48), y: Math.floor(index / 4) * (ATLAS_NODE_HEIGHT + 56) }
    ])
  );
}
