// ai/chatbot.js
const geo = require("../utils/geo");

module.exports = {
  process: async function(message, locations) {
    const msg = (message || "").toString().trim().toLowerCase();

    // Simple intents
    if (msg.startsWith("navigate to ") || msg.startsWith("go to ") || msg.startsWith("show ")) {
      // extract target name after keywords
      const targetName = msg.replace(/^(navigate to |go to |show )/, "").trim();
      const key = Object.keys(locations).find(k => k.toLowerCase() === targetName.toLowerCase());
      if (key) {
        const coords = locations[key];
        return {
          intent: "navigate",
          text: `Navigating to ${key}`,
          target: { name: key, coords },
          navigation: geo.generateNavigation(coords)
        };
      } else {
        return { intent: "unknown_target", text: `I couldn't find "${targetName}". Try one of the known POIs.` };
      }
    }

    // Info intent: "tell me about <place>"
    if (msg.startsWith("tell me about ") || msg.startsWith("info ")) {
      const targetName = msg.replace(/^(tell me about |info )/, "").trim();
      const key = Object.keys(locations).find(k => k.toLowerCase() === targetName.toLowerCase());
      if (key) {
        const coords = locations[key];
        // Minimal explanation — extend as you add metadata to locations.json
        return {
          intent: "info",
          text: `${key} is at lat ${coords.lat}, lon ${coords.lon}.`,
          properties: coords
        };
      } else {
        return { intent: "unknown_target", text: `I don't have info for "${targetName}".` };
      }
    }

    // Ask for nearby: "what's near lat lon" or "what's near <place>"
    if (msg.startsWith("what's near ") || msg.startsWith("what is near ")) {
      const targetName = msg.replace(/^(what's near |what is near )/, "").trim();
      // check name vs coordinate pair
      const coordMatch = targetName.match(/(-?\d+(\.\d+)?),\s*(-?\d+(\.\d+)?)/);
      if (coordMatch) {
        const lat = parseFloat(coordMatch[1]), lon = parseFloat(coordMatch[3]);
        const near = geo.findNearby(lat, lon, locations, 500);
        return { intent: "nearby_coords", text: `Found ${near.length} nearby features.`, results: near };
      } else {
        const key = Object.keys(locations).find(k => k.toLowerCase() === targetName.toLowerCase());
        if (key) {
          const p = locations[key];
          const near = geo.findNearby(p.lat, p.lon, locations, 500);
          return { intent: "nearby_place", text: `Found ${near.length} features near ${key}.`, results: near };
        } else {
          return { intent: "unknown", text: `Couldn't parse your nearby request.` };
        }
      }
    }

    // Fallback help
    return {
      intent: "help",
      text: "I can: 'Navigate to <place>', 'Tell me about <place>', 'What's near <place or lat,lon>'. Known places: " + Object.keys(locations).slice(0,10).join(", ")
    };
  }
};
