// Corridor Evaluation System JavaScript

// Global variables
let currentCorridorData = null;
let currentEvaluatedResults = null;
let previewChart = null;
let scoreChart = null;
let threeDChart = null;
let heatmapChart = null;
let currentView = '2D'; // '2D', '3D', or 'heatmap'
let uploadedRhinoModel = null;
let rhinoModelData = null;

// Initialize the application
document.addEventListener('DOMContentLoaded', function() {
  initializeEventListeners();
  updateWeightSum();
});

// Event Listeners
function initializeEventListeners() {
  // File upload
  document.getElementById('uploadCorridorBtn').addEventListener('click', uploadCorridor);
  document.getElementById('corridorFile').addEventListener('change', handleFileSelect);
  
  // Rhino 3D model upload
  const uploadRhinoBtn = document.getElementById('uploadRhinoBtn');
  const rhinoFile = document.getElementById('rhinoFile');
  if (uploadRhinoBtn && rhinoFile) {
    uploadRhinoBtn.addEventListener('click', uploadRhinoModel);
    rhinoFile.addEventListener('change', handleRhinoFileSelect);
  }
  
  // 3D model controls
  const placeModelBtn = document.getElementById('placeModelBtn');
  const removeModelBtn = document.getElementById('removeModelBtn');
  const testModelBtn = document.getElementById('testModelBtn');
  const centeredTestBtn = document.getElementById('centeredTestBtn');
  if (placeModelBtn) placeModelBtn.addEventListener('click', placeRhinoModel);
  if (removeModelBtn) removeModelBtn.addEventListener('click', removeRhinoModel);
  if (testModelBtn) testModelBtn.addEventListener('click', addTestModel);
  if (centeredTestBtn) centeredTestBtn.addEventListener('click', addCenteredTestModel);
  
  // JSON Translator functionality
  const uploadGardenBtn = document.getElementById('uploadGardenBtn');
  const uploadCorridorBtn = document.getElementById('uploadCorridorBtn');
  const checkCompatibilityBtn = document.getElementById('checkCompatibilityBtn');
  const loadExampleBtn = document.getElementById('loadExampleBtn');
  
  if (uploadGardenBtn) uploadGardenBtn.addEventListener('click', uploadGardenJson);
  if (uploadCorridorBtn) uploadCorridorBtn.addEventListener('click', uploadCorridorJson);
  if (checkCompatibilityBtn) checkCompatibilityBtn.addEventListener('click', checkCompatibility);
  if (loadExampleBtn) loadExampleBtn.addEventListener('click', loadExampleData);
  
  // File input change listeners
  const gardenJsonFile = document.getElementById('gardenJsonFile');
  const corridorJsonFile = document.getElementById('corridorJsonFile');
  if (gardenJsonFile) gardenJsonFile.addEventListener('change', handleGardenFileSelect);
  if (corridorJsonFile) corridorJsonFile.addEventListener('change', handleCorridorFileSelect);
  
  // OSM data fetching
  document.getElementById('fetchOSMBtn').addEventListener('click', fetchOSMData);
  
  // Weight configuration
  const weightInputs = ['weightHydrology', 'weightCanopy', 'weightSlope', 'weightShade', 'weightInfrastructure'];
  weightInputs.forEach(id => {
    document.getElementById(id).addEventListener('input', updateWeightSum);
  });
  
  // Evaluation and export
  document.getElementById('evaluateBtn').addEventListener('click', evaluateCorridor);
  document.getElementById('exportBtn').addEventListener('click', exportResults);
  
  // Sample download
  document.getElementById('downloadSampleBtn').addEventListener('click', downloadSample);
  
  // View controls
  document.getElementById('toggleViewBtn').addEventListener('click', toggleView);
  document.getElementById('resetViewBtn').addEventListener('click', resetView);
  document.getElementById('toggleHeatmapBtn').addEventListener('click', toggleHeatmap);
  document.getElementById('heatmapLayer').addEventListener('change', updateHeatmap);
}

// File handling
function handleFileSelect(event) {
  const file = event.target.files[0];
  if (file) {
    const reader = new FileReader();
    reader.onload = function(e) {
      try {
        currentCorridorData = JSON.parse(e.target.result);
        localStorage.setItem('currentCorridorData', JSON.stringify(currentCorridorData));
        validateCorridorData(currentCorridorData);
        document.getElementById('evaluateBtn').disabled = false;
        showNotification('Corridor data loaded successfully', 'success');
        
        // Update UI to show data is loaded
        document.getElementById('noDataMessage').style.display = 'none';
        document.getElementById('corridorChart').style.display = 'block';
        
        // Create a preview chart with raw layer data
        createPreviewChart(currentCorridorData.points);
        
        // Show basic data summary
        const summaryHtml = `
          <h4>Data Loaded: ${currentCorridorData.corridor_id}</h4>
          <p><strong>Total Points:</strong> ${currentCorridorData.points.length}</p>
          <p><strong>Ready for evaluation with current weights</strong></p>
        `;
        document.getElementById('corridorSummary').innerHTML = summaryHtml;
      } catch (err) {
        showNotification('Invalid JSON file: ' + err.message, 'error');
        console.error('File parsing error:', err);
      }
    };
    reader.onerror = function(e) {
      showNotification('Error reading file', 'error');
      console.error('File read error:', e);
    };
    reader.readAsText(file);
  }
}

// OpenStreetMap data fetching
async function fetchOSMData() {
  const dataType = document.getElementById('osmDataType').value;
  const south = parseFloat(document.getElementById('boundsSouth').value);
  const west = parseFloat(document.getElementById('boundsWest').value);
  const north = parseFloat(document.getElementById('boundsNorth').value);
  const east = parseFloat(document.getElementById('boundsEast').value);
  
  // Validate bounds
  if (isNaN(south) || isNaN(west) || isNaN(north) || isNaN(east)) {
    showNotification('Please enter valid numeric bounds', 'error');
    return;
  }
  
  if (south >= north || west >= east) {
    showNotification('Invalid bounds: South must be < North, West must be < East', 'error');
    return;
  }
  
  const fetchBtn = document.getElementById('fetchOSMBtn');
  fetchBtn.disabled = true;
  fetchBtn.textContent = 'Fetching...';
  
  try {
    const response = await fetch('/api/osm-data', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        bbox: [south, west, north, east],
        queryType: dataType
      })
    });
    
    const result = await response.json();
    
    if (!response.ok) {
      throw new Error(result.error || 'Failed to fetch OSM data');
    }
    
    // Load the fetched data
    currentCorridorData = result.data;
    localStorage.setItem('currentCorridorData', JSON.stringify(currentCorridorData));
    validateCorridorData(currentCorridorData);
    document.getElementById('evaluateBtn').disabled = false;
    
    const isMock = result.mock || false;
    const message = isMock 
      ? `Using mock ${dataType} data (${currentCorridorData.points.length} points) - Overpass servers unavailable`
      : `OSM ${dataType} data loaded successfully (${currentCorridorData.points.length} points)`;
    
    showNotification(message, isMock ? 'warning' : 'success');
    
    // Update UI to show data is loaded
    document.getElementById('noDataMessage').style.display = 'none';
    document.getElementById('corridorChart').style.display = 'block';
    
    // Create a preview chart with raw layer data
    createPreviewChart(currentCorridorData.points);
    
    // Show basic data summary
    const summaryHtml = `
      <h4>OSM Data Loaded: ${currentCorridorData.corridor_name}</h4>
      <p><strong>Total Points:</strong> ${currentCorridorData.points.length}</p>
      <p><strong>Data Type:</strong> ${dataType}</p>
      <p><strong>Area:</strong> ${south.toFixed(3)}, ${west.toFixed(3)} → ${north.toFixed(3)}, ${east.toFixed(3)}</p>
      <p><strong>Ready for evaluation with current weights</strong></p>
    `;
    document.getElementById('corridorSummary').innerHTML = summaryHtml;
    
  } catch (error) {
    showNotification('Error fetching OSM data: ' + error.message, 'error');
    console.error('OSM fetch error:', error);
  } finally {
    fetchBtn.disabled = false;
    fetchBtn.textContent = 'Fetch OSM Data';
  }
}

