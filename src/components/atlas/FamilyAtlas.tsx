'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import ReactFlow, {
  Background,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  type Edge,
  type Node,
  type NodeProps,
  type ReactFlowInstance
} from 'reactflow';
import PersonInspector from './PersonInspector';
import {
  evidenceForPerson,
  getAtlasBranches,
  getRelatedPersonIds,
  mapAtlasPeople,
  mapAtlasRelationships,
  type AtlasPerson,
  type AtlasRecord,
  type AtlasRelationship
} from './atlasModel';
import {
  ATLAS_NODE_HEIGHT,
  ATLAS_NODE_WIDTH,
  fallbackAtlasLayout,
  layoutAtlasPeople,
  type AtlasLayoutPosition
} from './atlasLayout';
import { exportAtlasPdf, exportAtlasPng } from './exportAtlas';

export type AtlasTheme = 'dark' | 'light';
export type AtlasMode = 'overview' | 'branch' | 'spotlight';

export interface AtlasFocusRequest {
  personId?: string;
  branchId?: string;
  requestId: number;
}

export interface FamilyAtlasProps {
  persons: AtlasRecord[];
  relationships: AtlasRecord[];
  evidence: AtlasRecord[];
  theme: AtlasTheme;
  onToggleTheme: () => void;
  focusRequest: AtlasFocusRequest | null;
}

interface AtlasNodeData {
  person: AtlasPerson;
  evidenceCount: number;
  active: boolean;
  dimmed: boolean;
}

interface AtlasEdgeData {
  kind: AtlasRelationship['kind'];
  label: string;
}

const nodeTypes = { person: PersonNode };

function PersonNode({ data }: NodeProps<AtlasNodeData>) {
  const { person, evidenceCount, active, dimmed } = data;
  return (
    <div
      className={`atlas-person-node${person.placeholder ? ' atlas-person-placeholder' : ''}${active ? ' atlas-person-active' : ''}`}
      style={{ opacity: dimmed ? 0.16 : 1 }}
      data-person-id={person.id}
    >
      <Handle type="target" position={Position.Top} className="atlas-handle" />
      <div className="atlas-node-kicker">
        <span>{person.placeholder ? 'NEPOZNATI PRETK' : person.living ? 'Živa osoba' : 'Arhivski zapis'}</span>
        <span className="atlas-mono">{person.birth || '—'}</span>
      </div>
      <strong className="atlas-node-name">{person.name}</strong>
      <div className="atlas-node-meta">
        <span className="atlas-mono">{[person.birth, person.death].filter(Boolean).join(' – ') || person.id}</span>
        <span>{evidenceCount} dokaza</span>
      </div>
      <div className="atlas-node-badges">
        <span className="atlas-badge atlas-badge-private">OD-01</span>
        {person.placeholder ? <span className="atlas-badge atlas-badge-warning">OD-09</span> : null}
      </div>
      <Handle type="source" position={Position.Bottom} className="atlas-handle" />
    </div>
  );
}

function edgeColor(kind: AtlasRelationship['kind'], relative: 'parent' | 'partner' | 'child' | 'related'): string {
  if (relative === 'partner' || kind === 'partner') return '#C2A16A';
  if (relative === 'parent') return '#8F6F47';
  if (relative === 'child') return '#6F8F7B';
  return '#8B8B83';
}

