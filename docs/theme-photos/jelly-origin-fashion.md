# Jelly Origin, Fashion look: photo shot list

The pictures in `jellyshops/packages/storefront-themes/src/themes/jelly-origin/assets/` were plain drawings. The photos below replaced
every one of them on 22 December 2026, under the same file names. Kept for making new ones that match.

## How to use it

1. Make each photo with the house style paragraph pasted in front of its prompt, so the set looks like one shoot.
2. Make a product's first photo before its detail or back photo, and give the first one as a reference, so the cloth, the
   buttons and the colour match.
3. Save the photos as `<prefix><name>.png` in one folder and run
   `node scripts/theme-photos-to-webp.mjs jelly-origin <folder> <prefix> <name> ...`, which writes the WebP files in the right shape.
4. Run `node scripts/generate-theme-assets.mjs jelly-origin`, which copies the photos to the site.
5. Record where each photo came from in the theme's `SOURCES.md`.

Product cards and the product page show photos in an upright 4:5 frame. The square files are therefore cropped by a tenth on the
left and on the right: keep the whole product inside the middle 75% of the width, with clear space around it.

## House style (paste before every prompt)

> Quiet, realistic product photography for a small clothing shop. Soft daylight from a large window on the left, gentle shadows
> falling to the right, no flash and no hard highlights. The background is a plain, seamless, matt pale grey-green (Mist, #EEF1EE)
> unless the prompt says otherwise. The palette is limited to white, Mist (#EEF1EE), deep green (Fern, #2F4F3E), near-black (Ink,
> #15181A), warm oat (#D6C8AE) and blue-grey (Slate, #6F7F88), with pale natural wood as the only other material. True colours, neutral white
> balance, visible weave and stitching, natural creases. Taken with a 70 mm lens at f/8, sharp from front to back, straight
> verticals. Clothes hang on a plain wooden hanger, lie flat, or keep their shape on an invisible form. No people, faces, hands or
> mannequins. No text, labels, logos, brand names, patterns, props or watermarks.

Garment colours, the same in every photo: Fern jacket, beanie and bottle; Ink trousers; Oat jumper and trousers; Chalk (#FBFBF9)
shirt, trainers and tote; Slate overshirt and scarf.

## Page photos

| File | Size and shape | Where it is used | Prompt |
| --- | --- | --- | --- |
| `hero.webp` | 2000 x 1200, landscape 5:3 | Top of the home page, full width, under white words | A pale wooden clothes rail in a calm room with a Mist-coloured wall, a tall window at the far left and a pale floor. Four garments on wooden hangers, evenly spaced, all in the right half of the picture: a Chalk linen shirt, a Fern cotton work jacket, an Oat ribbed jumper and Ink wide-leg trousers. The jacket hangs 60% of the way across from the left, at mid-height, because phones crop to a tall strip around that point. The lower left third is empty wall and floor in soft, even mid-grey-green shade, with no window glare and no objects: large white words sit there. |
| `story.webp` | 1500 x 1200, landscape 5:4 | "How it is made" on the home page | A tailor's wooden cutting table seen slightly from above. Three rolls of cloth are stacked on it, their ends facing right: Oat on top, Fern in the middle, Chalk at the bottom. A plain pair of steel shears and a piece of tailor's chalk lie at the front of the table. Wall in warm off-white, out of focus. The rolls stay in the middle of the picture. |
| `look.webp` | 1500 x 1200, landscape 5:4 | "Shop the look" on the home page, with two pins on top | An outfit laid flat on a matt Mist surface, photographed from directly above. **The Fern cotton work jacket lies in the left half**, buttoned, sleeves relaxed at its sides, its chest centred on the point 36% from the left and 38% from the top. **The Ink wide-leg trousers lie in the right half**, legs straight down, their left leg passing through the point 66% from the left and 66% from the top. Chalk leather trainers sit side by side below the jacket, at the lower left. Clear gaps between the pieces; nothing overlaps, and nothing comes within 8% of the edges. The cloth is plain and unbroken at both points, so a small round pin is easy to see. |
| `tile-women.webp` | 1200 x 1200, square (shown 4:5) | Home page category tile "Women" | A Chalk linen shirt, neatly folded, beside a pair of Ink wide-leg trousers folded once lengthways, lying flat on a pale green-grey surface (#DFE6E1), photographed from directly above. The two pieces sit close together in the middle of the picture. |
| `tile-men.webp` | 1200 x 1200, square (shown 4:5) | Home page category tile "Men" | The Fern cotton work jacket on a plain wooden hanger, hanging from a single wooden peg against a warm off-white wall (#E8E5DC). Front view, buttoned, centred, the whole jacket visible. |
| `tile-accessories.webp` | 1200 x 1200, square (shown 4:5) | Home page category tile "Accessories" | The Chalk canvas tote bag standing upright on a pale blue-grey surface (#DDE3E6), with the Fern wool beanie resting on the surface at its right, slightly in front. Eye-level view, the pair centred and close together. |

## Product photos

| File | Size and shape | Where it is used | Prompt |
| --- | --- | --- | --- |
| `jacket.webp` | 1200 x 1200, square (shown 4:5) | Cotton work jacket, first photo; "New in" collection | A straight, boxy work jacket in heavy Fern cotton twill, on an invisible form, seen from the front and buttoned up. Plain pointed collar, matt dark green buttons, one patch pocket on the chest at the wearer's right, two larger patch pockets at the hip. Long sleeves hang straight down. |
| `jacket-back.webp` | 1200 x 1200, square (shown 4:5) | Cotton work jacket, second photo, also shown when a shopper points at the card | The same Fern jacket from the back, same distance, height and light as the front view. One straight seam runs across the shoulders; the rest of the back is plain. |
| `fabric.webp` | 1200 x 1200, square (shown 4:5) | Cotton work jacket, third photo | Close-up of the jacket's Fern cotton twill filling the whole frame, with the diagonal weave clearly visible and one soft fold crossing the lower third. Low light from the left shows the texture. |
| `trousers.webp` | 1200 x 1200, square (shown 4:5) | Wide-leg trousers, first photo | High-waisted, wide-leg trousers in Ink cotton, on an invisible form, seen from the front. Flat front, one dark button at the waist, belt loops, slanted side pockets, legs falling straight to the hem. |
| `trousers-detail.webp` | 1000 x 1250, portrait 4:5 | Wide-leg trousers, second photo | Close-up of the waist of the same Ink trousers: waistband, one matt dark button, two belt loops and the top of both slanted pockets with their stitching. A narrow strip of Mist background shows above the waistband. Light enough to see detail in the dark cloth. |
| `trousers-oat.webp` | 1000 x 1250, portrait 4:5 | Wide-leg trousers in oat | Exactly the same trousers, pose, distance and light as `trousers.webp`, in warm Oat cotton with an oat button. |
| `knit.webp` | 1200 x 1200, square (shown 4:5) | Ribbed wool jumper, first photo; "Men" collection | A crew-neck jumper in Oat lambswool with a deep vertical rib, on an invisible form, seen from the front. Regular fit, long sleeves hanging straight, ribbed cuffs and hem. |
| `knit-detail.webp` | 1000 x 1250, portrait 4:5 | Ribbed wool jumper, second photo | Close-up of the hem of the same Oat jumper filling the frame: the deep, wide rib of the body in the upper two thirds, the finer rib of the hem below. Soft wool fibres visible, light from the left. |
| `shirt.webp` | 1200 x 1200, square (shown 4:5) | Linen shirt, first photo; "Women" collection | A loose, long-sleeved linen shirt in Chalk, on an invisible form, seen from the front and buttoned up. Soft pointed collar, small natural-coloured buttons, slightly curved hem, light natural creases. The background is a touch darker than usual (#E6E9EC) so the white edge stays clear. |
| `shirt-detail.webp` | 1000 x 1250, portrait 4:5 | Linen shirt, second photo | Close-up of the collar and button front of the same Chalk linen shirt, straight on: both collar points and the first three natural-coloured buttons in the frame, the open weave of the linen clearly visible. |
| `overshirt.webp` | 1000 x 1250, portrait 4:5 | Wool overshirt, first photo | A relaxed overshirt in brushed Slate wool, on an invisible form, seen from the front and buttoned up. Pointed collar, two chest pockets with buttoned flaps, pale horn-coloured buttons, long sleeves hanging straight, straight hem. Warm off-white background (#E8E6DF). |
| `overshirt-detail.webp` | 1000 x 1250, portrait 4:5 | Wool overshirt, second photo | Close-up of one chest pocket of the same Slate overshirt: the pointed flap with its pale button, neat stitching, and two buttons of the front opening at the left edge of the frame. The brushed surface of the wool is visible. |
| `tote.webp` | 1200 x 1200, square (shown 4:5) | Canvas tote bag; "Accessories" collection | A sturdy tote bag in heavy Chalk canvas standing upright on its flat base, seen from the front at eye level. Two long handles stand up in an arch, wide hem along the top, no print. The bag is empty but holds its shape. |
| `beanie.webp` | 1200 x 1200, square (shown 4:5) | Wool beanie (sold in fern and oat) | A close-fitting ribbed beanie in Fern lambswool with a wide turned-up edge, on an invisible form, seen from the front at eye level. Warm off-white background (#E9E6DE). |
| `shoes.webp` | 1200 x 1200, square (shown 4:5) | Leather trainers | One plain low trainer in Chalk leather, seen exactly from the side, toe pointing right. White laces, padded collar, pale grey rubber sole with a visible line of stitching. No stripes, no logo, no contrast trim. Pale blue-grey background (#E3E7EA). |
| `scarf.webp` | 1000 x 1250, portrait 4:5 | Lambswool scarf | A long lambswool scarf in plain Slate, looped once as if worn, lying flat and photographed from directly above. Both ends hang side by side towards the bottom of the picture, each with a short fringe. Warm off-white background (#EBE8E1). |
| `socks.webp` | 1000 x 1250, portrait 4:5 | Cotton crew socks (sold in ink and oat) | Two crew socks lying flat side by side, slightly overlapping at the foot, photographed from directly above, toes pointing right: Ink on the left, Oat on the right. Ribbed cuffs, flat toe seams, about 18 cm from heel to cuff. Pale blue-grey background (#E6E9EC). |
| `bottle.webp` | 1200 x 1200, square (shown 4:5) | Steel water bottle; "Everyday things" collection | A slim 500 ml steel water bottle with a matt Fern finish and a brushed steel screw lid, standing upright, seen from the front at eye level. One long, soft window reflection down its left side. No print. |

`mark.svg` and `preview.svg` are vector drawings and stay as they are.

## Check before replacing a file

- The product is in the middle and nothing important is lost in a 4:5 crop.
- The colour matches the product's colour name, and matches its other photos.
- No face, hand, text or logo anywhere, including on buttons, soles and labels.
- `hero.webp`: white words stay readable on the lower left, on a wide screen and in a tall crop around 60% from the left.
- `look.webp`: a pin at 36% / 38% lands on the jacket and one at 66% / 66% on the trousers.