function uploadCorridor() {
  const fileInput = document.getElementById('corridorFile');
  if (!fileInput.files.length) {
    showNotification('Please select a file first', 'error');
    return;
  }
  
  const formData = new FormData();
  formData.append('corridorfile', fileInput.files[0]);
  
  fetch('/api/corridor/upload', {
    method: 'POST',
    body: formData
  })
  .then(response => response.json())
  .then(data => {
    if (data.success) {
      showNotification(`Uploaded ${data.points_count} points for corridor ${data.corridor_id}`, 'success');
      document.getElementById('evaluateBtn').disabled = false;
    } else {
      showNotification('Upload failed: ' + data.error, 'error');
    }
  })
  .catch(err => {
    showNotification('Upload error: ' + err.message, 'error');
  });
}

// Validation
function validateCorridorData(data) {
  if (!data.corridor_id) {
    throw new Error('Missing corridor_id');
  }
  if (!data.points || !Array.isArray(data.points)) {
    throw new Error('Missing or invalid points array');
  }
  if (data.points.length === 0) {
    throw new Error('No points in corridor');
  }
  
  // Validate each point
  data.points.forEach((point, index) => {
    if (!point.id && !point.point_id) {
      throw new Error(`Point ${index} missing id or point_id`);
    }
    if (!point.coordinates || !point.coordinates.x || !point.coordinates.y) {
      throw new Error(`Point ${index} missing coordinates`);
    }
  });
}

// Weight management
function updateWeightSum() {
  const weights = getWeights();
  const sum = Object.values(weights).reduce((a, b) => a + b, 0);
  const sumElement = document.getElementById('weightSum');
  sumElement.textContent = `Total: ${sum.toFixed(2)}`;
  sumElement.style.color = Math.abs(sum - 1.0) < 0.01 ? 'green' : 'red';
  
  // Real-time evaluation if data is loaded
  if (currentCorridorData && Math.abs(sum - 1.0) < 0.01) {
    performRealtimeEvaluation(weights);
  }
}

function performRealtimeEvaluation(weights) {
  // Calculate scores without server call
  const evaluatedPoints = currentCorridorData.points.map(point => {
    const layers = point.layers || {};
    let totalScore = 0;
    let scoreBreakdown = {};
    
    Object.keys(weights).forEach(layer => {
      const layerValue = layers[layer] || 0;
      const weight = weights[layer];
      const weightedScore = layerValue * weight;
      scoreBreakdown[layer] = {
        value: layerValue,
        weight: weight,
        weighted_score: weightedScore
      };
      totalScore += weightedScore;
    });
    
    return {
      point_id: point.point_id || point.id,
      coordinates: point.coordinates,
      layers: layers,
      scores: {
        breakdown: scoreBreakdown,
        total_score: totalScore,
        rating: getRating(totalScore)
      }
    };
  });
  
  // Update display
  const mockResults = {
    corridor_summary: {
      corridor_id: currentCorridorData.corridor_id,
      total_points: evaluatedPoints.length,
      average_score: evaluatedPoints.reduce((sum, p) => sum + p.scores.total_score, 0) / evaluatedPoints.length,
      min_score: Math.min(...evaluatedPoints.map(p => p.scores.total_score)),
      max_score: Math.max(...evaluatedPoints.map(p => p.scores.total_score)),
      score_distribution: getScoreDistribution(evaluatedPoints.map(p => p.scores.total_score))
    },
    evaluated_points: evaluatedPoints
  };
  
  displayResults(mockResults);
}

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

function getWeights() {
  return {
    hydrology: parseFloat(document.getElementById('weightHydrology').value) || 0,
    canopy: parseFloat(document.getElementById('weightCanopy').value) || 0,
    slope: parseFloat(document.getElementById('weightSlope').value) || 0,
    shade: parseFloat(document.getElementById('weightShade').value) || 0,
    infrastructure: parseFloat(document.getElementById('weightInfrastructure').value) || 0
  };
}

// Evaluation
function evaluateCorridor() {
  if (!currentCorridorData) {
    showNotification('Please upload corridor data first', 'error');
    return;
  }
  
  const weights = getWeights();
  const sum = Object.values(weights).reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 1.0) > 0.01) {
    showNotification('Weights must sum to 1.0', 'error');
    return;
  }
  
  fetch('/api/corridor/evaluate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      corridor_data: currentCorridorData,
      weights: weights
    })
  })
  .then(response => response.json())
  .then(data => {
    if (data.success) {
      evaluationResults = data;
      displayResults(data);
      document.getElementById('exportBtn').disabled = false;
      showNotification('Evaluation completed successfully', 'success');
    } else {
      showNotification('Evaluation failed: ' + data.error, 'error');
    }
  })
  .catch(err => {
    showNotification('Evaluation error: ' + err.message, 'error');
  });
}

function displayResults(data) {
  // Store results for 3D view
  currentEvaluatedResults = data;

  // Display summary
  const summary = data.corridor_summary;
  const summaryHtml = `
    <h4>Corridor: ${summary.corridor_id}</h4>
    <p><strong>Total Points:</strong> ${summary.total_points}</p>
    <p><strong>Average Score:</strong> ${summary.average_score.toFixed(3)}</p>
    <p><strong>Score Range:</strong> ${summary.min_score.toFixed(3)} - ${summary.max_score.toFixed(3)}</p>
  `;
  document.getElementById('corridorSummary').innerHTML = summaryHtml;
  
  // Display distribution
  const distHtml = '<h4>Score Distribution</h4>' + 
    Object.entries(summary.score_distribution)
      .map(([range, count]) => `<p>${range}: ${count} points</p>`)
      .join('');
  document.getElementById('scoreDistribution').innerHTML = distHtml;
  
  // Create chart
  createScoreChart(data.evaluated_points);
  
  // Show chart section
  document.getElementById('noDataMessage').style.display = 'none';
  document.getElementById('corridorChart').style.display = 'block';
}

