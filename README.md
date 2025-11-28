# Ant & Water Simulator

An interactive browser-based simulation where ants navigate around water obstacles, leave pheromone trails, and automatically claim territories when their trails form closed loops.

## Features

### Core Simulation
- **Ant Behavior**: Ants wander randomly but avoid water obstacles
- **Border Following**: When ants encounter water, they follow its edge (indicated by yellow color)
- **Pheromone Trails**: Ants leave colored trails that fade over time
- **Territory Auto-Fill**: When pheromone trails form a closed loop, the enclosed area automatically fills with color

### Interactive Controls
- **Draw Water**: Click and drag to paint water obstacles
- **Erase Water**: Remove water with the eraser tool
- **Add Ants**: Click to place individual ants (one per click, on mouse release)
- **8 Pheromone Colors**: Orange, Red, Pink, Purple, Blue, Cyan, Green, Yellow

### Adjustable Settings
- **Brush Size**: 1-50 pixels (default: 2)
- **Ant Speed**: 1-5 (default: 1)
- **Fill Opacity**: 0-100% - controls territory fill transparency
- **Trail Opacity**: 0-100% - controls pheromone trail transparency

### View Modes
- **Small (S)**: 800x600 canvas, traditional layout with controls above/below
- **Medium (M)**: 1000x750 canvas, sidebar layout with controls on left
- **Large (L)**: 1200x900 canvas, fixed sidebar with maximum canvas area

### Zoom
- Zoom in/out buttons (0.5x to 5x)
- Content scales proportionally when switching view modes

## How to Run

Simply open `index.html` in any modern web browser:
```
D:\1337\ant-water-simulator\index.html
```

No build process or dependencies required - pure HTML/CSS/JavaScript.

## Files

- `index.html` - UI structure and styling
- `simulation.js` - All simulation logic, rendering, and event handling

## Technical Details

### Grid Systems
- **Water Grid**: 4px cell size for collision detection
- **Pheromone Grid**: 4px cell size for territory detection
- Both grids scale proportionally when changing view modes

### Territory Detection Algorithm
Uses connected component labeling:
1. Marks all pheromone trails above threshold as "walls"
2. Flood-fills to find all distinct regions
3. Any region not touching the canvas edge is considered enclosed
4. Enclosed regions (minimum 6 cells) get filled with unique colors

### Ant Placement
- Ants spawn on mouse UP (release) to prevent accidental double-placement
- Cannot spawn ants inside water
- Each ant uses the currently selected pheromone color

## Controls Summary

| Action | How |
|--------|-----|
| Draw water | Click + drag with Water tool |
| Erase water | Click + drag with Erase tool |
| Place ant | Click with Ant tool (spawns on release) |
| Change color | Click color swatch |
| Switch view size | Click S/M/L buttons |
| Zoom | Click 🔍+/🔍- buttons |
| Clear water | Click "Clear Water" |
| Clear ants | Click "Clear Ants" (also clears trails/territories) |
| Reset all | Click "Reset" |

## Version History

### v1.0 (2025-11-28)
- Initial release
- Water drawing and erasing
- Ant simulation with water avoidance and border following
- Pheromone trails with 8 color options
- Territory auto-fill for closed pheromone loops
- Three view modes (S/M/L) with proper content scaling
- Zoom functionality
- Adjustable brush size, ant speed, fill opacity, trail opacity
