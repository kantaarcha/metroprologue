import { Fragment } from 'react';
import { splitPipeLines } from '../utils/textBreak';

/**
 * Renders text with manual line breaks wherever the user types `|`.
 */
export function PipeText({ text }: { text: string }) {
  const lines = splitPipeLines(text);
  return (
    <>
      {lines.map((line, idx) => (
        <Fragment key={idx}>
          {idx > 0 && <br />}
          {line}
        </Fragment>
      ))}
    </>
  );
}
