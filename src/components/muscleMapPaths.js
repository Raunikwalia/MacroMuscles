// Original hand-drawn body diagram for the muscle recovery map.
// Each figure lives in a 200 x 420 box. Paths describe the LEFT half of the
// figure (x <= 100); the component mirrors them across x = 100.

export const VIEW_W = 200;
export const VIEW_H = 420;

export const HEAD = { cx: 100, cy: 30, rx: 16, ry: 20 };

// Body silhouette, left half (shared by front and back views).
export const SILHOUETTE =
  'M100 46 L90 46 C90 52 91 56 89 60 C83 64 74 66 64 69 C53 72 48 82 46 96 ' +
  'C44 112 43 128 42 144 C40 160 36 176 34 192 C32 208 31 222 32 234 ' +
  'C29 242 29 252 32 258 C36 263 43 261 44 253 C45 245 46 238 48 230 ' +
  'C51 214 55 198 57 184 C59 172 61 160 62 150 L64 134 ' +
  'C65 152 66 170 66 188 C66 198 64 206 62 216 C58 242 56 270 57 298 ' +
  'C58 316 61 328 61 340 C59 360 59 384 61 402 C60 408 56 412 55 417 ' +
  'L76 417 C78 410 78 402 77 394 C79 374 81 356 81 338 C83 320 87 298 91 276 ' +
  'C94 258 96 240 98 228 L100 228 Z';

// Muscle groups. `front` / `back` are arrays of left-half paths.
export const MUSCLES = {
  traps: {
    front: ['M89 61 C84 65 77 67 70 69 C80 71 90 73 98 73 L98 63 C95 63 92 62 89 61 Z'],
    back: ['M100 50 L92 54 C90 60 82 66 70 71 C80 75 90 86 94 102 C96 112 98 120 100 126 Z'],
  },
  shoulders: {
    front: ['M68 70 C57 70 50 78 48 90 C47 100 48 108 50 114 C55 104 61 96 69 90 C73 84 75 77 74 72 Z'],
    back: ['M68 72 C57 72 50 80 48 92 C47 101 48 108 50 113 C56 104 63 96 70 92 C72 86 72 78 68 72 Z'],
  },
  chest: {
    front: ['M98 76 C90 74 81 74 76 78 C71 84 67 93 65 103 C71 112 85 117 98 115 Z'],
  },
  biceps: {
    front: ['M51 117 C47 127 45 140 46 152 C47 158 50 162 54 162 C58 154 62 141 63 127 C63 117 61 110 57 107 Z'],
  },
  triceps: {
    back: ['M51 116 C47 127 45 140 46 152 C47 158 50 162 54 163 C59 153 62 141 63 128 C63 118 61 111 57 109 Z'],
  },
  forearms: {
    front: ['M47 167 C41 181 37 196 35 211 C34 221 34 229 36 235 L44 235 C47 221 52 205 56 190 C58 180 58 171 54 165 Z'],
    back: ['M47 168 C41 182 37 197 35 212 C34 222 34 229 36 235 L44 235 C47 221 52 205 56 190 C58 180 58 172 54 166 Z'],
  },
  abs: {
    front: [
      'M98 120 L88 120 C86 120 85 121 85 123 L85 135 C85 137 86 138 88 138 L98 138 Z',
      'M98 142 L88 142 C86 142 85 143 85 145 L85 157 C85 159 86 160 88 160 L98 160 Z',
      'M98 164 L88 164 C86 164 85 165 85 167 L85 179 C85 181 86 182 88 182 L98 182 Z',
      'M98 186 L88 186 C86 186 85 187 85 189 L86 202 C88 212 93 220 98 224 Z',
    ],
  },
  obliques: {
    front: ['M82 119 C75 119 70 115 66 109 C65 128 66 150 68 170 C71 186 77 198 83 206 C82 180 82 150 82 119 Z'],
  },
  lats: {
    back: [
      'M69 81 C76 79 85 83 91 92 C87 100 79 104 70 105 C67 97 66 88 69 81 Z',
      'M93 106 C85 108 77 110 69 109 C65 120 65 132 67 142 C70 158 80 170 92 180 C94 162 96 142 96 126 C95 118 94 111 93 106 Z',
    ],
  },
  lowerBack: {
    back: ['M99 132 C95 142 91 158 91 174 C91 188 94 198 99 204 Z'],
  },
  glutes: {
    back: ['M99 208 C88 202 74 205 68 216 C64 232 69 248 83 252 C94 253 99 246 99 237 Z'],
  },
  quads: {
    front: [
      'M68 216 C62 238 58 262 58 286 C58 304 61 318 66 329 C74 330 82 322 87 306 C93 284 95 258 95 234 C88 224 78 218 68 216 Z',
    ],
  },
  hamstrings: {
    back: ['M66 257 C60 277 58 298 60 318 C63 330 71 334 78 330 C86 314 91 292 93 270 C91 260 82 255 66 257 Z'],
  },
  calves: {
    front: ['M64 345 C60 362 60 383 62 401 L70 403 C74 384 78 363 78 345 C74 340 68 340 64 345 Z'],
    back: ['M64 339 C56 351 56 369 60 385 C64 393 70 393 74 387 C80 373 82 355 78 341 C74 335 68 335 64 339 Z'],
  },
};

// Dark detail lines drawn over the muscles (left half), for an anatomical look.
export const DETAIL_LINES = {
  front: [
    'M63 74 C58 86 55 98 53 109',
    'M74 84 C82 92 90 98 98 101',
    'M57 112 C55 128 53 145 52 160',
    'M51 171 C46 189 42 210 40 233',
    'M72 224 C76 252 76 290 72 322',
    'M91 240 C90 272 86 300 79 325',
    'M71 346 C70 366 68 386 66 402',
    'M84 124 C80 140 78 160 79 180',
  ],
  back: [
    'M60 76 C57 88 55 100 53 109',
    'M57 113 C55 129 53 145 52 161',
    'M51 172 C46 190 42 210 40 233',
    'M80 112 C82 136 86 158 92 176',
    'M71 214 C78 207 89 205 98 208',
    'M79 259 C79 283 77 307 72 331',
    'M70 338 C70 356 69 373 68 390',
  ],
};

export const MUSCLE_LABELS = {
  chest: 'Chest',
  shoulders: 'Shoulders',
  traps: 'Traps',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  abs: 'Abs',
  obliques: 'Obliques',
  lats: 'Back',
  lowerBack: 'Lower Back',
  glutes: 'Glutes',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  calves: 'Calves',
};
