// Gera a seção de avaliações (copiada do site no ar) e baixa as fotos dos clientes.
// uso: node tools/reviews.mjs <pasta-app>
import fs from 'node:fs/promises';
import path from 'node:path';

const APP = path.resolve(process.argv[2]);
const IMG_DIR = path.join(APP, 'public', 'images', 'reviews');
const CONV = 'https://bk-reviews.b-cdn.net/imageConversion/';
const STORE = 'https://bk-reviews.b-cdn.net/stores/ny8qwz-en.myshopify.com/15451865022526/';

// [nome, cor, texto, imgPrincipal, img2, img3, "+N" na 3ª foto, texto cortado, 2ª foto com play]
const R = [
  ['Bruna Zanette', '152, 92, 146', 'Estou apaixonada pela árvore de natal, minha loja vai ficar muito linda com essa árvore 🥰😍', 'c:6fd32713-27ed-4b00-9fc2-e0abd5f578d4', 's:42420c03-98e9-462c-8570-847aaf32ded1'],
  ['Adão Monteiro', '76, 175, 80', 'Maravilhosa e fácil de montar, custo benefício ótimo, amamos!', 'c:6aa0f356-c63f-4e0d-851e-773879cc479c', 's:13b00985-42a4-4315-abb0-a0366a07c19c', 's:eea430fa-3333-4e92-8e93-c53b44724175', '+2'],
  ['Zara Botelho', '255, 45, 85', 'Linda , mas só vou enfeitar mesmo em dezembro', 'c:eb4c4712-9129-42fb-89e6-830a0012117c', 's:65140fad-3f5d-4849-bedd-0f77121c7818', 's:90351056-76fb-4d20-a71e-2c119f099c0c'],
  ['Adely Novaes', '94, 205, 98', 'A árvore é bonita , do jeito q esta no anúncio, so não sei se ainda gostei kkkk, pelo fato q ela é bem diferente, no mais tudo veio certinho , comprei na madrugada do dia 31/10 e chegou no dia 2/10 foi mtoooo rápido, tava marcada pra chegar dia 6/10. Enfim , so coloquei ela pra testar , ainda não enfeitei ela e nem a casa , quando eu enfeitar ela ,coloco mais fotos .', 'c:d340705a-08a0-4aaa-a249-a0839a812099', 's:89187f3b-6f49-45d7-be71-71cedb6d4ea6', null, null, true],
  ['Oscar Fernandes', '111, 111, 111', 'Maravilhosa. ...amei. Totalmente diferente. Moderna. Recomendo. Podem comprar.', 'c:fb2db58a-0c53-476d-a224-f9169f199806'],
  ['Deborah Quaresma', '152, 92, 146', 'Aparentemente tá td ok,vou armar só em dezembro, espero ter vindo td certo', 'c:689ee185-db6a-4cf3-97e9-532c52ff0057', 's:3b21f014-b0ee-4ce2-8831-25e92130b988', 's:a4f00f0c-7597-4c82-ab0b-dab91f4d6f9b', '+1'],
  ['Pipo Fogaça', '76, 175, 80', 'Acabou de chegar não abri ainda mas com certeza vou amar não demorou nada pra chegar chegou hj e hj mesmo me entregaram parabéns ao entregador pela eficiência 👏😍😍😁 logo logo montarem a minha árvore 😁', 'c:427c9caf-f3ce-41ce-b519-babc7017bd63', 's:8fb3792c-84aa-4099-8ff5-794aefb05875', 's:688eb7c1-3b3d-4c0d-91c7-d904f94748f7', null, true],
  ['Otavio Barbosa', '46, 162, 219', 'Chegou bem embalado, vou montar quando tiver em casa e depois posto outra foto pra ver como ficou. Lindaaaaa de mais.', 'c:ec1b79cc-779a-4ff8-b1f1-2495f6b8b286', 's:01135856-9829-4496-a273-93d80b1060e6'],
  ['Nando Padilha', '255, 187, 3', 'Entrega Pontual, chegou bem antes do prazo final, qualidade do produto incrível, amei', 'c:eb08014a-cd07-4aba-a4b1-909326c1bf15', 'c:192b5cb9-2c50-4721-acc0-b8af28c46512', 's:0f138d1a-c741-4576-beb3-c709c7214231', null, false, true],
  ['Jubal Crespo', '111, 111, 111', 'Eu amei muito linda , fácil de montar e elegante também fica muito linda!!', 'c:44fe51bf-db8c-425b-b9ec-7ab0c90f1fcd', 's:fb69299a-4c75-48e0-badb-8eab8e353cb8', 's:08e6a567-3fe1-47d8-9867-0bb1bc3cc52f', '+1'],
  ['Rachel Gouveia', '46, 162, 219', 'Muito bonita gostamos da altura e também da espessura bem legal ainda não enfeitamos só montamos pra ver mesmo se está tudo certo com o produto.', 'c:24d31f02-470e-4cc9-9161-0c91dbe9c43e', 's:7c12fb21-67c4-480d-8b62-165d30ca44c3'],
  ['Dorival Gonzaga', '94, 205, 98', 'Chegou bem embalado aparentemente com todos os itens e enfeites do anúncio parabéns ao vendedor.', 'c:fa19f717-4b71-4740-a613-a1581c8b02e0', 's:0486145f-f716-4192-89db-c746f0ed6c0c', 's:5b8005be-8336-465c-9e9a-cf628600b483', '+1'],
];

