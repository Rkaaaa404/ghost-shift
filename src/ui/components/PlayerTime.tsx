const MARK = '\u0000';

/**
 * Renders a copy template whose only variable is a time the player chose
 * (an Accusation_Cursor), with that time inside `<time data-player-time>`
 * (design: Requirement interpretation, 20.4). The text comes from `copy.ts`.
 */
export function PlayerTimeText({
  template,
  time,
}: {
  template: (time: string) => string;
  time: string;
}): React.JSX.Element {
  const [before = '', after = ''] = template(MARK).split(MARK);
  return (
    <>
      {before}
      <time data-player-time="">{time}</time>
      {after}
    </>
  );
}
