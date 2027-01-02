// Original scalable diagrams for КИТ, 2024, grade 1, question 1.
// Reference: dist/assets/kit/2024/1.pdf, page 1 (index 0), top-left question.
// Each 120×100 cell is rendered from the same geometry as the corresponding choice.
const fs = require('node:fs');
const path = require('node:path');
const out = path.join(__dirname, '../dist/assets/kit/2024');
const palette = {
  silver: ['#ffffff','#c9d6da','#8699a7'], ink: ['#597184','#384e5d','#152d3d'],
  glass: ['#75cee0','#3d94c3','#274d8d'], brass: ['#ffdf8e','#dda455','#945528'],
  paper: ['#fffaf0','#ffe5b0','#d7a161'], lens:['#587a94','#253958','#112636']
};
const defs = Object.entries(palette).map(([name, colors]) =>
  `<linearGradient id="${name}" x2="0.32" y2="1">${colors.map((c,i)=>`<stop offset="${i/2}" stop-color="${c}"/>`).join('')}</linearGradient>`).join('');
const repeat = (n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const display = `<rect x="14" y="10" width="92" height="62" rx="5" fill="url(#ink)"/>
  <rect x="19" y="15" width="82" height="49" rx="1" fill="url(#glass)"/>
  <path fill="#b4e6f8" opacity=".36" stroke="none" d="M19 15H79L41 64H19Z"/>
  <circle cx="97" cy="68" r="1.5" stroke="none" fill="#8fe3bb"/>`;
const figures = [
  // Monitor
  `<path d="M52 62H68L72 85H48Z"/><rect x="33" y="84" width="54" height="5" rx="2"/>${display}`,
  // Printer, input tray and printed page
  `<path d="M20 42L30 22H90L100 42" fill="url(#ink)"/>
    <path d="M35 38L38 10H84L87 38" fill="white"/>
    <rect x="12" y="32" width="96" height="44" rx="7"/>
    <path d="M12 48H108M23 40H43"/><circle cx="95" cy="40" r="3.6" fill="#70bc97"/>
    <rect x="27" y="55" width="66" height="16" rx="2" fill="url(#ink)"/>
    <path d="M33 62H87L94 89H26Z" fill="white"/><path d="M42 70H74M41 76H80M39 82H67" stroke="#7a959b"/>`,
  // Microscope
  `<path d="M47 41C24 70 49 87 68 87" fill="none" stroke-width="14"/>
    <path d="M47 41C24 70 49 87 68 87" fill="none" stroke="#a5b5c0" stroke-width="9"/>
    <path d="M31 92L35 84Q56 79 89 84L94 92Z"/><path d="M58 82L72 72L84 82Z"/>
    <g transform="rotate(-24 56 38)"><rect x="50" y="6" width="12" height="42" fill="url(#ink)"/>
    <rect x="47" y="4" width="18" height="6" rx="2" fill="url(#ink)"/><rect x="46" y="19" width="20" height="28" rx="3"/>
    <path d="M49 47H62V55H49Z" fill="url(#brass)"/></g>
    <circle cx="43" cy="44" r="9" fill="url(#ink)"/><circle cx="43" cy="44" r="4"/>
    <path d="M48 64L87 55L89 62L50 70Z" fill="url(#ink)"/>
    <ellipse cx="74" cy="74" rx="10" ry="5" transform="rotate(18 74 74)" fill="url(#glass)"/>`,
  // Mobile phone with physical keys
  `<g transform="rotate(-17 60 50)">
    <rect x="10" y="25" width="100" height="54" rx="9" fill="url(#ink)"/><rect x="11" y="22" width="98" height="51" rx="9"/>
    <rect x="56" y="27" width="41" height="41" rx="4" fill="#466958"/>
    <path d="M59 30H88L60 52Z" fill="#bfd2ae" opacity=".36" stroke="none"/>
    <path d="M103 43V53" stroke-width="3"/>
    ${repeat(12,i=>`<rect x="${17+8*(i%3)}" y="${31+9*Math.floor(i/3)}" width="5" height="6" rx="1.8" fill="#fff" stroke-width="1.2"/>`)}
    <rect x="41" y="30" width="10" height="7" rx="3" fill="#5abb8b"/><rect x="41" y="58" width="10" height="7" rx="3" fill="#c76a53"/>
    <rect x="41" y="41" width="10" height="13" rx="3"/></g>`,
  // Projector
  `<path d="M10 41L24 22H95L109 41V72H10Z"/>
    <rect x="10" y="40" width="99" height="34" rx="5"/>
    <path d="M18 74V79H30V74M87 74V79H100V74" fill="#233949"/>
    <path d="M20 51H45M20 57H45M20 63H45M37 30H46M53 30H56"/>
    <circle cx="80" cy="59" r="19" fill="url(#ink)"/><circle cx="80" cy="59" r="14" fill="url(#lens)" stroke="#aebec4"/>
    <circle cx="81" cy="60" r="7" fill="#e8974c"/><circle cx="75" cy="54" r="4" stroke="none" fill="white"/>`,
  // Wired mouse
  `<path d="M9 90C22 75 5 67 35 61" stroke-width="2.5" fill="none"/>
    <g transform="rotate(53 63 50)"><rect x="37" y="11" width="52" height="81" rx="25" fill="url(#ink)"/>
    <rect x="37" y="10" width="48" height="76" rx="23"/><path d="M61 10V41M38 46Q61 37 84 46"/>
    <rect x="57" y="24" width="8" height="15" rx="4" fill="url(#ink)"/></g>`,
  // Camcorder with hinged screen
  `<path d="M73 22L94 14H105V33H84Z" fill="url(#ink)"/>
    <rect x="20" y="20" width="77" height="48" rx="10"/><path d="M46 29H80M45 43H92"/>
    <path d="M22 24H33Q47 24 47 41T33 58H22Z"/><ellipse cx="23" cy="41" rx="13" ry="18" fill="url(#ink)"/>
    <ellipse cx="22" cy="41" rx="9" ry="13" fill="url(#lens)"/><ellipse cx="20" cy="36" rx="3" ry="4" stroke="none" fill="#b0d4ee"/>
    <circle cx="84" cy="35" r="3.7" fill="#cf5b4b"/><circle cx="72" cy="35" r="3" fill="#fff"/>
    <path d="M45 49L100 56V90L45 83Z"/><path d="M51 54L95 60V84L51 79Z" fill="url(#glass)"/>`,
  // Laptop
  `${display}<path d="M14 72H106L116 85V89H4V85Z"/><path d="M5 85H115M24 76H96M20 80H100"/><path d="M52 85H68" stroke-width="3"/>`,
  // Gramophone
  `<path d="M86 69Q104 39 75 37" stroke-width="9" fill="none"/><path d="M86 69Q104 39 75 37" stroke="#d99d51" stroke-width="5" fill="none"/>
    <path d="M45 8Q47 23 79 33V41Q55 42 43 63Z" fill="url(#brass)"/>
    <ellipse cx="42" cy="35" rx="24" ry="29" transform="rotate(21 42 35)" fill="url(#brass)"/>
    ${repeat(10,i=>`<path d="M49 37L${(42+20*Math.cos(i*.628)).toFixed(2)} ${(35+23*Math.sin(i*.628)).toFixed(2)}" stroke="#885228" stroke-width="1.2"/>`)}
    <ellipse cx="49" cy="37" rx="5" ry="8" fill="#613a2b"/>
    <rect x="32" y="68" width="62" height="21" rx="2" fill="#a26343"/><path d="M28 68H98M28 91H98" stroke-width="4"/>
    <ellipse cx="60" cy="67" rx="23" ry="4" fill="#263845"/><rect x="44" y="74" width="36" height="10" rx="2" fill="url(#brass)"/>
    <path d="M94 78H105V88H113" fill="none" stroke-width="3"/>`,
  // Bicycle
  `${[26,94].map(x=>`<g transform="translate(${x} 63)">
       <circle r="22" stroke-width="5" fill="none"/>
       ${repeat(8,i=>`<path d="M0-19V19" stroke="#97a7ad" stroke-width="1" transform="rotate(${i*22.5})"/>`)}
       <circle r="3"/></g>`).join('')}
    <path d="M26 63L48 34L60 65L26 63M48 34L83 29L60 65M84 29L94 63" stroke="#28824e" fill="none" stroke-width="4.5"/>
    <path d="M48 34L44 23M36 22H52M84 29L80 17L90 14" fill="none" stroke-width="4"/>
    <circle cx="60" cy="65" r="7"/><path d="M57 56L64 79H70M50 53H56" stroke-width="3" fill="none"/>`
];
function render(index,x,y) {
  return `<g transform="translate(${x} ${y})" stroke="#203e4d" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" fill="url(#silver)">
    <ellipse cx="60" cy="91" rx="44" ry="4" fill="#dbe4e6" stroke="none"/>${figures[index]}</g>`;
}
function write(suffix, w, h, shapes) {
  const markup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
  <defs>${defs}</defs>
  ${shapes}
</svg>
`;
  const target = path.join(out, '1-01' + suffix + '.svg');
  if (process.argv.includes('--check')) require('node:assert/strict').equal(fs.readFileSync(target, 'utf8'), markup);
  else fs.writeFileSync(target,markup);
}
write('',360,300,`<rect x="1.5" y="1.5" width="357" height="297" stroke="#486466" fill="#fff" rx="5" stroke-width="2.5"/>
  <path d="M120 2V298M240 2V298M2 100H358M2 200H358" stroke="#779392" stroke-width="2"/>`+
  repeat(9,i=>render(i,i%3*120,Math.floor(i/3)*100)));
[2,3,9,6].forEach((k,i)=>write('-'+'abcd'[i],120,100,render(k,0,0)));
