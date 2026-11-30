import styles from "./account-opening.module.css";
import { Sprite } from "./landing/sprite";

// The pause while an account opens. The landing logo is centered, and a line
// draws under it. The sentence stays for assistive tech.
export function AccountOpening({
  label = "Opening your account...",
}: {
  label?: string;
}) {
  return (
    <main className={styles.screen} aria-busy="true">
      <div className={styles.lockup}>
        <div className={styles.logo}>
          <Sprite name="s_house" eager className={styles.house} />
          <span className={styles.word}>hasaweb.site</span>
        </div>
        <span className={styles.line} aria-hidden="true" />
      </div>
      <p className="sr-only" role="status">
        {label}
      </p>
    </main>
  );
}
