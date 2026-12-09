import styles from './SaveWarning.module.css';

export function SaveWarning() {
  return (
    <p role="alert" className={styles.warning}>
      Your progress is not being saved: the browser refused to store it. You can keep playing.
    </p>
  );
}
