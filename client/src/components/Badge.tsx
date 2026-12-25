import React from 'react';
import {
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  type Difficulty,
  type QuestionType,
} from '@shared/types';

export const Badge: React.FC<{
  children: React.ReactNode;
  variant?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger';
  className?: string;
}> = ({ children, variant = 'neutral', className = '' }) => {
  const styles: Record<string, React.CSSProperties> = {
    neutral: {
      backgroundColor: 'var(--bg-subtle)',
      color: 'var(--text-secondary)',
      borderColor: 'var(--border-default)',
    },
    accent: {
      backgroundColor: 'var(--accent-soft)',
      color: 'var(--accent)',
      borderColor: 'var(--accent-border)',
    },
    success: {
      backgroundColor: 'var(--success-soft)',
      color: 'var(--success)',
      borderColor: 'var(--success-border)',
    },
    warning: {
      backgroundColor: 'var(--warning-soft)',
      color: 'var(--warning)',
      borderColor: 'var(--warning-border)',
    },
    danger: {
      backgroundColor: 'var(--danger-soft)',
      color: 'var(--danger)',
      borderColor: 'var(--danger-border)',
    },
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11.5px] font-medium whitespace-nowrap leading-tight ${className}`}
      style={styles[variant]}
    >
      {children}
    </span>
  );
};

export const QuestionTypeBadge: React.FC<{ type: QuestionType; subType?: string }> = ({
  type,
  subType,
}) => {
  const label = subType || QUESTION_TYPE_LABELS[type];
  const isSubj = ['term_definition', 'short_answer', 'comprehensive'].includes(type);
  return <Badge variant={isSubj ? 'accent' : 'neutral'}>{label}</Badge>;
};

export const DifficultyBadge: React.FC<{ difficulty: Difficulty }> = ({ difficulty }) => {
  const variant =
    difficulty === 'easy' ? 'success' : difficulty === 'hard' ? 'danger' : 'warning';
  return <Badge variant={variant}>{DIFFICULTY_LABELS[difficulty]}</Badge>;
};
