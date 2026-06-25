import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Parameterised truck builder.
// createTruck(options) returns a THREE.Group (an articulated tractor + trailer
// carrying a cargo prism). All dimensions are in metres; X = forward, Y = up.
// The returned group also exposes `.tractor` and `.trailer` sub-groups so the
// caller can move/rotate them independently (e.g. to articulate the rig).
// ---------------------------------------------------------------------------

export const DEFAULTS = {
  bodyColor: 0xA4A7A9,     // tractor, trailer and wheels (hsbcad mid gray)
  cargoColor: 0xF15D22,    // the prism (hsbcad orange)
  edgeColor: 0xffffff,     // white outline on every part

  width: 2.28,             // shared body/track width (Z)
  wheelRadius: 0.5,
  wheelWidth: 0.4,

  // Heights — built BOTTOM-UP so each part stacks on the one below (no gaps) --
  rideHeight: 0.55,        // lowest point of the cab/chassis; everything stacks up from here
  frameThick: 0.45,        // chassis rail thickness (sits on top of rideHeight)
  couplingThick: 0.2,      // fifth-wheel riser height above the rail (deck sits on its top)
  deckThick: 0.15,         // skinny trailer deck (the thin nose) thickness, on the coupling
  cabHeight: 2.4,          // cab height above the rail

  // Tractor unit ----------------------------------------------------------
  cabFront: 5.5,           // nose of the truck
  cabBack: 3.0,            // rear wall of the cab (meets the trailer front)
  chassisRear: 2.6,        // how far the rail extends back behind the cab's rear wall
  cabSlopeBack: 0.6,       // how far the top-front is pulled back
  cabSlopeFrac: 0.6,       // front is vertical up to this fraction, then slopes
  couplingX: 1.5,          // fifth-wheel coupling position
  tractorAxles: [4.5, 1.5],// front steer axle + rear drive axle

  // Semi-trailer ----------------------------------------------------------
  trailerType: 'gooseneck', // 'regular' (flat deck) or 'gooseneck' (drops to a low deck)
  trailerFront: 2.8,       // rests on the coupling, next to the cab
  trailerLength: 9.0,      // length of the loadable bed (lower deck on a gooseneck); rear is derived
  dropStart: 0.0,          // thin nose up front; deep belly over the wheels behind here
  // Gooseneck: a low load bed with the neck raised on a taller coupling at the front
  upperDeckLength: 2.5,    // length of the raised upper deck (measured back from the front)
  deckDrop: 0.6,           // plane-to-plane distance: upper-deck surface down to the cargo bed
  // Rear bogie defined relative to trailerRear so it follows the trailer length
  trailerAxleCount: 3,     // wheels per side
  trailerAxleSpacing: 1.2, // gap between axles
  trailerBogieInset: 1.1,  // rearmost axle's distance forward of the trailer's rear end

  // Cargo -----------------------------------------------------------------
  showCargo: true,
  cargo: { length: 3, height: 2, depth: 2, x: -0.5 },
  verticalStacking: false, // adds a vertical pane at the front of the bed to stack items against
  paneHeight: 2.0,         // height of that pane
};

function bodyMaterial(color) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.1 });
}

function withEdges(mesh, geo, edgeColor, thresholdAngle = 1) {
  mesh.add(new THREE.LineSegments(
    new THREE.EdgesGeometry(geo, thresholdAngle),
    new THREE.LineBasicMaterial({ color: edgeColor })
  ));
  return mesh;
}

function box(w, h, d, color, edgeColor) {
  const geo = new THREE.BoxGeometry(w, h, d);
  return withEdges(new THREE.Mesh(geo, bodyMaterial(color)), geo, edgeColor);
}

// Build a mesh from a 2D side profile (array of [x, y]) extruded along Z and
// centred on the width.
function extrudedProfile(points, depth, color, edgeColor) {
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth / 2);
  return withEdges(new THREE.Mesh(geo, bodyMaterial(color)), geo, edgeColor);
}

