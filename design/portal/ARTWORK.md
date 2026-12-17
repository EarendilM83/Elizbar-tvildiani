# Portal artwork

Open [The doorway and Athena](https://www.figma.com/design/7Y1YlNWxY8sUFOMNoXFOI1/Elizbar-website-flows-and-newsletter?node-id=146-67504) in Figma or open `index.html` offline. Switch versions using the two titles. Use the eye to toggle a layer, or choose **Hide all** and turn a single layer back on. The arrow in each row saves that layer. **Download full PNG** always saves the finished scene.

Both compositions use a 1280 × 1024 canvas. Each self-contained SVG has named groups with embedded PNGs. The individual PNGs in `assets/` have cropped bounds. The scene coordinates and layer order appear in `layers.js`, from back to front. Move each contact shadow with its figure. The original doorway image and the main homepage at `/` remain unchanged.

The supplied reference and the source file `public/media/v2/portal.png` are flat images. The gate and mountain use masks matched to the original. The traveler, reconstructed sun, sky, distant ridges, and parts hidden by the foreground were recreated or extended. The two original birds remain separate. The second scene shows a marble Athena above a flight of limestone steps. The separate temple asset is kept on the Figma shelf and in the assets folder only. It has its own limestone foothills in `assets/athena-ridge.png`. The original doorway uses `assets/summit.png`.

## The ascent

The [featured webinar hero](https://www.figma.com/design/7Y1YlNWxY8sUFOMNoXFOI1/Elizbar-website-flows-and-newsletter?node-id=119-31885) and the [enrolled hero](https://www.figma.com/design/7Y1YlNWxY8sUFOMNoXFOI1/Elizbar-website-flows-and-newsletter?node-id=119-60448) use the same layered still across desktop, laptop, tablet and phone. On the local site, [open the animated slide](http://localhost:3000/v2?slide=webinar) while the webinar is featured. The welcome slide is still the default on `/v2`.

The traveler follows the snowy switchbacks, passes between the weathered granite columns, climbs the stairs and settles beneath Athena’s palm. On the website, the ascent takes 12 seconds. The traveler stays on the landing for the final two seconds of the 14-second webinar slide. The welcome slide lasts 10 seconds. The active progress dot pauses and resumes the scene. The standalone viewer keeps its longer walk.

Birds pass behind the columns and clouds drift through the opening. Scrolling the page moves the sun. With reduced motion enabled, the traveler stands at the base of the stairs. While the motion layers load, a separate still shows the traveler at the trailhead.

The [snowy foreground](assets/snow-path.png) and [distant ridges](assets/winter-ridges.png) belong to the Athena scene. The site and Figma layouts blend the snow into the page background. In the animation this gradient sits behind the traveler so the figure remains visible at the trailhead.

For a standalone preview, open `index.html` and select **Athena**. Use **Replay** to start at the trailhead. Scroll or swipe vertically over the artwork, or drag **Sun position**. The movie in `previews/athena.mp4` demonstrates the same arc with simulated scrolling. The original static PNG, SVG and individual traveler cutout remain available.

### Motion files

* The website uses 721 poses at 60 frames per second in `public/media/v2/athena/traveler.webp`. The standalone viewer uses 447 poses at 30 frames per second in `ascent/traveler.webp`. Each matching `track.json` records the center, height, foot positions and foot lift for the shadows. The player interpolates the body and shadows between samples on every display frame.
* `ascent/walk.cjs` defines the 3D character and foot placements. To render the site sequence, run `node bake.cjs --site` inside `ascent/` with Node 22 and Sharp installed. Run `node bake.cjs --atlas` there for the standalone sheet. Running the script without flags writes a small pose study.
* The interactive viewer embeds its assets. The local website uses optimized WebP layers in `public/media/v2/athena/`, the same animation functions in `public/portal-motion.js` and a browser controller in `public/portal-scene.js`.

## Clouds and flight

Open `index.html` in a browser to see both versions in motion. Use **Pause motion** to inspect a pose. The viewer starts paused if you have reduced motion turned on. Figma contains the editable stills. The two silent 22-second clips in `previews/` show an excerpt of the motion. The viewer runs continuously.

### Clouds

* [Full cloud strip in Figma](https://www.figma.com/design/7Y1YlNWxY8sUFOMNoXFOI1/Elizbar-website-flows-and-newsletter?node-id=163-42843) and `assets/clouds-wide.png` contain the 1921 × 819 transparent original. In the illustration the strip spans 1004 × 428 units behind a 225 × 509 window. The previous narrow crop remains in `assets/clouds.png`.
* Expand **Inside gate / Cloud drift** in [The doorway](https://www.figma.com/design/7Y1YlNWxY8sUFOMNoXFOI1/Elizbar-website-flows-and-newsletter?node-id=164-5) or **Between columns / Cloud drift** in [Athena](https://www.figma.com/design/7Y1YlNWxY8sUFOMNoXFOI1/Elizbar-website-flows-and-newsletter?node-id=164-7). Move **Clouds · move horizontally** along X. The starting X is −380 relative to its parent. Keep X between −779 and 0 for full coverage with one image. Leave the sky mask and frame in place.
* `motion.js` moves the clouds to the right. Per cycle two adjacent copies overlap by 96 units and travel 908 units in 84 seconds. Both sky masks start at (517, 103). The original doorway uses `assets/sky.png` and Athena uses [the rectangular sky](assets/column-sky.png).

### Birds

Each of the six birds has a transparent still in `assets/bird-*.png` and a separate animated vector in `flight/bird-*.svg`. Use the **SVG** link beside a bird for its wingbeat animation or the download arrow for the PNG. The original pair is **upper** and **lower**. The four new poses are **rise**, **bank**, **sweep** and **glide**.

The animated SVGs flap and glide in place on a constant canvas so you can use your own flight paths. The scene paths live in `motion.js`. The birds travel in front of the sun and behind the architecture. `layers.js` records the still placements and the links to the matching animations. Each bird can be hidden individually. The full PNG download saves the original still pose.

## Built-in imagegen prompts

The final prompts are recorded below. The temple, ridges, traveler, sky, clouds, sun and ground repair used the original website illustration as a reference. The foothills used the Acropolis, a detail of the scene and the original summit. The edited ground, clear sky and Athena study were generated as opaque images. The other selected assets have transparent backgrounds.

### Weathered granite columns

Built-in ImageGen used the earlier marble columns for alignment and the full Athena scene for lighting and snow. The [transparent stone columns](assets/granite-columns.png) sit behind the snowy ridge. The 459 × 612 layer starts at (406, 25) on the 1280 × 1024 artboard. This keeps the bases behind the snow and leaves room beside Athena’s arm.

```text
Use case: precise-object-edit. Reference 1 is the transparent architectural cutout to redesign. Reference 2 is the full assembled animated collage just for the lighting, stone, and snow context. Output ONLY the isolated redesigned two stone pillars and their connecting top lintel, true alpha transparency outside and in the entire opening. Match the proportions and alignment of image 1 on the same 3:4 portrait canvas.
Art direction: an original, heroic ruined sanctuary of ancient Greece high on a snow-covered mountain. Monumental mythic scale and weight, with the tactile realism of a cinematic Greek epic. Make a decisive change from the pristine slender white marble and scroll capitals. Massive hand-hewn alpine granite. Dark warm graphite and pewter stone, scattered mineral flecks, deep carved grooves, visible large segmented drums, chisel cuts, old fractures and chipped corners. Thick tapering Doric shafts with a few broad, eroded flutes. Their chunky stepped squared capitals and tiered block plinths are very strong silhouettes. A formidable flat lintel of huge fitted blocks, with one deep sculpted Greek meander frieze and restrained worn old bronze inlay catching amber light in its grooves. Center the lintel on a single understated carved geometric keystone in stone. Nothing shiny or luminous. Rich three-dimensional shadow planes, rough broken edges, asymmetric wear. Windblown white snow has caught naturally along the irregular top ledge, the projecting capitals and particularly around the feet of the pillars, in the same thin patches as the mountain in reference 2. Keep some edges bare. Match the neutral, charcoal and taupe granite in the second image. Strong sunlight from high left, gentle warm highlights on the left-facing planes, dark neutral shadows. Tactile photorealistic stone cut out with finely grained print texture. Strong readability down to thumbnail size.
Frontal elevation, parallel verticals, complete structure. Preserve the empty space for the statue. Inside edges of shafts near 28% and 72% of canvas width, lintel underside ~18% from top. Let pillars be visually heavier by growing outward, leaving the central opening clear. Plinths at equal height separated by a fully transparent gap to the very bottom. Keep entire top, outer edges and bottom visible with very little transparent padding. No floor spanning the gap, no threshold, stairs, sky, mountains, sun, statue, humans, animal, figures, background, environment, letters, logos, runes, emblems, weapons, glow, fire, or fog. No white polished marble, Ionic curls, triangular pediment, curved arch or extra columns. Isolated architecture only.
```

### Earlier Ionic marble columns

Built-in ImageGen used the earlier snowy Athena scene as a style reference for the [transparent marble columns](assets/ionic-columns.png). The [rectangular sky](assets/column-sky.png) reuses the existing sky artwork behind the stone lintel.

```text
Use case: precise-object-edit. The reference is the whole website collage for style and placement ONLY. I am replacing the cobalt blue arch with monumental ancient Greek temple columns. OUTPUT ONLY THE NEW ARCHITECTURAL ELEMENT as an isolated, photorealistic cut paper object against true transparency. No other parts of the reference in the output. Tall portrait canvas, 3:4 aspect, fill the frame with only a pair of colossal fluted pale Pentelic marble Ionic columns supporting a single straight horizontal ancient Greek entablature across the top. It is a single flat-topped rectangular portal silhouette seen perfectly from the front. Two vertical parallel columns total, one at each far side. A wide perfectly empty transparent vertical rectangular gap between them, open through the bottom. No arch and no rounded top. Exact proportions: overall outer width about 72% of the total height. Straight column shafts each around 18% of outer width, with a clear opening about 49% of outer width between the shafts. Entablature about 15% of overall height. Majestic bold shafts with deep vertical fluting, gorgeous symmetrical spiral scroll Ionic capitals, short stone block plinths and stepped circular foot moldings at the very bottom. A restrained lintel with a single delicate carved Greek key meander band and classical dentil cornice. Level front elevation with a hint of the underside of the cornice. The aged white marble is realistic, delicately mottled, light warm ivory and pale gray with small weathered chips and hints of mineral staining. Strong dimensionality and tactile finely grained stone to match the lighting and cutout quality of the Athena sculpture in the reference. Sunlight from the upper left, darker slate gray shadows on right and in carved recesses. Detailed, dignified, luminous. Keep the entirety of the capitals, top ledge, and both bases fully visible, just a thin transparent border. True transparent alpha inside the entire opening and around the object. No floor crossing the opening, no connecting base, no stairs or path, no background, no horizon, no mountain or snow, no sky, no arch, no blue anywhere, no statue, no sun, no people, no writing or birds, no extra columns, no triangular pediment, no drop shadow.
```

### Winter mountain layers

Built-in ImageGen edited two transparent layers separately. The [snowy foreground](assets/snow-path.png) used `assets/path.png` as the reference.

```text
Use case: precise-object-edit. Edit target is the attached transparent mountain and snowy winding path cutout from an animated website. Produce exactly this single isolated ridge, 1280 by 443 wide panoramic aspect, with the identical framing and transparent space above. ONLY COLOR CORRECTION. Preserve every feature and its exact position. Preserve every single little fold of the ridgeline, the steep exposed rock face on the left, the dark boulder at lower right, EACH BEND of the pale path climbing the center, the flat high landing touching the top edge, the texture, fine paper grain, and the existing outer silhouette with genuine transparent alpha above it. The bottom and both bottom corners remain full bleed and opaque. Colorize the cobalt-blue monochrome print as a natural alpine winter photograph on finely grained paper. Beautiful clean bright ivory-white snow dusting the rocks and lining the path, with neutral light gray snow shadows, deep charcoal and graphite fractured granite outcrops, subtle warm taupe-brown mineral tones on stone faces in daylight. Preserve the bright winding trail throughout. Eliminate the cyanotype color cast throughout the stone, snow, path and shadows. No blue, navy, cyan, purple, orange tint, sepia cast, trees, foliage, people, text, sky, clouds, new hills, scenery, or changes to outlines or perspective. The ridge is an exact motion-tracked layer. Do not recompose, rescale, zoom, crop, or add margins.
```

The [distant mountain range](assets/winter-ridges.png) used `assets/distant-ridges.png` as the reference.

```text
Use case: precise-object-edit. Edit ONLY the colors of this panoramic layer of distant mountain silhouettes from a collage animation. Output the same transparent-background layer, same wide 1500x579 aspect ratio, with identical boundaries, rising from bottom LEFT to high on the RIGHT. Genuine transparency throughout the sky above the skyline, opaque all the way to the entire bottom edge and corners. Preserve the original sober texture of the soft photographic grain on printed paper and atmospheric layers. Change the blue tones into a quiet, very desaturated and natural landscape viewed from high up in the mountains. The furthest ridges are extremely pale warm pebble-gray, fading into morning mist, with a very subtle chalky white veil of snow on the uppermost ridgeline. The overlapping middle ridges are very soft light gray-sage, the nearest ones are muted smoky dark gray with a delicate evergreen undertone. Hazy soft forms. Keep the graphic, subtly grainy vintage cut-paper style. No blue or cyan cast, no bright colors, no sepia. No additional objects, sky, sun, clouds, trees, structures, people, text, paths, borders or outlines. No margins.
```

### Panoramic cloud strip

Built-in imagegen extended the earlier transparent cloud bank. The flight animations use vector paths based on the existing bird silhouettes.

```text
Use case: precise-object-edit. Asset type: a panoramic cutout for a horizontally drifting cloud layer. Edit the provided transparent cloud bank. Extend it far out to BOTH sides, keeping the same scale, light and grain of these clouds. The result is one VERY WIDE landscape panoramic strip about 2.35:1, with genuine alpha in all the open sky above the cloud tops. The reference depicts ONLY about the middle quarter of the desired strip. Preserve the original central valley of blue-free transparent space between cloud peaks. Create more gorgeous distinct luminous cumulus billows to left and right, some taller, some lower, like a natural long continuous summer cloudscape, with asymmetric silhouette, a few small satellite wisps. Absolutely uninterrupted opaque clouds at the entire bottom across full width all the way into the lower left and right corners and all the way to the left and right edges. Keep the base as a solid layer of very distant softer clouds. All cloud peaks must be within the frame with transparent headroom. Keep the natural fine sunlit edges, subtly printed paper texture, warm ivory white highlights, soft powder-blue shadows of the original. Soft vintage photographic realism. Consistent gentle light from above left. Avoid horizontal stripes or repeated puffs. No sky fill, ground, sun, figures, buildings, birds, text, frames or checkerboard. Just clouds on real transparency.
```

### Athena

Athena faces the traveler from the upper landing inside the gate. Four progressively larger placements of the limestone layer form the stairway down to the mountain path. Her contact shadow is grouped with the statue in Figma. The traveler stands in front of the gate. The threshold light and mist are a separate transparent layer. In Figma this layer is locked to make selecting the statue easier.

The first prompt produced a study of the statue within the scene. The next two prompts used that study to generate separate transparent images for the statue and steps. The final artwork uses the individual layers.

### Study inside the gate

```text
Precise photo collage edit of the attached image. This is the exact artwork and framing to keep. It is a view from outside a huge cobalt-blue arch looking into a divine world of ancient Greece. Add a SINGLE, BEAUTIFUL, MONUMENTAL marble statue of Athena standing several steps INSIDE that portal, beckoning the tiny existing man in the red coat outside. Make this a powerful psychological moment. Depict the goddess in the SAME vintage grainy photographic print and soft blue/ivory duotone as the Acropolis and the rock.
CRITICAL SCALE & STAGING: the goddess is enormous, about FIVE times the height of the red man, occupying the right half of the doorway from high in the blue sky to just ABOVE the threshold. Her crest should start about 21 percent of the way down the whole image, above the temple. Show her whole standing figure. The bright blue RIGHT jamb is in FRONT of Athena, hiding a strip of her right-side trailing drapery. Keep the middle and left path open to enter, the temple still clearly visible to the LEFT of her. Her marble sandals stand behind the entrance on a pale limestone landing with a few subtly shadowed worn step edges just inside, partly obscured at the bottom by the snowy foreground ridge. Atmospheric light and subtle mist at her hem. The existing foreground, blue arch pillars and red traveler are all closer to the camera than Athena.
EXPRESSION AND DIRECTION: Athena faces OUT of the gate, nearly frontal towards us with her body turned slightly left, her chin inclined and both eyes gazing directly DOWN to the little red-coated man's head. She's warm, poised, upright, serene and alive. The arm on our LEFT reaches out towards the viewer and down to the man. Slight foreshortening. A sculptural hand aligned just above the red traveler, palm turned UP, fingers softly curling towards herself silently inviting him to approach her. No pointing. Other hand rests near her waist gathering her drapery. Exquisitely sculpted ancient Greek marble face, a high instantly recognizable Attic helmet with carved crest, a small round aegis fastener, long beautifully folded peplos with sculptural windblown mantle. Timeless, commanding, not stooping. Strong natural anatomy.
Atmospheric realism: photographic ancient monumental Greek stone statue in the same sun and atmosphere as the landscape; visible weathering and flecked white stone, luminous warm sunlit left planes and broad, very distinctly blue cool reflected shadow on her right blending into the portal, same cyanotype grain and contrast as the mountains. The arm and hand read against a blue slope. Realistic photographic shading with NO outlines, no sticker effect, no CGI or drawings, no metallic gold, no flesh tones. No spear, sword, shield, or text. Preserve red traveler EXACTLY in place, keep gate and foreground, no change to camera or aspect ratio. Only add Athena and the threshold on the INSIDE.
```

### Marble statue

```text
Use case: background-extraction. Isolate only the monumental, standing marble Athena from this exact input image. Transparent PNG. This is careful extraction for the same illustration, preserve her exact head and expression, downward gaze, body orientation in near frontal view and especially the hand placement on the left reaching forward toward the viewer and the open palm with fingers curling up in welcome. Preserve the exact left-lit chalky highlights and right-facing slate-blue shadows, cream and blue speckled ancient marble and fine photographic details exactly. Keep her identical proportions, natural expression, face inclined down slightly left facing out of the frame, fan-shaped crest, medallion, mantle, forearm, drapery and sandaled feet. The small part of the trailing drapery and elbow hidden behind the right blue wall should be restored realistically for a complete freestanding silhouette, both feet intact. Keep figure in the same pose. NO redesign, new accessories, color edits, rotation or relighting. Keep airy pale blue reflected light at the base but remove wisps of fog outside the figure. Entire statue from top of helmet to soles surrounded by a small transparent margin. No background or ground, no scenery, NO BLUE ARCH, no stairs, no clouds or temple, no man or red color, no border. One transparent figurative cutout, full body, portrait.
```

### Limestone landing

```text
Use case: background-extraction. From this reference isolate and reconstruct ONLY the narrow set of three shallow, WEATHERED STONE STEPS below the marble statue's feet, without any figures or scenery. One low, wide, horizontal strip of an ancient Greek limestone terrace with two or three broad shallow step edges, looking straight on with the same very low oblique view of the tops. Level horizontal lines, very subtle depth, eroded irregular block joints. The landing is lit by sun from upper left, with a few areas of soft bluish atmospheric shading. Match the reference's authentic photographic two-tone print: warm pale ivory and powder-blue midtones, muted slate blue shadows and fine grain, distant atmospheric feel. The topmost surface is a broad pale almost-flat landing where the figure could stand, top 30% of the stone band. Very wide panoramic format. IMPORTANT: the steps span the ENTIRE width from left edge to right edge, continuing beyond both edges. No side faces, vanishing point, wall or railings. Modest blank transparency over top edge of the steps. Continuous stone right down to the bottom edge. No scenery, no statue, no traveler, no footprints, no blue arch, no snow, no columns, no text, no shadow of an object. Only the stone treads are opaque on an otherwise genuinely transparent background.
```

### Acropolis

```text
Use case: illustration-story. Asset type: one standalone transparent PNG cutout of a distant acropolis for an analog collage. Reference 1 is for color and medium. Create ONLY an isolated cutout of a small classical Greek hilltop at the Acropolis of Athens. On top, one very recognizable Parthenon temple in warm ivory marble with a triangular pediment and fluted columns, viewed in elegant three-quarter perspective with sunlit front and pale periwinkle-blue shadows, on an uneven rocky blue ridge. Two or three slender blue cypresses on the side. This is seen from slightly below like a distant peak beyond clouds. Consistent with the reference: real photographic detail reproduced in a vintage grainy cyanotype and warm cream duotone fine art print. Bright sun from the upper left. The temple is small enough to see the WHOLE building, dominant focal point, occupying about 55 percent of the image width. Simple graphic silhouette against transparency. Landscape orientation, rocky hillside extends down to bottom edge and continues off left and right. No sky, no distant background, no clouds, no people, no gate, no orange sun, no text. Upper background must be fully transparent.
```

### Distant ridges

```text
Use case: background-extraction. The reference is the edit target. Isolate only the layers of distant, overlapping lighter blue mountain ridges on the lower RIGHT in the reference and extend them uninterrupted to fill a wide, shallow panoramic landscape. Texture should be a softly grainy vintage blue cyanotype photographic collage just like the source. Far ridge powder blue, next ridge medium periwinkle, closest ridge muted navy. Rolling mountain peaks gradually slope up from left to right. Gentle hazy aerial perspective, atmospheric print. Bottom edge and left and right edges of the landscape extend to the edge of the image, continuous ridgelines. Isolated on real alpha transparency with transparent area above the mountain horizon only. Remove the foreground mountain, path, arch, clouds, human, sun, sky, paper, trees, and birds. No text anywhere.
```

### Traveler

```text
Use case: background-extraction. The reference is the edit target. Isolate ONLY the tiny solitary red-coated person walking away from the viewer on the path, reconstructed as a detailed high resolution cutout. Transparent background. A straight-on view of their BACK, looking away from the viewer. Exactly as in the original image: one slim adult male with short dark navy hair, head raised slightly, walking away in an elegantly tailored, vibrant scarlet vermilion red knee-length belted trench coat, slim dark navy trousers, dark shoes. The coat is buttoned, gently rippling at the hem. One foot mid-step. Arms relaxed, hands in coat pockets. Full figure head to toe, light padding above and below. Natural adult anatomy. Same tactile vintage slightly grainy printed photograph analog cut-paper art collage as the reference. Human texture. A strong, clean, slim scarlet red silhouette. No bag, no hat, no scarf, no other characters. Remove everything else, no ground, no shadow, no arch, no mountain, no other elements or text.
```

### Clean path and ridge

```text
Use case: precise-object-edit. Image 1 is the edit target. Erase ONLY the tiny red-coated human including its legs and shadow in the middle at the threshold. Continue the existing distant small blue mountain landscape behind their head and the pale curving, granular stone trail behind their legs seamlessly. Exactly preserve everything else, especially the placement of the top of the ridge and the path. Output the complete original illustration 5:4 aspect ratio with the same framing, cropping, proportions, color palette and paper grain. No people anywhere.
```

### Sun

```text
Use case: background-extraction. Image 1 is the edit target. Isolate only the circular flat orange sun disc behind the blue arch. Reconstruct its hidden section so it forms one perfectly round, whole, continuous full circle on genuine transparent alpha. It should remain bright tangerine orange, close to #ff7910 with the irregular fine photographic screen-printed texture of the original reference. Flat, solid opaque ink disc, very subtle mottled orange grain inside, crisp geometric circular edge. Center it with 5% padding and nothing else on a square canvas. Remove the gate, birds, hiker, clouds, mountains, sky, paper and shadows. No glow, no halo, no light rays, no gradients, no 3D sphere, no text.
```

### Sky

```text
Use case: precise-object-edit. Image 1 the style reference. Rebuild ONLY the clear, bright soft blue sky seen through the gate as a simple full-bleed empty vertical rectangular sheet. Render a cloudless azure sky on finely grainy paper with a subtle organic grain identical to the uppermost clear part INSIDE the reference arch. Smooth blue hue from medium cornflower blue, hex #3896e6, at top through pale airy light blue at horizon #badcf6 at bottom. Analog art print paper texture, very fine and delicate. Full-frame color to all four edges with NO clouds, NO mountains, no objects, no gate, no people, no marks, no sun, no haze patches, no white border. Vertical aspect ratio, tall and narrow. This will be the background sky layer behind separate clouds.
```

### Cloud bank

```text
Use case: background-extraction. Image 1 is the edit target. Isolate the glowing warm white cumulus CLOUD BANK from inside the blue arch: one single clean cutout image of just this tall cloud bank with a completely TRANSPARENT background above it. Reconstruct the part behind the mountains as soft mist and very distant white cloud layer. Match original vintage grainy color photograph collage: voluminous sunlit creamy paper-white cumulus, misty pale sky-blue and periwinkle shadows. Opaque bank of clouds rises low in the center-left, a much taller billow climbs high to the right, just like the original. Fill the canvas side to side, cropping cloud mass precisely at left, right, and bottom edges. Cloud fills lower 80% of image completely from edge to edge. All empty space ABOVE this cloud must be transparent. Vertical portrait image. No blue sky above, no mountains, no scenery, no arch, no sun, no person. No other objects or text, no white margins.
```


### Acropolis foothills

Transparent PNG generated with built-in imagegen.

```text
Use case: precise-object-edit. Generate ONE new independent mountain cutout with genuine alpha transparency. Landscape 4:3 composition.

Image 1 is the scene context. Replace ONLY the blurry blue mountain at the bottom behind the little red traveler and the outstretched hand. Do NOT output that scene. Output only its new, isolated lower ridge on transparent background. Image 2 is the exact style target. Look especially at the faceted, layered craggy sunlit limestone cliffs below the temple. Make this new ridge feel like a lower spur of that very same mountain, in the same print, light and atmosphere. Image 3 is the old cutout being replaced, a reference for overall placement ONLY. Fix both its focus and the geology: change the alpine pyramid into a majestic, irregular crag of Greek limestone.

Composition: one continuous compact rocky massif, broad and asymmetrical. The highest rounded, broken outcrop sits a third of the way across the picture from the left, near the top at 8% from the upper edge. The uneven silhouette falls into foothills on the right. Both outer slopes continue off the side edges at about a third of the way down the frame. The continuous opaque rock and distant overlapping foothills fill the entire lower two thirds all the way to the flat bottom edge, NO empty strip below. Everything above the rugged silhouette is transparent. Full bleed left right and bottom.

Match the gorgeous tactile, finely grainy classical photographic lithographic collage of image 2. Crisp, delicately detailed Mediterranean limestone in sunlight from upper left. Desaturated soft dusty slate and periwinkle blue duotone shadows, midtones in faded blue-grey, touches of warm parchment cream on the illuminated rock edges and faces. Chalky striations, natural ledges, a few scattered tiny dark brushy bushes low in the crevices. Atmospheric perspective towards the flanks. Leave broad moderate blue shadow beneath the crest where the hand goes so the ivory gesture will read clearly. Sharp and refined yet quiet as a secondary layer of a scene. No blur, no saturated cyan. Absolutely no alpine snow, glacier, triangular peak, tall trees, architecture, temple, sky, clouds, gate, path, person, statue, pedestal, border, text or extra objects. No floating island. A single, edge-to-edge Greek mountain layer ONLY.
```