const STAR = '<svg class="bk-fill-secondary" viewBox="0 0 28 28" xmlns="http://www.w3.org/2000/svg" style="height: calc(var(--bk-star-medium) * var(--bk-star-size)); width: calc(var(--bk-star-medium) * var(--bk-star-size)); cursor: default;"><path d="M12.701 3.908c.532-1.078 2.069-1.078 2.6 0l2.692 5.452l6.017.875c1.19.173 1.664 1.634.804 2.473l-4.355 4.244l1.028 5.993c.204 1.185-1.04 2.088-2.103 1.529l-5.382-2.83l-5.382 2.83c-1.064.559-2.307-.344-2.104-1.529l1.028-5.993l-4.355-4.244c-.86-.839-.385-2.3.804-2.473l6.017-.875z"></path></svg>';
const STAR_BIG = STAR.replace('--bk-star-medium', '--bk-star-large');
const STAR_SM = STAR.replace('class="bk-fill-secondary"', 'class="bk-fill-secondary bk-stroke-secondary"').replace(' cursor: default;', '');
const PLAY = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-play tw-ml-1 tw-h-6 tw-w-6" aria-hidden="true"><path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"></path></svg>';
const CHECK = '<svg class="tw-w-4 tw-h-4 undefined tw-bg-gradient-to-b tw-to-gray-900 tw-from-gray-400 tw-bg-clip-text" fill="#66c345" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path clip-rule="evenodd" d="M8.603 3.799A4.49 4.49 0 0112 2.25c1.357 0 2.573.6 3.397 1.549a4.49 4.49 0 013.498 1.307 4.491 4.491 0 011.307 3.497A4.49 4.49 0 0121.75 12a4.49 4.49 0 01-1.549 3.397 4.491 4.491 0 01-1.307 3.497 4.491 4.491 0 01-3.497 1.307A4.49 4.49 0 0112 21.75a4.49 4.49 0 01-3.397-1.549 4.49 4.49 0 01-3.498-1.306 4.491 4.491 0 01-1.307-3.498A4.49 4.49 0 012.25 12c0-1.357.6-2.573 1.549-3.397a4.49 4.49 0 011.307-3.497 4.49 4.49 0 013.497-1.307zm7.007 6.387a.75.75 0 10-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 00-1.06 1.06l2.25 2.25a.75.75 0 001.14-.094l3.75-5.25z" fill-rule="evenodd"></path></svg>';

