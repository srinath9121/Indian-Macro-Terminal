// Approximate regional anchors for research scenarios, not tracked routes or incidents.
const india = { lat: 22, lng: 78 };
export const INDIA_MARKER_COLOR = "rgba(65,190,160,.85)";
export const SELECTED_LINK_COLOR = "rgba(255,255,255,.95)";

export const riskChannels = [
  {
    id: "oil", name: "Oil supply", region: "Gulf region", color: "#EAB308",
    origin: { lat: 27, lng: 52 }, destination: india, view: { lat: 24, lng: 67, altitude: 1.8 },
    question: "How would a sustained rise in crude prices change India's import costs?",
    compare: "Check crude in dollars and USD/INR together. Then compare oil-sensitive sectors with Nifty 50 over the same period.",
    desk: "/commodities", link: "Open energy and metals",
  },
  {
    id: "shipping", name: "Shipping costs", region: "Red Sea corridor", color: "#EF4444",
    origin: { lat: 20, lng: 39 }, destination: india, view: { lat: 24, lng: 59, altitude: 2 },
    question: "Do higher freight costs show up in Indian export businesses?",
    compare: "Compare dated freight quotes. Look for which companies disclose freight costs and whether those costs can be passed on.",
    desk: "/transmission", link: "Open transmission desk",
  },
  {
    id: "rates", name: "US interest rates", region: "United States", color: "#38BDF8",
    origin: { lat: 39, lng: -80 }, destination: india, view: { lat: 43, lng: 0, altitude: 3.2 },
    question: "Did the rupee move after a US policy decision?",
    compare: "Line up the release time with Indian market hours. Check the dollar and Indian bond yields around the same event.",
    desk: "/macro", link: "Open Macro & RBI",
  },
  {
    id: "metals", name: "Industrial inputs", region: "East Asia", color: "#EAB308",
    origin: { lat: 31, lng: 119 }, destination: india, view: { lat: 25, lng: 99, altitude: 1.9 },
    question: "Does a change in global metal prices affect producers and users differently?",
    compare: "Compare the commodity move with Indian metal producers and businesses that buy those inputs.",
    desk: "/commodities", link: "Open energy and metals",
  },
  {
    id: "energy-trade", name: "Energy trade", region: "Europe and Russia", color: "#F97316",
    origin: { lat: 54, lng: 30 }, destination: india, view: { lat: 36, lng: 58, altitude: 2 },
    question: "Did changes in trade conditions affect what India pays for energy?",
    compare: "Check dated import prices, settlement terms and shipping costs before linking the change to Indian markets.",
    desk: "/transmission", link: "Open the transmission desk",
  },
];

export function mapConnection(channel) {
  return {
    id: channel.id,
    name: channel.name,
    label: channel.region + " to India",
    startLat: channel.origin.lat,
    startLng: channel.origin.lng,
    endLat: channel.destination.lat,
    endLng: channel.destination.lng,
    color: channel.color,
  };
}
