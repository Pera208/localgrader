import React from 'react';
import type { ProblemDifficulty } from '../types/grader';
import { getDifficultyLabel } from '../utils/workspaceHelpers';

interface DifficultyMeterProps {
  difficulty: ProblemDifficulty;
  showNumber?: boolean;
  showLabel?: boolean;
  size?: 'sm' | 'md';
}

const LEVELS: ProblemDifficulty[] = [1, 2, 3, 4, 5];

function getToneClasses(difficulty: ProblemDifficulty): { bar: string; text: string } {
  if (difficulty <= 2) {
    return { bar: 'bg-[#4cc38a]', text: 'text-[#4cc38a]' };
  }
  if (difficulty === 3) {
    return { bar: 'bg-[#e5a03c]', text: 'text-[#e5a03c]' };
  }
  return { bar: 'bg-[#e5484d]', text: 'text-[#e5484d]' };
}

export const DifficultyMeter: React.FC<DifficultyMeterProps> = ({
  difficulty,
  showNumber = true,
  showLabel = false,
  size = 'sm',
}) => {
  const label = getDifficultyLabel(difficulty);
  const tone = getToneClasses(difficulty);
  const barSize = size === 'md' ? 'h-2.5 w-[3px]' : 'h-2 w-[2.5px]';

  return (
    <span
      title={`Difficulty ${difficulty}/5 · ${label}`}
      aria-label={`Difficulty ${difficulty} out of 5 (${label})`}
      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap"
    >
      <span aria-hidden="true" className="inline-flex items-center gap-[2px]">
        {LEVELS.map((lvl) => (
          <span
            key={lvl}
            className={`rounded-[1px] ${barSize} ${
              lvl <= difficulty ? tone.bar : 'bg-[#ededed]/[0.12]'
            }`}
          />
        ))}
      </span>
      {showNumber && (
        <span
          className={`font-mono tabular-nums ${
            size === 'md' ? 'text-[12px]' : 'text-[10.5px]'
          } text-[#a1a1a6]`}
        >
          <span className={tone.text}>{difficulty}</span>/5
        </span>
      )}
      {showLabel && (
        <span className="text-[12px] text-[#85858b]">{label}</span>
      )}
    </span>
  );
};