function addAxles(parent, axleXs, opts) {
  const { wheelRadius: r, wheelWidth: w, width, bodyColor, edgeColor } = opts;
  const geo = new THREE.CylinderGeometry(r, r, w, 48);
  const mat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.8 });
  const z = width / 2 - w / 2 + 0.03;          // wheels poke out slightly past the body (avoids z-fighting)
  for (const x of axleXs) {
    for (const sz of [z, -z]) {
      // threshold 20° so only the rim circles are outlined, not every facet
      const wheel = withEdges(new THREE.Mesh(geo, mat), geo, edgeColor, 20);
      wheel.rotation.x = Math.PI / 2;          // lay the cylinder on its side
      wheel.position.set(x, r, sz);
      parent.add(wheel);
    }
  }
}

export function createTruck(options = {}) {
  const opts = {
    ...DEFAULTS,
    ...options,
    cargo: { ...DEFAULTS.cargo, ...(options.cargo || {}) },
  };
  const { bodyColor, cargoColor, edgeColor, width } = opts;

  const truck = new THREE.Group();

  // ---- Tractor: cab + chassis rail as one extruded profile, 4 wheels ----
  const tractor = new THREE.Group();
  truck.add(tractor);

  // Bottom-up height stack: rail -> cab-tail platform -> coupler -> trailer deck.
  // The deck drop comes from a raised platform on the cab's tail; the coupler and
  // deck keep fixed thicknesses, and the trailer's front rides up on the platform.
  const isGoose = opts.trailerType === 'gooseneck';
  const frameBot = opts.rideHeight;                     // lowest point of the cab
  const frameTop = frameBot + opts.frameThick;          // top of the rail
  const bedBottom = opts.rideHeight;                    // lower deck starts at the ride height
  const cargoBedTop = opts.rideHeight + 0.35;          // thin lower deck (wheels may poke through; wheel wells later)
  // Gooseneck: deckDrop is the plane-to-plane distance (upper-deck surface down to
  // the cargo bed). The cab-tail platform thickness is derived to produce that drop.
  const cabTailThick = isGoose
    ? Math.max(0, (cargoBedTop + opts.deckDrop) - opts.deckThick - opts.couplingThick - frameTop)
    : 0;
  const couplerBot = frameTop + cabTailThick;           // coupler sits on the cab-tail platform
  const deckBottom = couplerBot + opts.couplingThick;   // coupler top = trailer-front underside
  const deckTop = deckBottom + opts.deckThick;          // upper-deck top (front)

  // Lengths. trailerLength is the loadable bed; the rear is derived so the upper
  // deck length never steals from the cargo bed.
  const NECK_RUN = 0.3;                                  // steep, fixed kink length
  const goosKink = opts.trailerFront - opts.upperDeckLength; // end of the raised upper deck
  const neckBack = goosKink - NECK_RUN;                  // where the kink reaches the lower deck
  const trailerRear = isGoose
    ? neckBack - opts.trailerLength                      // lower-deck length fixed, independent of the upper deck
    : opts.trailerFront - opts.trailerLength;            // whole flat deck

  // Tractor adapts to the gooseneck: the cab tail, fifth wheel and drive axle all
  // sit under the upper deck, so they shift as the upper deck length changes.
  const railRear = isGoose ? goosKink : opts.cabBack - opts.chassisRear;   // rear of the chassis rail / raised tail
  const couplingX = isGoose ? (opts.trailerFront + goosKink) / 2 : opts.couplingX; // fifth wheel under the upper deck
  const tractorAxles = isGoose ? [opts.tractorAxles[0], couplingX] : opts.tractorAxles; // drive axle under the fifth wheel

  const cabTopY = frameTop + opts.cabHeight;
  const cabSlopeY = frameTop + (cabTopY - frameTop) * opts.cabSlopeFrac;
  const cab = extrudedProfile([
    [railRear, frameBot],                      // rear of the chassis rail
    [opts.cabFront, frameBot],                 // along the bottom to the nose
    [opts.cabFront, cabSlopeY],                // up the front of the cab
    [opts.cabFront - opts.cabSlopeBack, cabTopY], // sloped top-front
    [opts.cabBack, cabTopY],                   // across the roof
    [opts.cabBack, couplerBot],                // down the back of the cab to the raised tail
    [railRear, couplerBot],                    // along the top of the tail (rises with the drop)
  ], width, bodyColor, edgeColor);
  tractor.add(cab);

  // Dainty fifth-wheel coupler: a 1x1 square plate (top-down), just tall enough to bridge the gap.
  const couplerSize = 1.0;
  const coupling = box(couplerSize, opts.couplingThick, couplerSize, bodyColor, edgeColor);
  coupling.position.set(couplingX, couplerBot + opts.couplingThick / 2, 0);
  tractor.add(coupling);

  addAxles(tractor, tractorAxles, opts);

  // ---- Trailer: flat deck (regular) or a drop-deck (gooseneck) ----
  const trailer = new THREE.Group();
  truck.add(trailer);

  const dropBotY = opts.rideHeight;            // trailer belly bottom = same lowest point as the cab
  let loadSurfaceY, cargoX = opts.cargo.x;     // top surface cargo rests on, and where to place it
  if (isGoose) {
    const deck = extrudedProfile([
      [opts.trailerFront, deckTop],            // raised upper deck top (front)
      [goosKink, deckTop],
      [neckBack, cargoBedTop],                 // steep kink down to the bed
      [trailerRear, cargoBedTop],              // low cargo bed
      [trailerRear, bedBottom],
      [neckBack, bedBottom],                   // bed underside (down to ride height)
      [goosKink, deckBottom],                  // upper-deck underside rests on the coupler
      [opts.trailerFront, deckBottom],
    ], width, bodyColor, edgeColor);
    trailer.add(deck);
    loadSurfaceY = cargoBedTop;
    cargoX = (neckBack + trailerRear) / 2;       // sit the load on the low bed
  } else {
    const deck = extrudedProfile([
      [opts.trailerFront, deckTop],
      [opts.trailerFront, deckBottom],         // thin deck at the front
      [opts.dropStart, deckBottom],
      [opts.dropStart, dropBotY],              // step down
      [trailerRear, dropBotY],                 // deep section over the wheels
      [trailerRear, deckTop],
    ], width, bodyColor, edgeColor);
    trailer.add(deck);
    loadSurfaceY = deckTop;
  }

  // Optional vertical pane running the full length of the bed, to stack items against.
  if (opts.verticalStacking) {
    const paneThick = 0.1;
    const bedFront = isGoose ? neckBack : opts.trailerFront;    // front edge of the loadable bed
    const pane = box(bedFront - trailerRear, opts.paneHeight, paneThick, bodyColor, edgeColor);
    pane.position.set((bedFront + trailerRear) / 2, loadSurfaceY + opts.paneHeight / 2, 0);
    trailer.add(pane);
  }

  // Rear bogie: positioned from the trailer's rear end, so it tracks the length
  const trailerAxles = Array.from({ length: opts.trailerAxleCount }, (_, i) =>
    trailerRear + opts.trailerBogieInset + i * opts.trailerAxleSpacing);
  addAxles(trailer, trailerAxles, opts);

  // ---- Cargo prism resting on the trailer deck ----
  if (opts.showCargo) {
    const c = opts.cargo;
    const cargo = box(c.length, c.height, c.depth, cargoColor, edgeColor);
    cargo.position.set(cargoX, loadSurfaceY + c.height / 2, 0);
    trailer.add(cargo);
  }

  truck.tractor = tractor;
  truck.trailer = trailer;
  return truck;
}
