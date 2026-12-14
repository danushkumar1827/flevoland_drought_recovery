// =====================================================================
// Drought impact and recovery on European cropland - STEP 2
// ERA5-Land monthly climate for the same area: precipitation, temperature,
// potential evaporation and a simple water balance (P - PET),
// 2017-2020 compared with a 2003-2017 monthly baseline.
// =====================================================================

// ---------- 1. Area of interest (same as step 1) ----------
var provinces = ee.FeatureCollection('FAO/GAUL/2015/level1')
  .filter(ee.Filter.eq('ADM0_NAME', 'Netherlands'));
var PROVINCE = 'Flevoland';
var aoi = provinces.filter(ee.Filter.eq('ADM1_NAME', PROVINCE)).geometry();
print('AOI area (km2):', aoi.area(1).divide(1e6));
Map.centerObject(aoi, 9);
Map.addLayer(ee.Image().paint(aoi, 0, 2), {palette: ['black']}, PROVINCE);

// ---------- 2. Settings ----------
var BASE_START  = '2003-01-01';     // baseline 2003-2017 (same as NDVI)
var BASE_END    = '2018-01-01';
var STUDY_START = '2017-01-01';     // study period 2017-2020
var STUDY_END   = '2021-01-01';
var SCALE = 11132;                  // ERA5-Land grid, about 0.1 degree

// ---------- 3. ERA5-Land monthly variables in useful units ----------
// Notes: precipitation and evaporation come in metres of water.
// ECMWF stores evaporation as negative numbers (upward flux), so .abs() is used.
var era = ee.ImageCollection('ECMWF/ERA5_LAND/MONTHLY_AGGR')
  .filterDate(BASE_START, STUDY_END)
  .map(function (img) {
    var p   = img.select('total_precipitation_sum').multiply(1000).rename('P_mm');
    var pet = img.select('potential_evaporation_sum').multiply(1000).abs().rename('PET_mm');
    var t   = img.select('temperature_2m').subtract(273.15).rename('T_C');
    var wb  = p.subtract(pet).rename('WB_mm');          // climatic water balance
    var d   = ee.Date(img.get('system:time_start'));
    return ee.Image.cat([p, pet, t, wb])
      .set('system:time_start', d.millis())
      .set('month', d.get('month'));
  });

// ---------- 4. Monthly baseline (mean and SD for each calendar month) ----------
var baseline = era.filterDate(BASE_START, BASE_END);
var climatology = ee.ImageCollection.fromImages(ee.List.sequence(1, 12).map(function (m) {
  return baseline.filter(ee.Filter.eq('month', m))
    .reduce(ee.Reducer.mean().combine({reducer2: ee.Reducer.stdDev(), sharedInputs: true}))
    .set('month', m);       // bands like P_mm_mean, P_mm_stdDev, WB_mm_mean, ...
}));

// ---------- 5. Monthly anomalies 2017-2020 ----------
var study = era.filterDate(STUDY_START, STUDY_END);

var anomalies = study.map(function (img) {
  var c = ee.Image(climatology.filter(ee.Filter.eq('month', img.get('month'))).first());
  var pZ   = img.select('P_mm').subtract(c.select('P_mm_mean'))
               .divide(c.select('P_mm_stdDev')).rename('P_z');
  var tAn  = img.select('T_C').subtract(c.select('T_C_mean')).rename('T_anom_C');
  var wbAn = img.select('WB_mm').subtract(c.select('WB_mm_mean')).rename('WB_anom_mm');
  var wbZ  = wbAn.divide(c.select('WB_mm_stdDev')).rename('WB_z');
  return img
    .addBands(c.select(['P_mm_mean', 'PET_mm_mean', 'T_C_mean', 'WB_mm_mean']))
    .addBands([pZ, tAn, wbAn, wbZ])
    .copyProperties(img, ['system:time_start', 'month']);
});

// ---------- 6. Area-mean time series ----------
var series = anomalies.map(function (img) {
  var stats = img.reduceRegion({
    reducer: ee.Reducer.mean(),
    geometry: aoi,
    scale: SCALE,
    maxPixels: 1e9
  });
  var d = ee.Date(img.get('system:time_start'));
  return ee.Feature(null, stats)
    .set('date', d.format('YYYY-MM'))
    .set('system:time_start', d.millis());
});

var COLUMNS = ['date',
               'P_mm', 'P_mm_mean', 'P_z',
               'PET_mm', 'PET_mm_mean',
               'T_C', 'T_C_mean', 'T_anom_C',
               'WB_mm', 'WB_mm_mean', 'WB_anom_mm', 'WB_z'];

Export.table.toDrive({
  collection: series,
  description: 'ERA5Land_climate_' + PROVINCE + '_2017_2020',
  fileFormat: 'CSV',
  selectors: COLUMNS
});

// ---------- 7. Quick charts (light: ERA5-Land is coarse) ----------
print(ui.Chart.feature.byFeature(series, 'system:time_start', ['WB_anom_mm'])
  .setChartType('ColumnChart')
  .setOptions({
    title: 'Water balance anomaly (P - PET vs 2003-2017), ' + PROVINCE,
    vAxis: {title: 'mm per month'},
    hAxis: {title: 'Month', format: 'MMM yyyy'},
    colors: ['#2166ac'],
    legend: {position: 'none'}
  }));

print(ui.Chart.feature.byFeature(series, 'system:time_start', ['T_C', 'T_C_mean'])
  .setChartType('LineChart')
  .setOptions({
    title: 'Monthly mean temperature vs 2003-2017 normal, ' + PROVINCE,
    vAxis: {title: 'degrees C'},
    hAxis: {title: 'Month', format: 'MMM yyyy'},
    series: {0: {color: '#b2182b'}, 1: {color: '#999999', lineDashStyle: [4, 4]}}
  }));

// ---------- 8. Checks ----------
print('Baseline months:', baseline.size(), '(expected 180)');
print('Study months:', study.size(), '(expected 48)');