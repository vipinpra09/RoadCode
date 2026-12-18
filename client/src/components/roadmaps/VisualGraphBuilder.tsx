import type { Difficulty, GraphEdgeInput, GraphNodeInput, Priority } from '@roadcode/shared';
import {
  ArrowRight,
  GitBranch,
  Layers,
  Link2,
  MousePointerClick,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { cn, getSafeUrl } from '../../lib/utils';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Input, Label, Select, Textarea } from '../ui/input';

const NODE_W = 236;
const NODE_H = 88;
const CANVAS_W = 1400;
const CANVAS_H = 920;

export function makeStarterGraph(): {
  nodes: GraphNodeInput[];
  edges: GraphEdgeInput[];
} {
  return {
    nodes: [
      {
        id: 'n-phase-1',
        kind: 'PHASE',
        title: 'Phase 1: Foundations',
        description: 'Core fundamentals before advancing',
        difficulty: 'BEGINNER',
        priority: 'HIGH',
        estimatedMinutes: 60,
        x: 120,
        y: 120,
      },
      {
        id: 'n-topic-1',
        kind: 'TOPIC',
        title: 'Core Concepts & Syntax',
        description: 'Start here and build mental models',
        difficulty: 'BEGINNER',
        priority: 'CRITICAL',
        estimatedMinutes: 90,
        x: 440,
        y: 70,
      },
      {
        id: 'n-topic-2',
        kind: 'TOPIC',
        title: 'Hands-on Mini Project',
        description: 'Apply concepts in a real build',
        difficulty: 'INTERMEDIATE',
        priority: 'HIGH',
        estimatedMinutes: 120,
        x: 780,
        y: 160,
      },
    ],
    edges: [
      { id: 'e-1', source: 'n-phase-1', target: 'n-topic-1', label: '' },
      { id: 'e-2', source: 'n-topic-1', target: 'n-topic-2', label: '' },
    ],
  };
}