const VIDEOS = JSON.parse(await fs.readFile(new URL('./videos.json', import.meta.url), 'utf8'));
const vid = (k) => (k && VIDEOS[k.slice(2)] ? ' data-video="/videos/' + k.slice(2) + '.mp4"' : '');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const url = (k) => k[0] === 'c' ? CONV + k.slice(2) + '.jpg' : STORE + k.slice(2) + '.jpg';
const loc = (k) => '/images/reviews/' + k.slice(2) + '.jpg';
const IMG = 'tw-h-full tw-w-full';
const FX = 'tw-object-cover [transition:_all_100ms_linear]';
const RAD = 'style="border-top-right-radius: var(--bk-border-radius);"';
const playOverlay = `<span class="tw-pointer-events-none tw-absolute tw-inset-0 tw-flex tw-items-center tw-justify-center"><span class="tw-flex tw-items-center tw-justify-center tw-rounded-full tw-bg-black/55 tw-text-white tw-h-14 tw-w-14">${PLAY}</span></span>`;

function card([name, rgb, text, i1, i2, i3, plus, cut, play2]) {
  const n = [i1, i2, i3].filter(Boolean).length;
  let media;
  const badge = `<div class="tw-bg-[#fffe] tw-absolute tw-left-4 tw-bottom-4 tw-pl-[2px] tw-pr-4 tw-py-[2px] tw-flex tw-items-center" style="border-radius: var(--bk-border-radius);"><span class="tw-inline-flex tw-items-center tw-justify-center tw-rounded-full tw-w-[32px] tw-h-[32px] tw-text-lg tw-text-white" style="background-color: rgb(${rgb});">${name[0]}</span><span class="tw-font-bold bk-text-primary tw-ml-2">${esc(name)}</span></div>`;
  const mainBtn = (border) => `<button${vid(i1)} class="tw-relative tw-block tw-overflow-hidden tw-h-full tw-w-full tw-h-full tw-max-h-[400px] tw-overflow-hidden tw-rounded-none tw-w-full" style="border-top-left-radius: var(--bk-border-radius); border-top-right-radius: ${n === 1 ? 'var(--bk-border-radius)' : '0px'};"><img alt="" class="${IMG} ${border}${FX}" src="${loc(i1)}">${playOverlay}</button>`;
  if (n === 1) media = `<div class="tw-relative ">${mainBtn('')}${badge}</div>`;
  else if (n === 2) media = `<div class="tw-relative tw-grid tw-grid-cols-2">${mainBtn('tw-border-r-[1px] ')}<button class=""><img alt="Foto 2" class="${IMG} tw-border-l-[1px] ${FX}" src="${loc(i2)}" ${RAD}></button>${badge}</div>`;
  else {
    const second = play2
      ? `<button${vid(i2)} class="tw-relative tw-block tw-overflow-hidden tw-h-full tw-w-full " ${RAD}><img alt="" class="${IMG} tw-border-b-[1px] ${FX}" src="${loc(i2)}">${playOverlay}</button>`
      : `<button class=""><img alt="Foto 2" class="${IMG} tw-border-b-[1px] ${FX}" src="${loc(i2)}" ${RAD}></button>`;
    const more = plus ? `<span class="tw-flex tw-items-center tw-justify-center tw-absolute tw-left-0 tw-bg-[rgba(0,0,0,.4)] tw-h-full tw-w-full tw-items-center tw-text-xl tw-text-white">${plus}</span>` : '';
    media = `<div class="tw-relative tw-grid tw-grid-cols-2">${mainBtn('tw-border-r-[1px] ')}<div class="tw-border-l-[1px] tw-grid tw-grid-rows-2 tw-max-h-[400px]">${second}<button class="tw-relative">${more}<img alt="Foto 3" class="${IMG} tw-border-t-[1px] ${FX}" src="${loc(i3)}"></button></div>${badge}</div>`;
  }
  const stars = STAR.repeat(5);
  const more = cut ? '<button class="tw-mt-2 tw-text-black/50 tw-text-md tw-line">[...]</button>' : '';
  return `<div><div class="bk-bg-tertiary tw-break-inside-avoid [box-shadow:_rgba(0,0,0,0.15)_0px_12px_28px_0px,rgba(0,0,0,0.05)_0px_2px_4px_0px,rgba(255,255,255,0.01)_0px_0px_0px_1px_inset;]" style="border-radius: var(--bk-border-radius);">${media}<div class="tw-flex tw-flex-col tw-p-4 tw-pb-6"><div class="tw-text-lg tw-text-left tw-text-gray-800 tw-font-semibold"><div class="tw-flex tw-gap-1 tw-items-center"><div class="tw-text-lg tw-flex">${stars}</div>${CHECK}</div></div><div><p class="tw-mt-2 tw-text-md bk-text-primary tw-opacity-70 tw-line-clamp-4">${esc(text)}</p>${more}</div></div></div></div>`;
}

