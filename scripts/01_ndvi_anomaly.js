// =====================================================================
// Drought impact and recovery on European cropland - STEP 1 (v3)
// MODIS NDVI anomalies (z-scores) 2017-2020 against a 2003-2017 baseline,
// on arable land (CORINE 2018).
// =====================================================================

// ---------- 1. Area of interest ----------
var provinces = ee.FeatureCollection('FAO/GAUL/2015/level1')
  .filter(ee.Filter.eq('ADM0_NAME', 'Netherlands'));
print('Province names:', provinces.aggregate_array('ADM1_NAME'));

var PROVINCE = 'Flevoland';
var aoi = provinces.filter(ee.Filter.eq('ADM1_NAME', PROVINCE)).geometry();
print('AOI area (km2):', aoi.area(1).divide(1e6));

Map.centerObject(aoi, 9);
Map.addLayer(ee.Image().paint(aoi, 0, 2), {palette: ['black']}, PROVINCE);

// ---------- 2. Settings ----------
var BASE_START  = '2003-01-01';     // baseline ("normal") period
var BASE_END    = '2018-01-01';     // end is exclusive -> baseline 2003-2017
var STUDY_START = '2017-01-01';
var STUDY_END   = '2021-01-01';     // study period 2017-2020
var CRS   = 'EPSG:3035';            // ETRS89 / LAEA Europe (equal-area)
var SCALE = 100;                    // CORINE resolution; MODIS values are sampled onto it
var SHOW_CHART = false;             // set to true only if the area is small

// ---------- 3. MODIS NDVI with quality mask ----------
var modis = ee.ImageCollection('MODIS/061/MOD13Q1')
  .filterBounds(aoi)
  .filterDate(BASE_START, STUDY_END)
  .map(function (img) {
    var qa   = img.select('SummaryQA');         // 0 = good, 1 = marginal
    var ndvi = img.select('NDVI').multiply(0.0001)
                 .updateMask(qa.lte(1))
                 .rename('NDVI');
    var start = ee.Date(img.get('system:time_start'));
    return ndvi
      .set('system:time_start', start.millis())
      .set('doy', start.getRelative('day', 'year').add(1));  // composite day-of-year
  });

// ---------- 4. Arable mask from CORINE 2018 ----------
var corine = ee.Image('COPERNICUS/CORINE/V20/100m/2018').select('landcover');
var arable = corine.gte(211).and(corine.lte(213));  // 211-213: arable land classes

// ---------- 5. Baseline: mean and SD per 16-day period, computed once ----------
var baseline = modis.filterDate(BASE_START, BASE_END);
var study    = modis.filterDate(STUDY_START, STUDY_END);

var doys = ee.List(baseline.aggregate_array('doy')).distinct();
var climatology = ee.ImageCollection.fromImages(doys.map(function (d) {
  return baseline.filter(ee.Filter.eq('doy', d))
    .reduce(ee.Reducer.mean().combine({reducer2: ee.Reducer.stdDev(), sharedInputs: true}))
    .set('doy', d);                               // bands: NDVI_mean, NDVI_stdDev
}));

// ---------- 6. Anomalies 2017-2020 ----------
var anomalies = study.map(function (img) {
  var clim = ee.Image(climatology.filter(ee.Filter.eq('doy', img.get('doy'))).first());
  var mean = clim.select('NDVI_mean');
  var sd   = clim.select('NDVI_stdDev');
  var z    = img.subtract(mean).divide(sd).rename('NDVI_z');
  return z
    .addBands(img)                                // observed NDVI
    .addBands(mean.rename('NDVI_baseline_mean'))
    .updateMask(arable)
    .copyProperties(img, ['system:time_start', 'doy']);
});

// ---------- 7. Map ----------
var zPalette = ['#b2182b', '#ef8a62', '#fddbc7', '#f7f7f7', '#d1e5f0', '#67a9cf', '#2166ac'];

Map.addLayer(arable.selfMask().clip(aoi), {palette: ['#e6c200']}, 'Arable land (CORINE 2018)', false);

var summer2018 = anomalies.filterDate('2018-06-01', '2018-09-01').select('NDVI_z').mean();
Map.addLayer(summer2018.clip(aoi), {min: -3, max: 3, palette: zPalette},
             'NDVI z-score, Jun-Aug 2018');

var summer2017 = anomalies.filterDate('2017-06-01', '2017-09-01').select('NDVI_z').mean();
Map.addLayer(summer2017.clip(aoi), {min: -3, max: 3, palette: zPalette},
             'NDVI z-score, Jun-Aug 2017 (comparison)', false);

// ---------- 8. Area-mean time series ----------
var series = anomalies.map(function (img) {
  var stats = img.reduceRegion({
    reducer: ee.Reducer.mean(),
    geometry: aoi,
    crs: CRS,
    scale: SCALE,
    maxPixels: 1e10,
    tileScale: 4
  });
  var date = ee.Date(img.get('system:time_start'));
  return ee.Feature(null, stats)
    .set('date', date.format('YYYY-MM-dd'))
    .set('system:time_start', date.millis());
}).filter(ee.Filter.notNull(['NDVI_z']));

// CSV export (opens in Excel). Start it in the Tasks tab.
Export.table.toDrive({
  collection: series,
  description: 'NDVI_anomaly_arable_2017_2020',
  fileFormat: 'CSV',
  selectors: ['date', 'NDVI', 'NDVI_baseline_mean', 'NDVI_z']
});

if (SHOW_CHART) {
  print(ui.Chart.feature.byFeature(series, 'system:time_start', ['NDVI_z'])
    .setChartType('LineChart')
    .setOptions({
      title: 'Mean NDVI anomaly (z-score) on arable land, 2017-2020',
      vAxis: {title: 'z-score', viewWindow: {min: -3, max: 3}},
      hAxis: {title: 'Date', format: 'MMM yyyy'},
      lineWidth: 2, pointSize: 3
    }));
}

// ---------- 9. Checks ----------
var arableArea = arable.selfMask().multiply(ee.Image.pixelArea()).reduceRegion({
  reducer: ee.Reducer.sum(),
  geometry: aoi,
  crs: CRS,
  scale: SCALE,
  maxPixels: 1e10,
  tileScale: 4
});
print('Arable area in AOI (km2):', ee.Number(arableArea.get('landcover')).divide(1e6));
print('AOI area (km2):', aoi.area(1).divide(1e6));
print('Baseline periods:', doys.size(), '| Study composites:', study.size());