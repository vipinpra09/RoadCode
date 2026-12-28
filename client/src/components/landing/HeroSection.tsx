import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  GitBranch,
  ScanSearch,
  Waypoints,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

const topics = [
  {
    label: '2 Pointer',
    description: 'Move two indices through an array to find a pair or compare values.',
    icon: Waypoints,
  },
  {
    label: 'Sliding Window',
    description: 'Move a window across an array to solve problems about contiguous ranges.',
    icon: ScanSearch,
  },
  {
    label: 'Binary Search',
    description: 'Cut a sorted search space in half until you find your target.',
    icon: GitBranch,
  },
];

export function HeroSection() {
  const [selected, setSelected] = useState(1);
  const topic = topics[selected];

  return (
    <section className="rc-home-wrap rc-home-hero" aria-labelledby="rc-hero-heading">
      <div className="rc-home-hero-copy">
        <h1 id="rc-hero-heading">
          Your path from curiosity <em>to career.</em>
        </h1>
        <p>
          Learn to code with interactive roadmaps, hands-on algorithm practice, and a workspace that
          keeps track of what you’ve learned.
        </p>
        <div className="rc-home-actions">
          <Link className="rc-home-button rc-home-primary" to="/explore">
            Explore roadmaps <ArrowRight aria-hidden="true" size={18} />
          </Link>
          <Link className="rc-home-button rc-home-outline" to="/#roadmap-preview">
            Try the preview <ArrowDown aria-hidden="true" size={16} />
          </Link>
        </div>
        <p className="rc-home-hero-note">Public roadmaps are free to explore.</p>
      </div>

      <section
        id="roadmap-preview"
        className="rc-home-demo"
        aria-labelledby="rc-demo-heading"
        tabIndex={-1}
      >
        <div className="rc-home-demo-bar">
          <div>
            <GitBranch size={18} aria-hidden="true" />
            <h2 id="rc-demo-heading">DSA Pattern</h2>
          </div>
          <span className="rc-home-demo-label">
            <span /> Interactive preview
          </span>
        </div>
        <div className="rc-home-graph">
          <div className="rc-home-graph-root">
            <GitBranch size={17} aria-hidden="true" /> Pattern
          </div>
          <div className="rc-home-branches" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
          <div role="group" aria-label="Select a roadmap topic" className="rc-home-nodes">
            {topics.map(({ label, icon: Icon }, index) => (
              <button
                key={label}
                type="button"
                aria-pressed={selected === index}
                aria-controls="rc-topic-detail"
                onClick={() => setSelected(index)}
              >
                <Icon aria-hidden="true" size={17} /> {label}
              </button>
            ))}
          </div>
        </div>
        <div className="rc-home-inspector">
          <div id="rc-topic-detail" aria-live="polite">
            <h3>{topic.label}</h3>
            <p>{topic.description}</p>
          </div>
          <Link to="/dsa-visualizer" className="rc-home-demo-link">
            Practice <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </section>
    </section>
  );
}
