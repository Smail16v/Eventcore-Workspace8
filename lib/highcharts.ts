import Highcharts from 'highcharts';
import HighchartsWordcloud from 'highcharts/modules/wordcloud';
import HighchartsMap from 'highcharts/modules/map';
import HighchartsDrilldown from 'highcharts/modules/drilldown';

// We need to handle TiledWebMap which might be imported differently or not available in standard types
// In GeoMap.tsx it was imported as: import TiledWebMap from 'highcharts/modules/tiledwebmap';
import TiledWebMap from 'highcharts/modules/tiledwebmap';

let initialized = false;

export const getHighcharts = () => {
    if (!initialized && typeof Highcharts === 'object') {
        // Initialize modules safely
        if (HighchartsWordcloud) (HighchartsWordcloud as any)(Highcharts);
        if (HighchartsMap) (HighchartsMap as any)(Highcharts);
        if (TiledWebMap) (TiledWebMap as any)(Highcharts);
        if (HighchartsDrilldown) (HighchartsDrilldown as any)(Highcharts);
        
        initialized = true;
    }
    return Highcharts;
};

export default getHighcharts;
