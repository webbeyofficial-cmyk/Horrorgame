export interface LoreNoteDef {
  id: string;
  title: string;
  author: string;
  location: string;
  date: string;
  body: string;
  x: number;
  z: number;
  yOffset?: number;
}

export const TOWN_LORE_NOTES: LoreNoteDef[] = [
  {
    id: 'note-1',
    title: 'Evacuation Order #14',
    author: 'Sheriff M. Halvorsen',
    location: 'General Store Counter',
    date: 'October 19, 1987',
    body: 'All valley residents are ordered north past the causeway gate before nightfall. Power grid relays failed during the gale. Do not run on wet asphalt if the sirens cut out—whatever came down from the ridge follows footsteps.',
    x: -14.8,
    z: 41.8,
    yOffset: 1.05,
  },
  {
    id: 'note-2',
    title: 'Emergency Radio Memo',
    author: 'Linesman T. Briggs',
    location: 'Boarding House Desk',
    date: 'October 20, 1987',
    body: 'Keep your handheld transceiver switched on. Its coil picks up heavy static whenever that thing crosses within thirty yards. If the hiss spikes, cut your beam, shut a door behind you, and do not breathe inside the closet.',
    x: 15.2,
    z: 21.8,
    yOffset: 1.05,
  },
  {
    id: 'note-3',
    title: "Father Nolan's Margin Note",
    author: "St. Jude's Parish",
    location: "St. Jude's Chapel Altar",
    date: 'October 21, 1987',
    body: 'It opened the oak doors without breaking the latch. Only the magnesium flare drove it screaming back into the churchyard. I left bandages in the vestry wardrobe for whoever tries to restart the four relays.',
    x: -44.0,
    z: -32.6,
    yOffset: 1.38,
  },
  {
    id: 'note-4',
    title: 'Caretaker Maintenance Log',
    author: 'E. Mercer',
    location: 'Caretaker Cottage Table',
    date: 'October 21, 1987',
    body: 'Relay breakers at the Chapel, Main Street, Sawmill, and Water Tower all tripped offline. Cranking them manually is deafening. Throw a glass bottle down the opposite alley before you touch a breaker lever.',
    x: -14.6,
    z: -34.2,
    yOffset: 1.05,
  },
  {
    id: 'note-5',
    title: 'Sawmill Foreman Scrap',
    author: 'H. Kowalski',
    location: 'Old Sawmill Shed',
    date: 'October 22, 1987',
    body: 'The creek bridge holds, though the timber groans loud under boots. We stashed extra road flares by the stacked logs and a spare cell beneath the water tower. Once all four floodlamps ignite, the north gate unlocks automatically.',
    x: 53.5,
    z: -16.5,
    yOffset: 0.45,
  },
  {
    id: 'note-6',
    title: 'Unsent Causeway Note',
    author: 'Unknown',
    location: 'Town Square Fountain',
    date: 'October 23, 1987',
    body: 'If it slashes you, get behind a solid wall and wrap a bandage fast. It smells nothing, but it hears ragged breathing from two rooms away. Hold your breath when it checks the wardrobe slats.',
    x: 3.1,
    z: 2.1,
    yOffset: 0.96,
  },
];