export default function FamilyAtlas({
  persons,
  relationships: relationshipRecords,
  evidence,
  theme,
  onToggleTheme,
  focusRequest
}: FamilyAtlasProps) {
  const people = useMemo(() => mapAtlasPeople(persons), [persons]);
  const relationships = useMemo(() => mapAtlasRelationships(relationshipRecords), [relationshipRecords]);
  const branches = useMemo(() => getAtlasBranches(people, relationships), [people, relationships]);
  const [positions, setPositions] = useState<Map<string, AtlasLayoutPosition>>(new Map());
  const [layoutError, setLayoutError] = useState('');
  const [mode, setMode] = useState<AtlasMode>('overview');
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [instance, setInstance] = useState<ReactFlowInstance<AtlasNodeData, AtlasEdgeData> | null>(null);
  const [exportScale, setExportScale] = useState(2);
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState('');
  const canvasRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    setPositions(fallbackAtlasLayout(people));
    setLayoutError('');
    layoutAtlasPeople(people, relationships)
      .then((layout) => {
        if (active) setPositions(layout);
      })
      .catch(() => {
        if (active) setLayoutError('ELK layout nije dostupan; prikazan je rezervni raspored.');
      });
    return () => {
      active = false;
    };
  }, [people, relationships]);

  useEffect(() => {
    if (branches.length > 0 && !branches.some((branch) => branch.id === selectedBranchId)) {
      setSelectedBranchId(branches[0].id);
    }
    if (branches.length === 0) setSelectedBranchId('');
  }, [branches, selectedBranchId]);

  const selectedPerson = people.find((person) => person.id === selectedPersonId) ?? null;
  const selectedBranch = branches.find((branch) => branch.id === selectedBranchId) ?? null;
  const relatedIds = useMemo(
    () => (selectedPersonId ? getRelatedPersonIds(selectedPersonId, relationships) : null),
    [selectedPersonId, relationships]
  );
  const visiblePeople = useMemo(() => {
    if (mode === 'branch' && selectedBranch) {
      const ids = new Set(selectedBranch.personIds);
      return people.filter((person) => ids.has(person.id));
    }
    return people;
  }, [people, mode, selectedBranch]);

  const nodes = useMemo<Node<AtlasNodeData>[]>(() => {
    const visibleIds = new Set(visiblePeople.map((person) => person.id));
    return visiblePeople.map((person, index) => {
      const position = positions.get(person.id) ?? {
        x: (index % 4) * (ATLAS_NODE_WIDTH + 48),
        y: Math.floor(index / 4) * (ATLAS_NODE_HEIGHT + 56)
      };
      const active = person.id === selectedPersonId;
      const dimmed = mode === 'spotlight' && relatedIds !== null && !relatedIds.has(person.id);
      const linkedEvidence = evidence.filter(
        (item) =>
          item.subjectPersonId === person.id ||
          relationships.some(
            (relationship) =>
              visibleIds.has(relationship.fromId) &&
              visibleIds.has(relationship.toId) &&
              (relationship.fromId === person.id || relationship.toId === person.id) &&
              item.subjectRelationshipId === relationship.id
          )
      );
      return {
        id: person.id,
        type: 'person',
        position,
        data: {
          person,
          evidenceCount: linkedEvidence.length,
          active,
          dimmed
        },
        sourcePosition: Position.Bottom,
        targetPosition: Position.Top,
        draggable: false,
        connectable: false,
        deletable: false,
        selected: active,
        ariaLabel: person.name,
        style: { opacity: dimmed ? 0.16 : 1, width: ATLAS_NODE_WIDTH }
      };
    });
  }, [evidence, mode, positions, relationships, selectedPersonId, visiblePeople, relatedIds]);

  const edges = useMemo<Edge<AtlasEdgeData>[]>(() => {
    const visibleIds = new Set(visiblePeople.map((person) => person.id));
    return relationships
      .filter((relationship) => visibleIds.has(relationship.fromId) && visibleIds.has(relationship.toId))
      .map((relationship) => {
        const directlyConnected =
          mode === 'spotlight' &&
          selectedPersonId !== null &&
          (relationship.fromId === selectedPersonId || relationship.toId === selectedPersonId);
        const dimmed = mode === 'spotlight' && !directlyConnected;
        const relative =
          relationship.kind === 'parent' && selectedPersonId
            ? relationship.parentId === selectedPersonId
              ? 'child'
              : relationship.childId === selectedPersonId
                ? 'parent'
                : 'related'
            : relationship.kind;
        const color = edgeColor(relationship.kind, relative);
        return {
          id: relationship.id,
          source: relationship.fromId,
          target: relationship.toId,
          type: 'smoothstep',
          data: { kind: relationship.kind, label: relationship.type },
          ariaLabel: `${relationship.fromId} → ${relationship.toId}: ${relationship.type}`,
          animated: false,
          style: {
            stroke: color,
            strokeWidth: directlyConnected && relationship.kind === 'partner' ? 3 : directlyConnected ? 2.5 : 1.5,
            opacity: dimmed ? 0.16 : 0.82
          },
          className: `atlas-edge atlas-edge-${relative}`,
          markerEnd:
            relationship.kind === 'partner'
              ? undefined
              : { type: MarkerType.ArrowClosed, color, width: 18, height: 18 }
        };
      });
  }, [mode, relationships, selectedPersonId, visiblePeople]);

  function focusPerson(personId: string): void {
    setSelectedPersonId(personId);
    setMode('spotlight');
    if (instance) {
      instance.fitView({ nodes: [{ id: personId }], padding: 0.35, duration: 280, maxZoom: 1.25 });
    }
  }

  function focusBranch(branchId: string): void {
    setSelectedBranchId(branchId);
    setSelectedPersonId(null);
    setMode('branch');
    if (instance) {
      window.setTimeout(() => instance.fitView({ padding: 0.12, duration: 280 }), 80);
    }
  }

  useEffect(() => {
    if (!focusRequest) return;
    if (focusRequest.personId && people.some((person) => person.id === focusRequest.personId)) {
      focusPerson(focusRequest.personId);
    } else if (focusRequest.branchId && branches.some((branch) => branch.id === focusRequest.branchId)) {
      focusBranch(focusRequest.branchId);
    }
  }, [focusRequest, people, branches]);

  async function runExport(kind: 'png' | 'pdf'): Promise<void> {
    const flowElement = canvasRef.current?.querySelector<HTMLElement>('.react-flow');
    if (!flowElement || !instance || nodes.length === 0) {
      setExportMessage('Stablo još nije spremno za eksport.');
      return;
    }
    setExporting(true);
    setExportMessage('');
    try {
      const background = theme === 'dark' ? '#121212' : '#F3F4F0';
      if (kind === 'png') {
        await exportAtlasPng(flowElement, instance.getNodes(), exportScale, background);
      } else {
        await exportAtlasPdf(flowElement, instance.getNodes(), exportScale, background);
      }
      setExportMessage(kind === 'png' ? 'PNG atlas je pripremljen.' : 'PDF atlas je pripremljen.');
    } catch (error) {
      setExportMessage(error instanceof Error ? error.message : 'Eksport nije uspio.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="atlas-tree-section" aria-label="Interaktivni porodični atlas">
      <div className="atlas-tree-heading">
        <div>
          <span className="atlas-eyebrow">Digitalni porodični atlas</span>
          <h2>Stablo sjećanja</h2>
        </div>
        <span className="atlas-mono">{visiblePeople.length} osoba · {edges.length} veza</span>
      </div>
      {layoutError ? <p className="atlas-layout-note" role="status">{layoutError}</p> : null}
      <div className="atlas-tree-layout">
        <div className="atlas-tree-canvas" ref={canvasRef}>
          {people.length === 0 ? (
            <div className="atlas-empty atlas-tree-empty">
              <span className="atlas-eyebrow">Prazan arhiv</span>
              <h3>Stablo još čeka prvo zapis</h3>
              <p>Dodajte sintetičku osobu u arhivskim alatima ispod.</p>
            </div>
          ) : (
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onInit={setInstance}
              onNodeClick={(_, node) => focusPerson(node.id)}
              fitView
              fitViewOptions={{ padding: 0.12 }}
              minZoom={0.2}
              maxZoom={3}
              nodesDraggable={false}
              nodesConnectable={false}
              elementsSelectable
              deleteKeyCode={null}
              className="atlas-react-flow"
            >
              <Background gap={28} size={1} color={theme === 'dark' ? '#2C2C2C' : '#D8D5CC'} />
              <MiniMap
                className="atlas-minimap"
                nodeColor={(node) => {
                  const person = (node.data as AtlasNodeData | undefined)?.person;
                  return person?.placeholder ? '#8F6F47' : person?.private ? '#C2A16A' : '#6F8F7B';
                }}
                maskColor={theme === 'dark' ? 'rgba(18,18,18,0.72)' : 'rgba(243,244,240,0.72)'}
              />
            </ReactFlow>
          )}
          <div className="atlas-toolbar" aria-label="Kontrole atlasa">
            <div className="atlas-toolbar-group">
              <button type="button" onClick={() => instance?.zoomIn()} aria-label="Uvećaj stablo">+</button>
              <button type="button" onClick={() => instance?.zoomOut()} aria-label="Smanji stablo">−</button>
              <button type="button" onClick={() => instance?.fitView({ padding: 0.12, duration: 250 })}>Fit / Reset</button>
            </div>
            <div className="atlas-toolbar-group">
              <select
                aria-label="Režim prikaza"
                value={mode}
                onChange={(event) => {
                  const nextMode = event.target.value as AtlasMode;
                  setMode(nextMode);
                  if (nextMode !== 'spotlight') setSelectedPersonId(null);
                  if (nextMode === 'branch' && !selectedBranchId && branches[0]) setSelectedBranchId(branches[0].id);
                }}
              >
                <option value="overview">Overview</option>
                <option value="branch">Branch</option>
                <option value="spotlight">Spotlight</option>
              </select>
              {mode === 'branch' ? (
                <select
                  aria-label="Odabir grane"
                  value={selectedBranchId}
                  onChange={(event) => focusBranch(event.target.value)}
                >
                  {branches.map((branch) => <option value={branch.id} key={branch.id}>{branch.label}</option>)}
                </select>
              ) : null}
            </div>
            <div className="atlas-toolbar-group">
              <button type="button" onClick={onToggleTheme} aria-label="Promijeni temu">
                {theme === 'dark' ? 'Svijetla' : 'Tamna'}
              </button>
              <select aria-label="Rezolucija PNG" value={exportScale} onChange={(event) => setExportScale(Number(event.target.value))}>
                <option value={2}>2×</option>
                <option value={3}>3×</option>
                <option value={4}>4×</option>
              </select>
              <button type="button" disabled={exporting || nodes.length === 0} onClick={() => void runExport('png')}>PNG</button>
              <button type="button" disabled={exporting || nodes.length === 0} onClick={() => void runExport('pdf')}>PDF</button>
            </div>
          </div>
          {exportMessage ? <p className="atlas-export-message" role="status">{exportMessage}</p> : null}
        </div>
        {selectedPerson ? (
          <PersonInspector
            person={selectedPerson}
            people={people}
            relationships={relationships}
            evidence={evidence}
            onSelectPerson={focusPerson}
            onClose={() => setSelectedPersonId(null)}
          />
        ) : null}
      </div>
      <div className="atlas-print-sheet" aria-hidden="true">
        <h1>ROOTS · Porodica Mulalić</h1>
        <div className="atlas-print-grid">
          {people.map((person) => (
            <article className="atlas-print-person" key={person.id}>
              <h2>{person.name}</h2>
              <p className="atlas-mono">{[person.birth, person.death].filter(Boolean).join(' – ')}</p>
              <p>{person.placeholder ? 'Unresolved placeholder · OD-09' : person.private ? 'Privatno · OD-01' : 'Arhivski zapis'}</p>
            </article>
          ))}
        </div>
        <h2>Veze</h2>
        <ul>
          {relationships.map((relationship) => (
            <li key={relationship.id}>{relationship.fromId} → {relationship.toId} · {relationship.type}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