const bars = [['5', '99.1453', '116'], ['4', '0.854701', '1'], ['3', '0', '0'], ['2', '0', '0'], ['1', '0', '0']].map(([n, w, c]) =>
  `<div class="tw-flex tw-gap-3 tw-items-center tw-justify-center"><span class="tw-flex tw-gap-3 tw-items-center tw-justify-center tw-min-w-[50px]"><p class="tw-text-xl tw-text-transparent tw-bg-clip-text bk-bg-secondary">${STAR_SM} </p> <p class="bk-text-primary tw-opacity-70 tw-text-lg tw-min-w-[15px]">${n}</p></span><div class="tw-w-full tw-relative"><span class="tw-h-[10px] tw-translate-y-[-25%] bk-bg-secondary tw-shadow-sm tw-absolute tw-left-0 tw-z-[2]" style="border-radius: var(--bk-border-radius); width: ${w}%;"></span><span class="tw-min-w-full tw-translate-y-[-25%] tw-h-[10px] bk-bg-primaryText tw-opacity-10 tw-absolute tw-left-0" style="border-radius: var(--bk-border-radius);"></span></div><div class="tw-flex tw-justify-center tw-border-2 bk-border-primaryText tw-w-[70px]"><p class="tw-font-normal tw-text-lg bk-text-primary tw-opacity-70 tw-text-left">${c}</p></div></div>`).join('');

const col = (arr) => `<div class="tw-flex tw-flex-col tw-gap-5" style="min-width: 50%;">${arr.map(card).join('')}</div>`;
const opts = ['1 Estrela', '2 Estrela', '3 Estrela', '4 Estrela', '5 Estrela', 'Todas', 'Com imagens', 'Sem imagens'].map((o) => `<option class="tw-text-custom">${o}</option>`).join('');

