export const referenceSamples = [
  ['torch-cutaway', 'Inside a torch', 'How it works', 'Exploded view'],
  ['bicycle-drivetrain', 'Bicycle gears', 'How it works', 'Assembled'],
  ['computer-mouse-cutaway', 'Inside a computer mouse', 'How it works', 'Exploded view'],
  ['clock-movement', 'Clock movement', 'How it works', 'Cutaway'],
  ['water-pump-cutaway', 'Pump and impeller', 'How it works', 'Exploded view'],
  ['padlock-cutaway', 'Padlock mechanism', 'How it works', 'Cutaway'],
  ['manual-pencil-sharpener', 'Pencil sharpener', 'How it works', 'Cutaway'],
  ['soap-dispenser', 'Soap dispenser pump', 'How it works', 'Cutaway'],
  ['mechanical-keyboard', 'Mechanical keyboard', 'Product design', 'Exploded view'],
  ['hiking-backpack', 'Hiking backpack', 'Product design', 'Assembled'],
  ['game-controller', 'Game controller', 'Product design', 'Assembled'],
  ['desk-lamp', 'Desk lamp', 'Product design', 'Assembled'],
  ['action-camera', 'Action camera', 'Product design', 'Exploded view'],
  ['smartphone-exploded', 'Smartphone', 'Product design', 'Exploded view'],
  ['over-ear-headphones', 'Over-ear headphones', 'Product design', 'Assembled'],
  ['sports-car-concept', 'Sports car concept', 'Product design', 'Assembled'],
  ['camera-drone', 'Camera drone', 'Concept art', 'Assembled'],
  ['mechanical-beetle', 'Mechanical beetle', 'Concept art', 'Cutaway'],
  ['robot-head', 'Robot head', 'Concept art', 'Exploded view'],
  ['lunar-rover', 'Lunar rover', 'Concept art', 'Assembled'],
  ['orbital-greenhouse', 'Orbital greenhouse', 'Concept art', 'Cutaway'],
].map(([id, title, category, view]) => ({id, title, category, view}));

export const referencePrompt = `Create one reference image of [OBJECT] for a 3D cutaway. Show [VIEW] from a clear three-quarter angle, using [STYLE] and [COLOURS AND MATERIALS].

Make these parts easy to distinguish: [KEY PARTS]. Keep the proportions and assembly consistent. In an exploded view, place the parts in assembly order with small gaps and keep them aligned. In a cutaway, open one side and keep the remaining body recognisable. For an assembled view, keep all parts attached.

Centre the entire object and all parts on a plain light grey background with generous margins. Use soft, even lighting, sharp edges and minimal glare. Use one viewpoint and one object. No text, arrows, borders, logos, watermarks or extra props.`;
