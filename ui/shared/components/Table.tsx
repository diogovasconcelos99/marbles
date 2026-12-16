import type { ReactNode } from 'react';
import styles from './Table.module.css';

interface TableProps {
  /**
   * `dense` for a wide table with many columns, with tighter cells; `compact` for a short
   * label-and-value table, sized to its content.
   */
  readonly variant?: 'dense' | 'compact';
  readonly children: ReactNode;
}

/**
 * Every data table goes through this. Cells keep their values on one line, so a table wider than
 * the screen scrolls sideways inside this container instead of wrapping its values.
 */
export function Table({ variant, children }: TableProps) {
  const className = [styles.table, variant && styles[variant]].filter(Boolean).join(' ');
  return (
    <div className={styles.scroll}>
      <table className={className}>{children}</table>
    </div>
  );
}
