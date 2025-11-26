const express = require("express");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const csv = require("csv-parser");
const bodyParser = require("body-parser");
const cors = require("cors");
const { Parser } = require('json2csv');
const axios = require('axios');

const chatbot = require("./ai/chatbot");
const geo = require("./utils/geo");

const DATA_DIR = path.join(__dirname, "data");
const UPLOAD_DIR = path.join(__dirname, "uploads");
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR);

const app = express();
app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, "public")));

const upload = multer({ dest: UPLOAD_DIR });

// Load static locations for Baldwin Hills (points of interest)
const locations = require("./data/locations.json");

// Serve app
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Endpoint: get all known locations (POIs)
app.get("/api/locations", (req, res) => {
  res.json(locations);
});

// Endpoint: find nearest POIs to a coordinate (radius param in meters optional)
app.get("/api/nearby", (req, res) => {
  const { lat, lon, radius = 500 } = req.query;
  if (!lat || !lon) return res.status(400).json({ error: "lat & lon required" });
  const near = geo.findNearby(parseFloat(lat), parseFloat(lon), locations, parseFloat(radius));
  res.json(near);
});

// Endpoint: basic chatbot -> either location info or navigation
app.post("/api/chat", async (req, res) => {
  const { message } = req.body;
  if (!message) return res.status(400).json({ error: "message required" });
  const response = await chatbot.process(message, locations);
  res.json(response);
});

// Endpoint: navigation command -> returns navigation payload
app.post("/api/navigate", (req, res) => {
  const { target } = req.body; // can be {lat,lon} or location name
  if (!target) return res.status(400).json({ error: "target required" });

  let coords = null;
  if (typeof target === "string") {
    // find location by name
    const key = Object.keys(locations).find(k => k.toLowerCase() === target.toLowerCase());
    if (key) coords = locations[key];
  } else if (target.lat && target.lon) {
    coords = { lat: parseFloat(target.lat), lon: parseFloat(target.lon) };
  }

  if (!coords) return res.status(404).json({ error: "target not found" });

  const nav = geo.generateNavigation(coords);
  res.json({ success: true, navigation: nav, coords });
});

// Endpoint: upload environmental CSV (LiDAR/GIS points)
// expects CSV columns: id,x,y,lat,lon,z,shade,water,heat,wind,...
app.post("/api/upload-env", upload.single("envfile"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "envfile required" });
  const filepath = req.file.path;
  const rows = [];
  fs.createReadStream(filepath)
    .pipe(csv())
    .on("data", (data) => {
      // convert numeric fields where possible
      Object.keys(data).forEach(k => {
        const n = Number(data[k]);
        if (!isNaN(n)) data[k] = n;
      });
      rows.push(data);
    })
    .on("end", () => {
      // store or process as needed - for now return parsed rows
      res.json({ success: true, count: rows.length, rows });
    })
    .on("error", (err) => {
      res.status(500).json({ error: err.message });
    });
});

// Endpoint: sample environmental data file
app.get("/api/sample-env", (req, res) => {
  res.sendFile(path.join(DATA_DIR, "sample_env.csv"));
});

// Export data to Grasshopper-compatible CSV
app.post("/api/export-grasshopper", (req, res) => {
  const data = req.body.data;
  if (!data || !Array.isArray(data) || data.length === 0) {
    return res.status(400).json({ error: "No data provided" });
  }

  // Define CSV fields for Grasshopper
  const fields = ["x", "y", "z", "tag", "best_garden"];
  const opts = { fields };
  
  try {
    const parser = new Parser(opts);
    const csv = parser.parse(data);

    // Send CSV as download
    res.header('Content-Type', 'text/csv');
    res.attachment('grasshopper_export.csv');
    return res.send(csv);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to generate CSV" });
  }
});

// Corridor evaluation endpoints
// Upload corridor data for evaluation
app.post("/api/corridor/upload", upload.single("corridorfile"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "corridorfile required" });
  
  try {
    // Parse JSON corridor data from file
    const fs = require('fs');
    const data = JSON.parse(fs.readFileSync(req.file.path, 'utf8'));
    
    // Validate corridor structure
    if (!data.corridor_id || !data.points || !Array.isArray(data.points)) {
      return res.status(400).json({ error: "Invalid corridor data structure" });
    }
    
    // Store corridor data (in production, use database)
    const corridorData = {
      corridor_id: data.corridor_id,
      points: data.points,
      uploaded_at: new Date()
    };
    
    // Clean up uploaded file
    fs.unlinkSync(req.file.path);
    
    res.json({ 
      success: true, 
      corridor_id: corridorData.corridor_id,
      points_count: corridorData.points.length,
      message: "Corridor data uploaded successfully"
    });
    
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to process corridor file: " + err.message });
  }
});

