import React from 'react';
import { computeCharDiff } from '../utils/diff';

interface DiffDisplayProps {
  typed: string;
  expected: string;
}

export const DiffDisplay: React.FC<DiffDisplayProps> = ({ typed, expected }) => {
  const tokens = computeCharDiff(typed, expected);
  return (
    <div className="diff-box" aria-label="So sánh chính tả">
      {tokens.map((tok, i) => (
        <span key={i} className={`diff-char ${tok.status}`}>
          {tok.char === ' ' ? '\u00A0' : tok.char}
        </span>
      ))}
    </div>
  );
};
