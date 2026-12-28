import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  Code2,
  Compass,
  FileText,
  GitBranch,
  Layers3,
  Search,
  Terminal,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

const journey = [
  {
    icon: Compass,
    title: 'Explore',
    description: 'Browse paths in programming, core CS, and software engineering.',
  },
  {
    icon: GitBranch,
    title: 'Choose a roadmap',
    description: 'Pick a goal and see how its topics build on each other.',
  },
  {
    icon: BookOpen,
    title: 'Learn',
    description: 'Study with notes and work through algorithms step by step.',
  },
  {
    icon: ChartNoAxesCombined,
    title: 'Track progress',
    description: 'Mark topics complete and pick up where you left off.',
  },
];

export function LearningJourney() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="rc-journey-heading"
      className="rc-home-section rc-home-reveal"
    >
      <div className="rc-home-wrap">
        <div className="rc-home-section-heading">
          <h2 id="rc-journey-heading">A clear learning journey.</h2>
          <p>Go from finding a topic to knowing what to study next.</p>
        </div>
        <ol className="rc-home-journey">
          {journey.map(({ icon: Icon, title, description }) => (
            <li key={title}>
              <span className="rc-home-step-icon">
                <Icon size={24} aria-hidden="true" />
              </span>
              <h3>{title}</h3>
              <p>{description}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const array = [2, 5, 8, 12, 16, 23, 38];
const searchSteps = [
  { start: 0, end: 6, mid: 3, note: '12 is less than 23. Search the right half.' },
  { start: 4, end: 6, mid: 5, note: 'Found 23 at index 5.' },
];

function BinarySearchPreview() {
  const [step, setStep] = useState(0);
  const { start, end, mid, note } = searchSteps[step];

  return (
    <div className="rc-home-mini rc-home-search">
      <div className="rc-home-mini-header">
        <Terminal size={15} /> <span>Binary search</span> <span>Target 23</span>
      </div>
      <div className="rc-home-array" aria-label="Sorted array">
        {array.map((value, index) => (
          <span
            key={value}
            data-state={
              index === mid ? 'current' : index < start || index > end ? 'out' : undefined
            }
          >
            {value}
          </span>
        ))}
      </div>
      <div className="rc-home-search-controls">
        <p aria-live="polite">{note}</p>
        <button type="button" onClick={() => setStep(1 - step)}>
          {step === 0 ? 'Next step' : 'Reset'}
        </button>
      </div>
    </div>
  );
}

const studyFiles = [
  { label: 'Data Structures notes', type: 'PDF' },
  { label: 'Computer Architecture notes', type: 'PDF' },
  { label: 'NeetCode 150 sheet', type: 'XLSX' },
];

export function LearningShowcase({ signedIn }: { signedIn: boolean }) {
  return (
    <section
      id="features"
      aria-labelledby="rc-tools-heading"
      className="rc-home-section rc-home-tools rc-home-reveal"
      tabIndex={-1}
    >
      <div className="rc-home-wrap">
        <div className="rc-home-section-heading">
          <h2 id="rc-tools-heading">Your developer toolkit.</h2>
          <p>Plan a path, practice it, and keep what you learn in reach.</p>
        </div>
        <div className="rc-home-tool-grid">
          <article className="rc-home-tool rc-home-tool-wide">
            <div>
              <h3>
                <Code2 aria-hidden="true" size={21} /> DSA visualizer
              </h3>
              <p>Step through algorithm patterns and see exactly how the data changes.</p>
            </div>
            <BinarySearchPreview />
            <Link to="/dsa-visualizer" className="rc-home-text-link">
              Open visualizer <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </article>
          <article className="rc-home-tool rc-home-tool-wide">
            <div>
              <h3>
                <BookOpen aria-hidden="true" size={21} /> Study material
              </h3>
              <p>Keep PDF notes and DSA problem sheets close at hand as you study.</p>
            </div>
            <ul className="rc-home-mini rc-home-files" aria-label="Examples from the study library">
              {studyFiles.map(({ label, type }) => (
                <li key={label}>
                  <FileText size={16} aria-hidden="true" />
                  <span>{label}</span>
                  <small>{type}</small>
                </li>
              ))}
            </ul>
            <Link to="/study-material" className="rc-home-text-link">
              Browse study material <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </article>
          <article className="rc-home-tool">
            <div>
              <h3>
                <GitBranch aria-hidden="true" size={21} /> Interactive roadmaps
              </h3>
              <p>Follow connected topics and open each one when you’re ready to learn.</p>
            </div>
            <div className="rc-home-mini rc-home-outline-preview">
              <div>
                <GitBranch size={16} aria-hidden="true" /> DSA Pattern
              </div>
              <ul>
                <li>Choose a language</li>
                <li>Basics of Language</li>
                <li>Pattern</li>
              </ul>
            </div>
            <Link to="/explore" className="rc-home-text-link">
              Explore roadmaps <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </article>
          <article className="rc-home-tool">
            <div>
              <h3>
                <ChartNoAxesCombined aria-hidden="true" size={21} /> Study progress
              </h3>
              <p>See completed topics and study activity across your roadmaps.</p>
            </div>
            <div className="rc-home-mini rc-home-progress">
              <div className="rc-home-mini-header">
                <span>Example progress</span>
                <span>2 / 3 topics</span>
              </div>
              <progress value={2} max={3} aria-label="Example progress, 2 of 3 topics completed" />
              <small>67% complete</small>
            </div>
            <Link to={signedIn ? '/analytics' : '/register'} className="rc-home-text-link">
              {signedIn ? 'View study analytics' : 'Start tracking progress'}{' '}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </article>
          <article className="rc-home-tool">
            <div>
              <h3>
                <Layers3 aria-hidden="true" size={21} /> Interview prep
              </h3>
              <p>Find company-specific questions to guide your next practice session.</p>
            </div>
            <div className="rc-home-mini rc-home-outline-preview">
              <div>
                <BriefcaseBusiness size={16} aria-hidden="true" /> Company packs
              </div>
              <ul>
                <li>
                  <Search size={14} aria-hidden="true" /> Find a company
                </li>
                <li>
                  <FileText size={14} aria-hidden="true" /> Interview questions
                </li>
              </ul>
            </div>
            <Link to="/company-packs" className="rc-home-text-link">
              Browse company packs <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </article>
        </div>
      </div>
    </section>
  );
}
