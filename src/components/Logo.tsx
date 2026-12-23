import styles from "./Logo.module.css";

/** Піксельні літери 5×7. Замість «I» в назві стоїть флагшток. */
const GLYPHS = {
  C: [".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  N: ["#...#", "##..#", "##..#", "#.#.#", "#..##", "#..##", "#...#"],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
};

const LETTER_STEP = 6;
/** Літери стоять нижче, щоб над ними вмістився прапорець. */
const LETTERS_TOP = 5;
const POLE_X = 7 * LETTER_STEP;
const WIDTH = POLE_X + 2 + 2 * LETTER_STEP - 1;
const HEIGHT = LETTERS_TOP + 7;

function pixelsToPath(rows: string[], left: number, top: number) {
  return rows
    .flatMap((row, y) =>
      [...row].map((pixel, x) =>
        pixel === "#" ? `M${left + x} ${top + y}h1v1h-1z` : "",
      ),
    )
    .join("");
}

function wordToPath(word: (keyof typeof GLYPHS)[], left: number) {
  return word
    .map((letter, index) =>
      pixelsToPath(GLYPHS[letter], left + index * LETTER_STEP, LETTERS_TOP),
    )
    .join("");
}

const LETTERS_PATH =
  wordToPath(["C", "H", "E", "C", "K", "P", "O"], 0) +
  wordToPath(["N", "T"], POLE_X + 2);
const FLAG_PATH = pixelsToPath(["######", "#####.", "######"], POLE_X + 1, 0);

export function Logo() {
  return (
    <svg
      className={styles.logo}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label="Checkpoint"
      shapeRendering="crispEdges"
    >
      <path d={LETTERS_PATH} fill="currentColor" />
      <rect
        className={styles.accent}
        x={POLE_X}
        y={0}
        width={1}
        height={HEIGHT}
      />
      <path className={`${styles.accent} ${styles.flag}`} d={FLAG_PATH} />
    </svg>
  );
}
