import geo from '../paint/geo.json';

/**
 * Where everything goes. The page is laid out in its own units and scaled to
 * the window, so type, buttons and the painted scale always keep their
 * proportions and nothing ever scrolls.
 */
export interface Layout {
  /** Laptop: a sport down each side and the scale full height between them. */
  wide: boolean;
  /** Wide but with little height, such as a phone on its side. */
  short: boolean;
  /** Window pixels per unit. */
  zoom: number;
  /** The page, in units. */
  width: number;
  height: number;
  /** The painted scale: its size, and the page position of the painting's corner. */
  size: number;
  left: number;
  top: number;
  hill: HillBox;
}

/** The hill at the end, with the levels written under it. All in units. */
export interface HillBox {
  left: number;
  width: number;
  /** The ground line, and how high the hill rises from it. */
  base: number;
  tall: number;
  /** Radius of the ball that marks you. */
  ball: number;
  /** Size of the level names. */
  type: number;
}

/** The scale inside its painting: finial to foot, and bowl to bowl. */
const TOP = geo.box.beam[1] as number;
const TALL = (geo.box.stand[1] as number) + (geo.box.stand[3] as number) - TOP;
const ACROSS = geo.w - 2 * (geo.box.pan_football[0] as number);

export function layoutFor(vw: number, vh: number): Layout {
  const wide = vw >= 600 && vw > vh * 1.15;
  let zoom: number;
  if (wide) zoom = Math.max(Math.min(vh / 760, vw / 1120), Math.min(0.8, vw / 1050));
  else zoom = Math.min(vw / 390, vh / (vw > 600 ? 760 : 600));
  const width = vw / zoom;
  const height = vh / zoom;

  // What the words need above, below and (on a laptop) on each side.
  const above = wide ? 34 : 132;
  const below = wide ? 84 : 232;
  const room = height - above - below;
  const size = wide ? Math.min(room / TALL, (width - 2 * 270) / ACROSS) : Math.min(0.345, room / TALL);
  const spare = Math.max(0, room - TALL * size);
  const across = wide ? Math.min(660, width - 2 * 270) : Math.min(width, 480) - 32;
  // Clear of the names below on a phone, and of the buttons on a laptop.
  const base = height - (wide ? 166 : 334);
  const ball = wide ? 25 : 18;
  const roof = wide ? 24 : 126;
  return {
    wide,
    short: wide && height < 620,
    zoom,
    width,
    height,
    size,
    left: width / 2 - (geo.pivot[0] as number) * size,
    top: above - TOP * size + spare * (wide ? 0.6 : 0.4),
    hill: {
      left: (width - across) / 2,
      width: across,
      base,
      // Leaves room for the ball on the very top, and the word over it.
      tall: Math.min(wide ? 430 : 300, base - roof - 3.6 * ball),
      ball,
      type: wide ? 34 : 24,
    },
  };
}