export function VisualGraphBuilder({
  nodes,
  edges,
  onChange,
  onSave,
  saving = false,
  saveLabel = 'Save Roadmap',
}: {
  nodes: GraphNodeInput[];
  edges: GraphEdgeInput[];
  onChange: (next: { nodes: GraphNodeInput[]; edges: GraphEdgeInput[] }) => void;
  onSave: () => void;
  saving?: boolean;
  saveLabel?: string;
}) {
  const canvasRef = useRef<HTMLDivElement | null>(null);

  const [zoom, setZoom] = useState(1);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    nodes[0]?.id || null,
  );
  const [connectMode, setConnectMode] = useState(false);
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);

  // Dragging node state
  const [dragging, setDragging] = useState<{
    nodeId: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  // Dragging arrow from port state
  const [portDragFromId, setPortDragFromId] = useState<string | null>(null);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const selectedNode = selectedNodeId ? nodeMap.get(selectedNodeId) || null : null;

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const el = canvasRef.current;
    if (!el) return { x: 100, y: 100 };
    const rect = el.getBoundingClientRect();
    return {
      x: Math.max(16, Math.min(CANVAS_W - NODE_W - 16, (clientX - rect.left) / zoom)),
      y: Math.max(16, Math.min(CANVAS_H - NODE_H - 16, (clientY - rect.top) / zoom)),
    };
  };

  const addNode = (kind: 'PHASE' | 'TOPIC', coords?: { x: number; y: number }) => {
    const id = `n-${kind.toLowerCase()}-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 5)}`;
    const count = nodes.length;
    const x = coords?.x ?? 120 + ((count * 90) % 760);
    const y = coords?.y ?? 90 + Math.floor(count / 3) * 140;

    const newNode: GraphNodeInput = {
      id,
      kind,
      title: kind === 'PHASE' ? `Phase ${nodes.filter((n) => n.kind === 'PHASE').length + 1}` : 'New Topic',
      description: '',
      difficulty: 'BEGINNER',
      priority: kind === 'PHASE' ? 'HIGH' : 'MEDIUM',
      estimatedMinutes: 60,
      x: Math.round(x),
      y: Math.round(y),
    };

    const nextNodes = [...nodes, newNode];
    onChange({ nodes: nextNodes, edges });
    setSelectedNodeId(id);
  };

  const addEdge = (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;
    const exists = edges.some(
      (e) => e.source === sourceId && e.target === targetId,
    );
    if (exists) return;

    const newEdge: GraphEdgeInput = {
      id: `e-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      source: sourceId,
      target: targetId,
      label: '',
    };
    onChange({ nodes, edges: [...edges, newEdge] });
  };

  const removeEdge = (edgeId: string) => {
    onChange({
      nodes,
      edges: edges.filter((e) => e.id !== edgeId),
    });
  };

  const updateSelectedNode = (patch: Partial<GraphNodeInput>) => {
    if (!selectedNodeId) return;
    onChange({
      nodes: nodes.map((n) => (n.id === selectedNodeId ? { ...n, ...patch } : n)),
      edges,
    });
  };

  const deleteSelectedNode = () => {
    if (!selectedNodeId) return;
    onChange({
      nodes: nodes.filter((n) => n.id !== selectedNodeId),
      edges: edges.filter(
        (e) => e.source !== selectedNodeId && e.target !== selectedNodeId,
      ),
    });
    setSelectedNodeId(null);
  };

  const autoLayout = () => {
    // Layer nodes left-to-right by longest incoming path depth
    const inDeg = new Map<string, number>();
    const outMap = new Map<string, string[]>();
    for (const n of nodes) {
      inDeg.set(n.id, 0);
      outMap.set(n.id, []);
    }
    for (const e of edges) {
      if (nodeMap.has(e.source) && nodeMap.has(e.target) && e.source !== e.target) {
        inDeg.set(e.target, (inDeg.get(e.target) || 0) + 1);
        outMap.get(e.source)!.push(e.target);
      }
    }

    const depth = new Map<string, number>();
    const queue = nodes.filter((n) => (inDeg.get(n.id) || 0) === 0).map((n) => n.id);
    for (const q of queue) depth.set(q, 0);

    let head = 0;
    while (head < queue.length) {
      const curr = queue[head++];
      const d = depth.get(curr) || 0;
      for (const nxt of outMap.get(curr) || []) {
        depth.set(nxt, Math.max(depth.get(nxt) || 0, d + 1));
        inDeg.set(nxt, (inDeg.get(nxt) || 1) - 1);
        if ((inDeg.get(nxt) || 0) <= 0 && !queue.includes(nxt)) {
          queue.push(nxt);
        }
      }
    }

    const columns = new Map<number, GraphNodeInput[]>();
    for (const n of nodes) {
      const col = depth.get(n.id) ?? 0;
      const list = columns.get(col) || [];
      list.push(n);
      columns.set(col, list);
    }

    const repositioned: GraphNodeInput[] = [];
    for (const [col, list] of columns.entries()) {
      list.forEach((n, rowIdx) => {
        repositioned.push({
          ...n,
          x: 60 + col * 300,
          y: 70 + rowIdx * 135,
        });
      });
    }
    onChange({ nodes: repositioned, edges });
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const coords = toCanvasCoords(e.clientX, e.clientY);

    if (dragging) {
      const nextX = Math.max(12, Math.min(CANVAS_W - NODE_W - 12, coords.x - dragging.offsetX));
      const nextY = Math.max(12, Math.min(CANVAS_H - NODE_H - 12, coords.y - dragging.offsetY));
      onChange({
        nodes: nodes.map((n) =>
          n.id === dragging.nodeId
            ? { ...n, x: Math.round(nextX), y: Math.round(nextY) }
            : n,
        ),
        edges,
      });
      return;
    }

    if (portDragFromId || (connectMode && connectFromId)) {
      const el = canvasRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setPointerPos({
        x: (e.clientX - rect.left) / zoom,
        y: (e.clientY - rect.top) / zoom,
      });
    }
  };

  const handleCanvasPointerUp = () => {
    setDragging(null);
    setPortDragFromId(null);
    setPointerPos(null);
  };

  useEffect(() => {
    if (!dragging && !portDragFromId) return;
    const onWindowPointerUp = () => {
      setDragging(null);
      setPortDragFromId(null);
      setPointerPos(null);
    };
    window.addEventListener('pointerup', onWindowPointerUp);
    return () => window.removeEventListener('pointerup', onWindowPointerUp);
  }, [dragging, portDragFromId]);

  const handleNodeClick = (nodeId: string) => {
    setSelectedNodeId(nodeId);
    if (connectMode) {
      if (!connectFromId) {
        setConnectFromId(nodeId);
      } else if (connectFromId === nodeId) {
        setConnectFromId(null);
      } else {
        addEdge(connectFromId, nodeId);
        setConnectFromId(null);
      }
    }
  };

  const activeSourceId = portDragFromId || (connectMode ? connectFromId : null);
  const activeSourceNode = activeSourceId ? nodeMap.get(activeSourceId) : null;

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => addNode('PHASE')}
          >
            <Layers className="h-3.5 w-3.5 text-navy-900" />
            + Phase Node
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => addNode('TOPIC')}
          >
            <Plus className="h-3.5 w-3.5 text-blue-600" />
            + Topic Node
          </Button>

          <Button
            type="button"
            variant={connectMode ? 'gradient' : 'outline'}
            size="sm"
            onClick={() => {
              setConnectMode((v) => !v);
              setConnectFromId(null);
            }}
          >
            <GitBranch className="h-3.5 w-3.5" />
            {connectMode
              ? connectFromId
                ? 'Click Target Node...'
                : 'Arrow Mode: Click Source'
              : 'Connect with Arrow'}
          </Button>

          <Button type="button" variant="ghost" size="sm" onClick={autoLayout}>
            <Wand2 className="h-3.5 w-3.5 text-violet-600" />
            Auto-Arrange
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-1.5 py-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.1).toFixed(2))))}
              aria-label="Zoom out"
              className="rounded p-1 text-slate-600 hover:bg-white"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="w-10 text-center text-xs font-semibold text-navy-900">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.3, Number((z + 0.1).toFixed(2))))}
              aria-label="Zoom in"
              className="rounded p-1 text-slate-600 hover:bg-white"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          <Button
            type="button"
            variant="gradient"
            size="sm"
            loading={saving}
            disabled={nodes.length === 0}
            onClick={onSave}
          >
            <Save className="h-3.5 w-3.5" />
            {saveLabel}
          </Button>
        </div>
      </div>

      {/* Helper Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-2 text-xs text-blue-900 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200">
        <span className="flex items-center gap-2">
          <MousePointerClick className="h-4 w-4 text-blue-600 shrink-0" />
          <span>
            <strong>Tip:</strong> Drag any node to move it. Drag from a node&apos;s{' '}
            <span className="inline-block rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
              →
            </span>{' '}
            port (or toggle <strong>Connect with Arrow</strong>) onto another node to draw
            an arrow. Double-click canvas to drop a new Topic node.
          </span>
        </span>
        <Badge variant="blue">
          {nodes.length} nodes · {edges.length} arrows
        </Badge>
      </div>

      {/* Canvas + Inspector */}
      <div className="grid gap-5 lg:grid-cols-4">
        {/* 2D Graph Canvas */}
        <div className="lg:col-span-3 overflow-auto rounded-3xl border border-slate-200 roadcode-dot-canvas shadow-inner max-h-[680px] dark:border-slate-800">
          <div
            style={{
              width: `${CANVAS_W * zoom}px`,
              height: `${CANVAS_H * zoom}px`,
            }}
          >
            <div
              ref={canvasRef}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onDoubleClick={(e) => {
                if (e.target === e.currentTarget) {
                  addNode('TOPIC', toCanvasCoords(e.clientX, e.clientY));
                }
              }}
              style={{
                width: `${CANVAS_W}px`,
                height: `${CANVAS_H}px`,
                transform: `scale(${zoom})`,
                transformOrigin: 'top left',
              }}
              className="relative select-none"
            >
              {/* SVG Arrow Layer */}
              <svg
                width={CANVAS_W}
                height={CANVAS_H}
                viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
                className="absolute inset-0 pointer-events-none"
              >
                <defs>
                  <marker
                    id="roadcode-arrowhead"
                    markerWidth="10"
                    markerHeight="7"
                    refX="9"
                    refY="3.5"
                    orient="auto"
                  >
                    <polygon points="0 0, 10 3.5, 0 7" fill="#2563EB" />
                  </marker>
                  <marker
                    id="roadcode-arrowhead-draft"
                    markerWidth="10"
                    markerHeight="7"
                    refX="9"
                    refY="3.5"
                    orient="auto"
                  >
                    <polygon points="0 0, 10 3.5, 0 7" fill="#7C3AED" />
                  </marker>
                </defs>

                {edges.map((edge) => {
                  const src = nodeMap.get(edge.source);
                  const tgt = nodeMap.get(edge.target);
                  if (!src || !tgt) return null;

                  const x1 = src.x + NODE_W;
                  const y1 = src.y + NODE_H / 2;
                  const x2 = tgt.x;
                  const y2 = tgt.y + NODE_H / 2;
                  const dx = Math.max(60, Math.abs(x2 - x1) * 0.5);
                  const path = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;

                  return (
                    <g key={edge.id}>
                      <path
                        d={path}
                        stroke="#2563EB"
                        strokeWidth="2.5"
                        fill="none"
                        markerEnd="url(#roadcode-arrowhead)"
                      />
                    </g>
                  );
                })}

                {/* Live rubber-band arrow while connecting */}
                {activeSourceNode && pointerPos && (
                  <path
                    d={`M ${activeSourceNode.x + NODE_W} ${
                      activeSourceNode.y + NODE_H / 2
                    } C ${activeSourceNode.x + NODE_W + 70} ${
                      activeSourceNode.y + NODE_H / 2
                    }, ${pointerPos.x - 70} ${pointerPos.y}, ${pointerPos.x} ${
                      pointerPos.y
                    }`}
                    stroke="#7C3AED"
                    strokeWidth="2.5"
                    strokeDasharray="6 4"
                    fill="none"
                    markerEnd="url(#roadcode-arrowhead-draft)"
                  />
                )}
              </svg>

              {/* Clickable Edge Midpoint Delete Pills */}
              {edges.map((edge) => {
                const src = nodeMap.get(edge.source);
                const tgt = nodeMap.get(edge.target);
                if (!src || !tgt) return null;
                const midX = (src.x + NODE_W + tgt.x) / 2;
                const midY = (src.y + NODE_H / 2 + tgt.y + NODE_H / 2) / 2;
                return (
                  <button
                    key={`del-${edge.id}`}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeEdge(edge.id);
                    }}
                    title="Click to remove arrow"
                    style={{ left: `${midX - 10}px`, top: `${midY - 10}px` }}
                    className="absolute z-10 flex h-5 w-5 items-center justify-center rounded-full border border-blue-200 bg-white text-[11px] font-bold text-slate-500 shadow-2xs transition hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                  >
                    ×
                  </button>
                );
              })}

              {/* Interactive Draggable Nodes */}
              {nodes.map((node) => {
                const isSelected = selectedNodeId === node.id;
                const isSource = activeSourceId === node.id;
                const isPhase = node.kind === 'PHASE';

                return (
                  <div
                    key={node.id}
                    style={{
                      left: `${node.x}px`,
                      top: `${node.y}px`,
                      width: `${NODE_W}px`,
                      height: `${NODE_H}px`,
                    }}
                    onPointerDown={(e) => {
                      if ((e.target as HTMLElement).dataset.port === 'out') return;
                      e.stopPropagation();
                      const coords = toCanvasCoords(e.clientX, e.clientY);
                      setSelectedNodeId(node.id);
                      if (!connectMode) {
                        setDragging({
                          nodeId: node.id,
                          offsetX: coords.x - node.x,
                          offsetY: coords.y - node.y,
                        });
                      }
                    }}
                    onPointerUp={(e) => {
                      if (portDragFromId && portDragFromId !== node.id) {
                        e.stopPropagation();
                        addEdge(portDragFromId, node.id);
                        setPortDragFromId(null);
                        setPointerPos(null);
                      }
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleNodeClick(node.id);
                    }}
                    className={cn(
                      'group absolute z-20 flex flex-col justify-between rounded-2xl border-2 p-3 transition-shadow',
                      connectMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing',
                      isPhase
                        ? 'border-navy-900 bg-navy-900 text-white shadow-soft'
                        : 'border-slate-300 bg-white text-navy-900 shadow-soft hover:border-blue-400',
                      isSelected && 'ring-2 ring-blue-500 ring-offset-2',
                      isSource && 'ring-2 ring-violet-500 ring-offset-2',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          'rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider',
                          isPhase
                            ? 'bg-blue-600 text-white'
                            : 'bg-blue-50 text-blue-700',
                        )}
                      >
                        {isPhase ? 'Phase' : 'Topic'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {Boolean(node.url?.trim()) && (
                          <span
                            title={node.url}
                            className={cn(
                              'inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-semibold',
                              isPhase
                                ? 'bg-white/15 text-blue-200'
                                : 'bg-blue-50 text-blue-700',
                            )}
                          >
                            <Link2 className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>Link</span>
                          </span>
                        )}
                        <span
                          className={cn(
                            'text-[10px] font-medium',
                            isPhase ? 'text-slate-300' : 'text-slate-500',
                          )}
                        >
                          {node.estimatedMinutes}m
                        </span>
                      </div>
                    </div>

                    <p
                      className={cn(
                        'truncate font-display text-sm font-bold',
                        isPhase ? 'text-white' : 'text-navy-900',
                      )}
                    >
                      {node.title}
                    </p>

                    {/* Output Arrow Port */}
                    <button
                      type="button"
                      data-port="out"
                      title="Drag from here to another node to draw an arrow"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setPortDragFromId(node.id);
                        setSelectedNodeId(node.id);
                      }}
                      className="absolute -right-3 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-blue-600 text-white shadow-soft transition-transform hover:scale-110 cursor-crosshair"
                    >
                      <ArrowRight className="h-3 w-3 pointer-events-none" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Selected Node Inspector */}
        <Card className="h-fit">
          <CardHeader className="border-b border-slate-100">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Node Properties</CardTitle>
              {selectedNode && (
                <button
                  type="button"
                  onClick={deleteSelectedNode}
                  aria-label="Delete selected node"
                  className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </CardHeader>

          <CardContent className="pt-4">
            {!selectedNode ? (
              <div className="py-8 text-center text-xs text-slate-500 space-y-2">
                <Sparkles className="mx-auto h-6 w-6 text-blue-500" />
                <p>Select any Phase or Topic node on the canvas to edit its details.</p>
              </div>
            ) : (
              <div className="space-y-3.5">
                <div>
                  <Label htmlFor="gn-kind">Node Type</Label>
                  <Select
                    id="gn-kind"
                    value={selectedNode.kind}
                    onChange={(e) =>
                      updateSelectedNode({
                        kind: e.target.value as 'PHASE' | 'TOPIC',
                      })
                    }
                  >
                    <option value="PHASE">Phase / Section Hub</option>
                    <option value="TOPIC">Learning Topic</option>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="gn-title">Title</Label>
                  <Input
                    id="gn-title"
                    value={selectedNode.title}
                    onChange={(e) => updateSelectedNode({ title: e.target.value })}
                  />
                </div>

                <div>
                  <Label htmlFor="gn-desc">Description</Label>
                  <Textarea
                    id="gn-desc"
                    value={selectedNode.description || ''}
                    onChange={(e) =>
                      updateSelectedNode({ description: e.target.value })
                    }
                    placeholder="What should be mastered here?"
                  />
                </div>

                <div>
                  <Label htmlFor="gn-url">Link URL (optional)</Label>
                  <Input
                    id="gn-url"
                    type="url"
                    value={selectedNode.url || ''}
                    onChange={(e) =>
                      updateSelectedNode({ url: e.target.value })
                    }
                    placeholder="https://docs.example.com/guide"
                  />
                  {selectedNode.url?.trim() && !getSafeUrl(selectedNode.url, false) ? (
                    <p className="mt-1 text-[11px] font-medium text-red-600">
                      Enter a valid URL starting with https:// or http://
                    </p>
                  ) : (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Clicking the link tag on the flowchart redirects to this URL.
                    </p>
                  )}
                </div>

                {selectedNode.kind === 'TOPIC' && (
                  <>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <Label htmlFor="gn-diff">Difficulty</Label>
                        <Select
                          id="gn-diff"
                          value={selectedNode.difficulty || 'BEGINNER'}
                          onChange={(e) =>
                            updateSelectedNode({
                              difficulty: e.target.value as Difficulty,
                            })
                          }
                        >
                          <option value="BEGINNER">Beginner</option>
                          <option value="INTERMEDIATE">Intermediate</option>
                          <option value="ADVANCED">Advanced</option>
                          <option value="EXPERT">Expert</option>
                        </Select>
                      </div>
                      <div>
                        <Label htmlFor="gn-prio">Priority</Label>
                        <Select
                          id="gn-prio"
                          value={selectedNode.priority || 'MEDIUM'}
                          onChange={(e) =>
                            updateSelectedNode({
                              priority: e.target.value as Priority,
                            })
                          }
                        >
                          <option value="LOW">Low</option>
                          <option value="MEDIUM">Medium</option>
                          <option value="HIGH">High</option>
                          <option value="CRITICAL">Critical</option>
                        </Select>
                      </div>
                    </div>

                    <div>
                      <Label htmlFor="gn-mins">Estimated Minutes</Label>
                      <Input
                        id="gn-mins"
                        type="number"
                        min={5}
                        value={selectedNode.estimatedMinutes ?? 60}
                        onChange={(e) =>
                          updateSelectedNode({
                            estimatedMinutes: Number(e.target.value) || 30,
                          })
                        }
                      />
                    </div>
                  </>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
