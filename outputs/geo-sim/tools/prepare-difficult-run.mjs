import { readFileSync,writeFileSync,mkdirSync } from "node:fs";
import { createHash } from "node:crypto";

// Run from outputs/geo-sim. Preserve the upstream bytes when downloading with curl --compressed.
const urls = {
  weather: "https://www.ncei.noaa.gov/access/services/data/v1?dataset=daily-summaries&stations=USW00093738&startDate=2017-01-01&endDate=2019-12-31&dataTypes=PRCP,TMIN,TMAX&format=json&units=metric&includeStationName=true&includeAttributes=true",
  discharge: "https://waterservices.usgs.gov/nwis/dv/?format=json&sites=01646000&startDT=2017-01-01&endDT=2019-12-31&parameterCd=00060&statCd=00003"
};
const files = process.argv.slice(2);
if (files.length!==2) throw new Error("Supply the NOAA and USGS JSON files in this order: "+JSON.stringify(urls));
const hashes = {};
function load(path,key) {
  const raw=readFileSync(path);
  hashes[key]=createHash("sha256").update(raw).digest("hex");
  return JSON.parse(raw.toString("utf8").replace(/^\uFEFF/,""));
}
const met=load(files[0],"weather");
const series=load(files[1],"discharge").value.timeSeries[0];
if(series.sourceInfo.siteCode[0].value!=="01646000" || series.variable.variableCode[0].value!=="00060"
  || series.variable.unit.unitCode!=="ft3/s") throw new Error("Unexpected gauge/quantity/units");
const flows=new Map(series.values[0].value.map(r=>[r.dateTime.slice(0,10),r]));
const rows=met.map((r,i)=>{
  const day=new Date(Date.UTC(2017,0,i+1)).toISOString().slice(0,10);
  if (r.STATION!=="USW00093738" || r.DATE!==day) throw new Error("Unexpected station/date "+day);
  const value=k=>r[k]?.trim() && !r[k+"_ATTRIBUTES"]?.split(",")[1] && Number.isFinite(+r[k]) ? +r[k] : null;
  const flow=flows.get(day);
  const ok=flow?.qualifiers.includes("A") && flow.value?.trim() && Number(flow.value)>=0;
  return [day,value("PRCP"),value("TMIN"),value("TMAX"),ok?Number(flow.value):null,
    flow?.qualifiers.join(",")??"",r.PRCP_ATTRIBUTES?.startsWith("T,")||false];
});
if (rows.length!==1095 || flows.size!==1095) throw new Error("Expected 2017-2019 daily observations");
const metadata={urls,sha256:hashes,site:"01646000",name:"Difficult Run near Great Falls, VA",
  areaSqMi:57.8,areaSource:"https://waterdata.usgs.gov/monitoring-location/USGS-01646000/statistics/",
  station:"USW00093738",weatherName:met[0].NAME,validationStart:"2019-01-01",
  columns:["date","precipitationMm","minC","maxC","dailyMeanCfs","qualifiers","tracePrecipitation"]};
mkdirSync(new URL("../examples/",import.meta.url),{recursive:true});
writeFileSync(new URL("../examples/difficult-run.json",import.meta.url),
  '{"metadata":'+JSON.stringify(metadata,null,2)+',"rows":[\n'+rows.map(r=>JSON.stringify(r)).join(",\n")+'\n]}\n');
