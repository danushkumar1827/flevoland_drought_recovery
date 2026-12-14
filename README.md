# Drought impact and recovery on Flevoland's farmland, 2017–2021

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25191557.svg)](https://doi.org/10.5281/zenodo.25191557)

**Was the 2018 drought a temporary loss or a lasting change?**
A short independent analysis that combines satellite time series (MODIS NDVI), climate reanalysis (ERA5-Land) and the Dutch crop parcel register (BRP) to separate temporary productivity losses from lasting land-use change on arable land in Flevoland, the Netherlands.

Author: Danush Raghu (MSc Geo-Information Science and Earth Observation, ITC, University of Twente)
Carried out: December 2026. This is not a peer-reviewed study. A 4-page report is in [`report/`](report/).

---

## Main findings

| | Result |
|---|---|
| Climate shock | April–September 2018: 74% of normal rainfall, water balance (P − PET) 283 mm below the 2003–2017 normal, +1.8 °C. July 2018: 16 mm rain against a normal of 105 mm. 2019 and 2020 were also drier than normal (−169 mm and −252 mm). |
| Province-mean NDVI | Lowest anomaly z = −1.06 on 28 July 2018; back above normal by late August. |
| Impact per pixel | 57% of arable land (492 of 860 km²) dropped to z ≤ −1.5 in June–August 2018. |
| Recovery | 93% of affected land recovered within 64 days (median 32 days). Almost none (0.4 km²) stayed low until June 2019. |
| Differences between crops | Strongly affected: winter wheat 86%, flower bulbs 81%, onion 74%, potato 38%, maize 28%, sugar beet 20%. Early-maturing crops were hit hardest. |
| Low values in 2019 and 2020 | Mostly crop rotation: winter wheat, onion and flower bulbs were below normal in more than half of their pixels in every summer 2018–2020; potato, maize and sugar beet rarely were (1–28%). |
| Lasting land-use change | None detected: arable area 537 km² in 2017, 536 km² in 2021 (−0.35%). Exchanges between arable land and grassland (about 3% each way) reflect normal rotation. |

**Conclusion.** In Flevoland, the 2018 drought caused a widespread but temporary loss of crop greenness. Its size depended mainly on the crop and where it was in its season when the July heat and water deficit peaked, not on lasting damage to the land. No lasting land-use change followed between 2017 and 2021.

---

## Repository structure

```
├── README.md                 this file
├── LICENSE                   MIT licence (code)
├── CITATION.cff              citation metadata (read by GitHub and Zenodo)
├── codemeta.json             software metadata (CodeMeta)
├── environment.yml           Python environment for notebooks 04 and 05
├── .gitignore                keeps raw data and large files out of the repository
├── report/
│   └── Raghu_Drought_Recovery_Flevoland_2018.pdf
├── scripts/
│   ├── 01_ndvi_anomaly.js          Google Earth Engine (Code Editor)
│   ├── 02_era5_climate.js          Google Earth Engine (Code Editor)
│   ├── 03_pixel_recovery.js        Google Earth Engine (Code Editor)
│   ├── 04_brp_crop_analysis.ipynb  Python / Jupyter
│   └── 05_maps.ipynb               Python / Jupyter
├── results/
│   ├── NDVI_anomaly_arable_2017_2020.csv        step 1
│   ├── ERA5Land_climate_Flevoland_2017_2020.csv step 2
│   ├── Recovery_layers_Flevoland_2018_v2.tif    step 3 (8 bands, see below)
│   ├── Recovery_area_table_Flevoland_2018_v2.csv step 3
│   ├── A_crop2018_vs_recovery.csv               step 4
│   ├── B_crop_vs_summer_z.csv                   step 4
│   ├── B_crop_mix_repeated_low.csv              step 4
│   ├── B_share_below_normal_by_crop.csv         step 4
│   ├── C_category_2017_to_2021_km2.csv          step 4
│   ├── C_left_arable_by_recovery.csv            step 4
│   └── pixel_table_recovery_brp.csv             step 4 (one row per 250 m pixel)
└── figures/
    ├── fig1_climate_ndvi.png
    ├── fig2_recovery_maps.png
    └── fig3_crops.png
```

### Recovery GeoTIFF (`results/Recovery_layers_Flevoland_2018_v2.tif`)

EPSG:3035, 250 m, arable pixels only (CORINE 2018 classes 211–213), no-data outside.

| Band | Name | Meaning |
|---|---|---|
| 1 | `min_z_2018` | lowest NDVI z-score, June–August 2018 |
| 2 | `day_of_min` | start of the composite with the lowest z (days since 1 Jan 2018) |
| 3 | `recovery_days` | days from the lowest point until z ≥ −0.5 |
| 4–6 | `summer_z_2018/2019/2020` | mean June–August z-score |
| 7 | `recovery_class` | 1 not strongly affected, 2 recovered ≤ 64 days, 3 recovered later, 4 not recovered by 1 June 2019 |
| 8 | `repeated_low` | 1 = summer z < −0.5 in both 2019 and 2020 |

---

## Data

| Dataset | Use | Resolution | Source | Licence |
|---|---|---|---|---|
| MODIS MOD13Q1 v6.1 NDVI | Vegetation greenness, 2003–2020 | 250 m, 16 days | NASA LP DAAC, via Google Earth Engine (`MODIS/061/MOD13Q1`) | NASA open data |
| ERA5-Land monthly | Precipitation, temperature, potential evaporation | ~9 km, monthly | Copernicus Climate Change Service / ECMWF, via Google Earth Engine (`ECMWF/ERA5_LAND/MONTHLY_AGGR`) | Copernicus licence, attribution required |
| CORINE Land Cover 2018 | Arable land mask | 100 m | Copernicus Land Monitoring Service, via Google Earth Engine | Free and open, attribution required |
| FAO GAUL 2015 level 1 | Province boundary | – | FAO, via Google Earth Engine | Non-commercial use |
| BRP Gewaspercelen 2017–2021 | Crop per parcel per year | parcel | RVO, via PDOK | Public domain |

**Data availability.** The input data are not redistributed here: they are openly available from the sources above, and the scripts read them directly (steps 1–3 in Google Earth Engine) or from the downloaded BRP files (steps 4–5). All derived results needed to check the findings are in `results/`.

Contains modified Copernicus Climate Change Service information (2026) and data from the Copernicus Land Monitoring Service. Neither the European Commission nor ECMWF is responsible for any use that may be made of the information it contains.

---

## Method

1. **NDVI anomalies** (`01_ndvi_anomaly.js`). MODIS NDVI with good or marginal quality only. For each 16-day period, the 2003–2017 mean and standard deviation give the "normal". Anomaly z = (NDVI − mean) / SD for 2017–2020, on arable pixels. Output: province-mean time series.
2. **Climate** (`02_era5_climate.js`). ERA5-Land monthly precipitation, 2 m temperature, potential evaporation and climatic water balance (P − PET), compared with the 2003–2017 monthly normal.
3. **Recovery per pixel** (`03_pixel_recovery.js`). Per 250 m arable pixel: lowest z in June–August 2018, days until z is back at −0.5 or higher, and summer mean z in 2018–2020. The baseline SD has a floor of 0.05 NDVI and at least 8 baseline years are required per 16-day period.
4. **Crop parcels** (`04_brp_crop_analysis.ipynb`). Nine sample points per pixel give the dominant BRP crop group and its purity in each year 2017–2021; only pixels where at least 7 of 9 points share one crop group are used for crop comparisons.
5. **Maps** (`05_maps.ipynb`). Ten maps of the results, using colour-blind-safe palettes (Okabe-Ito, ColorBrewer, viridis). The map images themselves will be added in a later release.

## How to reproduce

1. Run scripts 01–03 in the [Google Earth Engine Code Editor](https://code.earthengine.google.com/) (a free Earth Engine account is needed) and start the exports in the Tasks tab.
2. Download the BRP Gewaspercelen files for 2017–2021 from PDOK into one folder (2017–2019 as zipped file geodatabases, 2020–2021 as GeoPackages). Do not unzip them.
3. Create the Python environment: `conda env create -f environment.yml` and `conda activate flevoland-drought`.
4. Open `04_brp_crop_analysis.ipynb`, set `BASE` in section 1 to your project folder, and run all cells. Then run `05_maps.ipynb` in the same way.

## Limitations

- **Mixed pixels.** Many fields are smaller than a 250 m MODIS pixel; only 31% of pixels were dominated by one crop group in 2018.
- **Crop calendar effects.** Each pixel's baseline mixes the crops grown there over the years, so early- or late-season crops look below or above normal even in ordinary years. Separating this from stress needs crop-specific baselines, which is also the central difficulty at European scale with coarse data.
- **Greenness, not yield.** NDVI is used as an indicator of productivity; no yield data were used.
- **Thresholds.** The values −1.5, −0.5 and 64 days are analysis choices, not standards, and have not been tested in a sensitivity analysis.
- **Climate data.** ERA5-Land is coarse (~9 km) and its potential evaporation is high over land; only anomalies are interpreted.
- **One province** with productive, well-managed polder farmland; not representative of marginal regions. **No field validation.**

## Licence

- **Code** (`scripts/`): MIT licence, see [`LICENSE`](LICENSE).
- **Results, figures and report** (`results/`, `figures/`, `report/`): [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Reuse is allowed with attribution.
- Input data keep their own licences (see the Data table).

## How to cite

Use the "Cite this repository" button on GitHub, or cite the Zenodo record:

> Raghu, D. (2026). *Drought impact and recovery on Flevoland's farmland, 2017–2021: code and results* (Version 1.0.0) [Software]. Zenodo. https://doi.org/10.5281/zenodo.25191557
