function hexToRgbUnit(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

function rgbCmd(hex: string): string {
  const [r, g, b] = hexToRgbUnit(hex);
  return `${r.toFixed(4)} ${g.toFixed(4)} ${b.toFixed(4)} setrgbcolor`;
}

function lerpColor(hexA: string, hexB: string, t: number): string {
  const a = hexToRgbUnit(hexA);
  const b = hexToRgbUnit(hexB);
  const r = a[0] + (b[0] - a[0]) * t;
  const g = a[1] + (b[1] - a[1]) * t;
  const bl = a[2] + (b[2] - a[2]) * t;
  return `${r.toFixed(4)} ${g.toFixed(4)} ${bl.toFixed(4)} setrgbcolor`;
}

function quadToCubic(
  sx: number,
  sy: number,
  cx: number,
  cy: number,
  ex: number,
  ey: number
): string {
  const c1x = sx + (2 / 3) * (cx - sx);
  const c1y = sy + (2 / 3) * (cy - sy);
  const c2x = ex + (2 / 3) * (cx - ex);
  const c2y = ey + (2 / 3) * (cy - ey);
  return `${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${ex.toFixed(2)} ${ey.toFixed(2)} curveto`;
}

function polyPath(points: [number, number][]): string {
  const cmds = points.map(([x, y], idx) => `${x} ${y} ${idx === 0 ? 'moveto' : 'lineto'}`);
  return `newpath ${cmds.join(' ')} closepath`;
}

function ellipseCmd(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  angleDeg: number,
  fillHex: string,
  strokeHex?: string,
  lineWidth = 2.5
): string {
  const k = 0.5522847498;
  const kx = (rx * k).toFixed(3);
  const ky = (ry * k).toFixed(3);
  const pathCmds = [
    `newpath ${rx} 0 moveto`,
    `${rx} ${ky} ${kx} ${ry} 0 ${ry} curveto`,
    `-${kx} ${ry} -${rx} ${ky} -${rx} 0 curveto`,
    `-${rx} -${ky} -${kx} -${ry} 0 -${ry} curveto`,
    `${kx} -${ry} ${rx} -${ky} ${rx} 0 curveto closepath`,
  ].join(' ');

  if (!strokeHex) {
    return `gsave ${cx} ${cy} translate ${angleDeg} rotate ${pathCmds} ${rgbCmd(fillHex)} fill grestore`;
  }

  return `gsave ${cx} ${cy} translate ${angleDeg} rotate ${pathCmds} gsave ${rgbCmd(fillHex)} fill grestore ${rgbCmd(strokeHex)} ${lineWidth} setlinewidth stroke grestore`;
}

export function generateAmuleyEpsContent(): string {
  const lines: string[] = [
    '%!PS-Adobe-3.0 EPSF-3.0',
    '%%Creator: Parcelas Amuley Brand Kit',
    '%%Title: Amuley Emblem Logo',
    '%%BoundingBox: 0 0 500 500',
    '%%HiResBoundingBox: 0.0000 0.0000 500.0000 500.0000',
    '%%LanguageLevel: 2',
    '%%EndComments',
    '%%BeginProlog',
    '%%EndProlog',
    '%%BeginSetup',
    '%%EndSetup',
    'gsave',
    '0 500 translate',
    '1 -1 scale',
    '1 setlinejoin',
    '0 setlinecap',
  ];

  // Outer concentric rings
  const rings: [number, string][] = [
    [234, '#18221D'],
    [225, '#F4EAD2'],
    [219, '#18221D'],
    [214, '#5A7757'],
    [201, '#18221D'],
    [196, '#C46A34'],
    [190, '#18221D'],
  ];
  for (const [r, color] of rings) {
    lines.push(`newpath 250 242 ${r} 0 360 arc closepath ${rgbCmd(color)} fill`);
  }

  // Begin clipped inner circle
  lines.push('gsave');
  lines.push('newpath 250 242 184 0 360 arc closepath clip');

  // Warm sky gradient (60..440, 55..430)
  const yStart = 55;
  const totalH = 375;
  const steps = 80;
  const stepH = totalH / steps;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const y = yStart + i * stepH;
    const colorCmd =
      t <= 0.65
        ? lerpColor('#E59C3C', '#F1BC6A', t / 0.65)
        : lerpColor('#F1BC6A', '#F7DA9E', (t - 0.65) / 0.35);
    lines.push(
      `newpath 60 ${y.toFixed(2)} moveto 440 ${y.toFixed(2)} lineto 440 ${(y + stepH + 1).toFixed(2)} lineto 60 ${(y + stepH + 1).toFixed(2)} lineto closepath ${colorCmd} fill`
    );
  }

  // Sun rays
  lines.push('gsave');
  lines.push('1 setlinecap 3.5 setlinewidth');
  lines.push(rgbCmd('#FAF2DD'));
  const rays: [number, number, number, number][] = [
    [250, 126, 250, 92],
    [228, 130, 218, 97],
    [272, 130, 282, 97],
    [208, 140, 188, 112],
    [292, 140, 312, 112],
    [191, 156, 164, 135],
    [309, 156, 336, 135],
    [179, 176, 147, 164],
    [321, 176, 353, 164],
    [173, 199, 139, 196],
    [327, 199, 361, 196],
  ];
  for (const [x1, y1, x2, y2] of rays) {
    lines.push(`newpath ${x1} ${y1} moveto ${x2} ${y2} lineto stroke`);
  }
  lines.push('grestore');

  // Sun disc
  lines.push(`newpath 250 202 64 0 360 arc closepath ${rgbCmd('#FAF2DD')} fill`);

  // Clouds
  const leftCloud =
    'newpath 84 158 moveto 162 158 lineto 162 148 153 144 146 147 curveto 142 135 123 134 117 145 curveto 109 141 98 146 97 153 curveto 90 152 84 154 84 158 curveto closepath';
  const rightCloud =
    'newpath 342 175 moveto 418 175 lineto 418 166 410 162 403 165 curveto 399 154 382 153 376 163 curveto 368 160 358 164 357 170 curveto 350 169 342 171 342 175 curveto closepath';
  for (const cloud of [leftCloud, rightCloud]) {
    lines.push(
      `${cloud} gsave ${rgbCmd('#FAF2DD')} fill grestore ${rgbCmd('#18221D')} 3 setlinewidth stroke`
    );
  }

  // Background mountains
  const mountainMain = polyPath([
    [65, 260],
    [145, 175],
    [205, 222],
    [272, 188],
    [358, 238],
    [405, 182],
    [440, 225],
    [440, 310],
    [65, 310],
  ]);
  lines.push(
    `${mountainMain} gsave ${rgbCmd('#A6987A')} fill grestore ${rgbCmd('#18221D')} 3.5 setlinewidth stroke`
  );

  lines.push(
    `${polyPath([
      [145, 175],
      [162, 212],
      [135, 225],
      [118, 205],
    ])} ${rgbCmd('#F4EAD2')} fill`
  );
  lines.push(
    `${polyPath([
      [405, 182],
      [385, 222],
      [412, 232],
      [425, 208],
    ])} ${rgbCmd('#F4EAD2')} fill`
  );

  const midRidge = polyPath([
    [165, 248],
    [242, 215],
    [325, 255],
    [260, 275],
  ]);
  lines.push(
    `${midRidge} gsave ${rgbCmd('#8C7E62')} fill grestore ${rgbCmd('#18221D')} 3 setlinewidth stroke`
  );

  // Terracotta middle hill
  const terraPath = `newpath 65 262 moveto ${quadToCubic(65, 262, 155, 232, 250, 268)} ${quadToCubic(250, 268, 345, 235, 438, 262)} 438 335 lineto 65 335 lineto closepath`;
  lines.push(
    `${terraPath} gsave ${rgbCmd('#C96D33')} fill grestore ${rgbCmd('#18221D')} 3.5 setlinewidth stroke`
  );

  // Distant forest silhouette
  const forestPath = polyPath([
    [65, 305],
    [82, 272],
    [95, 295],
    [112, 265],
    [128, 295],
    [145, 268],
    [162, 298],
    [180, 275],
    [198, 302],
    [215, 280],
    [232, 305],
    [250, 285],
    [268, 305],
    [285, 278],
    [302, 300],
    [320, 270],
    [338, 298],
    [355, 266],
    [372, 295],
    [390, 268],
    [408, 295],
    [425, 272],
    [438, 305],
    [438, 395],
    [65, 395],
  ]);
  lines.push(
    `${forestPath} gsave ${rgbCmd('#5A7757')} fill grestore ${rgbCmd('#18221D')} 2.5 setlinewidth stroke`
  );

  // Foreground pine trees (left & right)
  const pines: [[number, number][], string][] = [
    [
      [
        [95, 182],
        [68, 242],
        [84, 242],
        [62, 288],
        [80, 288],
        [58, 342],
        [132, 342],
        [110, 288],
        [128, 288],
        [106, 242],
        [122, 242],
      ],
      '#263B2B',
    ],
    [
      [
        [138, 218],
        [116, 268],
        [129, 268],
        [112, 312],
        [126, 312],
        [108, 358],
        [168, 358],
        [150, 312],
        [164, 312],
        [147, 268],
        [160, 268],
      ],
      '#35523B',
    ],
    [
      [
        [405, 182],
        [378, 242],
        [394, 242],
        [372, 288],
        [390, 288],
        [368, 342],
        [442, 342],
        [420, 288],
        [438, 288],
        [416, 242],
        [432, 242],
      ],
      '#263B2B',
    ],
    [
      [
        [362, 218],
        [340, 268],
        [353, 268],
        [336, 312],
        [350, 312],
        [332, 358],
        [392, 358],
        [374, 312],
        [388, 312],
        [371, 268],
        [384, 268],
      ],
      '#35523B',
    ],
  ];
  for (const [pts, color] of pines) {
    lines.push(
      `${polyPath(pts)} gsave ${rgbCmd(color)} fill grestore ${rgbCmd('#18221D')} 3 setlinewidth stroke`
    );
  }

  // Rocks & trail
  const rocks = polyPath([
    [65, 335],
    [135, 342],
    [185, 365],
    [315, 365],
    [365, 340],
    [438, 332],
    [438, 425],
    [65, 425],
  ]);
  lines.push(
    `${rocks} gsave ${rgbCmd('#8C7B60')} fill grestore ${rgbCmd('#18221D')} 3.5 setlinewidth stroke`
  );

  const trail = `newpath 125 368 moveto ${quadToCubic(125, 368, 250, 352, 375, 368)} 355 392 lineto 145 392 lineto closepath`;
  lines.push(
    `${trail} gsave ${rgbCmd('#D5C4A1')} fill grestore ${rgbCmd('#18221D')} 3 setlinewidth stroke`
  );

  // Native flora ellipses
  lines.push(ellipseCmd(118, 366, 7, 18, -35, '#6E8B58', '#18221D', 2.5));
  lines.push(ellipseCmd(134, 360, 6, 16, -10, '#6E8B58', '#18221D', 2.5));
  lines.push(ellipseCmd(148, 368, 6, 15, 20, '#6E8B58', '#18221D', 2.5));
  lines.push(ellipseCmd(368, 362, 6, 17, 15, '#6E8B58', '#18221D', 2.5));
  lines.push(ellipseCmd(384, 366, 6, 18, 35, '#6E8B58', '#18221D', 2.5));

  // End clipped inner circle
  lines.push('grestore');

  // Bottom ribbon folds & main banner
  const foldLeft = polyPath([
    [62, 402],
    [108, 392],
    [108, 448],
    [56, 458],
    [74, 428],
  ]);
  const foldRight = polyPath([
    [438, 402],
    [392, 392],
    [392, 448],
    [444, 458],
    [426, 428],
  ]);
  for (const fold of [foldLeft, foldRight]) {
    lines.push(
      `${fold} gsave ${rgbCmd('#D8C39E')} fill grestore ${rgbCmd('#18221D')} 4 setlinewidth stroke`
    );
  }

  const bannerMain = `newpath 96 386 moveto ${quadToCubic(96, 386, 250, 414, 404, 386)} 396 446 lineto ${quadToCubic(396, 446, 250, 474, 104, 446)} closepath`;
  lines.push(
    `${bannerMain} gsave ${rgbCmd('#F6ECD5')} fill grestore ${rgbCmd('#18221D')} 4 setlinewidth stroke`
  );

  // Decorative sprigs next to AMULEY
  lines.push(`newpath 136 422 4 0 360 arc closepath ${rgbCmd('#5A7757')} fill`);
  lines.push(ellipseCmd(130, 414, 3, 6, -30, '#5A7757'));
  lines.push(ellipseCmd(142, 414, 3, 6, 30, '#5A7757'));
  lines.push(`newpath 364 422 4 0 360 arc closepath ${rgbCmd('#5A7757')} fill`);
  lines.push(ellipseCmd(358, 414, 3, 6, -30, '#5A7757'));
  lines.push(ellipseCmd(370, 414, 3, 6, 30, '#5A7757'));

  // Outlined vector AMULEY wordmark (font-independent paths, centered at x=250)
  lines.push('gsave');
  lines.push(rgbCmd('#18221D'));
  const ty = 407;
  // Letter A (x=168..191) with eofill inner triangle cutout
  lines.push(
    `newpath ${168 + 11.5} ${ty} moveto ${168 + 23} ${ty + 32} lineto ${168 + 17} ${ty + 32} lineto ${168 + 14.8} ${ty + 25} lineto ${168 + 8.2} ${ty + 25} lineto ${168 + 6} ${ty + 32} lineto ${168} ${ty + 32} lineto closepath ${168 + 11.5} ${ty + 8.5} moveto ${168 + 9.3} ${ty + 19.5} lineto ${168 + 13.7} ${ty + 19.5} lineto closepath eofill`
  );
  // Letter M (x=197..223)
  lines.push(
    `${polyPath([
      [197, ty + 32],
      [197, ty],
      [203.5, ty],
      [210, ty + 17.5],
      [216.5, ty],
      [223, ty],
      [223, ty + 32],
      [217.5, ty + 32],
      [217.5, ty + 11.5],
      [212.2, ty + 25],
      [207.8, ty + 25],
      [202.5, ty + 11.5],
      [202.5, ty + 32],
    ])} fill`
  );
  // Letter U (x=229..251)
  lines.push(
    `newpath 229 ${ty} moveto 234.5 ${ty} lineto 234.5 ${ty + 20} lineto 234.5 ${ty + 25} 237 ${ty + 27} 240 ${ty + 27} curveto 243 ${ty + 27} 245.5 ${ty + 25} 245.5 ${ty + 20} curveto 245.5 ${ty} lineto 251 ${ty} lineto 251 ${ty + 20.5} lineto 251 ${ty + 28.5} 246.5 ${ty + 32.5} 240 ${ty + 32.5} curveto 233.5 ${ty + 32.5} 229 ${ty + 28.5} 229 ${ty + 20.5} curveto closepath fill`
  );
  // Letter L (x=257..276)
  lines.push(
    `${polyPath([
      [257, ty],
      [262.8, ty],
      [262.8, ty + 26.5],
      [276, ty + 26.5],
      [276, ty + 32],
      [257, ty + 32],
    ])} fill`
  );
  // Letter E (x=282..302)
  lines.push(
    `${polyPath([
      [282, ty],
      [301.5, ty],
      [301.5, ty + 5.5],
      [287.8, ty + 5.5],
      [287.8, ty + 13],
      [299.5, ty + 13],
      [299.5, ty + 18.5],
      [287.8, ty + 18.5],
      [287.8, ty + 26.5],
      [302, ty + 26.5],
      [302, ty + 32],
      [282, ty + 32],
    ])} fill`
  );
  // Letter Y (x=308..332)
  lines.push(
    `${polyPath([
      [308, ty],
      [314.5, ty],
      [320, ty + 13.5],
      [325.5, ty],
      [332, ty],
      [323, ty + 19.5],
      [323, ty + 32],
      [317, ty + 32],
      [317, ty + 19.5],
    ])} fill`
  );
  lines.push('grestore');

  lines.push('grestore');
  lines.push('showpage');
  lines.push('%%EOF');

  return lines.join('\n') + '\n';
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadAmuleySvg(): Promise<void> {
  const res = await fetch('/amuley-logo.svg', { cache: 'no-store' });
  const svgText = await res.text();
  triggerDownload(new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }), 'amuley-logo.svg');
}

export function downloadAmuleyEps(): void {
  const epsText = generateAmuleyEpsContent();
  triggerDownload(new Blob([epsText], { type: 'application/postscript' }), 'amuley-logo.eps');
}