function createPreviewChart(points) {
  const ctx = document.getElementById('scoreChart').getContext('2d');
  
  // Destroy existing chart if present
  if (scoreChart) {
    scoreChart.destroy();
  }
  
  // Prepare data - show raw layer values
  const labels = points.map(p => p.point_id || p.id);
  const datasets = ['hydrology', 'canopy', 'slope', 'shade', 'infrastructure'].map(layer => ({
    label: layer.charAt(0).toUpperCase() + layer.slice(1),
    data: points.map(p => p.layers[layer] || 0),
    borderColor: {
      hydrology: 'rgb(54, 162, 235)',
      canopy: 'rgb(75, 192, 192)',
      slope: 'rgb(255, 205, 86)',
      shade: 'rgb(153, 102, 255)',
      infrastructure: 'rgb(255, 99, 132)'
    }[layer],
    backgroundColor: {
      hydrology: 'rgba(54, 162, 235, 0.2)',
      canopy: 'rgba(75, 192, 192, 0.2)',
      slope: 'rgba(255, 205, 86, 0.2)',
      shade: 'rgba(153, 102, 255, 0.2)',
      infrastructure: 'rgba(255, 99, 132, 0.2)'
    }[layer],
    tension: 0.1
  }));
  
  scoreChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: datasets
    },
    options: {
      responsive: true,
      scales: {
        y: {
          beginAtZero: true,
          max: 1,
          title: {
            display: true,
            text: 'Layer Value'
          }
        },
        x: {
          title: {
            display: true,
            text: 'Evaluation Point'
          }
        }
      },
      plugins: {
        title: {
          display: true,
          text: 'Environmental Layer Values (Raw Data)'
        },
        legend: {
          display: true,
          position: 'top'
        },
        tooltip: {
          callbacks: {
            afterLabel: function(context) {
              if (currentCorridorData && context.dataIndex < currentCorridorData.points.length) {
                const point = currentCorridorData.points[context.dataIndex];
                return `Elevation: ${point.coordinates.z || 0}m`;
              }
              return '';
            }
          }
        }
      },
      onClick: (event, elements) => {
        if (elements.length > 0 && currentCorridorData) {
          const index = elements[0].index;
          showPointDetails(currentCorridorData.points[index], index);
        }
      }
    }
  });
}

// 3D Visualization
let threeDScene, threeDCamera, threeDRenderer;
let is3DView = false;

function init3DVisualization() {
  const canvas = document.getElementById('threeDChart');
  const container = canvas.parentElement;
  
  // Set canvas size first
  canvas.width = container.offsetWidth;
  canvas.height = 400;
  
  // Basic 3D setup using canvas 2D context (simplified approach)
  const ctx = canvas.getContext('2d');
  threeDChart = {
    ctx: ctx,
    canvas: canvas,
    rotation: 0,
    scale: 1
  };
  
  // Add click interaction
  canvas.addEventListener('click', (event) => {
    if (!currentEvaluatedResults) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    
    // Check if click is near any point
    const points = currentEvaluatedResults.evaluated_points;
    const coords = points.map(p => ({
      x: p.coordinates.x * 1000 + canvas.width / 2,
      y: p.coordinates.y * 1000 + canvas.height / 2,
      z: (p.coordinates.z || 0) * 2,
      score: p.scores?.total_score || 0,
      originalData: p
    }));
    
    const projected = coords.map(coord => {
      const rotatedX = coord.x * Math.cos(threeDChart.rotation) - coord.y * Math.sin(threeDChart.rotation);
      const rotatedY = coord.x * Math.sin(threeDChart.rotation) + coord.y * Math.cos(threeDChart.rotation);
      const projX = (rotatedX - rotatedY) * threeDChart.scale;
      const projY = (rotatedX + rotatedY) * 0.5 * threeDChart.scale - coord.z;
      return { x: projX + canvas.width / 2, y: projY + canvas.height / 2, z: coord.z, score: coord.score, originalData: coord.originalData };
    });
    
    // Find closest point within 20px radius
    let closestPoint = null;
    let minDistance = 20;
    
    projected.forEach((point, i) => {
      const distance = Math.sqrt(Math.pow(x - point.x, 2) + Math.pow(y - point.y, 2));
      if (distance < minDistance) {
        minDistance = distance;
        closestPoint = point.originalData;
      }
    });
    
    if (closestPoint) {
      showPointDetails(closestPoint, points.indexOf(closestPoint));
    }
  });
}

function create3DChart(points) {
  if (!threeDChart) return;
  
  const ctx = threeDChart.ctx;
  const canvas = threeDChart.canvas;
  
  // Clear canvas
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  
  // Extract coordinates and scores
  const coords = points.map(p => ({
    x: p.coordinates.x * 1000 + canvas.width / 2, // Scale and center
    y: p.coordinates.y * 1000 + canvas.height / 2,
    z: (p.coordinates.z || 0) * 2, // Scale elevation
    score: p.scores?.total_score || 0
  }));
  
  // Simple 3D projection
  const projected = coords.map(coord => {
    const rotatedX = coord.x * Math.cos(threeDChart.rotation) - coord.y * Math.sin(threeDChart.rotation);
    const rotatedY = coord.x * Math.sin(threeDChart.rotation) + coord.y * Math.cos(threeDChart.rotation);
    
    // Isometric projection
    const projX = (rotatedX - rotatedY) * threeDChart.scale;
    const projY = (rotatedX + rotatedY) * 0.5 * threeDChart.scale - coord.z;
    
    return { x: projX + canvas.width / 2, y: projY + canvas.height / 2, z: coord.z, score: coord.score };
  });
  
  // Draw connections
  ctx.strokeStyle = 'rgba(100, 100, 100, 0.3)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  projected.forEach((point, i) => {
    if (i === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.stroke();
  
  // Draw points with score-based colors
  projected.forEach((point, i) => {
    const color = getScoreColor(point.score);
    const size = 8 + point.z / 20; // Size based on elevation
    
    ctx.fillStyle = color;
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 2;
    
    ctx.beginPath();
    ctx.arc(point.x, point.y, size, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    
    // Draw elevation labels
    ctx.fillStyle = 'black';
    ctx.font = '10px Arial';
    ctx.fillText(`${Math.round(points[i].coordinates.z || 0)}m`, point.x + 10, point.y - 10);
  });
  
  // Draw legend
  draw3DLegend(ctx, canvas);
}

function getScoreColor(score) {
  if (score >= 0.8) return '#10b981'; // Green
  if (score >= 0.6) return '#3b82f6'; // Blue
  if (score >= 0.4) return '#f59e0b'; // Yellow
  if (score >= 0.2) return '#f97316'; // Orange
  return '#ef4444'; // Red
}

function draw3DLegend(ctx, canvas) {
  const legend = [
    { score: 'Excellent', color: '#10b981', range: '0.8-1.0' },
    { score: 'Good', color: '#3b82f6', range: '0.6-0.8' },
    { score: 'Fair', color: '#f59e0b', range: '0.4-0.6' },
    { score: 'Poor', color: '#f97316', range: '0.2-0.4' },
    { score: 'Very Poor', color: '#ef4444', range: '0-0.2' }
  ];
  
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.fillRect(10, 10, 150, 120);
  
  ctx.fillStyle = 'black';
  ctx.font = '12px Arial';
  ctx.fillText('Score Legend', 20, 25);
  
  legend.forEach((item, i) => {
    const y = 40 + i * 15;
    ctx.fillStyle = item.color;
    ctx.fillRect(20, y - 8, 10, 10);
    ctx.fillStyle = 'black';
    ctx.fillText(`${item.score} (${item.range})`, 35, y);
  });
}

function toggleView() {
  const scoreCanvas = document.getElementById('scoreChart');
  const threeDCanvas = document.getElementById('threeDChart');
  const toggleBtn = document.getElementById('toggleViewBtn');
  
  is3DView = !is3DView;
  
  if (is3DView) {
    scoreCanvas.style.display = 'none';
    threeDCanvas.style.display = 'block';
    toggleBtn.textContent = 'Switch to 2D View';
    
    if (!threeDChart) {
      init3DVisualization();
    }
    
    if (currentEvaluatedResults) {
      create3DChart(currentEvaluatedResults.evaluated_points);
    }
  } else {
    scoreCanvas.style.display = 'block';
    threeDCanvas.style.display = 'none';
    toggleBtn.textContent = 'Switch to 3D View';
  }
}

function resetView() {
  if (threeDChart) {
    threeDChart.rotation = 0;
    threeDChart.scale = 1;
    if (is3DView && currentEvaluatedResults) {
      create3DChart(currentEvaluatedResults.evaluated_points);
    }
  }
}

// Add 3D rotation animation
function animate3D() {
  if (is3DView && threeDChart && currentEvaluatedResults) {
    threeDChart.rotation += 0.005;
    create3DChart(currentEvaluatedResults.evaluated_points);
  }
  requestAnimationFrame(animate3D);
}

// Start animation loop
animate3D();

function createScoreChart(points) {
  const ctx = document.getElementById('scoreChart').getContext('2d');
  
  // Destroy existing chart if present
  if (scoreChart) {
    scoreChart.destroy();
  }
  
  // Prepare data
  const labels = points.map(p => p.point_id);
  const scores = points.map(p => p.scores.total_score);
  
  scoreChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [{
        label: 'Corridor Score',
        data: scores,
        borderColor: 'rgb(75, 192, 192)',
        backgroundColor: 'rgba(75, 192, 192, 0.2)',
        tension: 0.1
      }]
    },
    options: {
      responsive: true,
      scales: {
        y: {
          beginAtZero: true,
          max: 1,
          title: {
            display: true,
            text: 'Score'
          }
        },
        x: {
          title: {
            display: true,
            text: 'Evaluation Point'
          }
        }
      },
      plugins: {
        title: {
          display: true,
          text: 'Corridor Evaluation Scores'
        },
        legend: {
          display: true,
          position: 'top'
        },
        tooltip: {
          callbacks: {
            afterLabel: function(context) {
              if (currentEvaluatedResults && context.dataIndex < currentEvaluatedResults.evaluated_points.length) {
                const point = currentEvaluatedResults.evaluated_points[context.dataIndex];
                return `Rating: ${point.scores.rating}`;
              }
              return '';
            }
          }
        }
      },
      onClick: (event, elements) => {
        if (elements.length > 0 && currentEvaluatedResults) {
          const index = elements[0].index;
          showPointDetails(currentEvaluatedResults.evaluated_points[index], index);
        }
      }
    }
  });
}

