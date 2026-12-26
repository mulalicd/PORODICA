'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import ReactFlow, {
  Background,
  BaseEdge,
  getBezierPath,
  getStraightPath,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
  type ReactFlowInstance
} from 'reactflow';
import PersonInspector from './PersonInspector';
import SafeMediaImage from './SafeMediaImage';
import {
  getAtlasBranches,
  getAtlasGenerations,
  getSpotlightRelation,
  evidenceForPersonWithRelationships,
  relationshipTypeLabel,
  confidenceBadgeText,
  mapAtlasPeople,
  mediaForPerson,
  mapAtlasRelationships,
  type AtlasMediaItem,
  type AtlasPerson,
  type AtlasRecord,
  type AtlasRelationship,
  type AtlasSpotlightRelation
} from './atlasModel';
import {
  ATLAS_NODE_HEIGHT,
  ATLAS_NODE_WIDTH,
  atlasPartnerCenterForPerson,
  atlasPartnerPairForRelationship,
  fallbackAtlasLayout,
  layoutAtlasPeople,
  type AtlasLayoutPosition
} from './atlasLayout';
import { getAtlasLayoutProfile, isAtlasDesktop } from './atlasResponsive';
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
  generation: number;
  relation: AtlasSpotlightRelation;
  active: boolean;
  dimmed: boolean;
  portrait: AtlasMediaItem | null;
}

interface AtlasEdgeData {
  kind: AtlasRelationship['kind'];
  label: string;
  color: string;
  gradientTo: string;
  dimmed: boolean;
  pairCenter?: AtlasLayoutPosition;
}

const nodeTypes = { person: PersonNode };

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toLocaleUpperCase('bs'))
    .join('');
}

