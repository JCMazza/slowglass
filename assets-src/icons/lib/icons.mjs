// The v1 engraved icon set. Each icon is drawn on a 24-unit grid inside the live area (1–23, stroke included).
// Groups: rooms (navigation), notes (memory actions), letters (correspondence), rituals, keeping, system.
// Ban list (art bible §9): no sparkles, no glows, no scales or bodies, no emoji-like faces, no coins or gems.

import { line, polyline, polygon, circle, ellipse, rect, path, arc, head, hatch } from './dsl.mjs';

const range = (k) => Array.from({ length: k }, (_, i) => i);

export const ICONS = [
  // ---------- rooms ----------
  {
    name: 'bench',
    group: 'rooms',
    label: 'The Bench (home)',
    draw: () => [
      line(3, 15, 21, 15),
      line(5, 15, 5, 20),
      line(19, 15, 19, 20),
      line(5, 18, 19, 18),
      polygon([
        [8, 15],
        [7.2, 10.5],
        [12.8, 10.5],
        [12, 15],
      ]),
      line(6.8, 10.5, 13.2, 10.5),
      path('M10 10.5C10 7.5 8.5 6 6.5 5.5'),
      path('M10 10.5C10.4 7.8 12 6.4 14 6.2'),
      hatch(
        [
          [10.6, 11],
          [12.6, 11],
          [11.9, 14.6],
          [10.4, 14.6],
        ],
        60,
        1.9,
        0.5,
      ),
    ],
  },
  {
    name: 'pane',
    group: 'rooms',
    label: 'The Pane (letters with Hollis)',
    draw: () => [
      path('M5.5 21V10A6.5 6.5 0 0 1 18.5 10V21Z'),
      line(12, 3.5, 12, 21),
      line(5.5, 13, 18.5, 13),
      hatch(
        [
          [13.6, 14.6],
          [17, 14.6],
          [17, 19.5],
          [13.6, 19.5],
        ],
        45,
        2.2,
        0.6,
      ),
    ],
  },
  {
    name: 'cabinet',
    group: 'rooms',
    label: 'Specimen Cabinet (Field Notes)',
    draw: () => [
      rect(4, 3.5, 16, 17.5, 0.5),
      line(4, 9.3, 20, 9.3),
      line(4, 15.1, 20, 15.1),
      ...[6.4, 12.2, 18].map((y) => rect(10, y - 1, 4, 2)),
      line(5, 21, 5, 22),
      line(19, 21, 19, 22),
    ],
  },
  {
    name: 'potting-shed',
    group: 'rooms',
    label: 'Potting Shed (logs)',
    draw: () => [
      polyline([
        [3, 11],
        [12, 4],
        [21, 11],
      ]),
      line(5.5, 9.2, 5.5, 20.5),
      line(18.5, 9.2, 18.5, 20.5),
      line(3, 20.5, 21, 20.5),
      rect(10, 13.5, 4, 7),
      circle(12, 9.6, 1.2),
    ],
  },
  {
    name: 'week-dial',
    group: 'rooms',
    label: 'Week Dial',
    draw: () => [
      circle(12, 12, 9),
      ...range(7).map((i) => {
        const a = ((-90 + (360 / 7) * i) * Math.PI) / 180;
        return line(
          12 + 6.6 * Math.cos(a),
          12 + 6.6 * Math.sin(a),
          12 + 8 * Math.cos(a),
          12 + 8 * Math.sin(a),
        );
      }),
      line(12, 12, 15.6, 8.4),
      circle(12, 12, 1),
    ],
  },
  {
    name: 'almanac',
    group: 'rooms',
    label: 'Almanac Shelf',
    draw: () => [
      line(3, 20.5, 21, 20.5),
      rect(4.5, 8, 3.2, 12.5),
      rect(8.2, 5.5, 3.6, 15),
      polygon([
        [13, 20.5],
        [16.1, 20.5],
        [20, 8.6],
        [16.9, 7.6],
      ]),
      line(8.2, 8.5, 11.8, 8.5),
      line(8.2, 17.5, 11.8, 17.5),
    ],
  },

  // ---------- notes (memory) ----------
  {
    name: 'amend',
    group: 'notes',
    label: 'Amend (fountain-pen nib)',
    draw: () => [
      path('M12 21.5L7 13.5L8.8 4H15.2L17 13.5Z'),
      line(12, 21.5, 12, 14.5),
      circle(12, 12.6, 1.2),
      line(8.8, 6.5, 15.2, 6.5),
    ],
  },
  {
    name: 'strike',
    group: 'notes',
    label: 'Strike',
    draw: () => [
      path('M4 12.5c1-3.2 2-3.2 3 0s2 3.2 3 0 2-3.2 3 0 2 3.2 3 0 2-3.2 3 0'),
      line(3, 13.6, 21, 10.4),
      line(4, 18.5, 14, 18.5),
      line(4, 6, 17, 6),
    ],
  },
  {
    name: 'press',
    group: 'notes',
    label: 'Press (keep this note)',
    draw: () => [
      rect(3.5, 7, 17, 3),
      rect(3.5, 16, 17, 3),
      line(6.5, 4, 6.5, 21),
      line(17.5, 4, 17.5, 21),
      line(5, 4, 8, 4),
      line(16, 4, 19, 4),
      path('M9.5 14.6q1.2-3.6 5.6-3.4q-1.2 3.6-5.6 3.4Z'),
      line(8.4, 15.4, 12.4, 12.8),
    ],
  },
  {
    name: 'forget',
    group: 'notes',
    label: 'Forget',
    draw: () => [
      polygon([
        [4, 13.5],
        [12.5, 5],
        [20, 12.5],
        [11.5, 21],
      ]),
      line(8.25, 9.25, 15.75, 16.75),
      hatch(
        [
          [12.5, 5],
          [20, 12.5],
          [15.75, 16.75],
          [8.25, 9.25],
        ],
        45,
        2.2,
        0.7,
      ),
    ],
  },
  {
    name: 'receipt',
    group: 'notes',
    label: 'Memory Receipt (why that?)',
    draw: () => [
      polygon([
        [8, 4],
        [20, 4],
        [20, 20],
        [8, 20],
        [4, 12],
      ]),
      circle(7.6, 12, 1.1),
      line(11, 9, 17, 9),
      line(11, 12, 17, 12),
      line(11, 15, 15, 15),
    ],
  },
  {
    name: 'search',
    group: 'notes',
    label: 'Search',
    draw: () => [circle(10.5, 10.5, 6.5), line(15.3, 15.3, 20.5, 20.5), arc(10.5, 10.5, 4.2, 200, 260)],
  },
  {
    name: 'off-record',
    group: 'notes',
    label: 'Off the record',
    draw: () => [
      rect(5.5, 3.5, 13, 17.5, 0.8),
      line(8, 3.5, 8, 21),
      line(15, 3.5, 15, 21),
      line(10.5, 8.5, 12.5, 8.5),
    ],
  },

  // ---------- letters (correspondence) ----------
  {
    name: 'send',
    group: 'letters',
    label: 'Send',
    draw: () => [
      rect(2.5, 7, 13, 10),
      polyline([
        [2.5, 7],
        [9, 12.5],
        [15.5, 7],
      ]),
      line(14, 20.5, 21, 13.5),
      head(21, 13.5, -45, 2.8),
    ],
  },
  {
    name: 'letter',
    group: 'letters',
    label: 'Sunday Letter',
    draw: () => [
      rect(3, 6, 18, 13),
      polyline([
        [3, 6],
        [12, 13],
        [21, 6],
      ]),
      circle(12, 14.6, 2.1),
      line(3, 19, 9.5, 14),
      line(21, 19, 14.5, 14),
    ],
  },
  {
    name: 'postcard',
    group: 'letters',
    label: 'Note on the Doormat (postcard)',
    draw: () => [
      rect(2.5, 5.5, 19, 13),
      line(12, 8, 12, 16),
      rect(15.5, 8, 3.5, 4.2),
      line(4.5, 10, 9.5, 10),
      line(4.5, 13, 9.5, 13),
      line(14, 15.5, 19.5, 15.5),
    ],
  },
  {
    name: 'report',
    group: 'letters',
    label: 'Report this message',
    draw: () => [line(6, 3, 6, 21.5), path('M6 4.5c3-1.6 5 1.6 8 0s4-1 4-1v8s-1-.6-4 1-5-1.6-8 0')],
  },

  // ---------- rituals ----------
  {
    name: 'ring',
    group: 'rituals',
    label: 'The Ring',
    draw: () => [ellipse(12, 12, 9, 8), ellipse(12.4, 12.3, 6.2, 5.4), ellipse(12.7, 12.6, 3.4, 2.9)],
  },
  {
    name: 'pot',
    group: 'rituals',
    label: 'Terracotta pot (Shot Day)',
    draw: () => [
      polygon([
        [6.5, 9.5],
        [8, 21],
        [16, 21],
        [17.5, 9.5],
      ]),
      rect(5, 6, 14, 3.5),
      hatch(
        [
          [13.6, 10.3],
          [16.6, 10.3],
          [15.3, 20.2],
          [13.1, 20.2],
        ],
        70,
        2,
        0.5,
      ),
    ],
  },
  {
    name: 'crate',
    group: 'rituals',
    label: 'Supply Crate',
    draw: () => [
      rect(3, 8, 18, 12.5),
      line(3, 12.2, 21, 12.2),
      line(3, 16.4, 21, 16.4),
      line(6.5, 8, 6.5, 20.5),
      line(17.5, 8, 17.5, 20.5),
      polyline([
        [3, 8],
        [5.5, 4.5],
        [18.5, 4.5],
        [21, 8],
      ]),
    ],
  },
  {
    name: 'appointment',
    group: 'rituals',
    label: 'Appointment',
    draw: () => [
      rect(4, 5, 16, 16, 0.6),
      line(4, 9.5, 20, 9.5),
      line(8, 3, 8, 6.5),
      line(16, 3, 16, 6.5),
      circle(15, 15.5, 2.4),
      line(7, 13, 10, 13),
      line(7, 16.5, 10, 16.5),
    ],
  },
  {
    name: 'visit-brief',
    group: 'rituals',
    label: 'Visit Brief',
    draw: () => [
      rect(5, 4.5, 14, 17, 0.6),
      rect(9, 2.5, 6, 3.5, 0.6),
      line(8, 10, 16, 10),
      line(8, 13.5, 16, 13.5),
      line(8, 17, 13, 17),
    ],
  },
  {
    name: 'table-talk',
    group: 'rituals',
    label: 'Table Talk',
    draw: () => [
      path('M5 9.5h11v3a5.5 5.5 0 0 1-11 0z'),
      path('M16 10.5h1.2a2.3 2.3 0 0 1 0 4.6H15.4'),
      ellipse(10.5, 19.6, 8, 1.6),
      path('M8.5 7c-.6-1 .6-2 0-3'),
      path('M12 7c-.6-1 .6-2 0-3'),
    ],
  },
  {
    name: 'site-rotation',
    group: 'rituals',
    label: 'Site rotation',
    draw: () => [
      arc(12, 12, 8.5, -60, 230),
      head(
        ...[12 + 8.5 * Math.cos((230 * Math.PI) / 180), 12 + 8.5 * Math.sin((230 * Math.PI) / 180)],
        320,
        2.6,
      ),
      circle(12, 7.5, 1),
      circle(16.5, 12, 1),
      circle(12, 16.5, 1),
      circle(7.5, 12, 1),
    ],
  },

  // ---------- keeping ----------
  {
    name: 'shell',
    group: 'keeping',
    label: 'Shell (Look)',
    draw: () => [
      path('M2.8 17.5C3.5 9.5 7.5 5.5 12 5.5s8.5 4 9.2 12Z'),
      polygon([
        [9.5, 9],
        [14.5, 9],
        [16, 13],
        [12, 15.5],
        [8, 13],
      ]),
      line(9.5, 9, 7.6, 6.9),
      line(14.5, 9, 16.4, 6.9),
      line(8, 13, 4, 14.2),
      line(16, 13, 20, 14.2),
      line(12, 15.5, 12, 17.5),
      line(6.2, 17.5, 8, 13),
      line(17.8, 17.5, 16, 13),
    ],
  },
  {
    name: 'lamp',
    group: 'keeping',
    label: 'Lamp (Lamplight mode)',
    draw: () => [
      path('M9.5 4.5h5l-.6 1.5c2.1 1.1 2.6 3.6 1.8 5.5H8.3C7.5 9.6 8 7.1 10.1 6Z'),
      path('M7.5 11.5h9l-1 3h-7z'),
      path('M9.5 14.5c-1.2 2.5-3 4.6-3 6.5h11c0-1.9-1.8-4-3-6.5'),
      path('M12 10c-.9-.9-.9-2.1 0-3 .9.9.9 2.1 0 3'),
    ],
  },
  {
    name: 'mist',
    group: 'keeping',
    label: 'Mist the ferns',
    draw: () => [
      path('M8 11h7v8.5a1.5 1.5 0 0 1-1.5 1.5h-4A1.5 1.5 0 0 1 8 19.5Z'),
      rect(10, 8.5, 3, 2.5),
      line(13, 9.6, 16, 9.6),
      ellipse(4.8, 13, 2.2, 2.8),
      line(7, 13, 8, 13),
      line(18, 7.5, 19.5, 6.6),
      line(18.4, 9.6, 20.4, 9.6),
      line(18, 11.7, 19.5, 12.6),
    ],
  },
  {
    name: 'watering-can',
    group: 'keeping',
    label: 'Watering can',
    draw: () => [
      path('M5 10h10v9.5H5z'),
      path('M15 12.5l5.5-5'),
      line(19.5, 6, 21.5, 8.6),
      path('M7 10c0-3.3 6-3.3 6 0'),
      path('M5 12.5c-1.8 0-2.5 1.4-2.5 3s.9 2.5 2.5 2.5'),
    ],
  },
  {
    name: 'fern',
    group: 'keeping',
    label: 'Plant',
    draw: () => [
      path('M12 21.5C12 14 13 8.5 17 3.5'),
      ...[
        [12.2, 17.5, -1],
        [12.5, 14, -1],
        [13.3, 10.6, -1],
        [14.7, 7.4, -1],
        [12.2, 17.5, 1],
        [12.5, 14, 1],
        [13.3, 10.6, 1],
        [14.7, 7.4, 1],
      ].map(([x, y, side], i) => {
        const len = 4.6 - Math.floor(i % 4) * 0.8;
        return side < 0
          ? path(`M${x} ${y}q-${len * 0.6}-.4-${len}-${len * 0.6}`)
          : path(`M${x} ${y}q${len * 0.7} .1 ${len}-${len * 0.3}`);
      }),
    ],
  },
  {
    name: 'straw-box',
    group: 'keeping',
    label: 'Winter Rest',
    draw: () => [
      rect(3, 11, 18, 9.5),
      line(3, 14, 21, 14),
      path('M5.5 11l-1.2-3'),
      path('M8.5 11l.6-3.6'),
      path('M11.5 11l-.8-2.6'),
      path('M14.5 11l1.4-3.2'),
      path('M17.5 11l-.4-2.8'),
      hatch(
        [
          [3, 14],
          [21, 14],
          [21, 20.5],
          [3, 20.5],
        ],
        30,
        2.6,
        0.8,
      ),
    ],
  },
  {
    name: 'keepsake',
    group: 'keeping',
    label: 'Keepsake',
    draw: () => [
      polygon([
        [10, 9],
        [19.5, 9],
        [21, 14],
        [19.5, 19],
        [10, 19],
      ]),
      circle(18, 14, 1.1),
      path('M10 14C6 14 4 11 4.5 6.5'),
      line(12.5, 12.5, 16, 12.5),
      line(12.5, 15.5, 15, 15.5),
    ],
  },
  {
    name: 'sun',
    group: 'keeping',
    label: 'Day',
    draw: () => [
      circle(12, 12, 4.2),
      ...range(8).map((i) => {
        const a = (i * Math.PI) / 4;
        return line(
          12 + 6.6 * Math.cos(a),
          12 + 6.6 * Math.sin(a),
          12 + 9 * Math.cos(a),
          12 + 9 * Math.sin(a),
        );
      }),
    ],
  },
  {
    name: 'moon',
    group: 'keeping',
    label: 'Quiet hours',
    draw: () => [path('M15.5 3.6A8.8 8.8 0 1 0 20.4 15.5 7 7 0 0 1 15.5 3.6Z')],
  },
  {
    name: 'rough-day',
    group: 'keeping',
    label: 'Rough day',
    draw: () => [
      path('M8 4.5c2 3 3.5 5 3.5 7a3.5 3.5 0 0 1-7 0c0-2 1.5-4 3.5-7Z'),
      path('M16.5 9c1.4 2 2.5 3.4 2.5 4.8a2.5 2.5 0 0 1-5 0c0-1.4 1.1-2.8 2.5-4.8Z'),
      path('M10 16.5c1 1.5 1.8 2.5 1.8 3.4a1.8 1.8 0 0 1-3.6 0c0-.9.8-1.9 1.8-3.4Z'),
    ],
  },

  // ---------- system ----------
  { name: 'close', group: 'system', label: 'Close', draw: () => [line(6, 6, 18, 18), line(18, 6, 6, 18)] },
  {
    name: 'back',
    group: 'system',
    label: 'Back',
    draw: () => [
      polyline([
        [15, 5],
        [8, 12],
        [15, 19],
      ]),
    ],
  },
  {
    name: 'forward',
    group: 'system',
    label: 'Forward',
    draw: () => [
      polyline([
        [9, 5],
        [16, 12],
        [9, 19],
      ]),
    ],
  },
  { name: 'add', group: 'system', label: 'Add', draw: () => [line(12, 5, 12, 19), line(5, 12, 19, 12)] },
  {
    name: 'check',
    group: 'system',
    label: 'Done',
    draw: () => [
      polyline([
        [4.5, 12.5],
        [9.5, 17.5],
        [19.5, 6.5],
      ]),
    ],
  },
  {
    name: 'more',
    group: 'system',
    label: 'More',
    draw: () => [circle(5.5, 12, 1.1), circle(12, 12, 1.1), circle(18.5, 12, 1.1)],
  },
  {
    name: 'undo',
    group: 'system',
    label: 'Undo',
    draw: () => [
      path('M5 9.5h9.5a5 5 0 0 1 0 10H9'),
      polyline([
        [8.5, 6],
        [5, 9.5],
        [8.5, 13],
      ]),
    ],
  },
  {
    name: 'export',
    group: 'system',
    label: 'Export',
    draw: () => [
      polyline([
        [8, 11],
        [4, 11],
        [4, 21],
        [20, 21],
        [20, 11],
        [16, 11],
      ]),
      line(12, 3, 12, 15),
      polyline([
        [8.5, 6.5],
        [12, 3],
        [15.5, 6.5],
      ]),
    ],
  },
  {
    name: 'share',
    group: 'system',
    label: 'Share a card',
    draw: () => [
      rect(4, 6, 11, 15, 0.6),
      line(11, 13, 20, 4),
      polyline([
        [14.5, 4],
        [20, 4],
        [20, 9.5],
      ]),
    ],
  },
  {
    name: 'drawer',
    group: 'system',
    label: 'Brass Drawer (settings)',
    draw: () => [
      rect(3, 9, 18, 10),
      polyline([
        [3, 9],
        [6, 5],
        [21, 5],
        [21, 9],
      ]),
      line(21, 5, 18, 9),
      polyline([
        [9.5, 15.5],
        [9.5, 14.5],
        [14.5, 14.5],
        [14.5, 15.5],
      ]),
      rect(10, 10.8, 4, 1.6),
    ],
  },
  {
    name: 'lock',
    group: 'system',
    label: 'Privacy',
    draw: () => [
      rect(5, 10.5, 14, 10.5, 1),
      path('M8 10.5V7.5a4 4 0 0 1 8 0v3'),
      circle(12, 15, 1.2),
      line(12, 16.2, 12, 18),
    ],
  },
  {
    name: 'bell',
    group: 'system',
    label: 'Notes and reminders',
    draw: () => [
      path('M6 17.5c1.2-1.5 1.5-3 1.5-5.5a4.5 4.5 0 0 1 9 0c0 2.5.3 4 1.5 5.5Z'),
      line(4.5, 17.5, 19.5, 17.5),
      line(12, 4.5, 12, 7.5),
      circle(12, 3.6, 0.9),
      path('M10.5 20a1.6 1.6 0 0 0 3 0'),
    ],
  },
  {
    name: 'crisis-help',
    group: 'system',
    label: 'Help now',
    draw: () => [
      circle(12, 12, 9),
      circle(12, 12, 4.2),
      ...[45, 135, 225, 315].map((d) => {
        const a = (d * Math.PI) / 180;
        return line(
          12 + 4.2 * Math.cos(a),
          12 + 4.2 * Math.sin(a),
          12 + 9 * Math.cos(a),
          12 + 9 * Math.sin(a),
        );
      }),
    ],
  },
  {
    name: 'info',
    group: 'system',
    label: 'About this',
    draw: () => [circle(12, 12, 9), line(12, 11, 12, 17), circle(12, 7.6, 0.6)],
  },
  {
    name: 'eye',
    group: 'system',
    label: 'Show numbers',
    draw: () => [
      path('M2.5 12C5 7.5 8.3 5.5 12 5.5s7 2 9.5 6.5C19 16.5 15.7 18.5 12 18.5S5 16.5 2.5 12Z'),
      circle(12, 12, 3),
    ],
  },
  {
    name: 'eye-off',
    group: 'system',
    label: 'Hide numbers',
    draw: () => [
      path('M2.5 12C5 7.5 8.3 5.5 12 5.5s7 2 9.5 6.5C19 16.5 15.7 18.5 12 18.5S5 16.5 2.5 12Z'),
      line(4, 20, 20, 4),
    ],
  },
  {
    name: 'text-size',
    group: 'system',
    label: 'Text size',
    draw: () => [
      polyline([
        [3, 19],
        [8, 5],
        [13, 19],
      ]),
      line(5, 14, 11, 14),
      polyline([
        [13.5, 19],
        [17, 10],
        [20.5, 19],
      ]),
      line(14.9, 15.5, 19.1, 15.5),
    ],
  },
];
