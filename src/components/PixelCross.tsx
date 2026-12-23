const CROSS_PATH = [0, 1, 2, 3, 4]
  .map((i) => `M${i} ${i}h1v1h-1zM${4 - i} ${i}h1v1h-1z`)
  .join("");

/** Хрестик 5×5 з пікселів, як літери логотипа. */
export function PixelCross() {
  return (
    <svg viewBox="0 0 5 5" shapeRendering="crispEdges" aria-hidden="true">
      <path d={CROSS_PATH} fill="currentColor" />
    </svg>
  );
}
