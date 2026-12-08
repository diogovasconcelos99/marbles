import type { ReactNode } from 'react';
import styles from './Screen.module.css';

interface ScreenProps {
  readonly title: string;
  readonly children?: ReactNode;
  /** Buttons that leave the screen. */
  readonly actions: ReactNode;
}

export function Screen({ title, children, actions }: ScreenProps) {
  return (
    <section className={styles.screen}>
      <h1>{title}</h1>
      {children}
      <nav className={styles.actions}>{actions}</nav>
    </section>
  );
}
