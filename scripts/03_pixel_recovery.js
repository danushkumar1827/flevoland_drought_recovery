// =====================================================================
// Drought impact and recovery on European cropland - STEP 3
// minimum baseline SD (0.05 NDVI) and at least 8 baseline years per
// 16-day period; map layers off
// by default (they exceeded interactive capacity); exports renamed _v2.
// Per-pixel drought depth (summer 2018), recovery time, and whether the
// pixel stayed below normal in the dry summers of 2019 and 2020.
// MODIS NDVI z-scores vs 2003-2017 baseline, arable land (CORINE 2018).
// =====================================================================

// ---------- 1. Area of interest ----------
var provinces = ee.FeatureCollection('FAO/GAUL/2015/level1')
  .filter(ee.Filter.eq('ADM0_NAME', 'Netherlands'));
var PROVINCE = 'Flevoland';
var aoi = provinces.filter(ee.Filter.eq('ADM1_NAME', PROVINCE)).geometry();
Map.centerObject(aoi, 10);
Map.addLayer(ee.Image().paint(aoi, 0, 2), {palette: ['black']}, PROVINCE);

// ---------- 2. Settings (thresholds can be changed for a sensitivity check) ----------
var BASE_START = '2003-01-01';
var BASE_END   = '2018-01-01';     // baseline 2003-2017
var AFFECTED_Z  = -1.5;            // pixel counts as drought-affected if its lowest
                                   // summer-2018 z-score is at or below this
var RECOVERED_Z = -0.5;            // pixel counts as recovered when z is back at or above this
var FAST_DAYS   = 64;              // recovery within 64 days (4 composites) = fast
var REPEAT_Z    = -0.5;            // summer mean below this in 2019 AND 2020 = repeatedly low
var CRS   = 'EPSG:3035';
var SCALE = 250;
var T0 = ee.Date('2018-01-01');    // day counter starts here
var MIN_SD = 0.05;                 // floor for the baseline SD (NDVI units)
var MIN_BASE_YEARS = 8;            // need >= 8 good baseline values per 16-day period
var SHOW_MAP = false;              // true only for a small test area

// ---------- 3. MODIS NDVI with quality mask ----------
var modis = ee.ImageCollection('MODIS/061/MOD13Q1')
  .filterBounds(aoi)
  .filterDate(BASE_START, '2021-01-01')
  .map(function (img) {
    var qa   = img.select('SummaryQA');          // 0 = good, 1 = marginal
    var ndvi = img.select('NDVI').multiply(0.0001)
                 .updateMask(qa.lte(1))
                 .rename('NDVI');
    var start = ee.Date(img.get('system:time_start'));
    return ndvi
      .set('system:time_start', start.millis())
      .set('doy', start.getRelative('day', 'year').add(1));
  });

// ---------- 4. Arable mask (CORINE 2018 classes 211-213) ----------
var corine = ee.Image('COPERNICUS/CORINE/V20/100m/2018').select('landcover');
var arable = corine.gte(211).and(corine.lte(213));

// ---------- 5. Baseline per 16-day period, computed once ----------
var baseline = modis.filterDate(BASE_START, BASE_END);
var doys = ee.List(baseline.aggregate_array('doy')).distinct();
var climatology = ee.ImageCollection.fromImages(doys.map(function (d) {
  return baseline.filter(ee.Filter.eq('doy', d))
    .reduce(ee.Reducer.mean()
      .combine({reducer2: ee.Reducer.stdDev(), sharedInputs: true})
      .combine({reducer2: ee.Reducer.count(), sharedInputs: true}))
    .set('doy', d);             // bands: NDVI_mean, NDVI_stdDev, NDVI_count
}));

// z-score plus a 'day' band (days since 1 Jan 2018) for each composite
function toAnomaly(img) {
  var clim = ee.Image(climatology.filter(ee.Filter.eq('doy', img.get('doy'))).first());
  var sd = clim.select('NDVI_stdDev').max(MIN_SD);        // SD floor
  var enough = clim.select('NDVI_count').gte(MIN_BASE_YEARS);
  var z = img.subtract(clim.select('NDVI_mean'))
             .divide(sd)
             .updateMask(enough)
             .rename('NDVI_z');
  var day = ee.Date(img.get('system:time_start')).difference(T0, 'day');
  return z.addBands(ee.Image.constant(day).float().rename('day'))
          .updateMask(arable)
          .copyProperties(img, ['system:time_start']);
}

// ---------- 6. Drought depth and timing (June-August 2018) ----------
var drought = modis.filterDate('2018-06-01', '2018-09-01').map(toAnomaly)
  .map(function (img) {
    return img.addBands(img.select('NDVI_z').multiply(-1).rename('negZ'));
  });
var lowest = drought.qualityMosaic('negZ');          // composite with the lowest z per pixel
var minZ   = lowest.select('NDVI_z').rename('min_z_2018');
var dayMin = lowest.select('day').rename('day_of_min');

