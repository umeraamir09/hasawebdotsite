import { ProfileAvatarSlot } from "../../../components/profile-avatar-slot";
import styles from "./page.module.css";
import { PlatformAvatar } from "./platform-avatar";

export const metadata = {
  title: "Avatar decoration review | hasaweb.site",
  robots: { index: false, follow: false },
};

export default function AvatarDecorationReview() {
  return (
    <main className={styles.review}>
      <p className="caption">Appearance catalog / avatar decorations</p>
      <h1>
        Ginger cat, hands, blue roses, ghost, strawberry bunny and straw hat
      </h1>
      <p className={styles.intro}>
        The two imported decorations, with their portrait toggle and animations,
        and the platform decorations as published pages draw them. Click an
        imported portrait, or focus it and press Enter or Space. These are
        Umer's example images for reviewing the decorations.
      </p>
      <div className={styles.gallery}>
        <section className={styles.card} data-review-variant="cat" id="cat">
          <h2>Ginger cat</h2>
          <ProfileAvatarSlot />
          <p>
            The default variant. The cleaned cat animation loops continuously.
          </p>
        </section>
        <section className={styles.card} data-review-variant="hands" id="hands">
          <h2>Hands</h2>
          <ProfileAvatarSlot decoration="hands" />
          <p>All three hand poses, with the original hearts and sparkles.</p>
        </section>
        <section
          className={styles.card}
          data-review-variant="blue-roses"
          id="blue-roses"
        >
          <h2>Blue roses</h2>
          <PlatformAvatar decoration="blue-roses" />
          <p>
            Roses on a thorny vine, and a butterfly that rests, flies into the
            right rose and returns from the bottom left every five seconds.
          </p>
        </section>
        <section className={styles.card} data-review-variant="ghost" id="ghost">
          <h2>Ghost</h2>
          <PlatformAvatar decoration="ghost" />
          <p>
            A ghost wrapped around the portrait&apos;s left side. Its head sinks
            down the side with its mouth open and rises again every 5.4 seconds.
          </p>
        </section>
        <section
          className={styles.card}
          data-review-variant="strawberry-bunny"
          id="strawberry-bunny"
        >
          <h2>Strawberry bunny</h2>
          <PlatformAvatar decoration="strawberry-bunny" />
          <p>
            Strawberries on the top corners and a bunny in the bottom left that
            nibbles a strawberry, then takes a big bite every 3.25 seconds.
          </p>
        </section>
        <section
          className={styles.card}
          data-review-variant="straw-hat"
          id="straw-hat"
        >
          <h2>Straw hat</h2>
          <PlatformAvatar decoration="straw-hat" />
          <p>
            A straw hat tied under the portrait. Every 3.8 seconds rain falls,
            the hat pitches forward into a navy rain hat that shades the face,
            and it flattens back into the straw hat once the rain stops.
          </p>
        </section>
      </div>
      <p className={styles.note}>
        With reduced motion enabled, the cat uses its still image, the hands
        stay still, the butterfly rests on the roses, the ghost stays risen, the
        bunny holds its strawberry without biting, the straw hat stays dry, and
        the portrait changes without a wipe. No owner draft or published
        portfolio is changed by this review.
      </p>
    </main>
  );
}