// Point Details Modal
function showPointDetails(point, index) {
  const modal = document.createElement('div');
  modal.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0,0,0,0.5);
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 1000;
  `;
  
  const content = document.createElement('div');
  content.style.cssText = `
    background: white;
    padding: 30px;
    border-radius: 8px;
    max-width: 500px;
    max-height: 80vh;
    overflow-y: auto;
    box-shadow: 0 4px 20px rgba(0,0,0,0.3);
  `;
  
  let breakdownHtml = '';
  if (point.scores && point.scores.breakdown) {
    breakdownHtml = '<h4>Score Breakdown</h4><table style="width: 100%; border-collapse: collapse;">';
    Object.entries(point.scores.breakdown).forEach(([layer, data]) => {
      breakdownHtml += `
        <tr style="border-bottom: 1px solid #eee;">
          <td style="padding: 8px; font-weight: bold;">${layer.charAt(0).toUpperCase() + layer.slice(1)}</td>
          <td style="padding: 8px;">${data.value.toFixed(3)} × ${data.weight.toFixed(3)}</td>
          <td style="padding: 8px; text-align: right;">${data.weighted_score.toFixed(3)}</td>
        </tr>
      `;
    });
    breakdownHtml += '</table>';
  }
  
  let layersHtml = '';
  if (point.layers) {
    layersHtml = '<h4>Environmental Layers</h4><table style="width: 100%; border-collapse: collapse;">';
    Object.entries(point.layers).forEach(([layer, value]) => {
      layersHtml += `
        <tr style="border-bottom: 1px solid #eee;">
          <td style="padding: 8px; font-weight: bold;">${layer.charAt(0).toUpperCase() + layer.slice(1)}</td>
          <td style="padding: 8px; text-align: right;">${value.toFixed(3)}</td>
        </tr>
      `;
    });
    layersHtml += '</table>';
  }
  
  content.innerHTML = `
    <h3>Point Details: ${point.point_id || point.id}</h3>
    <p><strong>Coordinates:</strong> X: ${point.coordinates.x.toFixed(6)}, Y: ${point.coordinates.y.toFixed(6)}, Z: ${(point.coordinates.z || 0).toFixed(2)}m</p>
    ${point.scores ? `
      <p><strong>Total Score:</strong> ${point.scores.total_score.toFixed(3)}</p>
      <p><strong>Rating:</strong> <span style="color: ${getScoreColor(point.scores.total_score)}; font-weight: bold;">${point.scores.rating}</span></p>
    ` : ''}
    ${breakdownHtml}
    ${layersHtml}
    <button style="margin-top: 20px; background: #3b82f6;" onclick="this.parentElement.parentElement.remove()">Close</button>
  `;
  
  modal.appendChild(content);
  document.body.appendChild(modal);
  
  // Close on background click
  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      modal.remove();
    }
  });
}

// Weight Presets Management
function loadPresetsList() {
  const presets = JSON.parse(localStorage.getItem('weightPresets') || '{}');
  const select = document.getElementById('presetSelect');
  
  // Clear existing options except the first one
  while (select.children.length > 1) {
    select.removeChild(select.lastChild);
  }
  
  // Add preset options
  Object.keys(presets).forEach(name => {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    select.appendChild(option);
  });
}

function savePreset() {
  const name = document.getElementById('presetName').value.trim();
  if (!name) {
    showNotification('Please enter a preset name', 'error');
    return;
  }
  
  const weights = getCurrentWeights();
  const presets = JSON.parse(localStorage.getItem('weightPresets') || '{}');
  
  presets[name] = {
    weights: weights,
    created: new Date().toISOString(),
    description: `Custom weight preset: ${name}`
  };
  
  localStorage.setItem('weightPresets', JSON.stringify(presets));
  loadPresetsList();
  document.getElementById('presetName').value = '';
  showNotification(`Preset "${name}" saved successfully`, 'success');
}

function loadPreset() {
  const select = document.getElementById('presetSelect');
  const name = select.value;
  
  if (!name) {
    showNotification('Please select a preset to load', 'error');
    return;
  }
  
  const presets = JSON.parse(localStorage.getItem('weightPresets') || '{}');
  const preset = presets[name];
  
  if (!preset) {
    showNotification('Preset not found', 'error');
    return;
  }
  
  // Apply weights
  document.getElementById('weightHydrology').value = preset.weights.hydrology;
  document.getElementById('weightCanopy').value = preset.weights.canopy;
  document.getElementById('weightSlope').value = preset.weights.slope;
  document.getElementById('weightShade').value = preset.weights.shade;
  document.getElementById('weightInfrastructure').value = preset.weights.infrastructure;
  
  updateWeightSum();
  showNotification(`Preset "${name}" loaded successfully`, 'success');
  
  // If corridor data is loaded, automatically re-evaluate
  if (currentCorridorData) {
    evaluateCorridor();
  }
}

function deletePreset() {
  const select = document.getElementById('presetSelect');
  const name = select.value;
  
  if (!name) {
    showNotification('Please select a preset to delete', 'error');
    return;
  }
  
  if (!confirm(`Are you sure you want to delete the preset "${name}"?`)) {
    return;
  }
  
  const presets = JSON.parse(localStorage.getItem('weightPresets') || '{}');
  delete presets[name];
  
  localStorage.setItem('weightPresets', JSON.stringify(presets));
  loadPresetsList();
  select.value = '';
  showNotification(`Preset "${name}" deleted successfully`, 'success');
}

function getCurrentWeights() {
  return {
    hydrology: parseFloat(document.getElementById('weightHydrology').value) || 0,
    canopy: parseFloat(document.getElementById('weightCanopy').value) || 0,
    slope: parseFloat(document.getElementById('weightSlope').value) || 0,
    shade: parseFloat(document.getElementById('weightShade').value) || 0,
    infrastructure: parseFloat(document.getElementById('weightInfrastructure').value) || 0
  };
}

document.getElementById('savePresetBtn').addEventListener('click', savePreset);
document.getElementById('loadPresetBtn').addEventListener('click', loadPreset);
document.getElementById('deletePresetBtn').addEventListener('click', deletePreset);

// Initialize presets list on page load
loadPresetsList();

// View Control Functions
function toggleView() {
  const btn = document.getElementById('toggleViewBtn');
  const scoreCanvas = document.getElementById('scoreChart');
  const threeDCanvas = document.getElementById('threeDChart');
  const heatmapCanvas = document.getElementById('heatmapChart');
  const heatmapControls = document.getElementById('heatmapControls');
  
  if (currentView === '2D') {
    // Switch to 3D
    currentView = '3D';
    is3DView = true;
    scoreCanvas.style.display = 'none';
    threeDCanvas.style.display = 'block';
    heatmapCanvas.style.display = 'none';
    heatmapControls.style.display = 'none';
    btn.textContent = 'Switch to 2D View';
    
    // Initialize 3D if not already done
    if (!threeDChart) {
      init3DVisualization();
    }
    
    if (currentEvaluatedResults) {
      create3DChart(currentEvaluatedResults.evaluated_points);
    }
  } else if (currentView === '3D') {
    // Switch to Heat Map
    currentView = 'heatmap';
    is3DView = false;
    scoreCanvas.style.display = 'none';
    threeDCanvas.style.display = 'none';
    heatmapCanvas.style.display = 'block';
    heatmapControls.style.display = 'block';
    btn.textContent = 'Switch to 2D View';
    
    if (currentEvaluatedResults) {
      createHeatmap();
    }
  } else {
    // Switch back to 2D
    currentView = '2D';
    is3DView = false;
    scoreCanvas.style.display = 'block';
    threeDCanvas.style.display = 'none';
    heatmapCanvas.style.display = 'none';
    heatmapControls.style.display = 'none';
    btn.textContent = 'Switch to 3D View';
  }
}

function toggleHeatmap() {
  const btn = document.getElementById('toggleHeatmapBtn');
  const scoreCanvas = document.getElementById('scoreChart');
  const threeDCanvas = document.getElementById('threeDChart');
  const heatmapCanvas = document.getElementById('heatmapChart');
  const heatmapControls = document.getElementById('heatmapControls');
  
  if (currentView !== 'heatmap') {
    // Show heat map
    currentView = 'heatmap';
    is3DView = false;
    scoreCanvas.style.display = 'none';
    threeDCanvas.style.display = 'none';
    heatmapCanvas.style.display = 'block';
    heatmapControls.style.display = 'block';
    btn.textContent = 'Hide Heat Map';
    
    if (currentEvaluatedResults) {
      createHeatmap();
    }
  } else {
    // Hide heat map, go back to 2D
    currentView = '2D';
    is3DView = false;
    scoreCanvas.style.display = 'block';
    threeDCanvas.style.display = 'none';
    heatmapCanvas.style.display = 'none';
    heatmapControls.style.display = 'none';
    btn.textContent = 'Show Heat Map';
  }
}

function resetView() {
  if (currentView === '3D' && threeDChart) {
    threeDChart.rotation = 0;
    threeDChart.scale = 1;
    if (currentEvaluatedResults) {
      create3DChart(currentEvaluatedResults.evaluated_points);
    }
  } else if (currentView === 'heatmap') {
    updateHeatmap();
  }
}

function updateHeatmap() {
  if (currentView === 'heatmap' && currentEvaluatedResults) {
    createHeatmap();
  }
}

// Heat Map Creation
function createHeatmap() {
  const canvas = document.getElementById('heatmapChart');
  const ctx = canvas.getContext('2d');
  const container = canvas.parentElement;
  
  // Set canvas size
  canvas.width = container.offsetWidth;
  canvas.height = 400;
  
  // Get selected layer
  const layerType = document.getElementById('heatmapLayer').value;
  
  // Clear canvas
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  
  // Get data points
  const points = currentEvaluatedResults.evaluated_points;
  if (!points || points.length === 0) return;
  
  // Calculate bounds
  const xValues = points.map(p => p.coordinates.x);
  const yValues = points.map(p => p.coordinates.y);
  const minX = Math.min(...xValues);
  const maxX = Math.max(...xValues);
  const minY = Math.min(...yValues);
  const maxY = Math.max(...yValues);
  
  // Add padding
  const padding = 40;
  const chartWidth = canvas.width - 2 * padding;
  const chartHeight = canvas.height - 2 * padding;
  
  // Get values for heat map
  let values;
  let title;
  let colorScale;
  
  if (layerType === 'score') {
    values = points.map(p => p.scores.total_score);
    title = 'Score Intensity Heat Map';
    colorScale = getScoreColorScale();
  } else {
    values = points.map(p => p.layers[layerType] || 0);
    title = `${layerType.charAt(0).toUpperCase() + layerType.slice(1)} Hotspots`;
    colorScale = getLayerColorScale(layerType);
  }
  
  // Create heat map grid
  const gridSize = 20;
  const gridWidth = Math.ceil(chartWidth / gridSize);
  const gridHeight = Math.ceil(chartHeight / gridSize);
  const heatGrid = Array(gridHeight).fill(null).map(() => Array(gridWidth).fill(0));
  const weightGrid = Array(gridHeight).fill(null).map(() => Array(gridWidth).fill(0));
  
  // Populate grid with point values
  points.forEach((point, i) => {
    const x = ((point.coordinates.x - minX) / (maxX - minX)) * chartWidth + padding;
    const y = ((point.coordinates.y - minY) / (maxY - minY)) * chartHeight + padding;
    const gridX = Math.floor((x - padding) / gridSize);
    const gridY = Math.floor((y - padding) / gridSize);
    
    if (gridX >= 0 && gridX < gridWidth && gridY >= 0 && gridY < gridHeight) {
      const value = values[i];
      // Apply Gaussian-like distribution around point
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const gx = gridX + dx;
          const gy = gridY + dy;
          if (gx >= 0 && gx < gridWidth && gy >= 0 && gy < gridHeight) {
            const distance = Math.sqrt(dx * dx + dy * dy);
            const weight = Math.exp(-distance * distance / 2);
            heatGrid[gy][gx] += value * weight;
            weightGrid[gy][gx] += weight;
          }
        }
      }
    }
  });
  
  // Normalize grid
  for (let y = 0; y < gridHeight; y++) {
    for (let x = 0; x < gridWidth; x++) {
      if (weightGrid[y][x] > 0) {
        heatGrid[y][x] /= weightGrid[y][x];
      }
    }
  }
  
  // Draw heat map
  for (let y = 0; y < gridHeight; y++) {
    for (let x = 0; x < gridWidth; x++) {
      const value = heatGrid[y][x];
      const color = getColorForValue(value, colorScale);
      ctx.fillStyle = color;
      ctx.fillRect(padding + x * gridSize, padding + y * gridSize, gridSize, gridSize);
    }
  }
  
  // Draw points on top
  points.forEach((point, i) => {
    const x = ((point.coordinates.x - minX) / (maxX - minX)) * chartWidth + padding;
    const y = ((point.coordinates.y - minY) / (maxY - minY)) * chartHeight + padding;
    
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, 2 * Math.PI);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.fill();
  });
  
  // Draw title and labels
  ctx.fillStyle = '#333';
  ctx.font = '16px Arial';
  ctx.textAlign = 'center';
  ctx.fillText(title, canvas.width / 2, 20);
  
  // Draw color scale legend
  drawColorScaleLegend(ctx, colorScale, padding, canvas.height - 30, chartWidth, 20);
  
  // Add click interaction
  canvas.onclick = (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    
    // Find closest point
    let closestPoint = null;
    let minDistance = 20;
    
    points.forEach((point, i) => {
      const px = ((point.coordinates.x - minX) / (maxX - minX)) * chartWidth + padding;
      const py = ((point.coordinates.y - minY) / (maxY - minY)) * chartHeight + padding;
      const distance = Math.sqrt(Math.pow(x - px, 2) + Math.pow(y - py, 2));
      
      if (distance < minDistance) {
        minDistance = distance;
        closestPoint = point;
      }
    });
    
    if (closestPoint) {
      showPointDetails(closestPoint, points.indexOf(closestPoint));
    }
  };
}

function getScoreColorScale() {
  return {
    min: 0,
    max: 1,
    colors: [
      { value: 0, color: '#ff0000' },    // Red (very poor)
      { value: 0.2, color: '#ff4500' },  // Orange-red
      { value: 0.4, color: '#ffa500' },  // Orange
      { value: 0.6, color: '#ffff00' },  // Yellow
      { value: 0.8, color: '#90ee90' },  // Light green
      { value: 1, color: '#00ff00' }     // Green (excellent)
    ]
  };
}

function getLayerColorScale(layerType) {
  // Different color scales for different environmental layers
  const scales = {
    hydrology: {
      min: 0, max: 1,
      colors: [
        { value: 0, color: '#f0f8ff' },  // Alice blue (dry)
        { value: 0.5, color: '#4682b4' }, // Steel blue
        { value: 1, color: '#000080' }    // Navy (wet)
      ]
    },
    canopy: {
      min: 0, max: 1,
      colors: [
        { value: 0, color: '#ffffe0' },  // Light yellow (no canopy)
        { value: 0.5, color: '#228b22' }, // Forest green
        { value: 1, color: '#006400' }    // Dark green (dense canopy)
      ]
    },
    slope: {
      min: 0, max: 1,
      colors: [
        { value: 0, color: '#90ee90' },  // Light green (flat)
        { value: 0.3, color: '#ffff00' }, // Yellow
        { value: 0.6, color: '#ffa500' }, // Orange
        { value: 1, color: '#ff0000' }    // Red (steep)
      ]
    },
    shade: {
      min: 0, max: 1,
      colors: [
        { value: 0, color: '#ffff99' },  // Light yellow (sunny)
        { value: 0.5, color: '#808080' }, // Gray
        { value: 1, color: '#2f4f4f' }    // Dark slate gray (shady)
      ]
    },
    infrastructure: {
      min: 0, max: 1,
      colors: [
        { value: 0, color: '#f0fff0' },  // Honeydew (no infrastructure)
        { value: 0.5, color: '#9370db' }, // Medium purple
        { value: 1, color: '#4b0082' }    // Indigo (high infrastructure)
      ]
    }
  };
  
  return scales[layerType] || scales.slope;
}

function getColorForValue(value, colorScale) {
  const { min, max, colors } = colorScale;
  const normalizedValue = (value - min) / (max - min);
  
  for (let i = 0; i < colors.length - 1; i++) {
    const startColor = colors[i];
    const endColor = colors[i + 1];
    const startValue = (startColor.value - min) / (max - min);
    const endValue = (endColor.value - min) / (max - min);
    
    if (normalizedValue >= startValue && normalizedValue <= endValue) {
      const ratio = (normalizedValue - startValue) / (endValue - startValue);
      return interpolateColor(startColor.color, endColor.color, ratio);
    }
  }
  
  return colors[colors.length - 1].color;
}

function interpolateColor(color1, color2, ratio) {
  const hex2rgb = (hex) => {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
      r: parseInt(result[1], 16),
      g: parseInt(result[2], 16),
      b: parseInt(result[3], 16)
    } : null;
  };
  
  const c1 = hex2rgb(color1);
  const c2 = hex2rgb(color2);
  
  const r = Math.round(c1.r + (c2.r - c1.r) * ratio);
  const g = Math.round(c1.g + (c2.g - c1.g) * ratio);
  const b = Math.round(c1.b + (c2.b - c1.b) * ratio);
  
  return `rgb(${r}, ${g}, ${b})`;
}

function drawColorScaleLegend(ctx, colorScale, x, y, width, height) {
  const { min, max, colors } = colorScale;
  
  // Draw gradient
  const gradient = ctx.createLinearGradient(x, y, x + width, y);
  colors.forEach(color => {
    const position = ((color.value - min) / (max - min)) * width;
    gradient.addColorStop(position / width, color.color);
  });
  
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, width, height);
  
  // Draw labels
  ctx.fillStyle = '#333';
  ctx.font = '12px Arial';
  ctx.textAlign = 'left';
  ctx.fillText(min.toFixed(2), x - 5, y - 5);
  ctx.textAlign = 'right';
  ctx.fillText(max.toFixed(2), x + width + 5, y - 5);
}

// Export
function exportResults() {
  if (!evaluationResults) {
    showNotification('No evaluation results to export', 'error');
    return;
  }
  
  const includeBreakdown = document.getElementById('includeBreakdown').checked;
  
  fetch('/api/corridor/export', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      evaluated_points: evaluationResults.evaluated_points,
      include_breakdown: includeBreakdown
    })
  })
  .then(response => response.blob())
  .then(blob => {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'corridor_evaluation.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
    showNotification('CSV exported successfully', 'success');
  })
  .catch(err => {
    showNotification('Export error: ' + err.message, 'error');
  });
}

// Sample data
function downloadSample() {
  const sampleData = {
    corridor_id: "sample_corridor_001",
    points: [
      {
        id: "point_001",
        coordinates: { x: 123.4, y: 456.7, z: 22.5 },
        layers: {
          hydrology: 0.75,
          canopy: 0.60,
          slope: 0.30,
          shade: 0.85,
          infrastructure: 0.40
        }
      },
      {
        id: "point_002",
        coordinates: { x: 124.1, y: 457.2, z: 21.0 },
        layers: {
          hydrology: 0.45,
          canopy: 0.80,
          slope: 0.55,
          shade: 0.65,
          infrastructure: 0.70
        }
      },
      {
        id: "point_003",
        coordinates: { x: 125.0, y: 455.5, z: 23.0 },
        layers: {
          hydrology: 0.90,
          canopy: 0.40,
          slope: 0.20,
          shade: 0.95,
          infrastructure: 0.50
        }
      }
    ]
  };
  
  const blob = new Blob([JSON.stringify(sampleData, null, 2)], { type: 'application/json' });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'sample_corridor.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

// Utility functions
function showNotification(message, type) {
  // Create notification element
  const notification = document.createElement('div');
  notification.className = `notification ${type}`;
  notification.textContent = message;
  notification.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    padding: 10px 20px;
    border-radius: 4px;
    color: white;
    font-weight: bold;
    z-index: 1000;
    background-color: ${type === 'error' ? '#dc3545' : type === 'warning' ? '#ffc107' : '#28a745'};
  `;
  
  document.body.appendChild(notification);
  
  // Remove after 3 seconds
  setTimeout(() => {
    notification.remove();
  }, 3000);
}

