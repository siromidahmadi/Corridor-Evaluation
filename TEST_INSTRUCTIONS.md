# Test Instructions for 3D Visualization and Heat Maps

## Step 1: Start the Server
```bash
npm start
```

## Step 2: Load Test Data
1. Open the application at http://localhost:5000
2. Click "Choose File" in the sidebar
3. Select the `sample_corridor_test.json` file
4. Click "Upload Corridor Data"

## Step 3: Test 3D Visualization
1. Adjust weights if desired (default weights work fine)
2. Click "Evaluate Corridor" 
3. Click "Switch to 3D View"
4. **Expected Results:**
   - 3D visualization should show rotating corridor points
   - Points colored by score (red=poor, green=excellent)
   - Elevation (z-axis) should be visible
   - Click on points to see details

## Step 4: Test Heat Maps
1. Click "Show Heat Map" button
2. **Expected Results:**
   - Heat map should display with color gradients
   - Layer dropdown should be available
3. Test different layers:
   - Score Intensity
   - Hydrology Hotspots  
   - Canopy Coverage
   - Slope Analysis
   - Shade Areas
   - Infrastructure Impact
4. **Expected Results for each layer:**
   - Different color scales
   - Smooth gradients showing hotspots
   - Click points for details

## Step 5: Test View Switching
1. Switch between 2D, 3D, and Heat Map views
2. **Expected Results:**
   - Smooth transitions
   - Data persistence across views
   - Proper button text updates

## Step 6: Test Point Interactions
1. In any view, click on corridor points
2. **Expected Results:**
   - Point details popup should appear
   - Show coordinates, scores, and layer values
   - Close button should work

## Sample Data Features
- **15 corridor points** with varied environmental conditions
- **Elevation range:** 120.5m to 156.8m
- **Environmental layers:** Hydrology, Canopy, Slope, Shade, Infrastructure
- **Score distribution:** Mix of excellent, good, fair, and poor ratings

## Troubleshooting
- If 3D doesn't work: Check browser console for errors
- If heat map is blank: Ensure data was evaluated first
- If points don't show: Verify file upload was successful

## Advanced Testing
- Try different weight combinations
- Test weight preset save/load
- Export results to CSV
- Test real-time weight adjustments
