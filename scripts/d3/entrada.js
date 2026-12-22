/* As funções da d3 que o site usa. A biblioteca inteira tem o triplo do tamanho e atrasava os primeiros
   números em internet lenta. Para usar outra: acrescente aqui e rode, em scripts/d3, npm ci && npm run montar.
   testes/util.test.mjs avisa quando o site usa uma função que não está na lista. */
export { extent, group, max, min, minIndex, range, rollups, sum } from 'd3-array';
export { axisBottom, axisLeft } from 'd3-axis';
export { formatLocale, precisionFixed } from 'd3-format';
export { geoIdentity, geoPath } from 'd3-geo';
export { scaleBand, scaleLinear, scaleQuantile, scaleUtc } from 'd3-scale';
export { create, pointer, select } from 'd3-selection';
export { line } from 'd3-shape';
export { utcYear } from 'd3-time';
export { utcFormat } from 'd3-time-format';
