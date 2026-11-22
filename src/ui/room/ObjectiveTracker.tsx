import { memo } from 'react';

/**
 * The Objective_Tracker line (Requirement 14). One line, shortened with an
 * ellipsis by CSS when it does not fit; the full text is its accessible name
 * and its tooltip (14.7). It is not a live region (14.6): the Guide announces
 * its steps and the verdict has its own region. `text` comes from
 * `objectiveText`, so it holds no ID, value or time.
 */
export const ObjectiveTracker = memo(function ObjectiveTracker({
  text,
}: {
  text: string;
}): React.JSX.Element {
  return (
    <p className="gs-objective" role="group" aria-label={text} title={text}>
      <span aria-hidden="true">{text}</span>
    </p>
  );
});
