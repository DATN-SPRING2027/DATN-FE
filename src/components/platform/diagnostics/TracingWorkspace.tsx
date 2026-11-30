import { useId, type ReactNode } from "react";
import styles from "./RagTraceExplorer.module.css";

export default function TracingWorkspace({
  category,
  title,
  description,
  source,
  sourceDetail,
  compact = false,
  navigation,
  children,
}: {
  category: string;
  title: string;
  description: string;
  source: string;
  sourceDetail: string;
  compact?: boolean;
  navigation?: ReactNode;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section className={styles.explorer} aria-labelledby={headingId}>
      <header className={compact ? styles.srOnly : styles.masthead} data-compact={compact} aria-label={category}>
        <div className={styles.titleBlock}>
          <h1 id={headingId}>{title}</h1>
          {!compact && <p>{description}</p>}
        </div>
        <div className={styles.previewSeal}>
          <span className={styles.previewDot} aria-hidden="true" />
          <div>
            <strong>{source}</strong>
            {!compact && <span>{sourceDetail}</span>}
          </div>
        </div>
      </header>
      {navigation}
      {children}
    </section>
  );
}
