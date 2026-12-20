// Suggested map windows (WGS84, km), not survey control points or park boundaries.
const windows = {
  zhangjiajie: [29.342,110.435,8],
  wulingyuan_quartz_sandstone: [29.365,110.485,16],
  grand_canyon: [36.105,-112.095,32],
  guilin_lijiang: [24.915,110.52,16],
  yosemite_valley: [37.739,-119.593,16],
  huangshan: [30.14,118.167,8],
  zhangye_danxia: [38.97,100.07,16],
  iceland_fjord: [65.89,-23.39,64],
  ha_long_bay: [20.857,107.126,32],
  monument_valley: [36.984,-110.09,16],
  namib_sossusvlei: [-24.74,15.293,16],
  mount_fuji: [35.3606,138.7274,32],
  antelope_canyon: [36.862,-111.374,4],
  pamukkale_travertine: [37.918,29.117,4],
  yellowstone_caldera: [44.57,-110.56,96],
  huanglong_travertine: [32.742,103.831,8],
  machu_picchu_andenes: [-13.163,-72.545,4],
  giants_causeway: [55.2408,-6.5116,4],
  salar_de_uyuni: [-20.18,-67.58,128],
  geirangerfjord: [62.114,7.095,16],
  bryce_canyon_hoodoos: [37.619,-112.157,8],
  twelve_apostles_limestone: [-38.665,143.105,8]
};

export function scenicWindow(id){
  if(!Object.hasOwn(windows,id))return null;
  const [lat,lon,sizeKm]=windows[id];
  return {lat,lon,sizeKm};
}
