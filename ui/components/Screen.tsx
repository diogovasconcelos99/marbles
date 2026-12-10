import { useEffect, useRef, type ReactNode } from 'react';
import styles from './Screen.module.css';

interface ScreenProps {
  readonly title: string;
  readonly children?: ReactNode;
  /** Buttons that leave the screen. */
  readonly actions: ReactNode;
}

export function Screen({ title, children, actions }: ScreenProps) {
  const heading = useRef<HTMLHeadingElement>(null);

  /*
   * A new screen starts at the top, with focus on its heading for keyboard and screen-reader
   * users. Runs when the screen appears, not on every update.
   */
  useEffect(() => {
    document.documentElement.scrollTop = 0;
    heading.current?.focus();
  }, []);

  return (
    <section className={styles.screen}>
      <h1 ref={heading} tabIndex={-1} className={styles.title}>
        {title}
      </h1>
      {children}
      <nav className={styles.actions}>{actions}</nav>
    </section>
  );
}
