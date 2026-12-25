export type JunglePandaState =
  | 'HIDDEN'
  | 'PEEKING'
  | 'SCROLLING_DOWN'
  | 'SCROLLING_UP'
  | 'FAST_SCROLL'
  | 'STOPPED'
  | 'BOTTOM_WAVE'
  | 'LEAF_CATCH'
  | 'BITING_BAMBOO'
  | 'CURSOR_SHY';

export type ScrollDirection = 'idle' | 'down' | 'up';

export type PeekVariant = 'eyes' | 'ears' | 'half-face' | 'side-lean';

export interface BambooJungleProps {
  /** Optional override to disable the jungle on very small screens */
  hideOnMobile?: boolean;
  /** Optional extra CSS class */
  className?: string;
}

export interface BambooJungleSnapshot {
  state: JunglePandaState;
  direction: ScrollDirection;
  peekVariant: PeekVariant;
  isReducedMotion: boolean;
  isPageVisible: boolean;
  isAtBottom: boolean;
  isClimbing: boolean;
}