// ---------- 7. Recovery: first composite after the minimum with z >= RECOVERED_Z ----------
var after = modis.filterDate('2018-06-01', '2019-06-01').map(toAnomaly)
  .map(function (img) {
    var back = img.select('NDVI_z').gte(RECOVERED_Z)
                  .and(img.select('day').gt(dayMin));
    return img.select('day').updateMask(back).rename('day_rec');
  });
var dayRec   = after.min();                           // earliest recovery date per pixel
var recDays  = dayRec.subtract(dayMin).rename('recovery_days');
var hasRec   = dayRec.mask().gt(0);

// ---------- 8. Later dry summers: 2019 and 2020 ----------
function summerMean(year) {
  return modis.filterDate(year + '-06-01', year + '-09-01').map(toAnomaly)
    .select('NDVI_z').mean().rename('summer_z_' + year);
}
var z2018 = summerMean('2018');
var z2019 = summerMean('2019');
var z2020 = summerMean('2020');
var repeatedLow = z2019.lt(REPEAT_Z).and(z2020.lt(REPEAT_Z)).rename('repeated_low');

// ---------- 9. Recovery classes ----------
// 1 = not strongly affected in 2018
// 2 = affected, recovered within FAST_DAYS
// 3 = affected, recovered more slowly
// 4 = affected, not recovered before 1 June 2019
var affected = minZ.lte(AFFECTED_Z);
var recClass = ee.Image(1)
  .where(affected.and(hasRec).and(recDays.unmask(0).lte(FAST_DAYS)), 2)
  .where(affected.and(hasRec).and(recDays.unmask(0).gt(FAST_DAYS)), 3)
  .where(affected.and(hasRec.not()), 4)
  .updateMask(minZ.mask())
  .toInt()
  .rename('recovery_class');

// ---------- 10. Map (off by default) ----------
if (SHOW_MAP) {
var zPalette = ['#b2182b', '#ef8a62', '#fddbc7', '#f7f7f7', '#d1e5f0', '#67a9cf', '#2166ac'];
Map.addLayer(recClass.clip(aoi),
  {min: 1, max: 4, palette: ['#d9d9d9', '#66bd63', '#fdae61', '#d73027']},
  'Recovery class (grey none, green fast, orange slow, red not recovered)');
Map.addLayer(minZ.clip(aoi), {min: -3, max: 1, palette: zPalette},
  'Lowest NDVI z-score, Jun-Aug 2018', false);
Map.addLayer(recDays.clip(aoi), {min: 0, max: 160, palette: ['#ffffcc', '#fd8d3c', '#800026']},
  'Recovery time (days)', false);
Map.addLayer(repeatedLow.selfMask().clip(aoi), {palette: ['#542788']},
  'Below normal in both summer 2019 and 2020', false);
}

// ---------- 11. Export 1: multi-band GeoTIFF ----------
var stack = ee.Image.cat([
  minZ, dayMin, recDays, z2018, z2019, z2020,
  recClass.toFloat(), repeatedLow.toFloat()
]).toFloat();

Export.image.toDrive({
  image: stack.clip(aoi),
  description: 'Recovery_layers_' + PROVINCE + '_2018_v2',
  region: aoi,
  crs: CRS,
  scale: SCALE,
  maxPixels: 1e10
});

// ---------- 12. Export 2: area per class (CSV) ----------
// code = recovery_class * 10 + repeated_low
// e.g. 20 = fast recovery, not repeatedly low; 21 = fast recovery but low again in 2019 and 2020
var code = recClass.multiply(10).add(repeatedLow.unmask(0)).rename('code');
var areaStats = ee.Image.pixelArea().divide(1e6).addBands(code)
  .reduceRegion({
    reducer: ee.Reducer.sum().group({groupField: 1, groupName: 'code'}),
    geometry: aoi,
    crs: CRS,
    scale: SCALE,
    maxPixels: 1e10,
    tileScale: 4
  });

var areaTable = ee.FeatureCollection(ee.List(areaStats.get('groups')).map(function (g) {
  g = ee.Dictionary(g);
  var c = ee.Number(g.get('code'));
  return ee.Feature(null, {
    code: c,
    recovery_class: c.divide(10).floor(),
    repeated_low: c.mod(10),
    area_km2: g.get('sum')
  });
}));

Export.table.toDrive({
  collection: areaTable,
  description: 'Recovery_area_table_' + PROVINCE + '_2018_v2',
  fileFormat: 'CSV',
  selectors: ['code', 'recovery_class', 'repeated_low', 'area_km2']
});

print('Settings: SD floor', MIN_SD, '| min baseline years', MIN_BASE_YEARS,
      '| affected z <=', AFFECTED_Z, '| recovered z >=', RECOVERED_Z,
      '| fast <=', FAST_DAYS, 'days | repeated low z <', REPEAT_Z);