// Evaluate corridor with scoring
app.post("/api/corridor/evaluate", (req, res) => {
  const { corridor_data, weights } = req.body;
  
  if (!corridor_data || !corridor_data.points) {
    return res.status(400).json({ error: "corridor_data with points required" });
  }
  
  // Default scoring weights if not provided
  const defaultWeights = {
    hydrology: 0.25,
    canopy: 0.20,
    slope: 0.15,
    shade: 0.20,
    infrastructure: 0.20
  };
  
  const scoringWeights = weights || defaultWeights;
  
  // Validate weights sum to 1
  const weightSum = Object.values(scoringWeights).reduce((a, b) => a + b, 0);
  if (Math.abs(weightSum - 1.0) > 0.01) {
    return res.status(400).json({ error: "Weights must sum to 1.0" });
  }
  
  // Calculate scores for each point
  const evaluatedPoints = corridor_data.points.map(point => {
    const layers = point.layers || {};
    let totalScore = 0;
    let scoreBreakdown = {};
    
    // Calculate weighted score for each layer
    Object.keys(scoringWeights).forEach(layer => {
      const layerValue = layers[layer] || 0;
      const weight = scoringWeights[layer];
      const weightedScore = layerValue * weight;
      scoreBreakdown[layer] = {
        value: layerValue,
        weight: weight,
        weighted_score: weightedScore
      };
      totalScore += weightedScore;
    });
    
    return {
      point_id: point.id,
      coordinates: point.coordinates,
      layers: layers,
      scores: {
        breakdown: scoreBreakdown,
        total_score: totalScore,
        rating: getRating(totalScore)
      }
    };
  });
  
  // Calculate corridor summary statistics
  const scores = evaluatedPoints.map(p => p.scores.total_score);
  const summary = {
    corridor_id: corridor_data.corridor_id,
    total_points: evaluatedPoints.length,
    average_score: scores.reduce((a, b) => a + b, 0) / scores.length,
    min_score: Math.min(...scores),
    max_score: Math.max(...scores),
    score_distribution: getScoreDistribution(scores)
  };
  
  res.json({
    success: true,
    corridor_summary: summary,
    evaluated_points: evaluatedPoints
  });
});

// Export evaluated corridor data to CSV
app.post("/api/corridor/export", (req, res) => {
  const { evaluated_points, include_breakdown = false } = req.body;
  
  if (!evaluated_points || !Array.isArray(evaluated_points)) {
    return res.status(400).json({ error: "evaluated_points array required" });
  }
  
  try {
    const { Parser } = require('json2csv');
    
    // Prepare CSV data
    const csvData = evaluated_points.map(point => {
      const base = {
        point_id: point.point_id,
        x: point.coordinates.x,
        y: point.coordinates.y,
        z: point.coordinates.z || 0,
        total_score: point.scores.total_score.toFixed(3),
        rating: point.scores.rating
      };
      
      // Add layer values
      Object.keys(point.layers).forEach(layer => {
        base[layer] = point.layers[layer];
      });
      
      // Optionally include score breakdown
      if (include_breakdown) {
        Object.keys(point.scores.breakdown).forEach(layer => {
          base[`${layer}_weighted`] = point.scores.breakdown[layer].weighted_score.toFixed(3);
        });
      }
      
      return base;
    });
    
    // Define CSV fields
    const fields = Object.keys(csvData[0]);
    const opts = { fields };
    
    const parser = new Parser(opts);
    const csv = parser.parse(csvData);
    
    // Send CSV as download
    res.header('Content-Type', 'text/csv');
    res.attachment('corridor_evaluation.csv');
    return res.send(csv);
    
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Failed to generate CSV: " + err.message });
  }
});

// Helper functions
function getRating(score) {
  if (score >= 0.8) return 'Excellent';
  if (score >= 0.6) return 'Good';
  if (score >= 0.4) return 'Fair';
  if (score >= 0.2) return 'Poor';
  return 'Very Poor';
}

function getScoreDistribution(scores) {
  const distribution = {
    'Excellent (0.8-1.0)': 0,
    'Good (0.6-0.8)': 0,
    'Fair (0.4-0.6)': 0,
    'Poor (0.2-0.4)': 0,
    'Very Poor (0-0.2)': 0
  };
  
  scores.forEach(score => {
    if (score >= 0.8) distribution['Excellent (0.8-1.0)']++;
    else if (score >= 0.6) distribution['Good (0.6-0.8)']++;
    else if (score >= 0.4) distribution['Fair (0.4-0.6)']++;
    else if (score >= 0.2) distribution['Poor (0.2-0.4)']++;
    else distribution['Very Poor (0-0.2)']++;
  });
  
  return distribution;
}

