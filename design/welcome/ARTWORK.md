# Psychology for everyday life

[Open the welcome slide](http://localhost:3000/v2) with the project server running. The active progress dot pauses and resumes the artwork and the slide together. Scroll the page to move the blue disc. Both slides play for 10 seconds each, with the transition between them. The welcome illustration also plays once when there is no featured webinar. The site shows the original still when reduced motion is enabled.

## Artwork

Open the [editable master](https://www.figma.com/design/7Y1YlNWxY8sUFOMNoXFOI1/Elizbar-website-flows-and-newsletter?node-id=170-5), [desktop hero](https://www.figma.com/design/7Y1YlNWxY8sUFOMNoXFOI1/Elizbar-website-flows-and-newsletter?node-id=118-4558), or [phone hero](https://www.figma.com/design/7Y1YlNWxY8sUFOMNoXFOI1/Elizbar-website-flows-and-newsletter?node-id=119-60040) in Figma. The 12 layers are editable stills. The hidden original stays in each welcome frame. The same composition is available as `welcome.svg` with embedded transparent images. The `assets` folder contains the individual PNGs. `layers.json` lists their bounds on the 1402 × 1122 canvas, from back to front, and the path of the opening in the forehead.

The built-in image generation tool reconstructed the empty staircase from `public/media/mind.webp`. The result is `source.png`. The website uses masked layers, a full blue disc, separate birds and clouds, and a new animated model of the climber. The shared cloud panorama comes from `design/portal/assets/clouds-wide.png`.

## Motion

The 10-second `welcome.mp4` demonstrates a scroll down and back up. On the site, only actual scroll moves the disc. The climber reaches the threshold around 6.97 seconds and takes two more steps into the light. The doorway is empty by 8.6 seconds.

The transparent pose sheet is `ascent/traveler.webp`. The 259 poses are indexed at 30 frames per second in `ascent/track.json`. To rebuild them with Node 22 and Sharp installed, run `node bake.cjs --atlas` inside `ascent`. The website reads the optimized files in `public/media/v2/mind` and the shared panorama in `public/media/v2/athena`. Motion is defined in `public/mind-motion.js` and `public/portal-motion.js`, with layer placement in `public/portal-scene.js` and timing in `public/home-v2.js`.

## Image generation prompt

Use case: precise-object-edit. Edit only the man on the staircase in this existing collage. Create a clean background plate. Remove the person standing on the stairs completely and reconstruct the missing pieces of the stone steps and the sculpture's hair behind him. Carefully keep the exact perspective, rhythm, brightness, size and alignment of the stairs leading to the glowing doorway. Keep the open door completely empty, bright white. Everything else must remain unchanged in size, proportions, position, lighting and texture. In particular retain the identical photograph of the face, ear and hair, the blue disk, clouds, birds and orbit line. The only change is the missing man and his missing shadow. Same 5:4 landscape frame and crop. No new elements. No text.