// JSON Translator System
let gardenData = null;
let corridorData = null;

function handleGardenFileSelect(event) {
  const file = event.target.files[0];
  if (file) {
    uploadGardenJson();
  }
}

function handleCorridorFileSelect(event) {
  const file = event.target.files[0];
  if (file) {
    uploadCorridorJson();
  }
}

function uploadGardenJson() {
  const fileInput = document.getElementById('gardenJsonFile');
  const file = fileInput.files[0];
  
  if (!file) {
    showNotification('Please select a garden JSON file', 'error');
    return;
  }
  
  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      gardenData = JSON.parse(e.target.result);
      if (validateGardenJson(gardenData)) {
        showNotification(`Garden JSON loaded: ${gardenData.garden_id || gardenData.name || 'Unknown'}`, 'success');
      } else {
        gardenData = null;
        showNotification('Invalid garden JSON format', 'error');
      }
    } catch (error) {
      showNotification('Error parsing garden JSON: ' + error.message, 'error');
    }
  };
  reader.readAsText(file);
}

function uploadCorridorJson() {
  const fileInput = document.getElementById('corridorJsonFile');
  const file = fileInput.files[0];
  
  if (!file) {
    showNotification('Please select a corridor JSON file', 'error');
    return;
  }
  
  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      corridorData = JSON.parse(e.target.result);
      if (validateCorridorJson(corridorData)) {
        showNotification(`Corridor JSON loaded: ${corridorData.segment_id || corridorData.name || 'Unknown'}`, 'success');
      } else {
        corridorData = null;
        showNotification('Invalid corridor JSON format', 'error');
      }
    } catch (error) {
      showNotification('Error parsing corridor JSON: ' + error.message, 'error');
    }
  };
  reader.readAsText(file);
}