// static data: return GeoJSON-ish data for client (convert from locations)
app.get("/api/locations-geojson", (req, res) => {
  const features = Object.keys(locations).map(name => {
    const p = locations[name];
    return {
      type: "Feature",
      properties: { name },
      geometry: { type: "Point", coordinates: [p.lon, p.lat] }
    };
  });
  res.json({ type: "FeatureCollection", features });
});

// Overpass API endpoint for fetching OpenStreetMap data
app.post('/api/osm-data', async (req, res) => {
  try {
    const { bbox, queryType = 'infrastructure' } = req.body;
    
    if (!bbox || bbox.length !== 4) {
      return res.status(400).json({ error: 'Invalid bounding box. Provide [south, west, north, east]' });
    }

    const [south, west, north, east] = bbox;
    
    // Build Overpass query based on type
    let overpassQuery = '';
    switch (queryType) {
      case 'infrastructure':
        overpassQuery = `
          [out:json][timeout:25];
          (
            way["highway"](${south},${west},${north},${east});
            way["building"](${south},${west},${north},${east});
            way["railway"](${south},${west},${north},${east});
            node["highway"](${south},${west},${north},${east});
            node["building"](${south},${west},${north},${east});
            node["railway"](${south},${west},${north},${east});
          );
          out geom;
        `;
        break;
      case 'hydrology':
        overpassQuery = `
          [out:json][timeout:25];
          (
            way["waterway"](${south},${west},${north},${east});
            node["waterway"](${south},${west},${north},${east});
            relation["waterway"](${south},${west},${north},${east});
          );
          out geom;
        `;
        break;
      case 'landuse':
        overpassQuery = `
          [out:json][timeout:25];
          (
            way["landuse"](${south},${west},${north},${east});
            node["landuse"](${south},${west},${north},${east});
            way["natural"](${south},${west},${north},${east});
            node["natural"](${south},${west},${north},${east});
          );
          out geom;
        `;
        break;
      default:
        return res.status(400).json({ error: 'Invalid query type. Use infrastructure, hydrology, or landuse' });
    }

    // Try multiple Overpass servers
    const servers = [
      'https://overpass-api.de/api/interpreter',
      'https://overpass.kumi.systems/api/interpreter',
      'https://overpass.openstreetmap.ru/api/interpreter'
    ];
    
    let response = null;
    let lastError = null;
    
    for (const server of servers) {
      try {
        response = await axios.post(server, overpassQuery, {
          headers: {
            'Content-Type': 'text/plain'
          },
          timeout: 30000
        });

        // Check if response is HTML (error page) instead of JSON
        if (typeof response.data === 'string' && response.data.includes('<!DOCTYPE')) {
          throw new Error('Server returned HTML error page');
        }
        
        // Successfully got JSON data
        break;
      } catch (error) {
        lastError = error;
        console.warn(`Failed to fetch from ${server}:`, error.message);
        continue; // Try next server
      }
    }
    
    if (!response) {
      // All servers failed, return mock data for testing
      console.warn('All Overpass servers failed, returning mock data');
      const mockData = generateMockOSMData(queryType, bbox);
      return res.json({
        success: true,
        data: mockData,
        osmRaw: null,
        mock: true
      });
    }

    // Process OSM data to corridor format
    const corridorData = processOSMData(response.data, queryType);
    
    res.json({
      success: true,
      data: corridorData,
      osmRaw: response.data
    });

  } catch (error) {
    console.error('Overpass API error:', error.message);
    res.status(500).json({ 
      error: 'Failed to fetch OSM data',
      details: error.message 
    });
  }
});

// Generate mock OSM data for testing when servers fail
function generateMockOSMData(queryType, bbox) {
  const [south, west, north, east] = bbox;
  const points = [];
  const numPoints = 20 + Math.floor(Math.random() * 30); // 20-50 points
  
  for (let i = 0; i < numPoints; i++) {
    const lat = south + (north - south) * Math.random();
    const lon = west + (east - west) * Math.random();
    
    // Generate layer values based on query type
    const layers = {
      hydrology: 0.1,
      canopy: 0.1,
      slope: 0.1,
      shade: 0.1,
      infrastructure: 0.1
    };
    
    if (queryType === 'infrastructure') {
      layers.infrastructure = 0.7 + Math.random() * 0.3;
      layers.slope = 0.2 + Math.random() * 0.3;
    } else if (queryType === 'hydrology') {
      layers.hydrology = 0.6 + Math.random() * 0.4;
      layers.canopy = 0.3 + Math.random() * 0.4;
    } else if (queryType === 'landuse') {
      layers.canopy = 0.4 + Math.random() * 0.4;
      layers.infrastructure = 0.3 + Math.random() * 0.3;
    }
    
    // Add some random variation
    Object.keys(layers).forEach(key => {
      layers[key] = Math.max(0.1, Math.min(1.0, layers[key] + (Math.random() - 0.5) * 0.2));
    });
    
    points.push({
      point_id: `MOCK_${String(i + 1).padStart(3, '0')}`,
      coordinates: {
        x: lon,
        y: lat,
        z: 100 + Math.random() * 200 // Random elevation
      },
      layers: layers,
      tags: {
        mock: true,
        type: queryType
      }
    });
  }
  
  return {
    corridor_id: `mock_${queryType}_${Date.now()}`,
    corridor_name: `Mock ${queryType.charAt(0).toUpperCase() + queryType.slice(1)} Data`,
    description: `Mock ${queryType} data (Overpass servers unavailable)`,
    created_date: new Date().toISOString().split('T')[0],
    points: points
  };
}

