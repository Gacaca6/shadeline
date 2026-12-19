# Sources

- **Heat model:** J. C. Liljegren and others, "Modeling the Wet Bulb Globe Temperature Using Standard Meteorological Measurements", J. Occup. Environ. Hyg. 5(10), 2008. Constants and iteration scheme follow the reference implementation. This product includes software produced by UChicago Argonne, LLC under Contract No. DE-AC02-06CH11357 with the Department of Energy. `src/core/wbgt.js` is a modified JavaScript version by GACACA Godwin, not the original.
- **Check on the heat model:** `test/reference-wbgt.json` holds values computed with thermofeel 2.3.0 by ECMWF.
- **Limits, clothing and acclimatization:** NIOSH, "Criteria for a Recommended Standard: Occupational Exposure to Heat and Hot Environments", publication 2016-106.
- **Forecasts and place search:** [Open-Meteo](https://open-meteo.com), CC BY 4.0. The free service is for non-commercial use.