function validateGardenJson(data) {
  // Required fields for garden JSON
  const requiredFields = ['garden_id', 'required_width_m', 'required_height_m'];
  const optionalFields = ['shade_req', 'water_req', 'energy_req', 'ecology_value', 'name'];
  
  for (const field of requiredFields) {
    if (!(field in data)) {
      console.error(`Missing required field: ${field}`);
      return false;
    }
  }
  
  return true;
}

function validateCorridorJson(data) {
  // Required fields for corridor JSON
  const requiredFields = ['segment_id', 'max_width_m', 'max_height_m'];
  const optionalFields = ['shade_score', 'water_score', 'energy_score', 'name'];
  
  for (const field of requiredFields) {
    if (!(field in data)) {
      console.error(`Missing required field: ${field}`);
      return false;
    }
  }
  
  return true;
}

function loadExampleData() {
  // Example garden JSON
  gardenData = {
    "garden_id": "Student_Garden_03",
    "name": "Community Learning Garden",
    "required_width_m": 6.5,
    "required_height_m": 3.2,
    "shade_req": 0.5,
    "water_req": 0.6,
    "energy_req": 0.4,
    "ecology_value": 0.8,
    "description": "A sustainable community garden with educational features"
  };
  
  // Example corridor JSON
  corridorData = {
    "segment_id": "BHC_12",
    "name": "Baldwin Hills Corridor Segment 12",
    "max_width_m": 8.0,
    "max_height_m": 4.0,
    "shade_score": 0.6,
    "water_score": 0.7,
    "energy_score": 0.5,
    "description": "Main corridor segment with good environmental conditions"
  };
  
  showNotification('Example garden and corridor data loaded!', 'success');
}