const section = `<div class="bk-reviews sol" id="auto-bk-review-section" style="height: fit-content; width: 100%; max-width: 100vw;"><div class="tw-text-custom bk-theme-bg-color" id="bk-reviews-section"><div class="tw-py-[60px] !tw-px-3 tw-max-w-[1400px] tw-mx-auto tw-h-full tw-w-full tw-px-9 tw-relative"><div class="tw-w-full tw-flex tw-flex-col tw-items-center sm:tw-items-stretch md:tw-gap-12"><div class="tw-flex tw-flex-col tw-w-full tw-justify-between sm:tw-flex-row sm:tw-items-start tw-gap-8 tw-items-center tw-mb-10"><div class="tw-flex tw-gap-4 md:tw-gap-8 tw-w-full md:tw-flex-row tw-flex-col tw-items-center tw-justify-start"><div class="tw-flex tw-items-center tw-flex-col tw-justify-center tw-items-between tw-text-center tw-gap-2"><div class="tw-flex tw-flex-col tw-items-center"><span class="tw-font-semibold tw-text-7xl bk-text-primary tw-leading-none">5</span><div class="tw-text-3xl tw-flex">${STAR_BIG.repeat(5)}</div><div class="tw-text-xl bk-text-primary tw-opacity-70">117 avaliações</div></div><button class="bk-bg-secondary tw-text-lg bk-text-tertiary hover:tw-opacity-90 tw-whitespace-nowrap tw-py-3 tw-px-6 tw-mt-2" style="border-radius: var(--bk-border-radius, 16px);">Escrever uma avaliação</button></div><div class="tw-gap-1 tw-flex tw-flex-col tw-justify-between tw-min-h-full tw-w-full tw-max-w-[500px] sm:tw-ml-16">${bars}</div></div><div class="tw-w-full bk-bg-primaryText-10 bk-text-primary sm:tw-w-min tw-self-end tw-px-6" style="border-radius: var(--bk-border-radius, 16px);"><select class="tw-bg-transparent bk-text-primary tw-opacity-70 tw-outline-none tw-py-3 tw-px-3 tw-w-full sm:tw-w-min tw-h-fit" style="border-radius: var(--bk-border-radius, 16px);">${opts}</select></div></div><div class="tw-w-full tw-flex tw-flex-col tw-items-center"><div class="tw-grid tw-grid-flow-col tw-gap-2 md:tw-gap-4 tw-w-full" style="grid-template-columns: repeat(2, 1fr);">${col(R.slice(0, 6))}${col(R.slice(6))}</div><div class="tw-mt-8 tw-flex tw-justify-center"><button class="tw-text-xl hover:tw-cursor-pointer hover:tw-bg-black hover:tw-text-white tw-duration-100 tw-font-medium tw-border tw-border-black hover:tw-border-gray-400 tw-transition-all tw-py-2 tw-px-6" style="border-radius: var(--bk-border-radius);">Carregar mais</button></div></div></div></div></div></div>`;

const stars = `<div id="bk-star-section" class="bk-reviews" style="max-width: 100vw;"><div class="tw-my-[1rem] tw-text-custom tw-w-full"><a class="tw-leading-[1]" href="#bk-reviews-section"><div class="tw-flex tw-gap-2 bk-text-primary tw-text-md tw-items-center tw-justify-center" style="justify-content: flex-start;"><div class="tw-flex tw-gap-1 tw-items-center"><div class="tw-mb-[2px] tw-flex">${STAR.repeat(5)}</div><p class="tw-text-custom">5</p></div><p class="tw-text-custom">(117 Avaliações)</p></div></a></div></div>`;

await fs.writeFile(path.join(APP, 'reviews-section.html'), section);
await fs.writeFile(path.join(APP, 'reviews-stars.html'), stars);

// baixa as fotos
await fs.mkdir(IMG_DIR, { recursive: true });
const keys = [...new Set(R.flatMap((r) => [r[3], r[4], r[5]]).filter(Boolean))];
let ok = 0;
for (const k of keys) {
  const f = path.join(IMG_DIR, k.slice(2) + '.jpg');
  try { await fs.access(f); ok++; continue; } catch {}
  const r = await fetch(url(k)).catch(() => null);
  if (!r || !r.ok) { console.log('FALHOU', url(k), r && r.status); continue; }
  await fs.writeFile(f, Buffer.from(await r.arrayBuffer())); ok++;
}
console.log('fotos', ok, '/', keys.length);

const VID_DIR = path.join(APP, 'public', 'videos');
await fs.mkdir(VID_DIR, { recursive: true });
let vok = 0;
for (const [id, u] of Object.entries(VIDEOS)) {
  const f = path.join(VID_DIR, id + '.mp4');
  try { await fs.access(f); vok++; continue; } catch {}
  const r = await fetch(u).catch(() => null);
  if (!r || !r.ok) { console.log('VIDEO FALHOU', id, r && r.status); continue; }
  await fs.writeFile(f, Buffer.from(await r.arrayBuffer())); vok++;
}
console.log('videos', vok, '/', Object.keys(VIDEOS).length);
