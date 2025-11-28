# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Browser-based ant simulation where ants navigate around water obstacles, leave pheromone trails, and claim territories when trails form closed loops. Pure HTML/CSS/JavaScript with no build process or dependencies.

## Running the Application

Open `index.html` directly in a browser - no server required.

## Architecture

### Files
- `index.html` - UI structure, CSS styling, and dual control layouts (top controls for small mode, sidebar for medium/large modes)
- `simulation.js` - All simulation logic (~1000 lines)

### Key Data Structures

**Grids** (both use 4px cell size):
- `waterGrid` (Uint8Array) - Collision detection, 1 = water present
- `pheromoneGrid` (Uint16Array) - Trail strength for territory detection
- `filledTerritories` (Uint16Array) - Stores hue values for filled regions

**Canvas Layers**:
- Main canvas - Renders water, ants, territories with zoom transform
- `pheromoneCanvas` - Off-screen canvas for trail rendering with fade effect

### Core Systems

**Ant Class**: Each ant tracks position, angle, color, border-following state, and stuck detection. Updates run per-frame with collision avoidance and pheromone deposits.

**Territory Detection** (`checkForEnclosedAreas`): Connected component labeling that runs every 500ms. Marks pheromone cells above threshold as walls, flood-fills to find regions, fills any region not touching canvas edges.

**View Mode Scaling** (`resizeCanvas`): Handles S/M/L mode transitions. Samples from old grid positions using pixel-center mapping to prevent distortion. All grids, the pheromone canvas, and ant positions scale proportionally.

### UI Synchronization

Controls exist in two locations (top bar and sidebar). All tool buttons, sliders, and color palettes must sync between both sets. Pattern:
- Main control IDs: `drawWater`, `brushSize`, etc.
- Sidebar control IDs: `drawWater2`, `brushSize2`, etc.
- Use `updateAllButtonStates()` for tool mode changes
- Slider handlers update both displays and sync values

### Canvas Coordinate Transform

Mouse events must reverse the zoom transform:
```javascript
x = (x - canvas.width / 2) / zoomLevel + canvas.width / 2 - panX;
```

## Important Implementation Details

- Ants spawn on mouseup (not mousedown) to prevent double-placement
- Territory detection ignores water - only pheromone trails count as walls
- Grid dimension variables (`gridWidth`, `pGridWidth`, etc.) must be updated before creating new arrays during resize
- Canvas sizes maintain 4:3 aspect ratio across all view modes for proper scaling