function checkCompatibility() {
  if (!gardenData) {
    showNotification('Please upload garden JSON first', 'error');
    return;
  }
  
  if (!corridorData) {
    showNotification('Please upload corridor JSON first', 'error');
    return;
  }
  
  const evaluation = evaluateCompatibility(gardenData, corridorData);
  displayCompatibilityResults(evaluation);
}

function evaluateCompatibility(garden, corridor) {
  const results = {
    garden_id: garden.garden_id,
    segment_id: corridor.segment_id,
    overall_score: 0,
    checks: [],
    recommendations: []
  };
  
  // Size compatibility checks
  const widthFit = garden.required_width_m <= corridor.max_width_m;
  const heightFit = garden.required_height_m <= corridor.max_height_m;
  
  results.checks.push({
    type: 'size_width',
    description: `Width: ${garden.required_width_m}m ≤ ${corridor.max_width_m}m`,
    pass: widthFit,
    score: widthFit ? 100 : (corridor.max_width_m / garden.required_width_m) * 100
  });
  
  results.checks.push({
    type: 'size_height',
    description: `Height: ${garden.required_height_m}m ≤ ${corridor.max_height_m}m`,
    pass: heightFit,
    score: heightFit ? 100 : (corridor.max_height_m / garden.required_height_m) * 100
  });
  
  // Environmental compatibility checks
  if (garden.shade_req !== undefined && corridor.shade_score !== undefined) {
    const shadeDiff = Math.abs(garden.shade_req - corridor.shade_score);
    const shadeFit = shadeDiff <= 0.2; // Within 20% tolerance
    const shadeScore = Math.max(0, 100 - (shadeDiff * 100));
    
    results.checks.push({
      type: 'environment_shade',
      description: `Shade: Garden requires ${garden.shade_req}, Corridor provides ${corridor.shade_score}`,
      pass: shadeFit,
      score: shadeScore
    });
  }
  
  if (garden.water_req !== undefined && corridor.water_score !== undefined) {
    const waterDiff = Math.abs(garden.water_req - corridor.water_score);
    const waterFit = waterDiff <= 0.2;
    const waterScore = Math.max(0, 100 - (waterDiff * 100));
    
    results.checks.push({
      type: 'environment_water',
      description: `Water: Garden requires ${garden.water_req}, Corridor provides ${corridor.water_score}`,
      pass: waterFit,
      score: waterScore
    });
  }
  
  if (garden.energy_req !== undefined && corridor.energy_score !== undefined) {
    const energyDiff = Math.abs(garden.energy_req - corridor.energy_score);
    const energyFit = energyDiff <= 0.2;
    const energyScore = Math.max(0, 100 - (energyDiff * 100));
    
    results.checks.push({
      type: 'environment_energy',
      description: `Energy: Garden requires ${garden.energy_req}, Corridor provides ${corridor.energy_score}`,
      pass: energyFit,
      score: energyScore
    });
  }
  
  // Calculate overall score
  const totalScore = results.checks.reduce((sum, check) => sum + check.score, 0);
  results.overall_score = totalScore / results.checks.length;
  
  // Generate recommendations
  if (!widthFit) {
    results.recommendations.push(`Reduce garden width by ${(garden.required_width_m - corridor.max_width_m).toFixed(1)}m or find a wider corridor segment`);
  }
  
  if (!heightFit) {
    results.recommendations.push(`Reduce garden height by ${(garden.required_height_m - corridor.max_height_m).toFixed(1)}m or find a corridor with higher height allowance`);
  }
  
  const envChecks = results.checks.filter(c => c.type.startsWith('environment_'));
  const failingEnvChecks = envChecks.filter(c => !c.pass);
  if (failingEnvChecks.length > 0) {
    results.recommendations.push('Consider modifying garden requirements or finding a more suitable corridor segment with better environmental conditions');
  }
  
  if (results.overall_score >= 80) {
    results.recommendations.push('Excellent fit! This garden is well-suited for this corridor segment.');
  } else if (results.overall_score >= 60) {
    results.recommendations.push('Good fit with minor adjustments needed.');
  } else {
    results.recommendations.push('Significant modifications required for compatibility.');
  }
  
  return results;
}

