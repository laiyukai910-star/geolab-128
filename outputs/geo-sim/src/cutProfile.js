import { columnDepthEdgesM } from "./geoLithology.js";
import { SUBSURFACE_LITHOLOGY as rocks } from "./lithologyTable.js";
import { probeColumn } from "./continuousGrid.js";
import { localize } from "./localization.js";

const tones = ["#6a757e","#995537","#dc985b","#e9c680","#7b989b","#465a6e","#925f69","#aca0bc"];

export function cutColumns(model, config) {
  const v = model.subsurface;
  const depthModel = Number.isFinite(model.brushStamp) ? model : {...model, brushStamp:0};
  const count = v.gridN;
  const gx = config.cutIndex;
  return Array.from({length:count}, (_, row) => {
    const fraction = row / (count - 1);
    const p = probeColumn(model, gx, fraction * (model.n - 1), 0);
    const edges = columnDepthEdgesM(depthModel, p.column, {seaLevel:config.seaLevel});
    const beds = edges.slice(1).map((bottom,i) => {
      const voxel = p.column + i * v.columnCellCount;
      return {top:edges[i],bottom,code:v.lithologyCode?.[voxel] ?? 0,
        saturation:v.groundwaterSaturation?.[voxel],pressure:v.porePressureKpa?.[voxel]};
    });
    return {km:fraction * config.sizeKm, elevation:p.elevationM, water:p.waterTableM, beds};
  });
}

export function sectionCsv(columns, config) {
  const lines = ["grid_x,x_from_west_km,km_from_north,elevation_m,water_depth_m,layer,top_depth_m,bottom_depth_m,lithology,saturation,pore_pressure_kpa"];
  for (const c of columns) c.beds.forEach((b,i) => {
    const fields = [config.cutIndex,config.cutX + config.sizeKm/2,c.km,c.elevation,c.water,i+1,b.top,b.bottom,
      rocks[b.code]?.code ?? "VOID",b.saturation,b.pressure];
    lines.push(fields.map(value => typeof value === "number" && !Number.isFinite(value) ? "" : value).join(","));
  });
  return lines.join("\r\n");
}

let refresh;
globalThis.window?.addEventListener("geolab:localechange", () => refresh?.());

export function showCutProfile(model, config, params) {
  const root = globalThis.document?.getElementById("cutProfile");
  if (!root) return;
  refresh = null;
  root.hidden = params.worldView !== "section" || !model.subsurface?.layerCount || !(model.subsurface.gridN >= 2);
  const canvas = root.querySelector("canvas"), slider = root.querySelector("input");
  const button = root.querySelector("button");
  canvas.onpointermove = canvas.onpointerdown = slider.onchange = button.onclick = null;
  if (root.hidden) return;
  const columns = cutColumns(model,config);
  const {width:w,height:h} = canvas;
  const ctx = canvas.getContext("2d");
  // Looking west from the cut face: north lies on the right. Depth is measured from the local ground.
  const x = i => w * (1 - i / (columns.length - 1));
  const y = depth => h * depth / config.depthM;
  const half = w/(columns.length-1)/2;
  ctx.clearRect(0,0,w,h);
  columns.forEach((c,i) => {
    for (const b of c.beds) {
      ctx.fillStyle = tones[b.code] ?? tones[0];
      ctx.fillRect(x(i)-half, y(b.top), half*2+1, y(b.bottom-b.top)+0.5);
    }
  });
  ctx.beginPath();
  let link = false;
  columns.forEach((c,i) => {
    if (!Number.isFinite(c.water) || c.water < 0 || c.water > config.depthM) {link=false;return;}
    if (link) ctx.lineTo(x(i), y(c.water));
    else ctx.moveTo(x(i), y(c.water));
    link = true;
  });
  ctx.lineWidth=7; ctx.strokeStyle="#112e40";ctx.stroke();
  ctx.lineWidth=4; ctx.strokeStyle="#7cecff";ctx.stroke();
  ctx.font="bold 25px sans-serif";ctx.fillStyle="#ffffff";ctx.shadowColor="#111";ctx.shadowBlur=5;
  ctx.fillText("S",12,31);ctx.fillText("N",w-30,31);ctx.fillText(config.depthM+" m",12,h-10);
  const cursor = root.querySelector(".cutPlot i"), output = root.querySelector("output");
  let u=.5, v=.32;
  refresh = () => {
    const row = columns[Math.round((1-u)*(columns.length-1))];
    const bed = row.beds.find(b=>b.bottom>v*config.depthM) ?? row.beds.at(-1);
    const water = document.createElement("b");
    water.textContent = localize("地下水位埋深")+" "+(Number.isFinite(row.water)?row.water.toFixed(1)+" m":"N/A");
    output.replaceChildren("N + "+row.km.toFixed(2)+" km  ·  "+localize(rocks[bed.code]?.name ?? rocks[0].name)
      +"  "+bed.top.toFixed(1)+"–"+bed.bottom.toFixed(1)+" m  ·  ",water);
    root.querySelector("strong").textContent = localize("地下剖面")+"  ·  X "+(config.cutX+config.sizeKm/2).toFixed(2)+" km";
    slider.setAttribute("aria-label",localize("地下剖面"));
    cursor.style.left = (u*100)+"%";
  };
  canvas.onpointerdown = canvas.onpointermove = e => {
    const rect = canvas.getBoundingClientRect();
    u = Math.min(1,Math.max(0,(e.clientX-rect.left)/rect.width));
    v = Math.min(1,Math.max(0,(e.clientY-rect.top)/rect.height));
    refresh();
  };
  slider.value = params.sectionPosition;
  slider.onchange = () => {
    const input = document.getElementById("sectionPosition");
    input.value = slider.value;
    input.dispatchEvent(new Event("change",{bubbles:true}));
  };
  button.onclick = () => {
    const a = document.createElement("a");
    a.download = "section-x"+config.cutIndex+".csv";
    a.href = URL.createObjectURL(new Blob([sectionCsv(columns,config)],{type:"text/csv"}));
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  refresh();
}
