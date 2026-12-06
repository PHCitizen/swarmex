import {
  coinParkCenter,
  coinParkRadii,
  coinParkRoad,
} from "../building/coin-park";
import {
  coinGeckoSlot,
  type DeliveryRoute,
  outboundLaneY,
  returnLaneY,
} from "../news/city-layout";

// Stop on the south approach, outside the central statue dais.
export const marketDeliveryPoint = {
  x: coinParkCenter.x,
  y: coinParkCenter.y + coinParkRadii.outerPath,
};

// Right-hand traffic: northbound on the driveway's east half,
// southbound on its west half; westbound above the park road divider.
const northboundX = 382;
const southboundX = 360;
const parkWestboundY = coinParkRoad.y + coinParkRoad.height / 4;
const parkEastboundY = coinParkRoad.y + (coinParkRoad.height * 3) / 4;

export const marketDeliveryRoute: DeliveryRoute = {
  waypoints: [
    coinGeckoSlot.bay,
    { x: coinGeckoSlot.bay.x, y: outboundLaneY },
    { x: northboundX, y: outboundLaneY },
    { x: northboundX, y: parkWestboundY },
    { x: marketDeliveryPoint.x, y: parkWestboundY },
    marketDeliveryPoint,
    { x: marketDeliveryPoint.x, y: parkEastboundY },
    { x: southboundX, y: parkEastboundY },
    { x: southboundX, y: returnLaneY },
    { x: coinGeckoSlot.bay.x, y: returnLaneY },
    coinGeckoSlot.bay,
  ],
  dwellIndex: 5,
};
