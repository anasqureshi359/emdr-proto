// The decisions the script makes from the 1 to 10 number. There are no body sensors in this
// build, so every rule uses the score alone, as version 20 allows ("go by the score alone").

/** 'better' | 'higher' | 'steady' compared with the starting point, or null when either is missing. */
export function compare(first, n) {
  if (first == null || n == null) return null;
  if (n <= first - 1) return 'better';
  if (n >= first + 1) return 'higher';
  return 'steady';
}

/** Distress setting, score part: the number is up 2 or more on how they were just before this section. */
export function isDistress(base, n) {
  return base != null && n != null && n - base >= 2;
}

/** Clearing setting, score part: down 1 or more from the start, or 3 or below. Never opens without a number. */
export function clearingOpens(first, n) {
  if (n == null) return false;
  if (n <= 3) return true;
  return first != null && first - n >= 1;
}

/** Which walk-back line fits: E5 if 7 or above or higher than at the start, E2 if lower, otherwise E4. */
export function endingLine(first, last) {
  if (last == null) return 'E4';
  if (last >= 7 || (first != null && last > first)) return 'E5';
  if (first != null && last < first) return 'E2';
  return 'E4';
}

/** Story setting: every condition must hold, and the build-level approval comes first. */
export function storyAllowed(s) {
  return !!(s.approved && !s.startedToday && s.openedBySettling && s.restSets >= 1 && s.last != null && s.last <= 6
    && !s.numberWentUp && s.canAnswer && !s.barred);
}

/** After distress: easing means the number is back below the one that set it off, or at the old level. */
export function isEasing(base, trigger, n) {
  if (n == null) return false;
  if (trigger != null && n < trigger) return true;
  return base != null && n <= base;
}