// Process OSM data into corridor format
function processOSMData(osmData, queryType) {
  const points = [];
  let pointId = 1;

  // Extract nodes
  if (osmData.elements) {
    osmData.elements.forEach(element => {
      if (element.type === 'node' && element.lat && element.lon) {
        // Calculate layer values based on tags
        const layers = calculateLayerValues(element.tags, queryType);
        
        points.push({
          point_id: `OSM_${String(pointId).padStart(3, '0')}`,
          coordinates: {
            x: element.lon,
            y: element.lat,
            z: element.ele || 0
          },
          layers: layers,
          tags: element.tags
        });
        pointId++;
      } else if (element.type === 'way' && element.geometry) {
        // Sample points along ways
        const sampleInterval = Math.max(1, Math.floor(element.geometry.length / 5));
        element.geometry.forEach((node, index) => {
          if (index % sampleInterval === 0) {
            const layers = calculateLayerValues(element.tags, queryType);
            
            points.push({
              point_id: `OSM_${String(pointId).padStart(3, '0')}`,
              coordinates: {
                x: node.lon,
                y: node.lat,
                z: node.ele || 0
              },
              layers: layers,
              tags: element.tags
            });
            pointId++;
          }
        });
      }
    });
  }

  return {
    corridor_id: `osm_${queryType}_${Date.now()}`,
    corridor_name: `OSM ${queryType.charAt(0).toUpperCase() + queryType.slice(1)} Data`,
    description: `OpenStreetMap ${queryType} data fetched via Overpass API`,
    created_date: new Date().toISOString().split('T')[0],
    points: points.slice(0, 100) // Limit to 100 points for performance
  };
}

// Calculate layer values based on OSM tags
function calculateLayerValues(tags, queryType) {
  const layers = {
    hydrology: 0.1,
    canopy: 0.1,
    slope: 0.1,
    shade: 0.1,
    infrastructure: 0.1
  };

  if (queryType === 'infrastructure') {
    if (tags.highway) {
      layers.infrastructure = 0.9;
      if (tags.highway === 'motorway') layers.infrastructure = 1.0;
      if (tags.highway === 'primary') layers.infrastructure = 0.8;
      if (tags.highway === 'residential') layers.infrastructure = 0.6;
    }
    if (tags.building) {
      layers.infrastructure = 0.8;
      if (tags.building === 'residential') layers.infrastructure = 0.7;
      if (tags.building === 'commercial') layers.infrastructure = 0.9;
    }
    if (tags.railway) {
      layers.infrastructure = 0.9;
    }
  } else if (queryType === 'hydrology') {
    if (tags.waterway) {
      layers.hydrology = 0.9;
      if (tags.waterway === 'river') layers.hydrology = 1.0;
      if (tags.waterway === 'stream') layers.hydrology = 0.8;
    }
    // Add some natural variation
    layers.canopy = 0.3 + Math.random() * 0.3;
    layers.shade = 0.2 + Math.random() * 0.4;
  } else if (queryType === 'landuse') {
    if (tags.landuse === 'forest' || tags.natural === 'forest') {
      layers.canopy = 0.9;
      layers.shade = 0.8;
    }
    if (tags.landuse === 'grass' || tags.natural === 'grass') {
      layers.canopy = 0.3;
      layers.hydrology = 0.4;
    }
    if (tags.landuse === 'residential') {
      layers.infrastructure = 0.7;
    }
  }

  // Add some random variation for realism
  Object.keys(layers).forEach(key => {
    layers[key] = Math.max(0.1, Math.min(1.0, layers[key] + (Math.random() - 0.5) * 0.2));
  });

  return layers;
}

// Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Baldwin Hills app listening on http://localhost:${PORT}`);
});
