// The strawberry bunny decoration: strawberries and blossoms on the portrait's
// top corners and a bunny in the bottom-left corner hugging a strawberry.
// Over a loop of 3.25 seconds the bunny nibbles seven times, rises a little
// and takes a big bite with its eyes shut and ears folded back. Its first
// frame is the nibbling pose, so the paused gallery tile, reduced motion and
// the sharing card all show the bunny holding its strawberry. `avatar.tsx`
// renders it; its styles are `strawberry-bunny.css`.
//
// One image holds three art-box squares stacked top to bottom: the frame,
// the nibbling bunny and the biting bunny, each already in place. Every copy
// fills the art box and shows one square, so nothing reaches outside it.
export function StrawberryBunnyDecoration({ art }: { art: string }) {
  const image = (className: string) => (
    <img
      className={className}
      src={art}
      alt=""
      width="528"
      height="1584"
      decoding="async"
      fetchPriority="low"
    />
  );
  return (
    <div className="pf-avatar-bunny" aria-hidden="true">
      {image("pf-avatar-bunnyFrame")}
      <div className="pf-avatar-bunnyBody">
        {image("pf-avatar-bunnyNibble")}
        {image("pf-avatar-bunnyBite")}
      </div>
    </div>
  );
}
