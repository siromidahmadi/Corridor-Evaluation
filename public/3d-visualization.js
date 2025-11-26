// 3D Corridor Visualization System
class CorridorVisualization {
    constructor() {
        this.map = null;
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.spheres = [];
        this.heatmapLayer = null;
        this.animationInterval = null;
        this.currentAnimationIndex = 0;
        this.corridorData = null;
        this.init();
    }

    async init() {
        console.log('Initializing 3D visualization...');
        await this.loadCorridorData();
        console.log('Data loaded:', this.corridorData);
        this.initializeMap();
        this.initialize3D();
        this.setupEventListeners();
        this.updateCorridorInfo();
        this.animate();
    }

    async loadCorridorData() {
        try {
            // Try to get data from localStorage (from main app)
            const storedData = localStorage.getItem('currentCorridorData');
            if (storedData) {
                this.corridorData = JSON.parse(storedData);
            } else {
                // Fallback to sample data
                const response = await fetch('../sample_coastal_corridor.json');
                this.corridorData = await response.json();
            }
        } catch (error) {
            console.error('Error loading corridor data:', error);
            // Use sample data as fallback
            const response = await fetch('../sample_coastal_corridor.json');
            this.corridorData = await response.json();
        }
    }

    initializeMap() {
        console.log('Initializing map...');
        // Initialize Leaflet map
        const bounds = this.calculateBounds();
        console.log('Map bounds:', bounds);
        this.map = L.map('map').fitBounds(bounds);

        // Add OpenStreetMap tiles
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors'
        }).addTo(this.map);

        // Create initial heatmap
        this.updateHeatmap('hydrology');

        // Draw corridor path
        this.drawCorridorPath();

        // Add animated marker
        this.startAnimation(500);
        console.log('Map initialized successfully');
    }

    initialize3D() {
        if (!this.renderer) {
            // Create Three.js renderer
            this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
            this.renderer.setSize(this.map.getSize().x, this.map.getSize().y);
            this.renderer.domElement.style.position = 'absolute';
            this.renderer.domElement.style.top = '0';
            this.renderer.domElement.style.left = '0';
            this.renderer.domElement.style.pointerEvents = 'none';
            document.getElementById('map').appendChild(this.renderer.domElement);

            // Create scene and camera
            this.scene = new THREE.Scene();
            this.camera = new THREE.PerspectiveCamera(
                45, 
                this.map.getSize().x / this.map.getSize().y, 
                0.1, 
                1000
            );

            // Position camera
            const bounds = this.calculateBounds();
            const center = this.map.getCenter();
            this.camera.position.set(0, -50, 50);
            this.camera.lookAt(0, 0, 0);

            // Add lighting
            const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
            this.scene.add(ambientLight);

            const directionalLight = new THREE.DirectionalLight(0xffffff, 0.4);
            directionalLight.position.set(0, 10, 20);
            this.scene.add(directionalLight);

            // Create 3D corridor
            this.create3DCorridor();
        }
    }

    create3DCorridor() {
        if (!this.corridorData || !this.corridorData.points) return;

        const points = this.corridorData.points;
        const pathPoints = [];

        // Clear existing spheres
        this.spheres.forEach(s => this.scene.remove(s.mesh));
        this.spheres = [];

        // Create spheres for each point
        points.forEach((point, index) => {
            const { x, y, z } = point.coordinates;
            const geometry = new THREE.SphereGeometry(0.5, 16, 16);
            const material = new THREE.MeshPhongMaterial({ 
                color: this.getLayerColor(point.layers.hydrology),
                shininess: 100
            });
            const sphere = new THREE.Mesh(geometry, material);

            const pos = this.latLonToXYZ(x, y, z);
            sphere.position.copy(pos);
            this.scene.add(sphere);

            this.spheres.push({
                mesh: sphere,
                layers: point.layers,
                position: pos
            });
            pathPoints.push(pos);
        });

        // Create connecting line
        if (pathPoints.length > 1) {
            const lineGeometry = new THREE.BufferGeometry().setFromPoints(pathPoints);
            const lineMaterial = new THREE.LineBasicMaterial({ 
                color: 0xff0000,
                linewidth: 2
            });
            const corridorLine = new THREE.Line(lineGeometry, lineMaterial);
            this.scene.add(corridorLine);
        }
    }

    latLonToXYZ(lon, lat, elevation) {
        // Convert lat/lon to local coordinates
        const centerLat = this.map.getCenter().lat;
        const centerLon = this.map.getCenter().lng;
        
        // Approximate conversion (1 degree ≈ 111 km)
        const latOffset = (lat - centerLat) * 111;
        const lonOffset = (lon - centerLon) * 111 * Math.cos(centerLat * Math.PI / 180);
        
        return new THREE.Vector3(lonOffset, latOffset, elevation / 100); // Scale elevation
    }

    getLayerColor(value) {
        // Convert layer value (0-1) to color gradient (red to green)
        const r = 1 - value;
        const g = value;
        const b = 0;
        return new THREE.Color(r, g, b);
    }

    calculateBounds() {
        if (!this.corridorData || !this.corridorData.points) {
            return [[34.0, -118.5], [34.1, -118.4]]; // Default bounds
        }

        const points = this.corridorData.points;
        const lats = points.map(p => p.coordinates.y);
        const lons = points.map(p => p.coordinates.x);

        const minLat = Math.min(...lats);
        const maxLat = Math.max(...lats);
        const minLon = Math.min(...lons);
        const maxLon = Math.max(...lons);

        // Add padding
        const padding = 0.01;
        return [
            [minLat - padding, minLon - padding],
            [maxLat + padding, maxLon + padding]
        ];
    }

    drawCorridorPath() {
        if (!this.corridorData || !this.corridorData.points) return;

        const latlngs = this.corridorData.points.map(point => 
            [point.coordinates.y, point.coordinates.x]
        );

        // Draw polyline
        L.polyline(latlngs, {
            color: 'red',
            weight: 3,
            opacity: 0.8
        }).addTo(this.map);

        // Add point markers
        latlngs.forEach((latlng, index) => {
            const marker = L.circleMarker(latlng, {
                radius: 4,
                fillColor: '#007bff',
                color: '#fff',
                weight: 2,
                opacity: 1,
                fillOpacity: 0.8
            }).addTo(this.map);

            marker.bindPopup(`
                <strong>Point ${index + 1}</strong><br>
                Lat: ${latlng[0].toFixed(4)}<br>
                Lon: ${latlng[1].toFixed(4)}<br>
                Elevation: ${this.corridorData.points[index].coordinates.z.toFixed(1)}m
            `);
        });

        // Store for animation
        this.pathMarkers = latlngs;
    }

    updateHeatmap(layerName) {
        // Remove existing heatmap
        if (this.heatmapLayer) {
            this.map.removeLayer(this.heatmapLayer);
        }

        if (!this.corridorData || !this.corridorData.points) return;

        // Create heatmap data
        const heatPoints = this.corridorData.points.map(point => [
            point.coordinates.y,
            point.coordinates.x,
            point.layers[layerName] || 0
        ]);

        // Add new heatmap
        this.heatmapLayer = L.heatLayer(heatPoints, {
            radius: 25,
            blur: 15,
            maxZoom: 17,
            gradient: {
                0.0: 'blue',
                0.25: 'cyan',
                0.5: 'yellow',
                0.75: 'orange',
                1.0: 'red'
            }
        }).addTo(this.map);
    }

    update3DColors(layerName) {
        this.spheres.forEach(sphere => {
            const value = sphere.layers[layerName] || 0;
            sphere.mesh.material.color = this.getLayerColor(value);
        });
    }

    startAnimation(speed) {
        // Clear existing animation
        if (this.animationInterval) {
            clearInterval(this.animationInterval);
        }

        if (speed === '0' || !this.pathMarkers || this.pathMarkers.length === 0) {
            return;
        }

        // Create animated marker
        if (!this.animatedMarker) {
            this.animatedMarker = L.circleMarker(this.pathMarkers[0], {
                radius: 8,
                fillColor: 'green',
                color: '#fff',
                weight: 2,
                opacity: 1,
                fillOpacity: 0.8
            }).addTo(this.map);
        }

        // Animate
        this.animationInterval = setInterval(() => {
            this.animatedMarker.setLatLng(this.pathMarkers[this.currentAnimationIndex]);
            this.currentAnimationIndex = (this.currentAnimationIndex + 1) % this.pathMarkers.length;
        }, parseInt(speed));
    }

    setupEventListeners() {
        // Layer selection for 3D colors
        document.getElementById('layerSelect').addEventListener('change', (e) => {
            this.update3DColors(e.target.value);
        });

        // Heatmap layer selection
        document.getElementById('heatmapLayer').addEventListener('change', (e) => {
            this.updateHeatmap(e.target.value);
        });

        // View toggle
        document.getElementById('viewToggle').addEventListener('change', (e) => {
            const view = e.target.value;
            const rendererElement = this.renderer.domElement;
            
            switch(view) {
                case '2d':
                    rendererElement.style.display = 'none';
                    break;
                case '3d':
                    rendererElement.style.display = 'block';
                    break;
                case 'both':
                default:
                    rendererElement.style.display = 'block';
                    break;
            }
        });

        // Animation speed
        document.getElementById('animationSpeed').addEventListener('change', (e) => {
            this.startAnimation(e.target.value);
        });

        // Map resize handler
        this.map.on('resize', () => {
            if (this.renderer) {
                this.renderer.setSize(this.map.getSize().x, this.map.getSize().y);
                this.camera.aspect = this.map.getSize().x / this.map.getSize().y;
                this.camera.updateProjectionMatrix();
            }
        });
    }

    updateCorridorInfo() {
        if (!this.corridorData) return;

        const infoHtml = `
            <strong>${this.corridorData.corridor_name || 'Corridor Data'}</strong><br>
            <strong>Total Points:</strong> ${this.corridorData.points?.length || 0}<br>
            <strong>Date:</strong> ${this.corridorData.created_date || 'N/A'}<br>
            <strong>Description:</strong> ${this.corridorData.description || 'No description'}
        `;

        document.getElementById('corridorInfo').innerHTML = infoHtml;
    }

    animate() {
        requestAnimationFrame(() => this.animate());
        
        if (this.renderer && this.scene && this.camera) {
            // Rotate camera around the scene
            const time = Date.now() * 0.0005;
            this.camera.position.x = Math.sin(time) * 50;
            this.camera.position.z = Math.cos(time) * 50;
            this.camera.lookAt(0, 0, 0);
            
            this.renderer.render(this.scene, this.camera);
        }
    }
}

// Initialize visualization when page loads
document.addEventListener('DOMContentLoaded', () => {
    new CorridorVisualization();
});