function PersonNode({ data }: NodeProps<AtlasNodeData>) {
  const { person, evidenceCount, generation, relation, active, dimmed, portrait } = data;
  return (
    <div
      className={`atlas-person-node atlas-medallion atlas-generation-${generation % 4} atlas-relation-${relation}${person.placeholder ? ' atlas-person-placeholder' : ''}${active ? ' atlas-person-active' : ''}${dimmed ? ' atlas-node-dimmed' : ''}`}
      data-person-id={person.id}
    >
      <Handle id="atlas-top" type="target" position={Position.Top} className="atlas-handle" />
      <Handle id="atlas-bottom" type="source" position={Position.Bottom} className="atlas-handle" />
      <Handle id="atlas-left" type="target" position={Position.Left} className="atlas-handle" />
      <Handle id="atlas-right" type="source" position={Position.Right} className="atlas-handle" />
      <span className="atlas-node-generation-rail" aria-hidden="true" />
      <div className="atlas-node-content">
        <div className="atlas-node-portrait" aria-hidden="true">
          <SafeMediaImage
            item={portrait}
            alt=""
            className="atlas-node-photo"
            fallback={<span className="atlas-node-monogram">{initials(person.name)}</span>}
          />
        </div>
        <div className="atlas-node-copy">
          <div className="atlas-node-kicker">
            <span>Generacija {generation + 1}</span>
            <span className="atlas-mono">{person.birth || '—'}</span>
          </div>
          <strong className="atlas-node-name">{person.name}</strong>
          <div className="atlas-node-meta">
            <span className="atlas-mono">{[person.birth, person.death].filter(Boolean).join(' – ') || person.id}</span>
            <span>{evidenceCount} dokaza</span>
          </div>
          <div className="atlas-node-badges">
            <span className="atlas-badge atlas-badge-private">OD-01</span>
            {person.confidenceLabel ? <span className="atlas-badge atlas-badge-confidence" title={person.confidenceLabel}>{confidenceBadgeText(person.confidenceLabel)}</span> : null}
            {person.placeholder ? <span className="atlas-badge atlas-badge-warning">OD-09</span> : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function edgeRelation(
  relationship: AtlasRelationship,
  selectedPersonId: string | null
): 'parent' | 'partner' | 'child' | 'related' {
  if (relationship.kind === 'partner') return 'partner';
  if (relationship.kind === 'parent' && selectedPersonId) {
    if (relationship.parentId === selectedPersonId) return 'child';
    if (relationship.childId === selectedPersonId) return 'parent';
  }
  return 'related';
}

function edgeColors(
  relationship: AtlasRelationship,
  relative: 'parent' | 'partner' | 'child' | 'related',
  highlighted: boolean,
  theme: AtlasTheme
): [string, string] {
  if (highlighted && relative === 'parent') return ['#5FA8D3', '#5FA8D3'];
  if (highlighted && relative === 'child') return ['#52B788', '#52B788'];
  if (highlighted && relative === 'partner') return ['#E2BE74', '#C9A25B'];
  if (relationship.kind === 'partner') {
    return theme === 'dark' ? ['#E2BE74', '#8F6F47'] : ['#8F6F47', '#315A46'];
  }
  if (relationship.kind === 'parent') {
    return theme === 'dark' ? ['#C9A25B', '#8F6F47'] : ['#8F6F47', '#315A46'];
  }
  return theme === 'dark' ? ['#9FB0B8', '#6C808A'] : ['#5C5852', '#7C776F'];
}

function AtlasBezierEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  markerEnd,
  data
}: EdgeProps<AtlasEdgeData>) {
  const [edgePath] = data?.kind === 'partner'
    ? getStraightPath({ sourceX, sourceY, targetX, targetY })
    : getBezierPath({
        sourceX: data?.pairCenter?.x ?? sourceX,
        sourceY: data?.pairCenter?.y ?? sourceY,
        sourcePosition: data?.pairCenter ? Position.Bottom : sourcePosition,
        targetX,
        targetY,
        targetPosition
      });
  const gradientId = `atlas-edge-gradient-${id.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  const color = data?.color ?? '#C9A25B';
  const gradientTo = data?.gradientTo ?? '#8F6F47';
  return (
    <>
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={color} />
          <stop offset="100%" stopColor={gradientTo} />
        </linearGradient>
      </defs>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        style={{ ...style, stroke: `url(#${gradientId})` }}
      />
    </>
  );
}

const edgeTypes = { atlasBezier: AtlasBezierEdge };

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
  const generations = useMemo(() => getAtlasGenerations(people, relationships), [people, relationships]);
  const [positions, setPositions] = useState<Map<string, AtlasLayoutPosition>>(new Map());
  const [layoutError, setLayoutError] = useState('');
  const [mode, setMode] = useState<AtlasMode>('overview');
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [inspectorClosing, setInspectorClosing] = useState(false);
  const [instance, setInstance] = useState<ReactFlowInstance<AtlasNodeData, AtlasEdgeData> | null>(null);
  const [exportScale, setExportScale] = useState(2);
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState('');
  const [viewportWidth, setViewportWidth] = useState(1280);
  const canvasRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const layoutProfile = getAtlasLayoutProfile(viewportWidth);
  const showMinimap = isAtlasDesktop(viewportWidth);

  useEffect(() => {
    const updateWidth = () => setViewportWidth(window.innerWidth);
    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    setPositions(fallbackAtlasLayout(people, relationships));
    setLayoutError('');
    layoutAtlasPeople(people, relationships)
      .then((layout) => {
        if (active) setPositions(layout);
      })
      .catch(() => {
        if (active) setLayoutError('ELK raspored nije dostupan; prikazan je rezervni raspored.');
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
  const visiblePeople = useMemo(() => {
    if (mode === 'branch' && selectedBranch) {
      const ids = new Set(selectedBranch.personIds);
      return people.filter((person) => ids.has(person.id));
    }
    return people;
  }, [people, mode, selectedBranch]);

  const nodes = useMemo<Node<AtlasNodeData>[]>(() => {
    return visiblePeople.map((person, index) => {
      const position = positions.get(person.id) ?? {
        x: (index % 4) * (ATLAS_NODE_WIDTH + 48),
        y: Math.floor(index / 4) * (ATLAS_NODE_HEIGHT + 56)
      };
      const active = person.id === selectedPersonId;
      const relation = mode === 'spotlight' && selectedPersonId
        ? getSpotlightRelation(person.id, selectedPersonId, relationships)
        : 'none';
      const dimmed = mode === 'spotlight' && relation !== 'focus' && relation !== 'parent' && relation !== 'partner' && relation !== 'child';
      const linkedEvidence = evidenceForPersonWithRelationships(
        evidence,
        person,
        relationships
      );
      return {
        id: person.id,
        type: 'person',
        position,
        data: {
          person,
          evidenceCount: linkedEvidence.length,
          generation: generations.get(person.id) ?? person.generation,
          relation,
          active,
          dimmed,
          portrait: mediaForPerson(evidence, person, relationships).find((item) => item.kind === 'image') ?? null
        },
        sourcePosition: Position.Bottom,
        targetPosition: Position.Top,
        draggable: false,
        connectable: false,
        deletable: false,
        selected: active,
        ariaLabel: person.name,
        style: {
          opacity: dimmed ? 0.14 : 1,
          filter: dimmed ? 'grayscale(0.75)' : 'none',
          transition: 'opacity 280ms ease',
          width: ATLAS_NODE_WIDTH
        }
      };
    });
  }, [evidence, generations, mode, positions, relationships, selectedPersonId, visiblePeople]);

  const edges = useMemo<Edge<AtlasEdgeData>[]>(() => {
    const visibleIds = new Set(visiblePeople.map((person) => person.id));
    const visibleRelationships = relationships.filter(
      (relationship) => visibleIds.has(relationship.fromId) && visibleIds.has(relationship.toId)
    );
    return visibleRelationships.map((relationship) => {
        const relative = edgeRelation(relationship, selectedPersonId);
        const directlyConnected =
          mode === 'spotlight' &&
          selectedPersonId !== null &&
          (relationship.fromId === selectedPersonId || relationship.toId === selectedPersonId) &&
          (relative === 'parent' || relative === 'partner' || relative === 'child');
        const dimmed = mode === 'spotlight' && !directlyConnected;
        const [color, gradientTo] = edgeColors(relationship, relative, directlyConnected, theme);
        const partnerPair = relationship.kind === 'partner'
          ? atlasPartnerPairForRelationship(relationship, positions)
          : null;
        const pairCenter = relationship.kind === 'parent'
          ? atlasPartnerCenterForPerson(relationship.parentId ?? relationship.fromId, visibleRelationships, positions)
          : null;
        const source = partnerPair?.leftId ?? relationship.fromId;
        const target = partnerPair?.rightId ?? relationship.toId;
        return {
          id: relationship.id,
          source,
          target,
          sourceHandle: relationship.kind === 'partner' ? 'atlas-right' : 'atlas-bottom',
          targetHandle: relationship.kind === 'partner' ? 'atlas-left' : 'atlas-top',
          type: 'atlasBezier',
          data: { kind: relationship.kind, label: relationshipTypeLabel(relationship.type), color, gradientTo, dimmed, ...(pairCenter ? { pairCenter } : {}) },
          ariaLabel: `${relationship.fromId} → ${relationship.toId}: ${relationshipTypeLabel(relationship.type)}`,
          animated: false,
          style: {
            stroke: color,
            strokeWidth: directlyConnected && relationship.kind === 'partner' ? 2.8 : directlyConnected ? 2.4 : 1.8,
            opacity: dimmed ? 0.14 : 0.82,
            filter: dimmed ? 'grayscale(0.75)' : 'none',
            transition: 'opacity 280ms ease'
          },
          className: `atlas-edge atlas-edge-${relative}${dimmed ? ' atlas-edge-dimmed' : ''}`,
          markerEnd:
            relationship.kind === 'partner'
              ? undefined
              : { type: MarkerType.ArrowClosed, color, width: 18, height: 18 }
        };
      });
  }, [mode, positions, relationships, selectedPersonId, theme, visiblePeople]);

  function clearCloseTimer(): void {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function focusPerson(personId: string): void {
    clearCloseTimer();
    setInspectorClosing(false);
    setSelectedPersonId(personId);
    setMode('spotlight');
    if (instance) {
      instance.fitView({ nodes: [{ id: personId }], padding: 0.35, duration: 280, maxZoom: 1.25 });
    }
  }

  function closeInspector(): void {
    if (!selectedPersonId || inspectorClosing) return;
    setInspectorClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      setSelectedPersonId(null);
      setInspectorClosing(false);
      closeTimerRef.current = null;
    }, 220);
  }

  function focusBranch(branchId: string): void {
    clearCloseTimer();
    setInspectorClosing(false);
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

  function changeMode(nextMode: AtlasMode): void {
    clearCloseTimer();
    setInspectorClosing(false);
    setMode(nextMode);
    if (nextMode !== 'spotlight') setSelectedPersonId(null);
    if (nextMode === 'branch' && !selectedBranchId && branches[0]) {
      setSelectedBranchId(branches[0].id);
    }
    if (nextMode === 'spotlight' && selectedPersonId) {
      focusPerson(selectedPersonId);
    }
    if (nextMode === 'overview' || nextMode === 'branch') {
      window.setTimeout(() => instance?.fitView({ padding: 0.12, duration: 280 }), 80);
    }
  }

  async function runExport(kind: 'png' | 'pdf'): Promise<void> {
    const flowElement = canvasRef.current?.querySelector<HTMLElement>('.react-flow');
    if (!flowElement || !instance || nodes.length === 0) {
      setExportMessage('Stablo još nije spremno za izvoz.');
      return;
    }
    setExporting(true);
    setExportMessage('');
    try {
      const background = theme === 'dark' ? '#060D12' : '#F3F4F0';
      if (kind === 'png') {
        await exportAtlasPng(flowElement, instance.getNodes(), exportScale, background);
      } else {
        await exportAtlasPdf(flowElement, instance.getNodes(), exportScale, background);
      }
      setExportMessage(kind === 'png' ? 'PNG atlas je pripremljen.' : 'PDF atlas je pripremljen.');
    } catch (error) {
      setExportMessage(error instanceof Error ? error.message : 'Izvoz nije uspio.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="atlas-tree-section" aria-label="Interaktivni porodični atlas" data-layout={layoutProfile}>
      <div className="atlas-tree-heading">
        <div>
          <span className="atlas-eyebrow">Digitalni porodični atlas</span>
          <h2>Stablo sjećanja</h2>
        </div>
        <span className="atlas-mono">{visiblePeople.length} osoba · {edges.length} veza · {mode === 'overview' ? 'Pregled' : mode === 'branch' ? 'Grana' : 'Fokus'}</span>
      </div>
      {layoutError ? <p className="atlas-layout-note" role="status">{layoutError}</p> : null}
      <div className={`atlas-tree-layout${selectedPerson ? ' atlas-tree-layout-inspector-open' : ''}`}>
        <div className="atlas-tree-canvas" ref={canvasRef}>
          {people.length === 0 ? (
            <div className="atlas-empty atlas-tree-empty">
              <span className="atlas-eyebrow">Prazan arhiv</span>
              <h3>Stablo još čeka prvi zapis</h3>
              <p>Dodajte sintetičku osobu u arhivskim alatima ispod.</p>
            </div>
          ) : (
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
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
              <Background gap={28} size={1} color={theme === 'dark' ? '#29414B' : '#D8D5CC'} />
              {showMinimap ? (
                <MiniMap
                  className="atlas-minimap"
                  nodeColor={(node) => {
                    const person = (node.data as AtlasNodeData | undefined)?.person;
                    return person?.placeholder ? '#8F6F47' : person?.private ? '#C9A25B' : '#52B788';
                  }}
                  maskColor={theme === 'dark' ? 'rgba(6,13,18,0.72)' : 'rgba(243,244,240,0.72)'}
                />
              ) : null}
            </ReactFlow>
          )}
          <div className="atlas-toolbar" aria-label="Kontrole atlasa">
            <div className="atlas-toolbar-group">
              <button type="button" onClick={() => instance?.zoomIn()} aria-label="Uvećaj stablo">+</button>
              <button type="button" onClick={() => instance?.zoomOut()} aria-label="Smanji stablo">−</button>
              <button type="button" onClick={() => instance?.fitView({ padding: 0.12, duration: 250 })}>Prilagodi / Resetuj</button>
            </div>
            <div className="atlas-toolbar-group">
              <select
                aria-label="Režim prikaza"
                value={mode}
                onChange={(event) => changeMode(event.target.value as AtlasMode)}
              >
                <option value="overview">Pregled</option>
                <option value="branch">Grana</option>
                <option value="spotlight">Fokus</option>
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
                Tamna / Svijetla
              </button>
              <select aria-label="Rezolucija PNG" value={exportScale} onChange={(event) => setExportScale(Number(event.target.value))}>
                <option value={2}>2×</option>
                <option value={4}>4×</option>
              </select>
              <button type="button" disabled={exporting || nodes.length === 0} onClick={() => void runExport('png')}>Preuzmi PNG ({exportScale}×)</button>
              <button type="button" disabled={exporting || nodes.length === 0} onClick={() => void runExport('pdf')}>Preuzmi PDF</button>
              <button type="button" onClick={() => window.print()}>Štampaj</button>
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
            closing={inspectorClosing}
            onSelectPerson={focusPerson}
            onClose={closeInspector}
          />
        ) : null}
      </div>
      <div className="atlas-print-sheet" aria-hidden="true">
        <h1>Porodica</h1>
        <div className="atlas-print-grid">
          {people.map((person) => (
            <article className="atlas-print-person" key={person.id}>
              <h2>{person.name}</h2>
              <p className="atlas-mono">{[person.birth, person.death].filter(Boolean).join(' – ')}</p>
              <p>{person.placeholder ? 'Nerešena osoba · OD-09' : person.private ? 'Privatno · OD-01' : 'Arhivski zapis'}</p>
            </article>
          ))}
        </div>
        <h2>Veze</h2>
        <ul>
          {relationships.map((relationship) => (
            <li key={relationship.id}>{relationship.fromId} → {relationship.toId} · {relationshipTypeLabel(relationship.type)}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