function displayCompatibilityResults(evaluation) {
  const resultsDiv = document.getElementById('compatibilityResults');
  const contentDiv = document.getElementById('resultsContent');
  
  // Determine score class
  let scoreClass = 'score-low';
  let scoreText = 'Poor Match';
  if (evaluation.overall_score >= 80) {
    scoreClass = 'score-high';
    scoreText = 'Excellent Match';
  } else if (evaluation.overall_score >= 60) {
    scoreClass = 'score-medium';
    scoreText = 'Good Match';
  }
  
  // Generate HTML for results
  let checksHtml = '';
  evaluation.checks.forEach(check => {
    let statusClass = 'status-fail';
    let statusText = 'FAIL';
    if (check.pass) {
      statusClass = 'status-pass';
      statusText = 'PASS';
    } else if (check.score >= 70) {
      statusClass = 'status-warning';
      statusText = 'WARN';
    }
    
    checksHtml += `
      <div class="compatibility-item">
        <span>${check.description}</span>
        <span class="compatibility-status ${statusClass}">${statusText} (${check.score.toFixed(1)}%)</span>
      </div>
    `;
  });
  
  let recommendationsHtml = '';
  evaluation.recommendations.forEach(rec => {
    recommendationsHtml += `<li style="margin-bottom: 5px;">${rec}</li>`;
  });
  
  contentDiv.innerHTML = `
    <div class="compatibility-score ${scoreClass}">
      ${evaluation.overall_score.toFixed(1)}% - ${scoreText}
    </div>
    
    <h5 style="margin-bottom: 10px; color: #555;">Compatibility Checks:</h5>
    ${checksHtml}
    
    <h5 style="margin: 15px 0 10px 0; color: #555;">Recommendations:</h5>
    <ul style="margin: 0; padding-left: 20px;">
      ${recommendationsHtml}
    </ul>
    
    <div style="margin-top: 15px; padding-top: 15px; border-top: 1px solid #ddd; font-size: 0.9em; color: #666;">
      <strong>Garden:</strong> ${evaluation.garden_id} | <strong>Corridor:</strong> ${evaluation.segment_id}
    </div>
  `;
  
  resultsDiv.style.display = 'block';
  
  // Scroll to results
  resultsDiv.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// Rhino 3D Model Upload Functions
function handleRhinoFileSelect(event) {
  const file = event.target.files[0];
  if (file) {
    const fileName = file.name.toLowerCase();
    const validExtensions = ['.3dm', '.obj', '.gltf', '.glb', '.stl'];
    
    const isValidFile = validExtensions.some(ext => fileName.endsWith(ext));
    
    if (!isValidFile) {
      showNotification('Please select a valid 3D model file (.3dm, .obj, .gltf, .glb, .stl)', 'error');
      return;
    }
    
    showNotification(`Selected 3D model: ${file.name}`, 'success');
  }
}

function uploadRhinoModel() {
  const fileInput = document.getElementById('rhinoFile');
  const file = fileInput.files[0];
  
  if (!file) {
    showNotification('Please select a 3D model file first', 'error');
    return;
  }
  
  const reader = new FileReader();
  
  reader.onload = function(e) {
    try {
      rhinoModelData = {
        name: file.name,
        data: e.target.result,
        type: file.name.split('.').pop().toLowerCase(),
        size: file.size,
        uploadTime: new Date().toISOString()
      };
      
      // Show controls for model placement
      document.getElementById('rhinoControls').style.display = 'block';
      
      showNotification(`3D model "${file.name}" uploaded successfully! You can now place it in the corridor.`, 'success');
      
      // Store in localStorage for 3D visualization page
      localStorage.setItem('rhinoModelData', JSON.stringify(rhinoModelData));
      
    } catch (error) {
      console.error('Error processing 3D model:', error);
      showNotification('Error processing 3D model file', 'error');
    }
  };
  
  reader.onerror = function() {
    showNotification('Error reading 3D model file', 'error');
  };
  
  // Read the file based on its type
  const fileType = file.name.split('.').pop().toLowerCase();
  if (fileType === 'gltf' || fileType === 'obj' || fileType === 'stl') {
    reader.readAsText(file);
  } else {
    reader.readAsArrayBuffer(file);
  }
}

function placeRhinoModel() {
  if (!rhinoModelData) {
    showNotification('Please upload a 3D model first', 'error');
    return;
  }
  
  const lat = parseFloat(document.getElementById('modelLat').value);
  const lon = parseFloat(document.getElementById('modelLon').value);
  const scale = parseFloat(document.getElementById('modelScale').value);
  
  if (isNaN(lat) || isNaN(lon) || isNaN(scale)) {
    showNotification('Please enter valid coordinates and scale', 'error');
    return;
  }
  
  // Store model placement data
  const modelPlacement = {
    ...rhinoModelData,
    position: { lat, lon, scale },
    placed: true
  };
  
  localStorage.setItem('rhinoModelPlacement', JSON.stringify(modelPlacement));
  
  showNotification(`3D model placed at coordinates (${lat}, ${lon}) with scale ${scale}! Open 3D Visualization to see it.`, 'success');
  
  // Add to current corridor data if available
  if (currentCorridorData) {
    if (!currentCorridorData.models) {
      currentCorridorData.models = [];
    }
    currentCorridorData.models.push(modelPlacement);
    showNotification('Model added to corridor data!', 'success');
  }
}

function removeRhinoModel() {
  // Clear model data
  rhinoModelData = null;
  uploadedRhinoModel = null;
  
  // Clear localStorage
  localStorage.removeItem('rhinoModelData');
  localStorage.removeItem('rhinoModelPlacement');
  
  // Hide controls
  document.getElementById('rhinoControls').style.display = 'none';
  
  // Reset file input
  document.getElementById('rhinoFile').value = '';
  
  // Remove from current corridor data if available
  if (currentCorridorData && currentCorridorData.models) {
    currentCorridorData.models = [];
  }
  
  showNotification('3D model removed from corridor', 'info');
}

function addTestModel() {
  // Create a test model without file upload
  const testModelData = {
    name: 'test_building.obj',
    type: 'obj',
    position: {
      lat: parseFloat(document.getElementById('modelLat').value) || 34.05,
      lon: parseFloat(document.getElementById('modelLon').value) || -118.45,
      scale: parseFloat(document.getElementById('modelScale').value) || 1.0
    },
    placed: true,
    uploadTime: new Date().toISOString()
  };
  
  // Store in localStorage
  localStorage.setItem('rhinoModelPlacement', JSON.stringify(testModelData));
  
  // Show controls
  document.getElementById('rhinoControls').style.display = 'block';
  
  // Add to current corridor data if available
  if (currentCorridorData) {
    if (!currentCorridorData.models) {
      currentCorridorData.models = [];
    }
    currentCorridorData.models.push(testModelData);
  }
  
  showNotification(`Test model added at (${testModelData.position.lat}, ${testModelData.position.lon})! Open 3D Visualization to see it.`, 'success');
}

function addCenteredTestModel() {
  // Create a test model positioned at the center of the scene
  const testModelData = {
    name: 'centered_test.obj',
    type: 'obj',
    position: {
      lat: 34.05, // Center latitude
      lon: -118.45, // Center longitude 
      scale: 3.0 // Make it big
    },
    placed: true,
    uploadTime: new Date().toISOString()
  };
  
  // Store in localStorage
  localStorage.setItem('rhinoModelPlacement', JSON.stringify(testModelData));
  
  showNotification('Centered test model added! Open 3D Visualization to see the bright magenta box.', 'success');
}
