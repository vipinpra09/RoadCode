import { useMutation, useQuery } from '@tanstack/react-query';
import type { Difficulty, GraphEdgeInput, GraphNodeInput } from '@roadcode/shared';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  VisualGraphBuilder,
  makeStarterGraph,
} from '../components/roadmaps/VisualGraphBuilder';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Input, Label, Select } from '../components/ui/input';
import { Skeleton } from '../components/ui/skeleton';
import { useToast } from '../hooks/useToast';
import { apiRequest } from '../lib/api';
import { queryClient } from '../lib/queryClient';
import type { RoadmapFull } from './RoadmapDetailPage';

interface RoadmapWithGraph extends RoadmapFull {
  graphData?: {
    nodes: GraphNodeInput[];
    edges: GraphEdgeInput[];
    topicNodeMap?: Record<string, string>;
  } | null;
}

function buildGraphFromExistingRoadmap(rm: RoadmapWithGraph): {
  nodes: GraphNodeInput[];
  edges: GraphEdgeInput[];
} {
  if (rm.graphData?.nodes && rm.graphData.nodes.length > 0) {
    return {
      nodes: rm.graphData.nodes,
      edges: rm.graphData.edges || [],
    };
  }

  const nodes: GraphNodeInput[] = [];
  const edges: GraphEdgeInput[] = [];

  rm.sections.forEach((sec, sIdx) => {
    const phaseId = `phase-${sec.id}`;
    const phaseY = 70 + sIdx * 230;
    nodes.push({
      id: phaseId,
      kind: 'PHASE',
      title: sec.title,
      description: sec.description || '',
      difficulty: (rm.difficulty as Difficulty) || 'BEGINNER',
      priority: 'HIGH',
      estimatedMinutes: 60,
      x: 70,
      y: phaseY,
    });

    let prevId = phaseId;
    sec.topics.forEach((top, tIdx) => {
      const topId = `topic-${top.id}`;
      nodes.push({
        id: topId,
        kind: 'TOPIC',
        title: top.title,
        description: top.description || '',
        difficulty: (top.difficulty as Difficulty) || 'BEGINNER',
        priority: (top.priority as 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL') || 'MEDIUM',
        estimatedMinutes: top.estimatedMinutes || 60,
        x: 380 + (tIdx % 3) * 290,
        y: phaseY + Math.floor(tIdx / 3) * 120,
      });
      edges.push({
        id: `edge-${prevId}-${topId}`,
        source: prevId,
        target: topId,
        label: '',
      });
      prevId = topId;
    });
  });

  return nodes.length > 0 ? { nodes, edges } : makeStarterGraph();
}

export function VisualRoadmapBuilderPage() {
  const { id } = useParams<{ id: string }>();
  const isEditingExisting = Boolean(id);
  const navigate = useNavigate();
  const { toast } = useToast();

  const [title, setTitle] = useState('My Custom Graph Roadmap');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Computer Science');
  const [difficulty, setDifficulty] = useState<Difficulty>('INTERMEDIATE');
  const [visibility, setVisibility] = useState<'PRIVATE' | 'PUBLIC'>('PRIVATE');

  const [nodes, setNodes] = useState<GraphNodeInput[]>(() => makeStarterGraph().nodes);
  const [edges, setEdges] = useState<GraphEdgeInput[]>(() => makeStarterGraph().edges);
  const editedRoadmapId = useRef<string | undefined>(undefined);

  const existingQuery = useQuery({
    queryKey: ['roadmap', id],
    queryFn: () => apiRequest<RoadmapWithGraph>(`/roadmaps/${id}`),
    enabled: isEditingExisting,
  });

  useEffect(() => {
    if (existingQuery.data) {
      const rm = existingQuery.data;
      setTitle(rm.title);
      setDescription(rm.description || '');
      setCategory(rm.category);
      setDifficulty(rm.difficulty as Difficulty);
      setVisibility(rm.visibility as 'PRIVATE' | 'PUBLIC');
      if (editedRoadmapId.current !== id) {
        const built = buildGraphFromExistingRoadmap(rm);
        setNodes(built.nodes);
        setEdges(built.edges);
      }
    }
  }, [existingQuery.data, id]);

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ id: string }>('/roadmaps/from-graph', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          category,
          difficulty,
          visibility,
          nodes,
          edges,
        }),
      }),
    onSuccess: (created) => {
      toast({
        variant: 'success',
        title: 'Visual graph roadmap created!',
      });
      queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      navigate(`/roadmaps/${created.id}`);
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not save graph roadmap',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/roadmaps/${id}/graph`, {
        method: 'PUT',
        body: JSON.stringify({ nodes, edges }),
      }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Visual roadmap graph updated!' });
      queryClient.invalidateQueries({ queryKey: ['roadmap', id] });
      queryClient.invalidateQueries({ queryKey: ['roadmaps'] });
      navigate(`/roadmaps/${id}`);
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Failed to update graph',
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  if (isEditingExisting && existingQuery.isLoading) {
    return <Skeleton className="h-[520px] w-full" />;
  }

  if (isEditingExisting && existingQuery.isError && !existingQuery.data) {
    return (
      <Card>
        <CardContent className="flex flex-col gap-3 p-6" role="alert">
          <p className="font-semibold">Could not load roadmap graph</p>
          <p className="text-sm text-[var(--rc-text-secondary)]">
            {existingQuery.error instanceof Error ? existingQuery.error.message : 'Please try again.'}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => void existingQuery.refetch()}>
              Retry
            </Button>
            <Link to="/roadmaps" className="text-sm underline">Back to My Roadmaps</Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to={isEditingExisting ? `/roadmaps/${id}` : '/roadmaps'}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {isEditingExisting ? 'Back to Roadmap' : 'Back to My Roadmaps'}
          </Link>
          <h2 className="mt-1 font-display text-2xl font-extrabold text-[var(--rc-text)]">
            {isEditingExisting
              ? `Visual Graph Builder — ${title}`
              : 'Create Roadmap with Interactive Arrow Graph'}
          </h2>
          <p className="text-sm text-[var(--rc-text-secondary)]">
            Place Phase &amp; Topic nodes, drag them anywhere, and connect them with
            arrows to define dependencies and learning order.
          </p>
        </div>
      </div>

      {!isEditingExisting && (
        <Card>
          <CardContent className="grid gap-4 p-5 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <Label htmlFor="vrb-title">Roadmap Title</Label>
              <Input
                id="vrb-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Distributed Systems Visual Path"
              />
            </div>
            <div>
              <Label htmlFor="vrb-cat">Category</Label>
              <Input
                id="vrb-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label htmlFor="vrb-diff">Difficulty</Label>
                <Select
                  id="vrb-diff"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                >
                  <option value="BEGINNER">Beginner</option>
                  <option value="INTERMEDIATE">Intermediate</option>
                  <option value="ADVANCED">Advanced</option>
                  <option value="EXPERT">Expert</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="vrb-vis">Visibility</Label>
                <Select
                  id="vrb-vis"
                  value={visibility}
                  onChange={(e) =>
                    setVisibility(e.target.value as 'PRIVATE' | 'PUBLIC')
                  }
                >
                  <option value="PRIVATE">Private</option>
                  <option value="PUBLIC">Public</option>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <VisualGraphBuilder
        nodes={nodes}
        edges={edges}
        onChange={({ nodes: nextN, edges: nextE }) => {
          if (id) editedRoadmapId.current = id;
          setNodes(nextN);
          setEdges(nextE);
        }}
        saving={createMutation.isPending || updateMutation.isPending}
        saveLabel={isEditingExisting ? 'Save Graph Changes' : 'Create Roadmap from Graph'}
        onSave={() => {
          if (isEditingExisting) {
            updateMutation.mutate();
          } else {
            createMutation.mutate();
          }
        }}
      />
    </div>
  );
}
