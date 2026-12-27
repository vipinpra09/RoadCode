import { StepVisualData } from '../types';
import { ArrayStage } from './ArrayStage';
import { BitStage, IntervalStage } from './IntervalBitStage';
import { LinkedListStage } from './LinkedListStage';
import { MatrixStage } from './MatrixStage';
import { TreeGraphStage } from './TreeGraphStage';
import { TwoHeapsStage } from './TwoHeapsStage';

export function StageRouter({ visual }: { visual: StepVisualData }) {
  switch (visual.kind) {
    case 'array':
      return <ArrayStage data={visual} />;
    case 'linked-list':
      return <LinkedListStage data={visual} />;
    case 'intervals':
      return <IntervalStage data={visual} />;
    case 'bits':
      return <BitStage data={visual} />;
    case 'graph':
      return <TreeGraphStage data={visual} />;
    case 'two-heaps':
      return <TwoHeapsStage data={visual} />;
    case 'matrix':
      return <MatrixStage data={visual} />;
  }
}
